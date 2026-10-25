import { Router } from 'express';
import multer from 'multer';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { config } from '../config.js';
import { requireAuth } from '../middleware/auth.js';
import { HttpError } from '../lib/util.js';

// Raster images only. SVG is deliberately excluded because it can carry script.
const SIGNATURES = [
  { ext: 'png', test: (b) => b.length > 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  { ext: 'jpg', test: (b) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { ext: 'gif', test: (b) => b.length > 6 && ['GIF87a', 'GIF89a'].includes(b.subarray(0, 6).toString('ascii')) },
  {
    ext: 'webp',
    test: (b) => b.length > 12 && b.subarray(0, 4).toString('ascii') === 'RIFF' && b.subarray(8, 12).toString('ascii') === 'WEBP',
  },
];

export function detectImage(buffer) {
  return SIGNATURES.find((s) => s.test(buffer))?.ext || null;
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: config.maxUploadMb * 1024 * 1024, files: 1 },
});

export const uploadsRouter = Router();

uploadsRouter.post('/', requireAuth, upload.single('file'), async (req, res) => {
  if (!req.file) throw new HttpError(400, 'No file uploaded (field name "file")');
  // Trust the bytes, not the client-supplied filename or MIME type.
  const ext = detectImage(req.file.buffer);
  if (!ext) throw new HttpError(415, 'Only PNG, JPEG, GIF and WebP images are allowed');
  const name = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}.${ext}`;
  await fs.mkdir(config.uploadDir, { recursive: true });
  await fs.writeFile(path.join(config.uploadDir, name), req.file.buffer);
  res.status(201).json({ url: `/uploads/${name}` });
});
