import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { defineConfig, type UserConfig } from 'vite';

// 使用 ESM 兼容方式解析根目录路径，避免 Vite 8 原生配置加载报错或警告
const rootDir = path.dirname(fileURLToPath(import.meta.url));

function readValidatedWebVersionJson(): string {
  const versionPath = path.resolve(rootDir, 'version.json');
  const raw = fs.readFileSync(versionPath, 'utf-8');
  const parsed = JSON.parse(raw) as { version?: unknown; platforms?: unknown };
  if (!parsed || typeof parsed.version !== 'string' || !parsed.version.trim()) {
    throw new Error('Root version.json must contain a non-empty "version" string.');
  }
  if (parsed.platforms !== undefined) {
    throw new Error('Root version.json must stay dedicated to web builds (without "platforms").');
  }
  return raw;
}

function registerWebVersionMiddleware(middlewares: {
  use: (
    handler: (
      req: { method?: string; url?: string },
      res: {
        statusCode: number;
        setHeader: (name: string, value: string) => void;
        end: (chunk?: string) => void;
      },
      next: () => void
    ) => void
  ) => void;
}): void {
  middlewares.use((req, res, next) => {
    const pathname = (req.url || '').split('?')[0];
    if (pathname !== '/version.json') {
      next();
      return;
    }

    const method = (req.method || 'GET').toUpperCase();
    if (method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS') {
      res.statusCode = 405;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.end(JSON.stringify({ error: 'METHOD_NOT_ALLOWED' }));
      return;
    }

    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    if (method === 'OPTIONS') {
      res.statusCode = 204;
      res.end();
      return;
    }

    const body = readValidatedWebVersionJson();
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(method === 'HEAD' ? undefined : body);
  });
}

export default defineConfig((): UserConfig => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'serve-and-emit-web-version-json',
        configureServer(server) {
          registerWebVersionMiddleware(server.middlewares);
        },
        configurePreviewServer(server) {
          registerWebVersionMiddleware(server.middlewares);
        },
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(rootDir, 'dist');
          if (!fs.existsSync(distDir)) {
            return;
          }
          const versionBody = readValidatedWebVersionJson();
          fs.writeFileSync(path.resolve(distDir, 'version.json'), versionBody, 'utf-8');

          const srcAssets = path.resolve(rootDir, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, { recursive: true, force: true });
          }
        },
      },
    ],
    build: {
      outDir: 'dist',
      target: 'es2015',
      cssTarget: 'chrome74',
      minify: 'esbuild',
    },
    optimizeDeps: {
      rolldownOptions: {
        transform: {
          target: 'es2015',
        },
      },
    },
    resolve: {
      alias: {
        '@': rootDir,
      },
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
