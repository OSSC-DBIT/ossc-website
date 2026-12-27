/**
 * Wall of organizations members have contributed to, shown like a client-logo strip: bordered
 * cells, greyscale until hovered, slowly scrolling. Moves with a CSS transform only, so the browser
 * runs it on the graphics chip and it stays smooth while the page works. Pauses under the pointer.
 */
export function OrgMarquee({ orgs }: { orgs: { name: string; avatarUrl: string; url: string }[] }) {
  if (!orgs.length) return null;
  // One half of the strip has to be wider than the widest screen.
  const half = Array.from({ length: Math.ceil(14 / orgs.length) }, () => orgs).flat();
  return (
    <div className="marquee relative overflow-hidden" style={{ '--seconds': `${(half.length * 220) / 35}s` } as React.CSSProperties}>
      <div className="marquee-track flex w-max">
        {[0, 1].map((copy) => (
          <ul key={copy} aria-hidden={copy > 0 || undefined} className="flex shrink-0">
            {half.map((o, i) => {
              const repeat = copy > 0 || i >= orgs.length;
              return (
                <li key={i} aria-hidden={repeat || undefined}>
                  <a
                    href={o.url}
                    target="_blank"
                    rel="noreferrer"
                    tabIndex={repeat ? -1 : undefined}
                    className="group/org flex h-[88px] w-[220px] items-center justify-center gap-3 border-r border-border px-6 text-muted-foreground transition-colors hover:bg-white/[0.03] hover:text-foreground"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={o.avatarUrl} alt="" width={36} height={36} className="size-9 rounded-lg bg-white opacity-70 grayscale transition-opacity duration-300 group-hover/org:opacity-100 group-hover/org:grayscale-0" />
                    <span className="truncate text-lg font-semibold tracking-tight">{o.name}</span>
                  </a>
                </li>
              );
            })}
          </ul>
        ))}
      </div>
      <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-0 w-16 bg-gradient-to-r from-[#1a0b18] to-transparent sm:w-40" />
      <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 w-16 bg-gradient-to-l from-[#1a0b18] to-transparent sm:w-40" />
    </div>
  );
}
