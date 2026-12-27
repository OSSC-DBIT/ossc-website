'use client';

import { useEffect, useRef } from 'react';

const PITCH = 11;
const REACH = 150;
const LIFE = 620;

/**
 * Click feedback for the whole site: a ring of banner dots that swells outward from the pointer.
 * Dots sit on one fixed grid, so overlapping clicks line up like print. Skipped in form fields,
 * for reduced motion, and over [data-field], which ripples by itself.
 */
export function ClickRipple() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    let ripples: { x: number; y: number; at: number; color: string }[] = [];
    let frame = 0;

    const draw = (now: number) => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ripples = ripples.filter((r) => now - r.at < LIFE);
      for (const r of ripples) {
        const k = Math.max(0, now - r.at) / LIFE;
        const front = REACH * (1 - (1 - k) ** 2.4);
        ctx.fillStyle = r.color;
        ctx.beginPath();
        for (let gx = Math.ceil((r.x - REACH) / PITCH); gx * PITCH <= r.x + REACH; gx++) {
          for (let gy = Math.ceil((r.y - REACH) / PITCH); gy * PITCH <= r.y + REACH; gy++) {
            const x = gx * PITCH;
            const y = gy * PITCH;
            const d = Math.hypot(x - r.x, y - r.y);
            const size = Math.exp(-((d - front) ** 2) / 420) * (1 - k) * PITCH * 0.52;
            if (size < 0.4) continue;
            ctx.moveTo(x + size, y);
            ctx.arc(x, y, size, 0, 6.2832);
          }
        }
        ctx.fill();
      }
      frame = ripples.length ? requestAnimationFrame(draw) : 0;
    };

    const down = (e: PointerEvent) => {
      const el = e.target instanceof Element ? e.target : null;
      if (reduced.matches || e.button !== 0 || !el) return;
      if (el.closest('input, textarea, select, label, [contenteditable]')) return;
      const control = el.closest('a, button, summary');
      if (!control && el.closest('[data-field]')) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.round(window.innerWidth * dpr);
      const h = Math.round(window.innerHeight * dpr);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ripples = [...ripples.slice(-4), { x: e.clientX, y: e.clientY, at: performance.now(), color: control ? '#ffb45e' : '#e95420' }];
      if (!frame) frame = requestAnimationFrame(draw);
    };
    window.addEventListener('pointerdown', down, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('pointerdown', down);
    };
  }, []);
  return <canvas ref={ref} aria-hidden="true" className="pointer-events-none fixed inset-0 z-[60] size-full" />;
}
