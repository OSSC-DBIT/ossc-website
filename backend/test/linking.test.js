import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { app, applicant, mockProviders, oauthConnect, oauthSignIn, request } from './helpers.js';
import { DEFAULT_SETTINGS, Settings } from '../src/models/Settings.js';
import { Applicant } from '../src/models/Applicant.js';
import { Application } from '../src/models/Application.js';
import { config } from '../src/config.js';
import { MIN_SOLVE_MS, leadingZeroBits, solve } from '../src/services/captcha.js';

const FORM = {
  consent: true, fullName: 'Asha Rao', year: '1st', section: 'A', course: 'CSE', usn: 'REG2026001',
  phone: '9876543210', languages: ['C'], about: 'I want to learn Linux and contribute to open source.',
};

const openRecruitment = () =>
  Settings.findOneAndUpdate(
    { key: 'site' },
    { $set: { data: { ...DEFAULT_SETTINGS, recruitment: { open: true, closesAt: '', closedMessage: '' } } } },
    { upsert: true },
  );

const providersOf = async (agent) => (await agent.get('/api/apply/mine')).body.identities.map((i) => i.provider).sort();

describe('account linking', () => {
  beforeEach(openRecruitment);

  it('Google, GitHub and LinkedIn with the same verified email are one applicant', async () => {
    const google = await applicant('same@example.com', 'google');
    expect(await providersOf(google)).toEqual(['google']);

    mockProviders({ email: 'same@example.com' });
    const viaGithub = request.agent(app);
    const gh = await oauthSignIn(viaGithub, 'github');
    expect(gh.headers.location).toBe('/apply?linked=github');

    mockProviders({ email: 'same@example.com' });
    const viaLinkedin = request.agent(app);
    expect((await oauthSignIn(viaLinkedin, 'linkedin')).headers.location).toBe('/apply?linked=linkedin');

    expect(await Applicant.countDocuments()).toBe(1);
    expect(await providersOf(viaLinkedin)).toEqual(['github', 'google', 'linkedin']);
    // Signing in again with an already linked account is a plain sign-in.
    mockProviders({ email: 'same@example.com' });
    expect((await oauthSignIn(request.agent(app), 'google')).headers.location).toBe('/apply');
  });

  it('a linked account keeps working after its email changes (matched by provider id)', async () => {
    await applicant('old@example.com', 'github', { id: 'gh-77' });
    mockProviders({ email: 'new@example.com', id: 'gh-77' });
    const agent = request.agent(app);
    await oauthSignIn(agent, 'github');
    expect(await Applicant.countDocuments()).toBe(1);
    const mine = (await agent.get('/api/apply/mine')).body;
    expect(mine.email).toBe('old@example.com');
    expect(mine.identities[0].email).toBe('new@example.com');
  });

  it('connect links GitHub with a different email to the Google applicant', async () => {
    const agent = await applicant('student@gmail.com', 'google');
    const res = await oauthConnect(agent, 'github', { email: 'dev@users.example', login: 'asha-codes', id: 'gh-1' });
    expect(res.headers.location).toBe('/apply?connected=github');
    const mine = (await agent.get('/api/apply/mine')).body;
    expect(mine.email).toBe('student@gmail.com');
    expect(mine.identities.find((i) => i.provider === 'github')).toMatchObject({ login: 'asha-codes', profileUrl: 'https://github.com/asha-codes' });
    // Later, signing in with that GitHub account alone opens the same applicant.
    mockProviders({ email: 'dev@users.example', id: 'gh-1' });
    const other = request.agent(app);
    await oauthSignIn(other, 'github');
    expect((await other.get('/api/apply/mine')).body.email).toBe('student@gmail.com');
  });

  it('connect requires a signed-in applicant', async () => {
    const res = await request(app).get('/api/apply/oauth/github/start?mode=connect');
    expect(res.headers.location).toBe('/apply?error=session_expired');
  });

  it('cannot connect an account that belongs to another applicant with an application', async () => {
    const owner = await applicant('owner@example.com', 'github', { id: 'gh-owned' });
    expect((await owner.post('/api/apply').send(FORM)).status).toBe(201);
    const other = await applicant('other@example.com', 'google');
    const res = await oauthConnect(other, 'github', { email: 'owner@example.com', id: 'gh-owned' });
    expect(res.headers.location).toBe('/apply?error=account_in_use');
    expect(await providersOf(other)).toEqual(['google']);
  });

  it('connecting folds in an empty applicant created by that account', async () => {
    await applicant('dev@users.example', 'github', { id: 'gh-9' }); // signed in once, never applied
    const main = await applicant('student@gmail.com', 'google');
    const res = await oauthConnect(main, 'github', { email: 'dev@users.example', id: 'gh-9' });
    expect(res.headers.location).toBe('/apply?connected=github');
    expect(await Applicant.countDocuments()).toBe(1);
  });

  it('only one account per provider: a second GitHub account is refused', async () => {
    const agent = await applicant('a@example.com', 'github', { id: 'gh-a' });
    const res = await oauthConnect(agent, 'github', { email: 'b@example.com', id: 'gh-b' });
    expect(res.headers.location).toBe('/apply?error=provider_already_linked');
  });

  it('disconnect keeps at least one sign-in method and one profile for a live application', async () => {
    const agent = await applicant('a@example.com', 'google');
    await oauthConnect(agent, 'github', { email: 'a@example.com', id: 'gh-x' });
    expect((await agent.post('/api/apply').send(FORM)).status).toBe(201);

    const blocked = await agent.delete('/api/apply/identities/github');
    expect(blocked.status).toBe(400);
    expect(blocked.body.error).toMatch(/GitHub or LinkedIn/);

    await oauthConnect(agent, 'linkedin', { email: 'a@example.com', id: 'li-x' });
    expect((await agent.delete('/api/apply/identities/github')).status).toBe(200);
    expect(await providersOf(agent)).toEqual(['google', 'linkedin']);

    await agent.delete('/api/apply/identities/linkedin').expect(400);
    await Application.deleteMany({});
    expect((await agent.delete('/api/apply/identities/linkedin')).status).toBe(200);
    const last = await agent.delete('/api/apply/identities/google');
    expect(last.status).toBe(400);
    expect(last.body.error).toMatch(/at least one way to sign in/);
  });
});

