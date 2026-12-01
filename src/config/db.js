/**
 * src/config/db.js
 *
 * Creates and exports a single Mongoose connection.
 * Mongoose internally pools connections, so calling connectDB once
 * at startup is enough for the entire app lifetime.
 */

import mongoose from 'mongoose';
import { env } from './env.js';

export async function connectDB() {
  try {
    await mongoose.connect(env.MONGODB_URI);
    console.log('✅  MongoDB connected');
  } catch (err) {
    console.error('❌  MongoDB connection failed:', err.message);
    process.exit(1); // no DB = no point running
  }
}
