/**
 * src/server.js
 *
 * Entry point: connects to MongoDB, then starts listening.
 * We import app from app.js so tests can use the app without binding a port.
 */

import { connectDB } from './config/db.js';
import app from './app.js';
import { env } from './config/env.js';

async function start() {
  await connectDB(); // must succeed before we accept traffic

  app.listen(env.PORT, () => {
    console.log(`🚀  DocMind API running on http://localhost:${env.PORT}`);
    console.log(`    Environment: ${env.NODE_ENV}`);
  });
}

start();
