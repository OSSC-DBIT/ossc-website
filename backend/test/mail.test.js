import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import nodemailer from 'nodemailer';
import { config } from '../src/config.js';
import { ADMIN, adminAgent, app, applicant, request } from './helpers.js';
import { DEFAULT_SETTINGS, Settings } from '../src/models/Settings.js';
import { Mail } from '../src/models/Mail.js';
import { emailLayout, resetMailTransport, sendMail, useTestOutbox } from '../src/lib/mailer.js';
import { processMail, resumeMail } from '../src/services/mail.js';

const FORM = {
  consent: true, fullName: 'Asha Rao', year: '1st', section: 'A', course: 'CSE', usn: 'REG12345',
  phone: '9876543210', languages: ['C'], about: 'I want to learn Linux and contribute to open source.',
};
const OTHER = { ...FORM, fullName: 'Ravi K', usn: 'REG99999', phone: '9123456780' };
const setRecruitment = (r) =>
  Settings.findOneAndUpdate({ key: 'site' }, { $set: { data: { ...DEFAULT_SETTINGS, recruitment: { ...DEFAULT_SETTINGS.recruitment, open: true, drive: '2027', ...r } } } }, { upsert: true });
const message = (extra = {}) => ({ requestId: `req-${Math.random()}`, subject: 'Session for {name}', body: 'Hey {name},\n\nCome <b>today</b>: https://ossc.example/x.', audience: { type: 'applicants' }, ...extra });

let outbox;
beforeEach(async () => {
  outbox = [];
  useTestOutbox(outbox);
  await setRecruitment({});
});
afterEach(() => useTestOutbox(null));

describe('admin mail', () => {
  it('sends one personal email per matching person, once', async () => {
    const admin = await adminAgent();
    const a = await applicant('a@example.com');
    const id = (await a.post('/api/apply').send(FORM)).body.application._id;
    await (await applicant('b@example.com', 'github', { login: 'ravi' })).post('/api/apply').send(OTHER);
    await applicant('c@example.com', 'github', { login: 'cee' });

    const count = async (audience) => (await admin.post('/api/mail/audience').send(audience)).body.count;
    expect(await count({ type: 'applicants' })).toBe(2);
    expect(await count({ type: 'applicants', drive: '2027', statuses: ['accepted'] })).toBe(0);
    expect(await count({ type: 'not_applied' })).toBe(1);
    expect(await count({ type: 'admins' })).toBe(1);
    expect(await count({ type: 'emails', emails: ['X@example.com', 'x@example.com '] })).toBe(1);

    const body = message();
    expect((await admin.post('/api/mail').send(body)).status).toBe(201);
    expect((await admin.post('/api/mail').send(body)).status).toBe(409);
    await processMail();
    expect(outbox.map((m) => m.to).sort()).toEqual(['a@example.com', 'b@example.com']);
    const mail = outbox.find((m) => m.to === 'a@example.com');
    expect(mail.subject).toBe('Session for Asha');
    expect(mail.html).toContain('Come &lt;b&gt;today&lt;/b&gt;: <a href="https://ossc.example/x"');
    expect(mail.text).toContain('Come <b>today</b>: https://ossc.example/x.');
    expect(mail.html).not.toContain('b@example.com');
    const [item] = (await admin.get('/api/mail')).body.items;
    expect(item).toMatchObject({ status: 'done', total: 2, sent: 2, failed: 0, by: ADMIN.email });
    expect(JSON.stringify(item)).not.toContain('a@example.com');

    // Blocked people are left out, and deleting a person removes their address from the record.
    await admin.post('/api/blocks').send({ applicationId: id });
    expect(await count({ type: 'applicants' })).toBe(1);
    const person = (await admin.get('/api/applicants?q=b@example.com')).body.items[0];
    await admin.delete(`/api/applicants/${person._id}`);
    expect((await admin.get(`/api/mail/${item._id}`)).body.item.recipients.map((r) => r.email)).toEqual(['a@example.com']);
  });

  it('validates input, needs an admin and a provider', async () => {
    expect((await request(app).post('/api/mail').send(message())).status).toBe(401);
    const admin = await adminAgent();
    const send = async (extra) => (await admin.post('/api/mail').send(message(extra))).status;
    expect(await send({ subject: 'a\nBcc: x@example.com' })).toBe(400);
    expect(await send({ button: { label: 'Go', url: 'javascript:alert(1)' } })).toBe(400);
    expect(await send({ button: { label: 'Go', url: '' } })).toBe(400);
    expect(await send({ audience: { type: 'emails', emails: ['nope'] } })).toBe(400);
    expect(await send({})).toBe(400);
    useTestOutbox(null);
    expect(await send({ audience: { type: 'admins' } })).toBe(503);
  });

  it('previews with a visible logo and sends a test only to the given address', async () => {
    const admin = await adminAgent();
    const { requestId: _r, audience: _a, ...content } = message({ button: { label: 'Open', url: 'https://ossc.example' } });
    const preview = (await admin.post('/api/mail/preview').send(content)).body;
    expect(preview.html).toContain('data:image/jpeg;base64,');
    expect(preview.html).not.toContain('cid:');
    expect((await admin.post('/api/mail/test').send({ ...content, to: 'me@example.com' })).status).toBe(200);
    expect(outbox).toMatchObject([{ to: 'me@example.com' }]);
    expect(await Mail.countDocuments()).toBe(0);
  });

  it('stops after repeated failures, then resumes without repeating the delivered ones', async () => {
    const admin = await adminAgent();
    useTestOutbox({ push: (m) => { if (!m.to.startsWith('p0')) throw new Error('535 bad login'); outbox.push(m); } });
    const emails = Array.from({ length: 10 }, (_, i) => `p${i}@example.com`);
    await admin.post('/api/mail').send(message({ audience: { type: 'emails', emails } }));
    await processMail();
    const [item] = (await admin.get('/api/mail')).body.items;
    expect(item).toMatchObject({ status: 'stopped', sent: 1, failed: 5, total: 10 });
    useTestOutbox(outbox);
    expect((await admin.post(`/api/mail/${item._id}/resume`)).status).toBe(204);
    await processMail();
    expect(outbox.map((m) => m.to).sort()).toEqual(emails);
    expect((await admin.post(`/api/mail/${item._id}/resume`)).status).toBe(409);
  });

  it('a message cut off by a restart is not sent again by itself', async () => {
    await Mail.create({ requestId: 'r-restart', subject: 's', body: 'b', by: 'x', recipients: [{ email: 'cut@example.com', status: 'sending' }, { email: 'next@example.com' }] });
    await resumeMail();
    expect(outbox.map((m) => m.to)).toEqual(['next@example.com']);
    const mail = await Mail.findOne().lean();
    expect(mail.status).toBe('done');
    expect(mail.recipients[0].status).toBe('failed');
  });

  it('attaches the logo with both providers', async () => {
    useTestOutbox(null);
    const saved = { resend: { ...config.resend }, smtp: { ...config.smtp } };
    const smtpSend = vi.fn().mockResolvedValue({});
    vi.spyOn(nodemailer, 'createTransport').mockReturnValue({ sendMail: smtpSend });
    const fetchMock = vi.fn().mockResolvedValue(new Response('{}', { status: 500 }));
    vi.stubGlobal('fetch', fetchMock);
    try {
      resetMailTransport();
      Object.assign(config.resend, { apiKey: 'k', from: 'a@example.com' });
      Object.assign(config.smtp, { host: 'h', from: 'a@example.com' });
      const html = emailLayout({ title: 'Hi', paragraphs: ['x'] });
      expect(await sendMail({ to: 'x@example.com', subject: 's', html })).toBe('smtp');
      const viaResend = JSON.parse(fetchMock.mock.calls[0][1].body).attachments[0];
      expect(html).toContain(`cid:${viaResend.content_id}`);
      expect(Buffer.from(viaResend.content, 'base64').subarray(0, 2).toString('hex')).toBe('ffd8');
      expect(smtpSend.mock.calls[0][0].attachments[0]).toMatchObject({ cid: viaResend.content_id, contentDisposition: 'inline' });
    } finally {
      Object.assign(config.resend, saved.resend);
      Object.assign(config.smtp, saved.smtp);
      resetMailTransport();
      vi.restoreAllMocks();
      vi.unstubAllGlobals();
    }
  });
});

