import { embed } from "./smartLinking.service.js";
import { searchVectorStore, loadVectorStore } from "./vectorStore.service.js";
import { getApiKey } from "./settings.service.js";
import OpenAI from "openai";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Lazy-load OpenAI client to avoid errors if key is missing
function getClient() {
  const apiKey = getApiKey();
  if (!apiKey) {
    console.warn("Warning: No OpenAI API key found. RAG features disabled.");
    return null;
  }
  return new OpenAI({ apiKey });
}

// Helper: Calculate cosine similarity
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

// Semantic search: find top K similar notes using vector store
async function semanticSearch(query, notes, maxResults = 5) {
  const apiKey = getApiKey();
  if (!apiKey || !Array.isArray(notes) || notes.length === 0) {
    return [];
  }

  try {
    // Try to use vector store first (fast path)
    const vectorStore = loadVectorStore();
    if (vectorStore && vectorStore.vectors && Object.keys(vectorStore.vectors).length > 0) {
      const results = await searchVectorStore(query, vectorStore, maxResults);
      if (results.length > 0) {
        // Enrich results with full content from notes
        return results.map(r => {
          const fullNote = notes.find(n => n.id === r.noteId);
          return {
            ...r,
            content: fullNote ? fullNote.content : r.contentPreview
          };
        });
      }
    }

    // Fallback: realtime embedding if vector store not ready
    const queryEmbedding = await embed(query);
    if (!queryEmbedding || queryEmbedding.length === 0) {
      return [];
    }

    const scored = [];
    for (const note of notes) {
      let noteEmbedding = note.embedding;
      
      if (!noteEmbedding || !Array.isArray(noteEmbedding)) {
        try {
          noteEmbedding = await embed(note.content || note.title || "", note.id, true);
        } catch (e) {
          continue;
        }
      }

      const similarity = cosineSimilarity(queryEmbedding, noteEmbedding);
      scored.push({
        noteId: note.id,
        title: note.title,
        content: note.content,
        similarity
      });
    }

    return scored
      .sort((a, b) => b.similarity - a.similarity)
      .slice(0, maxResults);
  } catch (err) {
    console.error("Semantic search error:", err.message);
    return [];
  }
}

// Build context window from top semantic matches
export async function buildRagContext(query, notes, maxContext = 5) {
  const apiKey = getApiKey();
  if (!apiKey) return "";

  const results = await semanticSearch(query, notes, maxContext);

  if (results.length === 0) return "";

  let context = "";
  for (const r of results) {
    context += `Note "${r.title}" (ID: ${r.noteId}, similarity: ${(r.similarity * 100).toFixed(1)}%):\n${r.content}\n\n`;
  }

  return context.trim();
}

// Perform RAG chat
export async function ragChat(query, notes) {
  const apiKey = getApiKey();
  if (!apiKey) {
    return {
      answer: "AI mode inactive. Add API key to enable RAG responses.",
      citations: []
    };
  }

  const client = getClient();
  if (!client) {
    return {
      answer: "AI mode inactive. Add API key to enable RAG responses.",
      citations: []
    };
  }

  // Build RAG context
  const context = await buildRagContext(query, notes, 5);

  if (!context || context.length === 0) {
    return {
      answer: "I could not find relevant notes for your query. Try asking about your notes in a different way.",
      citations: []
    };
  }

  // Ask GPT using context
  try {
    const response = await client.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        {
          role: "system",
          content:
            "You are a knowledge assistant for a personal notes app. Use ONLY the provided notes to answer questions. Be concise and helpful. When citing notes, include the note ID in parentheses like (noteId). If you use information from multiple notes, cite each one. Never invent information not in the provided notes."
        },
        {
          role: "user",
          content: `Query: ${query}\n\nRelevant Notes:\n${context}`
        }
      ]
    });

    const answer = response.choices[0].message.content.trim();

    // Extract citations: look for note IDs in the answer
    const citations = [];
    const noteIds = new Set();
    
    // Search for patterns like (noteId) or Note with IDs
    for (const result of await semanticSearch(query, notes, 5)) {
      if (answer.toLowerCase().includes(result.noteId)) {
        noteIds.add(result.noteId);
      }
    }

    return {
      answer,
      citations: Array.from(noteIds)
    };
  } catch (err) {
    console.error("RAG Chat Error:", err.message);
    return {
      answer: "RAG query failed. Please try again.",
      citations: []
    };
  }
}
