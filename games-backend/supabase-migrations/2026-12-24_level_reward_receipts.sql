-- One treasury payment per request. Apply before using record-level-payment.cjs.
begin;
create unique index if not exists level_reward_receipt_unique
  on public.level_reward_claims (lower(tx_hash)) where tx_hash is not null;
revoke update, delete on public.level_reward_claims from public, anon, authenticated;
-- The legacy backend inserts pending requests using the anon role.
revoke insert on public.level_reward_claims from public, anon, authenticated;
grant insert (wallet_address, identity_root, level_tier, reward_g, status)
  on public.level_reward_claims to anon, authenticated;
alter table public.level_reward_claims add constraint level_paid_receipt_required
  check (status <> 'paid' or (paid_at is not null and tx_hash is not null and tx_hash ~ '^0x[0-9a-fA-F]{64}$')) not valid;
commit;