describe('core team drives', () => {
  it('ask for a position, accept existing members, and use their own emails', async () => {
    const admin = await adminAgent();
    const student = await applicant('a@example.com');
    const first = (await student.post('/api/apply').send(FORM)).body.application;
    expect(first.kind).toBe('members');
    await admin.patch(`/api/applications/${first._id}`).send({ status: 'accepted', notify: false });

    expect((await admin.post('/api/drives').send({ name: 'Core 2027', kind: 'core' })).status).toBe(400);
    const started = await admin.post('/api/drives').send({ name: 'Core 2027', kind: 'core', positions: ['Web lead', 'Web lead', 'DSA lead'] });
    expect(started.body.items.find((d) => d.kind === 'core')).toMatchObject({ current: true, positions: ['Web lead', 'DSA lead'] });
    expect((await request(app).get('/api/apply/options')).body.drives[1]).toMatchObject({ kind: 'core', positions: ['Web lead', 'DSA lead'] });
    const site = (await admin.get('/api/settings')).body.settings;
    site.recruitment.open = false;
    site.coreRecruitment.open = true;
    await admin.put('/api/settings').send(site);

    expect((await student.get('/api/apply/mine')).body).toMatchObject({ locked: null, application: null });
    expect((await student.post('/api/apply').send(FORM)).body.fields).toHaveProperty('position');
    const core = { ...FORM, position: 'Web lead', experience: 'Built the event site and mentored two juniors.' };
    expect((await student.post('/api/apply').send({ ...core, position: 'President' })).status).toBe(400);
    const app2 = (await student.post('/api/apply').send(core)).body.application;
    expect(app2).toMatchObject({ kind: 'core', position: 'Web lead', drive: 'Core 2027' });

    await admin.patch(`/api/applications/${app2._id}`).send({ status: 'shortlisted', nextTestDate: '2027-03-01' });
    await admin.patch(`/api/applications/${app2._id}`).send({ status: 'accepted' });
    expect(outbox.map((m) => m.subject)).toEqual([expect.stringContaining('core team interview'), expect.stringContaining('core team')]);
    expect(outbox[0].html).not.toContain('screening test');
    expect(outbox[1].html).toContain('Web lead');
    expect((await student.get('/api/apply/mine')).body.locked).toBe('accepted');

    // Site content cannot change it, positions can be edited, and a normal drive follows.
    const { settings } = (await admin.get('/api/settings')).body;
    await admin.put('/api/settings').send({ ...settings, recruitment: { ...settings.recruitment, kind: 'members', positions: [] } });
    const renamed = await admin.post('/api/drives/rename').send({ from: 'Core 2027', to: 'Core 2027', positions: ['AI lead'] });
    expect(renamed.body.items.find((d) => d.name === 'Core 2027')).toMatchObject({ kind: 'core', positions: ['AI lead'] });
    const next = await admin.post('/api/drives').send({ name: '2028' });
    expect(next.body.items.map((d) => [d.name, d.kind])).toEqual(expect.arrayContaining([['2028', 'members'], ['Core 2027', 'core']]));
    expect((await student.get('/api/apply/mine')).body.locked).toBe('accepted');
  });
});
