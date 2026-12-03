/**
 * src/routes/keyRoutes.js
 *
 * Routes for managing the authenticated user's Gemini API key.
 * All routes require a valid JWT access token.
 * PUT /api/keys has a stricter rate limiter because it triggers an external Gemini call.
 */

import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';
import { authenticate } from '../middleware/auth.js';
import { saveKey, getKey, deleteKey } from '../controllers/keyController.js';

const router = Router();

const keyPutLimiter = rateLimit({
  windowMs: Number(env.KEY_RATE_LIMIT_WINDOW_MS), // default 15 min
  max: Number(env.KEY_RATE_LIMIT_MAX),            // default 5 req
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many key update attempts, please try again later.' },
});

router.use(authenticate);

router.put('/', keyPutLimiter, saveKey);
router.get('/', getKey);
router.delete('/', deleteKey);

export default router;
