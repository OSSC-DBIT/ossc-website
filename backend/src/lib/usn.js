/**
 * VTU USN validation, ported from the club's previous site (linux-club/src/lib/usn.ts).
 *
 * Structure (10 characters): region digit + 2-letter college code + 2-digit admission
 * year + 2-letter branch code + 3-digit serial, e.g. 1DB23CS001. DBIT is 1DB.
 * First years, and diploma lateral-entry 2nd years, have no USN yet and give the
 * college registration number instead.
 */

export const USN_LENGTH = 10;
export const USN_COLLEGE_CODE = '1DB';
export const USN_PATTERN = /^[1-4][A-Z]{2}\d{2}[A-Z]{2}\d{3}$/;

export const USN_CODE_TO_BRANCH = {
  CS: 'CSE',
  IS: 'ISE',
  EC: 'ECE',
  EE: 'EEE',
  ME: 'MECHANICAL',
  CV: 'CIVIL',
  CI: 'AI ML',
  AI: 'AI ML',
  AD: 'AI DS',
  DS: 'AI DS',
  AT: 'AI DS',
  CY: 'IOT',
  IC: 'IOT',
};

export const BRANCH_USN_CODES = Object.entries(USN_CODE_TO_BRANCH).reduce((acc, [code, branch]) => {
  acc[branch] = [...(acc[branch] ?? []), code];
  return acc;
}, {});

export const ENTRY_TYPES = ['regular', 'lateral'];

export function normalizeUsn(input) {
  return String(input ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/** Academic year starts in July: in Sept 2026 a 4th year was admitted in 2023. */
export function expectedAdmissionYear(academicYear, now = new Date()) {
  const index = ['1st', '2nd', '3rd', '4th'].indexOf(academicYear);
  if (index === -1) return null;
  const academicStart = now.getMonth() >= 6 ? now.getFullYear() : now.getFullYear() - 1;
  return (academicStart - index) % 100;
}

export function effectiveEntry(academicYear, entry) {
  return academicYear === '1st' ? 'regular' : ENTRY_TYPES.includes(entry) ? entry : 'regular';
}

export function needsRegistrationNumber(academicYear, entry = 'regular') {
  return academicYear === '1st' || (academicYear === '2nd' && entry === 'lateral');
}

export function usnAdmissionYear(academicYear, entry = 'regular', now = new Date()) {
  const expected = expectedAdmissionYear(academicYear, now);
  if (expected === null) return null;
  return effectiveEntry(academicYear, entry) === 'lateral' ? (expected + 1) % 100 : expected;
}

/** The implied admission year plus one older, for students repeating a year. */
export function allowedAdmissionYears(academicYear, entry = 'regular', now = new Date()) {
  const year = usnAdmissionYear(academicYear, entry, now);
  if (year === null) return [];
  return [...new Set([year, (year + 99) % 100])];
}

const pad2 = (n) => String(n).padStart(2, '0');

export function usnPrefix(academicYear, entry = 'regular', now = new Date()) {
  if (needsRegistrationNumber(academicYear, entry)) return '';
  const year = usnAdmissionYear(academicYear, entry, now);
  return year === null ? '' : `${USN_COLLEGE_CODE}${pad2(year)}`;
}

export function usnExample(academicYear, course, entry = 'regular', now = new Date()) {
  const year = usnAdmissionYear(academicYear, entry, now);
  const code = BRANCH_USN_CODES[course]?.[0] ?? 'CS';
  return `${USN_COLLEGE_CODE}${year === null ? 'YY' : pad2(year)}${code}001`;
}

export function validateUsn(rawUsn, academicYear, course, entry = 'regular', now = new Date()) {
  const usn = normalizeUsn(rawUsn);
  const example = usnExample(academicYear, course, entry, now);

  if (usn.length !== USN_LENGTH) {
    return { ok: false, error: `USN must be exactly ${USN_LENGTH} characters, like ${example}. You entered ${usn.length}.` };
  }
  if (!USN_PATTERN.test(usn)) {
    return {
      ok: false,
      error: `USN format looks wrong. Expected college code, 2-digit admission year, 2-letter branch code and 3 digits, like ${example}.`,
    };
  }
  if (!usn.startsWith(USN_COLLEGE_CODE)) {
    return { ok: false, error: `USN should start with ${USN_COLLEGE_CODE} for this college. Yours starts with ${usn.slice(0, 3)}.` };
  }

  const admissionYear = Number.parseInt(usn.slice(3, 5), 10);
  const allowed = allowedAdmissionYears(academicYear, entry, now);
  if (allowed.length > 0 && !allowed.includes(admissionYear)) {
    const expected = usnAdmissionYear(academicYear, entry, now);
    const who = effectiveEntry(academicYear, entry) === 'lateral' ? 'diploma lateral-entry ' : '';
    const hint =
      academicYear === '1st'
        ? 'Check the academic year you selected.'
        : 'Check the academic year and how you joined (regular or diploma lateral entry).';
    return {
      ok: false,
      error: `A ${who}${academicYear} year USN normally starts ${USN_COLLEGE_CODE}${pad2(expected ?? 0)}. Yours says ${usn.slice(0, 5)}. ${hint}`,
    };
  }

  const branchCode = usn.slice(5, 7);
  const expectedCodes = BRANCH_USN_CODES[course];
  if (expectedCodes && !expectedCodes.includes(branchCode)) {
    return {
      ok: false,
      error: `USN branch code ${branchCode} does not match ${course} (expected ${expectedCodes.join(' or ')}). Check the branch you selected.`,
    };
  }
  return { ok: true, usn };
}

export function validateRegistrationNumber(raw) {
  const value = normalizeUsn(raw);
  if (value.length < 4 || value.length > 20) {
    return { ok: false, error: 'Registration number must be 4 to 20 letters or digits.' };
  }
  return { ok: true, usn: value };
}
