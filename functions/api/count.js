// 查询 Analytics Engine 中 site_hits 数据集的总访问量
export async function onRequest(context) {
  // 严格从 Cloudflare Pages 环境变量读取凭证，禁止硬编码
  const accountId =
    typeof context?.env?.CF_ACCOUNT_ID === 'string' ? context.env.CF_ACCOUNT_ID.trim() : '';
  const apiToken =
    typeof context?.env?.CF_API_TOKEN === 'string' ? context.env.CF_API_TOKEN.trim() : '';

  if (!accountId || !apiToken || !/^[a-zA-Z0-9_-]+$/.test(accountId)) {
    return new Response(JSON.stringify({ count: null, error: 'MISSING_CREDENTIALS' }), {
      status: 500,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      },
    });
  }

  try {
    const response = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${accountId}/analytics_engine/sql`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiToken}`,
        },
        body: 'SELECT SUM(_sample_interval) AS total FROM site_hits',
      }
    );

    if (!response.ok) {
      return new Response(
        JSON.stringify({ count: null, error: `UPSTREAM_${response.status}` }),
        {
          status: 502,
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'no-store',
          },
        }
      );
    }

    const payload = await response.json();
    const rows = Array.isArray(payload?.data)
      ? payload.data
      : Array.isArray(payload)
        ? payload
        : [];
    const rawTotal = rows[0]?.total ?? payload?.total ?? 0;
    const numeric =
      rawTotal === null || rawTotal === undefined || rawTotal === '' ? 0 : Number(rawTotal);
    const count = Number.isFinite(numeric) && numeric >= 0 ? Math.round(numeric) : 0;

    return new Response(JSON.stringify({ count }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      },
    });
  } catch {
    return new Response(JSON.stringify({ count: null, error: 'REQUEST_FAILED' }), {
      status: 502,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      },
    });
  }
}
