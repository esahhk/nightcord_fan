import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const rootDir = path.resolve(import.meta.dirname, '..');
const hitModule = await import(pathToFileURL(path.join(rootDir, 'functions/api/hit.js')).href);
const countModule = await import(pathToFileURL(path.join(rootDir, 'functions/api/count.js')).href);

function createMemoryD1(initialTotal = 100) {
  let total = initialTotal;
  return {
    getTotal: () => total,
    prepare(sql) {
      return {
        async run() {
          if (sql.includes('UPDATE site_stats')) {
            total += 1;
            return { success: true, meta: { changes: 1 } };
          }
          return { success: false, meta: { changes: 0 } };
        },
        async first() {
          if (sql.includes('SELECT total')) {
            return { total };
          }
          return null;
        },
      };
    },
  };
}

async function withLocalApiServer(db, runFn) {
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url || '/', 'http://127.0.0.1');
    const method = (req.method || 'GET').toUpperCase();
    const chunks = [];
    for await (const chunk of req) {
      chunks.push(chunk);
    }
    const bodyBuf = Buffer.concat(chunks);
    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers)) {
      if (Array.isArray(v)) {
        headers.set(k, v.join(', '));
      } else if (typeof v === 'string') {
        headers.set(k, v);
      }
    }

    const requestInit = { method, headers };
    if (method !== 'GET' && method !== 'HEAD') {
      requestInit.body = bodyBuf;
    }
    const webRequest = new Request(url.toString(), requestInit);
    const context = { request: webRequest, env: { DB: db } };

    let fnResponse;
    if (url.pathname === '/api/hit') {
      if (method === 'POST') fnResponse = await hitModule.onRequestPost(context);
      else if (method === 'GET') fnResponse = await hitModule.onRequestGet(context);
      else if (method === 'HEAD') fnResponse = await hitModule.onRequestHead(context);
      else if (method === 'OPTIONS') fnResponse = await hitModule.onRequestOptions(context);
      else fnResponse = await hitModule.onRequest(context);
    } else if (url.pathname === '/api/count') {
      if (method === 'GET') fnResponse = await countModule.onRequestGet(context);
      else if (method === 'HEAD') fnResponse = await countModule.onRequestHead(context);
      else if (method === 'OPTIONS') fnResponse = await countModule.onRequestOptions(context);
      else fnResponse = await countModule.onRequest(context);
    } else {
      fnResponse = new Response('Not Found', { status: 404 });
    }

    const outHeaders = {};
    fnResponse.headers.forEach((value, key) => {
      outHeaders[key] = value;
    });
    res.writeHead(fnResponse.status, outHeaders);
    if (method === 'HEAD' || fnResponse.status === 204) {
      res.end();
      return;
    }
    const respBuf = Buffer.from(await fnResponse.arrayBuffer());
    res.end(respBuf);
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;
  try {
    await runFn(baseUrl);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test('Android WebView POST /api/hit availability, CORS preflight, body draining, and burst safety over real HTTP', async () => {
  const db = createMemoryD1(6300);

  await withLocalApiServer(db, async (baseUrl) => {
    const webViewOrigin = 'https://nightcord.esahhk.xyz';
    const webViewUa =
      'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36';

    // 1. CORS preflight (OPTIONS /api/hit)
    const preflight = await fetch(`${baseUrl}/api/hit`, {
      method: 'OPTIONS',
      headers: {
        Origin: webViewOrigin,
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'Content-Type, X-Requested-With',
        'User-Agent': webViewUa,
      },
    });
    assert.equal(preflight.status, 204);
    assert.equal(preflight.headers.get('access-control-allow-origin'), '*');
    assert.ok(preflight.headers.get('access-control-allow-methods')?.includes('POST'));
    assert.equal(preflight.headers.get('alt-svc'), 'clear');
    assert.equal(db.getTotal(), 6300);

    // 2. Empty-body POST /api/hit (matching navigator.sendBeacon('/api/hit', ''))
    const emptyPost = await fetch(`${baseUrl}/api/hit`, {
      method: 'POST',
      headers: {
        Origin: webViewOrigin,
        Referer: `${webViewOrigin}/`,
        'X-Requested-With': 'xyz.esahhk.nightcord',
        'Content-Type': 'text/plain;charset=UTF-8',
        'User-Agent': webViewUa,
      },
      body: '',
    });
    assert.equal(emptyPost.status, 200);
    assert.equal(emptyPost.headers.get('access-control-allow-origin'), '*');
    assert.equal(emptyPost.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await emptyPost.json(), { ok: true });
    assert.equal(db.getTotal(), 6301);

    // 3. JSON-body POST /api/hit drains stream cleanly without socket reset
    const jsonPost = await fetch(`${baseUrl}/api/hit`, {
      method: 'POST',
      headers: {
        Origin: webViewOrigin,
        'Content-Type': 'application/json',
        'User-Agent': webViewUa,
      },
      body: JSON.stringify({ client: 'android-webview', version: '2.7.8' }),
    });
    assert.equal(jsonPost.status, 200);
    assert.deepEqual(await jsonPost.json(), { ok: true });
    assert.equal(db.getTotal(), 6302);

    // 4. HEAD & GET compatibility + count verification
    const headHit = await fetch(`${baseUrl}/api/hit`, { method: 'HEAD' });
    assert.equal(headHit.status, 204);
    assert.equal(db.getTotal(), 6302);

    const getHit = await fetch(`${baseUrl}/api/hit`, { method: 'GET' });
    assert.equal(getHit.status, 204);
    assert.equal(db.getTotal(), 6303);

    // 5. Concurrent POST burst (10 requests)
    const burst = await Promise.all(
      Array.from({ length: 10 }, () =>
        fetch(`${baseUrl}/api/hit`, {
          method: 'POST',
          headers: {
            Origin: webViewOrigin,
            'Content-Type': 'text/plain;charset=UTF-8',
            'User-Agent': webViewUa,
          },
          body: '',
        })
      )
    );
    for (const resp of burst) {
      assert.equal(resp.status, 200);
      assert.deepEqual(await resp.json(), { ok: true });
    }
    assert.equal(db.getTotal(), 6313);

    // 6. GET /api/count confirms final persisted total
    const countResp = await fetch(`${baseUrl}/api/count`, {
      headers: { Origin: webViewOrigin },
    });
    assert.equal(countResp.status, 200);
    assert.equal(countResp.headers.get('access-control-allow-origin'), '*');
    assert.deepEqual(await countResp.json(), { count: 6313 });
  });
});

test('Live endpoint smoke test when NIGHTCORD_LIVE_API_TEST=1', async (t) => {
  if (process.env.NIGHTCORD_LIVE_API_TEST !== '1') {
    t.skip('Set NIGHTCORD_LIVE_API_TEST=1 to probe live https://nightcord.esahhk.xyz endpoints');
    return;
  }
  const baseUrl = process.env.NIGHTCORD_LIVE_BASE_URL || 'https://nightcord.esahhk.xyz';
  const versionRes = await fetch(`${baseUrl}/version.json?_ts=${Date.now()}`, { cache: 'no-store' });
  assert.equal(versionRes.status, 200);
  const versionJson = await versionRes.json();
  assert.equal(typeof versionJson.version, 'string');

  const hitRes = await fetch(`${baseUrl}/api/hit`, {
    method: 'POST',
    headers: {
      Origin: baseUrl,
      'Content-Type': 'text/plain;charset=UTF-8',
    },
    body: '',
  });
  assert.ok(hitRes.status === 200 || hitRes.status === 204, `Unexpected /api/hit status: ${hitRes.status}`);
  assert.equal(hitRes.headers.get('access-control-allow-origin'), '*');

  const countRes = await fetch(`${baseUrl}/api/count`, { cache: 'no-store' });
  assert.equal(countRes.status, 200);
  const countJson = await countRes.json();
  assert.equal(typeof countJson.count, 'number');
});