describe('profiles come from OAuth only', () => {
  beforeEach(openRecruitment);

  it('a Google-only applicant must connect GitHub or LinkedIn before submitting', async () => {
    const agent = await applicant('g@example.com', 'google');
    const res = await agent.post('/api/apply').send({ ...FORM, githubHandle: 'typed-in', linkedinHandle: 'typed-in' });
    expect(res.status).toBe(400);
    expect(res.body.fields.profiles).toBeTruthy();
    expect(await Application.countDocuments()).toBe(0);
  });

  it('LinkedIn alone is enough, and is stored from the verified account', async () => {
    const agent = await applicant('l@example.com', 'linkedin', { name: 'Asha R', id: 'li-1' });
    const res = await agent.post('/api/apply').send(FORM);
    expect(res.status).toBe(201);
    expect(res.body.application.linkedin).toEqual({ providerId: 'li-1', name: 'Asha R', email: 'l@example.com' });
    expect(res.body.application.github).toBeUndefined();
  });

  it('typed GitHub handles are ignored; the connected login is stored', async () => {
    const agent = await applicant('h@example.com', 'github', { login: 'real-login', id: 'gh-r' });
    const res = await agent.post('/api/apply').send({ ...FORM, githubHandle: 'someone-else' });
    expect(res.body.application.github).toMatchObject({ login: 'real-login', url: 'https://github.com/real-login' });
  });

  it('editing after connecting LinkedIn adds it to the application', async () => {
    const agent = await applicant('e@example.com', 'github', { id: 'gh-e' });
    await agent.post('/api/apply').send(FORM);
    await oauthConnect(agent, 'linkedin', { email: 'e@example.com', id: 'li-e' });
    const res = await agent.post('/api/apply').send(FORM);
    expect(res.status).toBe(200);
    expect(res.body.application.linkedin.providerId).toBe('li-e');
  });

  it('records consent with the policy version; refuses without it', async () => {
    const agent = await applicant('c@example.com');
    expect((await agent.post('/api/apply').send({ ...FORM, consent: false })).status).toBe(400);
    const res = await agent.post('/api/apply').send(FORM);
    expect(res.body.application.consent.version).toBe(config.policyVersion);
    expect(new Date(res.body.application.consent.acceptedAt).getTime()).toBeGreaterThan(Date.now() - 60_000);
  });
});

