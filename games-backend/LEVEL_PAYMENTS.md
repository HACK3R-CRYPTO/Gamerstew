# Level reward settlement

Automatic payments are disabled by default. Only enable after treasury approval.

1. Build and deploy the backend with a server-only SUPABASE_SERVICE_ROLE_KEY, LEVEL_AUTO_PAY=false and the existing treasury configuration. Check that the new service writer is running on every replica.
2. Apply 2026-12-24_level_reward_receipts.sql followed by 2026-12-25_level_treasury.sql. The second removes anonymous claim writes. Keep the service writer deployed even when pausing payments.
3. Check CELO_RPC_URL on Celo mainnet, treasury G$ and native CELO for gas. The worker uses ARENA_POOL_WALLET and ARENA_POOL_KEY unless overridden with REWARD_TREASURY_WALLET and REWARD_TREASURY_KEY. Keep keys in server secrets. Coordinate other pool payouts to avoid competing for the same nonce. Set LEVEL_REWARD_DAILY_CAP_G (default 2000) and REWARD_TREASURY_MIN_RESERVE_G (default 0) before activation.
4. Enable LEVEL_AUTO_PAY=true and restart. The oldest automatic pending claim runs first. Monitor pending age, worker errors and confirmed transfers. Each new signed transaction counts toward the UTC reservation cap. A delayed transaction may settle on another day. The worker refuses a maximum gas cost above 0.05 CELO per transaction.
5. Previously requested rewards remain manual. Independently verify eligibility, recipient, approval and any previous transfers before enrolling a specific unpaid request by setting automatic=true on that single pending row as service role. If already sent, use scripts/record-level-payment.cjs instead.

For issues, disable LEVEL_AUTO_PAY and restart all replicas. This stops new broadcasts but cannot cancel transactions already submitted. Inspect the oldest job hash and treasury nonce. A reverted or replaced transaction blocks the queue for manual reconciliation. Never clear a job, share signed_tx, or send a replacement without reviewing chain history.
