// ─── Daily G$ Claim Streak & Daily Shop Drop (pure logic) ───────────────────
// GoodBuilders Season 5 · Build Milestone 2.
//
// 1. One-time G$ milestone bonuses at Day 3, 7, 14, and 30 (verified humans
//    only, deduplicated by GoodDollar identityRoot, bounded by a daily global
//    treasury cap so the treasury can never be drained).
// 2. Veteran Loop (Day 30+): players who pass Day 30 keep growing their visible
//    streak with a Legend badge and earn +500 XP + 1 Streak Freeze every +30
//    days (Day 60, 90, 120...) — zero G$ treasury cost, endless progression.
// 3. Daily Drop: 1 deterministic rotating item per UTC day priced around one
//    day of claimed G$ (~50–100 G$), always featuring stackable PerkShop
//    consumables so even LV 50+ veterans who own every cosmetic & habitat have
//    something useful to buy every single day.

import { DAY_MS, utcDay } from './catalog';

export interface ClaimMilestoneDef {
  day: 3 | 7 | 14 | 30;
  rewardG: number;
  label: string;
}

export const CLAIM_MILESTONES: readonly ClaimMilestoneDef[] = [
  { day: 3, rewardG: 50, label: '3-Day Spark' },
  { day: 7, rewardG: 150, label: '7-Day Habit' },
  { day: 14, rewardG: 350, label: '14-Day Grinder' },
  { day: 30, rewardG: 1000, label: '30-Day Legend' },
] as const;

export const VETERAN_LOOP_EVERY = 30;
export const VETERAN_LOOP_XP = 500;
export const DEFAULT_DAILY_TREASURY_CAP_G = 5000;

export interface ClaimStreakStanding {
  /** Live consecutive days (0 if lastClaimDate is older than yesterday UTC). */
  streak: number;
  claimedToday: boolean;
  /** True when player has an active streak from yesterday and hasn't claimed today. */
  atRisk: boolean;
  /** Whole hours remaining until UTC midnight expiry (0 if already claimed or streak is 0). */
  hoursUntilExpires: number;
  isLegend: boolean;
}

export function claimStreakStanding(opts: {
  storedStreak: number;
  lastClaimDate: string | null | undefined;
  nowMs: number;
}): ClaimStreakStanding {
  const today = utcDay(opts.nowMs);
  const yesterday = utcDay(opts.nowMs - DAY_MS);
  const last = opts.lastClaimDate || null;
  const raw = Math.max(0, Math.floor(Number(opts.storedStreak) || 0));

  if (raw <= 0 || !last) {
    return { streak: 0, claimedToday: false, atRisk: false, hoursUntilExpires: 0, isLegend: false };
  }
  if (last === today) {
    return { streak: raw, claimedToday: true, atRisk: false, hoursUntilExpires: 0, isLegend: raw >= 30 };
  }
  if (last === yesterday) {
    const t = new Date(opts.nowMs);
    const midnight = Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate() + 1);
    const hoursUntilExpires = Math.max(0, Math.ceil((midnight - opts.nowMs) / 3_600_000));
    return { streak: raw, claimedToday: false, atRisk: true, hoursUntilExpires, isLegend: raw >= 30 };
  }
  return { streak: 0, claimedToday: false, atRisk: false, hoursUntilExpires: 0, isLegend: false };
}

export function milestoneForDay(streak: number): ClaimMilestoneDef | null {
  return CLAIM_MILESTONES.find((m) => m.day === streak) ?? null;
}

export function isVeteranLoopDay(streak: number): boolean {
  return streak > 30 && streak % VETERAN_LOOP_EVERY === 0;
}

export interface NextMilestoneInfo {
  day: number;
  daysLeft: number;
  rewardG: number;
  label: string;
  isVeteranLoop: boolean;
}

export function nextClaimMilestone(streak: number, unlockedDays: Set<number>): NextMilestoneInfo {
  for (const m of CLAIM_MILESTONES) {
    if (!unlockedDays.has(m.day)) {
      return {
        day: m.day,
        daysLeft: Math.max(0, m.day - streak),
        rewardG: m.rewardG,
        label: m.label,
        isVeteranLoop: false,
      };
    }
  }
  // All 4 one-time milestones already earned — show the endless +30d Veteran Loop!
  const nextCycle = Math.max(60, (Math.floor(Math.max(30, streak) / VETERAN_LOOP_EVERY) + 1) * VETERAN_LOOP_EVERY);
  return {
    day: nextCycle,
    daysLeft: Math.max(1, nextCycle - streak),
    rewardG: 0,
    label: `Day ${nextCycle} Legend (+${VETERAN_LOOP_XP} XP + Freeze)`,
    isVeteranLoop: true,
  };
}

