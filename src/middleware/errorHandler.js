/**
 * src/middleware/errorHandler.js
 *
 * Central Express error-handling middleware.
 * Express identifies error handlers by their 4-argument signature: (err, req, res, next).
 * All controllers call next(err) to reach here instead of sending responses directly.
 */

export function errorHandler(err, req, res, next) {
  // Log the full stack in dev so we can debug; suppress in prod and test for clean output.
  if (process.env.NODE_ENV === 'development') {
    console.error(err.stack);
  }

  // Allow controllers/services to attach a custom HTTP status code.
  const statusCode = err.statusCode || 500;
  const isProd = process.env.NODE_ENV === 'production';

  // Never leak internal error messages for unexpected 500s in production.
  const message =
    isProd && statusCode === 500
      ? 'Internal server error'
      : err.message || 'Internal Server Error';

  res.status(statusCode).json({
    success: false,
    message,
    // Only include stack trace in development (never in production)
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack }),
  });
}

/**
 * Small helper: creates an Error with a statusCode attached.
 * Usage: throw createError(404, 'User not found')
 */
export function createError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}
