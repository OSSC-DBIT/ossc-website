import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { Settings, getSiteSettings } from '../models/Settings.js';
import { parse } from '../lib/util.js';
import { settingsInput } from '../lib/validators.js';

export const settingsRouter = Router();

settingsRouter.get('/', async (_req, res) => {
  res.json({ settings: await getSiteSettings() });
});

settingsRouter.put('/', requireAuth, async (req, res) => {
  const data = parse(settingsInput, req.body);
  // The current drive changes only through /api/drives, never from a page left open in a tab.
  const saved = await getSiteSettings();
  for (const slot of ['recruitment', 'coreRecruitment']) {
    const { drive, kind, positions } = saved[slot];
    data[slot] = { ...(data[slot] ?? saved[slot]), drive, kind, positions };
  }
  // Without a core team drive there is nothing to open.
  if (!data.coreRecruitment.drive) data.coreRecruitment.open = false;
  await Settings.findOneAndUpdate(
    { key: 'site' },
    { $set: { data } },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
  );
  res.json({ settings: await getSiteSettings() });
});
