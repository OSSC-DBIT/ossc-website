'use client';

// The aurora light and small motion helpers. Content is complete in the server HTML; both only add movement to things
// that are still below the screen when the page starts, and do nothing for reduced motion.

import dynamic from 'next/dynamic';
import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';

const Aurora = dynamic(() => import('@/components/Aurora'), { ssr: false });

const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Calls `enter` once when the element scrolls into view; `wait` runs first if it is below the screen. */
function onEnter(el: Element, wait: () => void, enter: () => void) {
  if (still() || !('IntersectionObserver' in window) || el.getBoundingClientRect().top < window.innerHeight) return;
  wait();
  const io = new IntersectionObserver(
    ([entry]) => {
      // Also when the visitor jumped past it.
      if (!entry.isIntersecting && entry.boundingClientRect.top > 0) return;
      io.disconnect();
      enter();
    },
    { rootMargin: '0px 0px -6% 0px' },
  );
  io.observe(el);
  return () => {
    io.disconnect();
    enter();
  };
}

/** Rises into place on scroll. */
export function Reveal({ children, delay = 0, className }: { children: React.ReactNode; delay?: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    return onEnter(
      el,
      () => el.setAttribute('data-reveal', 'wait'),
      () => el.setAttribute('data-reveal', 'in'),
    );
  }, []);
  return (
    <div ref={ref} className={className} style={delay ? { transitionDelay: `${delay}s` } : undefined}>
      {children}
    </div>
  );
}

/** Whole number that counts up on scroll. The real value is in the HTML for crawlers and readers. */
export function Counter({ value, className }: { value: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let frame = 0;
    const text = (n: number) => {
      el.textContent = Math.round(n).toLocaleString('en-IN');
    };
    const stop = onEnter(
      el,
      () => {},
      () => {
        const start = performance.now();
        const step = (now: number) => {
          const k = Math.min(1, Math.max(0, now - start) / 900);
          text(value * (1 - (1 - k) ** 3));
          if (k < 1) frame = requestAnimationFrame(step);
        };
        frame = requestAnimationFrame(step);
      },
    );
    return () => {
      stop?.();
      cancelAnimationFrame(frame);
      text(value);
    };
  }, [value]);
  return (
    <span ref={ref} className={className}>
      {value.toLocaleString('en-IN')}
    </span>
  );
}

/** Slow aurora light behind a hero (React Bits Aurora). Still light on phones and for reduced motion. */
export function AuroraBackground({ className, intensity = 1 }: { className?: string; intensity?: number }) {
  const [moving, setMoving] = useState(false);
  useEffect(() => {
    const wide = window.matchMedia('(min-width: 640px) and (prefers-reduced-motion: no-preference)');
    const update = () => setMoving(wide.matches);
    update();
    wide.addEventListener('change', update);
    return () => wide.removeEventListener('change', update);
  }, []);
  return (
    <div aria-hidden="true" className={cn('pointer-events-none absolute inset-0 -z-20 overflow-hidden', className)}>
      <div className="glow absolute inset-0" />
      {moving && (
        <div className="absolute inset-x-0 top-0 h-[60%] opacity-35 [mask-image:linear-gradient(to_bottom,#000_25%,transparent)]">
          {/* Drawn small and stretched: it is a soft blur, so it looks the same at a fraction of the work. */}
          <Aurora colorStops={['#5e2750', '#e95420', '#7e3f9e']} amplitude={0.7 * intensity} blend={0.75} speed={0.35} dpr={0.25} />
        </div>
      )}
      <div className="grid-bg absolute inset-0" />
      <div className="noise absolute inset-0" />
    </div>
  );
}
