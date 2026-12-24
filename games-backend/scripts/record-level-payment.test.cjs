const test = require('node:test');
const assert = require('node:assert/strict');
const e = require('ethers');
const {verify} = require('./record-level-payment.cjs');
const treasury = '0x'+'ab'.repeat(20);
const wallet = '0x'+'cd'.repeat(20);
const row = {wallet_address:wallet, status:'pending', tx_hash:null, paid_at:null, reward_g:250, level_tier:5, created_at:new Date(1000).toISOString()};
const log = {address:'0x62B8B11039FcfE5aB0C56E502b1C372A3d2a9c7A', topics:[e.id('Transfer(address,address,uint256)'),e.zeroPadValue(treasury,32),e.zeroPadValue(wallet,32)],data:e.toBeHex(e.parseEther('250'),32)};
const receipt = {status:1,blockHash:'block',logs:[log]};
const block = {hash:'block',number:20,timestamp:2};
test('accept only a finalized treasury payment for this open request',()=>{
  verify(row,treasury,receipt,block,block);
  for (const change of [{reward_g:249},{wallet_address:treasury},{status:'paid'},{tx_hash:'used'}])
    assert.throws(()=>verify({...row,...change},treasury,receipt,block,block));
  for (const change of [{status:0},{blockHash:'other'},{logs:[]},{logs:[{...log,data:'0x01'}]},{logs:[{...log,address:wallet}]}])
    assert.throws(()=>verify(row,treasury,{...receipt,...change},block,block));
  assert.throws(()=>verify(row,wallet,receipt,block,block));
  assert.throws(()=>verify(row,treasury,receipt,block,{number:19}));
  assert.throws(()=>verify(row,treasury,receipt,{...block,timestamp:0},block));
});
