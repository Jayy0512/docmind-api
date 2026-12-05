/**
 * src/controllers/documentController.js
 *
 * Handles document upload, listing, detail retrieval (with job status),
 * and deletion (including associated Job records).
 *
 * Security: every query scopes by `userId: req.user.userId` so users can
 * only ever read or delete their own documents, and `rawText` is never returned.
 */

import { env } from '../config/env.js';
import { Document } from '../models/Document.js';
import { Job } from '../models/Job.js';
import { createError } from '../middleware/errorHandler.js';
import { sanitizeFilename, validateAndExtractText } from '../utils/fileValidation.js';

/**
 * POST /api/documents
 */
export async function uploadDocument(req, res, next) {
  try {
    if (!req.file) {
      return next(createError(400, 'File is required'));
    }

    const userId = req.user.userId;

    // Enforce per-user document count and total stored size limits
    const existingDocs = await Document.find({ userId }).select('sizeBytes');
    if (existingDocs.length >= Number(env.MAX_DOCS_PER_USER)) {
      return next(createError(409, 'Maximum document limit reached for your account'));
    }

    const currentBytes = existingDocs.reduce((sum, doc) => sum + (doc.sizeBytes || 0), 0);
    if (currentBytes + req.file.size > Number(env.MAX_TOTAL_BYTES_PER_USER)) {
      return next(createError(409, 'Total storage quota exceeded for your account'));
    }

    // Validate real file content and extract text before saving
    const { mimeType, rawText } = await validateAndExtractText(req.file);
    const originalName = sanitizeFilename(req.file.originalname);

    const document = await Document.create({
      userId,
      originalName,
      mimeType,
      sizeBytes: req.file.size,
      rawText,
      status: 'pending',
    });

    const job = await Job.create({
      documentId: document._id,
      userId,
      status: 'pending',
    });

    res.status(201).json({
      success: true,
      data: {
        document: safeDocument(document),
        job: safeJob(job),
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/documents
 */
export async function listDocuments(req, res, next) {
  try {
    const docs = await Document.find({ userId: req.user.userId })
      .select('-rawText')
      .sort({ createdAt: -1 });

    res.json({
      success: true,
      data: {
        documents: docs.map(safeDocument),
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/documents/:id
 */
export async function getDocument(req, res, next) {
  try {
    const doc = await Document.findOne({
      _id: req.params.id,
      userId: req.user.userId,
    }).select('-rawText');

    if (!doc) {
      return next(createError(404, 'Document not found'));
    }

    const job = await Job.findOne({
      documentId: doc._id,
      userId: req.user.userId,
    }).sort({ createdAt: -1 });

    res.json({
      success: true,
      data: {
        document: safeDocument(doc),
        job: job ? safeJob(job) : null,
      },
    });
  } catch (err) {
    if (err.name === 'CastError') {
      return next(createError(404, 'Document not found'));
    }
    next(err);
  }
}

/**
 * DELETE /api/documents/:id
 */
export async function deleteDocument(req, res, next) {
  try {
    const doc = await Document.findOneAndDelete({
      _id: req.params.id,
      userId: req.user.userId,
    });

    if (!doc) {
      return next(createError(404, 'Document not found'));
    }

    // Clean up all associated Job records
    await Job.deleteMany({
      documentId: doc._id,
      userId: req.user.userId,
    });

    res.json({
      success: true,
      message: 'Document deleted',
    });
  } catch (err) {
    if (err.name === 'CastError') {
      return next(createError(404, 'Document not found'));
    }
    next(err);
  }
}

function safeDocument(doc) {
  return {
    id: doc._id,
    originalName: doc.originalName,
    mimeType: doc.mimeType,
    sizeBytes: doc.sizeBytes,
    status: doc.status,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

function safeJob(job) {
  return {
    id: job._id,
    documentId: job.documentId,
    status: job.status,
    attempts: job.attempts,
    error: job.error,
    createdAt: job.createdAt,
    updatedAt: job.updatedAt,
  };
}
