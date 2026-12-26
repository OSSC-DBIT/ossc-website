import { Applicant } from '../models/Applicant.js';
import { Application } from '../models/Application.js';
import { Drive } from '../models/Drive.js';
import { Settings, getSiteSettings } from '../models/Settings.js';
import { windowState } from '../lib/application.js';
import { HttpError } from '../lib/util.js';

/** Stands for the drive without a name in query strings. */
export const UNNAMED_DRIVE = '(unnamed)';

const SLOTS = { members: 'recruitment', core: 'coreRecruitment' };

/** The current drives: always one for members, plus the core team one when there is one. */
export function currentSlots(settings) {
  return [settings.recruitment, ...(settings.coreRecruitment.drive ? [settings.coreRecruitment] : [])];
}

/** Names of the current drives. */
export async function currentDrives() {
  return currentSlots(await getSiteSettings()).map((s) => s.drive || '');
}

async function setSlot(kind, values) {
  const data = await getSiteSettings();
  const slot = SLOTS[kind];
  await Settings.updateOne({ key: 'site' }, { $set: { data: { ...data, [slot]: { ...data[slot], ...values } } } }, { upsert: true });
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
  const names = new Set([...current.filter(Boolean), ...used, ...saved]);
  // A new site starts in a drive without a name; leave it out once there is anything else.
  return names.size ? [...names] : current;
}

/** Every drive with its numbers, current ones first, then newest. */
export async function listDrives() {
  const slots = currentSlots(await getSiteSettings());
  const docs = new Map((await Drive.find().lean()).map((d) => [d.name, d]));
  const drives = await Promise.all(
    (await knownNames(slots.map((s) => s.drive || ''))).map(async (name) => {
      const doc = docs.get(name);
      const live = await summarize(name);
      // Applications deleted since the drive ended: the saved numbers are the true ones.
      const stats = doc?.snapshot && doc.snapshot.total > live.total ? doc.snapshot : live;
      const slot = slots.find((s) => (s.drive || '') === name);
      const { kind, positions } = slot ?? { kind: doc?.kind ?? 'members', positions: doc?.positions ?? [] };
      return { name, kind, positions, current: Boolean(slot), open: Boolean(slot) && windowState(slot).open, stored: live.total, startedAt: doc?.startedAt ?? stats.firstAt, endedAt: doc?.endedAt ?? null, purgedAt: doc?.purgedAt ?? null, ...stats };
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

/**
 * Ends the current drive of the same kind (saving its numbers) and makes `name` the current one.
 * A members drive and a core team drive can run side by side.
 */
export async function startDrive({ name, kind = 'members', positions = [] }) {
  const settings = await getSiteSettings();
  await assertUnused(name, currentSlots(settings).map((s) => s.drive || ''));
  const old = settings[SLOTS[kind]];
  const now = new Date();
  if (old.drive || (kind === 'members' && (await Application.exists({ drive: '' })))) {
    await saveSnapshot(old.drive, { endedAt: now, kind, positions: old.positions });
  }
  await Drive.create({ name, kind, positions, startedAt: now });
  await setSlot(kind, { drive: name, positions });
}

/** Ends the core team drive without starting another one. */
export async function endCoreDrive() {
  const { coreRecruitment: core } = await getSiteSettings();
  if (!core.drive) throw new HttpError(404, 'There is no core team drive');
  await saveSnapshot(core.drive, { endedAt: new Date(), kind: 'core', positions: core.positions });
  await setSlot('core', { drive: '', positions: [], open: false, closesAt: '' });
}

/** Renames a drive; for a core team drive, `positions` replaces the ones people can choose. */
export async function renameDrive(from, to, positions) {
  const slots = currentSlots(await getSiteSettings());
  const current = slots.map((s) => s.drive || '');
  if (!current.includes(from) && !(await knownNames(current)).includes(from)) throw new HttpError(404, 'Drive not found');
  await assertUnused(to, current, from);
  await Application.updateMany({ drive: from }, { $set: { drive: to } }, { timestamps: false });
  await Applicant.updateMany({ 'lastDecision.drive': from }, { $set: { 'lastDecision.drive': to } });
  await Applicant.updateMany({ 'withdrawn.drive': from }, { $set: { 'withdrawn.$[w].drive': to } }, { arrayFilters: [{ 'w.drive': from }] });
  await Drive.updateOne({ name: from }, { $set: { name: to } }, { upsert: true });
  if (positions) await Drive.updateOne({ name: to, kind: 'core' }, { $set: { positions } });
  const slot = slots.find((s) => (s.drive || '') === from);
  if (slot) await setSlot(slot.kind, { drive: to, ...(positions && slot.kind === 'core' ? { positions } : {}) });
}

/** Deletes the applications of a finished drive, keeping its statistics. */
export async function purgeDrive(name) {
  const current = await currentDrives();
  if (current.includes(name)) throw new HttpError(400, 'This is a current drive. End it or start a new one first.');
  if (!(await knownNames(current)).includes(name)) throw new HttpError(404, 'Drive not found');
  await saveSnapshot(name, { purgedAt: new Date() });
  const { deletedCount } = await Application.deleteMany({ drive: name });
  return deletedCount;
}
