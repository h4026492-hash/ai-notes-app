import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import OpenAI from "openai";
import { MongoClient, ObjectId } from "mongodb";
import fs from "fs";
import path from "path";
import multer from "multer";
import crypto from "crypto";
import { fileURLToPath } from "url";
import { buildSmartLinks, getRelatedNotes, findDuplicates } from "./smartLinking.service.js";
import { ragChat } from "./rag.service.js";
import { buildVectorStore, loadVectorStore, getVectorStoreStatus } from "./vectorStore.service.js";
import { getSettings, saveSettings, resetSettings, updateSetting, getApiKey } from "./settings.service.js";
import { exportAllData, importNotes } from "./backup.service.js";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Setup multer for file uploads
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, 'uploads/');
  },
  filename: function (req, file, cb) {
    const uniqueName = Date.now() + '-' + file.originalname;
    cb(null, uniqueName);
  }
});

const upload = multer({ storage: storage });

const app = express();

// Simple in-memory rate limit store
const rateBuckets = new Map();
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const RATE_LIMIT_MAX = parseInt(process.env.RATE_LIMIT_MAX || '60', 10);

// API key auth (optional but recommended for public exposure)
const API_AUTH_TOKEN = process.env.API_AUTH_TOKEN;

function rateLimit(req, res, next) {
  const key = req.ip || 'global';
  const now = Date.now();
  const bucket = rateBuckets.get(key) || { count: 0, reset: now + RATE_LIMIT_WINDOW_MS };

  if (now > bucket.reset) {
    bucket.count = 0;
    bucket.reset = now + RATE_LIMIT_WINDOW_MS;
  }

  bucket.count += 1;
  rateBuckets.set(key, bucket);

  if (bucket.count > RATE_LIMIT_MAX) {
    const retry = Math.max(1, Math.floor((bucket.reset - now) / 1000));
    res.set('Retry-After', retry.toString());
    return res.status(429).json({ error: 'Rate limit exceeded. Try again soon.' });
  }

  return next();
}

function requireApiKey(req, res, next) {
  if (!API_AUTH_TOKEN) return next(); // skip if not configured
  const provided = req.headers['x-api-key'] || req.query.api_key;
  if (provided && provided === API_AUTH_TOKEN) return next();
  return res.status(401).json({ error: 'Unauthorized' });
}

// CORS configuration
app.use(cors({
  origin: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
  credentials: true
}));
app.options('*', cors());

app.use(express.json());

// Serve uploads folder
// Protect AI endpoints (and other heavy routes) when API_AUTH_TOKEN is set
const protectedPaths = [
  '/api/ai',
  '/summarize',
  '/weekly-summary',
  '/ai-link-suggestions',
  '/ai-cluster-notes',
  '/api/cluster-with-labels',
  '/api/weekly-digest',
  '/api/cluster-notes',
  '/api/smart-links',
  '/api/graph',
  '/api/related-notes',
  '/api/find-duplicates',
  '/api/planner',
  '/api/vector',
  '/api/backup',
  '/api/settings',
  '/upload'
];
protectedPaths.forEach((p) => app.use(p, requireApiKey, rateLimit));

app.use('/uploads', express.static('uploads'));

