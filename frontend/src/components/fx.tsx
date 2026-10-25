'use client';

// OSSC motion and effect primitives (React Bits based), tuned to the brand.
// - The WebGL aurora loads on the client only, with a CSS gradient underneath; skipped on phones
//   and for reduced motion.
// - Reveal is CSS-driven and visible without JavaScript.

import dynamic from 'next/dynamic';
import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'motion/react';
import CountUp from '@/components/CountUp';
import RotatingTextBase from '@/components/RotatingText';
import SpotlightCardBase from '@/components/SpotlightCard';
import { cn } from '@/lib/utils';

const Aurora = dynamic(() => import('@/components/Aurora'), { ssr: false });

export const BRAND = { orange: '#e95420', orangeLight: '#ff7a45', aubergine: '#2c001e', plum: '#5e2750', violet: '#7e3f9e', bg: '#160a15' };

/** True after mount on screens wider than `min` px (WebGL is skipped on small phones to save battery). */
function useWide(min = 640) {
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(`(min-width: ${min}px)`);
    const on = () => setWide(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [min]);
  return wide;
}

/** Slow aurora light behind a hero. Static gradient on phones and for reduced motion. */
export function AuroraBackground({ className, intensity = 1 }: { className?: string; intensity?: number }) {
  const reduce = useReducedMotion();
  const wide = useWide();
  return (
    <div aria-hidden="true" className={cn('pointer-events-none absolute inset-0 overflow-hidden', className)}>
      <div className="absolute inset-0 glow" />
      {wide && !reduce && (
        <div className="absolute inset-x-0 top-0 h-[60%] opacity-35 [mask-image:linear-gradient(to_bottom,#000_25%,transparent)]">
          <Aurora colorStops={[BRAND.plum, BRAND.orange, BRAND.violet]} amplitude={0.7 * intensity} blend={0.75} speed={0.35} dpr={1.25} />
        </div>
      )}
      <div className="absolute inset-0 grid-bg" />
      <div className="absolute inset-0 noise" />
    </div>
  );
}

/**
 * Reveal on scroll. Content is visible in the server HTML; the hidden start state applies only
 * once JavaScript has marked <html class="js"> (see app/layout.tsx and globals.css).
 */
export function Reveal({ children, delay = 0, className }: { children: React.ReactNode; delay?: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    document.documentElement.classList.add('hydrated');
    const el = ref.current;
    if (!el) return;
    if (!('IntersectionObserver' in window)) {
      el.classList.add('is-in');
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            el.classList.add('is-in');
            io.disconnect();
          }
        }
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.08 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} data-reveal className={className} style={delay ? { transitionDelay: `${delay}s` } : undefined}>
      {children}
    </div>
  );
}

/** Rotating word inside a sentence (React Bits RotatingText). First word only for reduced motion. */
export function Rotating({ texts, className }: { texts: string[]; className?: string }) {
  const reduce = useReducedMotion();
  if (!texts.length) return null;
  if (reduce) return <span className={className}>{texts[0]}</span>;
  return (
    <RotatingTextBase
      texts={texts}
      mainClassName={cn('inline-flex overflow-hidden align-bottom', className)}
      staggerDuration={0.015}
      staggerFrom="first"
      rotationInterval={2600}
      effect="slide"
      splitLevelClassName="overflow-hidden pb-0.5"
    />
  );
}

/** Number that counts up when scrolled into view; non-numeric values (e.g. "20-25") render as-is. */
export function Counter({ value, className }: { value: string; className?: string }) {
  const m = /^(\D*)(\d[\d,]*(?:\.\d+)?)(.*)$/.exec(value.trim());
  if (!m || /\d\s*-\s*\d/.test(value)) return <span className={className}>{value}</span>;
  const n = Number(m[2].replace(/,/g, ''));
  return <CountUp to={n} prefix={m[1]} suffix={m[3]} duration={1.4} className={className} separator="," />;
}

/** Card with a subtle pointer-following light (React Bits SpotlightCard). */
export function Spotlight({ children, className, ...rest }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <SpotlightCardBase spotlightColor="rgba(233, 84, 32, 0.14)" className={cn('rounded-2xl border border-border bg-card', className)} {...rest}>
      {children}
    </SpotlightCardBase>
  );
}
