import { trialCooldownAction } from '@/lib/actions/winter-trials';

export const dynamic = 'force-dynamic';

// Read-only transport for the existing session-bound Codex contract. Polling a
// label must not dispatch the React/Next router's server-action state updates.
export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get('trial');
  const result = await trialCooldownAction(id);
  return Response.json(result, {
    status: result.ok ? 200 : 404,
    headers: {
      'Cache-Control': 'private, no-store',
      Vary: 'Cookie',
    },
  });
}
