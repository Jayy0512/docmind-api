/**
 * tests/keys.test.js
 *
 * Integration tests for /api/keys routes (PUT, GET, DELETE).
 * Mocks mongoose, ApiKey model, and @google/genai — never calls the real Gemini API.
 */

const mockKeys = new Map(); // userId -> stored ApiKey doc
const mockModelsList = jest.fn();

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

// ── Mock: ApiKey model ────────────────────────────────────────────────────────
jest.mock('../src/models/ApiKey.js', () => ({
  ApiKey: {
    findOne: jest.fn(async ({ userId }) => mockKeys.get(userId) || null),
    findOneAndUpdate: jest.fn(async ({ userId }, update) => {
      const doc = { userId, ...update };
      mockKeys.set(userId, doc);
      return doc;
    }),
    findOneAndDelete: jest.fn(async ({ userId }) => {
      const existing = mockKeys.get(userId) || null;
      mockKeys.delete(userId);
      return existing;
    }),
  },
}));

// ── Mock: @google/genai ───────────────────────────────────────────────────────
jest.mock('@google/genai', () => ({
  GoogleGenAI: jest.fn().mockImplementation(() => ({
    models: {
      list: mockModelsList,
    },
  })),
}));

const request = require('supertest');
const app = require('../src/app.js').default;
const { signAccessToken } = require('../src/utils/jwt.js');

const DUMMY_KEY = 'dummy-gemini-key-1234567890';
let authToken;

beforeEach(() => {
  mockKeys.clear();
  mockModelsList.mockReset();
  authToken = signAccessToken({ userId: 'user_test_1', role: 'user' });
});

test('PUT /api/keys — valid key is encrypted, saved, and masked in response', async () => {
  mockModelsList.mockResolvedValueOnce({ models: [] });

  const res = await request(app)
    .put('/api/keys')
    .set('Authorization', `Bearer ${authToken}`)
    .send({ apiKey: DUMMY_KEY });

  expect(res.statusCode).toBe(200);
  expect(res.body.success).toBe(true);
  expect(res.body.data).toEqual({ hasKey: true, last4: '7890' });
  expect(JSON.stringify(res.body)).not.toContain(DUMMY_KEY);

  const stored = mockKeys.get('user_test_1');
  expect(stored).toBeDefined();
  expect(stored.ciphertext).not.toContain(DUMMY_KEY);
  expect(stored.iv).toHaveLength(24);
  expect(stored.authTag).toHaveLength(32);
});

test('PUT /api/keys — invalid key from Gemini returns 400 and does not save', async () => {
  const err = new Error('API_KEY_INVALID');
  err.status = 400;
  mockModelsList.mockRejectedValueOnce(err);

  const res = await request(app)
    .put('/api/keys')
    .set('Authorization', `Bearer ${authToken}`)
    .send({ apiKey: DUMMY_KEY });

  expect(res.statusCode).toBe(400);
  expect(res.body.success).toBe(false);
  expect(res.body.message).toBe('Invalid Gemini API key');
  expect(JSON.stringify(res.body)).not.toContain(DUMMY_KEY);
  expect(mockKeys.has('user_test_1')).toBe(false);
});

test('GET /api/keys — returns { hasKey, last4 } and never contains plaintext key', async () => {
  mockModelsList.mockResolvedValueOnce({ models: [] });

  await request(app)
    .put('/api/keys')
    .set('Authorization', `Bearer ${authToken}`)
    .send({ apiKey: DUMMY_KEY });

  const res = await request(app)
    .get('/api/keys')
    .set('Authorization', `Bearer ${authToken}`);

  expect(res.statusCode).toBe(200);
  expect(res.body.data).toEqual({ hasKey: true, last4: '7890' });
  expect(JSON.stringify(res.body)).not.toContain(DUMMY_KEY);
});

test('DELETE /api/keys — removes the stored key', async () => {
  mockModelsList.mockResolvedValueOnce({ models: [] });

  await request(app)
    .put('/api/keys')
    .set('Authorization', `Bearer ${authToken}`)
    .send({ apiKey: DUMMY_KEY });

  const delRes = await request(app)
    .delete('/api/keys')
    .set('Authorization', `Bearer ${authToken}`);

  expect(delRes.statusCode).toBe(200);
  expect(delRes.body.success).toBe(true);

  const getRes = await request(app)
    .get('/api/keys')
    .set('Authorization', `Bearer ${authToken}`);

  expect(getRes.statusCode).toBe(200);
  expect(getRes.body.data).toEqual({ hasKey: false, last4: null });
});

test('/api/keys — missing token returns 401', async () => {
  const putRes = await request(app).put('/api/keys').send({ apiKey: DUMMY_KEY });
  const getRes = await request(app).get('/api/keys');
  const delRes = await request(app).delete('/api/keys');

  expect(putRes.statusCode).toBe(401);
  expect(getRes.statusCode).toBe(401);
  expect(delRes.statusCode).toBe(401);
});
