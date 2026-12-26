import type { NextConfig } from 'next';

/** Headers that never change. The Content Security Policy needs a fresh nonce, so it lives in src/proxy.ts. */
const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
  { key: 'Cross-Origin-Resource-Policy', value: 'same-origin' },
  {
    key: 'Permissions-Policy',
    value: 'accelerometer=(), camera=(), geolocation=(), gyroscope=(), microphone=(), payment=(), usb=()',
  },
];

const nextConfig: NextConfig = {
  distDir: process.env.NEXT_DIST_DIR === '.next-admin' ? '.next-admin' : '.next',
  reactStrictMode: true,
  poweredByHeader: false,
  serverExternalPackages: ['@electric-sql/pglite', 'pg', 'nodemailer', 'sharp'],
  devIndicators: false,
  agentRules: false,
  experimental: { agentUpgrade: false },
  /* Only the site's own pictures may be resized. Private and withdrawn files must never pass through a cache. */
  images: { formats: ['image/avif', 'image/webp'], localPatterns: [{ pathname: '/media/**' }] },
  /* The brief and local owner data must never travel with a deployment. */
  outputFileTracingExcludes: {
    '/*': [
      './Prudvi-Portfolio-Claude.md',
      './spec/**',
      './data/**',
      './backups/**',
      './tests/**',
      './docs/**',
    ],
  },
  outputFileTracingIncludes: { '/*': ['./drizzle/**', './public/media/metal/*.webp', './src/fonts/*.ttf'] },
  async headers() {
    return [
      { source: '/:path*', headers: securityHeaders },
      {
        source: '/media/:path*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=604800' }],
      },
      {
        source: '/sw.js',
        headers: [
          { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
          { key: 'Service-Worker-Allowed', value: '/' },
        ],
      },
    ];
  },
};

export default nextConfig;
