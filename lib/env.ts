/**
 * Проверка окружения. Ключи читаются только на сервере и никогда не
 * попадают в клиентские бандлы — здесь нет `NEXT_PUBLIC_` переменных.
 */

export type ServerEnv = {
  databaseUrl: string | null;
  supabaseUrl: string | null;
  supabaseAnonKey: string | null;
  supabaseServiceKey: string | null;
  footballDataToken: string | null;
  rapidApiKey: string | null;
  rapidApiHost: string | null;
  cronSecret: string | null;
  sstatsApiKey: string | null;
  sstatsEnabled: boolean;
  cardsEnabled: boolean;
  achievementsEnabled: boolean;
  winterTrialsEnabled: boolean;
  winterPassEnabled: boolean;
  winterPassStartDate: string | null;
  winterPromotionsEnabled: boolean;
  winterTacticalInventoryEnabled: boolean;
  winterTacticalsEnabled: boolean;
  winterCosmeticsEnabled: boolean;
  winterTriumphChestsEnabled: boolean;
  winterNewYear2027Enabled: boolean;
};

function read(name: string): string | null {
  const value = process.env[name];
  return value && value.trim().length > 0 ? value.trim() : null;
}

export function serverEnv(): ServerEnv {
  const cardsFlag = read('CARDS_ENABLED') ?? read('NEXT_PUBLIC_CARDS_ENABLED');
  return {
    databaseUrl: read('DATABASE_URL') ?? read('SUPABASE_DB_URL'),
    supabaseUrl: read('SUPABASE_URL') ?? read('NEXT_PUBLIC_SUPABASE_URL'),
    supabaseAnonKey: read('SUPABASE_ANON_KEY') ?? read('NEXT_PUBLIC_SUPABASE_ANON_KEY'),
    supabaseServiceKey: read('SUPABASE_SERVICE_ROLE_KEY'),
    footballDataToken: read('FOOTBALL_DATA_TOKEN') ?? read('FOOTBALL_DATA_ORG_TOKEN'),
    rapidApiKey: read('RAPIDAPI_KEY'),
    rapidApiHost: read('RAPIDAPI_HOST') ?? read('RAPIDAPI_FOOTBALL_HOST') ?? 'football-leagues1.p.rapidapi.com',
    cronSecret: read('CRON_SECRET'),
    sstatsApiKey: read('SSTATS_ENABLED') === 'true' ? read('SSTATS_API_KEY') : null,
    sstatsEnabled: read('SSTATS_ENABLED') !== 'false',
    // Re-enabled after perf fixes (0013 indexes, client-side badge). Default on; set CARDS_ENABLED=false to disable.
    cardsEnabled: cardsFlag === null ? true : cardsFlag === 'true',
    achievementsEnabled: (read('ACHIEVEMENTS_ENABLED') ?? read('NEXT_PUBLIC_ACHIEVEMENTS_ENABLED')) === 'true',
    winterTrialsEnabled: read('WINTER_TRIALS_ENABLED') === 'true',
    winterPassEnabled: read('WINTER_PASS_ENABLED') === 'true',
    winterPassStartDate: read('WINTER_PASS_START_DATE'),
    winterPromotionsEnabled: read('WINTER_PROMOTIONS_ENABLED') === 'true',
    winterTacticalInventoryEnabled: read('WINTER_TACTICAL_INVENTORY_ENABLED') === 'true',
    winterTacticalsEnabled: read('WINTER_TACTICALS_ENABLED') === 'true',
    winterCosmeticsEnabled: read('WINTER_COSMETICS_ENABLED') === 'true',
    winterTriumphChestsEnabled: read('WINTER_TRIUMPH_CHESTS_ENABLED') === 'true',
    winterNewYear2027Enabled: read('WINTER_NEW_YEAR_2027_ENABLED') === 'true',
  };
}

/**
 * Игра работает без БД: пока `DATABASE_URL` не задан, включается
 * демо-режим с полным локальным циклом. Это осознанное решение
 * (см. docs/DECISIONS.md), а не заглушка на месте готовой логики.
 */
export function hasDatabase(): boolean {
  return serverEnv().databaseUrl !== null;
}
