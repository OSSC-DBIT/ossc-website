import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ADMIN, adminAgent, app, applicant, mockProviders, oauthSignIn, request } from './helpers.js';
import { DEFAULT_SETTINGS, Settings } from '../src/models/Settings.js';
import { Application } from '../src/models/Application.js';
import { useTestOutbox } from '../src/lib/mailer.js';

const FORM = {
  consent: true, fullName: 'Asha Rao', year: '1st', section: 'A', course: 'CSE', usn: 'REG12345',
  phone: '9876543210', languages: ['C'], about: 'I want to learn Linux and contribute to open source.',
};
const setDrive = (drive) =>
  Settings.findOneAndUpdate(
    { key: 'site' },
    { $set: { data: { ...DEFAULT_SETTINGS, recruitment: { open: true, closesAt: '', closedMessage: 'x', drive } } } },
    { upsert: true },
  );

async function decided(status, body = {}) {
  const admin = await adminAgent();
  const student = await applicant('a@example.com');
  const id = (await student.post('/api/apply').send(FORM)).body.application._id;
  const decision = (await admin.patch(`/api/applications/${id}`).send({ status, ...body })).body;
  return { admin, student, id, decision };
}

beforeEach(() => setDrive('2026'));
afterEach(() => useTestOutbox(null));

describe('sessions', () => {
  it('a password change signs out other sessions and keeps the current one', async () => {
    const agent = await adminAgent();
    const other = request.agent(app);
    await other.post('/api/auth/login').send({ email: ADMIN.email, password: ADMIN.password });
    expect((await other.get('/api/auth/me')).status).toBe(200);
    await agent.post('/api/auth/password').send({ currentPassword: ADMIN.password, newPassword: 'another-long-password' });
    expect((await other.get('/api/auth/me')).status).toBe(401);
    expect((await agent.get('/api/auth/me')).status).toBe(200);
  });
});

describe('a decision is final for its drive', () => {
  it('withdrawing after a rejection does not allow a new application in the same drive', async () => {
    const { student } = await decided('rejected', { notify: false });
    expect((await student.delete('/api/apply/mine')).status).toBe(204);
    expect(await Application.countDocuments()).toBe(0);
    expect((await student.get('/api/apply/mine')).body).toMatchObject({ application: null, locked: 'rejected' });
    expect((await student.post('/api/apply').send(FORM)).status).toBe(409);
    await setDrive('2027');
    expect((await student.post('/api/apply').send(FORM)).status).toBe(201);
  });

  it('a rejected applicant can apply again in the next drive, and the old application is kept', async () => {
    const { student } = await decided('rejected', { notify: false, reason: 'Practise more' });
    expect((await student.post('/api/apply').send(FORM)).status).toBe(409);
    await setDrive('2027');
    expect((await student.get('/api/apply/mine')).body.locked).toBeNull();
    const again = await student.post('/api/apply').send(FORM);
    expect(again.status).toBe(201);
    expect(again.body.application).toMatchObject({ status: 'pending', drive: '2027' });
    const stored = await Application.find().sort({ createdAt: 1 }).lean();
    expect(stored.map((a) => [a.drive, a.status])).toEqual([['2026', 'rejected'], ['2027', 'pending']]);
    expect(stored[0].history).toMatchObject([{ status: 'rejected', reason: 'Practise more', by: ADMIN.email }]);
    const mine = (await student.get('/api/apply/mine')).body;
    expect(mine.past).toMatchObject([{ drive: '2026', status: 'rejected' }]);
    // They may delete the old one; the current one stays.
    expect((await student.delete(`/api/apply/mine/${mine.past[0]._id}`)).status).toBe(204);
    expect((await student.get('/api/apply/mine')).body).toMatchObject({ past: [], application: { drive: '2027' } });
  });

  it('accepted for the test, then selected: two different emails', async () => {
    const outbox = [];
    useTestOutbox(outbox);
    const { admin, student, id, decision } = await decided('shortlisted', { nextTestDate: '2027-01-15', testTime: '14:30', testVenue: 'Lab <A-306>', reason: 'Bring your ID card' });
    expect(decision.notified).toBe('sent');
    expect(outbox[0].subject).toContain('accepted for the screening test');
    for (const text of ['write the screening test', 'Friday, 15 January 2027', '2:30 PM', 'Lab &lt;A-306&gt;', 'Bring your ID card', 'not the final selection']) expect(outbox[0].html).toContain(text);
    expect(outbox[0].html).not.toContain('Welcome to the club');

    const mine = (await student.get('/api/apply/mine')).body;
    expect(mine).toMatchObject({ locked: 'shortlisted', application: { status: 'shortlisted', test: { time: '2:30 PM', venue: 'Lab <A-306>' } } });
    const edit = await student.post('/api/apply').send(FORM);
    expect(edit.status).toBe(409);
    expect(edit.body.error).toContain('already been accepted');

    await admin.post(`/api/applications/${id}/resend-email`);
    expect(outbox[1].html).toBe(outbox[0].html);

    await admin.patch(`/api/applications/${id}`).send({ status: 'accepted' });
    expect(outbox).toHaveLength(3);
    expect(outbox[2].subject).toContain('You are selected');
    expect(outbox[2].html).toContain('Welcome to the club');
    expect((await admin.get('/api/applications/export')).text).toContain('Selected');
  });

  it('a test invitation works without details, refuses a bad time, and does not block the next drive', async () => {
    const outbox = [];
    useTestOutbox(outbox);
    const { admin, student, id } = await decided('shortlisted');
    expect(outbox[0].html).toContain('announce the test date');
    expect((await admin.patch(`/api/applications/${id}`).send({ status: 'shortlisted', testTime: '25:00' })).status).toBe(400);
    await setDrive('2027');
    expect((await student.post('/api/apply').send(FORM)).status).toBe(201);
  });

  it('a selected application stays locked in later drives', async () => {
    const { student } = await decided('accepted', { notify: false });
    await setDrive('2027');
    expect((await student.post('/api/apply').send(FORM)).status).toBe(409);
  });

  it('withdrawing before a decision allows applying again', async () => {
    const student = await applicant('a@example.com');
    await student.post('/api/apply').send(FORM);
    await student.delete('/api/apply/mine');
    expect((await student.post('/api/apply').send(FORM)).status).toBe(201);
  });

  it('connecting accounts cannot discard the record of a decision', async () => {
    const { student } = await decided('rejected', { notify: false });
    await student.delete('/api/apply/mine');
    const fresh = request.agent(app);
    mockProviders({ email: 'other@example.com', id: 'google-1' });
    await oauthSignIn(fresh, 'google');
    mockProviders({ email: 'a@example.com' }); // the rejected GitHub account
    const res = await oauthSignIn(fresh, 'github', 'good-code', '?mode=connect');
    expect(res.headers.location).toContain('account_in_use');
  });

  it('applicants never see reviewer details', async () => {
    const { student } = await decided('rejected', { notify: false, reason: 'Internal wording' });
    const { application } = (await student.get('/api/apply/mine')).body;
    expect(application.emailed).toBe(false);
    for (const key of ['history', 'decidedBy', 'notification']) expect(application).not.toHaveProperty(key);
  });
});

