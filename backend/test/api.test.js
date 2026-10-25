import { beforeEach, describe, expect, it } from 'vitest';
import { ADMIN, adminAgent, app, applicant, createAdmin, request } from './helpers.js';
import { Settings } from '../src/models/Settings.js';
import { Application } from '../src/models/Application.js';
import { useTestOutbox } from '../src/lib/mailer.js';
import { setFetch } from '../src/services/github.js';

describe('auth', () => {
  it('rejects bad credentials with the same message for unknown emails', async () => {
    await createAdmin();
    const wrong = await request(app).post('/api/auth/login').send({ email: ADMIN.email, password: 'nope-nope-nope' });
    const unknown = await request(app).post('/api/auth/login').send({ email: 'x@example.com', password: 'nope-nope-nope' });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body.error).toBe(unknown.body.error);
  });

  it('logs in, sets an httpOnly cookie and never returns the hash', async () => {
    await createAdmin();
    const res = await request(app).post('/api/auth/login').send({ email: ADMIN.email, password: ADMIN.password });
    expect(res.status).toBe(200);
    expect(res.body.admin.passwordHash).toBeUndefined();
    expect(res.headers['set-cookie'][0]).toMatch(/ossc_session=.*HttpOnly.*SameSite=Strict/i);
  });

  it('blocks writes without a session', async () => {
    const res = await request(app).post('/api/events').send({ title: 'x', date: '2026-11-01' });
    expect(res.status).toBe(401);
  });

  it('rejects cross-origin writes', async () => {
    const agent = await adminAgent();
    const res = await agent.post('/api/events').set('Origin', 'https://evil.example').send({ title: 'x', date: '2026-11-01' });
    expect(res.status).toBe(403);
  });

  it('allows writes from the same host including a non-default port', async () => {
    const agent = await adminAgent();
    // Behind nginx on :8080 the Host header carries the port; the Origin must match it exactly.
    const res = await agent
      .post('/api/events')
      .set('Host', 'localhost:8080')
      .set('Origin', 'http://localhost:8080')
      .send({ title: 'Port test', date: '2030-01-01' });
    expect(res.status).toBe(201);
    const mismatch = await agent
      .post('/api/events')
      .set('Host', 'localhost')
      .set('Origin', 'http://localhost:9999')
      .send({ title: 'Port test', date: '2030-01-01' });
    expect(mismatch.status).toBe(403);
  });

  it('an applicant token cannot act as an admin', async () => {
    const agent = await applicant('student@example.com');
    expect((await agent.get('/api/apply/mine')).status).toBe(200);
    expect((await agent.get('/api/auth/me')).status).toBe(401);
    expect((await agent.get('/api/applications')).status).toBe(401);
  });

  it('changes password', async () => {
    const agent = await adminAgent();
    const res = await agent.post('/api/auth/password').send({ currentPassword: ADMIN.password, newPassword: 'another-long-password' });
    expect(res.status).toBe(204);
    const login = await request(app).post('/api/auth/login').send({ email: ADMIN.email, password: 'another-long-password' });
    expect(login.status).toBe(200);
  });

  it('keeps at least one admin', async () => {
    const agent = await adminAgent();
    const me = (await agent.get('/api/auth/me')).body.admin;
    expect((await agent.delete(`/api/admins/${me._id}`)).status).toBe(400);
  });
});

