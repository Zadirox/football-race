import { describe, expect, it } from 'vitest';
import { resolveBonus2FeatureFlags, assertModeAllowsSideEffects } from '@/lib/bonus2/performance/feature_flags';

describe('bonus2 feature flags', () => {
  it('defaults to disabled', () => {
    expect(resolveBonus2FeatureFlags({}).mode).toBe('disabled');
    expect(resolveBonus2FeatureFlags({ BONUS2_ENGINE_MODE: 'weird' }).mode).toBe('disabled');
  });

  it('shadow mode does not allow accrual integration', () => {
    const flags = resolveBonus2FeatureFlags({ BONUS2_ENGINE_MODE: 'shadow', BONUS2_ALLOW_API_REQUESTS: 'true', BONUS2_ALLOW_ENGINE_WRITES: 'true' });
    expect(flags.mode).toBe('shadow');
    expect(flags.allowAccrualIntegration).toBe(false);
    expect(() => assertModeAllowsSideEffects(flags, 'accrual')).toThrow();
  });

  it('enabled is blocked in production even with gate', () => {
    const flags = resolveBonus2FeatureFlags({ BONUS2_ENGINE_MODE: 'enabled', NODE_ENV: 'production', BONUS2_PROD_ENABLE_APPROVED: 'OWNER_APPROVED_B3_1' });
    expect(flags.mode).toBe('disabled');
  });

  it('enabled is blocked without owner gate', () => {
    const flags = resolveBonus2FeatureFlags({ BONUS2_ENGINE_MODE: 'enabled', NODE_ENV: 'development' });
    expect(flags.mode).toBe('disabled');
  });

  it('enabled only in non-prod with explicit owner gate', () => {
    const flags = resolveBonus2FeatureFlags({ BONUS2_ENGINE_MODE: 'enabled', NODE_ENV: 'development', BONUS2_PROD_ENABLE_APPROVED: 'OWNER_APPROVED_B3_1', BONUS2_ALLOW_ENGINE_WRITES: 'true', BONUS2_ALLOW_ACCRUAL_INTEGRATION: 'true' });
    expect(flags.mode).toBe('enabled');
    expect(flags.allowAccrualIntegration).toBe(true);
  });

  it('disabled blocks api/background/writes', () => {
    const flags = resolveBonus2FeatureFlags({ BONUS2_ENGINE_MODE: 'disabled' });
    expect(() => assertModeAllowsSideEffects(flags, 'api')).toThrow();
    expect(() => assertModeAllowsSideEffects(flags, 'background')).toThrow();
    expect(() => assertModeAllowsSideEffects(flags, 'write')).toThrow();
  });
});
