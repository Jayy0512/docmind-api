/**
 * src/controllers/authController.js
 *
 * Handles: register, login, refresh, logout
 *
 * Pattern: each handler validates input with zod, does the business logic,
 * and either returns a JSON response or calls next(err) on failure.
 * We never throw inside async handlers without catching — using try/catch + next(err).
 */

import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { User } from '../models/User.js';
import { signAccessToken, signRefreshToken, verifyRefreshToken } from '../utils/jwt.js';
import { createError } from '../middleware/errorHandler.js';

// ── Zod schemas ──────────────────────────────────────────────────────────────

const registerSchema = z.object({
  name: z.string().min(1).max(100),
  email: z.string().trim().toLowerCase().email(),
  // At least 8 chars, one uppercase, one digit — common interview baseline
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
    .regex(/[0-9]/, 'Password must contain at least one digit'),
});

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1),
});

const refreshSchema = z.object({
  refreshToken: z.string().min(1, 'refreshToken is required'),
});

// ── Helpers ──────────────────────────────────────────────────────────────────

const BCRYPT_ROUNDS = 10; // cost factor: ~100 ms on a modern laptop
const REFRESH_HASH_ROUNDS = 8; // cheaper — only used to index-match in DB

// ── Handlers ─────────────────────────────────────────────────────────────────

/**
 * POST /api/auth/register
 * Body: { name, email, password }
 */
export async function register(req, res, next) {
  try {
    // 1. Validate request body
    const result = registerSchema.safeParse(req.body);
    if (!result.success) {
      return next(createError(400, result.error.issues[0].message));
    }
    const { name, email, password } = result.data;

    // 2. Check for duplicate email
    const existing = await User.findOne({ email });
    if (existing) {
      return next(createError(409, 'Email already registered'));
    }

    // 3. Hash password  — bcrypt automatically handles salting
    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

    // 4. Persist the user
    const user = await User.create({ name, email, passwordHash });

    // 5. Issue tokens
    const { accessToken, refreshToken } = await issueTokens(user);

    res.status(201).json({
      success: true,
      data: { accessToken, refreshToken, user: safeUser(user) },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/auth/login
 * Body: { email, password }
 */
export async function login(req, res, next) {
  try {
    const result = loginSchema.safeParse(req.body);
    if (!result.success) {
      return next(createError(400, result.error.issues[0].message));
    }
    const { email, password } = result.data;

    // Need passwordHash and refreshTokenHash — both are select:false, opt in explicitly
    const user = await User.findOne({ email }).select('+passwordHash +refreshTokenHash');
    if (!user) {
      // Generic message — don't reveal whether email exists
      return next(createError(401, 'Invalid credentials'));
    }

    const passwordOk = await user.comparePassword(password);
    if (!passwordOk) {
      return next(createError(401, 'Invalid credentials'));
    }

    const { accessToken, refreshToken } = await issueTokens(user);

    res.json({
      success: true,
      data: { accessToken, refreshToken, user: safeUser(user) },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/auth/refresh
 * Body: { refreshToken }
 *
 * Flow:
 *   1. Verify JWT signature + expiry.
 *   2. Load user, compare token hash stored in DB.
 *   3. Issue new access + refresh token pair (token rotation).
 */
export async function refresh(req, res, next) {
  try {
    const result = refreshSchema.safeParse(req.body);
    if (!result.success) {
      return next(createError(400, result.error.issues[0].message));
    }
    const { refreshToken } = result.data;

    // 1. Verify JWT structure/expiry
    let decoded;
    try {
      decoded = verifyRefreshToken(refreshToken);
    } catch {
      return next(createError(401, 'Invalid or expired refresh token'));
    }

    // 2. Load user and their stored hash
    const user = await User.findById(decoded.userId).select('+refreshTokenHash');
    if (!user || !user.refreshTokenHash) {
      return next(createError(401, 'Session not found — please log in again'));
    }

    // 3. Compare incoming token with the hash we stored
    const tokenValid = await bcrypt.compare(refreshToken, user.refreshTokenHash);
    if (!tokenValid) {
      return next(createError(401, 'Refresh token mismatch — possible reuse attack'));
    }

    // 4. Rotate: issue a fresh pair
    const tokens = await issueTokens(user);

    res.json({ success: true, data: tokens });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/auth/logout
 * Requires: authenticate middleware (sets req.user)
 * Clears the refresh token hash so the token can't be reused.
 */
export async function logout(req, res, next) {
  try {
    await User.findByIdAndUpdate(req.user.userId, { refreshTokenHash: null });
    res.json({ success: true, message: 'Logged out successfully' });
  } catch (err) {
    next(err);
  }
}

// ── Private helpers ───────────────────────────────────────────────────────────

/**
 * Issues an access + refresh token pair and saves the refresh token hash to DB.
 * Extracting this into a function avoids duplication between register and login.
 */
async function issueTokens(user) {
  const payload = { userId: user._id.toString(), role: user.role };

  const accessToken = signAccessToken(payload);
  const refreshToken = signRefreshToken(payload);

  // Store a bcrypt hash (not the raw token) so the DB leak can't be replayed
  const refreshTokenHash = await bcrypt.hash(refreshToken, REFRESH_HASH_ROUNDS);
  await User.findByIdAndUpdate(user._id, { refreshTokenHash });

  return { accessToken, refreshToken };
}

/**
 * Returns a user object safe to send to the client (no hash fields).
 */
function safeUser(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
  };
}
