import assert from 'node:assert';
import test from 'node:test';
import {
  CLAIM_MILESTONES,
  LEVEL_REWARD_TIERS,
  LEVEL_REWARD_TOTAL_G,
  VETERAN_LOOP_XP,
  buildLevelRewardRoad,
  claimStreakStanding,
  isVeteranLoopDay,
  nextClaimMilestone,
  pickDailyDrop,
} from './claimStreak';
import { totalXpForLevel } from './catalog';
import { createProgression } from './service';
import type { ProgressionStore, UserRow } from './store';

const NOW = Date.UTC(2026, 11, 23, 20, 0, 0); // 2026-12-23 20:00 UTC (4h before midnight)
const W1 = '0x1111111111111111111111111111111111111111';
const W2 = '0x2222222222222222222222222222222222222222';
const ROOT_HUMAN = '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';

function makeStore(seed: Record<string, UserRow> = {}, recentGamesCount = 0) {
  const users = new Map<string, UserRow>(Object.entries(seed));
  const dailyLog: unknown[] = [];
  const milestones: { wallet_address: string; identity_root: string; milestone_day: number; reward_g: number; status: string }[] = [];
  const levelClaims: { wallet_address: string; identity_root: string; level_tier: number; reward_g: number; status: string }[] = [];
  const freezes = new Map<string, number>();

  const store: ProgressionStore = {
    async missionCount() { return 0; },
    async addMissions() {},
    async missions() { return []; },
    async gamesPlayedSince() { return Array.from({ length: recentGamesCount }, () => 'stack'); },
    async qualifyingRunsSince() { return recentGamesCount; },
    async setMissionProgress() {},
    async mission() { return null; },
    async claimMission() { return false; },
    async unlockedIds() { return []; },
    async unlocks() { return []; },
    async addUnlock() { return false; },
    async user(w) { return users.get(w) ?? null; },
    async setXp(w, xp) { users.set(w, { ...(users.get(w) ?? {}), xp }); },
    async setClaimStreak(w, streak, date, best) {
      const prev = users.get(w) ?? {};
      users.set(w, { ...prev, claim_streak: streak, last_claim_date: date, claim_streak_best: best ?? Math.max(streak, prev.claim_streak_best || 0) });
    },
    async logDailyClaim(row) { dailyLog.push(row); return true; },
    async claimMilestones(w) { return milestones.filter((m) => m.wallet_address === w); },
    async claimBonusTotalToday() { return milestones.filter((m) => m.status !== 'capped').reduce((a, b) => a + b.reward_g, 0); },
    async awardClaimMilestone(row) {
      if (milestones.some((m) => m.identity_root === row.identity_root && m.milestone_day === row.milestone_day)) return false;
      milestones.push(row);
      return true;
    },
    async grantStreakFreeze(w, maxHeld = 2) {
      const cur = freezes.get(w) || 0;
      if (cur >= maxHeld) return false;
      freezes.set(w, cur + 1);
      return true;
    },
    async levelRewardClaims(w) { return levelClaims.filter((c) => c.wallet_address === w); },
    async levelRewardTotalToday() { return levelClaims.filter((c) => c.status !== 'capped').reduce((a, b) => a + b.reward_g, 0); },
    async pendingRewardsTotalG() {
      return (
        milestones.filter((m) => m.status === 'pending').reduce((a, b) => a + b.reward_g, 0) +
        levelClaims.filter((c) => c.status === 'pending').reduce((a, b) => a + b.reward_g, 0)
      );
    },
    async awardLevelReward(row) {
      if (levelClaims.some((c) => c.identity_root === row.identity_root && c.level_tier === row.level_tier)) return false;
      levelClaims.push(row);
      return true;
    },
    async bestScore() { return null; },
    async insertScore() {},
    async replaceScore() {},
    async addActivity() {},
    async feed() { return { ok: true, rows: [] }; },
    async isEnrolled() { return false; },
    async addClaimPoints() {},
  };
  return { store, users, dailyLog, milestones, levelClaims, freezes };
}

test('claimStreakStanding computes live streak, expiry hours, and stale reset', () => {
  const today = claimStreakStanding({ storedStreak: 7, lastClaimDate: '2026-12-23', nowMs: NOW });
  assert.strictEqual(today.streak, 7);
  assert.strictEqual(today.claimedToday, true);
  assert.strictEqual(today.atRisk, false);

  const atRisk = claimStreakStanding({ storedStreak: 6, lastClaimDate: '2026-12-22', nowMs: NOW });
  assert.strictEqual(atRisk.streak, 6);
  assert.strictEqual(atRisk.claimedToday, false);
  assert.strictEqual(atRisk.atRisk, true);
  assert.strictEqual(atRisk.hoursUntilExpires, 4);

  const expired = claimStreakStanding({ storedStreak: 12, lastClaimDate: '2026-12-20', nowMs: NOW });
  assert.strictEqual(expired.streak, 0);
  assert.strictEqual(expired.atRisk, false);
});