describe('self-hosted captcha', () => {
  beforeEach(openRecruitment);
  const realNow = Date.now;
  afterEach(() => {
    Date.now = realNow;
  });

  // Issues a challenge for the agent's applicant and solves it, pretending the person took 2 s.
  async function solved(agent) {
    const { body } = await agent.post('/api/apply/captcha');
    const nonce = solve(body.challenge, body.difficulty);
    const issued = realNow();
    Date.now = () => issued + MIN_SOLVE_MS + 500;
    return { challenge: body.challenge, nonce };
  }

  it('issues a challenge only to a signed-in applicant', async () => {
    expect((await request(app).post('/api/apply/captcha')).status).toBe(401);
    const res = await (await applicant('c1@example.com')).post('/api/apply/captcha');
    expect(res.body).toMatchObject({ challenge: expect.stringMatching(/^[a-f0-9]{32}$/), difficulty: config.captcha.difficulty });
  });

  it('accepts a correct solution once (single use)', async () => {
    const agent = await applicant('c2@example.com');
    const captcha = await solved(agent);
    expect((await agent.post('/api/apply').send({ ...FORM, captcha })).status).toBe(201);
    const replay = await agent.post('/api/apply').send({ ...FORM, captcha });
    expect(replay.status).toBe(400);
    expect(replay.body.fields.captcha).toBeTruthy();
  });

  it('refuses a missing captcha, a wrong nonce and an unknown challenge', async () => {
    const agent = await applicant('c3@example.com');
    expect((await agent.post('/api/apply').send({ ...FORM, captcha: null })).body.fields.captcha).toBeTruthy();
    const { challenge, nonce } = await solved(agent);
    // Find a nonce that does NOT satisfy the work requirement.
    let wrong = Number(nonce) + 1;
    while (leadingZeroBits(createHash('sha256').update(`${challenge}:${wrong}`).digest()) >= config.captcha.difficulty) wrong++;
    expect((await agent.post('/api/apply').send({ ...FORM, captcha: { challenge, nonce: String(wrong) } })).status).toBe(400);
    // The failed attempt consumed the challenge: the right nonce no longer works either.
    expect((await agent.post('/api/apply').send({ ...FORM, captcha: { challenge, nonce } })).status).toBe(400);
    expect((await agent.post('/api/apply').send({ ...FORM, captcha: { challenge: 'a'.repeat(32), nonce: '1' } })).status).toBe(400);
  });

  it('refuses a solution submitted faster than a person could', async () => {
    const agent = await applicant('c4@example.com');
    // Freeze the clock so "issued" and "verified" happen at the same instant, however long solving takes.
    const t = realNow();
    Date.now = () => t;
    const { body } = await agent.post('/api/apply/captcha');
    const res = await agent.post('/api/apply').send({ ...FORM, captcha: { challenge: body.challenge, nonce: solve(body.challenge, body.difficulty) } });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/quicker than a person/);
  });

  it('a challenge issued to one applicant cannot be used by another', async () => {
    const a = await applicant('c5@example.com');
    const captcha = await solved(a);
    const b = await applicant('c6@example.com', 'github', { login: 'other-login' });
    expect((await b.post('/api/apply').send({ ...FORM, captcha })).status).toBe(400);
  });

  it('refuses when the honeypot field is filled', async () => {
    const agent = await applicant('c7@example.com');
    const captcha = await solved(agent);
    expect((await agent.post('/api/apply').send({ ...FORM, captcha, website: 'http://spam.example' })).status).toBe(400);
  });

  it('does not spend the challenge on an invalid form', async () => {
    const agent = await applicant('c8@example.com');
    const captcha = await solved(agent);
    expect((await agent.post('/api/apply').send({ ...FORM, phone: '123', captcha })).status).toBe(400);
    expect((await agent.post('/api/apply').send({ ...FORM, captcha })).status).toBe(201);
  });
});