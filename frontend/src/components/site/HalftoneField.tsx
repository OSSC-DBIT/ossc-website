'use client';

import { useEffect, useRef } from 'react';
import { cn } from '@/lib/utils';

/**
 * The club banner's dot pattern, live. Dots form the wordmark (or `text`), swell under the pointer
 * and carry a ripple from every click. Drawn on a 2D canvas behind the content of the nearest
 * [data-field]; the letters fill its [data-stage] element. Decorative: the page's text is HTML.
 *
 * At rest the canvas is a finished picture and nothing runs. It animates only while the letters
 * light up (on load, and whenever the visitor comes back to it), under the pointer and after a
 * click, and then redraws only the dots that changed. Still for reduced motion.
 */

// Banner colours: letters run cream -> amber -> orange from top to bottom, then the background dots.
const LETTERS = ['#fdf3e7', '#fde6cb', '#ffd3a0', '#ffbf78', '#ffa953', '#fb8f3c', '#f2712b', '#e95420'];
const PLUM = LETTERS.length;
const EMBER = PLUM + 1;
const HOT = PLUM + 2;
const COLORS = [...LETTERS, '#74346a', '#a83a1c', '#ff8a45'];
const LIGHT_UP = 1450;
const RIPPLE = 1200;

type Cell = { bg: number; letter: number; color: number; delay: number };
type Area = { x0: number; y0: number; x1: number; y1: number };

/** O with the open source notch, S, S, C: the letters of the logo, as plain shapes. */
function drawWordmark(c: CanvasRenderingContext2D, w: number, h: number) {
  const u = Math.min(h, w / 3.38);
  const top = h - u;
  const ring = (cx: number, t: number, from: number, to: number) => {
    c.lineWidth = t * u;
    c.beginPath();
    c.arc(cx * u, top + u / 2, (0.5 - t / 2) * u, from, to);
    c.stroke();
  };
  const s = (left: number) => {
    const t = 0.225;
    const r = (1 - t) / 4;
    const cx = (left + r + t / 2) * u;
    c.lineWidth = t * u;
    c.beginPath();
    c.arc(cx, top + (t / 2 + r) * u, r * u, -0.08 * Math.PI, 0.5 * Math.PI, true);
    c.arc(cx, top + (t / 2 + 3 * r) * u, r * u, -0.5 * Math.PI, 0.92 * Math.PI);
    c.stroke();
  };
  ring(0.5, 0.29, 0.63 * Math.PI, 2.37 * Math.PI);
  s(1.06);
  s(1.73);
  ring(2.9, 0.27, 0.22 * Math.PI, 1.78 * Math.PI);
}

