-- 0019: Achievement reward pending/issue tracking (B1b rollout fix).
-- Supports deferred pack reward issuance when no active pack is available.

alter table achievement_grants
  add column if not exists reward_status text not null default 'issued'
    check (reward_status in ('issued', 'pending', 'failed'));

alter table achievement_grants
  add column if not exists reward_issued_at timestamptz;

alter table achievement_grants
  add column if not exists reward_error text;

create index if not exists achievement_grants_pending_idx
  on achievement_grants (profile_id, reward_status, granted_at)
  where reward_status = 'pending';

-- I2: deterministic idempotent guard for achievement-issued pack rewards.
alter table pack_grants
  add column if not exists reward_ref_id uuid;

create unique index if not exists pack_grants_reward_ref_uidx
  on pack_grants (reward_ref_id, grant_index)
  where reward_ref_id is not null;
