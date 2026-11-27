import type { NextConfig } from 'next';

// Pages are shells that load data in the browser from the separate ReturnDesk API,
// so Next's server-side caching features are not used.
const nextConfig: NextConfig = {
  turbopack: {
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
};

export default nextConfig;
