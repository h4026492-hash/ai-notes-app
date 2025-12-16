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

// Cosine similarity function
function cosineSimilarity(a, b) {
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

// Generate embeddings for text
async function embed(text) {
  if (!getApiKey()) return [];

  try {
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

// K-means clustering
export async function clusterNotes(notes, k = 3) {
  if (!getApiKey() || notes.length === 0) {
    return {
      clusters: [],
      clusterLabels: [],
      assignments: [],
      centroids: []
    };
  }

  try {
    // 1. Embed all notes (with caching)
    const embeddings = [];
    for (const note of notes) {
      const vec = await embed((note.content || note.title || "").substring(0, 500), note.id, true);
      embeddings.push(vec);
    }

    // Filter out empty embeddings
    const validIndices = embeddings.map((e, i) => e.length > 0 ? i : -1).filter(i => i !== -1);
    
    if (validIndices.length === 0) {
      return {
        clusters: [notes],
        clusterLabels: ["All Notes"],
        assignments: new Array(notes.length).fill(0),
        centroids: []
      };
    }

    const validEmbeddings = validIndices.map(i => embeddings[i]);
    const embeddingDim = validEmbeddings[0].length;
    k = Math.min(k, validIndices.length);

    // 2. Initialize centroids
    let centroids = validEmbeddings.slice(0, k).map(e => [...e]);

    let assignments = new Array(notes.length).fill(0);
    let changed = true;
    let iterations = 0;
    const maxIterations = 20;

    while (changed && iterations < maxIterations) {
      changed = false;
      iterations++;

      // Assign step
      for (let i = 0; i < validIndices.length; i++) {
        const noteIdx = validIndices[i];
        let bestCluster = 0;
        let bestSim = -Infinity;

        for (let c = 0; c < centroids.length; c++) {
          const sim = cosineSimilarity(validEmbeddings[i], centroids[c]);
          if (sim > bestSim) {
            bestSim = sim;
            bestCluster = c;
          }
        }

        if (assignments[noteIdx] !== bestCluster) {
          assignments[noteIdx] = bestCluster;
          changed = true;
        }
      }

      // Update centroids
      const newCentroids = Array.from({ length: k }, () => new Array(embeddingDim).fill(0));
      const counts = new Array(k).fill(0);

      for (let i = 0; i < validIndices.length; i++) {
        const cluster = assignments[validIndices[i]];
        const emb = validEmbeddings[i];

        for (let j = 0; j < embeddingDim; j++) {
          newCentroids[cluster][j] += emb[j];
        }
        counts[cluster]++;
      }

      for (let c = 0; c < k; c++) {
        if (counts[c] > 0) {
          for (let j = 0; j < embeddingDim; j++) {
            newCentroids[c][j] /= counts[c];
          }
          centroids[c] = newCentroids[c];
        }
      }
    }

    // Build cluster groups
    const clusters = Array.from({ length: k }, () => []);
    for (let i = 0; i < notes.length; i++) {
      clusters[assignments[i]].push(notes[i]);
    }

    // Remove empty clusters
    const nonEmptyClusters = clusters.filter(c => c.length > 0);
    const clusterMap = {};
    clusters.forEach((c, i) => {
      if (c.length > 0) clusterMap[i] = nonEmptyClusters.indexOf(c);
    });
    const finalAssignments = assignments.map(a => clusterMap[a] || 0);

    return {
      clusters: nonEmptyClusters,
      clusterLabels: [],
      assignments: finalAssignments,
      centroids: centroids.filter((_, i) => nonEmptyClusters.length > 0 && i < nonEmptyClusters.length)
    };
  } catch (err) {
    console.error("Clustering error:", err.message);
    return {
      clusters: [notes],
      clusterLabels: ["All Notes"],
      assignments: new Array(notes.length).fill(0),
      centroids: []
    };
  }
}

// Generate human-readable cluster label
export async function labelCluster(notes) {
  if (!getApiKey() || notes.length === 0) return "General";

  try {
    const client = getClient();
    if (!client) return "General";
    
    const titles = notes.slice(0, 5).map(n => n.title).join(", ");
    const combined = notes.slice(0, 3).map(n => n.content || n.title).join("\n\n");

    const resp = await client.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        { role: "system", content: "Return a short 1-3 word topic label for this group of notes. Be concise." },
        { role: "user", content: `Titles: ${titles}\n\nContent:\n${combined.substring(0, 500)}` }
      ]
    });

    const label = resp.choices[0].message.content.trim();
    return label.length > 30 ? label.substring(0, 30) : label;
  } catch (err) {
    console.error("Label generation error:", err.message);
    return "General";
  }
}

// Get note similarity
export function getNoteSimilarity(embedding1, embedding2) {
  if (!embedding1 || !embedding2) return 0;
  return cosineSimilarity(embedding1, embedding2);
}

export { embed };
