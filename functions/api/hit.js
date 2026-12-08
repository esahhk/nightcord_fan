// 静默记录网页访问量到 Cloudflare D1（site_stats）
const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store',
};

function jsonError(body, status) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...NO_STORE_HEADERS,
    },
  });
}

export async function onRequest(context) {
  const db = context?.env?.DB;
  if (!db || typeof db.prepare !== 'function') {
    return jsonError({ ok: false, error: 'MISSING_DB_BINDING' }, 500);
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
      return jsonError(
        {
          ok: false,
          error: 'D1_WRITE_FAILED',
          ...(detail ? { detail } : {}),
        },
        500
      );
    }

    if (typeof result.meta?.changes === 'number' && result.meta.changes < 1) {
      return jsonError({ ok: false, error: 'SITE_STATS_NOT_INITIALIZED' }, 500);
    }

    return new Response(null, {
      status: 204,
      headers: NO_STORE_HEADERS,
    });
  } catch (err) {
    const rawDetail = err instanceof Error ? err.message : String(err ?? '');
    const detail = rawDetail.replace(/\s+/g, ' ').trim().slice(0, 120);
    return jsonError(
      {
        ok: false,
        error: 'D1_WRITE_FAILED',
        ...(detail ? { detail } : {}),
      },
      500
    );
  }
}
