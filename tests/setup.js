/**
 * tests/setup.js
 *
 * Sets all required environment variables before any test file runs.
 * This prevents src/config/env.js from exiting when MONGODB_URI etc. are absent.
 */

process.env.PORT = '3001';
process.env.NODE_ENV = 'test';   // ← 'test' makes errorHandler skip console.error
process.env.MONGODB_URI = 'mongodb://localhost/docmind_test';
process.env.JWT_ACCESS_SECRET = 'test_access_secret_at_least_16';
process.env.JWT_REFRESH_SECRET = 'test_refresh_secret_at_least_16';
process.env.JWT_ACCESS_EXPIRES_IN = '15m';
process.env.JWT_REFRESH_EXPIRES_IN = '7d';
// 64 hex chars = 32 bytes for AES-256-GCM
process.env.ENCRYPTION_KEY = 'a'.repeat(64);
process.env.ALLOWED_ORIGINS = 'http://localhost:5173';
process.env.RATE_LIMIT_WINDOW_MS = '900000';
process.env.RATE_LIMIT_MAX = '1000';
process.env.AUTH_RATE_LIMIT_WINDOW_MS = '900000';
process.env.AUTH_RATE_LIMIT_MAX = '1000';
process.env.KEY_RATE_LIMIT_WINDOW_MS = '900000';
process.env.KEY_RATE_LIMIT_MAX = '1000';
process.env.UPLOAD_RATE_LIMIT_WINDOW_MS = '900000';
process.env.UPLOAD_RATE_LIMIT_MAX = '1000';
process.env.MAX_FILE_SIZE_BYTES = '5242880';
process.env.MAX_DOCS_PER_USER = '20';
process.env.MAX_TOTAL_BYTES_PER_USER = '20971520';
process.env.MAX_EXTRACTED_TEXT_CHARS = '500000';
process.env.MAX_PDF_PAGES = '100';
