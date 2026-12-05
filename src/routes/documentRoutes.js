/**
 * src/routes/documentRoutes.js
 *
 * Routes for uploading, listing, inspecting, and deleting user documents.
 * Uses multer memory storage (no disk writes on ephemeral hosts).
 */

import { Router } from 'express';
import multer from 'multer';
import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';
import { authenticate } from '../middleware/auth.js';
import { createError } from '../middleware/errorHandler.js';
import {
  uploadDocument,
  listDocuments,
  getDocument,
  deleteDocument,
} from '../controllers/documentController.js';

const router = Router();

const ALLOWED_MIMETYPES = new Set(['application/pdf', 'text/plain']);

const uploadLimiter = rateLimit({
  windowMs: Number(env.UPLOAD_RATE_LIMIT_WINDOW_MS),
  max: Number(env.UPLOAD_RATE_LIMIT_MAX),
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many upload attempts, please try again later.' },
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: Number(env.MAX_FILE_SIZE_BYTES), // default 5 MB
    files: 1,
  },
  fileFilter: (req, file, cb) => {
    if (!ALLOWED_MIMETYPES.has(file.mimetype)) {
      return cb(createError(415, 'Unsupported file type. Only PDF and TXT files are allowed'));
    }
    cb(null, true);
  },
});

/**
 * Wraps multer so MulterError (e.g. LIMIT_FILE_SIZE) maps to clean HTTP status codes.
 */
function handleUpload(req, res, next) {
  upload.single('file')(req, res, (err) => {
    if (!err) return next();

    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return next(createError(413, 'File exceeds maximum allowed size of 5 MB'));
      }
      return next(createError(400, err.message));
    }

    next(err);
  });
}

router.use(authenticate);

router.post('/', uploadLimiter, handleUpload, uploadDocument);
router.get('/', listDocuments);
router.get('/:id', getDocument);
router.delete('/:id', deleteDocument);

export default router;