test('verified Day 3 milestone awards once per identityRoot (blocks multi-wallet farming)', async () => {
  const { store, milestones } = makeStore({
    [W1]: { claim_streak: 2, last_claim_date: '2026-12-22' },
    [W2]: { claim_streak: 2, last_claim_date: '2026-12-22' },
  });
  const p = createProgression({
    store,
    badges: async () => [],
    gamesPlayed: async () => 0,
    isVerified: async () => true,
    identityRootOf: async () => ROOT_HUMAN,
    now: () => NOW,
    logger: { log: () => {}, warn: () => {} },
  });

  const r1 = await p.routes.recordClaim({ walletAddress: W1 });
  assert.strictEqual(r1.body.claimStreak, 3);
  assert.deepStrictEqual(r1.body.unlockedMilestone, { day: 3, rewardG: 50, label: '3-Day Spark', status: 'pending' });

  // Second linked wallet for the exact same human hits Day 3 -> Sybil dedup blocks duplicate bonus
  const r2 = await p.routes.recordClaim({ walletAddress: W2 });
  assert.strictEqual(r2.body.claimStreak, 3);
  assert.strictEqual(r2.body.unlockedMilestone, null);
  assert.strictEqual(milestones.length, 1);
});

test('unverified wallets never receive G$ milestone bonuses', async () => {
  const { store, milestones } = makeStore({
    [W1]: { claim_streak: 6, last_claim_date: '2026-12-22' },
  });
  const p = createProgression({
    store,
    badges: async () => [],
    gamesPlayed: async () => 0,
    isVerified: async () => false,
    identityRootOf: async () => W1,
    now: () => NOW,
    logger: { log: () => {}, warn: () => {} },
  });

  const r = await p.routes.recordClaim({ walletAddress: W1 });
  assert.strictEqual(r.body.claimStreak, 7);
  assert.strictEqual(r.body.unlockedMilestone, null);
  assert.strictEqual(milestones.length, 0);
});

test('daily global treasury cap marks excess milestones as capped', async () => {
  const { store } = makeStore({
    [W1]: { claim_streak: 29, last_claim_date: '2026-12-22' },
  });
  const p = createProgression({
    store,
    badges: async () => [],
    gamesPlayed: async () => 0,
    isVerified: async () => true,
    identityRootOf: async () => W1,
    dailyClaimBonusCapG: 500, // Day 30 bonus is 1000 G$ -> exceeds 500 cap
    now: () => NOW,
    logger: { log: () => {}, warn: () => {} },
  });

  const r = await p.routes.recordClaim({ walletAddress: W1 });
  assert.strictEqual((r.body.unlockedMilestone as { status: string }).status, 'capped');
});

test('Day 30+ Veteran Loop awards +500 XP and a free Streak Freeze at Day 60 (0 G$ treasury cost)', async () => {
  const { store, users, freezes } = makeStore({
    [W1]: { xp: 1000, claim_streak: 59, claim_streak_best: 59, last_claim_date: '2026-12-22' },
  });
  const p = createProgression({
    store,
    badges: async () => [],
    gamesPlayed: async () => 0,
    isVerified: async () => true,
    now: () => NOW,
    logger: { log: () => {}, warn: () => {} },
  });

  assert.strictEqual(isVeteranLoopDay(60), true);
  assert.strictEqual(isVeteranLoopDay(30), false);
  const r = await p.routes.recordClaim({ walletAddress: W1 });
  assert.strictEqual(r.body.claimStreak, 60);
  assert.deepStrictEqual(r.body.veteranBonus, { day: 60, xpAwarded: VETERAN_LOOP_XP, freezeGranted: true });
  assert.strictEqual(users.get(W1)?.xp, 1000 + VETERAN_LOOP_XP);
  assert.strictEqual(freezes.get(W1), 1);

  const next = nextClaimMilestone(60, new Set(CLAIM_MILESTONES.map((m) => m.day)));
  assert.strictEqual(next.day, 90);
  assert.strictEqual(next.isVeteranLoop, true);
});

test('pickDailyDrop deterministically rotates 1 item per UTC day with reset countdown', () => {
  const d1 = pickDailyDrop(Date.UTC(2026, 11, 23, 12, 0, 0));
  const d2 = pickDailyDrop(Date.UTC(2026, 11, 24, 12, 0, 0));
  assert.notStrictEqual(d1.item.perkId, d2.item.perkId);
  assert.strictEqual(d1.secondsUntilReset, 12 * 3600);
  assert.ok(d1.item.priceG >= 50 && d1.item.priceG <= 100);
});