// Request logger
app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.originalUrl} from ${req.headers.origin || req.ip}`);
  next();
});

// Initialize OpenAI client lazily (using getApiKey from settings)
let client = null;
function getOpenAIClient() {
  const apiKey = getApiKey();
  if (!client && apiKey) {
    client = new OpenAI({ apiKey });
  }
  return client;
}

let mongoClient = null;
let notesDb = null;
const notesFile = path.join(process.cwd(), 'notes.json');

// Initialize MongoDB connection or file storage
async function initializeStorage() {
  if (process.env.MONGODB_URI) {
    try {
      mongoClient = new MongoClient(process.env.MONGODB_URI);
      await mongoClient.connect();
      const dbName = process.env.MONGODB_DB_NAME || 'ai_notes';
      notesDb = mongoClient.db(dbName);
      await notesDb.collection('notes').createIndex({ _id: 1 });
      console.log('Connected to MongoDB');
    } catch (err) {
      console.error('MongoDB connection failed, falling back to file storage:', err.message);
      notesDb = null;
    }
  }
}

// Helper to generate content hash for embedding cache
function generateContentHash(content) {
  return crypto.createHash('sha256').update(content || '').digest('hex');
}

// Get notes from storage
async function getNotes() {
  if (notesDb) {
    const notes = await notesDb.collection('notes').find({}).toArray();
    return notes.map(note => ({
      ...note,
      id: note._id.toString()
    }));
  } else {
    if (fs.existsSync(notesFile)) {
      const data = fs.readFileSync(notesFile, 'utf8');
      return JSON.parse(data || '[]');
    }
    return [];
  }
}

// Save notes to storage
async function saveNotes(notes) {
  if (notesDb) {
    // MongoDB handled by individual operations
  } else {
    fs.writeFileSync(notesFile, JSON.stringify(notes, null, 2));
  }
}

// Routes
app.get("/", (req, res) => {
  res.send("AI Backend is running");
});

app.get('/status', (req, res) => {
  const usingMongo = !!notesDb;
  res.json({ running: true, storage: usingMongo ? 'mongo' : 'file', mongodb: usingMongo });
});

// GET all notes
app.get('/notes', async (req, res) => {
  try {
    const notes = await getNotes();
    res.json(notes);
  } catch (err) {
    console.error('Error fetching notes:', err);
    res.status(500).json({ error: 'Failed to fetch notes' });
  }
});

// POST new note
app.post('/notes', async (req, res) => {
  try {
    const { title, content, summary, tags, pinned, color, tasks, reminder, notebook } = req.body;
    const newNote = { 
      title, 
      content, 
      summary: summary || '', 
      tags: tags || [], 
      pinned: pinned || false, 
      color: color || '#ffffff', 
      tasks: tasks || [], 
      reminder: reminder || null, 
      notebook: notebook || 'General', 
      createdAt: new Date().toISOString(),
      embeddingCache: null
    };

    if (notesDb) {
      const result = await notesDb.collection('notes').insertOne(newNote);
      newNote.id = result.insertedId.toString();
      res.json({ ...newNote, id: newNote.id });
    } else {
      const notes = await getNotes();
      newNote.id = Date.now().toString();
      notes.push(newNote);
      await saveNotes(notes);
      res.json(newNote);
    }

    // Sync to vector store (fire and forget)
    try {
      const store = loadVectorStore();
      const { addNoteToVectorStore } = await import('./vectorStore.service.js');
      await addNoteToVectorStore(newNote, store);
    } catch (e) {
      console.log('Vector store sync note created (non-critical):', e.message);
    }
  } catch (err) {
    console.error('Error creating note:', err);
    res.status(500).json({ error: 'Failed to create note' });
  }
});

// PUT update note
app.put('/notes/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { title, content, summary, tags, pinned, color, tasks, reminder, notebook } = req.body;

    if (notesDb) {
      await notesDb.collection('notes').updateOne(
        { _id: new ObjectId(id) },
        { $set: { title, content, summary: summary || '', tags: tags || [], pinned: pinned || false, color: color || '#ffffff', tasks: tasks || [], reminder: reminder || null, notebook: notebook || 'General', updatedAt: new Date().toISOString(), embeddingCache: null } }
      );
      const updated = await notesDb.collection('notes').findOne({ _id: new ObjectId(id) });
      res.json({ ...updated, id: updated._id.toString() });
    } else {
      const notes = await getNotes();
      const note = notes.find(n => n.id === id);
      if (note) {
        note.title = title;
        note.content = content;
        note.summary = summary || '';
        note.tags = tags || [];
        note.pinned = pinned || false;
        note.color = color || note.color || '#ffffff';
        note.tasks = tasks || note.tasks || [];
        note.reminder = reminder !== undefined ? reminder : (note.reminder || null);
        note.notebook = notebook !== undefined ? notebook : (note.notebook || 'General');
        note.updatedAt = new Date().toISOString();
        note.embeddingCache = null;
        await saveNotes(notes);
        res.json(note);

        // Sync to vector store (fire and forget)
        try {
          const store = loadVectorStore();
          const { addNoteToVectorStore } = await import('./vectorStore.service.js');
          await addNoteToVectorStore(note, store);
        } catch (e) {
          console.log('Vector store sync on update (non-critical):', e.message);
        }
      } else {
        res.status(404).json({ error: 'Note not found' });
      }
    }
  } catch (err) {
    console.error('Error updating note:', err);
    res.status(500).json({ error: 'Failed to update note' });
  }
});

// DELETE note
app.delete('/notes/:id', async (req, res) => {
  try {
    const { id } = req.params;

    if (notesDb) {
      await notesDb.collection('notes').deleteOne({ _id: new ObjectId(id) });
      res.json({ success: true, id });
    } else {
      const notes = await getNotes();
      const filtered = notes.filter(n => n.id !== id);
      await saveNotes(filtered);
      res.json({ success: true, id });

      // Sync to vector store (fire and forget)
      try {
        const store = loadVectorStore();
        const { removeNoteFromVectorStore } = await import('./vectorStore.service.js');
        removeNoteFromVectorStore(id, store);
      } catch (e) {
        console.log('Vector store sync on delete (non-critical):', e.message);
      }
    }
  } catch (err) {
    console.error('Error deleting note:', err);
    res.status(500).json({ error: 'Failed to delete note' });
  }
});

// POST summarize
app.post("/summarize", async (req, res) => {
  try {
    const client = getOpenAIClient();
    if (!client) {
      return res.status(500).json({ summary: '', error: 'OpenAI key not configured' });
    }
    const text = req.body.text;

    const completion = await client.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        { role: "user", content: `Summarize this note in 1-2 sentences: ${text}` }
      ]
    });

    const summary = completion.choices[0].message.content;
    res.json({ summary });

  } catch (err) {
    console.error('Error summarizing:', err.message);
    // Return empty summary gracefully instead of error
    res.json({ summary: "" });
  }
});

// Weekly AI Summary endpoint
app.post('/weekly-summary', async (req, res) => {
  try {
    const client = getOpenAIClient();
    if (!client) {
      return res.json({ summary: '', error: 'OpenAI key not configured' });
    }
    const notes = req.body.notes;

    const text = notes.map(n => {
      return `Title: ${n.title}\nContent: ${n.content}\nTasks: ${JSON.stringify(n.tasks)}\n`;
    }).join("\n");

    const prompt = `\n    Create a weekly summary based on these notes:\n\n    ${text}\n\n    Your output must include:\n    1. Summary of the week\n    2. Key accomplishments\n    3. Main topics/themes\n    4. Tasks completed\n    5. Suggestions for next week\n    `;

    const completion = await client.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [{ role: "user", content: prompt }]
    });

    const summary = completion.choices[0].message.content;
    res.json({ summary });

  } catch (error) {
    console.error(error.message);
    // Return empty summary gracefully instead of error
    res.json({ summary: "" });
  }
});

// File Upload endpoint
app.post('/upload', upload.single('file'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'File upload failed' });
  }

  const fileUrl = `http://localhost:5000/uploads/${req.file.filename}`;

  res.json({ url: fileUrl, name: req.file.originalname });
});

