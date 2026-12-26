'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowUpRight, Menu } from 'lucide-react';
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { BLOG_URL, cn } from '@/lib/utils';

const NAV = [
  { href: '/', label: 'Home' },
  { href: '/events', label: 'Events' },
  { href: '/oss', label: 'Open Source' },
  { href: '/members', label: 'Members' },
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

  const active = (href: string) => (href === '/' ? pathname === '/' : pathname.startsWith(href));
  const cta = recruitmentOpen ? 'Apply now' : 'My application';

  return (
    <header className="sticky top-0 z-40 px-3 pt-3 sm:px-4">
      <div
        className={cn(
          'mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 rounded-2xl border px-3 transition-all duration-500 sm:px-4',
          scrolled ? 'border-border bg-background/70 shadow-[0_10px_40px_-15px_rgba(0,0,0,0.7)] backdrop-blur-xl' : 'border-transparent bg-transparent',
        )}
      >
        <Link href="/" className="group flex items-center gap-2.5" aria-label={`${shortName} home`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.jpg" alt="" width={32} height={32} className="size-8 rounded-full ring-1 ring-brand/40 transition-transform duration-500 group-hover:rotate-[20deg]" />
          <span className="font-semibold tracking-tight">{shortName}</span>
          <span className="hidden text-sm text-faint sm:inline md:hidden lg:inline">DBIT</span>
        </Link>

        <nav aria-label="Main" className="hidden items-center rounded-full border border-border/60 bg-white/[0.02] p-1 md:flex">
          {NAV.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              aria-current={active(n.href) ? 'page' : undefined}
              className={cn('relative rounded-full px-3 py-1.5 text-sm whitespace-nowrap transition-colors lg:px-4', active(n.href) ? 'text-foreground' : 'text-muted-foreground hover:text-foreground')}
            >
              {active(n.href) && (
                <motion.span layoutId="nav-pill" className="absolute inset-0 -z-10 rounded-full bg-white/[0.08] ring-1 ring-white/10" transition={{ type: 'spring', stiffness: 380, damping: 32 }} />
              )}
              {n.label}
            </Link>
          ))}
          <a href={BLOG_URL} target="_blank" rel="noreferrer" className="rounded-full px-3 py-1.5 text-sm whitespace-nowrap text-muted-foreground lg:px-4 transition-colors hover:text-foreground">
            Blogs
          </a>
        </nav>

        <div className="flex items-center gap-2">
          {github && (
            <a href={github} target="_blank" rel="noreferrer" className="hidden rounded-lg px-2 py-1.5 text-sm text-muted-foreground hover:text-foreground lg:inline-flex lg:items-center lg:gap-1">
              GitHub <ArrowUpRight className="size-3.5" aria-hidden="true" />
            </a>
          )}
          <Link href="/apply" className={cn(recruitmentOpen ? 'btn-primary' : 'btn-ghost', 'hidden h-9 px-4 py-0 whitespace-nowrap sm:inline-flex')}>
            {cta}
          </Link>

          <Sheet>
            <SheetTrigger asChild>
              <button type="button" className="inline-flex size-10 items-center justify-center rounded-xl border border-border text-muted-foreground hover:text-foreground md:hidden" aria-label="Open menu">
                <Menu className="size-5" />
              </button>
            </SheetTrigger>
            <SheetContent side="right" className="w-[86vw] max-w-sm border-border bg-background/95 p-0 backdrop-blur-xl">
              <div className="flex items-center gap-2.5 border-b border-border px-5 py-4">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/logo.jpg" alt="" className="size-8 rounded-full ring-1 ring-brand/40" />
                <SheetTitle className="font-semibold">{shortName}</SheetTitle>
                <SheetDescription className="sr-only">Site navigation</SheetDescription>
              </div>
              <nav aria-label="Mobile" className="flex flex-col gap-1 p-3">
                {NAV.map((n, i) => (
                  <SheetClose asChild key={n.href}>
                    <Link
                      href={n.href}
                      aria-current={active(n.href) ? 'page' : undefined}
                      style={{ animationDelay: `${60 + i * 50}ms` }}
                      className={cn(
                        'flex animate-rise items-center justify-between rounded-xl px-4 py-3.5 text-base',
                        active(n.href) ? 'bg-white/[0.06] text-foreground' : 'text-muted-foreground hover:bg-white/[0.04] hover:text-foreground',
                      )}
                    >
                      {n.label}
                    </Link>
                  </SheetClose>
                ))}
                <a href={BLOG_URL} target="_blank" rel="noreferrer" className="flex items-center justify-between rounded-xl px-4 py-3.5 text-base text-muted-foreground hover:text-foreground">
                  Blogs <ArrowUpRight className="size-4 opacity-40" aria-hidden="true" />
                </a>
                {github && (
                  <a href={github} target="_blank" rel="noreferrer" className="flex items-center justify-between rounded-xl px-4 py-3.5 text-base text-muted-foreground hover:text-foreground">
                    GitHub <ArrowUpRight className="size-4 opacity-40" aria-hidden="true" />
                  </a>
                )}
              </nav>
              <div className="mt-auto border-t border-border p-4">
                <SheetClose asChild>
                  <Link href="/apply" className="btn-primary w-full py-3">
                    {cta}
                  </Link>
                </SheetClose>
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}
