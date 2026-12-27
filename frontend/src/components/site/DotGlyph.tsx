import type { TrackKind } from '@/lib/tracks';
import { cn } from '@/lib/utils';

// 11 x 9 dot pictures, one per track. "@" large dot, "#" full dot, "+" half dot, "." background dot.
const GLYPHS: Record<TrackKind, string[]> = {
  // A binary tree.
  dsa: ['...........', '.....@.....', '....+.+....', '...+...+...', '..@.....@..', '...........', '.+.+...+.+.', '.@.@...@.@.', '...........'],
  // A branch that leaves the main line and merges back.
  oss: ['...........', '...##@##...', '..#.....#..', '..#.....#..', '..#.....#..', '..#.....#..', '##@#####@##', '...........', '...........'],
  // A spark.
  ai: ['.....#.....', '.....#.....', '....###..+.', '...#####...', '.#########.', '...#####...', '.+..###....', '.....#.....', '.....#.....'],
  // A browser window.
  web: ['###########', '#.#.#.....#', '###########', '#.........#', '#.+++.###.#', '#.....###.#', '#.+++.###.#', '#.........#', '###########'],
  // A shell prompt.
  linux: ['...........', '.##........', '...##......', '.....##....', '...##......', '.##........', '...........', '......#####', '...........'],
  other: ['...........', '..#.....#..', '.....+.....', '...........', '..+..#..+..', '...........', '.....+.....', '..#.....#..', '...........'],
};
const RADIUS: Record<string, number> = { '@': 0.85, '#': 0.42, '+': 0.27, '.': 0.1 };

export function DotGlyph({ kind, className }: { kind: TrackKind; className?: string }) {
  return (
    <svg viewBox="0 0 11 9" aria-hidden="true" fill="currentColor" className={cn('glyph', className)}>
      {GLYPHS[kind].flatMap((row, y) =>
        [...row].map((dot, x) => <circle key={`${x}-${y}`} cx={x + 0.5} cy={y + 0.5} r={RADIUS[dot]} opacity={dot === '.' ? 0.45 : 1} style={{ '--i': x + y } as React.CSSProperties} />),
      )}
    </svg>
  );
}