// AI Link Suggestions endpoint
app.post('/ai-link-suggestions', async (req, res) => {
  try {
    const client = getOpenAIClient();
    if (!client) {
      return res.json({ suggestions: [], error: 'OpenAI key not configured' });
    }
    const { currentNote, allNotes } = req.body;

    const notesText = allNotes
      .map(n => `Title: ${n.title}\nContent: ${n.content}`)
      .join("\n\n");

    const prompt = `You are an AI that assists with building a knowledge graph.
Given the current note and a list of all other notes, suggest which notes should be linked to this note using [[title]] format.

Current Note:
Title: ${currentNote.title}
Content: ${currentNote.content}

All Notes:
${notesText}

Return only a list of recommended note titles, comma-separated.
Example: aws guide, lambda setup, deployment checklist`;

    const result = await client.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [{ role: "user", content: prompt }]
    });

    const raw = result.choices[0].message.content;
    const suggestions = raw
      .split(',')
      .map(s => s.trim())
      .filter(s => s.length > 0);

    res.json({ suggestions });

  } catch (err) {
    console.error(err.message);
    // Return empty suggestions gracefully instead of error
    res.json({ suggestions: [] });
  }
});

// AI Clustering endpoint
app.post('/ai-cluster-notes', async (req, res) => {
  try {
    const client = getOpenAIClient();
    if (!client) {
      return res.json({ clusters: [], error: 'OpenAI key not configured' });
    }
    const notes = req.body.notes;

    const text = notes
      .map(n => `Title: ${n.title}\nContent: ${n.content}\nTags: ${n.tags}\nNotebook: ${n.notebook}`)
      .join("\n\n");

    const prompt = `You are an AI system that clusters notes into meaningful groups.

Analyze all notes below and produce 2–8 clusters.
For each cluster, return:
- A short cluster name (1–3 words)
- A list of note titles belonging to that cluster

Format MUST be JSON ONLY:
[
  {
    "cluster": "AWS Setup",
    "notes": ["Lambda Notes", "IAM Guide"]
  },
  {
    "cluster": "Personal Growth",
    "notes": ["Meditation Notes", "2025 Goals"]
  }
]

Notes:
${text}`;

    const result = await client.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [{ role: "user", content: prompt }]
    });

    const output = result.choices[0].message.content;

    let clusters;
    try {
      clusters = JSON.parse(output);
    } catch (e) {
      return res.json({ clusters: [] });
    }

    res.json({ clusters });

  } catch (error) {
    console.error(error);
    // Return empty clusters gracefully instead of error
    res.json({ clusters: [] });
  }
});

