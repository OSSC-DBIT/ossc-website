'use client';

import { useEffect, useRef } from 'react';

const PITCH = 11;
const REACH = 150;
const SIZE = (REACH + PITCH) * 2;
const LIFE = 560;

/**
 * Click feedback for the whole site: a ring of banner dots that swells outward from the pointer.
 * Dots sit on one fixed grid, so clicks line up like print. Skipped in form fields, for reduced
 * motion, and over [data-field], which ripples by itself. The canvas is only as large as the ring.
 */
export function ClickRipple() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = SIZE * dpr;
    canvas.height = SIZE * dpr;
    ctx.scale(dpr, dpr);
    let frame = 0;
    let at = 0;
    // Where the grid falls relative to the click.
    let shift = { x: 0, y: 0 };

    const draw = (now: number) => {
      const k = Math.max(0, now - at) / LIFE;
      ctx.clearRect(0, 0, SIZE, SIZE);
      if (k >= 1) {
        frame = 0;
        canvas.style.visibility = 'hidden';
        return;
      }
      const front = REACH * (1 - (1 - k) ** 2.4);
      const mid = SIZE / 2;
      ctx.beginPath();
      for (let x = shift.x; x < SIZE; x += PITCH) {
        for (let y = shift.y; y < SIZE; y += PITCH) {
          const d = Math.hypot(x - mid, y - mid);
          const size = Math.exp(-((d - front) ** 2) / 420) * (1 - k) * PITCH * 0.52;
          if (size < 0.4) continue;
          ctx.moveTo(x + size, y);
          ctx.arc(x, y, size, 0, 6.2832);
        }
      }
      ctx.fill();
      frame = requestAnimationFrame(draw);
    };

    const down = (e: PointerEvent) => {
      const el = e.target instanceof Element ? e.target : null;
      if (reduced.matches || e.button !== 0 || !el) return;
      if (el.closest('input, textarea, select, label, [contenteditable]')) return;
      const control = el.closest('a, button, summary');
      if (!control && el.closest('[data-field]')) return;
      const left = e.clientX - SIZE / 2;
      const top = e.clientY - SIZE / 2;
      shift = { x: (((-left % PITCH) + PITCH) % PITCH) - PITCH, y: (((-top % PITCH) + PITCH) % PITCH) - PITCH };
      ctx.fillStyle = control ? '#ffb45e' : '#e95420';
      canvas.style.transform = `translate(${left}px, ${top}px)`;
      canvas.style.visibility = 'visible';
      at = performance.now();
      if (!frame) frame = requestAnimationFrame(draw);
    };
    window.addEventListener('pointerdown', down, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('pointerdown', down);
    };
  }, []);
  // Clipped by a full-screen box, so a ring at the edge never makes the page scroll.
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-[60] overflow-hidden">
      <canvas ref={ref} style={{ width: SIZE, height: SIZE, visibility: 'hidden' }} />
    </div>
  );
}
