/**
 * src/models/Document.js
 *
 * Metadata and extracted plain text for an uploaded document.
 * `rawText` has select: false so list/detail endpoints never accidentally return it;
 * the Phase 4 worker will chunk, embed, and $unset `rawText` when done.
 */

import mongoose from 'mongoose';

const documentSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    originalName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 255,
    },
    mimeType: {
      type: String,
      required: true,
      enum: ['application/pdf', 'text/plain'],
    },
    sizeBytes: {
      type: Number,
      required: true,
      min: 1,
    },
    rawText: {
      type: String,
      required: true,
      select: false,
    },
    status: {
      type: String,
      enum: ['pending', 'processing', 'done', 'failed'],
      default: 'pending',
    },
  },
  {
    timestamps: true,
  }
);

export const Document = mongoose.model('Document', documentSchema);
