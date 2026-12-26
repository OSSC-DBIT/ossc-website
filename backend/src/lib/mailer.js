import { readFileSync } from 'node:fs';
import nodemailer from 'nodemailer';
import { config } from '../config.js';

// Outgoing email. Providers are tried in priority order:
//   1. Resend (HTTPS API), when RESEND_API_KEY and a sender are set
//   2. SMTP, when SMTP_HOST and SMTP_FROM are set
// If the first configured provider fails, the next one is tried, so a Resend outage or a
// revoked key does not stop decision emails when SMTP is also configured.

const RESEND_URL = 'https://api.resend.com/emails';
const RESEND_TIMEOUT_MS = 15_000;

// The logo travels inside the email (as an inline attachment), so it also shows when the site is
// offline or behind a tunnel, and mail apps do not have to load it from the internet.
const LOGO = readFileSync(new URL('../assets/logo.jpg', import.meta.url));
const LOGO_CID = 'ossc-logo';
const hasLogo = (html) => String(html ?? '').includes(`cid:${LOGO_CID}`);
/** For previews in the browser, which cannot resolve cid: links. */
export const inlineLogo = (html) => html.replaceAll(`cid:${LOGO_CID}`, `data:image/jpeg;base64,${LOGO.toString('base64')}`);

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
    body: JSON.stringify({
      from: config.resend.from,
      to: [to],
      subject,
      html,
      text,
      ...(hasLogo(html) ? { attachments: [{ filename: 'logo.jpg', content: LOGO.toString('base64'), content_id: LOGO_CID }] } : {}),
    }),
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
  await getTransport().sendMail({
    from: config.smtp.from,
    to,
    subject,
    html,
    text,
    ...(hasLogo(html) ? { attachments: [{ filename: 'logo.jpg', content: LOGO, cid: LOGO_CID, contentType: 'image/jpeg', contentDisposition: 'inline' }] } : {}),
  });
}

const SENDERS = { resend: sendWithResend, smtp: sendWithSmtp };

/**
 * Send one email. Returns the name of the provider that delivered it.
 * Throws only when every configured provider failed (the message lists each failure).
 */
export async function sendMail({ to, subject, html, text: givenText, idempotencyKey }) {
  const text = givenText ?? htmlToText(html);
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

/** The plain-text version for mail apps that do not show HTML; also helps against spam filters. */
export function htmlToText(html) {
  return String(html ?? '')
    .replace(/[\s\S]*<body[^>]*>/i, '')
    .replace(/<a [^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, (_m, url, label) => (label === url ? url : `${label}: ${url}`))
    .replace(/<br>/gi, '\n')
    .replace(/<\/(p|h1)>/gi, '\n\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/[ \t]*\n[ \t]*/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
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
  const p = paragraphs.map((x) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#dccfd7">${x}</p>`).join('');
  const button = cta
    ? `<p style="margin:22px 0"><a href="${escapeHtml(cta.url)}" style="display:inline-block;background:#e95420;color:#ffffff;padding:12px 20px;border-radius:10px;font-weight:700;text-decoration:none">${escapeHtml(cta.label)}</a></p>`
    : '';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;background:#17080f;font-family:Ubuntu,Segoe UI,Helvetica,Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#17080f"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" style="max-width:560px;background:#210f1b;border:1px solid #3b2333;border-radius:16px" cellpadding="0" cellspacing="0">
<tr><td style="padding:24px 32px;border-bottom:1px solid #3b2333"><table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td style="padding-right:14px"><img src="cid:${LOGO_CID}" width="52" height="52" alt="OSSC" style="display:block;border:0;border-radius:26px"></td>
<td><p style="margin:0;font-size:16px;font-weight:700;color:#fafafa">OpenSource Students Club</p><p style="margin:2px 0 0;font-size:13px;color:#b9a3b0">Don Bosco Institute of Technology</p></td>
</tr></table></td></tr>
<tr><td style="padding:28px 32px 32px">
<h1 style="margin:0 0 20px;font-size:22px;line-height:1.3;color:#fafafa">${escapeHtml(title)}</h1>
${p}${button}
${footer ? `<p style="margin:24px 0 0;font-size:12px;color:#9a8592">${footer}</p>` : ''}
</td></tr></table></td></tr></table></body></html>`;
}
