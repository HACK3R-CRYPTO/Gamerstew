import assert from 'node:assert';
import test from 'node:test';
import { draft, kickoff, publicBoard } from './routes';

const W1 = '0x1111111111111111111111111111111111111111';
const INV = 'a'.repeat(32);

function fakeDeps(opts: {
  phase?: 'draft' | 'registration' | 'live' | 'ended';
  registered?: boolean;
  identity?: { verified: boolean; self: boolean; root: string | null };
  registerResult?: string;
  rpcErrorCode?: string;
}) {
  const calls: { name: string; params: Record<string, unknown> }[] = [];
  let isRegistered = !!opts.registered;
  const db = {
    async rpc(name: string, params: Record<string, unknown>) {
      calls.push({ name, params });
      if (opts.rpcErrorCode) return { data: null, error: { code: opts.rpcErrorCode } };
      if (name === 'kickoff_view') {
        return {
          data: {
            ...draft,
            phase: opts.phase ?? 'registration',
            me: params.viewer
              ? {
                  registered: isRegistered,
                  name: 'Player 1',
                  code: isRegistered ? 'b'.repeat(32) : null,
                  gameplayPoints: 0,
                  invitePoints: 0,
                  gameplayRank: null,
                  inviteRank: null,
                  days: [],
                  gamesToday: [],
                  invited: 0,
                  activated: 0,
                  variety: 0,
                  returned: 0,
                  regular: 0,
                }
              : null,
          },
          error: null,
        };
      }
      if (name === 'kickoff_register') {
        const res = opts.registerResult ?? 'ok';
        if (res === 'ok') isRegistered = true;
        return { data: res, error: null };
      }
      return { data: null, error: { code: 'UNKNOWN' } };
    },
  };
  const identity = async () => opts.identity ?? { verified: true, self: true, root: null };
  return { deps: { db, identity }, calls };
}

test('kickoff public preview degrades cleanly to draft before SQL migration (PGRST202)', async () => {
  const { deps } = fakeDeps({ rpcErrorCode: 'PGRST202' });
  const r = await kickoff(deps, 'public', {});
  assert.strictEqual(r.status, 200);
  assert.strictEqual((r.body as { phase: string }).phase, 'draft');
});

test('kickoff allows registration during both registration AND live phases, blocks draft and ended', async () => {
  for (const phase of ['registration', 'live'] as const) {
    const { deps, calls } = fakeDeps({ phase });
    const r = await kickoff(deps, 'register', { wallet: W1, referrer: INV });
    assert.strictEqual(r.status, 200, `phase=${phase} should allow register`);
    assert.ok(calls.some((c) => c.name === 'kickoff_register' && c.params.invitation === INV));
  }
  for (const phase of ['draft', 'ended'] as const) {
    const { deps } = fakeDeps({ phase });
    const r = await kickoff(deps, 'register', { wallet: W1 });
    assert.strictEqual(r.status, 409, `phase=${phase} should close register`);
    assert.strictEqual((r.body as { code: string }).code, 'closed');
  }
});

test('kickoff blocks unverified and linked sub-wallets (one verified human per person)', async () => {
  const unverified = await kickoff(fakeDeps({ phase: 'live', identity: { verified: false, self: false, root: null } }).deps, 'register', { wallet: W1 });
  assert.strictEqual(unverified.status, 403);
  assert.strictEqual((unverified.body as { code: string }).code, 'verification_required');

  const linked = await kickoff(fakeDeps({ phase: 'live', identity: { verified: true, self: true, root: '0x2222222222222222222222222222222222222222' } }).deps, 'register', { wallet: W1 });
  assert.strictEqual(linked.status, 403);
  assert.strictEqual((linked.body as { code: string }).code, 'verification_required');
});

test('kickoff rejects malformed invite codes and propagates invalid_invite / mint_pending', async () => {
  const badCode = await kickoff(fakeDeps({ phase: 'live' }).deps, 'register', { wallet: W1, referrer: 'not-a-32-hex-code' });
  assert.strictEqual(badCode.status, 409);
  assert.strictEqual((badCode.body as { code: string }).code, 'invalid_invite');

  const pending = await kickoff(fakeDeps({ phase: 'live', registerResult: 'mint_pending' }).deps, 'register', { wallet: W1 });
  assert.strictEqual(pending.status, 409);
  assert.strictEqual((pending.body as { code: string }).code, 'mint_pending');
});


test('1000 simultaneous public reads share one query, expire, and never share private data', async () => {
  const { deps, calls } = fakeDeps({phase:'live', registered:true});
  let clock = 0;
  const get = publicBoard(deps, () => clock);
  const results = await Promise.all(Array.from({length:1000}, () => get()));
  assert.equal(calls.length,1);
  assert.ok(results.every(r => r.status === 200 && 'me' in r.body && r.body.me === null));
  const personal = await kickoff(deps,'view',{wallet:W1});
  assert.ok('me' in personal.body && personal.body.me);
  assert.deepEqual(await get(),results[0]);
  assert.equal(calls.length,2);
  clock = 5001;
  await get();
  assert.equal(calls.length,3);
});
test('failed board reads can immediately retry', async () => {
  const { deps, calls } = fakeDeps({rpcErrorCode:'500'});
  const get = publicBoard(deps);
  assert.equal((await get()).status,503);
  await get();
  assert.equal(calls.length,2);
});
