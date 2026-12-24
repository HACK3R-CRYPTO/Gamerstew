-- Apply after level_reward_receipts and deploying the service-role writer.
begin;
revoke insert, update, delete, truncate on public.level_reward_claims from public, anon, authenticated;
revoke insert (wallet_address, identity_root, level_tier, reward_g, status)
  on public.level_reward_claims from public, anon, authenticated;
grant select, insert, update on public.level_reward_claims to service_role;
grant usage on sequence public.level_reward_claims_id_seq to service_role;
alter table public.level_reward_claims add column automatic boolean not null default false;
create table public.level_payment_jobs (
  claim_id bigint primary key references public.level_reward_claims(id),
  reserved_at timestamptz,
  signed_tx text,
  tx_hash text unique,
  check ((signed_tx is null) = (tx_hash is null))
);
alter table public.level_payment_jobs enable row level security;
revoke all on public.level_payment_jobs from public, anon, authenticated;
grant select, insert, update on public.level_payment_jobs to service_role;

create function public.queue_level_payment() returns trigger language plpgsql
set search_path = '' as $$
begin
  if new.automatic then
    if tg_op = 'INSERT' or not old.automatic then
      if new.status <> 'pending' or new.tx_hash is not null or new.paid_at is not null then
        raise exception 'Expected unpaid reward';
      end if;
      insert into public.level_payment_jobs(claim_id) values(new.id);
    elsif new.status = 'paid' and not exists (
      select 1 from public.level_payment_jobs where claim_id=new.id and tx_hash=new.tx_hash
    ) then raise exception 'Wrong payment receipt';
    end if;
  elsif tg_op = 'UPDATE' and old.automatic then
    raise exception 'Cannot switch an automatic payment to manual';
  end if;
  return new;
end $$;
create trigger queue_level_payment after insert or update on public.level_reward_claims
  for each row execute function public.queue_level_payment();
-- Serialize the spend limit across replicas, including retries across midnight.
create function public.reserve_level_tx(job bigint, raw_tx text, digest text, daily_cap numeric)
returns boolean language plpgsql set search_path = '' as $$
declare spent numeric; amount numeric;
begin
  perform pg_advisory_xact_lock(82220445);
  select sum(c.reward_g) into spent from public.level_payment_jobs j
    join public.level_reward_claims c on c.id=j.claim_id
    where j.reserved_at >= date_trunc('day',now(),'UTC');
  select reward_g into amount from public.level_reward_claims
    where id=job and automatic and status='pending' and tx_hash is null for update;
  if amount is null or coalesce(spent,0)+amount > daily_cap then return false; end if;
  update public.level_payment_jobs set reserved_at=now(),signed_tx=raw_tx,tx_hash=digest
    where claim_id=job and signed_tx is null;
  return found;
end $$;
revoke all on function public.reserve_level_tx(bigint,text,text,numeric) from public, anon, authenticated;
grant execute on function public.reserve_level_tx(bigint,text,text,numeric) to service_role;
commit;
