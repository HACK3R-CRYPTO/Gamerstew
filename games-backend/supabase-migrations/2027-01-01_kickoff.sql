-- One free 9-day skill tournament. Requires the admin GamePass index
-- (2026-11-25b_admin_chain_truth.sql), ranked game_sessions,
-- 2026-11-24_session_save.sql (tx_hash) and the active chain indexer.
-- The backend must have SUPABASE_SERVICE_ROLE_KEY and live identity reads.
-- Check the GamePass cursor and fresh chain_scores before scheduling.
-- Applying this migration leaves the tournament in draft. After testing,
-- schedule ONCE with a future start (and explicit time zone) as DB owner:
-- update public.kickoff_config set starts_at = '<timestamp>' where singleton;
begin;
create table if not exists public.kickoff_config (
  singleton boolean primary key default true check (singleton),
  starts_at timestamptz check (starts_at is null or isfinite(starts_at))
);
insert into public.kickoff_config(singleton) values(true) on conflict do nothing;
create table if not exists public.kickoff_entries (
  wallet text primary key references public.chain_mints(wallet) check (wallet ~ '^0x[a-f0-9]{40}$'),
  code text unique not null check (code ~ '^[a-f0-9]{32}$'),
  inviter text references public.kickoff_entries(wallet) check (inviter <> wallet),
  joined_at timestamptz not null default clock_timestamp()
);
create index if not exists kickoff_used_sessions
  on public.game_sessions(wallet,game,computed_score,used_at) where used;
alter table public.kickoff_config enable row level security;
alter table public.kickoff_entries enable row level security;
revoke all on public.kickoff_config,public.kickoff_entries from public, anon, authenticated, service_role;
grant select on public.kickoff_config,public.kickoff_entries to service_role;
grant insert on public.kickoff_entries to service_role;

create or replace function public.kickoff_lock_schedule() returns trigger
language plpgsql set search_path = pg_catalog, public as $$
begin
  if old.starts_at is not null or new.starts_at is null or new.starts_at <= clock_timestamp() then
    raise exception 'Schedule once with a future start';
  end if;
  return new;
end; $$;
drop trigger if exists kickoff_schedule on public.kickoff_config;
create trigger kickoff_schedule before update on public.kickoff_config
  for each row execute function public.kickoff_lock_schedule();

-- Called only after the authenticated server checks live self-verification.
-- Rechecking time on the database closes the race with the kickoff boundary.
create or replace function public.kickoff_register(entrant text, invitation text, new_code text)
returns text language plpgsql set search_path = pg_catalog, public as $$
declare kickoff timestamptz; minted timestamptz; sponsor text; stamp timestamptz;
begin
  select starts_at into kickoff from public.kickoff_config where singleton;
  if kickoff is null or clock_timestamp() >= kickoff + interval '216 hours' then return 'closed'; end if;
  if exists(select 1 from public.kickoff_entries where wallet=entrant) then return 'ok'; end if;
  select at into minted from public.chain_mints where wallet=entrant;
  if minted is null or minted > clock_timestamp() then return 'mint_pending'; end if;
  if invitation is not null then
    select wallet into sponsor from public.kickoff_entries
      where code=invitation and wallet<>entrant and joined_at <= minted;
    if sponsor is null or exists(select 1 from public.chain_scores where wallet=entrant and at < minted)
      or exists(select 1 from public.game_sessions where wallet=entrant and started_at < minted and used)
    then return 'invalid_invite'; end if;
  end if;
  stamp := clock_timestamp();
  if stamp >= kickoff + interval '216 hours' then return 'closed'; end if;
  insert into public.kickoff_entries(wallet,code,inviter,joined_at)
    values(entrant,new_code,sponsor,stamp) on conflict (wallet) do nothing;
  return 'ok';
end; $$;

