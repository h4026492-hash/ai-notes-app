import CryptoJS from "crypto-js";

// IMPORTANT: This key must NOT leave the backend.
// You can later move it to process.env for extra safety.
const SECRET = process.env.APP_SECRET_KEY || "super_secret_key_change_me";

/**
 * Encrypt any string using AES-256
 * @param {string} text - Plain text to encrypt
 * @returns {string} Encrypted cipher text
 */
export function encrypt(text) {
  if (!text) return "";
  return CryptoJS.AES.encrypt(text, SECRET).toString();
}

/**
 * Decrypt AES-256 encrypted string
 * @param {string} cipherText - Encrypted text to decrypt
 * @returns {string} Decrypted plain text
 */
export function decrypt(cipherText) {
  if (!cipherText) return "";
  try {
    const bytes = CryptoJS.AES.decrypt(cipherText, SECRET);
    return bytes.toString(CryptoJS.enc.Utf8);
  } catch (error) {
    console.error("Decryption error:", error.message);
    return "";
  }
}