// ─── Daily Shop Drop (1 rotating item per UTC day, ~1 day of claimed G$) ────
// Uses live on-chain PerkShop consumable IDs so every purchase settles directly
// through PerkShop.sol (20% UBI / 80% treasury) with zero new contracts needed,
// and every item is stackable so LV 50+ veterans who own all cosmetics/habitats
// always have something useful to spend today's G$ on.
export interface DailyDropItem {
  perkId: number;
  name: string;
  gameLabel: string;
  emoji: string;
  priceG: number;
  blurb: string;
  pitch: string;
}

export const DAILY_DROP_POOL: readonly DailyDropItem[] = [
  {
    perkId: 5,
    name: 'Simon Retry',
    gameLabel: 'Simon Memory',
    emoji: '🔁',
    priceG: 50,
    blurb: 'Botched a sequence? Take the round again without losing your flow.',
    pitch: 'Priced at ~1 day of claimed G$ · stackable',
  },
  {
    perkId: 6,
    name: 'AI Match Pack (+5)',
    gameLabel: 'Challenge AI',
    emoji: '🎟',
    priceG: 50,
    blurb: '+5 instant rematches against MARKOV when your daily matches run out.',
    pitch: 'Priced at ~1 day of claimed G$ · stackable',
  },
  {
    perkId: 3,
    name: 'Stack Tower Save',
    gameLabel: 'Stack Tower',
    emoji: '🧱',
    priceG: 100,
    blurb: 'Fumbled a high block? Rescue your tower and keep stacking.',
    pitch: 'Today’s featured rescue · stackable for any level',
  },
  {
    perkId: 1,
    name: 'Rhythm Rush Save',
    gameLabel: 'Rhythm Rush',
    emoji: '🎵',
    priceG: 100,
    blurb: 'Missed a note on a hot streak? Save the run and keep your combo.',
    pitch: 'Today’s featured rescue · stackable for any level',
  },
] as const;

export function pickDailyDrop(nowMs: number): {
  date: string;
  secondsUntilReset: number;
  item: DailyDropItem;
  poolSize: number;
  dayIndex: number;
} {
  const date = utcDay(nowMs);
  const t = new Date(nowMs);
  const midnight = Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate() + 1);
  const secondsUntilReset = Math.max(0, Math.floor((midnight - nowMs) / 1000));
  const dayNumber = Math.floor(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate()) / DAY_MS);
  const dayIndex = ((dayNumber % DAILY_DROP_POOL.length) + DAILY_DROP_POOL.length) % DAILY_DROP_POOL.length;
  return {
    date,
    secondsUntilReset,
    item: DAILY_DROP_POOL[dayIndex]!,
    poolSize: DAILY_DROP_POOL.length,
    dayIndex,
  };
}

// ─── Level-Unlock G$ Rewards (5,000 G$ total per verified GamePass player) ──
// Option 1 + Fresh Play Requirement: Each level chest requires:
//   1. Reaching the XP level (LV 5 / 10 / 20 / 35 / 50)
//   2. GoodDollar Face Verification + GamePass NFT
//   3. In-app G$ Claim Streak (1d / 3d / 7d / 14d / 30d)
//   4. Fresh games played since launch (3 / 5 / 10 / 15 / 25 games)
// Existing high-level veterans keep credit for their level ("LV ✓"), and still
// stay active by verifying, playing games, and claiming G$ daily to open chests.
export interface LevelRewardTier {
  level: 5 | 10 | 20 | 35 | 50;
  requiredStreak: 1 | 3 | 7 | 14 | 30;
  requiredGames: 3 | 5 | 10 | 15 | 25;
  rewardG: number;
  title: string;
  emoji: string;
}

export const LEVEL_REWARD_TIERS: readonly LevelRewardTier[] = [
  { level: 5,  requiredStreak: 1,  requiredGames: 3,  rewardG: 250,  title: 'Baby Slime',    emoji: '🐣' },
  { level: 10, requiredStreak: 3,  requiredGames: 5,  rewardG: 500,  title: 'Rising Star',   emoji: '⭐' },
  { level: 20, requiredStreak: 7,  requiredGames: 10, rewardG: 1000, title: 'Arena Grinder', emoji: '🔥' },
  { level: 35, requiredStreak: 14, requiredGames: 15, rewardG: 1250, title: 'Crystal Pro',   emoji: '💎' },
  { level: 50, requiredStreak: 30, requiredGames: 25, rewardG: 2000, title: 'King Legend',   emoji: '👑' },
] as const;

export const LEVEL_REWARD_TOTAL_G = 5000;
export const DEFAULT_LEVEL_REWARD_DAILY_CAP_G = 2000;
export const DEFAULT_LEVEL_REWARD_SINCE_ISO = '2026-12-23T00:00:00.000Z';

