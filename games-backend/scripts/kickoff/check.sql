-- Run with bash scripts/kickoff/check.sh in the disposable test cluster.
create role anon;
create role authenticated;
create role service_role bypassrls;
create table public.chain_mints(wallet text primary key,username text,token_id bigint,at timestamptz);
create table public.chain_scores(wallet text,game_type integer,score numeric,at timestamptz,tx_hash text);
create table public.game_sessions(wallet text,game text,computed_score integer,used boolean,started_at timestamptz,used_at timestamptz,tx_hash text);
grant select on public.chain_mints,public.chain_scores,public.game_sessions to service_role;
\ir ../../supabase-migrations/2027-01-01_kickoff.sql
\ir ../../supabase-migrations/2027-01-01_kickoff.sql

create function wallet(n int) returns text language sql as $$ select '0x'||lpad(to_hex(n),40,'0') $$;
do $$
begin
  assert not has_function_privilege('anon','kickoff_register(text,text,text)','execute');
  assert not has_function_privilege('authenticated','kickoff_view(text)','execute');
  assert not has_function_privilege('authenticated','admin_kickoff()','execute');
  assert not has_table_privilege('anon','kickoff_entries','select');
  assert not has_table_privilege('authenticated','kickoff_entries','insert');
  assert not has_table_privilege('service_role','kickoff_config','update');
  assert kickoff_view(null)->>'phase'='draft';
  assert kickoff_view(null)->>'day'='0';
  assert kickoff_register(wallet(1),null,md5('1'))='closed';
  update kickoff_config set starts_at=now()+interval '1 day';
  begin
    update kickoff_config set starts_at=now()+interval '1 hour';
    raise exception 'Unexpected reschedule' using errcode='22000';
  exception when raise_exception then null; end;
end; $$;
insert into chain_mints select wallet(i),'Player '||i,i,now()-interval '1 day' from generate_series(1,2) i;
set role service_role;
do $$
begin
  assert kickoff_view(wallet(1))->>'phase'='registration';
  assert kickoff_register(wallet(1),null,md5('1'))='ok';
  assert kickoff_register(wallet(1),null,md5('changed'))='ok';
  assert kickoff_register(wallet(2),md5('1'),md5('2'))='invalid_invite';
  assert kickoff_register(wallet(3),null,md5('3'))='mint_pending';
  assert kickoff_view(wallet(1))#>>'{me,code}'=md5('1');
  assert not (kickoff_view(null)::text like '%'||md5('1')||'%');
end; $$;
reset role;
insert into chain_mints select wallet(i),'Player '||i,i,clock_timestamp() from generate_series(3,15) i;
set role service_role;
do $$
begin
  assert kickoff_register(wallet(3),md5('bogus'),md5('3'))='invalid_invite';
  for i in 3..15 loop
    assert kickoff_register(wallet(i),md5('1'),md5(i::text))='ok';
  end loop;
  assert kickoff_view(wallet(1))#>>'{me,invited}'='13';
  assert kickoff_view(wallet(1))#>>'{me,invitePoints}'='0';
end; $$;
reset role;

\ir ../../supabase-migrations/2027-01-01_kickoff.sql
-- Advance fixtures to day nine. Only the test DB owner can do this.
alter table kickoff_config disable trigger kickoff_schedule;
update kickoff_config set starts_at=date_trunc('second', now())-interval '8 days 1 hour';
update chain_mints set at=at-interval '10 days';
update kickoff_entries set joined_at=joined_at-interval '10 days';
create function record_run(n int,d int,g int,pts int) returns void language plpgsql as $$
declare t timestamptz; tx text;
begin
  select starts_at+(d-1)*interval '24 hours'+interval '1 minute' into t from kickoff_config;
  tx:=md5(row(n,d,g,pts)::text);
  insert into chain_scores values(wallet(n),g,pts,t,tx);
  insert into game_sessions values(wallet(n),case g when 5 then 'ladder' when 0 then 'rhythm' when 6 then 'strike' else 'unknown' end,pts,true,t-interval '45 seconds',t,tx);
