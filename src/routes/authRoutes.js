/**
 * src/routes/authRoutes.js
 *
 * Maps HTTP verbs + paths to controller functions.
 * Keeps route files thin — no business logic here.
 */

import { Router } from 'express';
import { register, login, refresh, logout } from '../controllers/authController.js';
import { authenticate } from '../middleware/auth.js';

const router = Router();

router.post('/register', register);
router.post('/login', login);
router.post('/refresh', refresh);
router.post('/logout', authenticate, logout); // must be logged in to log out

export default router;
