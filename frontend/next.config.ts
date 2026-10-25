import type { NextConfig } from 'next';

// In production nginx routes /api and /uploads to the backend before Next sees them.
// These rewrites make `npm run dev` work the same way without nginx.
const backend = process.env.API_INTERNAL_URL || 'http://127.0.0.1:4000';

const nextConfig: NextConfig = {
  output: 'standalone',
  poweredByHeader: false,
  async rewrites() {
    return [
      { source: '/api/:path*', destination: `${backend}/api/:path*` },
      { source: '/uploads/:path*', destination: `${backend}/uploads/:path*` },
    ];
  },
};

export default nextConfig;
