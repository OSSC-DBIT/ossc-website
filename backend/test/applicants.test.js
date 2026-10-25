import { beforeEach, describe, expect, it } from 'vitest';
import { adminAgent, app, applicant, oauthConnect, request } from './helpers.js';
import { DEFAULT_SETTINGS, Settings } from '../src/models/Settings.js';
import { Applicant } from '../src/models/Applicant.js';
import { Application } from '../src/models/Application.js';

const FORM = {
  consent: true, fullName: 'Asha Rao', year: '1st', section: 'A', course: 'CSE', usn: 'REG2026001',
  phone: '9876543210', languages: ['C'], about: 'I want to learn Linux and contribute to open source.',
};

describe('admin: sign-ins (applicants)', () => {
  beforeEach(() =>
    Settings.findOneAndUpdate({ key: 'site' }, { $set: { data: { ...DEFAULT_SETTINGS, recruitment: { open: true, closesAt: '', closedMessage: '' } } } }, { upsert: true }),
  );

  async function seed() {
    const applied = await applicant('applied@example.com', 'github', { login: 'applied-gh', id: 'gh-a' });
    await applied.post('/api/apply').send(FORM);
    const lurker = await applicant('lurker@gmail.com', 'google', { id: 'g-l', name: 'Only Signed In' });
    await oauthConnect(lurker, 'linkedin', { email: 'lurker@gmail.com', id: 'li-l' });
    await applicant('li@example.com', 'linkedin', { id: 'li-2' });
    return { applied, lurker };
  }

  it('lists everyone who signed in, with methods, login counts and application status', async () => {
    await seed();
    const admin = await adminAgent();
    const res = await admin.get('/api/applicants');
    expect(res.body.summary).toMatchObject({ total: 3, applied: 1, notApplied: 2, byProvider: { github: 1, google: 1, linkedin: 2 } });
    const lurker = res.body.items.find((a) => a.primaryEmail === 'lurker@gmail.com');
    expect(lurker.identities.map((i) => i.provider).sort()).toEqual(['google', 'linkedin']);
    expect(lurker).toMatchObject({ lastLoginProvider: 'google', loginCount: 1, name: 'Only Signed In' });
    expect(lurker.application).toBeUndefined();
    expect(res.body.items.find((a) => a.primaryEmail === 'applied@example.com').application.status).toBe('pending');
  });

  it('counts repeat sign-ins and records the last method', async () => {
    await applicant('twice@example.com', 'google', { id: 'g-2' });
    await applicant('twice@example.com', 'google', { id: 'g-2' });
    const a = await Applicant.findOne({ primaryEmail: 'twice@example.com' });
    expect(a.loginCount).toBe(2);
    expect(a.lastLoginProvider).toBe('google');
  });

  it('filters by applied / not applied, provider and search', async () => {
    await seed();
    const admin = await adminAgent();
    const emails = async (q) => (await admin.get(`/api/applicants?${q}`)).body.items.map((a) => a.primaryEmail).sort();
    expect(await emails('applied=no')).toEqual(['li@example.com', 'lurker@gmail.com']);
    expect(await emails('applied=yes')).toEqual(['applied@example.com']);
    expect(await emails('provider=linkedin')).toEqual(['li@example.com', 'lurker@gmail.com']);
    expect(await emails('q=applied-gh')).toEqual(['applied@example.com']);
  });

  it('exports sign-ins as CSV', async () => {
    await seed();
    const admin = await adminAgent();
    const csv = await admin.get('/api/applicants/export?applied=no');
    expect(csv.headers['content-type']).toMatch(/text\/csv/);
    expect(csv.text).toContain('lurker@gmail.com');
    expect(csv.text).toContain('not applied');
    expect(csv.text).not.toContain('applied@example.com');
  });

  it('deleting a person removes their record, application and session', async () => {
    const { applied } = await seed();
    const admin = await adminAgent();
    const target = (await admin.get('/api/applicants?q=applied@example.com')).body.items[0];
    const res = await admin.delete(`/api/applicants/${target._id}`);
    expect(res.body).toEqual({ deleted: { applicant: 1, applications: 1 } });
    expect(await Application.countDocuments()).toBe(0);
    expect(await Applicant.exists({ primaryEmail: 'applied@example.com' })).toBeNull();
    // Their open session no longer works.
    expect((await applied.get('/api/apply/mine')).status).toBe(401);
    expect((await admin.delete(`/api/applicants/${target._id}`)).status).toBe(404);
  });

  it('purges sign-ins that never applied, keeping applicants', async () => {
    await seed();
    const admin = await adminAgent();
    expect((await admin.post('/api/applicants/purge-unapplied').send({ olderThanDays: 0 })).body).toEqual({ deleted: 2 });
    expect((await Applicant.find().lean()).map((a) => a.primaryEmail)).toEqual(['applied@example.com']);
  });

  it('is admin only', async () => {
    expect((await request(app).get('/api/applicants')).status).toBe(401);
    const student = await applicant('s@example.com');
    expect((await student.get('/api/applicants')).status).toBe(401);
  });
});
