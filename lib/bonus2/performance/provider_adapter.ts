import { SstatsClient } from '../client';
import { validateLineupPayload, validateGameMetaPayload, type ValidationResult } from './runtime_validation';
import { assertModeAllowsSideEffects, type Bonus2FeatureFlags } from './feature_flags';
import { ConcurrencyLimiter, InFlightDedupe } from './concurrency';

export type ProviderFetchResult<T> = {
  data: T;
  validation: ValidationResult;
  fromCache: boolean;
  fetchedAt: string;
};

export class SStatsProviderAdapter {
  readonly provider = 'sstats' as const;
  private readonly limiter: ConcurrencyLimiter;
  private readonly dedupe: InFlightDedupe;

  constructor(private readonly client: SstatsClient, private readonly flags: Bonus2FeatureFlags, opts?: { maxConcurrent?: number }) {
    this.limiter = new ConcurrencyLimiter(opts?.maxConcurrent ?? 2);
    this.dedupe = new InFlightDedupe();
  }

  private guardApi() {
    assertModeAllowsSideEffects(this.flags, 'api');
  }

  async getGameLineups(matchId: number | string): Promise<ProviderFetchResult<any>> {
    this.guardApi();
    const key = `lineups:${matchId}`;
    return this.dedupe.run(key, () => this.limiter.run(async () => {
      const res = await this.client.getJson('/Ls/GameLineups', { id: String(matchId) });
      const validation = validateLineupPayload(res.data);
      return { data: res.data, validation, fromCache: res.fromCache, fetchedAt: new Date().toISOString() };
    }));
  }

  async getGame(matchId: number | string): Promise<ProviderFetchResult<any>> {
    this.guardApi();
    const key = `game:${matchId}`;
    return this.dedupe.run(key, () => this.limiter.run(async () => {
      const res = await this.client.getJson('/Games/' + String(matchId), {});
      const validation = validateGameMetaPayload(res.data);
      return { data: res.data, validation, fromCache: res.fromCache, fetchedAt: new Date().toISOString() };
    }));
  }
}
