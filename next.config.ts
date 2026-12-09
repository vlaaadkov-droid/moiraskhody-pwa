import type { NextConfig } from 'next';

const isPages = process.env.GITHUB_PAGES === '1';
const basePath = isPages ? '/moiraskhody-pwa' : '';

const nextConfig: NextConfig = {
  output: 'export',
  trailingSlash: true,
  basePath,
  assetPrefix: isPages ? '/moiraskhody-pwa/' : undefined,
  images: {
    unoptimized: true,
  },
  env: {
    NEXT_PUBLIC_BASE_PATH: basePath,
  },
};

export default nextConfig;
