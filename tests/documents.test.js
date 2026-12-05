/**
 * tests/documents.test.js
 *
 * Integration tests for /api/documents routes (POST, GET list, GET :id, DELETE :id).
 * Mocks mongoose, Document, Job, and pdf-parse — no real DB, files, or network.
 */

const mockDocs = new Map(); // docId -> Document
const mockJobs = new Map(); // jobId -> Job
const mockPdfGetText = jest.fn();
const mockPdfDestroy = jest.fn().mockResolvedValue(undefined);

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

// ── Mock: pdf-parse (v2 PDFParse class) ───────────────────────────────────────
jest.mock('pdf-parse', () => ({
  PDFParse: jest.fn().mockImplementation(() => ({
    getText: mockPdfGetText,
    destroy: mockPdfDestroy,
  })),
}));

// ── Mock: Document model ──────────────────────────────────────────────────────
jest.mock('../src/models/Document.js', () => {
  const makeQuery = (result) => ({
    select: jest.fn().mockReturnThis(),
    sort: jest.fn().mockResolvedValue(result),
    then: (resolve, reject) => Promise.resolve(result).then(resolve, reject),
  });

  const Document = {
    create: jest.fn(async (data) => {
      const id = `doc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const now = new Date().toISOString();
      const doc = { _id: id, createdAt: now, updatedAt: now, ...data };
      mockDocs.set(id, doc);
      return doc;
    }),

    find: jest.fn((query) => {
      const list = Array.from(mockDocs.values())
        .filter((d) => d.userId === query.userId)
        .map(({ rawText, ...rest }) => rest);
      return makeQuery(list);
    }),

    findOne: jest.fn((query) => {
      const found = Array.from(mockDocs.values()).find(
        (d) => d._id === query._id && d.userId === query.userId
      );
      if (!found) return makeQuery(null);
      const { rawText, ...withoutRawText } = found;
      return makeQuery(withoutRawText);
    }),

    findOneAndDelete: jest.fn(async (query) => {
      const found = Array.from(mockDocs.values()).find(
        (d) => d._id === query._id && d.userId === query.userId
      );
      if (!found) return null;
      mockDocs.delete(found._id);
      return found;
    }),
  };

  return { Document };
});

// ── Mock: Job model ───────────────────────────────────────────────────────────
jest.mock('../src/models/Job.js', () => {
  const makeQuery = (result) => ({
    sort: jest.fn().mockResolvedValue(result),
    then: (resolve, reject) => Promise.resolve(result).then(resolve, reject),
  });

  const Job = {
    create: jest.fn(async (data) => {
      const id = `job_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const now = new Date().toISOString();
      const job = {
        _id: id,
        attempts: 0,
        error: null,
        createdAt: now,
        updatedAt: now,
        ...data,
      };
      mockJobs.set(id, job);
      return job;
    }),

    findOne: jest.fn((query) => {
      const found = Array.from(mockJobs.values()).find(
        (j) => j.documentId === query.documentId && j.userId === query.userId
      );
      return makeQuery(found || null);
    }),

    deleteMany: jest.fn(async (query) => {
      for (const [id, job] of mockJobs.entries()) {
        if (job.documentId === query.documentId && job.userId === query.userId) {
          mockJobs.delete(id);
        }
      }
    }),
  };

  return { Job };
});

const request = require('supertest');
const app = require('../src/app.js').default;
const { signAccessToken } = require('../src/utils/jwt.js');

let tokenA;
let tokenB;

beforeEach(() => {
  mockDocs.clear();
  mockJobs.clear();
  mockPdfGetText.mockReset();
  mockPdfDestroy.mockClear();
  tokenA = signAccessToken({ userId: 'user_A', role: 'user' });
  tokenB = signAccessToken({ userId: 'user_B', role: 'user' });
});

test('POST /api/documents — valid PDF upload creates document and pending job without returning rawText', async () => {
  mockPdfGetText.mockResolvedValueOnce({ text: 'Hello RAG world', total: 2 });

  const res = await request(app)
    .post('/api/documents')
    .set('Authorization', `Bearer ${tokenA}`)
    .attach('file', Buffer.from('%PDF-1.4\nfake pdf bytes'), {
      filename: '../../my notes (final).pdf',
      contentType: 'application/pdf',
    });

  expect(res.statusCode).toBe(201);
  expect(res.body.success).toBe(true);
  expect(res.body.data.document.originalName).toBe('my_notes_final_.pdf');
  expect(res.body.data.document).not.toHaveProperty('rawText');
  expect(res.body.data.job.status).toBe('pending');
  expect(mockJobs.size).toBe(1);
});

