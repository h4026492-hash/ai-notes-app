import OpenAI from "openai";
import { getApiKey } from "./settings.service.js";

let client = null;

function getClient() {
  const apiKey = getApiKey();
  if (!client && apiKey) {
    client = new OpenAI({ apiKey });
  }
  return client;
}

// Generate embeddings for text with optional caching
// Note: This still uses text-embedding-3-small for backwards compatibility
// The /api/ai/embed endpoint uses text-embedding-3-large with caching
export async function embed(text, noteId = null, useCache = true) {
  const apiKey = getApiKey();
  if (!apiKey || !text) return [];

  try {
    const client = getClient();
    if (!client) return [];

    // Use cache-aware endpoint if noteId provided
    if (useCache && noteId) {
      try {
        const response = await fetch('http://localhost:5000/api/ai/embed', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text, noteId, useCache: true })
        });
        
        if (response.ok) {
          const data = await response.json();
          if (data.cached) {
            console.log(`[CACHE] Using cached embedding for note ${noteId}`);
          }
          return data.embedding || [];
        }
      } catch (e) {
        console.warn('Cache-aware embedding failed, falling back to direct call:', e.message);
      }
    }

    // Fallback to direct OpenAI call
    const result = await client.embeddings.create({
      model: "text-embedding-3-small",
      input: text || ""
    });

    return result.data?.[0]?.embedding || [];
  } catch (err) {
    console.error("Embedding error:", err.message);
    return [];
  }
}

// Cosine similarity calculation
export function cosineSimilarity(a, b) {
  if (!a || !b || a.length === 0 || b.length === 0) return 0;
  
  let dot = 0;
  let normA = 0;
  let normB = 0;

  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }

  const denominator = Math.sqrt(normA) * Math.sqrt(normB);
  return denominator === 0 ? 0 : dot / denominator;
}

// Build smart link graph for all notes
export async function buildSmartLinks(notes, threshold = 0.7, maxLinks = 5) {
  if (!getApiKey() || notes.length === 0) {
    return notes.map(n => ({
      noteId: n.id,
      title: n.title,
      links: []
    }));
  }

  try {
    // 1. Generate embeddings for all notes (with caching)
    const vectors = [];
    for (const note of notes) {
      const text = `${note.title || ""} ${note.content || ""}`.substring(0, 500);
      const vec = await embed(text, note.id, true);
      vectors.push(vec);
    }

    // 2. Build link graph
    const links = [];

    for (let i = 0; i < notes.length; i++) {
      if (vectors[i].length === 0) {
        links.push({
          noteId: notes[i].id,
          title: notes[i].title,
          links: []
        });
        continue;
      }

      const currentLinks = [];

      for (let j = 0; j < notes.length; j++) {
        if (i === j) continue;
        if (vectors[j].length === 0) continue;

        const sim = cosineSimilarity(vectors[i], vectors[j]);

        if (sim >= threshold) {
          currentLinks.push({
            noteId: notes[j].id,
            title: notes[j].title,
            similarity: parseFloat(sim.toFixed(3))
          });
        }
      }

      // Sort by highest similarity first
      currentLinks.sort((a, b) => b.similarity - a.similarity);

      links.push({
        noteId: notes[i].id,
        title: notes[i].title,
        links: currentLinks.slice(0, maxLinks)
      });
    }

    return links;
  } catch (err) {
    console.error("Smart linking error:", err.message);
    return notes.map(n => ({
      noteId: n.id,
      title: n.title,
      links: []
    }));
  }
}

// Get related notes for a single note
export async function getRelatedNotes(oneNote, allNotes, maxResults = 5, minSimilarity = 0.65) {
  if (!getApiKey() || !oneNote) return [];

  try {
    const targetText = `${oneNote.title || ""} ${oneNote.content || ""}`.substring(0, 500);
    const targetEmbedding = await embed(targetText, oneNote.id, true);

    if (targetEmbedding.length === 0) return [];

    const scores = [];

    for (const note of allNotes) {
      // Skip self
      if (note.id === oneNote.id) continue;

      const noteText = `${note.title || ""} ${note.content || ""}`.substring(0, 500);
      const vec = await embed(noteText, note.id, true);

      if (vec.length === 0) continue;

      const sim = cosineSimilarity(targetEmbedding, vec);

      if (sim >= minSimilarity) {
        scores.push({
          noteId: note.id,
          title: note.title,
          content: note.content ? note.content.substring(0, 200) : "",
          similarity: parseFloat(sim.toFixed(3))
        });
      }
    }

    // Sort by similarity descending
    scores.sort((a, b) => b.similarity - a.similarity);

    return scores.slice(0, maxResults);
  } catch (err) {
    console.error("Related notes error:", err.message);
    return [];
  }
}

// Find duplicate/very similar notes (similarity > 0.95)
export async function findDuplicates(notes) {
  if (!getApiKey() || notes.length < 2) return [];

  try {
    const vectors = [];
    for (const note of notes) {
      const text = `${note.title || ""} ${note.content || ""}`.substring(0, 800);
      const vec = await embed(text, note.id, true);
      vectors.push(vec);
    }

    const duplicates = [];
    const DUPLICATE_THRESHOLD = 0.92;

    for (let i = 0; i < notes.length; i++) {
      if (vectors[i].length === 0) continue;

      for (let j = i + 1; j < notes.length; j++) {
        if (vectors[j].length === 0) continue;

        const sim = cosineSimilarity(vectors[i], vectors[j]);

        if (sim >= DUPLICATE_THRESHOLD) {
          duplicates.push({
            note1Id: notes[i].id,
            note1Title: notes[i].title,
            note2Id: notes[j].id,
            note2Title: notes[j].title,
            similarity: parseFloat(sim.toFixed(3))
          });
        }
      }
    }

    return duplicates;
  } catch (err) {
    console.error("Duplicate detection error:", err.message);
    return [];
  }
}
