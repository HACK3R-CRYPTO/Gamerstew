-- ─── GoodBuilders Season 5 · Build Milestone 2: Daily G$ Claim Streak ────────
-- Idempotent migration. Run in Supabase SQL Editor.
-- Adds:
--   1. users.claim_streak_best (best-ever consecutive G$ claim streak)
--   2. daily_g_claims (per-day historical claim log for metrics & auditing)
--   3. claim_streak_milestones (verified-only one-time Day 3/7/14/30 G$ bonuses,
--      keyed uniquely on (identity_root, milestone_day) so one human cannot farm
--      multiple wallets)
--   4. notification_prefs.daily_claim_reminders opt-in flag
--   5. admin_claim_streak_metrics() RPC (service_role only) for /impact & M2 goals

alter table if exists users
  add column if not exists claim_streak_best integer not null default 0;

create table if not exists daily_g_claims (
  wallet_address text not null,
  claim_date     date not null,
  tx_hash        text,
  amount_g       numeric(20, 4),
  streak_day     integer not null default 1,
  created_at     timestamptz not null default now(),
  primary key (wallet_address, claim_date)
);

create index if not exists idx_daily_g_claims_date on daily_g_claims (claim_date desc);
create index if not exists idx_daily_g_claims_wallet on daily_g_claims (wallet_address);

create table if not exists claim_streak_milestones (
  id             bigserial primary key,
  wallet_address text not null,
  identity_root  text not null,
  milestone_day  integer not null check (milestone_day in (3, 7, 14, 30)),
  reward_g       numeric(20, 4) not null,
  status         text not null default 'pending' check (status in ('pending', 'paid', 'capped')),
  tx_hash        text,
  created_at     timestamptz not null default now(),
  paid_at        timestamptz,
  unique (identity_root, milestone_day)
);

create index if not exists idx_claim_streak_milestones_wallet on claim_streak_milestones (wallet_address);
create index if not exists idx_claim_streak_milestones_created on claim_streak_milestones (created_at desc);

-- ─── Level-Unlock G$ Rewards (5,000 G$ total per verified GamePass human) ───
-- LV 5 (250) · LV 10 (500) · LV 20 (1,000) · LV 35 (1,250) · LV 50 (2,000).
-- Keyed uniquely on (identity_root, level_tier) so one verified human can claim
-- each tier at most once across all linked wallets. Players who already passed
-- any tier before launch can retroactively claim every tier they unlocked.
create table if not exists level_reward_claims (
  id             bigserial primary key,
  wallet_address text not null,
  identity_root  text not null,
  level_tier     integer not null check (level_tier in (5, 10, 20, 35, 50)),
  reward_g       numeric(20, 4) not null,
  status         text not null default 'pending' check (status in ('pending', 'paid', 'capped')),
  tx_hash        text,
  created_at     timestamptz not null default now(),
  paid_at        timestamptz,
  unique (identity_root, level_tier)
);

create index if not exists idx_level_reward_claims_wallet on level_reward_claims (wallet_address);
create index if not exists idx_level_reward_claims_created on level_reward_claims (created_at desc);

alter table if exists notification_prefs
  add column if not exists daily_claim_reminders boolean not null default true;

-- ─── M2 Public Metrics RPC (service_role only) ──────────────────────────────
create or replace function admin_claim_streak_metrics()
returns jsonb
language sql
security definer
set search_path = public
as $$
  with claim_stats as (
    select
      count(distinct wallet_address)::int as total_unique_claimers,
      count(*) filter (where claim_date = (now() at time zone 'utc')::date)::int as claimed_today,
      count(*) filter (where claim_date >= ((now() at time zone 'utc')::date - interval '6 days'))::int as claims_7d,
      count(*) filter (where claim_date >= ((now() at time zone 'utc')::date - interval '29 days'))::int as claims_30d
    from daily_g_claims
  ),
  streak_stats as (
    select
      count(*) filter (
        where coalesce(claim_streak, 0) >= 7
          and last_claim_date >= to_char(((now() at time zone 'utc')::date - interval '1 day')::date, 'YYYY-MM-DD')
      )::int as active_7d_streak,
      count(*) filter (
        where greatest(coalesce(claim_streak, 0), coalesce(claim_streak_best, 0)) >= 7
      )::int as ever_7d_streak,
      coalesce(max(greatest(coalesce(claim_streak, 0), coalesce(claim_streak_best, 0))), 0)::int as top_streak
    from users
  ),
  milestone_stats as (
    select
      count(*) filter (where milestone_day = 3)::int as day3,
      count(*) filter (where milestone_day = 7)::int as day7,
      count(*) filter (where milestone_day = 14)::int as day14,
      count(*) filter (where milestone_day = 30)::int as day30,
      coalesce(sum(reward_g) filter (where status = 'pending'), 0)::numeric as bonus_g_pending,
      coalesce(sum(reward_g) filter (where status = 'paid'), 0)::numeric as bonus_g_paid
    from claim_streak_milestones
  )
  select jsonb_build_object(
    'total_unique_claimers', claim_stats.total_unique_claimers,
    'claimed_today', claim_stats.claimed_today,
    'claims_7d', claim_stats.claims_7d,
    'claims_30d', claim_stats.claims_30d,
    'active_7d_streak', streak_stats.active_7d_streak,
    'ever_7d_streak', streak_stats.ever_7d_streak,
    'top_streak', streak_stats.top_streak,
    'milestones', jsonb_build_object(
      'day3', milestone_stats.day3,
      'day7', milestone_stats.day7,
      'day14', milestone_stats.day14,
      'day30', milestone_stats.day30
    ),
    'bonus_g_pending', milestone_stats.bonus_g_pending,
    'bonus_g_paid', milestone_stats.bonus_g_paid
  )
  from claim_stats, streak_stats, milestone_stats;
$$;

revoke execute on function admin_claim_streak_metrics() from public, anon, authenticated;
grant execute on function admin_claim_streak_metrics() to service_role;
