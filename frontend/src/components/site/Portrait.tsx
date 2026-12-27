'use client';

import { useEffect, useRef, useState } from 'react';
import { cn, initials } from '@/lib/utils';

// GitHub draws a pattern for people without a photo. It ignores the requested size and is always
// this wide, while real photos come back at the size asked for.
const PLACEHOLDER_WIDTH = 420;
const SIZE = 400;

const source = (photo: string | undefined, github: string) => {
  if (photo) return /^https:\/\/avatars\.githubusercontent\.com\//.test(photo) ? `${photo}${photo.includes('?') ? '&' : '?'}s=${SIZE}` : photo;
  return github ? `https://github.com/${github}.png?size=${SIZE}` : undefined;
};

/** Photo, or initials on the dot pattern when there is no real photo. */
export function Portrait({ name, photo, github, className }: { name: string; photo?: string; github: string; className?: string }) {
  const src = source(photo, github);
  const ref = useRef<HTMLImageElement>(null);
  const [missing, setMissing] = useState(!src);
  const check = (img: HTMLImageElement) => {
    if (/github/.test(img.src) && img.naturalWidth === PLACEHOLDER_WIDTH) setMissing(true);
  };
  useEffect(() => {
    // The photo may have loaded, or failed, before React started.
    const img = ref.current;
    if (!img?.complete) return;
    if (img.naturalWidth) check(img);
    else if (img.loading !== 'lazy') setMissing(true);
  }, []);
  if (missing) {
    return (
      <span aria-hidden="true" className={cn('dot-field @container flex items-center justify-center', className)}>
        <span className="display text-[34cqw] leading-none text-[#fdf3e7]">{initials(name)}</span>
      </span>
    );
  }
  return (
    <span className={cn('photo block', className)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img ref={ref} src={src} alt="" loading="lazy" width={SIZE} height={SIZE} onLoad={(e) => check(e.currentTarget)} onError={() => setMissing(true)} className="absolute inset-0 size-full object-cover" />
    </span>
  );
}
