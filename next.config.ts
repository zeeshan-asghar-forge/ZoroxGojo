import type { NextConfig } from 'next';

// Fixture mode is development-only. Never let it reach a production build.
if (process.env.DEMO_FIXTURES === '1' && process.env.NODE_ENV === 'production') {
  throw new Error(
    'DEMO_FIXTURES=1 is set during a production build. Fixture mode is dev-only; unset it and rebuild.'
  );
}
if (process.env.DEMO_FIXTURES === '1' && process.env.VERCEL_ENV === 'production') {
  throw new Error('DEMO_FIXTURES must never be set in a Vercel production deployment.');
}

const securityHeaders = [
  {
    key: 'X-Frame-Options',
    value: 'DENY',
  },
  {
    key: 'X-Content-Type-Options',
    value: 'nosniff',
  },
  {
    key: 'Referrer-Policy',
    value: 'strict-origin-when-cross-origin',
  },
];

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
  async redirects() {
    return [
      { source: '/trends', destination: '/progress?tab=trends', permanent: false },
      { source: '/history', destination: '/progress?tab=calendar', permanent: false },
      { source: '/log', destination: '/progress?tab=entries', permanent: false },
    ];
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: securityHeaders,
      },
    ];
  },
};

export default nextConfig;
