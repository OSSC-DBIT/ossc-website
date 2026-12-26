import { beforeEach, describe, expect, it } from 'vitest';
import mongoose from 'mongoose';
import { adminAgent, app, applicant, request } from './helpers.js';
import { connectDb } from '../src/db.js';
import { DEFAULT_SETTINGS, Settings } from '../src/models/Settings.js';
import { Application } from '../src/models/Application.js';

const FORM = {
  consent: true, fullName: 'Asha Rao', year: '1st', section: 'A', course: 'CSE', usn: 'REG12345',
  phone: '9876543210', languages: ['C'], about: 'I want to learn Linux and contribute to open source.',
};
const OTHER = { ...FORM, fullName: 'Ravi K', usn: 'REG99999', phone: '9123456780' };

beforeEach(() => Settings.create({ key: 'site', data: { ...DEFAULT_SETTINGS, recruitment: { open: true, closesAt: '', closedMessage: 'x', drive: '' } } }));

describe('drives', () => {
  it('starting a drive archives the old one with its applications and numbers', async () => {
    const admin = await adminAgent();
    const student = await applicant('a@example.com');
    await student.post('/api/apply').send(FORM);
    await (await applicant('b@example.com')).post('/api/apply').send(OTHER);
    expect((await admin.post('/api/drives/rename').send({ from: '', to: '2026' })).status).toBe(200);
    const started = await admin.post('/api/drives').send({ name: '2027' });
    expect(started.status).toBe(201);
    expect(started.body.items.map((d) => [d.name, d.current, d.total])).toEqual([['2027', true, 0], ['2026', false, 2]]);

    // Same person, same USN and phone: allowed in the new drive.
    expect((await student.post('/api/apply').send(FORM)).status).toBe(201);
    const count = async (q) => (await admin.get(`/api/applications?${q}`)).body.items.length;
    expect(await count('drive=2026')).toBe(2);
    expect(await count('drive=2027')).toBe(1);
    expect(await count('')).toBe(3);
    expect((await admin.get('/api/applications/stats?drive=2027')).body.total).toBe(1);
    expect((await admin.get('/api/applications/export?drive=2026')).text).toContain('"2026"');

    const { _id } = (await admin.get('/api/applications?drive=2027')).body.items[0];
    expect((await admin.get(`/api/applications/${_id}`)).body.others).toMatchObject([{ drive: '2026', status: 'pending' }]);
    const signins = (await admin.get('/api/applicants')).body;
    expect(signins.summary).toMatchObject({ total: 2, applied: 2, notApplied: 0 });
    expect(signins.items.find((r) => r.primaryEmail === 'a@example.com')).toMatchObject({ applicationCount: 2, application: { drive: '2027' } });
  });

  it('keeps the statistics after the applications are deleted', async () => {
    const admin = await adminAgent();
    await (await applicant('a@example.com')).post('/api/apply').send(FORM);
    await admin.post('/api/drives/rename').send({ from: '', to: '2026' });
    expect((await admin.post('/api/drives/purge').send({ name: '2026' })).status).toBe(400);
    await admin.post('/api/drives').send({ name: '2027' });
    const res = await admin.post('/api/drives/purge').send({ name: '2026' });
    expect(res.body.deleted).toBe(1);
    expect(await Application.countDocuments()).toBe(0);
    expect(res.body.items[1]).toMatchObject({ name: '2026', total: 1, stored: 0, byYear: { '1st': 1 } });
    expect(JSON.stringify(res.body)).not.toContain('Asha');
  });

  it('refuses duplicate names, and saving site content does not change the drive', async () => {
    const admin = await adminAgent();
    await admin.post('/api/drives').send({ name: 'Jan 2027' });
    expect((await admin.post('/api/drives').send({ name: 'jan 2027' })).status).toBe(409);
    expect((await admin.post('/api/drives').send({ name: ' ' })).status).toBe(400);
    const { settings } = (await admin.get('/api/settings')).body;
    const saved = await admin.put('/api/settings').send({ ...settings, recruitment: { ...settings.recruitment, drive: 'stale' } });
    expect(saved.body.settings.recruitment.drive).toBe('Jan 2027');
    expect((await request(app).get('/api/drives')).status).toBe(401);
  });

  it('upgrades a database from before drives: old unique indexes go, applications are kept', async () => {
    const student = await applicant('a@example.com');
    await student.post('/api/apply').send(FORM);
    await Application.collection.updateMany({}, { $unset: { drive: 1 } });
    await Application.collection.dropIndexes();
    await Application.collection.createIndex({ usn: 1 }, { unique: true });
    await Application.collection.createIndex({ applicant: 1 }, { unique: true });
    await connectDb(mongoose.connection.client.s?.url);
    const admin = await adminAgent();
    await admin.post('/api/drives').send({ name: '2027' });
    expect((await student.post('/api/apply').send(FORM)).status).toBe(201);
    expect((await admin.get('/api/applications?drive=(unnamed)')).body.items).toHaveLength(1);
  });
});