end; $$;
select record_run(1,1,5,99);
select record_run(1,1,5,99);
select record_run(1,1,0,1);
select record_run(1,1,6,1);
select record_run(1,9,6,80);
select record_run(1,3,2,333);
select record_run(1,4,5,0);
select record_run(1,0,5,589);
select record_run(1,10,5,589);
-- Unmatched or unsigned runs do not qualify.
insert into chain_scores values(wallet(1),5,220,now()-interval '3 days','unmatched');
insert into game_sessions values(wallet(1),'ladder',500,true,now()-interval '2 hours',now(),'unconfirmed');
select record_run(i,1,5,case i when 3 then 99 else 5 end) from generate_series(3,15) i;
select record_run(3,i,0,1) from generate_series(2,7) i;
select record_run(3,3,6,1);
-- Same-score transactions straddling the boundary cannot double count.
insert into chain_scores select wallet(4),0,88,starts_at+interval '24 hours 20 seconds','late' from kickoff_config;
insert into chain_scores select wallet(4),0,88,starts_at+interval '23 hours 59 minutes 56 seconds','ontime' from kickoff_config;
insert into game_sessions select wallet(4),'rhythm',88,true,starts_at+interval '23 hours 59 minutes',starts_at+interval '23 hours 59 minutes 55 seconds',null from kickoff_config;
-- A ticket created and consumed instantly is not a solo ranked run.
insert into chain_scores select wallet(4),6,99,starts_at+interval '50 hours','instant' from kickoff_config;
insert into game_sessions select wallet(4),'strike',99,true,starts_at+interval '50 hours',starts_at+interval '50 hours','instant' from kickoff_config;
set role service_role;
do $$
declare v jsonb:=kickoff_view(wallet(1)); z jsonb:=kickoff_view(wallet(3));
begin
  -- Registration stays open throughout the 9-day live window so players can keep inviting friends.
  assert kickoff_register(wallet(2),null,md5('2'))='ok';
  assert kickoff_view(wallet(4))#>>'{me,days}'='[1]';
  assert kickoff_view(wallet(4))#>>'{me,gamesToday}'='[]';
  assert v->>'phase'='live' and v->>'day'='9';
  assert v#>>'{me,gameplayPoints}'='145',v::text;
  assert v#>>'{me,days}'='[1, 9]';
  assert v#>>'{me,invitePoints}'='150';
  assert v#>>'{me,inviteRank}'='1';
  assert v#>>'{me,returned}'='1' and v#>>'{me,regular}'='1' and v#>>'{me,variety}'='1';
  assert jsonb_array_length(v#>'{me,friends}')=13;
  assert v#>'{me,friends,0}'='{"days":7,"games":3}'::jsonb;
  assert z#>'{me,friends}'='[]'::jsonb;
  assert z#>>'{me,gameplayPoints}'='420',z::text;
  assert z#>>'{me,gameplayRank}'='1';
  assert z#>>'{me,inviteRank}' is null;
  assert kickoff_view(null)->>'me' is null;
  assert kickoff_view(null)::text not like '%0x%';
end; $$;
reset role;
update kickoff_config set starts_at=starts_at-interval '1 day';
update kickoff_entries set joined_at=joined_at-interval '1 day';
update game_sessions set started_at=started_at-interval '1 day',used_at=used_at-interval '1 day';
update chain_scores set at=at-interval '1 day';
do $$
declare ak jsonb;
begin
  assert kickoff_view(null)->>'phase'='ended';
  assert kickoff_register(wallet(99),null,md5('99'))='closed';
  assert kickoff_view(wallet(1))#>>'{me,gameplayPoints}'='175';
  ak := admin_kickoff();
  assert ak->>'phase'='ended';
  assert (ak->>'entrants')::int = 15;
  assert (ak->>'invited_entrants')::int = 13;
  assert (ak->>'total_invite_points')::int = 150;
end; $$;

-- Uncapped invite board. Duplicate scores cannot earn milestones twice.
begin;
insert into chain_mints select wallet(i),'Player '||i,i,starts_at-interval '1 day'
  from kickoff_config, generate_series(101,151) i;
insert into kickoff_entries(wallet,code,inviter,joined_at)
  select wallet(i),md5(i::text),case when i>101 then wallet(101) end,starts_at-interval '1 hour'
  from kickoff_config,generate_series(101,151) i;
select count(record_run(i,d,g,10)) from generate_series(102,151) i,generate_series(1,5) d,unnest(array[0,5,6,6]) g;
set local role service_role;
do $$
declare m jsonb:=kickoff_view(wallet(101))->'me';
begin
  assert m->>'invitePoints'='1500';
  assert m->>'gameplayPoints'='0';
  assert jsonb_array_length(m->'friends')=50;
  assert not exists(select 1 from jsonb_array_elements(m->'friends') f where f <> '{"days":5,"games":3}'::jsonb);
  assert kickoff_view(wallet(102))#>>'{me,invitePoints}'='0';
  assert not (kickoff_view(null)::text like '%"friends"%');
end; $$;
rollback;
