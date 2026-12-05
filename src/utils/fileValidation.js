/**
 * src/utils/fileValidation.js
 *
 * Filename sanitization, magic-byte / real-content validation,
 * and text extraction for PDF (pdf-parse v2) and TXT uploads.
 */

import path from 'node:path';
import { PDFParse } from 'pdf-parse';
import { env } from '../config/env.js';
import { createError } from '../middleware/errorHandler.js';

const PDF_SIGNATURE = '%PDF-';

/**
 * Strips directory paths and unsafe characters from an uploaded filename.
 */
export function sanitizeFilename(name) {
  const base = path.basename(String(name || 'document'));
  const cleaned = base
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^[_.-]+/, '')
    .slice(0, 120);

  return cleaned || 'document';
}

/**
 * Validates real file contents (not just mimetype/extension) and extracts plain text.
 * Enforces configured page count and extracted text length caps.
 */
export async function validateAndExtractText(file) {
  const maxChars = Number(env.MAX_EXTRACTED_TEXT_CHARS);
  const maxPages = Number(env.MAX_PDF_PAGES);
  const ext = path.extname(file.originalname || '').toLowerCase();

  if (file.mimetype === 'application/pdf' || ext === '.pdf') {
    // Verify real PDF header bytes
    if (file.buffer.subarray(0, 5).toString('ascii') !== PDF_SIGNATURE) {
      throw createError(415, 'Invalid PDF file signature');
    }

    const parser = new PDFParse({ data: file.buffer });
    let result;
    try {
      result = await parser.getText();
    } catch {
      throw createError(422, 'Could not parse PDF document');
    } finally {
      await parser.destroy().catch(() => {});
    }

    const pageCount = result?.total ?? result?.pages?.length ?? 0;
    if (pageCount > maxPages) {
      throw createError(422, `PDF exceeds maximum allowed page count of ${maxPages}`);
    }

    const text = (result?.text || '').trim();
    if (!text) {
      throw createError(422, 'PDF contains no extractable text');
    }

    if (text.length > maxChars) {
      throw createError(422, `Extracted text exceeds maximum length of ${maxChars} characters`);
    }

    return { mimeType: 'application/pdf', rawText: text };
  }

  if (file.mimetype === 'text/plain' || ext === '.txt') {
    // Reject binary files disguised as .txt
    if (file.buffer.includes(0x00)) {
      throw createError(415, 'Invalid text file: binary content detected');
    }

    const text = file.buffer.toString('utf8').trim();
    if (!text) {
      throw createError(422, 'Text file is empty');
    }

    if (text.length > maxChars) {
      throw createError(422, `Extracted text exceeds maximum length of ${maxChars} characters`);
    }

    return { mimeType: 'text/plain', rawText: text };
  }

  throw createError(415, 'Unsupported file type. Only PDF and TXT files are allowed');
}