// Auto-tagging endpoint
app.post('/api/ai/autotag', async (req, res) => {
  try {
    const client = getOpenAIClient();
    if (!client) {
      return res.json({ tags: [], category: 'General', error: 'OpenAI key not configured' });
    }
    const { text } = req.body;
    const prompt = `Extract clean tags from this note and categorize it. Return JSON only with fields tags (array of strings) and category (string). Note text: "${text}"`;

    const result = await client.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [{ role: "user", content: prompt }]
    });

    const raw = result.choices?.[0]?.message?.content || '{}';
    let parsed = { tags: [], category: 'General' };
    try { parsed = JSON.parse(raw); } catch (e) {}
    res.json(parsed);
  } catch (err) {
    console.error('Auto-tag failed:', err.message);
    // Return empty tags gracefully without error
    res.json({ tags: [], category: 'General' });
  }
});

// Embedding endpoint with cache support
app.post('/api/ai/embed', async (req, res) => {
  try {
    const { text, noteId, useCache = true } = req.body;
    const contentHash = generateContentHash(text);

    // Check cache if noteId provided and useCache is true
    if (useCache && noteId) {
      const notes = await getNotes();
      const note = notes.find(n => n.id === noteId);
      
      if (note?.embeddingCache?.hash === contentHash) {
        console.log(`[CACHE HIT] Using cached embedding for note ${noteId}`);
        return res.json({ 
          embedding: note.embeddingCache.embedding,
          cached: true
        });
      }
    }

    // Generate new embedding
    console.log(`[CACHE MISS] Generating new embedding${noteId ? ` for note ${noteId}` : ''}`);
    const openaiClient = getOpenAIClient();
    if (!openaiClient) {
      return res.status(500).json({ error: 'OpenAI client not initialized', embedding: [] });
    }
    
    const result = await openaiClient.embeddings.create({
      model: 'text-embedding-3-large',
      input: text || ''
    });
    
    const embedding = result.data?.[0]?.embedding || [];

    // Store in cache if noteId provided
    if (noteId && embedding.length > 0) {
      if (notesDb) {
        await notesDb.collection('notes').updateOne(
          { _id: new ObjectId(noteId) },
          { $set: { embeddingCache: { hash: contentHash, embedding, cachedAt: new Date().toISOString() } } }
        );
      } else {
        const notes = await getNotes();
        const note = notes.find(n => n.id === noteId);
        if (note) {
          note.embeddingCache = { hash: contentHash, embedding, cachedAt: new Date().toISOString() };
          await saveNotes(notes);
        }
      }
      console.log(`[CACHE STORE] Saved embedding cache for note ${noteId}`);
    }

    res.json({ embedding, cached: false });
  } catch (err) {
    console.error('Embedding failed:', err.message);
    res.status(500).json({ error: 'Embedding failed', embedding: [] });
  }
});

// Embedding-based clustering endpoint
app.post('/api/ai/cluster-notes', async (req, res) => {
  try {
    const { embeddings = [] } = req.body;

    const cosine = (a = [], b = []) => {
      const dot = a.reduce((sum, ai, i) => sum + ai * (b[i] || 0), 0);
      const magA = Math.sqrt(a.reduce((s, x) => s + x * x, 0)) || 1;
      const magB = Math.sqrt(b.reduce((s, x) => s + x * x, 0)) || 1;
      return dot / (magA * magB);
    };

    const clusters = [];
    embeddings.forEach((emb) => {
      let assigned = false;
      for (const cluster of clusters) {
        if (cosine(emb, cluster.center) > 0.85) {
          cluster.items.push(emb);
          assigned = true;
          break;
        }
      }
      if (!assigned) clusters.push({ center: emb, items: [emb] });
    });

    res.json({ clusters });
  } catch (err) {
    console.error('Cluster-notes failed:', err.message);
    res.status(500).json({ error: 'Cluster-notes failed', clusters: [] });
  }
});

