/**
 * src/models/ApiKey.js
 *
 * Stores each user's encrypted Gemini API key.
 * Plaintext keys are never stored; only AES-256-GCM ciphertext, IV, authTag,
 * and the last 4 characters for masked UI display.
 */

import mongoose from 'mongoose';

const apiKeySchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true, // one Gemini key per user (PUT replaces it)
    },
    ciphertext: {
      type: String,
      required: true,
    },
    iv: {
      type: String,
      required: true,
    },
    authTag: {
      type: String,
      required: true,
    },
    last4: {
      type: String,
      required: true,
      minlength: 4,
      maxlength: 4,
    },
  },
  {
    timestamps: true, // adds createdAt and updatedAt automatically
  }
);

export const ApiKey = mongoose.model('ApiKey', apiKeySchema);
