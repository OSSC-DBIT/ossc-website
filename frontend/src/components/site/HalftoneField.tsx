'use client';

import { useEffect, useRef } from 'react';
import { cn } from '@/lib/utils';

/**
 * The club banner's dot pattern, live. Dots form the wordmark (or `text`), swell under the pointer
 * and carry a ripple from every click. Drawn on a 2D canvas behind the content of the nearest
 * [data-field]; the letters fill its [data-stage] element. Decorative: the page's text is HTML.
 * It stops off-screen, idles at a low frame rate, and is a still picture for reduced motion.
 */

// Banner colours: letters run cream -> amber -> orange from top to bottom, then the background dots.
const LETTERS = ['#fdf3e7', '#fde6cb', '#ffd3a0', '#ffbf78', '#ffa953', '#fb8f3c', '#f2712b', '#e95420'];
const PLUM = LETTERS.length;
const EMBER = PLUM + 1;
const HOT = PLUM + 2;
const TONES = {
  dark: [...LETTERS, '#74346a', '#a83a1c', '#ff8a45'],
  // On the orange of .flame.
  flame: [...LETTERS, '#c23c0c', '#ffb45e', '#fdf3e7'],
};

type Cell = { x: number; y: number; bg: number; letter: number; color: number; hot: boolean; phase: number; delay: number };
type Ripple = { x: number; y: number; at: number };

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

export function HalftoneField({ text, tone = 'dark', className }: { text?: string; tone?: keyof typeof TONES; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const field = canvas?.closest<HTMLElement>('[data-field]');
    const ctx = canvas?.getContext('2d');
    if (!canvas || !field || !ctx) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const colors = TONES[tone];
    let cells: Cell[] = [];
    let pitch = 11;
    let width = 0;
    let height = 0;
    let frame = 0;
    let last = 0;
    let cost = 4; // milliseconds per drawing, averaged
    let visible = true;
    let born = performance.now();
    let ripples: Ripple[] = [];
    const pointer = { x: -999, y: -999, power: 0, target: 0 };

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

      const cols = Math.ceil(width / pitch);
      const rows = Math.ceil(height / pitch);
      const stage = field.querySelector('[data-stage]')?.getBoundingClientRect();
      // Letter coverage per cell: draw the letters 4x finer than the dots and average.
      const FINE = 4;
      let ink: Uint8ClampedArray | null = null;
      let sx = 0;
      let sy = 0;
      let sw = 0;
      let sh = 0;
      if (stage) {
        sx = Math.round((stage.left - box.left) / pitch);
        sy = Math.round((stage.top - box.top) / pitch);
        sw = Math.floor(stage.width / pitch);
        sh = Math.floor(stage.height / pitch);
        const off = document.createElement('canvas');
        off.width = sw * FINE;
        off.height = sh * FINE;
        const o = off.getContext('2d', { willReadFrequently: true });
        if (o && sw && sh) {
          if (text) {
            o.font = `800 ${off.height * 1.3}px ${getComputedStyle(field).getPropertyValue('--font-funnel-display') || 'sans-serif'}`;
            o.textBaseline = 'alphabetic';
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
            x: (c + 0.5) * pitch,
            y: (r + 0.5) * pitch,
            bg: light * (hot ? 0.45 : 0.14 + m * 0.18),
            letter: letter > 0.12 ? 0.35 + 0.6 * letter : 0,
            color: letter > 0.12 ? Math.min(PLUM - 1, Math.floor(((r - sy) / Math.max(1, sh)) * PLUM)) : hot ? EMBER : PLUM,
            hot,
            phase: m * 6.28,
            delay: ((c - sx) / Math.max(1, sw)) * 620 + n * 260,
          });
        }
      }
    }

    function draw(now: number) {
      if (!ctx) return;
      const age = still ? 1e6 : now - born;
      pointer.power += (pointer.target - pointer.power) * 0.14;
      ripples = ripples.filter((p) => now - p.at < 1500);
      const reach = Math.max(110, pitch * 13);
      const buckets: number[][] = colors.map(() => []);
      for (const cell of cells) {
        let wave = 0;
        for (const p of ripples) {
          const t = now - p.at;
          const d = Math.hypot(cell.x - p.x, cell.y - p.y) - t * 0.62;
          if (d > -110 && d < 110) wave += Math.exp(-(d * d) / 1500) * (1 - t / 1500);
        }
        if (pointer.power > 0.01) {
          const d = Math.hypot(cell.x - pointer.x, cell.y - pointer.y);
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
          size = cell.bg * (cell.hot && !still ? 1 + 0.55 * Math.sin(now * 0.0016 + cell.phase) : 1) + wave * 0.62;
          if (wave > 0.3) color = HOT;
          else if (wave > 0.1) color = EMBER;
        }
        const radius = Math.min(1, size) * pitch * 0.5;
        if (radius > 0.25) buckets[color].push(cell.x, cell.y, radius);
      }
      ctx.clearRect(0, 0, width, height);
      buckets.forEach((dots, i) => {
        if (!dots.length) return;
        ctx.fillStyle = colors[i];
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
      if (!visible) return;
      const busy = now - born < 1600 || ripples.length > 0 || pointer.power > 0.02 || pointer.target > 0;
      // At most a third of the time goes to drawing, so slow devices stay responsive to clicks.
      if (now - last > (busy ? cost * 3 : Math.max(70, cost * 8)) && !('navigating' in document.documentElement.dataset)) {
        last = now;
        const start = performance.now();
        draw(now);
        cost += (performance.now() - start - cost) * 0.2;
      }
      frame = requestAnimationFrame(loop);
    }
    const start = () => {
      if (!still && visible && !frame) frame = requestAnimationFrame(loop);
    };

    const place = (e: PointerEvent) => {
      const box = canvas.getBoundingClientRect();
      return { x: e.clientX - box.left, y: e.clientY - box.top };
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      Object.assign(pointer, place(e), { target: 1 });
    };
    const leave = () => {
      pointer.target = 0;
    };
    const down = (e: PointerEvent) => {
      ripples = [...ripples.slice(-3), { ...place(e), at: performance.now() }];
    };

    build();
    draw(born);
    // With `text`, the letters need the web font.
    if (text) document.fonts.ready.then(() => { build(); draw(performance.now()); });
    const resize = new ResizeObserver(() => {
      build();
      draw(performance.now());
    });
    resize.observe(canvas);
    const seen = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      start();
    });
    seen.observe(canvas);
    if (!still) {
      born = performance.now();
      field.addEventListener('pointermove', move);
      field.addEventListener('pointerleave', leave);
      field.addEventListener('pointerdown', down);
      start();
    }
    return () => {
      cancelAnimationFrame(frame);
      visible = false;
      resize.disconnect();
      seen.disconnect();
      field.removeEventListener('pointermove', move);
      field.removeEventListener('pointerleave', leave);
      field.removeEventListener('pointerdown', down);
    };
  }, [text, tone]);

  return <canvas ref={ref} aria-hidden="true" className={cn('pointer-events-none absolute inset-0 -z-10 size-full', className)} />;
}
