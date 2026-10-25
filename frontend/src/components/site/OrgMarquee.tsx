'use client';

import { LogoLoop } from '@/components/LogoLoop';

/**
 * Wall of organizations members have contributed to, shown like a client-logo strip
 * (hireprise.com / hackculture.io): bordered cells, greyscale until hovered, slowly scrolling.
 */
export function OrgMarquee({ orgs }: { orgs: { name: string; avatarUrl: string; url: string }[] }) {
  // Repeat short lists so the strip always fills wide screens.
  const items = orgs.length < 8 ? [...orgs, ...orgs, ...orgs].slice(0, Math.max(orgs.length, 12)) : orgs;
  return (
    <LogoLoop
      ariaLabel="Organizations our members have contributed to"
      speed={35}
      gap={0}
      logoHeight={88}
      pauseOnHover
      fadeOut
      fadeOutColor="#0f0914"
      logos={items.map((o, i) => ({
        node: (
          <span className="group/org flex h-[88px] w-[220px] items-center justify-center gap-3 border-r border-border px-6 text-muted-foreground transition-colors hover:bg-white/[0.03] hover:text-foreground">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={o.avatarUrl}
              alt=""
              width={36}
              height={36}
              loading="lazy"
              className="size-9 rounded-lg bg-white opacity-70 grayscale transition duration-300 group-hover/org:opacity-100 group-hover/org:grayscale-0"
            />
            <span className="truncate text-lg font-semibold tracking-tight">{o.name}</span>
          </span>
        ),
        href: o.url,
        title: o.name,
        ariaLabel: `${o.name} on GitHub (${i + 1})`,
      }))}
    />
  );
}
