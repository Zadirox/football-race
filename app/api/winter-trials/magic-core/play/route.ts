import { playMagicCoreTrialAction } from '@/lib/actions/winter-trials';

const responseHeaders = { 'Cache-Control': 'no-store' };

function isSameOrigin(request: Request) {
  const site = request.headers.get('sec-fetch-site');
  if (site !== null) return site === 'same-origin';
  return request.headers.get('origin') === new URL(request.url).origin;
}

export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return Response.json({ ok: false }, { status: 403, headers: responseHeaders });
  }
  if (request.headers.get('content-type')?.split(';', 1)[0]?.trim().toLowerCase() !== 'application/json') {
    return Response.json({ ok: false }, { status: 415, headers: responseHeaders });
  }
  const input: unknown = await request.json().catch(() => null);
  // This route skips the session-refresh middleware. The operation still
  // verifies the session, player role, and ownership of the locked attempt.
  const result = await playMagicCoreTrialAction(input);
  return Response.json(result, { headers: responseHeaders });
}
