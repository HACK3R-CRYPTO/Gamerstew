// ─── progression ───────────────────────────────────────────────────────────────
// XP, daily missions, achievements, streaks and saved scores now live in
// src/modules/progression (TypeScript, tested). This file only builds that
// module with the live database and chain, registers its routes, and publishes
// the names the remaining legacy files still read from `core`.

module.exports = [
// ── build the module and publish its names ──
function* (core) {
  let progression;
  const cat = () => core.platform.progressionCatalog;
  Object.defineProperties(core, {
    progression: { get: () => progression, enumerable: true, configurable: true },
    VALID_GAMES: { get: () => cat().VALID_GAMES, enumerable: true, configurable: true },
    GAME_TYPE: { get: () => cat().GAME_TYPE, enumerable: true, configurable: true },
    GAME_LABEL: { get: () => cat().GAME_LABEL, enumerable: true, configurable: true },
    WIN_THRESHOLD: { get: () => cat().WIN_THRESHOLD, enumerable: true, configurable: true },
    XP_PLAYED: { get: () => cat().XP_PLAYED, enumerable: true, configurable: true },
    XP_WIN: { get: () => cat().XP_WIN, enumerable: true, configurable: true },
    XP_NEW_PB: { get: () => cat().XP_NEW_PB, enumerable: true, configurable: true },
    ACHIEVEMENT_CATALOG: { get: () => cat().ACHIEVEMENT_CATALOG, enumerable: true, configurable: true },
    MISSION_TEMPLATES: { get: () => cat().MISSION_TEMPLATES, enumerable: true, configurable: true },
    CHALLENGE_AI_GAME_TYPE: { get: () => cat().CHALLENGE_AI_GAME_TYPE, enumerable: true, configurable: true },
    xpProgress: { get: () => cat().xpProgress, enumerable: true, configurable: true },
    levelFromXp: { get: () => cat().levelFromXp, enumerable: true, configurable: true },
    saveScore: { get: () => progression.saveScore, enumerable: true, configurable: true },
    awardXp: { get: () => progression.awardXp, enumerable: true, configurable: true },
    updateMissionProgress: { get: () => progression.updateMissionProgress, enumerable: true, configurable: true },
    checkAndUnlockAchievements: { get: () => progression.checkAndUnlockAchievements, enumerable: true, configurable: true },
    ensureTodayMissions: { get: () => progression.ensureTodayMissions, enumerable: true, configurable: true },
  });
  yield; // every part's shared names exist before any part runs

  // Live on-chain G$ balance check for the reward pool wallet (60s cache).
  // Automatically uses your existing ARENA_POOL_WALLET (or REWARD_TREASURY_WALLET /
  // POOL_WALLET if overridden) so rewards are ONLY approved when the pool wallet
  // actually holds enough free G$ above pending payouts and reserve.
  const rewardWallet = (process.env.REWARD_TREASURY_WALLET || process.env.ARENA_POOL_WALLET || process.env.POOL_WALLET || '').trim();
  const G_DOLLAR_ADDR = '0x62B8B11039FcfE5aB0C56E502b1C372A3d2a9c7A';
  let balCache = { at: 0, val: null };
  const readTreasuryBalanceG = rewardWallet
    ? async () => {
        const nowMs = Date.now();
        if (nowMs - balCache.at < 60_000 && balCache.val !== null) return balCache.val;
        try {
          const { ethers } = require('ethers');
          const erc20 = new ethers.Contract(G_DOLLAR_ADDR, ['function balanceOf(address) view returns (uint256)'], core.provider);
          const raw = await erc20.balanceOf(rewardWallet);
          const num = Number(ethers.formatUnits(raw, 18));
          balCache = { at: nowMs, val: Number.isFinite(num) ? num : 0 };
          return balCache.val;
        } catch (e) {
          console.warn('Reward treasury G$ balance read failed:', e?.message || e);
          return 0; // fail closed when wallet check is enabled
        }
      }
    : undefined;

  const automatic = process.env.LEVEL_AUTO_PAY === 'true';
  if (automatic) {
    if (!core.supabaseAdmin) throw new Error('Level payments require a service-role database connection');
    require('../scripts/level-treasury.cjs').start(core.supabaseAdmin, rewardWallet, process.env.REWARD_TREASURY_KEY || process.env.ARENA_POOL_KEY);
  }
  progression = core.platform.createProgression({
    store: core.platform.supabaseProgression(core.supabase, core.lockedDb, automatic),
    badges: (wallet) => core.getBadges(wallet),
    // total games on-chain; null when the contract is not loaded or the call fails
    gamesPlayed: async (wallet) => (core.passContract ? Number(await core.passContract.gamesPlayed(wallet)) : null),
    isVerified: (wallet) => core.isVerified(wallet),
    identityRootOf: (wallet) => core.identityRootOf(wallet),
    hasGamePass: async (wallet) => (core.passContract ? Boolean(await core.passContract.hasMinted(wallet)) : false),
    dailyClaimBonusCapG: Math.max(0, Number(process.env.CLAIM_STREAK_DAILY_CAP_G) || 5000),
    dailyLevelRewardCapG: Math.max(0, Number(process.env.LEVEL_REWARD_DAILY_CAP_G) || 2000),
    treasuryBalanceG: readTreasuryBalanceG,
    treasuryMinReserveG: Math.max(0, Number(process.env.REWARD_TREASURY_MIN_RESERVE_G) || 0),
    levelRewardSinceIso: process.env.LEVEL_REWARD_SINCE || '2026-12-23T00:00:00.000Z',
  });
},

// ── routes ──
function* (core) {
  yield;
  core.platform.registerProgressionRoutes(core.app, core.progression, { requireSecret: core.requireSecret, limiter: core.gameSubmitLimiter });
},

// ── (the streak route is registered with the others above) ──
function* () {
  yield;
},
];
