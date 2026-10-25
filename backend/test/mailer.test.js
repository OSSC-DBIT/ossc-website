import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import nodemailer from 'nodemailer';
import { config } from '../src/config.js';
import { mailConfigured, mailProviders, resetMailTransport, sendMail, useTestOutbox } from '../src/lib/mailer.js';

// Email providers: Resend first, SMTP as the fallback.
describe('mailer providers', () => {
  const saved = { resend: { ...config.resend }, smtp: { ...config.smtp } };
  let smtpSend;

  beforeEach(() => {
    useTestOutbox(null);
    resetMailTransport();
    config.resend.apiKey = '';
    config.resend.from = '';
    config.smtp.host = '';
    config.smtp.from = '';
    smtpSend = vi.fn().mockResolvedValue({ messageId: 'smtp-1' });
    vi.spyOn(nodemailer, 'createTransport').mockReturnValue({ sendMail: smtpSend });
  });

  afterEach(() => {
    Object.assign(config.resend, saved.resend);
    Object.assign(config.smtp, saved.smtp);
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    resetMailTransport();
  });

  const resendOn = () => {
    config.resend.apiKey = 're_test_key';
    config.resend.from = 'OSSC DBIT <ossc@example.com>';
  };
  const smtpOn = () => {
    config.smtp.host = 'smtp.example.com';
    config.smtp.from = 'OSSC DBIT <smtp@example.com>';
  };
  const mail = { to: 'student@example.com', subject: 'Hi', html: '<p>Hi</p>', text: 'Hi' };

  it('is not configured with neither provider', async () => {
    expect(mailProviders()).toEqual([]);
    expect(mailConfigured()).toBe(false);
    await expect(sendMail(mail)).rejects.toThrow(/No email provider/);
  });

  it('puts Resend before SMTP when both are set', () => {
    smtpOn();
    resendOn();
    expect(mailProviders()).toEqual(['resend', 'smtp']);
  });

  it('needs both key and sender for Resend', () => {
    config.resend.apiKey = 're_test_key';
    expect(mailProviders()).toEqual([]);
  });

  it('sends through the Resend API with the documented request shape', async () => {
    resendOn();
    smtpOn();
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ id: 'email-1' }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    expect(await sendMail({ ...mail, idempotencyKey: 'decision-1-accepted' })).toBe('resend');

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.resend.com/emails');
    expect(init.method).toBe('POST');
    expect(init.headers.Authorization).toBe('Bearer re_test_key');
    expect(init.headers['Idempotency-Key']).toBe('decision-1-accepted');
    expect(JSON.parse(init.body)).toEqual({ from: 'OSSC DBIT <ossc@example.com>', to: ['student@example.com'], subject: 'Hi', html: '<p>Hi</p>', text: 'Hi' });
    expect(smtpSend).not.toHaveBeenCalled();
  });

  it('falls back to SMTP when Resend fails', async () => {
    resendOn();
    smtpOn();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ statusCode: 403, name: 'validation_error', message: 'Domain not verified' }), { status: 403 })));

    expect(await sendMail(mail)).toBe('smtp');
    expect(smtpSend).toHaveBeenCalledWith({ from: 'OSSC DBIT <smtp@example.com>', ...mail });
  });

  it('reports every failure, without the API key, when all providers fail', async () => {
    resendOn();
    smtpOn();
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('network down')));
    smtpSend.mockRejectedValue(new Error('auth failed'));

    const err = await sendMail(mail).catch((e) => e);
    expect(err.message).toMatch(/resend: network down.*smtp: auth failed/);
    expect(err.message).not.toContain('re_test_key');
  });

  it('uses SMTP alone when Resend is not set', async () => {
    smtpOn();
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    expect(await sendMail(mail)).toBe('smtp');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