-- One statement keeps personal points, public boards and milestone totals in
-- the same snapshot. Never expose the source wallet, ticket or a peer's code.
create or replace function public.kickoff_view(viewer text) returns jsonb
language sql stable set search_path = pg_catalog, public as $$
with cfg as (
  select starts_at as start_at, starts_at + interval '216 hours' as end_at, now() as t,
    array['ladder','rhythm','strike','ladder','rhythm','strike','ladder','rhythm','strike'] as games
  from public.kickoff_config where singleton
), window_info as (
  select *, case when start_at is null then 'draft' when t < start_at then 'registration'
                 when t < end_at then 'live' else 'ended' end as phase,
    least(9,greatest(0,1 + floor(extract(epoch from t-start_at)/86400)::int)) as day_no
  from cfg
), players as (
  select e.*, coalesce(nullif(left(m.username,32),''),'Player '||m.token_id,'Player') as display_name
  from public.kickoff_entries e join public.chain_mints m using(wallet)
  cross join window_info w where e.joined_at < w.end_at
), plays as (
  -- Accept only fully replayed games with a confirmed GamePass result and
  -- a matching completed session played after joining. Early sessions and
  -- delayed old vouchers are excluded. The authoritative time is block time.
  select s.wallet, s.score, case s.game_type when 5 then 'ladder' when 0 then 'rhythm' else 'strike' end as game,
    1 + floor(extract(epoch from s.at-w.start_at)/86400)::int as d
  from window_info w join public.chain_scores s
    on s.at >= w.start_at and s.at < w.end_at and s.at <= w.t
  join players p using(wallet)
  where s.at >= p.joined_at and s.game_type in (0,5,6) and s.score>0 and exists (
    select 1 from public.game_sessions r
    where r.wallet=s.wallet and r.used and r.computed_score=s.score
      and r.game=case s.game_type when 5 then 'ladder' when 0 then 'rhythm' else 'strike' end
      and r.started_at>=w.start_at and r.started_at>=p.joined_at and r.used_at>=r.started_at + interval '5 seconds' and r.used_at < w.end_at
      and r.used_at <= s.at + interval '1 second'
      -- Voucher and outbox paths can leave tx_hash null. Match the same
      -- game, wallet and score only in the same scoring day, so a single
      -- session cannot satisfy two days even across a delayed write.
      and (lower(r.tx_hash)=lower(s.tx_hash) or (
        r.tx_hash is null and r.used_at >= s.at - interval '10 minutes'
        and floor(extract(epoch from r.used_at-w.start_at)/86400)
          = floor(extract(epoch from s.at-w.start_at)/86400)
      ))
  )
), daily as (
  select wallet,d,count(distinct game) as types,max(score) filter(where game=w.games[d]) as best
  from plays cross join window_info w group by wallet,d
), placed as (
  select *,rank() over(partition by d order by best desc nulls last) as pos,
    count(best) over(partition by d) as field_size from daily
), activity as (
  select wallet, array_agg(d order by d) as days,
    sum((case when best is not null then 50 else 0 end)
       +(case when types=3 then 15 else 0 end)
       +(case when best is not null and pos<=ceil(field_size/10.0) and (w.day_no>d or w.phase='ended') then 30 else 0 end))
       + case when count(*)>=7 then 100 else 0 end as points
  from placed cross join window_info w group by wallet
), variety as (
  select wallet,count(distinct game) as kinds,
    array_agg(distinct game order by game) filter(where d=w.day_no) as today
  from plays cross join window_info w group by wallet
), milestones as (
  select p.inviter, count(*) as invited, count(a.wallet) as activated,
    count(*) filter(where v.kinds=3) as variety,
    count(*) filter(where cardinality(a.days)>=2) as returned,
    count(*) filter(where cardinality(a.days)>=5) as regular
  from players p left join activity a using(wallet) left join variety v using(wallet)
  where p.inviter is not null group by p.inviter
), totals as (
  select p.*, a.days, v.today, coalesce(a.points,0) as gp,
    coalesce(10*m.activated+5*m.variety+5*m.returned+10*m.regular,0) as ip,
    m.invited,m.activated,m.variety,m.returned,m.regular
  from players p left join activity a using(wallet) left join variety v using(wallet)
  left join milestones m on p.wallet=m.inviter
), ranked as (
  select *, case when gp>0 then rank() over(order by gp desc) end as gr,
            case when ip>0 then rank() over(order by ip desc) end as ir from totals
), boards as (
  select r.wallet,r.display_name,r.joined_at,x.kind,x.pos,x.points,
    row_number() over(partition by x.kind order by x.points desc,r.joined_at,r.wallet) as slot
  from ranked r cross join lateral (values ('gameplay',gr,gp), ('invites',ir,ip)) as x(kind,pos,points)
  where x.points>0
), lists as (
  select kind,jsonb_agg(jsonb_build_object('rank',pos,'name',display_name,'points',points,'isMe',coalesce(wallet=viewer,false)) order by slot) as rows
  from boards where slot<=50 group by kind
)
select jsonb_build_object(
  'phase',w.phase,'startsAt',w.start_at,'endsAt',w.end_at,'day',w.day_no,'games',w.games,
  'entrants',(select count(*) from players),
  'gameplay',coalesce((select rows from lists where kind='gameplay'),'[]'::jsonb),
  'invites',coalesce((select rows from lists where kind='invites'),'[]'::jsonb),
  'me',case when viewer is not null then jsonb_build_object(
      'registered',r.wallet is not null,'name',r.display_name,'code',r.code,
      'gameplayPoints',coalesce(r.gp,0),'invitePoints',coalesce(r.ip,0),'gameplayRank',r.gr,'inviteRank',r.ir,
      'days',coalesce(r.days,'{}'::int[]),'gamesToday',coalesce(r.today,'{}'::text[]),
      -- Private per-friend progress in stable join order. No identities, codes or timestamps.
      'friends',coalesce((
        select jsonb_agg(jsonb_build_object(
          'games',coalesce(v.kinds,0),'days',coalesce(cardinality(a.days),0)
        ) order by f.joined_at,f.wallet)
        from players f left join activity a using(wallet) left join variety v using(wallet)
        where f.inviter=r.wallet
      ),'[]'::jsonb),
      'invited',coalesce(r.invited,0),'activated',coalesce(r.activated,0),'variety',coalesce(r.variety,0),
      'returned',coalesce(r.returned,0),'regular',coalesce(r.regular,0)) end
) from window_info w left join ranked r on r.wallet=viewer;
$$;
revoke all on function public.kickoff_register(text,text,text),public.kickoff_view(text),public.kickoff_lock_schedule() from public,anon,authenticated;
grant execute on function public.kickoff_register(text,text,text),public.kickoff_view(text) to service_role;

