'use client';

// Client wrappers for React Bits components used on the home page.
import { cn, shortName } from '@/lib/utils';
import MagicBento, { type MagicBentoItem } from '@/components/MagicBento';
import ScrollVelocity from '@/components/ScrollVelocity';
import FlowingMenu from '@/components/FlowingMenu';
import CircularText from '@/components/CircularText';
import { useReducedMotion } from 'motion/react';

/** "About the club" bento grid with border glow and spotlight. */
export function ClubBento({ items }: { items: MagicBentoItem[] }) {
  return (
    <MagicBento
      items={items}
      columns={4}
      rowHeight={200}
      gap={14}
      radius={22}
      theme="dark"
      glowColor="233, 84, 32"
      enableBorderGlow
      enableSpotlight
      spotlightRadius={320}
      enableStars={false}
      enableTilt={false}
      enableMagnetism={false}
      clickEffect={false}
      textAutoHide={false}
    />
  );
}

/** Club logo inside a slowly spinning text ring (React Bits CircularText). */
export function ClubBadge({ text, size = 132 }: { text: string; size?: number }) {
  return (
    <CircularText text={text} size={size} fontSize={11} fontWeight={600} letterSpacing={0.18} spinDuration={24} onHover="speedUp" fill={false} className="text-white/70">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/logo.jpg" alt="" className="rounded-full ring-1 ring-white/15" style={{ width: size * 0.5, height: size * 0.5 }} />
    </CircularText>
  );
}

/** Tracks as large rows; hovering (or tapping) a row floods it with a brand marquee (React Bits FlowingMenu). */
export function TracksMenu({ tracks }: { tracks: { title: string; tags: string[] }[] }) {
  return (
    <div className="h-[calc(var(--rows)*4.25rem)] sm:h-[calc(var(--rows)*6.5rem)]" style={{ '--rows': tracks.length } as React.CSSProperties}>
      <FlowingMenu
        ariaLabel="Tracks"
        items={tracks.map((t) => ({ text: t.title, marquee: t.tags.join('     ') || t.title }))}
        align="left"
        showIndex
        speed={70}
        direction="alternate"
        textColor="#f7f2f5"
        bgColor="transparent"
        marqueeBgColor="#e95420"
        marqueeTextColor="#160a15"
        borderColor="#3a2436"
        bandRadius={18}
        className="border-y border-border"
      />
    </div>
  );
}

/** Small team strip: round photos in greyscale that turn colour on hover. Keeps the home page light. */
export function TeamStrip({ people }: { people: { image: string; name: string; role: string; url?: string }[] }) {
  return (
    <ul className="grid grid-cols-4 gap-x-3 gap-y-6 sm:grid-cols-6 lg:grid-cols-8">
      {people.map((p) => {
        const inner = (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={p.image}
              alt=""
              loading="lazy"
              className="mx-auto aspect-square w-full max-w-24 rounded-full object-cover ring-1 ring-border grayscale transition duration-500 group-hover:scale-105 group-hover:ring-2 group-hover:ring-brand group-hover:grayscale-0"
            />
            <p className={cn('mt-2.5 text-[13px] font-medium sm:text-sm', shortName(p.name) === p.name && p.name.includes(' ') ? 'text-balance' : 'truncate')}>{shortName(p.name)}</p>
            <p className="truncate text-xs text-faint">{p.role}</p>
          </>
        );
        return (
          <li key={p.name} className="text-center">
            {p.url ? (
              <a href={p.url} target="_blank" rel="noreferrer" className="group block" aria-label={`${p.name}, ${p.role}`}>
                {inner}
              </a>
            ) : (
              <div className="group">{inner}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Club motto scrolling with the page; speeds up with scroll velocity. Static line for reduced motion. */
export function MottoBand({ words }: { words: string[] }) {
  const reduce = useReducedMotion();
  if (reduce) {
    return <p className="display py-10 text-center text-5xl font-semibold text-white/15 sm:text-7xl">{words.join(' ')}</p>;
  }
  return (
    <div aria-hidden="true" className="py-8">
      <ScrollVelocity
        texts={[words.join('   ')]}
        velocity={40}
        fadeEdges
        className="display font-semibold text-white/[0.12]"
        fontSize="clamp(3rem, 9vw, 8rem)"
        outlineAlternate
      />
    </div>
  );
}
