import { NextResponse, type NextRequest } from 'next/server';

const MAINTENANCE_HTML = `<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Футбольная гонка — обслуживание</title>
  <style>
    body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0b1220;color:#f3f6ff;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
    .card{max-width:560px;padding:32px 28px;border:1px solid rgba(255,255,255,.12);border-radius:16px;background:rgba(255,255,255,.04);text-align:center}
    h1{margin:0 0 12px;font-size:28px} p{margin:0;color:rgba(243,246,255,.78);line-height:1.5}
  </style>
</head>
<body>
  <div class="card">
    <h1>Сайт временно выключен</h1>
    <p>Идут технические работы. Скоро вернёмся.</p>
  </div>
</body>
</html>`;

export async function middleware(_request: NextRequest) {
  return new NextResponse(MAINTENANCE_HTML, {
    status: 503,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'retry-after': '3600',
      'cache-control': 'no-store',
    },
  });
}

export const config = {
  // `/api/cron` не проходит через обновление сессии: у планировщика нет
  // cookie Supabase, а лишний вызов Auth на каждый прогон не нужен.
  matcher: [
    '/((?!api/cron|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|mp4|webm|ogg|mp3|wav|m4a)$).*)',
  ],
};
