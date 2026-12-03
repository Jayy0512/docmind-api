/**
 * src/utils/crypto.js
 *
 * AES-256-GCM symmetric encryption for user Gemini API keys.
 * Uses Node's built-in crypto module only.
 *
 * Why AES-256-GCM?
 *   - Authenticated encryption: produces an authTag that detects any tampering
 *     with the ciphertext or IV during decryption.
 *   - Every encrypt() call generates a fresh 12-byte random IV so encrypting
 *     the same API key twice produces completely different ciphertexts.
 */

import crypto from 'node:crypto';
import { env } from '../config/env.js';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12; // 96 bits — NIST-recommended IV length for GCM

/**
 * Returns the 32-byte encryption key derived from the 64-hex-char env var.
 */
function getKeyBuffer() {
  return Buffer.from(env.ENCRYPTION_KEY, 'hex');
}

/**
 * Encrypts a plaintext string with AES-256-GCM.
 * Returns { ciphertext, iv, authTag } as hex strings.
 */
export function encrypt(plaintext) {
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, getKeyBuffer(), iv, {
    authTagLength: 16,
  });

  const encrypted = Buffer.concat([
    cipher.update(plaintext, 'utf8'),
    cipher.final(),
  ]);

  const authTag = cipher.getAuthTag();

  return {
    ciphertext: encrypted.toString('hex'),
    iv: iv.toString('hex'),
    authTag: authTag.toString('hex'),
  };
}

/**
 * Decrypts { ciphertext, iv, authTag } back to the original UTF-8 plaintext.
 * Throws if the ciphertext, IV, or authTag was tampered with.
 */
export function decrypt({ ciphertext, iv, authTag }) {
  const decipher = crypto.createDecipheriv(
    ALGORITHM,
    getKeyBuffer(),
    Buffer.from(iv, 'hex'),
    { authTagLength: 16 }
  );

  decipher.setAuthTag(Buffer.from(authTag, 'hex'));

  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(ciphertext, 'hex')),
    decipher.final(),
  ]);

  return decrypted.toString('utf8');
}
