function jsonResponse(body, status) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

// 查询 Cloudflare D1 中 site_stats 表的累计访问量
export async function onRequest(context) {
  const db = context?.env?.DB;
  if (!db || typeof db.prepare !== 'function') {
    return jsonResponse({ count: null, error: 'MISSING_DB_BINDING' }, 500);
  }

  try {
    const row = await db
      .prepare('SELECT total FROM site_stats WHERE id = 1')
      .first();

    if (!row || row.total === undefined || row.total === null) {
      return jsonResponse({ count: null, error: 'SITE_STATS_NOT_FOUND' }, 500);
    }

    const numeric = Number(row.total);
    if (!Number.isFinite(numeric) || numeric < 0) {
      return jsonResponse({ count: null, error: 'INVALID_D1_VALUE' }, 500);
    }

    return jsonResponse({ count: Math.round(numeric) }, 200);
  } catch (err) {
    const rawDetail = err instanceof Error ? err.message : String(err ?? '');
    const detail = rawDetail.replace(/\s+/g, ' ').trim().slice(0, 120);
    return jsonResponse(
      {
        count: null,
        error: 'D1_QUERY_FAILED',
        ...(detail ? { detail } : {}),
      },
      500
    );
  }
}