describe('events', () => {
  it('creates with a unique slug, hides drafts from the public', async () => {
    const agent = await adminAgent();
    const a = await agent.post('/api/events').send({ title: 'Hacktoberfest Kickoff', date: '2030-10-01T10:00:00Z' });
    const b = await agent.post('/api/events').send({ title: 'Hacktoberfest Kickoff', date: '2030-10-02T10:00:00Z', published: false });
    expect(a.status).toBe(201);
    expect(a.body.item.slug).toBe('hacktoberfest-kickoff');
    expect(b.body.item.slug).toBe('hacktoberfest-kickoff-2');

    const pub = await request(app).get('/api/events');
    expect(pub.body.items).toHaveLength(1);
    const all = await agent.get('/api/events?all=1');
    expect(all.body.items).toHaveLength(2);
    expect((await request(app).get('/api/events/hacktoberfest-kickoff')).status).toBe(200);
    expect((await request(app).get('/api/events/hacktoberfest-kickoff-2')).status).toBe(404);
  });

  it('filters upcoming and past', async () => {
    const agent = await adminAgent();
    await agent.post('/api/events').send({ title: 'Old', date: '2020-01-01' });
    await agent.post('/api/events').send({ title: 'New', date: '2099-01-01' });
    expect((await request(app).get('/api/events?status=upcoming')).body.items.map((e) => e.title)).toEqual(['New']);
    expect((await request(app).get('/api/events?status=past')).body.items.map((e) => e.title)).toEqual(['Old']);
  });

  it('validates input and blocks javascript: URLs', async () => {
    const agent = await adminAgent();
    const res = await agent.post('/api/events').send({ title: 'X', date: '2030-01-01', registrationUrl: 'javascript:alert(1)' });
    expect(res.status).toBe(400);
    expect(res.body.fields.registrationUrl).toBeTruthy();
    expect((await agent.post('/api/events').send({ date: '2030-01-01' })).status).toBe(400);
  });

  it('accepts the payload shape the admin form sends (empty slug, null endDate)', async () => {
    const agent = await adminAgent();
    const res = await agent.post('/api/events').send({
      title: 'Linux Install Fest', summary: '', date: '2030-01-01T10:00:00.000Z', endDate: null, location: '', mode: 'offline',
      category: '', registrationUrl: '', description: '', coverImage: '', tags: [], slug: '', featured: false, published: true,
    });
    expect(res.status).toBe(201);
    expect(res.body.item.slug).toBe('linux-install-fest');
    const edit = await agent.patch(`/api/events/${res.body.item._id}`).send({ title: 'Linux Install Fest 2', slug: res.body.item.slug, endDate: null });
    expect(edit.status).toBe(200);
    expect(edit.body.item.slug).toBe('linux-install-fest');
  });

  it('patches and deletes', async () => {
    const agent = await adminAgent();
    const { body } = await agent.post('/api/events').send({ title: 'Talk', date: '2030-01-01' });
    const patched = await agent.patch(`/api/events/${body.item._id}`).send({ location: 'Lab A-306' });
    expect(patched.body.item.location).toBe('Lab A-306');
    expect(patched.body.item.title).toBe('Talk');
    expect((await agent.delete(`/api/events/${body.item._id}`)).status).toBe(204);
    expect((await agent.delete(`/api/events/${body.item._id}`)).status).toBe(404);
  });
});

describe('members and projects', () => {
  it('orders members by group', async () => {
    const agent = await adminAgent();
    await agent.post('/api/members').send({ name: 'Zed', group: 'member' });
    await agent.post('/api/members').send({ name: 'Prof', group: 'faculty' });
    await agent.post('/api/members').send({ name: 'Lead', group: 'core' });
    const res = await request(app).get('/api/members');
    expect(res.body.items.map((m) => m.name)).toEqual(['Prof', 'Lead', 'Zed']);
  });

  it('rejects invalid github handles and repos', async () => {
    const agent = await adminAgent();
    expect((await agent.post('/api/members').send({ name: 'A', github: 'bad handle!' })).status).toBe(400);
    expect((await agent.post('/api/projects').send({ name: 'P', repo: 'not a repo' })).status).toBe(400);
  });

  it('never shows stats for a private repo, even if the token can read it', async () => {
    setFetch(async () => new Response(JSON.stringify({ name: 'secret', full_name: 'OSSC-DBIT/secret', private: true, visibility: 'private', stargazers_count: 5, html_url: 'https://github.com/OSSC-DBIT/secret' }), { status: 200 }));
    const agent = await adminAgent();
    await agent.post('/api/projects').send({ name: 'Secret', repo: 'OSSC-DBIT/secret' });
    const res = await request(app).get('/api/projects');
    expect(res.body.items[0].github).toBeNull();
    setFetch((...a) => fetch(...a));
  });

  it('attaches GitHub stats to projects', async () => {
    setFetch(async (url) => {
      expect(url).toContain('/repos/OSSC-DBIT/website');
      return new Response(JSON.stringify({ name: 'website', full_name: 'OSSC-DBIT/website', stargazers_count: 42, html_url: 'https://github.com/OSSC-DBIT/website' }), { status: 200 });
    });
    const agent = await adminAgent();
    await agent.post('/api/projects').send({ name: 'Website', repo: 'OSSC-DBIT/website' });
    const res = await request(app).get('/api/projects');
    expect(res.body.items[0].github.stars).toBe(42);
    setFetch((...a) => fetch(...a));
  });
});

