'use client';

import { SiteLink } from '@/components/site/SiteLink';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ArrowUpRight, Menu, X } from 'lucide-react';
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { BLOG_URL, cn } from '@/lib/utils';

const NAV = [
  { href: '/#tracks', label: 'Tracks', match: '/tracks' },
  { href: '/oss', label: 'Open source', match: '/oss' },
  { href: '/events', label: 'Events', match: '/events' },
  { href: '/members', label: 'Members', match: '/members' },
];

export function Header({ shortName, recruitmentOpen, github }: { shortName: string; recruitmentOpen: boolean; github: string }) {
  const pathname = usePathname();
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const cta = recruitmentOpen ? 'Apply now' : 'Apply';

  return (
    <header className={cn('sticky top-0 z-40 border-b transition-colors duration-300', scrolled ? 'border-border bg-background/90 backdrop-blur-md' : 'border-transparent')}>
      <div className="container-x flex h-16 items-center justify-between gap-4">
        <SiteLink href="/" className="flex items-center gap-3" aria-label={`${shortName} DBIT home`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.jpg" alt="" width={36} height={36} className="size-9 rounded-full" />
          <span className="text-lg font-semibold tracking-tight">
            {shortName} <span className="font-normal text-muted-foreground">DBIT</span>
          </span>
        </SiteLink>

        <nav aria-label="Main" className="hidden items-center md:flex">
          {NAV.map((n) => {
            const active = pathname.startsWith(n.match);
            return (
              <SiteLink key={n.href} href={n.href} eager={!n.href.includes('#')} aria-current={active ? 'page' : undefined} className={cn('group relative px-4 py-2 text-[15px] whitespace-nowrap transition-colors', active ? 'text-foreground' : 'text-muted-foreground hover:text-foreground')}>
                {n.label}
                {/* Three dots under the current page; one grows in on hover. */}
                <span aria-hidden="true" className="absolute inset-x-0 bottom-0 flex justify-center gap-1">
                  {[0, 1, 2].map((i) => (
                    <span key={i} className={cn('size-1 rounded-full bg-brand transition-transform duration-300', active ? 'scale-100' : 'scale-0', !active && i === 1 && 'group-hover:scale-100')} />
                  ))}
                </span>
              </SiteLink>
            );
          })}
          <a href={BLOG_URL} target="_blank" rel="noopener" className="px-4 py-2 text-[15px] text-muted-foreground transition-colors hover:text-foreground">
            Blog
          </a>
        </nav>

        <div className="flex items-center gap-2">
          <SiteLink eager href="/apply" className="btn-primary h-10 px-5 py-0 whitespace-nowrap">
            {cta}
          </SiteLink>
          <Sheet>
            <SheetTrigger asChild>
              <button type="button" className="inline-flex size-11 items-center justify-center rounded-full text-foreground md:hidden" aria-label="Open menu">
                <Menu className="size-6" />
              </button>
            </SheetTrigger>
            <SheetContent side="right" showCloseButton={false} className="w-full max-w-none border-0 bg-background p-0 sm:max-w-sm">
              <div className="flex h-16 items-center justify-between pr-3 pl-5">
                <SheetTitle className="text-lg font-semibold">{shortName} DBIT</SheetTitle>
                <SheetDescription className="sr-only">Site navigation</SheetDescription>
                <SheetClose className="inline-flex size-11 items-center justify-center rounded-full" aria-label="Close menu">
                  <X className="size-6" />
                </SheetClose>
              </div>
              <nav aria-label="Mobile" className="flex flex-col px-5">
                {[{ href: '/', label: 'Home', match: '' }, ...NAV].map((n) => (
                  <SheetClose asChild key={n.href}>
                    <SiteLink href={n.href} aria-current={(n.match ? pathname.startsWith(n.match) : pathname === '/') ? 'page' : undefined} className="display border-b border-border py-4 text-4xl leading-none aria-[current=page]:text-brand">
                      {n.label}
                    </SiteLink>
                  </SheetClose>
                ))}
                {[
                  ['Blog', BLOG_URL],
                  ['GitHub', github],
                ].map(
                  ([label, url]) =>
                    url && (
                      <a key={label} href={url} target="_blank" rel="noopener" className="display flex items-center justify-between border-b border-border py-4 text-4xl leading-none">
                        {label} <ArrowUpRight className="size-6 text-faint" aria-hidden="true" />
                      </a>
                    ),
                )}
              </nav>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}
