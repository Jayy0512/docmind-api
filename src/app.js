/**
 * src/app.js
 *
 * Creates and configures the Express application.
 * Separated from server.js so tests can import the app without starting the server.
 * This is a standard Express pattern for testability.
 */

import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import { env } from './config/env.js';
import { errorHandler } from './middleware/errorHandler.js';
import authRoutes from './routes/authRoutes.js';
import healthRoutes from './routes/healthRoutes.js';
import keyRoutes from './routes/keyRoutes.js';
import documentRoutes from './routes/documentRoutes.js';

const app = express();

// ── Security middleware ──────────────────────────────────────────────────────

// helmet sets ~15 security-related HTTP headers in one call
app.use(helmet());

// cors allows only the origins listed in .env
app.use(
  cors({
    origin: env.ALLOWED_ORIGINS.split(',').map((o) => o.trim()),
    credentials: true, // allow cookies / Authorization headers
  })
);

// Global rate limiter — tighter per-route limits added in future phases
app.use(
  rateLimit({
    windowMs: Number(env.RATE_LIMIT_WINDOW_MS), // default 15 min
    max: Number(env.RATE_LIMIT_MAX),            // default 100 req
    standardHeaders: true,  // Return rate limit info in `RateLimit-*` headers
    legacyHeaders: false,
    message: { success: false, message: 'Too many requests, please try again later.' },
  })
);

// ── Body parsing ─────────────────────────────────────────────────────────────

app.use(express.json({ limit: '10kb' })); // reject huge JSON payloads

// Stricter rate limiter applied only to /api/auth routes
const authLimiter = rateLimit({
  windowMs: Number(env.AUTH_RATE_LIMIT_WINDOW_MS), // default 15 min
  max: Number(env.AUTH_RATE_LIMIT_MAX),            // default 10 req
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many authentication attempts, please try again later.' },
});

// ── Routes ───────────────────────────────────────────────────────────────────

app.use('/health', healthRoutes);
app.use('/api/auth', authLimiter, authRoutes);
app.use('/api/keys', keyRoutes);
app.use('/api/documents', documentRoutes);

// 404 handler — catches any route that didn't match above
app.use((req, res) => {
  res.status(404).json({ success: false, message: 'Route not found' });
});

// Central error handler — must come last and have 4 params
app.use(errorHandler);

export default app;