// Natural language reminder endpoint
app.post('/api/ai/reminder', async (req, res) => {
  try {
    const { text } = req.body;
    const client = getOpenAIClient();
    if (!client) {
      return res.json({ dateTime: null, text, error: 'OpenAI key not configured' });
    }
    const prompt = `Convert this reminder request into structured JSON with dateTime (YYYY-MM-DD HH:mm) and text. Request: "${text}"`;

    const result = await client.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [{ role: 'user', content: prompt }]
    });

    const raw = result.choices?.[0]?.message?.content || '{}';
    let parsed = { dateTime: null, text };
    try { parsed = JSON.parse(raw); } catch (e) {}
    res.json(parsed);
  } catch (err) {
    console.error('Reminder parse failed:', err.message);
    res.status(500).json({ error: 'Reminder parse failed' });
  }
});

// Note-aware chat endpoint
app.post('/api/ai/chat', async (req, res) => {
  try {
    const client = getOpenAIClient();
    if (!client) {
      return res.status(500).json({ reply: '', error: 'OpenAI key not configured' });
    }
    const { note, messages = [] } = req.body;
    const context = `You are an assistant inside a note-taking app. The current note content is:\n${note || ''}\nRespond to the user based ONLY on this note.`;

    const chatMessages = [
      { role: 'system', content: context },
      ...messages.map((m) => ({ role: m.role === 'ai' ? 'assistant' : 'user', content: m.text || m.content || '' }))
    ];

    const result = await client.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: chatMessages
    });

    const reply = result.choices?.[0]?.message?.content || '';
    res.json({ reply });
  } catch (err) {
    console.error('Chat failed:', err.message);
    res.status(500).json({ error: 'Chat failed', reply: '' });
  }
});

// RAG Chat endpoint — query across all notes
app.post('/api/ai/rag-chat', async (req, res) => {
  try {
    const { query } = req.body;

    if (!query || query.trim() === '') {
      return res.json({
        answer: 'Please provide a query.',
        citations: []
      });
    }

    const notes = await getNotes();
    const result = await ragChat(query, notes);

    res.json(result);
  } catch (err) {
    console.error('RAG chat error:', err.message);
    res.json({
      answer: 'RAG backend error. Please try again.',
      citations: []
    });
  }
});

// Vector Store endpoints
// Build vector store for all notes
app.post('/api/vector/build', async (req, res) => {
  try {
    const notes = await getNotes();
    const store = await buildVectorStore(notes);
    res.json({
      success: true,
      message: `Built vector store with ${store.embeddedCount || 0}/${notes.length} notes`,
      store: getVectorStoreStatus(store)
    });
  } catch (err) {
    console.error('Vector build error:', err.message);
    res.json({
      success: false,
      error: err.message
    });
  }
});

// Get vector store status
app.get('/api/vector/status', (req, res) => {
  try {
    const store = loadVectorStore();
    res.json({
      status: 'ok',
      vectorStore: getVectorStoreStatus(store)
    });
  } catch (err) {
    res.json({
      status: 'error',
      error: err.message
    });
  }
});

// Rebuild vector store (clears and rebuilds)
app.post('/api/vector/rebuild', async (req, res) => {
  try {
    const notes = await getNotes();
    const store = await buildVectorStore(notes);
    res.json({
      success: true,
      message: `Rebuilt vector store`,
      vectorStore: getVectorStoreStatus(store)
    });
  } catch (err) {
    res.json({
      success: false,
      error: err.message
    });
  }
});

// Settings endpoints
// Get current settings
app.get('/api/settings', (req, res) => {
  try {
    const settings = getSettings(true); // Mask API key for frontend
    res.json(settings);
  } catch (err) {
    res.status(500).json({ error: 'Failed to load settings' });
  }
});

// Save/update settings
app.post('/api/settings', (req, res) => {
  try {
    const updated = saveSettings(req.body);
    // Mask API key in response
    const response = { ...updated };
    if (response.apiKey) {
      response.apiKey = "***ENCRYPTED***";
    }
    res.json(response);
  } catch (err) {
    res.status(500).json({ error: 'Failed to save settings' });
  }
});

