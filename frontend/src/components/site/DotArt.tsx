const COLS = 24;
const ROWS = 14;

/** Halftone artwork made from a name: the same name always gives the same picture. */
export function DotArt({ seed, className }: { seed: string; className?: string }) {
  let h = 2166136261;
  for (const c of seed.toLowerCase()) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  const pick = (n: number) => ((h >>> (n * 5)) & 31) / 31;
  // Two wave sources, somewhere around the picture; the dots show where the waves add up.
  const ax = pick(0) * COLS;
  const ay = -2 + pick(1) * 6;
  const bx = COLS - pick(2) * COLS * 0.6;
  const by = ROWS + 3 - pick(3) * 8;
  const pace = 0.55 + pick(4) * 0.5;
  let path = '';
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const wave = Math.sin(Math.hypot(x - ax, y - ay) * pace) + Math.sin(Math.hypot(x - bx, y - by) * pace * 0.8);
      const r = Math.round((0.07 + 0.42 * ((wave + 2) / 4) ** 1.5) * 100) / 100;
      path += `M${x + 0.5 - r} ${y + 0.5}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
    }
  }
  return (
    <svg viewBox={`0 0 ${COLS} ${ROWS}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true" fill="currentColor" className={className}>
      <path d={path.replace(/(\.\d\d)\d+/g, '$1')} />
    </svg>
  );
}
