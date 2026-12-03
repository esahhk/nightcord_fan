// 静默记录网页访问量到 Analytics Engine（site_hits）
export async function onRequest(context) {
  try {
    if (
      context &&
      context.env &&
      context.env.ANALYTICS &&
      typeof context.env.ANALYTICS.writeDataPoint === 'function'
    ) {
      context.env.ANALYTICS.writeDataPoint({
        doubles: [1],
      });
    }
  } catch {
    // 忽略异常以保证访问打点不影响前端主流程
  }

  return new Response(null, {
    status: 204,
    headers: {
      'Cache-Control': 'no-store',
    },
  });
}