export function HalftoneField({ text, className }: { text?: string; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const field = canvas?.closest<HTMLElement>('[data-field]');
    const ctx = canvas?.getContext('2d');
    if (!canvas || !field || !ctx) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let cells: Cell[] = [];
    let cols = 0;
    let rows = 0;
    let pitch = 11;
    let width = 0;
    let height = 0;
    let letters: Area | null = null;
    let frame = 0;
    let lit = still ? -Infinity : performance.now();
    let ripples: { x: number; y: number; at: number }[] = [];
    let dirty: Area | null = null;
    const pointer = { x: 0, y: 0, power: 0, target: 0 };

    const all = (): Area => ({ x0: 0, y0: 0, x1: width, y1: height });
    const join = (a: Area | null, b: Area | null): Area | null =>
      a && b ? { x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) } : (a ?? b);
    const around = (x: number, y: number, r: number): Area => ({ x0: x - r, y0: y - r, x1: x + r, y1: y + r });

    function build() {
      if (!canvas || !field || !ctx) return;
      const box = canvas.getBoundingClientRect();
      width = box.width;
      height = box.height;
      if (!width || !height) return;
      // About 130 dots across at most, so large screens do not draw more than laptops.
      pitch = width < 640 ? 5.5 : Math.max(11, width / 131);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cols = Math.ceil(width / pitch);
      rows = Math.ceil(height / pitch);

      // Letter coverage per cell: draw the letters 4x finer than the dots and average.
      const FINE = 4;
      const stage = field.querySelector('[data-stage]')?.getBoundingClientRect();
      let ink: Uint8ClampedArray | null = null;
      let sx = 0;
      let sy = 0;
      let sw = 0;
      let sh = 0;
      letters = null;
      if (stage) {
        sx = Math.round((stage.left - box.left) / pitch);
        sy = Math.round((stage.top - box.top) / pitch);
        sw = Math.floor(stage.width / pitch);
        sh = Math.floor(stage.height / pitch);
        letters = { x0: (sx - 1) * pitch, y0: (sy - 1) * pitch, x1: (sx + sw + 1) * pitch, y1: (sy + sh + 1) * pitch };
        const off = document.createElement('canvas');
        off.width = sw * FINE;
        off.height = sh * FINE;
        const o = off.getContext('2d', { willReadFrequently: true });
        if (o && sw && sh) {
          if (text) {
            o.font = `800 ${off.height * 1.3}px ${getComputedStyle(field).getPropertyValue('--font-funnel-display') || 'sans-serif'}`;
            o.fillText(text, 0, off.height * 0.96, off.width);
          } else drawWordmark(o, off.width, off.height);
          ink = o.getImageData(0, 0, off.width, off.height).data;
        }
      }
      const coverage = (c: number, r: number) => {
        const cx = c - sx;
        const cy = r - sy;
        if (!ink || cx < 0 || cy < 0 || cx >= sw || cy >= sh) return 0;
        let sum = 0;
        for (let y = 0; y < FINE; y++) for (let x = 0; x < FINE; x++) sum += ink[((cy * FINE + y) * sw * FINE + cx * FINE + x) * 4 + 3];
        return sum / (255 * FINE * FINE);
      };

      cells = [];
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const letter = coverage(c, r);
          // Fixed noise, so a resize does not reshuffle the pattern.
          const n = Math.abs(Math.sin(c * 127.1 + r * 311.7) * 43758.5453) % 1;
          const m = Math.abs(Math.sin(c * 269.5 + r * 183.3) * 24634.6345) % 1;
          // Densest at the top right, fading out where the text sits.
          const light = Math.max(0, 1 - r / rows) * (0.35 + (0.65 * c) / cols);
          const hot = n > 0.9;
          cells.push({
            bg: light * (hot ? 0.3 + m * 0.35 : 0.14 + m * 0.18),
            letter: letter > 0.12 ? 0.35 + 0.6 * letter : 0,
            color: letter > 0.12 ? Math.min(PLUM - 1, Math.floor(((r - sy) / Math.max(1, sh)) * PLUM)) : hot ? EMBER : PLUM,
            delay: ((c - sx) / Math.max(1, sw)) * 620 + n * 260,
          });
        }
      }
    }

    /** Draws the dots inside `area` as they are at `now`. */
    function draw(area: Area, now: number) {
      if (!ctx || !cells.length) return;
      const c0 = Math.max(0, Math.floor(area.x0 / pitch));
      const r0 = Math.max(0, Math.floor(area.y0 / pitch));
      const c1 = Math.min(cols, Math.ceil(area.x1 / pitch));
      const r1 = Math.min(rows, Math.ceil(area.y1 / pitch));
      if (c1 <= c0 || r1 <= r0) return;
      const age = now - lit;
      const reach = Math.max(110, pitch * 12);
      const buckets: number[][] = COLORS.map(() => []);
      for (let r = r0; r < r1; r++) {
        for (let c = c0; c < c1; c++) {
          const cell = cells[r * cols + c];
          const x = (c + 0.5) * pitch;
          const y = (r + 0.5) * pitch;
          let wave = 0;
          for (const p of ripples) {
            const t = now - p.at;
            const d = Math.hypot(x - p.x, y - p.y) - t * 0.62;
            if (d > -110 && d < 110) wave += Math.exp(-(d * d) / 1500) * Math.max(0, 1 - t / RIPPLE);
          }
          if (pointer.power > 0.01) {
            const d = Math.hypot(x - pointer.x, y - pointer.y);
            if (d < reach) wave += (1 - d / reach) ** 2 * 0.75 * pointer.power;
          }
          let size: number;
          let color = cell.color;
          if (cell.letter) {
            const k = Math.min(1, Math.max(0, (age - cell.delay) / 520));
            // Ease out with a small overshoot, so the letters pop into place.
            const grow = 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2;
            // Letters thin out as a wave passes, showing the dots they are made of.
            size = cell.letter * grow * (1 - Math.min(0.62, wave * 0.6));
          } else {
            size = cell.bg + wave * 0.62;
            if (wave > 0.3) color = HOT;
            else if (wave > 0.1) color = EMBER;
          }
          const radius = Math.min(1, size) * pitch * 0.5;
          if (radius > 0.25) buckets[color].push(x, y, radius);
        }
      }
      ctx.clearRect(c0 * pitch, r0 * pitch, (c1 - c0) * pitch, (r1 - r0) * pitch);
      buckets.forEach((dots, i) => {
        if (!dots.length) return;
        ctx.fillStyle = COLORS[i];
        ctx.beginPath();
        for (let j = 0; j < dots.length; j += 3) {
          ctx.moveTo(dots[j] + dots[j + 2], dots[j + 1]);
          ctx.arc(dots[j], dots[j + 1], dots[j + 2], 0, 6.2832);
        }
        ctx.fill();
      });
    }

    function loop(now: number) {
      frame = 0;
      const lighting = now - lit < LIGHT_UP;
      ripples = ripples.filter((p) => now - p.at < RIPPLE);
      pointer.power += (pointer.target - pointer.power) * 0.16;
      if (pointer.power < 0.01) pointer.power = 0;
      // What moves now, plus what moved in the last frame and has to return to rest.
      let moving: Area | null = lighting ? letters : null;
      if (pointer.power) moving = join(moving, around(pointer.x, pointer.y, Math.max(110, pitch * 12)));
      for (const p of ripples) moving = join(moving, around(p.x, p.y, (now - p.at) * 0.62 + 110));
      const area = join(moving, dirty);
      if (area) draw(area, now);
      dirty = moving;
      // A pointer that rests needs no more frames; moving it starts the loop again.
      const settled = Math.abs(pointer.target - pointer.power) < 0.02;
      if (lighting || ripples.length || !settled || (area && !moving)) wake();
    }
    const wake = () => {
      if (!frame && !still) frame = requestAnimationFrame(loop);
    };

    const place = (e: PointerEvent) => {
      const box = canvas.getBoundingClientRect();
      return { x: e.clientX - box.left, y: e.clientY - box.top };
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      Object.assign(pointer, place(e), { target: 1 });
      wake();
    };
    const leave = () => {
      pointer.target = 0;
      wake();
    };
    const down = (e: PointerEvent) => {
      ripples = [...ripples.slice(-2), { ...place(e), at: performance.now() }];
      wake();
    };

    const paint = () => {
      build();
      draw(all(), performance.now());
      wake();
    };
    paint();
    // With `text`, the letters need the web font.
    if (text) document.fonts.ready.then(paint);
    let size = `${width}x${height}`;
    const resize = new ResizeObserver(() => {
      const box = canvas.getBoundingClientRect();
      if (`${box.width}x${box.height}` === size) return;
      size = `${box.width}x${box.height}`;
      paint();
    });
    resize.observe(canvas);
    // Light up again when the visitor comes back. The latest entry counts: a fast scroll can report
    // leaving and returning together.
    let away = false;
    const seen = new IntersectionObserver((entries) => {
      const here = entries[entries.length - 1].isIntersecting;
      if (here && away) {
        lit = still ? -Infinity : performance.now();
        ripples = [];
        draw(all(), performance.now());
        wake();
      }
      away = !here;
    });
    seen.observe(canvas);
    if (!still) {
      field.addEventListener('pointermove', move);
      field.addEventListener('pointerleave', leave);
      field.addEventListener('pointerdown', down);
    }
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      seen.disconnect();
      field.removeEventListener('pointermove', move);
      field.removeEventListener('pointerleave', leave);
      field.removeEventListener('pointerdown', down);
    };
  }, [text]);

  return <canvas ref={ref} aria-hidden="true" className={cn('pointer-events-none absolute inset-0 -z-10 size-full', className)} />;
}