describe('settings', () => {
  it('returns defaults and saves edits', async () => {
    const pub = await request(app).get('/api/settings');
    expect(pub.body.settings.shortName).toBe('OSSC');
    const agent = await adminAgent();
    const res = await agent.put('/api/settings').send({ ...pub.body.settings, heroTitle: 'New hero' });
    expect(res.status).toBe(200);
    expect((await request(app).get('/api/settings')).body.settings.heroTitle).toBe('New hero');
  });

  it('stores achievements and rejects unsafe achievement links', async () => {
    const pub = await request(app).get('/api/settings');
    expect(pub.body.settings.achievements).toEqual([]);
    const agent = await adminAgent();
    const ok = await agent.put('/api/settings').send({ ...pub.body.settings, achievements: [{ title: 'Smart India Hackathon finalists', date: '2026', link: 'https://sih.gov.in' }] });
    expect(ok.status).toBe(200);
    expect(ok.body.settings.achievements[0]).toMatchObject({ title: 'Smart India Hackathon finalists', description: '', date: '2026' });
    const bad = await agent.put('/api/settings').send({ ...pub.body.settings, achievements: [{ title: 'x', link: 'javascript:alert(1)' }] });
    expect(bad.status).toBe(400);
  });

  it('rejects unsafe links', async () => {
    const pub = await request(app).get('/api/settings');
    const agent = await adminAgent();
    const bad = { ...pub.body.settings, links: { ...pub.body.settings.links, github: 'javascript:alert(1)' } };
    expect((await agent.put('/api/settings').send(bad)).status).toBe(400);
  });
});

describe('uploads', () => {
  const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8ffff3f0005fe02fea7d6a3d40000000049454e44ae426082', 'hex');

  it('accepts real images and serves them', async () => {
    const agent = await adminAgent();
    const res = await agent.post('/api/uploads').attach('file', PNG, 'x.png');
    expect(res.status).toBe(201);
    expect(res.body.url).toMatch(/^\/uploads\/\d+-[a-f0-9]+\.png$/);
    expect((await request(app).get(res.body.url)).status).toBe(200);
  });

  it('rejects SVG / HTML disguised as an image', async () => {
    const agent = await adminAgent();
    const res = await agent.post('/api/uploads').attach('file', Buffer.from('<svg onload=alert(1)>'), { filename: 'x.png', contentType: 'image/png' });
    expect(res.status).toBe(415);
  });
});

// ---------------------------------------------------------------- recruitment

const FORM = {
  consent: true,
  fullName: 'Asha Rao',
  year: '4th',
  section: 'A',
  course: 'CSE',
  usn: '1DB23CS001',
  phone: '9876543210',
  githubHandle: 'asha-rao',
  about: 'I want to contribute to open source and learn Linux properly.',
};

async function openRecruitment(extra = {}) {
  const current = (await request(app).get('/api/settings')).body.settings;
  await Settings.findOneAndUpdate(
    { key: 'site' },
    { $set: { data: { ...current, recruitment: { open: true, closesAt: '', closedMessage: 'Closed', ...extra } } } },
    { upsert: true },
  );
}

