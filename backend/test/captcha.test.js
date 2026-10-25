import { describe, expect, it } from 'vitest';
import crypto from 'node:crypto';
import { checkWork, leadingZeroBits, solve } from '../src/services/captcha.js';

describe('captcha proof of work', () => {
  it('counts leading zero bits', () => {
    expect(leadingZeroBits(Buffer.from([0x00, 0x00, 0xff]))).toBe(16);
    expect(leadingZeroBits(Buffer.from([0x0f]))).toBe(4);
    expect(leadingZeroBits(Buffer.from([0x80]))).toBe(0);
    expect(leadingZeroBits(Buffer.from([0x00, 0x01]))).toBe(15);
  });

  it('solve() finds a nonce the checker accepts, and a near miss is rejected', () => {
    const challenge = crypto.randomBytes(16).toString('hex');
    const nonce = solve(challenge, 12);
    expect(checkWork(challenge, nonce, 12)).toBe(true);
    // The same nonce rarely satisfies a much harder target.
    expect(checkWork(challenge, nonce, 30)).toBe(false);
  });
});