export function levelRewardTierFor(level: number): LevelRewardTier | null {
  return LEVEL_REWARD_TIERS.find((t) => t.level === level) ?? null;
}

export interface LevelRewardRoadTier extends LevelRewardTier {
  /** 'needs_activity' = player already passed the level, just needs G$ streak and/or fresh games played! */
  status: 'claimed' | 'pending' | 'claimable' | 'needs_activity' | 'locked';
  txHash?: string;
  payoutStatus: string | null;
  levelsAway: number;
  streakDaysAway: number;
  gamesAway: number;
}

export interface LevelRewardRoad {
  playerLevel: number;
  bestClaimStreak: number;
  gamesPlayedSinceLaunch: number;
  totalPossibleG: number;
  claimedG: number;
  claimableG: number;
  claimableCount: number;
  needsActivityCount: number;
  allClaimed: boolean;
  prestigeUnlocked: boolean;
  progressPct: number;
  nextTier: { level: number; requiredStreak: number; requiredGames: number; rewardG: number; title: string; emoji: string; levelsAway: number; streakDaysAway: number; gamesAway: number } | null;
  tiers: LevelRewardRoadTier[];
}

export function buildLevelRewardRoad(
  playerLevel: number,
  claimedRows: readonly { level_tier: number; reward_g: number; status: string; tx_hash?: string | null }[],
  bestClaimStreak = 0,
  gamesPlayedSinceLaunch = 0,
): LevelRewardRoad {
  const byLevel = new Map(claimedRows.map((r) => [Number(r.level_tier), r]));
  const streak = Math.max(0, Math.floor(Number(bestClaimStreak) || 0));
  const games = Math.max(0, Math.floor(Number(gamesPlayedSinceLaunch) || 0));
  let claimedG = 0;
  let claimableG = 0;
  let claimableCount = 0;
  let needsActivityCount = 0;

  const tiers: LevelRewardRoadTier[] = LEVEL_REWARD_TIERS.map((t) => {
    const got = byLevel.get(t.level);
    if (got) {
      if (got.status !== 'paid' || !got.tx_hash || !/^0x[0-9a-f]{64}$/i.test(got.tx_hash) || Number(got.reward_g) !== t.rewardG) {
        return { ...t, status: 'pending', payoutStatus: got.status === 'paid' ? 'unconfirmed' : got.status, levelsAway: 0, streakDaysAway: 0, gamesAway: 0 };
      }
      claimedG += t.rewardG;
      return { ...t, status: 'claimed', txHash: got.tx_hash, payoutStatus: got.status, levelsAway: 0, streakDaysAway: 0, gamesAway: 0 };
    }
    const levelsAway = Math.max(0, t.level - playerLevel);
    const streakDaysAway = Math.max(0, t.requiredStreak - streak);
    const gamesAway = Math.max(0, t.requiredGames - games);
    if (levelsAway === 0 && streakDaysAway === 0 && gamesAway === 0) {
      claimableG += t.rewardG;
      claimableCount += 1;
      return { ...t, status: 'claimable', payoutStatus: null, levelsAway: 0, streakDaysAway: 0, gamesAway: 0 };
    }
    if (levelsAway === 0) {
      needsActivityCount += 1;
      return { ...t, status: 'needs_activity', payoutStatus: null, levelsAway: 0, streakDaysAway, gamesAway };
    }
    return { ...t, status: 'locked', payoutStatus: null, levelsAway, streakDaysAway, gamesAway };
  });

  const nextActionable = tiers.find((t) => t.status === 'needs_activity' || t.status === 'locked') ?? null;
  const allClaimed = tiers.every((t) => t.status === 'claimed');
  const progressPct = Math.min(100, Math.max(0, Math.round((playerLevel / 50) * 100)));

  return {
    playerLevel,
    bestClaimStreak: streak,
    gamesPlayedSinceLaunch: games,
    totalPossibleG: LEVEL_REWARD_TOTAL_G,
    claimedG,
    claimableG,
    claimableCount,
    needsActivityCount,
    allClaimed,
    prestigeUnlocked: allClaimed && playerLevel >= 50,
    progressPct,
    nextTier: nextActionable
      ? {
          level: nextActionable.level,
          requiredStreak: nextActionable.requiredStreak,
          requiredGames: nextActionable.requiredGames,
          rewardG: nextActionable.rewardG,
          title: nextActionable.title,
          emoji: nextActionable.emoji,
          levelsAway: nextActionable.levelsAway,
          streakDaysAway: nextActionable.streakDaysAway,
          gamesAway: nextActionable.gamesAway,
        }
      : null,
    tiers,
  };
}
