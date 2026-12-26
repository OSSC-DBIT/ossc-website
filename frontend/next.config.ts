import type { NextConfig } from 'next';

// In production nginx routes /api and /uploads to the backend before Next sees them.
// These rewrites make `npm run dev` work the same way without nginx.
const backend = process.env.API_INTERNAL_URL || 'http://127.0.0.1:4000';

// Pages are partly static, so scripts cannot carry a per-request nonce; inline scripts (Next's own
// and the one in app/layout.tsx) are allowed, everything else must come from this site.
// Images may come from any https host: avatars and links entered in the admin panel.
const dev = process.env.NODE_ENV !== 'production';
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' https: data: blob:",
  "font-src 'self' data:",
  `connect-src 'self'${dev ? ' ws:' : ''}`,
  "worker-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
].join('; ');

const nextConfig: NextConfig = {
  output: 'standalone',
  poweredByHeader: false,
  async headers() {
    return [{ source: '/:path*', headers: [{ key: 'Content-Security-Policy', value: csp }] }];
  },
  async rewrites() {
    return [
      { source: '/api/:path*', destination: `${backend}/api/:path*` },
      { source: '/uploads/:path*', destination: `${backend}/uploads/:path*` },
    ];
  },
};

export default nextConfig;
