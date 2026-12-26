import { Applicant } from '../models/Applicant.js';
import { Application } from '../models/Application.js';
import { Drive } from '../models/Drive.js';
import { Settings, getSiteSettings } from '../models/Settings.js';
import { HttpError } from '../lib/util.js';

/** Stands for the drive without a name in query strings. */
export const UNNAMED_DRIVE = '(unnamed)';

export async function currentDrive() {
  return (await getSiteSettings()).recruitment.drive || '';
}

async function setCurrentDrive(drive) {
  const data = await getSiteSettings();
  await Settings.updateOne({ key: 'site' }, { $set: { data: { ...data, recruitment: { ...data.recruitment, ...drive } } } }, { upsert: true });
}

/** Numbers only: nothing here identifies a person. */
async function summarize(drive) {
  const by = (field) => [{ $group: { _id: field, n: { $sum: 1 } } }];
  const [f] = await Application.aggregate([
    { $match: { drive } },
    {
      $facet: {
        range: [{ $group: { _id: null, total: { $sum: 1 }, firstAt: { $min: '$createdAt' }, lastAt: { $max: '$createdAt' } } }],
        byStatus: by('$status'),
        byYear: by('$year'),
        byCourse: by('$course'),
      },
    },
  ]);
  const toObj = (rows) => Object.fromEntries(rows.map((r) => [r._id ?? 'unknown', r.n]));
  const range = f.range[0];
  return {
    total: range?.total ?? 0,
    firstAt: range?.firstAt ?? null,
    lastAt: range?.lastAt ?? null,
    byStatus: toObj(f.byStatus),
    byYear: toObj(f.byYear),
    byCourse: toObj(f.byCourse),
  };
}

async function knownNames(current) {
  const [used, saved] = await Promise.all([Application.distinct('drive'), Drive.distinct('name')]);
  return [...new Set([current, ...used, ...saved])];
}

/** Every drive with its numbers, current one first, then newest. */
export async function listDrives() {
  const { recruitment } = await getSiteSettings();
  const current = recruitment.drive || '';
  const docs = new Map((await Drive.find().lean()).map((d) => [d.name, d]));
  const drives = await Promise.all(
    (await knownNames(current)).map(async (name) => {
      const doc = docs.get(name);
      const live = await summarize(name);
      // Applications deleted since the drive ended: the saved numbers are the true ones.
      const stats = doc?.snapshot && doc.snapshot.total > live.total ? doc.snapshot : live;
      const { kind, positions } = name === current ? recruitment : { kind: doc?.kind ?? 'members', positions: doc?.positions ?? [] };
      return { name, kind, positions, current: name === current, stored: live.total, startedAt: doc?.startedAt ?? stats.firstAt, endedAt: doc?.endedAt ?? null, purgedAt: doc?.purgedAt ?? null, ...stats };
    }),
  );
  const time = (d) => new Date(d.startedAt ?? 0).getTime();
  return drives.sort((a, b) => Number(b.current) - Number(a.current) || time(b) - time(a));
}

async function assertUnused(name, current, except) {
  if (name.toLowerCase() === UNNAMED_DRIVE) throw new HttpError(400, 'Choose another name');
  const taken = (await knownNames(current)).some((n) => n !== except && n.toLowerCase() === name.toLowerCase());
  if (taken) throw new HttpError(409, 'A drive with that name already exists');
}

/** Saves the numbers of a drive, never replacing them with smaller ones. */
async function saveSnapshot(name, extra = {}) {
  const doc = await Drive.findOne({ name }).lean();
  const live = await summarize(name);
  const snapshot = doc?.snapshot && doc.snapshot.total > live.total ? doc.snapshot : live;
  await Drive.updateOne({ name }, { $set: { snapshot, ...extra } }, { upsert: true });
  return live.total;
}

/** Ends the current drive (saving its numbers) and makes `name` the current one. */
export async function startDrive({ name, kind = 'members', positions = [] }) {
  const { recruitment } = await getSiteSettings();
  const current = recruitment.drive || '';
  await assertUnused(name, current);
  const now = new Date();
  if (current || (await Application.exists({ drive: current }))) await saveSnapshot(current, { endedAt: now, kind: recruitment.kind, positions: recruitment.positions });
  await Drive.create({ name, kind, positions, startedAt: now });
  await setCurrentDrive({ drive: name, kind, positions });
}

/** Renames a drive; for a core team drive, `positions` replaces the ones people can choose. */
export async function renameDrive(from, to, positions) {
  const current = await currentDrive();
  if (!(await knownNames(current)).includes(from)) throw new HttpError(404, 'Drive not found');
  await assertUnused(to, current, from);
  await Application.updateMany({ drive: from }, { $set: { drive: to } }, { timestamps: false });
  await Applicant.updateMany({ 'lastDecision.drive': from }, { $set: { 'lastDecision.drive': to } });
  await Drive.updateOne({ name: from }, { $set: { name: to } }, { upsert: true });
  if (positions) await Drive.updateOne({ name: to, kind: 'core' }, { $set: { positions } });
  const isCore = (await getSiteSettings()).recruitment.kind === 'core';
  if (from === current) await setCurrentDrive({ drive: to, ...(positions && isCore ? { positions } : {}) });
}

/** Deletes the applications of a finished drive, keeping its statistics. */
export async function purgeDrive(name) {
  const current = await currentDrive();
  if (name === current) throw new HttpError(400, 'This is the current drive. Start a new one first.');
  if (!(await knownNames(current)).includes(name)) throw new HttpError(404, 'Drive not found');
  await saveSnapshot(name, { purgedAt: new Date() });
  const { deletedCount } = await Application.deleteMany({ drive: name });
  return deletedCount;
}
