// ─── Progression: XP, daily missions, achievements, streaks, saved scores ────
// Everything a player earns for playing, beyond the on-chain score itself.
//
// Three defects of the old code are fixed here, each with a test:
//
//   Claiming a mission twice. The old route read "is it claimed?", then wrote
//   "claimed", then paid XP. Two requests sent together both read "no" and both
//   got paid. The claim is now a single conditional write, and only the request
//   that actually flipped it is paid.
//
//   Losing a score. A new best was saved by deleting the old row and inserting
//   the new one. If the insert failed, the player had no score at all. It is
//   now one update.
//
//   Claim streak always zero. The profile route returned claim_streak without
//   ever asking the database for it.
//
// One known weakness remains, and needs a database function to fix: XP is read,
// added to and written back, so two awards landing in the same instant can lose
// one. Mission claims no longer race, which was the practical way to hit it.

import { standing } from './streak';
import {
  CLAIM_MILESTONES,
  DEFAULT_DAILY_TREASURY_CAP_G,
  DEFAULT_LEVEL_REWARD_DAILY_CAP_G,
  DEFAULT_LEVEL_REWARD_SINCE_ISO,
  VETERAN_LOOP_XP,
  buildLevelRewardRoad,
  claimStreakStanding,
  isVeteranLoopDay,
  levelRewardTierFor,
  milestoneForDay,
  nextClaimMilestone,
  pickDailyDrop,
} from './claimStreak';
import { ACHIEVEMENT_CATALOG, advanceMission, DAY_MS, goldStreak, levelFromXp, MISSION_TEMPLATES, pickDailyMissions, utcDay, VALID_GAMES, xpProgress, type RunContext, missionGame } from './catalog';
import type { ProgressionStore, ScoreEntry } from './store';

export interface Reply { status: number; body: Record<string, unknown> }
const ok = (body: Record<string, unknown>): Reply => ({ status: 200, body });
const unix = (iso: string) => Math.floor(new Date(iso).getTime() / 1000);

export interface BadgeRow { badge: string; game: string; season_number: number; created_at: string }
export interface ProgressionDeps {
  store: ProgressionStore;
  badges(wallet: string): Promise<BadgeRow[]>;
  /** total games recorded on-chain for a wallet; null when the chain cannot be asked */
  gamesPlayed(wallet: string): Promise<number | null>;
  /** GoodDollar IdentityV4 face verification check (required for G$ streak milestone bonuses). */
  isVerified?(wallet: string): Promise<boolean>;
  /** GoodDollar whitelisted root address for Sybil dedup across linked wallets. */
  identityRootOf?(wallet: string): Promise<string | null>;
  /** On-chain GamePass ownership check (required for LV 5–50 G$ unlock rewards). */
  hasGamePass?(wallet: string): Promise<boolean>;
  /** Daily global G$ cap for claim streak milestone bonuses (defaults to 5000 G$/day). */
  dailyClaimBonusCapG?: number;
  /** Daily global G$ cap for level-unlock rewards (defaults to 2000 G$/day). */
  dailyLevelRewardCapG?: number;
  /** Live on-chain G$ balance of the reward treasury wallet (null = check disabled).
   *  Rewards are ONLY approved as 'pending' when (treasuryBalanceG - pendingG - reserveG) >= rewardG. */
  treasuryBalanceG?(): Promise<number | null>;
  /** Minimum G$ reserve to keep untouched in the treasury wallet (defaults to 0). */
  treasuryMinReserveG?: number;
  /** ISO timestamp from which fresh games played count toward Level-Unlock chests. */
  levelRewardSinceIso?: string;
  now?: () => number;
  logger?: { log(m: string): void; warn(m: string, ...e: unknown[]): void };
}

