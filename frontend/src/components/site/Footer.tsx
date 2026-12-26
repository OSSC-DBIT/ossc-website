import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import type { SiteSettings } from '@/lib/types';
import { BLOG_URL, safeHref } from '@/lib/utils';

export function Footer({ settings }: { settings: SiteSettings }) {
  const socials = (
    [
      ['GitHub', settings.links.github],
      ['Discord', settings.links.discord],
      ['LinkedIn', settings.links.linkedin],
      ['Instagram', settings.links.instagram],
      ['YouTube', settings.links.youtube],
    ] as const
  ).filter(([, url]) => safeHref(url));

  return (
    <footer className="relative mt-28 overflow-hidden border-t border-border">
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 -top-px h-px bg-gradient-to-r from-transparent via-brand/60 to-transparent" />
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-40 left-1/2 h-80 w-[60rem] -translate-x-1/2 rounded-full bg-plum/40 blur-3xl" />

      <div className="container-x relative grid gap-10 py-14 md:grid-cols-[1.6fr_1fr_1fr]">
        <div>
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.jpg" alt="" width={44} height={44} className="size-11 rounded-full ring-1 ring-brand/40" />
            <div>
              <p className="font-semibold">{settings.name}</p>
              <p className="text-sm text-faint">{settings.tagline}</p>
            </div>
          </div>
          <p className="mt-5 max-w-sm text-sm leading-relaxed text-muted-foreground">
            {settings.department}
            <br />
            {settings.college}
          </p>
        </div>

        <div>
          <p className="text-sm font-semibold">Explore</p>
          <ul className="mt-4 space-y-2.5 text-sm text-muted-foreground">
            {[
              ['/events', 'Events'],
              ['/oss', 'Open source'],
              ['/members', 'Members'],
              ['/apply', 'Join the club'],
            ].map(([href, label]) => (
              <li key={href}>
                <Link href={href} className="transition-colors hover:text-foreground">
                  {label}
                </Link>
              </li>
            ))}
            <li>
              <a href={BLOG_URL} target="_blank" rel="noreferrer" className="transition-colors hover:text-foreground">
                Blogs
              </a>
            </li>
          </ul>
        </div>

        <div>
          <p className="text-sm font-semibold">Connect</p>
          <ul className="mt-4 space-y-2.5 text-sm text-muted-foreground">
            {socials.map(([label, url]) => (
              <li key={label}>
                <a href={safeHref(url)} target="_blank" rel="noreferrer" className="group inline-flex items-center gap-1 transition-colors hover:text-foreground">
                  {label}
                  <ArrowUpRight className="size-3 opacity-0 transition-opacity group-hover:opacity-100" aria-hidden="true" />
                </a>
              </li>
            ))}
            {settings.email && (
              <li>
                <a href={`mailto:${settings.email}`} className="hover:text-foreground">
                  {settings.email}
                </a>
              </li>
            )}
          </ul>
        </div>
      </div>

      <div className="container-x relative" aria-hidden="true">
        <p className="pointer-events-none select-none bg-gradient-to-b from-white/[0.08] to-transparent bg-clip-text text-center text-[22vw] leading-[0.8] font-bold tracking-tighter text-transparent md:text-[15rem]">
          {settings.shortName}
        </p>
      </div>

      <div className="relative border-t border-border">
        <div className="container-x flex flex-col justify-between gap-3 py-5 text-xs text-faint sm:flex-row sm:items-center">
          <p>
            © {new Date().getFullYear()} {settings.name}, DBIT.
          </p>
          <p>Learn, build, share, grow.</p>
          <p className="flex gap-4">
            <Link href="/privacy" className="hover:text-foreground">
              Privacy Policy
            </Link>
            <Link href="/terms" className="hover:text-foreground">
              Terms
            </Link>
          </p>
        </div>
      </div>
    </footer>
  );
}
