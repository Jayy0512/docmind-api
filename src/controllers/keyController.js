/**
 * src/controllers/keyController.js
 *
 * Manages per-user BYOK Gemini API keys:
 *   - PUT    /api/keys  — validate, encrypt, and save/replace the user's key
 *   - GET    /api/keys  — return { hasKey, last4 } only
 *   - DELETE /api/keys  — delete the user's stored key
 *
 * Security: plaintext keys are never logged, never returned, and never
 * attached to error messages or req objects beyond req.body.
 */

import { z } from 'zod';
import { ApiKey } from '../models/ApiKey.js';
import { encrypt } from '../utils/crypto.js';
import { validateGeminiKey } from '../services/geminiService.js';
import { createError } from '../middleware/errorHandler.js';

const saveKeySchema = z.object({
  apiKey: z
    .string({ required_error: 'apiKey is required' })
    .trim()
    .min(10, 'API key is too short')
    .max(200, 'API key is too long'),
});

/**
 * PUT /api/keys
 * Body: { apiKey }
 */
export async function saveKey(req, res, next) {
  try {
    const result = saveKeySchema.safeParse(req.body);
    if (!result.success) {
      return next(createError(400, result.error.errors[0].message));
    }

    const { apiKey } = result.data;

    // Verify with Gemini before persisting
    await validateGeminiKey(apiKey);

    const { ciphertext, iv, authTag } = encrypt(apiKey);
    const last4 = apiKey.slice(-4);

    await ApiKey.findOneAndUpdate(
      { userId: req.user.userId },
      { ciphertext, iv, authTag, last4 },
      { upsert: true, new: true }
    );

    res.json({
      success: true,
      data: { hasKey: true, last4 },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/keys
 */
export async function getKey(req, res, next) {
  try {
    const record = await ApiKey.findOne({ userId: req.user.userId });

    res.json({
      success: true,
      data: {
        hasKey: Boolean(record),
        last4: record ? record.last4 : null,
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * DELETE /api/keys
 */
export async function deleteKey(req, res, next) {
  try {
    await ApiKey.findOneAndDelete({ userId: req.user.userId });

    res.json({
      success: true,
      message: 'API key removed',
    });
  } catch (err) {
    next(err);
  }
}