export function createProgression(deps: ProgressionDeps) {
  const { store } = deps;
  const now = deps.now ?? Date.now;
  const logger = deps.logger ?? { log: (m) => console.log(m), warn: (m, ...e) => console.warn(m, ...e) };
  const today = () => utcDay(now());

  /** How much free G$ is actually sitting in the reward wallet after subtracting already-pending payouts and reserve.
   *  Returns null when no treasury wallet check is configured (e.g. unit tests). */
  async function availableTreasuryG(): Promise<number | null> {
    if (!deps.treasuryBalanceG) return null;
    const bal = await deps.treasuryBalanceG().catch(() => null);
    if (bal === null || !Number.isFinite(bal)) return 0; // fail closed if wallet check configured but unreadable
    const pending = store.pendingRewardsTotalG ? await store.pendingRewardsTotalG().catch(() => 0) : 0;
    const reserve = Math.max(0, deps.treasuryMinReserveG ?? 0);
    return Math.max(0, bal - pending - reserve);
  }
  // ── missions ──
  async function ensureTodayMissions(wallet: string, date: string): Promise<void> {
    if ((await store.missionCount(wallet, date)) >= 3) return;
    await store.addMissions(pickDailyMissions(wallet, date).map((m) => ({ wallet, date, mission_id: m.id, target: m.target, reward_xp: m.reward })));
  }

  async function updateMissionProgress(wallet: string, run: RunContext): Promise<void> {
    const date = today();
    await ensureTodayMissions(wallet, date);
    const seenGamesToday = new Set(await store.gamesPlayedSince(wallet, `${date}T00:00:00.000Z`));
    for (const m of await store.missions(wallet, date, false)) {
      if (m.completed) continue;
      const tpl = MISSION_TEMPLATES.find((t) => t.id === m.mission_id);
      if (!tpl) continue;
      const next = advanceMission(tpl, m, { ...run, seenGamesToday });
      if (!next) continue;
      await store.setMissionProgress(m.id, next.progress, next.completed);
      if (next.completed) logger.log(`🎯 ${wallet.slice(0, 8)}... completed: ${tpl.label}`);
    }
  }

  // ── achievements ──
  async function checkAndUnlockAchievements(wallet: string, run: RunContext) {
    const have = new Set(await store.unlockedIds(wallet));
    const totalGames = (await deps.gamesPlayed(wallet).catch(() => null)) ?? 0;
    const playStreak = (await store.user(wallet))?.play_streak || 0;
    const input = { ...run, totalGames, playStreak };
    const fresh: { id: string; name: string; icon: string; desc: string }[] = [];
    for (const a of ACHIEVEMENT_CATALOG) {
      if (have.has(a.id) || !a.check(input)) continue;
      if (await store.addUnlock({ wallet, achievement_id: a.id, trigger_score: run.score || null, trigger_game: run.game || null })) {
        fresh.push({ id: a.id, name: a.name, icon: a.icon, desc: a.desc });
        logger.log(`🏅 ${wallet.slice(0, 8)}... unlocked: ${a.name}`);
      }
    }
    return fresh;
  }

  // ── xp ──
  async function awardXp(addr: string, amount: number, reason = '') {
    if (!amount) return null;
    const wallet = addr.toLowerCase();
    const before = (await store.user(wallet))?.xp || 0;
    const after = before + amount;
    const [was, is] = [levelFromXp(before), levelFromXp(after)];
    await store.setXp(wallet, after);
    if (is > was) logger.log(`✨ ${wallet.slice(0, 8)}... LV ${was} → ${is} (+${amount} XP ${reason})`);
    return { xp: after, level: is, leveledUp: is > was };
  }

  // ── scores ──
  /** Keep a player's best per game, and record every run in the activity feed. */
  async function saveScore(entry: ScoreEntry): Promise<void> {
    const best = await store.bestScore(entry.wallet_address, entry.game);
    if (!best) await store.insertScore(entry);
    else if (best.score < entry.score) {
      await store.replaceScore(best.id, entry);
      logger.log(`📈 Score updated: ${entry.wallet_address.slice(0, 8)}... ${best.score} → ${entry.score}`);
    }
    await store.addActivity({ wallet_address: entry.wallet_address, game: entry.game, score: entry.score, tx_hash: entry.tx_hash || null });
  }

  // ── routes ──
  async function badges(address: string): Promise<Reply> {
    const addr = address.toLowerCase();
    const rows = await deps.badges(addr);
    const count = (type: string) => rows.filter((b) => b.badge === type).length;
    const streaks: Record<string, number> = {};
    for (const game of VALID_GAMES) streaks[game] = goldStreak(rows.filter((b) => b.badge === 'gold' && b.game === game).map((b) => b.season_number));
    const top = Math.max(streaks.rhythm || 0, streaks.simon || 0);
    return ok({
      address: addr,
      badges: rows.map((b) => ({ season: b.season_number, game: b.game, rank: b.badge === 'gold' ? 1 : b.badge === 'silver' ? 2 : 3, type: b.badge, awardedAt: unix(b.created_at) })),
      streaks,
      summary: { totalGold: count('gold'), totalSilver: count('silver'), totalBronze: count('bronze'), streakLabel: top >= 3 ? `${top}-WEEK CHAMPION` : top === 2 ? '2-WEEK CHAMPION' : null },
    });
  }

  async function notifications(address: string, limitRaw: unknown): Promise<Reply> {
    const addr = (address || '').toLowerCase();
    if (!addr) return { status: 400, body: { error: 'address required' } };
    const feed = await store.feed(addr, Math.min(Number(limitRaw) || 50, 200));
    if (!feed.ok) {
      logger.warn('notifications_feed read failed:', feed.reason);
      return ok({ notifications: [] });
    }
    return ok({ notifications: feed.rows.map((r) => ({ id: String(r.id), isBroadcast: r.wallet_address === null, category: r.category, title: r.title, body: r.body, url: r.url, tag: r.tag, sentAt: unix(r.sent_at) })) });
  }

  async function achievements(address: string): Promise<Reply> {
    const addr = address.toLowerCase();
    const got = new Map((await store.unlocks(addr)).map((r) => [r.achievement_id, r]));
    const list = ACHIEVEMENT_CATALOG.map((a) => {
      const u = got.get(a.id);
      return { id: a.id, icon: a.icon, name: a.name, desc: a.desc, unlocked: !!u, unlockedAt: u ? unix(u.unlocked_at) : null, nftTokenId: u?.nft_token_id || null, txHash: u?.tx_hash || null };
    });
    return ok({ address: addr, total: list.length, unlockedCount: list.filter((a) => a.unlocked).length, achievements: list });
  }

  async function missionsToday(address: string): Promise<Reply> {
    const addr = address.toLowerCase();
    const date = today();
    await ensureTodayMissions(addr, date);
    const rows = await store.missions(addr, date, true);
    const t = new Date(now());
    const midnight = Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate() + 1);
    return ok({
      address: addr,
      date,
      secondsUntilReset: Math.max(0, Math.floor((midnight - t.getTime()) / 1000)),
      missions: rows.map((r) => ({ id: r.id, missionId: r.mission_id, game: missionGame(r.mission_id), label: MISSION_TEMPLATES.find((x) => x.id === r.mission_id)?.label ?? r.mission_id, progress: r.progress, target: r.target, completed: r.completed, claimed: r.claimed, rewardXp: r.reward_xp })),
    });
  }

  async function claimMission(body: Record<string, unknown>): Promise<Reply> {
    const { wallet, missionId } = body;
    if (!wallet || typeof wallet !== 'string' || missionId == null) return { status: 400, body: { error: 'Missing wallet or missionId' } };
    const addr = wallet.toLowerCase();
    const m = await store.mission(missionId, addr);
    if (!m) return { status: 404, body: { error: 'Mission not found' } };
    if (!m.completed) return { status: 400, body: { error: 'Mission not yet completed' } };
    if (m.claimed) return { status: 400, body: { error: 'Already claimed' } };
    // Only the request that really flips the flag is paid. A second request that
    // arrived in the same instant finds it already flipped and gets the same
    // answer as one that arrived a minute later.
    if (!(await store.claimMission(m.id))) return { status: 400, body: { error: 'Already claimed' } };
    const xp = await awardXp(addr, m.reward_xp, `mission ${m.mission_id}`);
    return ok({ success: true, xpAwarded: m.reward_xp, xp: xp?.xp, level: xp?.level, leveledUp: !!xp?.leveledUp });
  }

  async function user(address: string): Promise<Reply> {
    const addr = address.toLowerCase();
    const u = await store.user(addr);
    if (!u) {
      const p = xpProgress(0);
      return ok({
        address: addr, xp: 0, level: p.level, xpInLevel: p.xpInLevel, xpToNext: p.xpToNext,
        streak: 0, playedToday: false, lastPlayDate: null,
        claimStreak: 0, claimStreakBest: 0, claimedToday: false, lastClaimDate: null,
        claimStreakAtRisk: false, hoursUntilClaimStreakExpires: 0, claimStreakLegend: false,
        claimMilestones: CLAIM_MILESTONES.map((m) => ({ day: m.day, rewardG: m.rewardG, label: m.label, unlocked: false, status: null })),
        nextClaimMilestone: nextClaimMilestone(0, new Set()),
      });
    }
    const xp = u.xp || 0;
    const p = xpProgress(xp);
    // freezes are only looked up for a player who has a streak to protect
    const freezes = (u.play_streak || 0) > 0 && store.freezes ? await store.freezes(addr).catch(() => 0) : 0;
    const st = standing({ streak: u.play_streak || 0, lastPlay: u.last_play_date, today: today(), freezes });
    const cs = claimStreakStanding({ storedStreak: u.claim_streak || 0, lastClaimDate: u.last_claim_date, nowMs: now() });
    const claimStreakBest = Math.max(cs.streak, u.claim_streak_best || 0, u.claim_streak || 0);
    const earnedRows = store.claimMilestones ? await store.claimMilestones(addr).catch(() => []) : [];
    const earnedByDay = new Map(earnedRows.map((r) => [r.milestone_day, r]));
    const unlockedSet = new Set(earnedByDay.keys());
    return ok({
      address: addr, xp, level: p.level, xpInLevel: p.xpInLevel, xpToNext: p.xpToNext,
      streak: st.streak, streakFreezes: freezes, streakFrozen: st.frozen,
      playedToday: u.last_play_date === today(), lastPlayDate: u.last_play_date || null,
      claimStreak: cs.streak,
      claimStreakBest,
      claimedToday: cs.claimedToday,
      claimStreakAtRisk: cs.atRisk,
      hoursUntilClaimStreakExpires: cs.hoursUntilExpires,
      claimStreakLegend: cs.isLegend,
      lastClaimDate: u.last_claim_date || null,
      claimMilestones: CLAIM_MILESTONES.map((m) => {
        const got = earnedByDay.get(m.day);
        return { day: m.day, rewardG: m.rewardG, label: m.label, unlocked: !!got, status: got?.status ?? null };
      }),
      nextClaimMilestone: nextClaimMilestone(cs.streak, unlockedSet),
    });
  }

  async function recordClaim(body: Record<string, unknown>): Promise<Reply> {
    const { walletAddress, txHash, amountG } = body;
    if (!walletAddress || typeof walletAddress !== 'string' || !/^0x[0-9a-fA-F]{40}$/.test(walletAddress)) return { status: 400, body: { error: 'Missing or invalid walletAddress' } };
    const addr = walletAddress.toLowerCase();
    const date = today();
    const current = (await store.user(addr)) ?? {};
    const cleanTx = typeof txHash === 'string' && /^0x[0-9a-fA-F]{64}$/.test(txHash) ? txHash : null;
    const cleanAmount = typeof amountG === 'number' && Number.isFinite(amountG) && amountG >= 0 ? amountG : null;

    if (current.last_claim_date === date) {
      const curStreak = current.claim_streak || 1;
      const curBest = Math.max(curStreak, current.claim_streak_best || 0);
      const earnedRows = store.claimMilestones ? await store.claimMilestones(addr).catch(() => []) : [];
      return ok({
        success: true,
        claimStreak: curStreak,
        claimStreakBest: curBest,
        alreadyClaimed: true,
        claimedToday: true,
        unlockedMilestone: null,
        veteranBonus: null,
        nextMilestone: nextClaimMilestone(curStreak, new Set(earnedRows.map((r) => r.milestone_day))),
      });
    }

    const streak = current.last_claim_date === utcDay(now() - DAY_MS) ? (current.claim_streak || 0) + 1 : 1;
    const best = Math.max(streak, current.claim_streak_best || 0);
    await store.setClaimStreak(addr, streak, date, best);

    if (store.logDailyClaim) {
      await store.logDailyClaim({ wallet_address: addr, claim_date: date, tx_hash: cleanTx, amount_g: cleanAmount, streak_day: streak }).catch((e) => {
        logger.warn('daily_g_claims insert failed:', (e as { message?: unknown })?.message);
      });
    }

    // ── Verified-only one-time milestone bonus (Day 3 / 7 / 14 / 30) ────────
    // Sybil-safe: keyed on GoodDollar identityRootOf(wallet) so one human can
    // never farm bonuses across linked wallets, and bounded by a daily global G$
    // treasury cap so the treasury can never be drained.
    let unlockedMilestone: { day: number; rewardG: number; label: string; status: 'pending' | 'capped' } | null = null;
    const hit = milestoneForDay(streak);
    if (hit && store.awardClaimMilestone && deps.isVerified) {
      try {
        const verified = await deps.isVerified(addr);
        if (verified) {
          const root = ((deps.identityRootOf ? await deps.identityRootOf(addr).catch(() => null) : null) || addr).toLowerCase();
          const cap = deps.dailyClaimBonusCapG ?? DEFAULT_DAILY_TREASURY_CAP_G;
          const usedToday = store.claimBonusTotalToday ? await store.claimBonusTotalToday(date).catch(() => 0) : 0;
          const availG = await availableTreasuryG();
          const funded = availG === null ? true : availG >= hit.rewardG;
          const status: 'pending' | 'capped' = funded && usedToday + hit.rewardG <= cap ? 'pending' : 'capped';
          const inserted = await store.awardClaimMilestone({
            wallet_address: addr,
            identity_root: root,
            milestone_day: hit.day,
            reward_g: hit.rewardG,
            status,
          });
          if (inserted) {
            unlockedMilestone = { day: hit.day, rewardG: hit.rewardG, label: hit.label, status };
            logger.log(`🔥 Claim streak milestone Day ${hit.day} (+${hit.rewardG} G$, ${status}) unlocked by ${addr.slice(0, 8)}…`);
          }
        }
      } catch (e) {
        logger.warn('claim streak milestone check failed:', (e as { message?: unknown })?.message);
      }
    }

    // ── Veteran Loop (Day 60, 90, 120...): endless rewards past Day 30 with 0 G$ treasury cost ──
    let veteranBonus: { day: number; xpAwarded: number; freezeGranted: boolean } | null = null;
    if (isVeteranLoopDay(streak)) {
      try {
        await awardXp(addr, VETERAN_LOOP_XP, `claim streak veteran day ${streak}`);
        const freezeGranted = store.grantStreakFreeze ? await store.grantStreakFreeze(addr, 2).catch(() => false) : false;
        veteranBonus = { day: streak, xpAwarded: VETERAN_LOOP_XP, freezeGranted };
      } catch (e) {
        logger.warn('claim streak veteran bonus failed:', (e as { message?: unknown })?.message);
      }
    }

    // Five ladder points per daily claim for enrolled players. Best effort.
    try {
      if (await store.isEnrolled(addr)) await store.addClaimPoints(addr, date);
    } catch (e) {
      logger.warn('Season 1 points hook (daily_claim) failed:', (e as { message?: unknown })?.message);
    }

    const earnedRows = store.claimMilestones ? await store.claimMilestones(addr).catch(() => []) : [];
    const unlockedSet = new Set(earnedRows.map((r) => r.milestone_day));
    if (unlockedMilestone) unlockedSet.add(unlockedMilestone.day);

    return ok({
      success: true,
      claimStreak: streak,
      claimStreakBest: best,
      alreadyClaimed: false,
      claimedToday: true,
      unlockedMilestone,
      veteranBonus,
      nextMilestone: nextClaimMilestone(streak, unlockedSet),
    });
  }

  async function dailyDrop(address?: string): Promise<Reply> {
    const drop = pickDailyDrop(now());
    let claimedToday = false;
    let claimStreak = 0;
    if (address && /^0x[0-9a-fA-F]{40}$/.test(address)) {
      const u = await store.user(address.toLowerCase()).catch(() => null);
      if (u) {
        const cs = claimStreakStanding({ storedStreak: u.claim_streak || 0, lastClaimDate: u.last_claim_date, nowMs: now() });
        claimedToday = cs.claimedToday;
        claimStreak = cs.streak;
      }
    }
    return ok({
      date: drop.date,
      secondsUntilReset: drop.secondsUntilReset,
      item: drop.item,
      poolSize: drop.poolSize,
      dayIndex: drop.dayIndex,
      claimedToday,
      claimStreak,
    });
  }

  async function streak(address: string): Promise<Reply> {
    const u = await store.user(address.toLowerCase());
    if (!u) return ok({ streak: 0, playedToday: false });
    // alive if they played today or yesterday, or if freezes they hold cover the days missed
    const freezes = (u.play_streak || 0) > 0 && store.freezes ? await store.freezes(address.toLowerCase()).catch(() => 0) : 0;
    const st = standing({ streak: u.play_streak || 0, lastPlay: u.last_play_date, today: today(), freezes });
    return ok({ streak: st.streak, playedToday: st.playedToday, freezes, frozen: st.frozen });
  }

  async function levelRewards(address: string): Promise<Reply> {
    const addr = address.toLowerCase();
    const u = await store.user(addr);
    const xp = u?.xp || 0;
    const p = xpProgress(xp);
    const bestStreak = Math.max(u?.claim_streak_best || 0, u?.claim_streak || 0);
    const sinceIso = deps.levelRewardSinceIso || DEFAULT_LEVEL_REWARD_SINCE_ISO;
    const countQualifying = async () =>
      store.qualifyingRunsSince
        ? store.qualifyingRunsSince(addr, sinceIso).catch(() => 0)
        : store.gamesPlayedSince(addr, sinceIso).then((r) => r.length).catch(() => 0);
    const [claimed, recentWins, availG] = await Promise.all([
      store.levelRewardClaims ? store.levelRewardClaims(addr).catch(() => null) : null,
      countQualifying(),
      availableTreasuryG(),
    ]);
    if (!claimed) return { status: 503, body: { error: 'Reward history unavailable' } };
    return ok({
      address: addr,
      xp,
      level: p.level,
      xpInLevel: p.xpInLevel,
      xpToNext: p.xpToNext,
      treasuryAvailableG: availG,
      road: buildLevelRewardRoad(p.level, claimed, bestStreak, recentWins),
    });
  }

  async function claimLevelReward(body: Record<string, unknown>): Promise<Reply> {
    const { wallet, level } = body;
    if (!wallet || typeof wallet !== 'string' || !/^0x[0-9a-fA-F]{40}$/.test(wallet)) {
      return { status: 400, body: { error: 'Missing or invalid wallet' } };
    }
    const tier = levelRewardTierFor(Number(level));
    if (!tier) return { status: 400, body: { error: 'Invalid level reward tier (must be 5, 10, 20, 35, or 50)' } };
    const addr = wallet.toLowerCase();

    const u = await store.user(addr);
    const playerLevel = levelFromXp(u?.xp || 0);
    if (playerLevel < tier.level) {
      return { status: 400, body: { error: `Reach LV ${tier.level} to unlock this reward (currently LV ${playerLevel})` } };
    }

    // Require BOTH: matching G$ claim streak AND fresh games played since launch
    // (so veterans who already passed a level still verify, play, and claim daily).
    const bestStreak = Math.max(u?.claim_streak_best || 0, u?.claim_streak || 0);
    if (bestStreak < tier.requiredStreak) {
      return {
        status: 400,
        body: {
          error: `LV ${tier.level} reached! Build a ${tier.requiredStreak}-day in-app G$ claim streak to open this chest (${bestStreak}/${tier.requiredStreak} days).`,
        },
      };
    }

    const sinceIso = deps.levelRewardSinceIso || DEFAULT_LEVEL_REWARD_SINCE_ISO;
    const recentWins = store.qualifyingRunsSince
      ? await store.qualifyingRunsSince(addr, sinceIso).catch(() => 0)
      : (await store.gamesPlayedSince(addr, sinceIso).catch(() => [])).length;
    if (recentWins < tier.requiredGames) {
      return {
        status: 400,
        body: {
          error: `Win ${tier.requiredGames - recentWins} more game${tier.requiredGames - recentWins === 1 ? '' : 's'} (real score, not play-and-exit) to open your LV ${tier.level} chest (${recentWins}/${tier.requiredGames} wins).`,
        },
      };
    }

    if (deps.isVerified) {
      const verified = await deps.isVerified(addr).catch(() => false);
      if (!verified) return { status: 403, body: { error: 'GoodDollar face verification required to claim G$ level rewards' } };
    }
    if (deps.hasGamePass) {
      const minted = await deps.hasGamePass(addr).catch(() => false);
      if (!minted) return { status: 403, body: { error: 'GamePass NFT required to claim G$ level rewards' } };
    }
    if (!store.awardLevelReward) return { status: 503, body: { error: 'Level rewards store not configured' } };

    // Live treasury wallet balance guard: only approve if the reward wallet
    // actually holds enough free G$ right now (after pending payouts + reserve).
    const availG = await availableTreasuryG();
    if (availG !== null && availG < tier.rewardG) {
      return {
        status: 429,
        body: {
          error: `Reward treasury is refilling right now (${Math.floor(availG).toLocaleString()} G$ available). Your LV ${tier.level} unlock is saved — claim once topped up!`,
        },
      };
    }

    const date = today();
    const cap = deps.dailyLevelRewardCapG ?? DEFAULT_LEVEL_REWARD_DAILY_CAP_G;
    const usedToday = store.levelRewardTotalToday ? await store.levelRewardTotalToday(date).catch(() => 0) : 0;
    if (usedToday + tier.rewardG > cap) {
      return { status: 429, body: { error: 'Daily level-reward treasury cap reached. Your unlock is saved — try claiming again tomorrow UTC.' } };
    }

    const identity = deps.identityRootOf ? await deps.identityRootOf(addr).catch(() => null) : addr;
    if (!identity) return { status: 503, body: { error: 'Cannot verify reward identity. Try again later.' } };
    const root = identity.toLowerCase();
    const inserted = await store.awardLevelReward({
      wallet_address: addr,
      identity_root: root,
      level_tier: tier.level,
      reward_g: tier.rewardG,
      status: 'pending',
    }).catch(() => null);
    if (inserted === null) return { status: 503, body: { error: 'Could not confirm your request. Refresh rewards before retrying.' } };
    if (!inserted) {
      return { status: 409, body: { error: `LV ${tier.level} reward has already been requested for this verified identity` } };
    }

    logger.log(`🏆 Level-unlock G$ reward LV ${tier.level} (+${tier.rewardG} G$) requested by ${addr.slice(0, 8)}…`);
    const claimed = store.levelRewardClaims ? await store.levelRewardClaims(addr).catch(() => []) : [];
    if (!claimed.some(row => row.level_tier === tier.level)) {
      claimed.push({ level_tier: tier.level, reward_g: tier.rewardG, status: 'pending', tx_hash: null, created_at: new Date().toISOString() });
    }
    return ok({
      success: true,
      claimedTier: { level: tier.level, rewardG: tier.rewardG, title: tier.title, status: 'pending' },
      road: buildLevelRewardRoad(playerLevel, claimed, bestStreak, recentWins),
    });
  }

  return { ensureTodayMissions, updateMissionProgress, checkAndUnlockAchievements, awardXp, saveScore, routes: { badges, notifications, achievements, missionsToday, claimMission, user, recordClaim, streak, dailyDrop, levelRewards, claimLevelReward } };
}
export type Progression = ReturnType<typeof createProgression>;