test('POST /api/documents — wrong file type is rejected with 415', async () => {
  const res = await request(app)
    .post('/api/documents')
    .set('Authorization', `Bearer ${tokenA}`)
    .attach('file', Buffer.from('MZbinarydata'), {
      filename: 'malware.exe',
      contentType: 'application/octet-stream',
    });

  expect(res.statusCode).toBe(415);
  expect(res.body.success).toBe(false);
});

test('POST /api/documents — fake PDF (wrong signature) is rejected with 415', async () => {
  const res = await request(app)
    .post('/api/documents')
    .set('Authorization', `Bearer ${tokenA}`)
    .attach('file', Buffer.from('NOT_A_PDF_HEADER_12345'), {
      filename: 'fake.pdf',
      contentType: 'application/pdf',
    });

  expect(res.statusCode).toBe(415);
  expect(res.body.message).toMatch(/signature/i);
});

test('POST /api/documents — oversized file (> 5 MB) is rejected with 413', async () => {
  const overLimitBuffer = Buffer.alloc(5 * 1024 * 1024 + 10, 'a');

  const res = await request(app)
    .post('/api/documents')
    .set('Authorization', `Bearer ${tokenA}`)
    .attach('file', overLimitBuffer, {
      filename: 'huge.txt',
      contentType: 'text/plain',
    });

  expect(res.statusCode).toBe(413);
  expect(res.body.success).toBe(false);
});

test('POST /api/documents — PDF with empty extracted text returns 422', async () => {
  mockPdfGetText.mockResolvedValueOnce({ text: '   \n  ', total: 1 });

  const res = await request(app)
    .post('/api/documents')
    .set('Authorization', `Bearer ${tokenA}`)
    .attach('file', Buffer.from('%PDF-1.4\nscanned image only'), {
      filename: 'scanned.pdf',
      contentType: 'application/pdf',
    });

  expect(res.statusCode).toBe(422);
  expect(res.body.message).toMatch(/no extractable text/i);
});

test('GET /api/documents and GET /api/documents/:id never return rawText', async () => {
  const upload = await request(app)
    .post('/api/documents')
    .set('Authorization', `Bearer ${tokenA}`)
    .attach('file', Buffer.from('Secret document text that must stay hidden'), {
      filename: 'notes.txt',
      contentType: 'text/plain',
    });

  const docId = upload.body.data.document.id;

  const listRes = await request(app)
    .get('/api/documents')
    .set('Authorization', `Bearer ${tokenA}`);

  expect(listRes.statusCode).toBe(200);
  expect(listRes.body.data.documents).toHaveLength(1);
  expect(listRes.body.data.documents[0]).not.toHaveProperty('rawText');
  expect(JSON.stringify(listRes.body)).not.toContain('Secret document text');

  const detailRes = await request(app)
    .get(`/api/documents/${docId}`)
    .set('Authorization', `Bearer ${tokenA}`);

  expect(detailRes.statusCode).toBe(200);
  expect(detailRes.body.data.document).not.toHaveProperty('rawText');
  expect(detailRes.body.data.job.status).toBe('pending');
  expect(JSON.stringify(detailRes.body)).not.toContain('Secret document text');
});

test('User A cannot read or delete User B document, and owner delete removes jobs', async () => {
  const uploadB = await request(app)
    .post('/api/documents')
    .set('Authorization', `Bearer ${tokenB}`)
    .attach('file', Buffer.from('User B private content'), {
      filename: 'b.txt',
      contentType: 'text/plain',
    });

  const docIdB = uploadB.body.data.document.id;
  expect(mockJobs.size).toBe(1);

  const readAsA = await request(app)
    .get(`/api/documents/${docIdB}`)
    .set('Authorization', `Bearer ${tokenA}`);
  expect(readAsA.statusCode).toBe(404);

  const deleteAsA = await request(app)
    .delete(`/api/documents/${docIdB}`)
    .set('Authorization', `Bearer ${tokenA}`);
  expect(deleteAsA.statusCode).toBe(404);
  expect(mockDocs.size).toBe(1);
  expect(mockJobs.size).toBe(1);

  // Owner B deletes their own document -> also removes Job
  const deleteAsB = await request(app)
    .delete(`/api/documents/${docIdB}`)
    .set('Authorization', `Bearer ${tokenB}`);
  expect(deleteAsB.statusCode).toBe(200);
  expect(mockDocs.size).toBe(0);
  expect(mockJobs.size).toBe(0);
});

test('/api/documents without token returns 401', async () => {
  const listRes = await request(app).get('/api/documents');
  const postRes = await request(app).post('/api/documents');
  const delRes = await request(app).delete('/api/documents/doc_123');

  expect(listRes.statusCode).toBe(401);
  expect(postRes.statusCode).toBe(401);
  expect(delRes.statusCode).toBe(401);
});
