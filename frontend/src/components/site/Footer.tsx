import { SiteLink } from '@/components/site/SiteLink';
import type { SiteSettings } from '@/lib/types';
import { getTracks } from '@/lib/tracks';
import { BLOG_URL, safeHref } from '@/lib/utils';

function Column({ title, links }: { title: string; links: { href: string; label: string }[] }) {
  if (!links.length) return null;
  return (
    <div>
      <h2 className="font-semibold">{title}</h2>
      <ul className="mt-4 space-y-2.5 text-muted-foreground">
        {links.map((l) => (
          <li key={l.href}>
            {l.href.startsWith('/') ? (
              <SiteLink href={l.href} className="transition-colors hover:text-foreground">
                {l.label}
              </SiteLink>
            ) : (
              <a href={l.href} target="_blank" rel="noopener" className="transition-colors hover:text-foreground">
                {l.label}
              </a>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

const COLLEGE_URL = 'https://www.dbit.edu.in/';
const REPO_URL = 'https://github.com/OSSC-DBIT/ossc-website';

export function Footer({ settings: s }: { settings: SiteSettings }) {
  const socials = [
    { label: 'GitHub', href: s.links.github },
    { label: 'Discord', href: s.links.discord },
    { label: 'LinkedIn', href: s.links.linkedin },
    { label: 'Instagram', href: s.links.instagram },
    { label: 'YouTube', href: s.links.youtube },
    { label: 'The OSSC Journal', href: BLOG_URL },
  ].filter((l) => safeHref(l.href));

  return (
    <footer className="mt-28 overflow-hidden border-t border-border sm:mt-40">
      <div className="container-x grid gap-x-10 gap-y-12 py-16 sm:grid-cols-3 lg:grid-cols-[1.7fr_1fr_1fr_1fr]">
        <div className="sm:col-span-3 lg:col-span-1">
          {/* The club and its college, side by side. */}
          <div className="flex items-center gap-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.jpg" alt="OSSC DBIT logo" width={64} height={64} loading="lazy" className="size-16 rounded-full" />
            <span aria-hidden="true" className="h-10 w-px bg-line-strong" />
            <a href={COLLEGE_URL} target="_blank" rel="noopener" aria-label={s.college}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/dbit-seal.png" alt="Don Bosco Institute of Technology, Bangalore seal" width={64} height={71} loading="lazy" className="h-[4.25rem] w-auto" />
            </a>
          </div>
          <p className="display mt-6 text-2xl">{s.name}</p>
          <address className="mt-4 max-w-xs leading-relaxed text-muted-foreground not-italic">
            {s.department}, {s.college}
            {s.location && (
              <>
                <br />
                {s.location}
              </>
            )}
            {s.hours && (
              <>
                <br />
                {s.hours}
              </>
            )}
          </address>
          {s.email && (
            <a href={`mailto:${s.email}`} className="link mt-4 inline-block">
              {s.email}
            </a>
          )}
        </div>
        <Column title="Tracks" links={getTracks(s).map((t) => ({ label: t.title, href: `/tracks/${t.slug}` }))} />
        <Column
          title="Club"
          links={[
            { label: 'Open source', href: '/oss' },
            { label: 'Events', href: '/events' },
            { label: 'Members', href: '/members' },
            { label: 'Join the club', href: '/apply' },
          ]}
        />
        <Column title="Follow" links={socials} />
      </div>

      <p aria-hidden="true" className="dot-text pointer-events-none -mb-[0.16em] text-center text-[34vw] leading-[0.8] font-extrabold tracking-tighter text-plum select-none">
        {s.shortName}
      </p>

      <div className="relative border-t border-border bg-background">
        <div className="container-x flex flex-col justify-between gap-3 py-5 text-sm text-faint sm:flex-row sm:items-center">
          <p>
            © {new Date().getFullYear()} {s.name}, DBIT
          </p>
          <p>
            Designed and built by the{' '}
            <SiteLink href="/members" className="text-muted-foreground underline underline-offset-4 hover:text-foreground">
              OSSC team
            </SiteLink>
            .{' '}
            <a href={REPO_URL} target="_blank" rel="noopener" className="text-muted-foreground underline underline-offset-4 hover:text-foreground">
              Source on GitHub
            </a>
          </p>
          <p className="flex gap-5">
            <SiteLink href="/privacy" className="hover:text-foreground">
              Privacy Policy
            </SiteLink>
            <SiteLink href="/terms" className="hover:text-foreground">
              Terms
            </SiteLink>
          </p>
        </div>
      </div>
    </footer>
  );
}