-- Admin-only full tournament & invite challenge analytics (service_role only).
create or replace function public.admin_kickoff() returns jsonb
language sql stable security definer set search_path = pg_catalog, public as $$
with cfg as (
  select starts_at as start_at, starts_at + interval '216 hours' as end_at, now() as t,
    array['ladder','rhythm','strike','ladder','rhythm','strike','ladder','rhythm','strike'] as games
  from public.kickoff_config where singleton
), window_info as (
  select *, case when start_at is null then 'draft' when t < start_at then 'registration'
                 when t < end_at then 'live' else 'ended' end as phase,
    least(9,greatest(0,1 + floor(extract(epoch from t-start_at)/86400)::int)) as day_no
  from cfg
), players as (
  select e.*, coalesce(nullif(left(m.username,32),''),'Player '||m.token_id,'Player') as display_name
  from public.kickoff_entries e join public.chain_mints m using(wallet)
  cross join window_info w where w.end_at is null or e.joined_at < w.end_at
), plays as (
  select s.wallet, s.score, case s.game_type when 5 then 'ladder' when 0 then 'rhythm' else 'strike' end as game,
    1 + floor(extract(epoch from s.at-w.start_at)/86400)::int as d
  from window_info w join public.chain_scores s
    on w.start_at is not null and s.at >= w.start_at and s.at < w.end_at and s.at <= w.t
  join players p using(wallet)
  where s.at >= p.joined_at and s.game_type in (0,5,6) and s.score>0 and exists (
    select 1 from public.game_sessions r
    where r.wallet=s.wallet and r.used and r.computed_score=s.score
      and r.game=case s.game_type when 5 then 'ladder' when 0 then 'rhythm' else 'strike' end
      and r.started_at>=w.start_at and r.started_at>=p.joined_at
      and r.used_at>=r.started_at + interval '5 seconds' and r.used_at < w.end_at
      and r.used_at <= s.at + interval '1 second'
      and (lower(r.tx_hash)=lower(s.tx_hash) or (
        r.tx_hash is null and r.used_at >= s.at - interval '10 minutes'
        and floor(extract(epoch from r.used_at-w.start_at)/86400)
          = floor(extract(epoch from s.at-w.start_at)/86400)
      ))
  )
), daily as (
  select wallet,d,count(distinct game) as types,max(score) filter(where game=w.games[d]) as best
  from plays cross join window_info w group by wallet,d
), placed as (
  select *,rank() over(partition by d order by best desc nulls last) as pos,
    count(best) over(partition by d) as field_size from daily
), activity as (
  select wallet, array_agg(d order by d) as days,
    sum((case when best is not null then 50 else 0 end)
       +(case when types=3 then 15 else 0 end)
       +(case when best is not null and pos<=ceil(field_size/10.0) and (w.day_no>d or w.phase='ended') then 30 else 0 end))
       + case when count(*)>=7 then 100 else 0 end as points
  from placed cross join window_info w group by wallet
), variety as (
  select wallet,count(distinct game) as kinds from plays group by wallet
), milestones as (
  select p.inviter, count(*) as invited, count(a.wallet) as activated,
    count(*) filter(where v.kinds=3) as variety,
    count(*) filter(where cardinality(a.days)>=2) as returned,
    count(*) filter(where cardinality(a.days)>=5) as regular
  from players p left join activity a using(wallet) left join variety v using(wallet)
  where p.inviter is not null group by p.inviter
), totals as (
  select p.wallet, p.display_name, p.joined_at, p.inviter,
    coalesce(cardinality(a.days),0) as days_played,
    coalesce(a.points,0) as gp,
    coalesce(10*m.activated+5*m.variety+5*m.returned+10*m.regular,0) as ip,
    coalesce(m.invited,0) as invited, coalesce(m.activated,0) as activated,
    coalesce(m.variety,0) as variety, coalesce(m.returned,0) as returned, coalesce(m.regular,0) as regular
  from players p left join activity a using(wallet) left join milestones m on p.wallet=m.inviter
), by_day as (
  select d as day, count(distinct wallet)::int as players, count(*)::int as runs
  from plays group by d order by d
)
select jsonb_build_object(
  'phase', w.phase,
  'starts_at', w.start_at,
  'ends_at', w.end_at,
  'day', w.day_no,
  'entrants', (select count(*)::int from players),
  'invited_entrants', (select count(*) filter(where inviter is not null)::int from players),
  'direct_entrants', (select count(*) filter(where inviter is null)::int from players),
  'active_players', (select count(*)::int from activity),
  'qualifying_runs', (select count(*)::int from plays),
  'runs_today', (select count(*) filter(where d=w.day_no)::int from plays),
  'total_gameplay_points', (select coalesce(sum(gp),0)::int from totals),
  'total_invite_points', (select coalesce(sum(ip),0)::int from totals),
  'milestones', jsonb_build_object(
    'activated', (select coalesce(sum(activated),0)::int from milestones),
    'variety', (select coalesce(sum(variety),0)::int from milestones),
    'returned', (select coalesce(sum(returned),0)::int from milestones),
    'regular', (select coalesce(sum(regular),0)::int from milestones)
  ),
  'daily', coalesce((select jsonb_agg(jsonb_build_object('day',day,'players',players,'runs',runs) order by day) from by_day), '[]'::jsonb),
  'top_gameplay', coalesce((
    select jsonb_agg(jsonb_build_object('wallet',wallet,'username',display_name,'points',gp,'days',days_played,'joined_at',joined_at) order by gp desc, joined_at, wallet)
    from (select * from totals where gp>0 order by gp desc, joined_at, wallet limit 15) t
  ), '[]'::jsonb),
  'top_invites', coalesce((
    select jsonb_agg(jsonb_build_object('wallet',wallet,'username',display_name,'points',ip,'invited',invited,'activated',activated,'variety',variety,'returned',returned,'regular',regular) order by ip desc, invited desc, joined_at, wallet)
    from (select * from totals where invited>0 order by ip desc, invited desc, joined_at, wallet limit 15) t
  ), '[]'::jsonb)
) from window_info w;
$$;
revoke all on function public.admin_kickoff() from public,anon,authenticated;
grant execute on function public.admin_kickoff() to service_role;
commit;
