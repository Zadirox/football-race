/**
 * Обновление cookie-сессии Supabase на каждом запросе.
 *
 * Server Components читать cookie могут, а писать — нет, поэтому продление
 * токена делает middleware. Без ключей middleware пропускает запрос как есть:
 * демо-режим не должен зависеть от Supabase.
 */

import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { isAuthSessionMissingError } from '@supabase/supabase-js';
import { NextResponse, type NextRequest } from 'next/server';
import { serverEnv } from '@/lib/env';

type CookieToSet = { name: string; value: string; options: CookieOptions };

function isOwnProfileDocument(request: NextRequest): boolean {
  const { headers, nextUrl } = request;
  return request.method === 'GET' && nextUrl.pathname === '/profile/me' &&
    headers.get('sec-fetch-mode') === 'navigate' && headers.get('sec-fetch-dest') === 'document' &&
    headers.get('accept')?.includes('text/html') === true && !headers.has('rsc') &&
    !headers.has('next-router-prefetch') && !headers.has('next-router-segment-prefetch') &&
    !(headers.get('purpose') ?? '').includes('prefetch') &&
    !(headers.get('sec-purpose') ?? '').includes('prefetch') && !nextUrl.searchParams.has('_rsc');
}

export async function updateSession(request: NextRequest): Promise<NextResponse> {
  const env = serverEnv();
  if (!env.supabaseUrl || !env.supabaseAnonKey) {
    return NextResponse.next({ request });
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient(env.supabaseUrl, env.supabaseAnonKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (items: CookieToSet[]) => {
        for (const item of items) request.cookies.set(item.name, item.value);
        response = NextResponse.next({ request });
        for (const item of items) response.cookies.set(item.name, item.value, item.options);
      },
    },
  });

  // Обновляет токен, если он истёк; ошибку намеренно не пробрасываем,
  // иначе любая проблема с сетью ломала бы весь сайт.
  try {
    const verified = await Promise.race([
      supabase.auth.getUser(),
      new Promise<void>((resolve) => setTimeout(resolve, 4000)),
    ]);
    if (verified && verified.data.user === null && isAuthSessionMissingError(verified.error) && isOwnProfileDocument(request)) {
      // A server-side page redirect after the shared shell starts streaming
      // races a second client navigation during hydration. For a known guest
      // document use a real HTTP redirect instead. RSC and uncertain auth
      // results still go through the existing authenticated page guard.
      const target = request.nextUrl.clone();
      target.pathname = '/login';
      target.search = '';
      const redirect = NextResponse.redirect(target);
      for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
      return redirect;
    }
  } catch {
    // продолжаем без обновления сессии
  }

  return response;
}
