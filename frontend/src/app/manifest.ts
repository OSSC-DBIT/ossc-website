import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'OSSC DBIT, OpenSource Students Club',
    short_name: 'OSSC',
    start_url: '/',
    display: 'browser',
    background_color: '#160a15',
    theme_color: '#160a15',
    icons: [{ src: '/logo.jpg', sizes: '460x460', type: 'image/jpeg' }],
  };
}
