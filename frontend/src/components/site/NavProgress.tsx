'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';

// After this long the browser loads the page itself, so a click always leads somewhere.
const GIVE_UP_MS = 8000;

/** A bar of dots along the top from the moment a link is clicked until the new page is there. */
export function NavProgress() {
  const pathname = usePathname();
  const [from, setFrom] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const active = from !== null && from === pathname;

  useEffect(() => {
    const click = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = e.target instanceof Element ? e.target.closest('a') : null;
      if (!a || a.target || a.hasAttribute('download')) return;
      const to = new URL(a.href, window.location.href);
      if (to.origin !== window.location.origin || to.pathname === window.location.pathname || to.pathname.startsWith('/api/')) return;
      setFrom(window.location.pathname);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => window.location.assign(to), GIVE_UP_MS);
    };
    window.addEventListener('click', click);
    return () => window.removeEventListener('click', click);
  }, []);

  useEffect(() => {
    // Arrived.
    clearTimeout(timer.current);
  }, [pathname]);

  useEffect(() => {
    // Lets the hero animation rest while the next page loads (HalftoneField).
    const root = document.documentElement;
    if (!active) return;
    root.dataset.navigating = '';
    return () => {
      delete root.dataset.navigating;
    };
  }, [active]);

  return (
    <>
      {active && <div aria-hidden="true" className="nav-progress pointer-events-none fixed inset-x-0 top-0 z-[70] h-1.5" />}
      <p role="status" className="sr-only">
        {active ? 'Loading page' : ''}
      </p>
    </>
  );
}
