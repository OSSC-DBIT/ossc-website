import { describe, expect, it } from 'vitest';
import { deadlinePassed, recruitmentOpen } from '@/lib/recruitment';
import { usnExample } from '@/lib/usn';
import { initials, safeHref, shortName } from '@/lib/utils';

const now = new Date('2026-12-26T10:00:00Z');
const r = (open: boolean, closesAt = '') => ({ open, closesAt, closedMessage: '', drive: '' });

describe('recruitment window', () => {
  it('needs the switch on and a deadline that has not passed', () => {
    expect(recruitmentOpen(r(false), now)).toBe(false);
    expect(recruitmentOpen(r(true), now)).toBe(true);
    expect(recruitmentOpen(r(true, '2026-12-27T00:00:00Z'), now)).toBe(true);
    expect(recruitmentOpen(r(true, '2026-12-25T00:00:00Z'), now)).toBe(false);
    expect(deadlinePassed(r(true, '2026-12-25T00:00:00Z'), now)).toBe(true);
  });
});

describe('safeHref', () => {
  it('allows http(s) and site paths only', () => {
    expect(safeHref('https://example.com')).toBe('https://example.com');
    expect(safeHref('/uploads/a.png')).toBe('/uploads/a.png');
    for (const bad of ['javascript:alert(1)', '//evil.example', 'data:text/html,x', '']) expect(safeHref(bad)).toBeUndefined();
  });
});

it('usnExample follows the academic year and lateral entry', () => {
  const codes = { ECE: ['EC'] };
  expect(usnExample('4th', 'ECE', 'regular', codes, '1DB', now)).toBe('1DB23EC001');
  expect(usnExample('3rd', 'ECE', 'lateral', codes, '1DB', now)).toBe('1DB25EC001');
});

it('shortName keeps titled names whole', () => {
  expect(shortName('Dr Dheeraj D')).toBe('Dr Dheeraj D');
  expect(shortName('Asha Rao')).toBe('Asha');
});

it('initials uses the first two words, without titles', () => {
  expect(initials('Dr Dheeraj D')).toBe('DD');
  expect(initials('Mr. Bharath A')).toBe('BA');
  expect(initials('Drishti Rao')).toBe('DR');
  expect(initials('Asha Rao Kumar')).toBe('AR');
});
