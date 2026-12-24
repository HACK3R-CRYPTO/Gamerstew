const test = require('node:test');
const assert = require('node:assert/strict');
const e = require('ethers');
const {tick} = require('../scripts/level-treasury.cjs');
const {token} = require('../scripts/record-level-payment.cjs');

function setup() {
  const signer = e.Wallet.createRandom();
  signer.populateTransaction = async tx => ({...tx, nonce:3});
  const job = {signed_tx:null,tx_hash:null};
  const row = {id:1,automatic:true,status:'pending',tx_hash:null,paid_at:null,level_tier:5,reward_g:250,
    wallet_address:e.Wallet.createRandom().address,identity_root:signer.address,created_at:new Date(1000).toISOString(),level_payment_jobs:job};
  const sent = [], paid = [];
  const queue = {
    next:async()=>structuredClone(row),
    reserve:async(id,raw,hash)=>{
      if(job.signed_tx) return false;
      Object.assign(job,{signed_tx:raw,tx_hash:hash});
      return true;
    },
    paid:async(...args)=>paid.push(args)
  };
  const rpc = {
    send:async method=> method === 'eth_gasPrice' ? 202500000000n : '0xa4ec',
    estimateGas:async()=>215501n,
    call:async tx=>e.toBeHex(tx.from ? 1n : e.parseEther('300'),32),
    getBalance:async()=>e.parseEther('1'),
    getTransactionReceipt:async()=>null,
    getTransaction:async()=>null,
    getBlock:async()=>({number:2,timestamp:2,hash:'abc'}),
    broadcastTransaction:async raw=>{assert.equal(raw,job.signed_tx);sent.push(raw);}
  };
  return {row,job,signer,queue,rpc,sent,paid,run:(reserve=0n)=>tick(queue,rpc,signer,reserve)};
}
test('two replicas reserve once, lost broadcasts retry identical bytes and wait for finality',async()=>{
  const {row,job,signer,rpc,sent,paid,run}=setup();
  await Promise.all([run(),run()]);
  assert.equal(sent.length,1);
  await run();
  assert.equal(sent[0],sent[1]);
  assert.equal(paid.length,0);
  const tx=e.Transaction.from(sent[0]);
  assert.equal(tx.from,signer.address);
  assert.equal(tx.hash,job.tx_hash);
  const receipt={status:1,hash:tx.hash,blockNumber:3,blockHash:'abc',logs:[{address:token,
    topics:[e.id('Transfer(address,address,uint256)'),e.zeroPadValue(signer.address,32),e.zeroPadValue(row.wallet_address,32)],
    data:e.toBeHex(e.parseEther('250'),32)}]};
  rpc.getTransactionReceipt=async()=>receipt;
  await run();
  assert.equal(paid.length,0);
  rpc.getBlock=async()=>({number:3,timestamp:2,hash:'abc'});
  receipt.status=0;
  await assert.rejects(run());
  assert.equal(paid.length,0);
  receipt.status=1;
  await run();
  assert.equal(paid[0][1],tx.hash);
});
test('reject untrusted, over-budget, wrong-chain and unfunded requests before broadcast',async()=>{
  const {run,row,rpc,sent,queue}=setup();
  row.automatic=false;
  await assert.rejects(run());
  row.automatic=true;
  row.reward_g=999;
  await assert.rejects(run());
  row.reward_g=250;
  await assert.rejects(run(e.parseEther('51')));
  rpc.estimateGas=async()=>1000000n;
  await assert.rejects(run());
  rpc.estimateGas=async()=>215501n;
  queue.reserve=async()=>false;
  await run();
  rpc.getBalance=async()=>0n;
  await assert.rejects(run());
  rpc.send=async()=>1;
  await assert.rejects(run());
  assert.equal(sent.length,0);
});
