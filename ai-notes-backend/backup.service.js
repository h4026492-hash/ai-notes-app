import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { getSettings } from "./settings.service.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const NOTES_FILE = path.join(__dirname, "notes.json");

/**
 * Export all notes and settings
 */
export function exportAllData() {
  try {
    const notes = loadNotes();
    const settings = getSettings(true); // Mask API key
    
    return {
      notes,
      settings,
      exportedAt: new Date().toISOString(),
      version: "1.0.0"
    };
  } catch (err) {
    console.error("Export error:", err.message);
    throw err;
  }
}

/**
 * Import notes (merge with existing)
 */
export function importNotes(notesToImport) {
  try {
    const existingNotes = loadNotes();
    const existingIds = new Set(existingNotes.map(n => n.id));
    
    let imported = 0;
    let skipped = 0;
    
    for (const note of notesToImport) {
      if (!existingIds.has(note.id)) {
        existingNotes.push(note);
        imported++;
      } else {
        skipped++;
      }
    }
    
    saveNotes(existingNotes);
    
    return {
      success: true,
      imported,
      skipped,
      total: notesToImport.length
    };
  } catch (err) {
    console.error("Import error:", err.message);
    throw err;
  }
}

/**
 * Load notes from file
 */
function loadNotes() {
  try {
    if (fs.existsSync(NOTES_FILE)) {
      const data = fs.readFileSync(NOTES_FILE, "utf8");
      return JSON.parse(data);
    }
  } catch (err) {
    console.error("Error loading notes:", err.message);
  }
  return [];
}

/**
 * Save notes to file
 */
function saveNotes(notes) {
  try {
    fs.writeFileSync(NOTES_FILE, JSON.stringify(notes, null, 2));
    console.log(`Saved ${notes.length} notes`);
  } catch (err) {
    console.error("Error saving notes:", err.message);
    throw err;
  }
}
