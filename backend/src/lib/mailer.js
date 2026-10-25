import nodemailer from 'nodemailer';
import { config } from '../config.js';

// Outgoing email. Providers are tried in priority order:
//   1. Resend (HTTPS API), when RESEND_API_KEY and a sender are set
//   2. SMTP, when SMTP_HOST and SMTP_FROM are set
// If the first configured provider fails, the next one is tried, so a Resend outage or a
// revoked key does not stop decision emails when SMTP is also configured.

const RESEND_URL = 'https://api.resend.com/emails';
const RESEND_TIMEOUT_MS = 15_000;

let transport = null;
let testOutbox = null;

function resendReady() {
  return Boolean(config.resend.apiKey && config.resend.from);
}

function smtpReady() {
  return Boolean(config.smtp.host && config.smtp.from);
}

/** Names of the configured providers, in the order they are tried. */
export function mailProviders() {
  if (testOutbox) return ['test'];
  return [...(resendReady() ? ['resend'] : []), ...(smtpReady() ? ['smtp'] : [])];
}

export function mailConfigured() {
  return mailProviders().length > 0;
}

/** Tests: capture mail in an array instead of sending. Pass null to turn it off. */
export function useTestOutbox(box) {
  testOutbox = box;
}

/** Tests: drop the cached SMTP transport after changing config. */
export function resetMailTransport() {
  transport = null;
}

function getTransport() {
  if (!transport) {
    transport = nodemailer.createTransport({
      host: config.smtp.host,
      port: config.smtp.port,
      secure: config.smtp.secure,
      ...(config.smtp.user ? { auth: { user: config.smtp.user, pass: config.smtp.pass } } : {}),
    });
  }
  return transport;
}

async function sendWithResend({ to, subject, html, text, idempotencyKey }) {
  const res = await fetch(RESEND_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.resend.apiKey}`,
      'Content-Type': 'application/json',
      // Resend drops a repeat of the same key within 24 h, so a retried request is not sent twice.
      ...(idempotencyKey ? { 'Idempotency-Key': String(idempotencyKey).slice(0, 256) } : {}),
    },
    body: JSON.stringify({ from: config.resend.from, to: [to], subject, html, text }),
    signal: AbortSignal.timeout(RESEND_TIMEOUT_MS),
  });
  if (!res.ok) {
    // Error body: { statusCode, name, message }. Never include the API key in the message.
    let detail = '';
    try {
      const body = await res.json();
      detail = body?.message || body?.name || '';
    } catch {
      /* not JSON */
    }
    throw new Error(`Resend responded ${res.status}${detail ? `: ${detail}` : ''}`);
  }
}

async function sendWithSmtp({ to, subject, html, text }) {
  await getTransport().sendMail({ from: config.smtp.from, to, subject, html, text });
}

const SENDERS = { resend: sendWithResend, smtp: sendWithSmtp };

/**
 * Send one email. Returns the name of the provider that delivered it.
 * Throws only when every configured provider failed (the message lists each failure).
 */
export async function sendMail({ to, subject, html, text, idempotencyKey }) {
  if (testOutbox) {
    testOutbox.push({ to, subject, html, text });
    return 'test';
  }
  const providers = mailProviders();
  if (!providers.length) throw new Error('No email provider is configured (set RESEND_API_KEY or SMTP_*)');
  const failures = [];
  for (const name of providers) {
    try {
      await SENDERS[name]({ to, subject, html, text, idempotencyKey });
      if (failures.length) console.warn(`[ossc] Email sent via ${name} after: ${failures.join('; ')}`);
      return name;
    } catch (err) {
      failures.push(`${name}: ${err.message}`);
    }
  }
  throw new Error(`Email not sent. ${failures.join('; ')}`);
}

export function escapeHtml(input) {
  return String(input ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Minimal, client-safe HTML email layout (tables + inline styles). */
export function emailLayout({ title, paragraphs, cta, footer }) {
  const p = paragraphs.map((x) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#d4d4d8">${x}</p>`).join('');
  const button = cta
    ? `<p style="margin:22px 0"><a href="${escapeHtml(cta.url)}" style="display:inline-block;background:#f97316;color:#1a0b02;padding:12px 20px;border-radius:10px;font-weight:700;text-decoration:none">${escapeHtml(cta.label)}</a></p>`
    : '';
  return `<!doctype html><html><body style="margin:0;background:#0a0610;font-family:Segoe UI,Helvetica,Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" style="max-width:560px;background:#120b17;border:1px solid #261b2d;border-radius:16px" cellpadding="0" cellspacing="0"><tr><td style="padding:32px">
<p style="margin:0 0 6px;font-size:12px;letter-spacing:2px;text-transform:uppercase;color:#fb923c;font-weight:700">OSSC - DBIT</p>
<h1 style="margin:0 0 20px;font-size:22px;color:#fafafa">${escapeHtml(title)}</h1>
${p}${button}
${footer ? `<p style="margin:24px 0 0;font-size:12px;color:#71717a">${footer}</p>` : ''}
</td></tr></table></td></tr></table></body></html>`;
}
