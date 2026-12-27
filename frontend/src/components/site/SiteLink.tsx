'use client';

import Link from 'next/link';
import { useState } from 'react';

/**
 * Link between public pages. The server is a network round trip away and every page is rendered on
 * request, so the whole page is fetched before the click: straight away for `eager` links (menu and
 * main buttons), for the others when they are pointed at, touched or focused.
 */
export function SiteLink({ eager = false, onPointerEnter, onTouchStart, onFocus, ...props }: Omit<React.ComponentProps<typeof Link>, 'prefetch'> & { eager?: boolean }) {
  const [wanted, setWanted] = useState(eager);
  return (
    <Link
      {...props}
      prefetch={wanted}
      onPointerEnter={(e) => {
        setWanted(true);
        onPointerEnter?.(e);
      }}
      onTouchStart={(e) => {
        setWanted(true);
        onTouchStart?.(e);
      }}
      onFocus={(e) => {
        setWanted(true);
        onFocus?.(e);
      }}
    />
  );
}
