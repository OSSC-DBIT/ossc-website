import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { parse } from '../lib/util.js';
import { endCoreDrive, listDrives, purgeDrive, renameDrive, startDrive } from '../services/drives.js';

export const drivesRouter = Router();
drivesRouter.use(requireAuth);

const newName = z.string().trim().min(1, 'Enter a name').max(60);
const positions = z.array(z.string().trim().min(1).max(60)).max(20).transform((list) => [...new Set(list)]);
const newDrive = z
  .object({ name: newName, kind: z.enum(['members', 'core']).default('members'), positions: positions.default([]) })
  .refine((d) => d.kind !== 'core' || d.positions.length > 0, { path: ['positions'], message: 'Add at least one position' })
  .transform((d) => (d.kind === 'core' ? d : { ...d, positions: [] }));
const existing = z.string().max(60); // may be empty: the drive that was never named

drivesRouter.get('/', async (_req, res) => {
  res.json({ items: await listDrives() });
});

drivesRouter.post('/', async (req, res) => {
  await startDrive(parse(newDrive, req.body));
  res.status(201).json({ items: await listDrives() });
});

drivesRouter.post('/rename', async (req, res) => {
  const input = parse(z.object({ from: existing, to: newName, positions: positions.refine((p) => p.length > 0, 'Add at least one position').optional() }), req.body);
  await renameDrive(input.from, input.to, input.positions);
  res.json({ items: await listDrives() });
});

/** Ends the core team drive. The members drive ends when the next one starts. */
drivesRouter.post('/end-core', async (_req, res) => {
  await endCoreDrive();
  res.json({ items: await listDrives() });
});

drivesRouter.post('/purge', async (req, res) => {
  const deleted = await purgeDrive(parse(z.object({ name: existing }), req.body).name);
  res.json({ deleted, items: await listDrives() });
});