describe('apply: submissions', () => {
  beforeEach(() => openRecruitment());

  it('requires a signed-in applicant', async () => {
    expect((await request(app).post('/api/apply').send(FORM)).status).toBe(401);
  });

  it('refuses when recruitment is closed or past the deadline', async () => {
    await openRecruitment({ open: false });
    const agent = await applicant('a@example.com');
    const closed = await agent.post('/api/apply').send(FORM);
    expect(closed.status).toBe(403);
    expect(closed.body.error).toBe('Closed');

    await openRecruitment({ closesAt: '2020-01-01T00:00:00Z' });
    expect((await agent.post('/api/apply').send(FORM)).status).toBe(403);
  });

  it('creates, then edits the same application', async () => {
    const agent = await applicant('a@example.com');
    const first = await agent.post('/api/apply').send(FORM);
    expect(first.status).toBe(201);
    expect(first.body.application).toMatchObject({
      email: 'a@example.com',
      status: 'pending',
      github: { login: 'asha-rao', url: 'https://github.com/asha-rao' },
      consent: { version: expect.any(String) },
    });

    const edit = await agent.post('/api/apply').send({ ...FORM, section: 'B' });
    expect(edit.status).toBe(200);
    expect(edit.body.created).toBe(false);
    expect(await Application.countDocuments()).toBe(1);
    expect((await agent.get('/api/apply/mine')).body.application.section).toBe('B');
  });

  it('ignores a client-supplied status or email', async () => {
    const agent = await applicant('a@example.com');
    const res = await agent.post('/api/apply').send({ ...FORM, status: 'accepted', email: 'other@example.com' });
    expect(res.body.application.status).toBe('pending');
    expect(res.body.application.email).toBe('a@example.com');
  });

  it('refuses a duplicate USN or phone from another email', async () => {
    await (await applicant('a@example.com')).post('/api/apply').send(FORM);
    const other = await applicant('b@example.com');
    const dupUsn = await other.post('/api/apply').send({ ...FORM, phone: '9123456780' });
    expect(dupUsn.status).toBe(409);
    expect(dupUsn.body.error).toMatch(/a\*+@example.com/);
    const dupPhone = await other.post('/api/apply').send({ ...FORM, usn: '1DB23CS002' });
    expect(dupPhone.status).toBe(409);
  });

  it('a decided application can no longer be edited', async () => {
    const agent = await applicant('a@example.com');
    const { body } = await agent.post('/api/apply').send(FORM);
    await Application.updateOne({ _id: body.application._id }, { status: 'rejected' });
    const res = await agent.post('/api/apply').send({ ...FORM, section: 'C' });
    expect(res.status).toBe(409);
    expect((await Application.findById(body.application._id)).status).toBe('rejected');
  });

  it('withdraw deletes the application', async () => {
    const agent = await applicant('a@example.com');
    await agent.post('/api/apply').send(FORM);
    expect((await agent.delete('/api/apply/mine')).status).toBe(204);
    expect(await Application.countDocuments()).toBe(0);
  });

  it('returns field errors for invalid USNs', async () => {
    const agent = await applicant('a@example.com');
    const res = await agent.post('/api/apply').send({ ...FORM, usn: '1DB23EC001' });
    expect(res.status).toBe(400);
    expect(res.body.fields.usn).toMatch(/branch code/);
  });
});

describe('admin: applications', () => {
  beforeEach(() => openRecruitment());

  it('lists, filters, exports and decides once', async () => {
    await (await applicant('a@example.com')).post('/api/apply').send(FORM);
    await (await applicant('b@example.com', 'github', { login: 'bee-dev' })).post('/api/apply').send({
      ...FORM, fullName: '=HYPERLINK("http://x")', usn: '1DB23CS002', phone: '9123456780',
    });
    const outbox = [];
    useTestOutbox(outbox);
    const admin = await adminAgent();

    expect((await admin.get('/api/applications')).body.items).toHaveLength(2);
    expect((await admin.get('/api/applications?q=asha')).body.items).toHaveLength(1);
    expect((await admin.get('/api/applications/stats')).body).toMatchObject({ total: 2, byStatus: { pending: 2 } });

    const csv = await admin.get('/api/applications/export');
    expect(csv.headers['content-type']).toMatch(/text\/csv/);
    expect(csv.text).toContain(`"'=HYPERLINK`);

    const target = (await admin.get('/api/applications?q=asha')).body.items[0];
    const first = await admin.patch(`/api/applications/${target._id}`).send({ status: 'rejected', reason: 'Try <b>again</b>', nextTestDate: '2026-12-01' });
    expect(first.body).toMatchObject({ changed: true, notified: 'sent' });
    expect(outbox).toHaveLength(1);
    expect(outbox[0].to).toBe('a@example.com');
    expect(outbox[0].html).toContain('Try &lt;b&gt;again&lt;/b&gt;');
    expect(outbox[0].html).toContain('Tuesday, 1 December 2026');

    const again = await admin.patch(`/api/applications/${target._id}`).send({ status: 'rejected' });
    expect(again.body.changed).toBe(false);
    expect(outbox).toHaveLength(1);
  });

  it('validates the decision payload', async () => {
    const agent = await applicant('a@example.com');
    const { body } = await agent.post('/api/apply').send(FORM);
    const admin = await adminAgent();
    expect((await admin.patch(`/api/applications/${body.application._id}`).send({ status: 'hired' })).status).toBe(400);
    expect((await admin.patch(`/api/applications/${body.application._id}`).send({ status: 'rejected', nextTestDate: '2026-02-31' })).status).toBe(400);
  });
});

describe('health and errors', () => {
  it('reports health', async () => {
    const res = await request(app).get('/api/health');
    expect(res.body).toMatchObject({ ok: true, db: 'up', redis: 'memory' });
  });
  it('returns JSON 404 and handles malformed JSON', async () => {
    expect((await request(app).get('/api/nope')).status).toBe(404);
    const bad = await request(app).post('/api/auth/login').set('Content-Type', 'application/json').send('{bad');
    expect(bad.status).toBe(400);
  });
});
