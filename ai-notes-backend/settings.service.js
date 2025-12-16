import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { encrypt, decrypt } from "./utils/encryption.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SETTINGS_FILE = path.join(__dirname, "settings.json");

// Default settings structure
const defaultSettings = {
  apiKey: "",
  model: "gpt-4o-mini",
  features: {
    summaries: true,
    autoTags: true,
    clustering: true,
    smartLinks: true,
    semanticSearch: true,
    ragChat: true,
    weeklyDigest: true
  },
  ui: {
    theme: "dark",
    fontSize: 14,
    editorTheme: "vs-dark",
    autoSave: true,
    animations: true
  },
  developer: {
    debugLogs: false,
    experimentalFeatures: false
  },
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString()
};

/**
 * Load settings from file
 * @param {boolean} maskApiKey - If true, returns masked API key (for frontend responses)
 */
export function getSettings(maskApiKey = false) {
  try {
    if (fs.existsSync(SETTINGS_FILE)) {
      const data = fs.readFileSync(SETTINGS_FILE, "utf8");
      const settings = JSON.parse(data);
      
      // Mask API key for frontend responses
      if (maskApiKey && settings.apiKey) {
        settings.apiKey = "***ENCRYPTED***";
      }
      
      return settings;
    }
  } catch (err) {
    console.error("Error loading settings:", err.message);
  }
  return { ...defaultSettings };
}

/**
 * Save settings to file
 * Encrypts API key before saving
 */
export function saveSettings(settings) {
  try {
    const updated = {
      ...settings,
      updatedAt: new Date().toISOString()
    };
    
    // Encrypt API key before saving to disk
    if (settings.apiKey && settings.apiKey !== "***ENCRYPTED***") {
      updated.apiKey = encrypt(settings.apiKey);
    }
    
    fs.writeFileSync(SETTINGS_FILE, JSON.stringify(updated, null, 2));
    console.log("Settings saved successfully (API key encrypted)");
    return updated;
  } catch (err) {
    console.error("Error saving settings:", err.message);
    throw err;
  }
}

/**
 * Reset settings to defaults
 */
export function resetSettings() {
  try {
    const fresh = {
      ...defaultSettings,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    fs.writeFileSync(SETTINGS_FILE, JSON.stringify(fresh, null, 2));
    console.log("Settings reset to defaults");
    return fresh;
  } catch (err) {
    console.error("Error resetting settings:", err.message);
    throw err;
  }
}

/**
 * Update specific setting
 */
export function updateSetting(key, value) {
  const settings = getSettings();
  const keys = key.split(".");
  
  let current = settings;
  for (let i = 0; i < keys.length - 1; i++) {
    if (!current[keys[i]]) current[keys[i]] = {};
    current = current[keys[i]];
  }
  current[keys[keys.length - 1]] = value;
  
  return saveSettings(settings);
}

/**
 * Get API key (used by other services)
 * Decrypts the API key for backend use only
 */
export function getApiKey() {
  const settings = getSettings(); // Don't mask - we need the encrypted value
  
  // Try to decrypt from settings first
  if (settings.apiKey) {
    const decrypted = decrypt(settings.apiKey);
    if (decrypted) return decrypted;
  }
  
  // Fallback to environment variables
  return process.env.OPENAI_KEY || process.env.OPENAI_API_KEY || "";
}

/**
 * Check if a feature is enabled
 */
export function isFeatureEnabled(featureName) {
  const settings = getSettings();
  return settings.features?.[featureName] !== false;
}
