const e = require('ethers');
const assert = require('node:assert/strict');
const { verify, token } = require('./record-level-payment.cjs');
const { levelRewardTierFor } = require('../dist/modules/progression/claimStreak');
const abi = new e.Interface(['function transfer(address,uint256) returns (bool)', 'function balanceOf(address) view returns (uint256)']);

async function checked(query) {
  const { data, error } = await query;
  if (error) throw new Error('Treasury database operation failed');
  return data;
}

function store(db, cap) {
  const claims = () => db.from('level_reward_claims');
  return {
    next: () => checked(claims().select('*,level_payment_jobs!inner(signed_tx,tx_hash)')
      .eq('automatic',true).eq('status','pending').order('id').limit(1).maybeSingle()),
    reserve: (job,raw_tx,digest) => checked(db.rpc('reserve_level_tx',{job,raw_tx,digest,daily_cap:cap})),
    paid: (row,hash,time) => checked(claims().update({status:'paid',tx_hash:hash,paid_at:time})
      .match({id:row.id,automatic:true,status:'pending',wallet_address:row.wallet_address,
        reward_g:row.reward_g,identity_root:row.identity_root,level_tier:row.level_tier})
      .is('tx_hash',null).is('paid_at',null).select('id').single())
  };
}

async function tick(queue, rpc, signer, reserve) {
  const row = await queue.next();
  if (!row) return;
  const tier = levelRewardTierFor(Number(row.level_tier));
  assert(tier && tier.rewardG === Number(row.reward_g) && row.automatic && row.status === 'pending' && !row.tx_hash && !row.paid_at);
  const recipient = e.getAddress(row.wallet_address);
  assert(recipient !== e.ZeroAddress && recipient !== signer.address && e.isAddress(row.identity_root));
  assert.equal(BigInt(await rpc.send('eth_chainId',[])),42220n);
  const amount = e.parseEther(String(tier.rewardG));
  const data = abi.encodeFunctionData('transfer',[recipient,amount]);
  const jobs = row.level_payment_jobs;
  const job = Array.isArray(jobs) ? jobs[0] : jobs;
  assert(job && (!Array.isArray(jobs) || jobs.length === 1));
  let raw = job.signed_tx;
  if (!raw) {
    const balance = await rpc.call({to:token,data:abi.encodeFunctionData('balanceOf',[signer.address])});
    assert(BigInt(balance) >= reserve + amount);
    const result = await rpc.call({from:signer.address,to:token,data});
    assert(abi.decodeFunctionResult('transfer',result)[0]);
    // Use a bounded Celo gas quote. A first G$ transfer can exceed 200k gas.
    const estimate = await rpc.estimateGas({from:signer.address,to:token,data});
    const price = BigInt(await rpc.send('eth_gasPrice',[])) * 115n / 100n;
    const request = await signer.populateTransaction({to:token,data,chainId:42220,
      type:0,gasPrice:price,gasLimit:estimate * 12n / 10n});
    assert(price > 0n && request.gasLimit * price <= e.parseEther('0.1'));
    assert(await rpc.getBalance(signer.address) >= request.gasLimit * price);
    raw = await signer.signTransaction(request);
    // No broadcast until the exact bytes are durable. Only one replica wins.
    if (!await queue.reserve(row.id,raw,e.keccak256(raw))) return;
  }
  const tx = e.Transaction.from(raw);
  assert(tx.from === signer.address && tx.chainId === 42220n && tx.to?.toLowerCase() === token &&
    tx.value === 0n && tx.data === data && (!job.signed_tx || tx.hash === job.tx_hash));
  const receipt = await rpc.getTransactionReceipt(tx.hash);
  if (!receipt) {
    if (!await rpc.getTransaction(tx.hash)) await rpc.broadcastTransaction(raw);
    return;
  }
  assert.equal(receipt.hash,tx.hash);
  assert.equal(receipt.status,1);
  const finalized = await rpc.getBlock('finalized');
  if (finalized.number < receipt.blockNumber) return;
  const block = await rpc.getBlock(receipt.blockNumber);
  verify(row,signer.address,receipt,block,finalized);
  await queue.paid(row,tx.hash,new Date(block.timestamp*1000).toISOString());
}

function start(db, wallet) {
  const env = process.env;
  assert(env.CELO_RPC_URL && wallet);
  const rpc = new e.JsonRpcProvider(env.CELO_RPC_URL,42220);
  const signer = new e.Wallet(env.REWARD_TREASURY_KEY || env.ARENA_POOL_KEY,rpc);
  assert.equal(signer.address,e.getAddress(wallet));
  const cap = Number(env.LEVEL_REWARD_DAILY_CAP_G ?? 2000);
  const reserve = e.parseEther(env.REWARD_TREASURY_MIN_RESERVE_G || '0');
  assert(Number.isFinite(cap) && cap > 0 && reserve >= 0n);
  const queue = store(db,cap);
  async function run() {
    try { await tick(queue,rpc,signer,reserve); }
    catch { console.error('Level payment paused. Review oldest automatic pending claim and treasury configuration.'); }
    finally { setTimeout(run,10000).unref(); }
  }
  void run();
}
module.exports = {start,tick};
