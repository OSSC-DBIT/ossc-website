import type { Metadata, Viewport } from 'next';
import { Ubuntu_Sans, Ubuntu_Sans_Mono } from 'next/font/google';
import './globals.css';

// Ubuntu Sans: the club works Ubuntu-first and its logo carries the Ubuntu palette, so the
// typeface is part of the identity. Variable weight and width (wdth) for display headlines.
const sans = Ubuntu_Sans({ subsets: ['latin'], variable: '--font-ubuntu-sans', axes: ['wdth'], display: 'swap' });
const mono = Ubuntu_Sans_Mono({ subsets: ['latin'], variable: '--font-ubuntu-mono', display: 'swap' });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_URL || 'http://localhost'),
  title: {
    default: 'OSSC DBIT - Open Source Students Club, DBIT Bangalore',
    template: '%s - OSSC DBIT',
  },
  description:
    'OSSC is the OpenSource Students Club at Don Bosco Institute of Technology (DBIT), Bangalore: DSA, open source projects, Linux and AI, run by students.',
  // Proves to Google Search Console that the club owns the site. Public by design; keep it.
  verification: { google: 'tsD8JTnVMzboGUl9IAJBpn4DG_5aPHX5kr0oPWioV3M' },
  icons: { icon: '/logo.jpg', apple: '/logo.jpg' },
  openGraph: { type: 'website', siteName: 'OSSC DBIT', images: ['/banner.jpg'] },
};

export const viewport: Viewport = { themeColor: '#160a15' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable}`} suppressHydrationWarning>
      <head>
        {/* Marks JS as available before first paint so scroll reveals can start hidden (see globals.css). */}
        <script dangerouslySetInnerHTML={{ __html: "document.documentElement.classList.add('js')" }} />
      </head>
      {/* suppressHydrationWarning: browser extensions (e.g. Grammarly) add attributes to <body>
          before React loads; this only ignores attribute differences on this one element. */}
      <body className="min-h-dvh font-sans" suppressHydrationWarning>
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 btn-primary">
          Skip to content
        </a>
        {children}
      </body>
    </html>
  );
}
