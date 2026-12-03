/**
 * src/services/geminiService.js
 *
 * Thin wrapper around @google/genai for validating a user's Gemini API key.
 * Uses models.list({ config: { pageSize: 1 } }) — the cheapest metadata call,
 * avoiding any token generation cost.
 *
 * Security: never logs or includes the raw API key in any error message.
 */

import { GoogleGenAI } from '@google/genai';
import { createError } from '../middleware/errorHandler.js';

const VALIDATION_TIMEOUT_MS = 10_000;

/**
 * Verifies that `apiKey` is accepted by the Gemini Developer API.
 * Throws a sanitized HTTP error (400, 429, or 502) on failure.
 */
export async function validateGeminiKey(apiKey) {
  const ai = new GoogleGenAI({ apiKey });

  let timerId;
  try {
    const timeoutPromise = new Promise((_, reject) => {
      timerId = setTimeout(() => {
        const timeoutErr = new Error('Gemini validation timed out');
        timeoutErr.isTimeout = true;
        reject(timeoutErr);
      }, VALIDATION_TIMEOUT_MS);
    });

    await Promise.race([
      ai.models.list({ config: { pageSize: 1 } }),
      timeoutPromise,
    ]);
  } catch (err) {
    throw mapGeminiError(err);
  } finally {
    clearTimeout(timerId);
  }
}

/**
 * Translates SDK/network errors into safe, user-facing HTTP errors.
 * Never forwards raw upstream messages or key material.
 */
function mapGeminiError(err) {
  const status = err?.status ?? err?.statusCode;
  const msg = String(err?.message || '').toLowerCase();

  if (err?.isTimeout || err?.name === 'AbortError' || err?.code === 'ETIMEDOUT') {
    return createError(502, 'Gemini API request timed out, please try again');
  }

  if (status === 429 || msg.includes('quota') || msg.includes('resource_exhausted')) {
    return createError(429, 'Gemini API quota exceeded, please try again later');
  }

  if (
    status === 400 ||
    status === 401 ||
    status === 403 ||
    msg.includes('api_key_invalid') ||
    msg.includes('api key not valid') ||
    msg.includes('invalid') ||
    msg.includes('unauthorized') ||
    msg.includes('permission')
  ) {
    return createError(400, 'Invalid Gemini API key');
  }

  return createError(502, 'Unable to verify Gemini API key with upstream service');
}
