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

// Allow connections to the configured Supabase project (REST + Realtime websockets).
const supabaseOrigin = (() => {
  try {
    return new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').origin;
  } catch {
    return '';
  }
})();
const supabaseWsOrigin = supabaseOrigin ? supabaseOrigin.replace(/^http/, 'ws') : '';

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
  {
    key: 'Content-Security-Policy',
    value: [
      "default-src 'self'",
      // Next.js emits inline RSC/flight scripts and this app uses inline styles.
      "script-src 'self' 'unsafe-inline'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob:",
      "font-src 'self' data:",
      `connect-src 'self' https://*.supabase.co wss://*.supabase.co${supabaseOrigin ? ` ${supabaseOrigin} ${supabaseWsOrigin}` : ''}`,
      "worker-src 'self'",
      "manifest-src 'self'",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
    ].join('; '),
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