describe('blocking', () => {
  it('blocks someone from their application, also through another account with the same USN', async () => {
    const admin = await adminAgent();
    const student = await applicant('a@example.com');
    const { _id } = (await student.post('/api/apply').send(FORM)).body.application;
    const block = await admin.post('/api/blocks').send({ applicationId: _id, reason: 'Fake details' });
    expect(block.status).toBe(201);
    expect(block.body.item).toMatchObject({ name: 'Asha Rao', emails: ['a@example.com'], usns: ['REG12345'] });
    expect((await admin.post('/api/blocks').send({ applicationId: _id })).status).toBe(409);

    const refused = await student.post('/api/apply').send(FORM);
    expect(refused.status).toBe(403);
    expect(refused.body.error).not.toContain('Fake');
    const mine = await student.get('/api/apply/mine');
    expect(mine.body.blocked).toBe(true);
    expect(JSON.stringify(mine.body)).not.toContain('Fake');

    const second = await applicant('new@example.com');
    expect((await second.post('/api/apply').send({ ...FORM, phone: '9000000001' })).status).toBe(403);
    // Someone else is not affected.
    expect((await (await applicant('b@example.com', 'github', { login: 'ravi-k' })).post('/api/apply').send(OTHER)).status).toBe(201);

    expect((await admin.get('/api/applications?q=asha')).body.items[0].blocked).toBe(true);
    expect((await admin.get('/api/applicants?q=b@example.com')).body.items[0].blocked).toBe(false);
    expect((await admin.get(`/api/applications/${_id}`)).body.block.reason).toBe('Fake details');
  });

  it('survives deleting the person, and unblocking lets them apply again', async () => {
    const admin = await adminAgent();
    await applicant('a@example.com');
    const row = (await admin.get('/api/applicants')).body.items[0];
    const { item } = (await admin.post('/api/blocks').send({ applicantId: row._id })).body;
    await admin.delete(`/api/applicants/${row._id}`);
    const back = await applicant('a@example.com');
    expect((await back.post('/api/apply').send(FORM)).status).toBe(403);
    expect((await admin.delete(`/api/blocks/${item._id}`)).status).toBe(204);
    expect((await back.post('/api/apply').send(FORM)).status).toBe(201);
  });

  it('accepts typed-in details, normalised, and needs at least one', async () => {
    const admin = await adminAgent();
    expect((await admin.post('/api/blocks').send({ reason: 'x' })).status).toBe(400);
    expect((await admin.post('/api/blocks').send({ phone: '123' })).status).toBe(400);
    const res = await admin.post('/api/blocks').send({ phone: '+91 98765 43210', github: 'https://github.com/Some-One/' });
    expect(res.body.item).toMatchObject({ phones: ['9876543210'], githubLogins: ['some-one'] });
    expect((await (await applicant('z@example.com')).post('/api/apply').send(FORM)).status).toBe(403);
    expect((await request(app).get('/api/blocks')).status).toBe(401);
  });
});

