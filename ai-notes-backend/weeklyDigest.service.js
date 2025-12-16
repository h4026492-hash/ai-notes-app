import { clusterNotes } from "./clustering.service.js";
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

function filterNotesFromLast7Days(notes) {
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - 7);

  return notes.filter(n => {
    const noteDate = new Date(n.updatedAt || n.createdAt);
    return noteDate >= cutoff;
  });
}

// Generate summary using OpenAI
async function generateSummary(text) {
  if (!getApiKey() || !text) return "";

  try {
    const client = getClient();
    if (!client) return "";

    const resp = await client.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        { role: "system", content: "Summarize the following text in 2-3 concise sentences." },
        { role: "user", content: text.substring(0, 2000) }
      ]
    });

    return resp.choices[0]?.message?.content?.trim() || "";
  } catch (err) {
    console.error("Summary generation error:", err.message);
    return "";
  }
}

// Extract actionable items
async function extractTodos(combinedText) {
  if (!getApiKey() || !combinedText) return [];

  try {
    const client = getClient();
    if (!client) return [];

    const resp = await client.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        { role: "system", content: "Extract 3-5 action items or TODO items as a numbered list. Be concise." },
        { role: "user", content: combinedText.substring(0, 2000) }
      ]
    });

    const output = resp.choices[0]?.message?.content?.trim() || "";
    return output
      .split("\n")
      .map(x => x.replace(/^[\d+\.)\s-]+/, "").trim())
      .filter(x => x.length > 0)
      .slice(0, 5);
  } catch (err) {
    console.error("TODO extraction error:", err.message);
    return [];
  }
}

// Analyze sentiment
async function analyzeSentiment(text) {
  if (!getApiKey() || !text) return 0;

  try {
    const client = getClient();
    if (!client) return 0;

    const resp = await client.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        { role: "system", content: "Analyze sentiment. Return only one word: Positive, Negative, or Neutral." },
        { role: "user", content: text.substring(0, 1000) }
      ]
    });

    const t = resp.choices[0]?.message?.content?.toLowerCase() || "";

    if (t.includes("positive")) return 1;
    if (t.includes("negative")) return -1;
    return 0;
  } catch (err) {
    console.error("Sentiment analysis error:", err.message);
    return 0;
  }
}

// Generate cluster label
async function labelClusterText(text) {
  if (!getApiKey() || !text) return "General";

  try {
    const client = getClient();
    if (!client) return "General";

    const resp = await client.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        { role: "system", content: "Provide a short 1-3 word topic label for this text. Be specific." },
        { role: "user", content: text.substring(0, 1000) }
      ]
    });

    const label = resp.choices[0]?.message?.content?.trim() || "General";
    return label.length > 30 ? label.substring(0, 30) : label;
  } catch (err) {
    console.error("Label generation error:", err.message);
    return "General";
  }
}

export async function generateWeeklyDigest(notes) {
  if (!getApiKey()) {
    return {
      weekSummary: "AI features disabled. Provide a valid API key to enable weekly summaries.",
      topics: [],
      todos: [],
      sentimentScore: 0,
      notesCount: 0
    };
  }

  try {
    // 1. Get last 7 days of notes
    const recentNotes = filterNotesFromLast7Days(notes);

    if (recentNotes.length === 0) {
      return {
        weekSummary: "No notes recorded in the past 7 days.",
        topics: [],
        todos: [],
        sentimentScore: 0,
        notesCount: 0
      };
    }

    // 2. Cluster these notes
    const clusterK = Math.min(4, Math.ceil(recentNotes.length / 2));
    const { clusters } = await clusterNotes(recentNotes, clusterK);

    // 3. Build topic summaries
    const topics = [];

    for (const cluster of clusters) {
      if (cluster.length === 0) continue;

      const combined = cluster.map(n => `${n.title}: ${n.content}`).join("\n\n");
      const summary = await generateSummary(combined);
      const label = await labelClusterText(combined);

      topics.push({
        label,
        count: cluster.length,
        summary: summary || "No summary available"
      });
    }

    // 4. Generate global weekly summary
    const fullWeeklyText = recentNotes.map(n => `${n.title}: ${n.content}`).join("\n\n");
    const weekSummary = await generateSummary(fullWeeklyText);

    // 5. Extract TODO items
    const todos = await extractTodos(fullWeeklyText);

    // 6. Analyze sentiment
    const sentimentScore = await analyzeSentiment(fullWeeklyText);

    return {
      weekSummary: weekSummary || "Summary generation pending",
      topics,
      todos,
      sentimentScore,
      notesCount: recentNotes.length,
      generatedAt: new Date().toISOString()
    };
  } catch (err) {
    console.error("Weekly digest error:", err.message);
    return {
      weekSummary: "Error generating digest",
      topics: [],
      todos: [],
      sentimentScore: 0,
      notesCount: 0
    };
  }
}
