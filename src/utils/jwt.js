/**
 * src/utils/jwt.js
 *
 * Thin wrappers around jsonwebtoken so the rest of the app never
 * imports jsonwebtoken directly — only this file knows the secrets.
 */

import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

/**
 * Signs a short-lived access token (default 15 m).
 * Payload should contain at minimum: { userId, role }
 */
export function signAccessToken(payload) {
  return jwt.sign(payload, env.JWT_ACCESS_SECRET, {
    expiresIn: env.JWT_ACCESS_EXPIRES_IN,
  });
}

/**
 * Signs a long-lived refresh token (default 7 d).
 * We store a hash of this in the DB so we can invalidate it on logout.
 */
export function signRefreshToken(payload) {
  return jwt.sign(payload, env.JWT_REFRESH_SECRET, {
    expiresIn: env.JWT_REFRESH_EXPIRES_IN,
  });
}

/** Verifies an access token and returns the decoded payload, or throws. */
export function verifyAccessToken(token) {
  return jwt.verify(token, env.JWT_ACCESS_SECRET);
}

/** Verifies a refresh token and returns the decoded payload, or throws. */
export function verifyRefreshToken(token) {
  return jwt.verify(token, env.JWT_REFRESH_SECRET);
}
