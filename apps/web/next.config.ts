import path from 'node:path';
import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Saída enxuta para a imagem Docker; a Vercel ignora essa opção.
  output: process.env.NEXT_STANDALONE === '1' ? 'standalone' : undefined,
  outputFileTracingRoot: path.join(__dirname, '../../'),
  transpilePackages: ['@kitchenflow/shared'],
  // A versão web do app (public/app) é uma SPA: qualquer rota dela cai no index.html.
  async rewrites() {
    return [{ source: '/app/:path*', destination: '/app/index.html' }];
  },
};

export default nextConfig;