describe('decision emails', () => {
  it('a failed email can be sent again with the original feedback', async () => {
    useTestOutbox({ push() { throw new Error('smtp down'); } });
    const { admin, student, id, decision } = await decided('rejected', { reason: 'Practise more', nextTestDate: '2027-01-15' });
    expect(decision).toMatchObject({ changed: true, notified: 'failed', item: { notification: { status: 'failed' } } });

    const outbox = [];
    useTestOutbox(outbox);
    const res = await admin.post(`/api/applications/${id}/resend-email`);
    expect(res.body).toMatchObject({ notified: 'sent', item: { notification: { status: 'sent' } } });
    expect(outbox).toHaveLength(1);
    expect(outbox[0].html).toContain('Practise more');
    expect(outbox[0].html).toContain('15 January 2027');
    expect((await student.get('/api/apply/mine')).body.application.emailed).toBe(true);
  });

  it('a double click sends one email', async () => {
    const { admin, id } = await decided('accepted', { notify: false });
    await Application.updateOne({ _id: id }, { $set: { notification: { status: 'sending', at: new Date() } } });
    expect((await admin.post(`/api/applications/${id}/resend-email`)).status).toBe(409);
  });

  it('refuses when nothing was decided', async () => {
    const { admin, id } = await decided('under_review');
    expect((await admin.post(`/api/applications/${id}/resend-email`)).status).toBe(409);
  });
});

describe('audit log', () => {
  it('records successful admin writes without bodies, and is admin only', async () => {
    const admin = await adminAgent();
    await admin.post('/api/events').send({ title: 'Secret title', date: '2030-01-01' });
    await admin.post('/api/events').send({});
    await expect.poll(async () => (await admin.get('/api/audit')).body.items.length).toBe(1);
    const { items } = (await admin.get('/api/audit')).body;
    expect(items[0]).toMatchObject({ method: 'POST', path: '/api/events', adminEmail: ADMIN.email });
    expect(JSON.stringify(items)).not.toContain('Secret title');
    expect((await request(app).get('/api/audit')).status).toBe(401);
  });
});
