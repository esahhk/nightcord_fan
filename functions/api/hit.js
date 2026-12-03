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
  }
  return new Response(null, { status: 204 });
}
