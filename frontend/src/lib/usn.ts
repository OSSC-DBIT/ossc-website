// Client-side mirror of backend/src/lib/usn.js, used only for hints. The server validates.

export function needsRegistrationNumber(year: string, entry: string) {
  return year === '1st' || (year === '2nd' && entry === 'lateral');
}

export function usnExample(year: string, course: string, entry: string, branchCodes: Record<string, string[]>, college = '1DB', now = new Date()) {
  const index = ['1st', '2nd', '3rd', '4th'].indexOf(year);
  if (index === -1) return `${college}YYCS001`;
  const academicStart = now.getMonth() >= 6 ? now.getFullYear() : now.getFullYear() - 1;
  let admission = (academicStart - index) % 100;
  if (year !== '1st' && entry === 'lateral') admission = (admission + 1) % 100;
  const code = branchCodes[course]?.[0] ?? 'CS';
  return `${college}${String(admission).padStart(2, '0')}${code}001`;
}
