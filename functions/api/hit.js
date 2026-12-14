// 静默记录网页访问量到 Cloudflare D1（site_stats）
const BASE_RESPONSE_HEADERS = {
  'Cache-Control': 'no-store',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, HEAD, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Accept, Cache-Control, Pragma, X-Requested-With',
  'Access-Control-Max-Age': '86400',
  'Vary': 'Origin',
  'Alt-Svc': 'clear',
  'X-Content-Type-Options': 'nosniff',
};

function jsonResponse(body, status) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...BASE_RESPONSE_HEADERS,
    },
  });
}

async function drainRequestBody(request) {
  if (!request || !request.body) {
    return;
  }
  try {
    await request.arrayBuffer();
  } catch {
    // 忽略客户端提前中断或空流异常，避免影响响应返回
  }
}

export async function onRequest(context) {
  const method = String(context?.request?.method || 'GET').toUpperCase();

  if (method === 'OPTIONS' || method === 'HEAD') {
    return new Response(null, {
      status: 204,
      headers: BASE_RESPONSE_HEADERS,
    });
  }

  if (method !== 'GET' && method !== 'POST') {
    return jsonResponse({ ok: false, error: 'METHOD_NOT_ALLOWED' }, 405);
  }

  if (method === 'POST') {
    await drainRequestBody(context?.request);
  }

  const db = context?.env?.DB;
  if (!db || typeof db.prepare !== 'function') {
    return jsonResponse({ ok: false, error: 'MISSING_DB_BINDING' }, 500);
  }

  try {
    const result = await db
      .prepare('UPDATE site_stats SET total = total + 1 WHERE id = 1')
      .run();

    if (!result || result.success === false) {
      const detail =
        typeof result?.error === 'string' && result.error.trim()
          ? result.error.trim().slice(0, 120)
          : '';
      return jsonResponse(
        {
          ok: false,
          error: 'D1_WRITE_FAILED',
          ...(detail ? { detail } : {}),
        },
        500
      );
    }

    if (typeof result.meta?.changes === 'number' && result.meta.changes < 1) {
      return jsonResponse({ ok: false, error: 'SITE_STATS_NOT_INITIALIZED' }, 500);
    }

    if (method === 'POST') {
      return jsonResponse({ ok: true }, 200);
    }

    return new Response(null, {
      status: 204,
      headers: BASE_RESPONSE_HEADERS,
    });
  } catch (err) {
    const rawDetail = err instanceof Error ? err.message : String(err ?? '');
    const detail = rawDetail.replace(/\s+/g, ' ').trim().slice(0, 120);
    return jsonResponse(
      {
        ok: false,
        error: 'D1_WRITE_FAILED',
        ...(detail ? { detail } : {}),
      },
      500
    );
  }
}

export async function onRequestGet(context) {
  return onRequest(context);
}

export async function onRequestPost(context) {
  return onRequest(context);
}

export async function onRequestHead(context) {
  return onRequest(context);
}

export async function onRequestOptions(context) {
  return onRequest(context);
}