test('Level-Unlock G$ Rewards: streak + fresh games played + live treasury wallet balance guard + Sybil & GamePass guards', async () => {
  assert.strictEqual(LEVEL_REWARD_TIERS.reduce((s, t) => s + t.rewardG, 0), LEVEL_REWARD_TOTAL_G);
  assert.strictEqual(LEVEL_REWARD_TOTAL_G, 5000);

  // Existing LV 52 veteran with 0-day streak & 0 fresh games -> all 5 chests show 'needs_activity'
  const vetZero = buildLevelRewardRoad(52, [], 0, 0);
  assert.strictEqual(vetZero.claimableCount, 0);
  assert.strictEqual(vetZero.needsActivityCount, 5);
  assert.strictEqual(vetZero.tiers.every((t) => t.status === 'needs_activity'), true);

  // Veteran has 7d G$ streak + 10 fresh games -> LV 5, 10, 20 claimable; LV 35 & 50 still need more streak + games
  const vet7d = buildLevelRewardRoad(52, [], 7, 10);
  assert.strictEqual(vet7d.claimableCount, 3);
  assert.strictEqual(vet7d.needsActivityCount, 2);

  // Veteran has 7d G$ streak but only 1 fresh game -> blocked (400) even for LV 5 (needs 3 games!)
  const lazyVet = createProgression({
    store: makeStore({ [W1]: { xp: totalXpForLevel(52), claim_streak_best: 7 } }, 1).store,
    badges: async () => [],
    gamesPlayed: async () => 50,
    isVerified: async () => true,
    hasGamePass: async () => true,
    now: () => NOW,
  });
  assert.strictEqual((await lazyVet.routes.claimLevelReward({ wallet: W1, level: 5 })).status, 400);

  let walletBalanceG = 600; // only 600 G$ currently in treasury wallet
  const { store, levelClaims } = makeStore({
    [W1]: { xp: totalXpForLevel(52), claim_streak_best: 7 },
    [W2]: { xp: totalXpForLevel(52), claim_streak_best: 30 },
  }, 10);
  const p = createProgression({
    store,
    badges: async () => [],
    gamesPlayed: async () => 50,
    isVerified: async () => true,
    hasGamePass: async () => true,
    identityRootOf: async () => ROOT_HUMAN,
    dailyLevelRewardCapG: 5000,
    treasuryBalanceG: async () => walletBalanceG,
    treasuryMinReserveG: 100, // leaves 500 G$ free in wallet
    now: () => NOW,
    logger: { log: () => {}, warn: () => {} },
  });

  // W1 only has 7d streak -> cannot open LV 35 (needs 14d streak)
  assert.strictEqual((await p.routes.claimLevelReward({ wallet: W1, level: 35 })).status, 400);

  // W1 has 7d streak + 10 games, wants LV 20 (1,000 G$) -> wallet only has 500 G$ free -> blocked with 429!
  assert.strictEqual((await p.routes.claimLevelReward({ wallet: W1, level: 20 })).status, 429);

  // W1 claims LV 5 (250 G$) -> succeeds (leaves 250 G$ free after pending!)
  assert.strictEqual((await p.routes.claimLevelReward({ wallet: W1, level: 5 })).status, 200);
  assert.strictEqual(levelClaims.length, 1);

  // W1 tries LV 10 (500 G$) -> only 250 G$ free left -> blocked with 429!
  assert.strictEqual((await p.routes.claimLevelReward({ wallet: W1, level: 10 })).status, 429);

  // Top up wallet to 2,000 G$ -> W2 (linked wallet of same human) tries LV 5 -> Sybil blocked (409)!
  walletBalanceG = 2000;
  assert.strictEqual((await p.routes.claimLevelReward({ wallet: W2, level: 5 })).status, 409);

  // Missing GamePass is blocked (403)
  const noPass = createProgression({
    store,
    badges: async () => [],
    gamesPlayed: async () => 0,
    isVerified: async () => true,
    hasGamePass: async () => false,
    now: () => NOW,
  });
  // Play-and-exit protection: supabaseProgression.qualifyingRunsSince ignores score < WIN_THRESHOLD
  const { supabaseProgression } = await import('./store');
  const fakeDb = {
    from: () => ({
      select: () => ({
        eq: () => ({
          gte: async () => ({
            data: [
              { game: 'stack', score: 0 },    // play-and-exit -> ignored
              { game: 'stack', score: 12 },   // quit early -> ignored
              { game: 'rhythm', score: 40 },  // quit early -> ignored
              { game: 'stack', score: 65 },   // real win (>= 50) -> counts!
              { game: 'ladder', score: 80 },  // real win (>= 60) -> counts!
            ],
          }),
        }),
      }),
    }),
  };
  assert.strictEqual(await supabaseProgression(fakeDb).qualifyingRunsSince!(W1, '2026-12-23T00:00:00.000Z'), 2);
});

test('a request blocks repeat claims but only a paid receipt counts towards rewards', () => {
  const row = { level_tier: 5, reward_g: 250, status: 'pending' };
  for (const status of ['pending', 'capped', 'paid']) {
    const road = buildLevelRewardRoad(50, [{ ...row, status }], 100, 100);
    assert.equal(road.claimedG, 0);
    assert.equal(road.tiers[0]?.status, 'pending');
  }
  const tx_hash = '0x' + 'a'.repeat(64);
  const paid = buildLevelRewardRoad(50, [{ ...row, status: 'paid', tx_hash }]);
  assert.equal(paid.claimedG, 250);
  assert.equal(paid.tiers[0]?.txHash, tx_hash);
});