// Reset settings to defaults
app.post('/api/settings/reset', (req, res) => {
  try {
    const defaults = resetSettings();
    res.json(defaults);
  } catch (err) {
    res.status(500).json({ error: 'Failed to reset settings' });
  }
});

// Update single setting
app.patch('/api/settings/:key', (req, res) => {
  try {
    const { key } = req.params;
    const { value } = req.body;
    const updated = updateSetting(key, value);
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: 'Failed to update setting' });
  }
});

// Test API connection
app.post('/api/settings/test-connection', async (req, res) => {
  try {
    const apiKey = getApiKey(); // Automatically decrypts
    
    if (!apiKey) {
      return res.json({ success: false, message: 'No API key configured' });
    }

    const testClient = new OpenAI({ apiKey });
    const settings = getSettings();
    const response = await testClient.chat.completions.create({
      model: settings.model || 'gpt-4o-mini',
      messages: [{ role: 'user', content: 'Hi' }],
      max_tokens: 5
    });

    res.json({ 
      success: true, 
      message: 'Connection successful',
      model: settings.model
    });
  } catch (err) {
    res.json({ 
      success: false, 
      message: err.message 
    });
  }
});

// ============== BACKUP & RESTORE ROUTES ==============

// Export all data (notes + settings)
app.get('/api/backup/export', (req, res) => {
  try {
    const data = exportAllData();
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: 'Failed to export data' });
  }
});

// Import notes
app.post('/api/backup/import', (req, res) => {
  try {
    const { notes, settings } = req.body;
    
    let result = { success: true };
    
    // Import notes if provided
    if (notes && Array.isArray(notes)) {
      const importResult = importNotes(notes);
      result = { ...result, ...importResult };
    }
    
    // Import settings if provided
    if (settings) {
      // Don't import encrypted API key marker
      if (settings.apiKey === "***ENCRYPTED***") {
        delete settings.apiKey;
      }
      saveSettings(settings);
      result.settingsImported = true;
    }
    
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: 'Failed to import data', message: err.message });
  }
});

// Clustering imports
import { clusterNotes, labelCluster } from './clustering.service.js';

// Advanced clustering endpoint with labels
app.post('/api/cluster-with-labels', async (req, res) => {
  try {
    const notes = await getNotes();

    if (!getApiKey() || notes.length === 0) {
      return res.json({
        clusters: [],
        labels: [],
        assignments: []
      });
    }

    const k = Math.min(5, Math.ceil(notes.length / 3));
    const { clusters, assignments } = await clusterNotes(notes, k);

    // Label each cluster
    const labels = [];
    for (const cluster of clusters) {
      if (cluster.length === 0) {
        labels.push('Uncategorized');
      } else {
        const label = await labelCluster(cluster);
        labels.push(label);
      }
    }

    res.json({
      clusters,
      labels,
      assignments,
      count: clusters.length
    });
  } catch (err) {
    console.error('Clustering error:', err);
    res.json({
      clusters: [],
      labels: [],
      assignments: [],
      count: 0
    });
  }
});

// Weekly Digest imports
import { generateWeeklyDigest } from './weeklyDigest.service.js';

// Weekly digest endpoint
app.get('/api/weekly-digest', async (req, res) => {
  try {
    const notes = await getNotes();
    const digest = await generateWeeklyDigest(notes);
    res.json(digest);
  } catch (err) {
    console.error('Weekly digest error:', err);
    res.json({
      weekSummary: "Error generating digest",
      topics: [],
      todos: [],
      sentimentScore: 0,
      notesCount: 0
    });
  }
});

// Simplified endpoint for weekly summary only (faster)
app.get('/api/weekly-summary-only', async (req, res) => {
  try {
    const notes = await getNotes();
    const recentNotes = notes.filter(n => {
      const cutoff = new Date();
      cutoff.setDate(cutoff.getDate() - 7);
      return new Date(n.updatedAt || n.createdAt) >= cutoff;
    });

    if (recentNotes.length === 0) {
      return res.json({ summary: "No notes recorded in the past 7 days." });
    }

    const client = getOpenAIClient();
    if (!getApiKey()) {
      return res.json({ summary: "API key not configured" });
    }
    if (!client) {
      return res.json({ summary: "OpenAI client not initialized" });
    }

    const combined = recentNotes.map(n => `${n.title}: ${n.content}`).join("\n\n");
    const resp = await client.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        { role: "system", content: "Summarize this week's notes in 3-4 sentences." },
        { role: "user", content: combined.substring(0, 2000) }
      ]
    });

    const summary = resp.choices[0]?.message?.content || "Summary pending";
    res.json({ summary, notesCount: recentNotes.length });
  } catch (err) {
    console.error('Summary error:', err);
    res.json({ summary: "Error generating summary" });
  }
});

