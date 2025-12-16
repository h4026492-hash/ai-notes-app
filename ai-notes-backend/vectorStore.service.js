import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { embed } from "./smartLinking.service.js";
import { getApiKey } from "./settings.service.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const VECTOR_STORE_PATH = path.join(__dirname, "vector-store.json");

// Vector store structure:
// {
//   "version": "1",
//   "builtAt": "2025-12-11T14:00:00Z",
//   "noteCount": 10,
//   "vectors": {
//     "noteId1": { "title": "...", "embedding": [...], "similarity": 0.85 },
//     "noteId2": { ... }
//   }
// }

/**
 * Load vector store from disk
 */
export function loadVectorStore() {
  try {
    if (fs.existsSync(VECTOR_STORE_PATH)) {
      const data = fs.readFileSync(VECTOR_STORE_PATH, "utf8");
      return JSON.parse(data);
    }
  } catch (err) {
    console.error("Error loading vector store:", err.message);
  }
  return { version: "1", vectors: {}, noteCount: 0 };
}

/**
 * Save vector store to disk
 */
export function saveVectorStore(store) {
  try {
    fs.writeFileSync(VECTOR_STORE_PATH, JSON.stringify(store, null, 2));
    console.log(`Vector store saved: ${Object.keys(store.vectors).length} notes indexed`);
    return true;
  } catch (err) {
    console.error("Error saving vector store:", err.message);
    return false;
  }
}

/**
 * Build complete vector store from notes
 */
export async function buildVectorStore(notes) {
  if (!getApiKey()) {
    console.warn("Cannot build vector store: No OpenAI API key");
    return { version: "1", vectors: {}, noteCount: 0, error: "No API key" };
  }

  if (!Array.isArray(notes) || notes.length === 0) {
    return { version: "1", vectors: {}, noteCount: 0 };
  }

  const vectors = {};
  let embedded = 0;
  let failed = 0;

  console.log(`Building vector store for ${notes.length} notes...`);

  for (const note of notes) {
    try {
      // Embed note content (with caching)
      const text = note.content || note.title || "";
      const embedding = await embed(text, note.id, true);

      if (embedding && Array.isArray(embedding)) {
        vectors[note.id] = {
          title: note.title,
          embedding: embedding,
          contentPreview: text.substring(0, 200),
          indexedAt: new Date().toISOString()
        };
        embedded++;
      } else {
        failed++;
      }
    } catch (err) {
      failed++;
      console.error(`Failed to embed note ${note.id}:`, err.message);
    }
  }

  const store = {
    version: "1",
    builtAt: new Date().toISOString(),
    noteCount: notes.length,
    embeddedCount: embedded,
    failedCount: failed,
    vectors: vectors
  };

  saveVectorStore(store);
  console.log(`✓ Vector store built: ${embedded}/${notes.length} notes indexed`);
  
  return store;
}

/**
 * Search vector store for top K similar notes
 */
export async function searchVectorStore(query, store, maxResults = 5) {
  if (!store || !store.vectors || Object.keys(store.vectors).length === 0) {
    return [];
  }

  const apiKey = getApiKey();
  if (!apiKey) {
    return [];
  }

  try {
    // Embed the query
    const queryEmbedding = await embed(query);
    if (!queryEmbedding || !Array.isArray(queryEmbedding)) {
      return [];
    }

    // Score all notes in vector store
    const results = [];
    for (const [noteId, noteData] of Object.entries(store.vectors)) {
      const similarity = cosineSimilarity(queryEmbedding, noteData.embedding);
      results.push({
        noteId,
        title: noteData.title,
        similarity,
        contentPreview: noteData.contentPreview
      });
    }

    // Sort by similarity and return top K
    return results
      .sort((a, b) => b.similarity - a.similarity)
      .slice(0, maxResults);
  } catch (err) {
    console.error("Vector store search error:", err.message);
    return [];
  }
}

/**
 * Add or update a single note in vector store
 */
export async function addNoteToVectorStore(note, store) {
  const apiKey = getApiKey();
  if (!apiKey) {
    return store;
  }

  try {
    const text = note.content || note.title || "";
    const embedding = await embed(text, note.id, true);

    if (embedding && Array.isArray(embedding)) {
      store.vectors[note.id] = {
        title: note.title,
        embedding: embedding,
        contentPreview: text.substring(0, 200),
        indexedAt: new Date().toISOString()
      };

      store.noteCount = Object.keys(store.vectors).length;
      store.updatedAt = new Date().toISOString();
      saveVectorStore(store);

      console.log(`✓ Added note ${note.id} to vector store`);
    }
  } catch (err) {
    console.error(`Failed to add note ${note.id} to vector store:`, err.message);
  }

  return store;
}

/**
 * Remove a note from vector store
 */
export function removeNoteFromVectorStore(noteId, store) {
  if (store.vectors[noteId]) {
    delete store.vectors[noteId];
    store.noteCount = Object.keys(store.vectors).length;
    store.updatedAt = new Date().toISOString();
    saveVectorStore(store);
    console.log(`✓ Removed note ${noteId} from vector store`);
  }
  return store;
}

/**
 * Cosine similarity between two vectors
 */
function cosineSimilarity(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b)) return 0;

  let dotProduct = 0;
  let normA = 0;
  let normB = 0;

  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    dotProduct += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }

  const denominator = Math.sqrt(normA) * Math.sqrt(normB);
  return denominator === 0 ? 0 : dotProduct / denominator;
}

/**
 * Get vector store status/stats
 */
export function getVectorStoreStatus(store) {
  return {
    indexed: store.noteCount || 0,
    embedded: Object.keys(store.vectors).length,
    builtAt: store.builtAt || null,
    updatedAt: store.updatedAt || null,
    status: Object.keys(store.vectors).length > 0 ? "ready" : "empty"
  };
}
