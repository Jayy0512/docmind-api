/**
 * tests/auth.test.js
 *
 * 3 integration tests for the auth routes using Jest + Supertest.
 *
 * We use jest.mock() with babel-jest (CJS transform) to replace mongoose
 * and the User model so tests run with no real DB connection.
 *
 * Tests:
 *   1. POST /api/auth/register  — happy path → 201 + tokens
 *   2. POST /api/auth/login     — wrong password → 401
 *   3. POST /api/auth/register  — duplicate email → 409
 */

// jest.mock() factories are hoisted and run in a separate scope.
// Variables accessed inside factories MUST be prefixed with "mock" (Jest rule).
// We use a module-level Map to hold state; the factory closes over it via the
// "mock" prefix trick — but since the Map lives at module scope and is cleared
// in beforeEach, we pass it via a module-level reference named mockUsers.
const mockUsers = new Map(); // key: email, value: stored user doc

// ── Mock: mongoose ────────────────────────────────────────────────────────────
jest.mock('mongoose', () => ({
  connect: jest.fn().mockResolvedValue(undefined),
  connection: { readyState: 1 },
  Schema: class {
    static Types = { ObjectId: String };
    constructor() {}
    plugin() {}
    virtual() { return { get: () => {} }; }
    pre() {}
    methods = {};
    statics = {};
    add() {}
  },
  model: jest.fn(),
}));

// ── Mock: User model ──────────────────────────────────────────────────────────
// NOTE: "mockUsers" is accessible inside the factory because jest.mock factories
// allow identifiers starting with "mock" (case-insensitive) per Jest's hoisting rules.
jest.mock('../src/models/User.js', () => {
  const bcryptjs = require('bcryptjs');

  const User = {
    findOne: jest.fn((query) => {
      // Real Mongoose findOne() returns a Query object with a .select() method.
      // The controller calls: User.findOne({ email }).select('+passwordHash ...')
      // So we return a thenable that also has .select().
      const user = mockUsers.get(query.email);
      const doc = user
        ? {
            ...user,
            comparePassword: async (plain) => bcryptjs.compare(plain, user.passwordHash),
          }
        : null;

      // A chainable query-like object: supports both .select() and direct await
      return {
        select: jest.fn().mockResolvedValue(doc),
        then: (resolve, reject) => Promise.resolve(doc).then(resolve, reject),
      };
    }),

    create: jest.fn(async (data) => {
      const id = `mock_id_${Date.now()}_${Math.random()}`;
      const doc = { _id: id, role: 'user', ...data };
      mockUsers.set(data.email, doc);
      return doc;
    }),

    findById: jest.fn((id) => {
      let found = null;
      for (const user of mockUsers.values()) {
        if (user._id === id) {
          found = user;
          break;
        }
      }
      return {
        select: jest.fn().mockResolvedValue(found),
        then: (resolve, reject) => Promise.resolve(found).then(resolve, reject),
      };
    }),

    findByIdAndUpdate: jest.fn(async (id, update) => {
      for (const [email, user] of mockUsers.entries()) {
        if (user._id === id) {
          Object.assign(user, update);
          break;
        }
      }
    }),
  };

  return { User };
});

// ── Import app AFTER mocks are hoisted ───────────────────────────────────────
const request = require('supertest');
const app = require('../src/app.js').default;

// ── Test lifecycle ────────────────────────────────────────────────────────────
beforeEach(() => {
  mockUsers.clear(); // isolate tests from each other
});

// ─────────────────────────────────────────────────────────────────────────────
// TEST 1: Successful registration → 201 + access/refresh tokens
// ─────────────────────────────────────────────────────────────────────────────
test('POST /api/auth/register — creates user and returns tokens', async () => {
  const res = await request(app).post('/api/auth/register').send({
    name: 'Alice',
    email: 'alice@example.com',
    password: 'Secret123',
  });

  expect(res.statusCode).toBe(201);
  expect(res.body.success).toBe(true);
  expect(res.body.data).toHaveProperty('accessToken');
  expect(res.body.data).toHaveProperty('refreshToken');

  // Response must NEVER include the password hash
  expect(res.body.data.user).not.toHaveProperty('passwordHash');
  expect(res.body.data.user.email).toBe('alice@example.com');
});

// ─────────────────────────────────────────────────────────────────────────────
// TEST 2: Login with wrong password → 401 with generic message
// ─────────────────────────────────────────────────────────────────────────────
test('POST /api/auth/login — wrong password returns 401', async () => {
  // Seed a user via the register endpoint
  await request(app).post('/api/auth/register').send({
    name: 'Bob',
    email: 'bob@example.com',
    password: 'Secret123',
  });

  const res = await request(app).post('/api/auth/login').send({
    email: 'bob@example.com',
    password: 'WrongPass1',   // wrong password
  });

  expect(res.statusCode).toBe(401);
  expect(res.body.success).toBe(false);
  // Generic message — must NOT hint whether the email exists
  expect(res.body.message).toBe('Invalid credentials');
});

// ─────────────────────────────────────────────────────────────────────────────
// TEST 3: Duplicate email → 409
// ─────────────────────────────────────────────────────────────────────────────
test('POST /api/auth/register — duplicate email returns 409', async () => {
  const payload = { name: 'Carol', email: 'carol@example.com', password: 'Secret123' };

  // First registration should succeed
  const first = await request(app).post('/api/auth/register').send(payload);
  expect(first.statusCode).toBe(201);

  // Second registration with same email should fail
  const second = await request(app).post('/api/auth/register').send(payload);
  expect(second.statusCode).toBe(409);
  expect(second.body.message).toBe('Email already registered');
});