// Simple clustering endpoint (no labels, faster)
app.post('/api/cluster-notes', async (req, res) => {
  try {
    const notes = await getNotes();

    if (!getApiKey() || notes.length === 0) {
      return res.json({
        clusters: [],
        assignments: []
      });
    }

    const k = Math.min(5, Math.ceil(notes.length / 3));
    const { clusters, assignments } = await clusterNotes(notes, k);

    res.json({
      clusters,
      assignments,
      count: clusters.length
    });
  } catch (err) {
    console.error('Clustering error:', err);
    res.json({
      clusters: [],
      assignments: [],
      count: 0
    });
  }
});

// Full smart link graph — links for every note
app.get('/api/smart-links', async (req, res) => {
  try {
    const notes = await getNotes();

    if (!getApiKey() || notes.length === 0) {
      return res.json([]);
    }

    const graph = await buildSmartLinks(notes, 0.7, 5);
    res.json(graph);
  } catch (err) {
    console.error('Smart links error:', err);
    res.json([]);
  }
});

// Knowledge graph endpoint — combines notes and smart links for visualization
app.get('/api/graph', async (req, res) => {
  try {
    const notes = await getNotes();

    if (!getApiKey() || notes.length === 0) {
      return res.json({ notes: [], links: [] });
    }

    const links = await buildSmartLinks(notes, 0.7, 5);
    res.json({ notes, links });
  } catch (err) {
    console.error('Graph endpoint error:', err);
    res.json({ notes: [], links: [] });
  }
});

// Get related notes for a specific note
app.get('/api/related-notes/:id', async (req, res) => {
  try {
    const notes = await getNotes();
    const targetNote = notes.find(n => n.id === req.params.id);

    if (!targetNote) {
      return res.status(404).json({ error: 'Note not found' });
    }

    if (!getApiKey()) {
      return res.json([]);
    }

    const related = await getRelatedNotes(targetNote, notes, 5, 0.65);
    res.json(related);
  } catch (err) {
    console.error('Related notes error:', err);
    res.json([]);
  }
});

// Find duplicate or very similar notes
app.get('/api/find-duplicates', async (req, res) => {
  try {
    const notes = await getNotes();

    if (!getApiKey() || notes.length < 2) {
      return res.json([]);
    }

    const duplicates = await findDuplicates(notes);
    res.json(duplicates);
  } catch (err) {
    console.error('Duplicate detection error:', err);
    res.json([]);
  }
});

// ========== PLANNER ENDPOINTS ==========

// Get today's notes
app.get('/api/planner/daily', async (req, res) => {
  try {
    const notes = await getNotes();
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const dailyNotes = notes.filter(note => {
      const noteDate = new Date(note.createdAt || note.updatedAt);
      noteDate.setHours(0, 0, 0, 0);
      return noteDate.getTime() === today.getTime();
    });

    res.json({ notes: dailyNotes });
  } catch (err) {
    console.error('Daily planner error:', err);
    res.status(500).json({ notes: [], error: err.message });
  }
});

// Get weekly digest
app.get('/api/planner/weekly', async (req, res) => {
  try {
    const notes = await getNotes();
    
    if (!getApiKey()) {
      return res.json({ 
        weekSummary: "API key not configured",
        topics: [],
        todos: [],
        sentimentScore: 0,
        notesCount: notes.length
      });
    }

    const digest = await generateWeeklyDigest(notes);
    res.json(digest);
  } catch (err) {
    console.error('Weekly planner error:', err);
    res.status(500).json({ 
      weekSummary: "Error generating digest",
      topics: [],
      todos: [],
      sentimentScore: 0,
      error: err.message
    });
  }
});

// Initialize and start
const PORT = process.env.PORT || 3001;
initializeStorage().then(() => {
  app.listen(PORT, '0.0.0.0', () => console.log(`Backend running on http://0.0.0.0:${PORT}`));
});
