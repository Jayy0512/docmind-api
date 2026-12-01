/**
 * src/middleware/auth.js
 *
 * Two middleware functions:
 *   1. authenticate  — verifies the JWT access token from the Authorization header.
 *   2. requireRole   — factory that returns a middleware checking req.user.role.
 *
 * Usage in routes:
 *   router.get('/admin', authenticate, requireRole('admin'), handler)
 */

import { verifyAccessToken } from '../utils/jwt.js';
import { createError } from './errorHandler.js';

/**
 * authenticate
 * Expects:  Authorization: Bearer <accessToken>
 * On success: attaches decoded payload to req.user and calls next().
 * On failure: passes a 401 error to next(err).
 */
export function authenticate(req, res, next) {
  try {
    const authHeader = req.headers.authorization;

    // Header must be present and start with "Bearer "
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return next(createError(401, 'Authorization header missing or malformed'));
    }

    const token = authHeader.split(' ')[1]; // grab the token part
    const decoded = verifyAccessToken(token);  // throws if expired/invalid

    req.user = decoded; // { userId, role, iat, exp }
    next();
  } catch (err) {
    // jwt.verify throws JsonWebTokenError / TokenExpiredError
    next(createError(401, 'Invalid or expired access token'));
  }
}

/**
 * requireRole(role)
 * Returns a middleware that only lets through users with the given role.
 * Must be used AFTER authenticate so req.user is populated.
 *
 * Example: requireRole('admin')
 */
export function requireRole(role) {
  return (req, res, next) => {
    if (!req.user || req.user.role !== role) {
      return next(createError(403, 'Forbidden: insufficient permissions'));
    }
    next();
  };
}
