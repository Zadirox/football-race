import type { NextRequest } from 'next/server';
import { updateSession } from '@/lib/auth/middleware';

export async function middleware(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  // `/api/cron` не проходит через обновление сессии: у планировщика нет
  // cookie Supabase, а лишний вызов Auth на каждый прогон не нужен.
  // Ввод Магического ядра обновляет и проверяет сессию в самом обработчике.
  // Awards проверяет и обновляет сессию в собственном шлюзе для каждого файла.
  matcher: [
    '/((?!api/cron|api/winter-trials/magic-core/play$|awards-2026(?:/|$)|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|mp4|webm|ogg|mp3|wav|m4a)$).*)',
  ],
};
