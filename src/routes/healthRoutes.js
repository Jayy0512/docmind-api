/**
 * src/routes/healthRoutes.js
 *
 * /health — a quick sanity check that the server is up.
 * Useful for load balancers, uptime monitors, and CI smoke tests.
 */

import { Router } from 'express';
import mongoose from 'mongoose';

const router = Router();

router.get('/', (req, res) => {
  // 0 = disconnected, 1 = connected, 2 = connecting, 3 = disconnecting
  const dbState = mongoose.connection.readyState === 1 ? 'connected' : 'disconnected';

  res.json({
    status: 'ok',
    db: dbState,
    uptime: process.uptime(),       // seconds since process started
    timestamp: new Date().toISOString(),
  });
});

export default router;
