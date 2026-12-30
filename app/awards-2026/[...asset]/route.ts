import { readFile } from 'node:fs/promises';
import { isAbsolute, join, normalize } from 'node:path';
import { createGateway } from '@/lib/awards-2026/gateway.mjs';
import { getViewer } from '@/lib/auth/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const fetchCache = 'force-no-store';

const unavailable = createGateway();
const inventoryFormat = /^\/\/[^\r\n]*\r?\nexport const files = Object\.freeze\((\{[\s\S]*\})\);\s*$/u;
let installed: Promise<ReturnType<typeof createGateway>> | undefined;

async function canViewAwards(): Promise<boolean> {
  const hostId = process.env.FOOTBALLRACE_AWARDS_2026_HOST_ID;
  if (!hostId) return false;
  const viewer = await getViewer();
  return viewer?.profileId === hostId && (viewer.role === 'admin' || viewer.role === 'player');
}

async function prepareGateway(root: string): Promise<ReturnType<typeof createGateway>> {
  // The installer emits a fixed wrapper around JSON. Read it as data.
  const manifest = await readFile(join(root, 'inventory.mjs'), 'utf8');
  const payload = inventoryFormat.exec(manifest)?.[1];
  if (!payload) throw new Error('Invalid Awards inventory');
  return createGateway({
    directory: join(root, 'runtime'),
    files: JSON.parse(payload),
    enabled: () => process.env.FOOTBALLRACE_AWARDS_2026_ENABLED === '1',
    authorize: canViewAwards,
  });
}

type Context = { params: Promise<{ asset: string[] }> };

export async function GET(request: Request, context: Context): Promise<Response> {
  const root = process.env.FOOTBALLRACE_AWARDS_2026_DIRECTORY;
  if (process.env.FOOTBALLRACE_AWARDS_2026_ENABLED !== '1' || !root || !isAbsolute(root)) {
    return unavailable(request, []);
  }

  try {
    installed ??= prepareGateway(normalize(root));
    const serve = await installed;
    return serve(request, (await context.params).asset);
  } catch {
    installed = undefined;
    return unavailable(request, []);
  }
}

export const HEAD = GET;
