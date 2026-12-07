import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  output: process.env.BUILD_STANDALONE === '1' ? 'standalone' : undefined,
  serverExternalPackages: ['unpdf', 'xlsx', '@netlify/database', 'pg'],
};

export default nextConfig;
