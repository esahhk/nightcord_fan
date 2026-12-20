import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { defineConfig, type UserConfig } from 'vite';

// 使用 ESM 兼容方式解析根目录路径，避免 Vite 8 原生配置加载报错或警告
const rootDir = path.dirname(fileURLToPath(import.meta.url));

const WEB_VERSION_RE = /^v?\d+\.\d+\.\d+(?:\.\d+)?(?:-[0-9A-Za-z.-]+)?$/i;

function readValidatedWebVersionInfo(): { raw: string; version: string } {
  const versionPath = path.resolve(rootDir, 'version.json');
  const raw = fs.readFileSync(versionPath, 'utf-8');
  const parsed = JSON.parse(raw) as { version?: unknown; platforms?: unknown };
  if (!parsed || typeof parsed.version !== 'string' || !WEB_VERSION_RE.test(parsed.version.trim())) {
    throw new Error(
      'Root version.json must contain a valid 3- or 4-segment "version" string (e.g. "2.7.5" or "2.7.6.1").'
    );
  }
  if (parsed.platforms !== undefined) {
    throw new Error('Root version.json must stay dedicated to web builds (without "platforms").');
  }
  return { raw, version: parsed.version.trim() };
}

function readValidatedWebVersionJson(): string {
  return readValidatedWebVersionInfo().raw;
}

function setCommonCorsAndNoStoreHeaders(
  res: { setHeader: (name: string, value: string) => void },
  methods: string
): void {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', methods);
  res.setHeader(
    'Access-Control-Allow-Headers',
    'Content-Type, Accept, Cache-Control, Pragma, X-Requested-With'
  );
  res.setHeader('Access-Control-Max-Age', '86400');
  res.setHeader('Vary', 'Origin');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.setHeader('X-Content-Type-Options', 'nosniff');
}

function registerWebVersionMiddleware(middlewares: {
  use: (
    handler: (
      req: {
        method?: string;
        url?: string;
        on?: (event: string, listener: () => void) => void;
      },
      res: {
        statusCode: number;
        setHeader: (name: string, value: string) => void;
        end: (chunk?: string) => void;
      },
      next: () => void
    ) => void
  ) => void;
}): void {
  let localDevHitCount = 0;

  middlewares.use((req, res, next) => {
    const pathname = (req.url || '').split('?')[0];
    const method = (req.method || 'GET').toUpperCase();

    if (pathname === '/api/hit') {
      setCommonCorsAndNoStoreHeaders(res, 'GET, POST, HEAD, OPTIONS');
      if (method === 'OPTIONS' || method === 'HEAD') {
        res.statusCode = 204;
        res.end();
        return;
      }
      if (method !== 'GET' && method !== 'POST') {
        res.statusCode = 405;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({ ok: false, error: 'METHOD_NOT_ALLOWED' }));
        return;
      }
      const finishHit = (): void => {
        localDevHitCount += 1;
        if (method === 'POST') {
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ ok: true }));
          return;
        }
        res.statusCode = 204;
        res.end();
      };
      if (method === 'POST' && typeof req.on === 'function') {
        req.on('data', () => {});
        req.on('end', finishHit);
        return;
      }
      finishHit();
      return;
    }

    if (pathname === '/api/count') {
      setCommonCorsAndNoStoreHeaders(res, 'GET, HEAD, OPTIONS');
      if (method === 'OPTIONS') {
        res.statusCode = 204;
        res.end();
        return;
      }
      if (method !== 'GET' && method !== 'HEAD') {
        res.statusCode = 405;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({ count: null, error: 'METHOD_NOT_ALLOWED' }));
        return;
      }
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(method === 'HEAD' ? undefined : JSON.stringify({ count: localDevHitCount }));
      return;
    }

    if (pathname !== '/version.json') {
      next();
      return;
    }

    if (method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS') {
      res.statusCode = 405;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      setCommonCorsAndNoStoreHeaders(res, 'GET, HEAD, OPTIONS');
      res.end(JSON.stringify({ error: 'METHOD_NOT_ALLOWED' }));
      return;
    }

    setCommonCorsAndNoStoreHeaders(res, 'GET, HEAD, OPTIONS');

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
  const { version: webVersion } = readValidatedWebVersionInfo();
  return {
    define: {
      __NIGHTCORD_WEB_VERSION__: JSON.stringify(webVersion),
    },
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
