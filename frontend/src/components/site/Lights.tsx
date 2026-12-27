'use client';

import { useEffect } from 'react';

/** Moves the light on the .lit card under the pointer (globals.css). One listener for the page. */
export function Lights() {
  useEffect(() => {
    let frame = 0;
    let last: PointerEvent | null = null;
    const update = () => {
      frame = 0;
      const card = last?.target instanceof Element ? last.target.closest<HTMLElement>('.lit') : null;
      if (!card || !last) return;
      const box = card.getBoundingClientRect();
      card.style.setProperty('--mx', `${Math.round(last.clientX - box.left)}px`);
      card.style.setProperty('--my', `${Math.round(last.clientY - box.top)}px`);
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      last = e;
      if (!frame) frame = requestAnimationFrame(update);
    };
    window.addEventListener('pointermove', move, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', move);
    };
  }, []);
  return null;
}