// ─────────────────────────────────────────────────────────────────────────────
// TEST 4: Successful login → 200 + tokens
// ─────────────────────────────────────────────────────────────────────────────
test('POST /api/auth/login — valid credentials return 200 and tokens', async () => {
  await request(app).post('/api/auth/register').send({
    name: 'Dave',
    email: 'dave@example.com',
    password: 'Secret123',
  });

  const res = await request(app).post('/api/auth/login').send({
    email: 'dave@example.com',
    password: 'Secret123',
  });

  expect(res.statusCode).toBe(200);
  expect(res.body.success).toBe(true);
  expect(res.body.data).toHaveProperty('accessToken');
  expect(res.body.data).toHaveProperty('refreshToken');
  expect(res.body.data.user).not.toHaveProperty('passwordHash');
  expect(res.body.data.user.email).toBe('dave@example.com');
});

// ─────────────────────────────────────────────────────────────────────────────
// TEST 5: Token refresh → 200 + rotated tokens
// ─────────────────────────────────────────────────────────────────────────────
test('POST /api/auth/refresh — valid refresh token returns new tokens', async () => {
  const reg = await request(app).post('/api/auth/register').send({
    name: 'Eve',
    email: 'eve@example.com',
    password: 'Secret123',
  });

  const { refreshToken } = reg.body.data;
  const res = await request(app).post('/api/auth/refresh').send({ refreshToken });

  expect(res.statusCode).toBe(200);
  expect(res.body.success).toBe(true);
  expect(res.body.data).toHaveProperty('accessToken');
  expect(res.body.data).toHaveProperty('refreshToken');
});

// ─────────────────────────────────────────────────────────────────────────────
// TEST 6: Logout invalidates refresh token
// ─────────────────────────────────────────────────────────────────────────────
test('POST /api/auth/logout — invalidates refresh token afterwards', async () => {
  const reg = await request(app).post('/api/auth/register').send({
    name: 'Frank',
    email: 'frank@example.com',
    password: 'Secret123',
  });

  const { accessToken, refreshToken } = reg.body.data;

  const logoutRes = await request(app)
    .post('/api/auth/logout')
    .set('Authorization', `Bearer ${accessToken}`);

  expect(logoutRes.statusCode).toBe(200);
  expect(logoutRes.body.success).toBe(true);

  // Old refresh token must no longer work
  const refreshRes = await request(app).post('/api/auth/refresh').send({ refreshToken });
  expect(refreshRes.statusCode).toBe(401);
});

// ─────────────────────────────────────────────────────────────────────────────
// TEST 7: Validation failure → 400
// ─────────────────────────────────────────────────────────────────────────────
test('POST /api/auth/register — invalid body returns 400', async () => {
  const res = await request(app).post('/api/auth/register').send({
    name: 'Grace',
    email: 'not-an-email',
    password: 'short',
  });

  expect(res.statusCode).toBe(400);
  expect(res.body.success).toBe(false);
});

// ─────────────────────────────────────────────────────────────────────────────
// TEST 8: Protected route without token → 401
// ─────────────────────────────────────────────────────────────────────────────
test('POST /api/auth/logout — missing token returns 401', async () => {
  const res = await request(app).post('/api/auth/logout');

  expect(res.statusCode).toBe(401);
  expect(res.body.success).toBe(false);
});

// ─────────────────────────────────────────────────────────────────────────────
// TEST 9: Wrong-role access → 403 (temporary route defined in test file)
// ─────────────────────────────────────────────────────────────────────────────
test('GET /test-admin — non-admin user receives 403', async () => {
  const express = require('express');
  const { authenticate, requireRole } = require('../src/middleware/auth.js');
  const { errorHandler } = require('../src/middleware/errorHandler.js');

  const testApp = express();
  testApp.get('/test-admin', authenticate, requireRole('admin'), (req, res) => {
    res.json({ success: true });
  });
  testApp.use(errorHandler);

  const reg = await request(app).post('/api/auth/register').send({
    name: 'Heidi',
    email: 'heidi@example.com',
    password: 'Secret123',
  });

  const res = await request(testApp)
    .get('/test-admin')
    .set('Authorization', `Bearer ${reg.body.data.accessToken}`);

  expect(res.statusCode).toBe(403);
  expect(res.body.success).toBe(false);
});

// ─────────────────────────────────────────────────────────────────────────────
// TEST 10: Case-insensitive duplicate email ("A@x.com" and "a@x.com") → 409
// ─────────────────────────────────────────────────────────────────────────────
test('POST /api/auth/register — "A@x.com" and "a@x.com" cannot both register', async () => {
  const first = await request(app).post('/api/auth/register').send({
    name: 'Upper',
    email: 'A@x.com',
    password: 'Secret123',
  });
  expect(first.statusCode).toBe(201);
  expect(first.body.data.user.email).toBe('a@x.com');

  const second = await request(app).post('/api/auth/register').send({
    name: 'Lower',
    email: 'a@x.com',
    password: 'Secret123',
  });
  expect(second.statusCode).toBe(409);
  expect(second.body.message).toBe('Email already registered');
});
