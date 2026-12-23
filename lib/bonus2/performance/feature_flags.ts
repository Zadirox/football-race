export type Bonus2EngineMode = 'disabled' | 'shadow' | 'enabled';

export type Bonus2FeatureFlags = {
  mode: Bonus2EngineMode;
  allowApiRequests: boolean;
  allowBackgroundJobs: boolean;
  allowEngineWrites: boolean;
  allowAccrualIntegration: boolean;
};

const DEFAULTS: Bonus2FeatureFlags = {
  mode: 'disabled',
  allowApiRequests: false,
  allowBackgroundJobs: false,
  allowEngineWrites: false,
  allowAccrualIntegration: false,
};

function parseMode(v: string | undefined): Bonus2EngineMode {
  if (v === 'shadow' || v === 'enabled' || v === 'disabled') return v;
  return 'disabled';
}

/**
 * По умолчанию выключено. Дополнительно проверяем выпуск в БД внутри транзакции.
 */
export function resolveBonus2FeatureFlags(env: Record<string, string | undefined> = process.env): Bonus2FeatureFlags {
  const mode = parseMode(env.BONUS2_ENGINE_MODE);
  const prod = env.NODE_ENV === 'production' || env.VERCEL_ENV === 'production';
  const ownerGate = env.BONUS2_PROD_ENABLE_APPROVED === 'OWNER_APPROVED_B3_1';

  const release = env.RENDER==='true' && !!env.RENDER_SERVICE_ID &&
    env.BONUS2_RENDER_SERVICE===env.RENDER_SERVICE_ID && !env.BONUS2_LOCAL_MOCK &&
    env.BONUS2_PROD_ENABLE_APPROVED==='OWNER_APPROVED_B13';
  if (mode === 'enabled' && (prod ? !release : !ownerGate)) {
    return { ...DEFAULTS, mode: 'disabled' };
  }

  if (mode === 'disabled') return { ...DEFAULTS };

  if (mode === 'shadow') {
    return {
      mode: 'shadow',
      allowApiRequests: env.BONUS2_ALLOW_API_REQUESTS === 'true',
      allowBackgroundJobs: env.BONUS2_ALLOW_BACKGROUND_JOBS === 'true',
      allowEngineWrites: env.BONUS2_ALLOW_ENGINE_WRITES === 'true',
      allowAccrualIntegration: false, // shadow never mutates existing accruals
    };
  }

  // enabled in isolated/non-prod only with explicit gate
  return {
    mode: 'enabled',
    allowApiRequests: env.BONUS2_ALLOW_API_REQUESTS === 'true',
    allowBackgroundJobs: env.BONUS2_ALLOW_BACKGROUND_JOBS === 'true',
    allowEngineWrites: env.BONUS2_ALLOW_ENGINE_WRITES === 'true',
    allowAccrualIntegration: env.BONUS2_ALLOW_ACCRUAL_INTEGRATION === 'true',
  };
}

export function assertModeAllowsSideEffects(flags: Bonus2FeatureFlags, kind: 'api' | 'background' | 'write' | 'accrual'): void {
  if (flags.mode === 'disabled') throw new Error(`Bonus2 engine is disabled (${kind} not allowed)`);
  if (kind === 'api' && !flags.allowApiRequests) throw new Error('Bonus2 API requests are not allowed by feature flags');
  if (kind === 'background' && !flags.allowBackgroundJobs) throw new Error('Bonus2 background jobs are not allowed by feature flags');
  if (kind === 'write' && !flags.allowEngineWrites) throw new Error('Bonus2 engine writes are not allowed by feature flags');
  if (kind === 'accrual' && !flags.allowAccrualIntegration) throw new Error('Bonus2 accrual integration is not allowed by feature flags');
  if (kind === 'accrual' && flags.mode !== 'enabled') throw new Error('Bonus2 accrual integration requires enabled mode');
}