describe('a members drive and a core team drive at the same time', () => {
  const CORE = { ...FORM, kind: 'core', position: 'Events', experience: 'I organised two college events last year.' };
  const open = async (admin, slots) => {
    const { settings } = (await admin.get('/api/settings')).body;
    for (const [slot, value] of Object.entries(slots)) settings[slot].open = value;
    return (await admin.put('/api/settings').send(settings)).body.settings;
  };
  const both = async () => {
    const admin = await adminAgent();
    await admin.post('/api/drives').send({ name: 'Members 27' });
    await admin.post('/api/drives').send({ name: 'Core 27', kind: 'core', positions: ['Events'] });
    await open(admin, { recruitment: true, coreRecruitment: true });
    return admin;
  };

  it('keeps both current, and one person can apply to each', async () => {
    const admin = await both();
    const items = (await admin.get('/api/drives')).body.items;
    expect(items.map((d) => [d.name, d.kind, d.current, d.open]).sort()).toEqual([['Core 27', 'core', true, true], ['Members 27', 'members', true, true]]);
    expect((await request(app).get('/api/apply/options')).body.drives.map((d) => [d.kind, d.window.open, d.positions])).toEqual([['members', true, []], ['core', true, ['Events']]]);

    const student = await applicant('a@example.com');
    expect((await student.post('/api/apply').send({ ...FORM, kind: 'members' })).body.application).toMatchObject({ drive: 'Members 27', kind: 'members' });
    expect((await student.post('/api/apply').send(CORE)).body.application).toMatchObject({ drive: 'Core 27', kind: 'core', position: 'Events' });
    const mine = (await student.get('/api/apply/mine?kind=core')).body;
    expect(mine).toMatchObject({ kind: 'core', application: { drive: 'Core 27' }, past: [] });
    expect(mine.applied.sort()).toEqual(['core', 'members']);
    expect((await student.get('/api/apply/mine')).body.application.drive).toBe('Members 27');
    expect((await student.get('/api/apply/mine?kind=x')).status).toBe(400);
  });

  it('opens and closes each on its own', async () => {
    const admin = await both();
    await open(admin, { coreRecruitment: false });
    const student = await applicant('a@example.com');
    expect((await student.post('/api/apply').send(CORE)).status).toBe(403);
    expect((await student.post('/api/apply').send({ ...FORM, kind: 'members' })).status).toBe(201);
    await open(admin, { recruitment: false, coreRecruitment: true });
    expect((await student.get('/api/apply/mine')).body.kind).toBe('core');
    expect((await student.post('/api/apply').send(CORE)).status).toBe(201);
  });

  it('remembers a withdrawn decision in each drive', async () => {
    const admin = await both();
    const student = await applicant('a@example.com');
    for (const form of [{ ...FORM, kind: 'members' }, CORE]) {
      const { _id } = (await student.post('/api/apply').send(form)).body.application;
      await Application.updateOne({ _id }, { $set: { status: 'rejected' } });
      expect((await student.delete(`/api/apply/mine?kind=${form.kind}`)).status).toBe(204);
    }
    await admin.post('/api/drives/rename').send({ from: 'Members 27', to: 'Members 2027' });
    expect((await student.post('/api/apply').send({ ...FORM, kind: 'members' })).status).toBe(409);
    expect((await student.post('/api/apply').send(CORE)).status).toBe(409);
  });

  it('ends one without touching the other', async () => {
    const admin = await both();
    const student = await applicant('a@example.com');
    await student.post('/api/apply').send(CORE);
    await student.post('/api/apply').send({ ...FORM, kind: 'members' });
    expect((await admin.post('/api/drives/purge').send({ name: 'Core 27' })).status).toBe(400);
    const items = (await admin.post('/api/drives/end-core')).body.items;
    expect(items.map((d) => [d.name, d.current, d.total])).toEqual([['Members 27', true, 1], ['Core 27', false, 1]]);
    expect((await admin.post('/api/drives/end-core')).status).toBe(404);
    expect((await open(admin, { coreRecruitment: true })).coreRecruitment.open).toBe(false);
    expect((await student.get('/api/apply/mine?kind=core')).body).toMatchObject({ application: null, past: [{ drive: 'Core 27' }] });
    expect((await request(app).get('/api/apply/options')).body.drives).toHaveLength(1);
  });

  it('upgrades a site whose single drive was a core team one', async () => {
    await Settings.updateOne({ key: 'site' }, { $set: { data: { ...DEFAULT_SETTINGS, coreRecruitment: undefined, recruitment: { open: true, closesAt: '', closedMessage: 'x', drive: 'Core 26', kind: 'core', positions: ['Events'] } } } });
    const { settings } = (await request(app).get('/api/settings')).body;
    expect(settings.recruitment).toMatchObject({ open: false, drive: '', kind: 'members' });
    expect(settings.coreRecruitment).toMatchObject({ open: true, drive: 'Core 26', kind: 'core', positions: ['Events'] });
  });
});

describe('consent at sign-in', () => {
  it('is required, and stored with the applicant', async () => {
    const res = await request(app).get('/api/apply/oauth/google/start');
    expect(res.headers.location).toBe('/apply?error=consent_required');
    await applicant('a@example.com');
    const saved = await mongoose.connection.collection('applicants').findOne({ primaryEmail: 'a@example.com' });
    expect(saved.consent.version).toBeTruthy();
    expect(saved.consent.acceptedAt).toBeInstanceOf(Date);
  });
});
