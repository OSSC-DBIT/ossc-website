import { cn, shortName } from '@/lib/utils';
import type { Track } from '@/lib/tracks';
import { DotGlyph } from './DotGlyph';
import { Portrait } from './Portrait';
import { SiteLink } from './SiteLink';

/** Club logo inside a slowly spinning text ring. */
export function ClubBadge({ text }: { text: string }) {
  return (
    <div className="relative size-[132px]">
      <svg viewBox="0 0 132 132" aria-hidden="true" className="spin-slow size-full fill-white/70 text-[11px] font-semibold">
        <defs>
          <path id="club-ring" d="M66 66m-54 0a54 54 0 1 1 108 0a54 54 0 1 1 -108 0" />
        </defs>
        <text textLength={334}>
          <textPath href="#club-ring">{text}</textPath>
        </text>
      </svg>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/logo.jpg" alt="" width={66} height={66} className="absolute inset-0 m-auto size-[66px] rounded-full ring-1 ring-white/15" />
    </div>
  );
}

/** "About the club" cards, with the pointer's light on their edges (.lit). */
export function ClubBento({ items }: { items: { className?: string; content: React.ReactNode }[] }) {
  return (
    <div className="grid gap-3.5 sm:grid-cols-2 lg:auto-rows-[minmax(13rem,auto)] lg:grid-cols-4">
      {items.map((item, i) => (
        <div key={i} className={cn('lit rounded-[1.375rem]', item.className)}>
          {item.content}
        </div>
      ))}
    </div>
  );
}

/** The tracks: a dot picture, what it is, and what you use. Each opens the track's page. */
export function TrackCards({ tracks }: { tracks: Track[] }) {
  // Rows of three; the first row takes two when the last one would be uneven.
  const wide = tracks.length % 3;
  return (
    <ul className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-6">
      {tracks.map((t, i) => (
        <li key={t.slug} className={cn('lg:col-span-2', i < wide && (wide === 2 ? 'lg:col-span-3' : 'sm:col-span-2 lg:col-span-6'), tracks.length % 2 === 1 && i === tracks.length - 1 && 'sm:max-lg:col-span-2')}>
          <SiteLink href={`/tracks/${t.slug}`} className="group lit flex h-full flex-col rounded-[1.375rem] p-6 sm:p-8">
            <DotGlyph kind={t.kind} className="h-20 w-auto self-start text-brand sm:h-24" />
            <h3 className="display mt-8 text-2xl leading-tight text-balance transition-colors duration-200 group-hover:text-brand-strong sm:text-[1.75rem]">{t.title}</h3>
            <p className="mt-2.5 leading-relaxed text-pretty text-muted-foreground">{t.description}</p>
            {t.tags.length > 0 && <p className="mt-auto pt-6 text-sm text-faint">{t.tags.join(', ')}</p>}
          </SiteLink>
        </li>
      ))}
    </ul>
  );
}

/** Small team strip: round photos that light up with an orange ring when pointed at. */
export function TeamStrip({ people }: { people: { name: string; role: string; photo?: string; github: string; url?: string }[] }) {
  return (
    <ul className="grid grid-cols-4 gap-x-3 gap-y-6 sm:grid-cols-6 lg:grid-cols-8">
      {people.map((p) => {
        const inner = (
          <>
            <Portrait name={p.name} photo={p.photo} github={p.github} className="mx-auto aspect-square w-full max-w-24 rounded-full ring-1 ring-border transition-[transform,box-shadow] duration-300 group-hover:scale-105 group-hover:shadow-[0_0_28px_4px_rgba(233,84,32,0.55)] group-hover:ring-2 group-hover:ring-brand group-focus-visible:shadow-[0_0_28px_4px_rgba(233,84,32,0.55)] group-focus-visible:ring-2 group-focus-visible:ring-brand" />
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

/** Club motto drifting across the page, like OrgMarquee. A still line for reduced motion. */
export function MottoBand({ words }: { words: string[] }) {
  const line = `${words.join('   ')}   `;
  return (
    <div aria-hidden="true" className="marquee relative overflow-hidden py-10 [--seconds:70s]">
      <div className="marquee-track flex w-max">
        {[0, 1].map((copy) => (
          <p key={copy} className="display shrink-0 text-[clamp(3rem,9vw,8rem)] leading-tight font-semibold whitespace-pre text-white/[0.12]">
            {line.repeat(3)}
          </p>
        ))}
      </div>
    </div>
  );
}
