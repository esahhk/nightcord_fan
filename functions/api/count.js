function jsonResponse(body, status) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

// 解析单段 JSON、多行 NDJSON 或纯文本数字响应
function extractSqlTotal(rawText) {
  const trimmed = typeof rawText === 'string' ? rawText.trim() : '';
  if (!trimmed) {
    return { ok: true, count: 0 };
  }

  let parsed = null;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    const lines = trimmed
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
    if (lines.length === 1 && /^[0-9]+(\.[0-9]+)?$/.test(lines[0])) {
      const val = Number(lines[0]);
      return { ok: true, count: Number.isFinite(val) && val >= 0 ? Math.round(val) : 0 };
    }
    for (let i = 0; i < lines.length; i += 1) {
      try {
        const lineObj = JSON.parse(lines[i]);
        if (lineObj && typeof lineObj === 'object') {
          parsed = lineObj;
          break;
        }
      } catch {
        // 跳过非 JSON 行继续尝试
      }
    }
  }

  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'INVALID_UPSTREAM_BODY' };
  }

  if (Array.isArray(parsed.errors) && parsed.errors.length > 0) {
    const firstMsg = String(parsed.errors[0]?.message || parsed.errors[0] || '');
    if (/does not exist|unknown table|not found/i.test(firstMsg)) {
      return { ok: true, count: 0 };
    }
    return { ok: false, error: 'UPSTREAM_API_ERROR', detail: firstMsg.slice(0, 120) };
  }

  const rows = Array.isArray(parsed.data)
    ? parsed.data
    : Array.isArray(parsed)
      ? parsed
      : [];
  const rawTotal = rows[0]?.total ?? parsed.total ?? 0;
  const numeric =
    rawTotal === null || rawTotal === undefined || rawTotal === '' ? 0 : Number(rawTotal);
  const count = Number.isFinite(numeric) && numeric >= 0 ? Math.round(numeric) : 0;
  return { ok: true, count };
}

// 查询 Analytics Engine 中 site_hits 数据集的总访问量
export async function onRequest(context) {
  // 严格从 Cloudflare Pages 环境变量读取凭证，禁止硬编码
  const accountId =
    typeof context?.env?.CF_ACCOUNT_ID === 'string' ? context.env.CF_ACCOUNT_ID.trim() : '';
  const apiToken =
    typeof context?.env?.CF_API_TOKEN === 'string' ? context.env.CF_API_TOKEN.trim() : '';

  if (!accountId || !apiToken || !/^[a-zA-Z0-9_-]+$/.test(accountId)) {
    return jsonResponse({ count: null, error: 'MISSING_CREDENTIALS' }, 500);
  }

  try {
    const response = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${accountId}/analytics_engine/sql`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiToken}`,
          'Content-Type': 'text/plain',
        },
        body: 'SELECT SUM(_sample_interval) AS total FROM site_hits',
      }
    );

    const rawText = await response.text();

    if (!response.ok) {
      // 数据集尚未写入任何数据前，Analytics Engine 会返回 400 表不存在，此时应视为 0 次访问
      if (
        response.status === 400 &&
        /does not exist|unknown table|not found/i.test(rawText)
      ) {
        return jsonResponse({ count: 0 }, 200);
      }

      let detail = '';
      try {
        const errPayload = JSON.parse(rawText);
        if (Array.isArray(errPayload?.errors) && errPayload.errors[0]?.message) {
          detail = String(errPayload.errors[0].message).slice(0, 120);
        }
      } catch {
        detail = rawText.replace(/\s+/g, ' ').trim().slice(0, 120);
      }

      return jsonResponse(
        {
          count: null,
          error: `UPSTREAM_${response.status}`,
          ...(detail ? { detail } : {}),
        },
        502
      );
    }

    const extracted = extractSqlTotal(rawText);
    if (!extracted.ok) {
      return jsonResponse(
        {
          count: null,
          error: extracted.error || 'PARSE_FAILED',
          ...(extracted.detail ? { detail: extracted.detail } : {}),
        },
        502
      );
    }

    return jsonResponse({ count: extracted.count }, 200);
  } catch {
    return jsonResponse({ count: null, error: 'REQUEST_FAILED' }, 502);
  }
}
