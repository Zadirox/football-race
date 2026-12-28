import { getViewer } from '@/lib/auth/session';
import { db } from '@/lib/db';
import { hasDatabase } from '@/lib/env';
import { secretWishAudioLocation } from '@/lib/secret-wish/audio-assets';
import { WISH_EVENT_ID } from '@/lib/secret-wish/model';

export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' };
const unavailable = () => new Response(null, { status: 404, headers });

export async function GET(_request: Request, {params}: {params: Promise<{ asset: string }>}) {
  if (process.env.ART12_SECRET_WISH_ENABLED !== 'true' || !hasDatabase()) return unavailable();
  const {asset} = await params;
  // Allowlist before querying runtime configuration. The server never fetches the media.
  if (!secretWishAudioLocation('https://example.invalid/', asset)) return unavailable();
  const [config] = await db()<{ audio_base_url: string }[]>`
    select audio_base_url from public.secret_wish_campaigns
    where campaign_id=${WISH_EVENT_ID} and enabled and audio_base_url is not null`;
  const location = config && secretWishAudioLocation(config.audio_base_url, asset);
  if (!location) return unavailable();
  const viewer = await getViewer();
  if (!viewer || viewer.role === 'spectator') return unavailable();
  return new Response(null, { status: 307, headers: {...headers, Location: location.href} });
}

export const HEAD = GET;
