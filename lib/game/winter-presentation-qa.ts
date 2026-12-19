
type QaEnvironment = {
  readonly [name: string]: string | undefined;
  FOOTBALLRACE_VISUAL_QA?: string;
  VERCEL_ENV?: string;
  DATABASE_URL?: string;
  SUPABASE_DB_URL?: string;
  SUPABASE_URL?: string;
  NEXT_PUBLIC_SUPABASE_URL?: string;
};

function isLoopbackURL(raw: string): boolean {
  try {
    const { hostname, protocol } = new URL(raw);
    return ['127.0.0.1', 'localhost', '[::1]'].includes(hostname)
      && ['postgresql:', 'postgres:', 'http:', 'https:'].includes(protocol);
  } catch {
    return false;
  }
}

/** Local/pinpoint testing only; fail closed even if a production env reuses the QA flag. */
export function winterPresentationEnabled(env: QaEnvironment): boolean {
  const values = [env.DATABASE_URL, env.SUPABASE_DB_URL, env.SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_URL].filter((value): value is string => Boolean(value?.trim()));
  return env.FOOTBALLRACE_VISUAL_QA === '1' && env.VERCEL_ENV !== 'production' && values.every(isLoopbackURL);
}
