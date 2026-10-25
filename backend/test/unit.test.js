import { describe, expect, it } from 'vitest';
import { allowedAdmissionYears, usnPrefix, validateRegistrationNumber, validateUsn } from '../src/lib/usn.js';
import { maskEmail, neutralizeFormula, normalizePhone, toCsv, validateApplication, windowState } from '../src/lib/application.js';

// Fixed "now": 15 Sept 2026, academic year 2026-27.
const NOW = new Date('2026-09-15T10:00:00+05:30');

describe('usn', () => {
  it('accepts a regular 4th year CSE USN', () => {
    expect(validateUsn('1db23cs001', '4th', 'CSE', 'regular', NOW)).toEqual({ ok: true, usn: '1DB23CS001' });
  });
  it('allows one year older for repeaters', () => {
    expect(allowedAdmissionYears('4th', 'regular', NOW)).toEqual([23, 22]);
  });
  it('shifts the admission year for lateral entry', () => {
    expect(usnPrefix('3rd', 'lateral', NOW)).toBe('1DB25');
    expect(validateUsn('1DB25CS010', '3rd', 'CSE', 'lateral', NOW).ok).toBe(true);
  });
  it('rejects the wrong college, year and branch', () => {
    expect(validateUsn('1XY23CS001', '4th', 'CSE', 'regular', NOW).ok).toBe(false);
    expect(validateUsn('1DB20CS001', '4th', 'CSE', 'regular', NOW).ok).toBe(false);
    const branch = validateUsn('1DB23EC001', '4th', 'CSE', 'regular', NOW);
    expect(branch.ok).toBe(false);
    expect(branch.error).toMatch(/branch code EC/);
  });
  it('maps CI to AI ML', () => {
    expect(validateUsn('1DB24CI005', '3rd', 'AI ML', 'regular', NOW).ok).toBe(true);
  });
  it('registration numbers only need length and charset', () => {
    expect(validateRegistrationNumber('reg-2026-77').ok).toBe(true);
    expect(validateRegistrationNumber('ab').ok).toBe(false);
  });
});

const base = {
  consent: true,
  fullName: 'Asha Rao',
  year: '4th',
  section: 'a',
  course: 'CSE',
  usn: '1DB23CS001',
  phone: '+91 98765 43210',
  githubHandle: 'https://github.com/asha-rao',
  linkedinHandle: '',
  about: 'I want to contribute to open source and learn Linux properly.',
  extraLinks: [{ label: 'LeetCode', url: 'https://leetcode.com/asha' }],
};

describe('validateApplication', () => {
  it('normalises a valid submission', () => {
    const row = validateApplication(base, NOW);
    expect(row).toMatchObject({
      section: 'A',
      usn: '1DB23CS001',
      phone: '9876543210',
      languages: [],
    });
    // Profiles come from connected accounts only; typed handles are dropped.
    expect(row).not.toHaveProperty('githubUrl');
    expect(row).not.toHaveProperty('github');
  });
  it('requires consent', () => {
    expect(() => validateApplication({ ...base, consent: false }, NOW)).toThrow(/Terms/);
  });
  it('first years give a registration number and languages', () => {
    const first = { ...base, year: '1st', usn: 'REG12345' };
    expect(() => validateApplication(first, NOW)).toThrow(/languages/);
    const row = validateApplication({ ...first, languages: ['Python', 'NA (none yet)', 'Bogus'] }, NOW);
    expect(row.languages).toEqual(['NA (none yet)']);
    expect(row.usn).toBe('REG12345');
  });
  it('rejects javascript: extra links', () => {
    expect(() => validateApplication({ ...base, extraLinks: [{ label: 'Other', url: 'javascript:alert(1)' }] }, NOW)).toThrow(
      /valid http/,
    );
  });
  it('rejects bad phone numbers', () => {
    expect(() => validateApplication({ ...base, phone: '12345' }, NOW)).toThrow(/mobile/);
  });
  it('accepts "Others" branch with a typed name', () => {
    const row = validateApplication({ ...base, year: '1st', usn: 'REG999', course: 'Others', courseOther: 'Biotech', languages: ['C'] }, NOW);
    expect(row.course).toBe('Biotech');
  });
});

describe('helpers', () => {
  it('normalizePhone strips country code', () => {
    expect(normalizePhone('091-98765-43210')).toBe('9876543210');
  });
  it('maskEmail hides the local part', () => {
    expect(maskEmail('mithun@gmail.com')).toBe('mi****@gmail.com');
  });
  it('neutralises spreadsheet formulas', () => {
    expect(neutralizeFormula('=HYPERLINK("x")')).toBe(`'=HYPERLINK("x")`);
    expect(neutralizeFormula('  +1')).toBe("'  +1");
    expect(neutralizeFormula('hello')).toBe('hello');
    expect(toCsv(['a'], [['=1+1']])).toContain(`"'=1+1"`);
  });
  it('windowState respects the deadline', () => {
    expect(windowState({ open: true, closesAt: '' }, NOW).open).toBe(true);
    expect(windowState({ open: true, closesAt: '2026-09-01T00:00:00Z' }, NOW).open).toBe(false);
    expect(windowState({ open: false, closedMessage: 'Later' }, NOW)).toMatchObject({ open: false, message: 'Later' });
  });
});
