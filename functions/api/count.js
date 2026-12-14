const BASE_COUNT_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Accept, Cache-Control, Pragma, X-Requested-With',
  'Access-Control-Max-Age': '86400',
  'Vary': 'Origin',
  'Alt-Svc': 'clear',
  'X-Content-Type-Options': 'nosniff',
};

function jsonResponse(body, status, isHead = false) {
  return new Response(isHead ? null : JSON.stringify(body), {
    status,
    headers: BASE_COUNT_HEADERS,
  });
}

// 查询 Cloudflare D1 中 site_stats 表的累计访问量
export async function onRequest(context) {
  const method = String(context?.request?.method || 'GET').toUpperCase();

  if (method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: BASE_COUNT_HEADERS,
    });
  }

  if (method !== 'GET' && method !== 'HEAD') {
    return jsonResponse({ count: null, error: 'METHOD_NOT_ALLOWED' }, 405);
  }

  const isHead = method === 'HEAD';
  const db = context?.env?.DB;
  if (!db || typeof db.prepare !== 'function') {
    return jsonResponse({ count: null, error: 'MISSING_DB_BINDING' }, 500, isHead);
  }

  try {
    const row = await db
      .prepare('SELECT total FROM site_stats WHERE id = 1')
      .first();

    if (!row || row.total === undefined || row.total === null) {
      return jsonResponse({ count: null, error: 'SITE_STATS_NOT_FOUND' }, 500, isHead);
    }

    const numeric = Number(row.total);
    if (!Number.isFinite(numeric) || numeric < 0) {
      return jsonResponse({ count: null, error: 'INVALID_D1_VALUE' }, 500, isHead);
    }

    return jsonResponse({ count: Math.round(numeric) }, 200, isHead);
  } catch (err) {
    const rawDetail = err instanceof Error ? err.message : String(err ?? '');
    const detail = rawDetail.replace(/\s+/g, ' ').trim().slice(0, 120);
    return jsonResponse(
      {
        count: null,
        error: 'D1_QUERY_FAILED',
        ...(detail ? { detail } : {}),
      },
      500,
      isHead
    );
  }
}

export async function onRequestGet(context) {
  return onRequest(context);
}

export async function onRequestHead(context) {
  return onRequest(context);
}

export async function onRequestOptions(context) {
  return onRequest(context);
}
