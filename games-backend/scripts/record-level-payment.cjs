// Run npm run build and apply 2026-12-24_level_reward_receipts.sql first.
// For an independently approved and completed treasury transfer, run
// node scripts/record-level-payment.cjs CLAIM_ID TX_HASH
// Check the match, then repeat with --record. Never signs or broadcasts.
const assert = require('node:assert/strict');
const e = require('ethers');
const { levelRewardTierFor } = require('../dist/modules/progression/claimStreak');
const token = '0x62b8b11039fcfe5ab0c56e502b1c372a3d2a9c7a';

function verify(row, treasury, receipt, block, finalized) {
  const tier = levelRewardTierFor(Number(row.level_tier));
  assert(tier && tier.rewardG === Number(row.reward_g), 'Tier amount mismatch');
  assert(row.status === 'pending' && row.tx_hash === null && row.paid_at === null, 'Request already processed');
  assert(receipt.status === 1 && block.hash === receipt.blockHash && finalized.number >= block.number, 'Transfer must be successful and finalized');
  assert(block.timestamp * 1000 >= Date.parse(row.created_at), 'Transfer predates request');
  const topics = [e.id('Transfer(address,address,uint256)'), treasury, row.wallet_address]
    .map(value => e.zeroPadValue(value, 32).toLowerCase());
  assert(receipt.logs.some(log => log.address.toLowerCase() === token &&
    log.topics.length === 3 && topics.every((t,i) => log.topics[i].toLowerCase() === t) &&
    BigInt(log.data) === e.parseUnits(String(tier.rewardG), 18)), 'No matching G$ transfer');
}

async function main() {
  require('dotenv').config({quiet:true});
  const [id, hash, flag, ...extra] = process.argv.slice(2);
  assert(/^[1-9]\d*$/.test(id) && e.isHexString(hash,32) && (!flag || flag === '--record') && !extra.length,
    'Usage: node scripts/record-level-payment.cjs CLAIM_ID TX_HASH [--record]');
  const env = process.env;
  const key = flag ? env.SUPABASE_SERVICE_ROLE_KEY : env.SUPABASE_ANON_KEY;
  assert(key && env.CELO_RPC_URL, 'Missing database key or Celo RPC URL');
  const db = require('@supabase/supabase-js').createClient(env.SUPABASE_URL, key);
  const table = () => db.from('level_reward_claims');
  const {data: row, error} = await table().select('*').eq('id',id).single();
  assert(!error && row, 'Cannot load request');
  assert(!row.automatic, 'Automatic payment managed by treasury worker');
  const rpc = new e.JsonRpcProvider(env.CELO_RPC_URL);
  try {
    assert.equal((await rpc.getNetwork()).chainId, 42220n);
    const receipt = await rpc.getTransactionReceipt(hash);
    assert(receipt && receipt.hash.toLowerCase() === hash.toLowerCase(), 'Receipt unavailable');
    const block = await rpc.getBlock(receipt.blockNumber);
    verify(row, (env.REWARD_TREASURY_WALLET || env.ARENA_POOL_WALLET || env.POOL_WALLET).trim(),
      receipt, block, await rpc.getBlock('finalized'));
    console.log('Matched request', id, row.reward_g, 'G$', hash);
    if (!flag) return console.log('Dry run. No changes.');
    const result = await table().update({status:'paid', tx_hash:hash.toLowerCase(),
      paid_at:new Date(block.timestamp * 1000).toISOString()})
      .match({id, status:'pending', wallet_address:row.wallet_address, level_tier:row.level_tier,
        reward_g:row.reward_g, created_at:row.created_at, identity_root:row.identity_root})
      .is('tx_hash',null).is('paid_at',null).select('id').single();
    assert(!result.error && result.data, 'Cannot confirm update. Check request and transaction for reuse.');
    console.log('Recorded payment for request', id);
  } finally { rpc.destroy(); }
}
module.exports = {verify, token};
if (require.main === module) main().catch(err => {console.error(err.code === 'ERR_ASSERTION' ? err.message : 'Payment verification failed'); process.exitCode=1;});
