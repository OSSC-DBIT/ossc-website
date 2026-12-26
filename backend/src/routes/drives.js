import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { parse } from '../lib/util.js';
import { listDrives, purgeDrive, renameDrive, startDrive } from '../services/drives.js';

export const drivesRouter = Router();
drivesRouter.use(requireAuth);

const newName = z.string().trim().min(1, 'Enter a name').max(60);
const existing = z.string().max(60); // may be empty: the drive that was never named

drivesRouter.get('/', async (_req, res) => {
  res.json({ items: await listDrives() });
});

drivesRouter.post('/', async (req, res) => {
  await startDrive(parse(z.object({ name: newName }), req.body).name);
  res.status(201).json({ items: await listDrives() });
});

drivesRouter.post('/rename', async (req, res) => {
  const { from, to } = parse(z.object({ from: existing, to: newName }), req.body);
  await renameDrive(from, to);
  res.json({ items: await listDrives() });
});

drivesRouter.post('/purge', async (req, res) => {
  const deleted = await purgeDrive(parse(z.object({ name: existing }), req.body).name);
  res.json({ deleted, items: await listDrives() });
});
