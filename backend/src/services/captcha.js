import crypto from 'node:crypto';
import { config } from '../config.js';
import { kv } from '../lib/kv.js';

// Self-hosted captcha for the application form. No third party is involved.
//
// It combines three checks, each cheap for a person and costly or awkward for a script:
//   1. Proof of work: the server issues a random challenge; the browser must find a nonce such
//      that SHA-256(challenge + nonce) starts with `difficulty` zero bits. About 2^difficulty
//      hashes (a second or two in a browser), so mass submissions cost real CPU per attempt.
//   2. Minimum time: a challenge solved less than MIN_SOLVE_MS after it was issued is refused,
//      which stops instant scripted replays of a filled form.
//   3. Single use: challenges live in Redis and are deleted on first verification, so a solved
//      token cannot be reused. They are also bound to the applicant who requested them.
// A honeypot field on the form (hidden from people, filled by naive bots) is checked in the route.

const PREFIX = 'captcha:';
const TTL_SECONDS = 10 * 60;
export const MIN_SOLVE_MS = 1500;
const MAX_NONCE_LENGTH = 32;

export function captchaDifficulty() {
  return config.captcha.difficulty;
}

/** Issues a challenge for this applicant. */
export async function issueChallenge(subject) {
  const challenge = crypto.randomBytes(16).toString('hex');
  const difficulty = captchaDifficulty();
  await kv.setJson(`${PREFIX}${challenge}`, { subject: String(subject), difficulty, issuedAt: Date.now() }, TTL_SECONDS);
  return { challenge, difficulty, expiresIn: TTL_SECONDS };
}

/** Number of leading zero bits in a buffer. */
export function leadingZeroBits(buf) {
  let bits = 0;
  for (const byte of buf) {
    if (byte === 0) {
      bits += 8;
      continue;
    }
    bits += Math.clz32(byte) - 24;
    break;
  }
  return bits;
}

export function checkWork(challenge, nonce, difficulty) {
  const hash = crypto.createHash('sha256').update(`${challenge}:${nonce}`).digest();
  return leadingZeroBits(hash) >= difficulty;
}

/** Solves a challenge (used by tests and the E2E script; the browser does the same in JS). */
export function solve(challenge, difficulty) {
  for (let n = 0; ; n++) {
    if (checkWork(challenge, String(n), difficulty)) return String(n);
  }
}

/**
 * Verifies and consumes a solution. Returns { ok: true } or { ok: false, reason }.
 * The challenge is consumed even when the answer is wrong, so each attempt needs fresh work.
 */
export async function verifyCaptcha(solution, subject, now = Date.now()) {
  const challenge = typeof solution?.challenge === 'string' ? solution.challenge : '';
  const nonce = typeof solution?.nonce === 'string' || typeof solution?.nonce === 'number' ? String(solution.nonce) : '';
  if (!/^[a-f0-9]{32}$/.test(challenge) || !/^\d+$/.test(nonce) || nonce.length > MAX_NONCE_LENGTH) {
    return { ok: false, reason: 'missing' };
  }

  const raw = await kv.take(`${PREFIX}${challenge}`);
  const saved = raw ? JSON.parse(raw) : null;
  if (!saved) return { ok: false, reason: 'expired' };
  if (saved.subject !== String(subject)) return { ok: false, reason: 'wrong-subject' };
  if (now - saved.issuedAt < MIN_SOLVE_MS) return { ok: false, reason: 'too-fast' };
  if (!checkWork(challenge, nonce, saved.difficulty)) return { ok: false, reason: 'bad-work' };
  return { ok: true };
}
