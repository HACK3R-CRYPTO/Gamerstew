
import { FREEZE_ITEM } from './streak';
import { WIN_THRESHOLD } from './catalog';
// The service asks for things by intent ("claim this mission"); only this file
// knows tables and columns.

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export interface SupabaseLike { from(table: string): any }

export interface MissionRow { id: number; wallet: string; date: string; mission_id: string; target: number; progress: number; completed: boolean; claimed: boolean; reward_xp: number }
export interface ScoreEntry { wallet_address: string; game: string; score: number; game_time?: unknown; season_number?: unknown; wagered?: unknown; wager_id?: unknown; tx_hash?: unknown }
export interface UnlockRow { achievement_id: string; unlocked_at: string; nft_token_id?: unknown; tx_hash?: unknown }
export interface FeedRow { id: unknown; wallet_address: string | null; category: unknown; title: unknown; body: unknown; url: unknown; tag: unknown; sent_at: string }
export interface UserRow { xp?: number | null; play_streak?: number | null; last_play_date?: string | null; claim_streak?: number | null; claim_streak_best?: number | null; last_claim_date?: string | null }
export interface ClaimMilestoneRow { milestone_day: number; reward_g: number; status: string; tx_hash?: string | null; created_at?: string }
export interface LevelRewardRow { level_tier: number; reward_g: number; status: string; tx_hash?: string | null; created_at?: string }

export interface ProgressionStore {
  /** streak freezes a player holds (a shop item kept in perk_inventory). Absent on an older store: none. */
  freezes?(wallet: string): Promise<number>;
  // missions
  missionCount(wallet: string, date: string): Promise<number>;
  addMissions(rows: { wallet: string; date: string; mission_id: string; target: number; reward_xp: number }[]): Promise<void>;
  missions(wallet: string, date: string, ordered: boolean): Promise<MissionRow[]>;
  gamesPlayedSince(wallet: string, sinceIso: string): Promise<unknown[]>;
  /** Count only REAL qualifying/won runs (score >= WIN_THRESHOLD[game]) since `sinceIso` — blocks play-and-exit farming. */
  qualifyingRunsSince?(wallet: string, sinceIso: string): Promise<number>;
  setMissionProgress(id: number, progress: number, completed: boolean): Promise<void>;
  mission(id: unknown, wallet: string): Promise<MissionRow | null>;
  /** Mark claimed ONLY if it is not already. True if this call was the one that claimed it. */
  claimMission(id: number): Promise<boolean>;
  // achievements
  unlockedIds(wallet: string): Promise<string[]>;
  unlocks(wallet: string): Promise<UnlockRow[]>;
  /** true if stored (false when it already existed or the write failed) */
  addUnlock(row: { wallet: string; achievement_id: string; trigger_score: unknown; trigger_game: unknown }): Promise<boolean>;
  // users
  user(wallet: string): Promise<UserRow | null>;
  setXp(wallet: string, xp: number): Promise<void>;
  setClaimStreak(wallet: string, streak: number, date: string, best?: number): Promise<void>;
  /** Historical daily G$ claim log (idempotent per wallet + UTC date). */
  logDailyClaim?(row: { wallet_address: string; claim_date: string; tx_hash: string | null; amount_g: number | null; streak_day: number }): Promise<boolean>;
  /** Unlocked Day 3/7/14/30 claim streak milestones for a wallet. */
  claimMilestones?(wallet: string): Promise<ClaimMilestoneRow[]>;
  /** Total G$ already committed to claim_streak_milestones today (UTC) for daily treasury cap. */
  claimBonusTotalToday?(date: string): Promise<number>;
  /** Record a one-time milestone bonus keyed uniquely on (identity_root, milestone_day). Returns false if already earned by this human. */
  awardClaimMilestone?(row: { wallet_address: string; identity_root: string; milestone_day: number; reward_g: number; status: 'pending' | 'capped' }): Promise<boolean>;
  /** Grant 1 free Streak Freeze (perk_id 11) for Day 30+ Veteran Loop rewards, capped at maxHeld. */
  grantStreakFreeze?(wallet: string, maxHeld?: number): Promise<boolean>;
  /** Claimed LV 5/10/20/35/50 G$ reward rows for a wallet. */
  levelRewardClaims?(wallet: string): Promise<LevelRewardRow[]>;
  /** Total G$ committed to level_reward_claims today (UTC) for daily treasury cap. */
  levelRewardTotalToday?(date: string): Promise<number>;
  /** Total unpaid 'pending' G$ across claim_streak_milestones + level_reward_claims (for live treasury balance guard). */
  pendingRewardsTotalG?(): Promise<number>;
  /** Insert a one-time level-unlock G$ claim keyed uniquely on (identity_root, level_tier). */
  awardLevelReward?(row: { wallet_address: string; identity_root: string; level_tier: number; reward_g: number; status: 'pending' | 'capped' }): Promise<boolean>;
  // scores
  bestScore(wallet: string, game: string): Promise<{ id: unknown; score: number } | null>;
  insertScore(entry: ScoreEntry): Promise<void>;
  /** replace the stored best with a better one, in a single statement */
  replaceScore(id: unknown, entry: ScoreEntry): Promise<void>;
  addActivity(row: { wallet_address: string; game: string; score: number; tx_hash: unknown }): Promise<void>;
  // feed and ladder
  feed(wallet: string, limit: number): Promise<{ ok: boolean; rows: FeedRow[]; reason?: string }>;
  isEnrolled(wallet: string): Promise<boolean>;
  addClaimPoints(wallet: string, date: string): Promise<void>;
}

export function supabaseProgression(db: SupabaseLike, rewardWriter: SupabaseLike = db, automatic = false): ProgressionStore {
  return {
    async missionCount(wallet, date) {
      const { data } = await db.from('daily_missions').select('mission_id').eq('wallet', wallet).eq('date', date);
      return data ? data.length : 0;
    },
    async addMissions(rows) {
      const { error } = await db.from('daily_missions').upsert(rows, { onConflict: 'wallet,date,mission_id', ignoreDuplicates: true });
      if (error) console.error(`🚨 daily missions could not be created · ${String(rows[0]?.wallet).slice(0, 10)}… · ${error.message ?? 'unknown'}`);
    },
    async missions(wallet, date, ordered) {
      const q = db.from('daily_missions').select('*').eq('wallet', wallet).eq('date', date);
      const { data } = ordered ? await q.order('id', { ascending: true }) : await q;
      return (data || []) as MissionRow[];
    },
    async gamesPlayedSince(wallet, sinceIso) {
      const { data } = await db.from('activity').select('game,created_at').eq('wallet_address', wallet).gte('created_at', sinceIso);
      return ((data || []) as { game: unknown }[]).map((a) => a.game);
    },
    async qualifyingRunsSince(wallet, sinceIso) {
      const { data } = await db.from('activity').select('game, score').eq('wallet_address', wallet).gte('created_at', sinceIso);
      if (!Array.isArray(data)) return 0;
      let count = 0;
      for (const row of data as { game?: string; score?: number }[]) {
        const g = String(row.game || '').toLowerCase();
        const min = WIN_THRESHOLD[g];
        if (min !== undefined && Number(row.score || 0) >= min) count++;
      }
      return count;
    },
    async setMissionProgress(id, progress, completed) {
      const { error } = await db.from('daily_missions').update({ progress, completed }).eq('id', id);
      if (error) console.error(`🚨 mission progress could not be saved · mission ${id} · ${error.message ?? 'unknown'}`);
    },
    async mission(id, wallet) {
      const { data } = await db.from('daily_missions').select('*').eq('id', id).eq('wallet', wallet).limit(1);
      return data && data.length > 0 ? (data[0] as MissionRow) : null;
    },
    // The filter on `claimed` is the whole point: the database flips it for one
    // request only, however many arrive together. Whoever gets a row back won.
    async claimMission(id) {
      const { data, error } = await db.from('daily_missions').update({ claimed: true }).eq('id', id).eq('claimed', false).select('id');
      return !error && Array.isArray(data) && data.length > 0;
    },
    async unlockedIds(wallet) {
      const { data } = await db.from('achievements_unlocked').select('achievement_id').eq('wallet', wallet);
      return ((data || []) as { achievement_id: string }[]).map((r) => r.achievement_id);
    },
    async unlocks(wallet) {
      const { data } = await db.from('achievements_unlocked').select('achievement_id, unlocked_at, nft_token_id, tx_hash').eq('wallet', wallet);
      return (data || []) as UnlockRow[];
    },
    async addUnlock(row) {
      const { error } = await db.from('achievements_unlocked').insert(row);
      return !error;
    },
    async freezes(wallet) {
      const { data } = await db.from('perk_inventory').select('balance').eq('wallet', wallet).eq('perk_id', FREEZE_ITEM).limit(1);
      return data && data.length > 0 ? Math.max(0, Number(data[0].balance) || 0) : 0;
    },
    async user(wallet) {
      const { data } = await db.from('users').select('xp, play_streak, last_play_date, claim_streak, claim_streak_best, last_claim_date').eq('wallet_address', wallet).limit(1);
      return data && data.length > 0 ? (data[0] as UserRow) : null;
    },
    async setXp(wallet, xp) {
      await db.from('users').update({ xp }).eq('wallet_address', wallet);
    },
    async setClaimStreak(wallet, streak, date, best) {
      const payload: Record<string, unknown> = { wallet_address: wallet, claim_streak: streak, last_claim_date: date };
      if (typeof best === 'number') payload.claim_streak_best = best;
      const { error } = await db.from('users').upsert(payload, { onConflict: 'wallet_address' });
      // Graceful fallback if claim_streak_best column hasn't been migrated yet
      if (error && typeof best === 'number') {
        await db.from('users').upsert({ wallet_address: wallet, claim_streak: streak, last_claim_date: date }, { onConflict: 'wallet_address' });
      }
    },
    async logDailyClaim(row) {
      const { error } = await db.from('daily_g_claims').upsert(row, { onConflict: 'wallet_address,claim_date', ignoreDuplicates: true });
      return !error;
    },
    async claimMilestones(wallet) {
      const { data, error } = await db
        .from('claim_streak_milestones')
        .select('milestone_day, reward_g, status, tx_hash, created_at')
        .eq('wallet_address', wallet)
        .order('milestone_day', { ascending: true });
      if (error || !Array.isArray(data)) return [];
      return (data as ClaimMilestoneRow[]).map((r) => ({
        milestone_day: Number(r.milestone_day),
        reward_g: Number(r.reward_g),
        status: String(r.status || 'pending'),
        tx_hash: r.tx_hash ?? null,
        created_at: r.created_at,
      }));
    },
    async claimBonusTotalToday(date) {
      const { data, error } = await db
        .from('claim_streak_milestones')
        .select('reward_g')
        .gte('created_at', `${date}T00:00:00.000Z`)
        .neq('status', 'capped');
      if (error || !Array.isArray(data)) return 0;
      return (data as { reward_g: number }[]).reduce((acc, r) => acc + (Number(r.reward_g) || 0), 0);
    },
    async awardClaimMilestone(row) {
      const { error } = await db.from('claim_streak_milestones').insert(row);
      return !error;
    },
    async grantStreakFreeze(wallet, maxHeld = 2) {
      const { data } = await db.from('perk_inventory').select('balance').eq('wallet', wallet).eq('perk_id', FREEZE_ITEM).limit(1);
      const cur = data && data.length > 0 ? Math.max(0, Number(data[0].balance) || 0) : 0;
      if (cur >= maxHeld) return false;
      const { error } = await db.from('perk_inventory').upsert(
        { wallet, perk_id: FREEZE_ITEM, balance: cur + 1, updated_at: new Date().toISOString() },
        { onConflict: 'wallet,perk_id' },
      );
      return !error;
    },
    async levelRewardClaims(wallet) {
      const { data, error } = await db
        .from('level_reward_claims')
        .select('level_tier, reward_g, status, tx_hash, created_at')
        .eq('wallet_address', wallet)
        .order('level_tier', { ascending: true });
      if (error || !Array.isArray(data)) throw new Error('Cannot load reward history');
      return (data as LevelRewardRow[]).map((r) => ({
        level_tier: Number(r.level_tier),
        reward_g: Number(r.reward_g),
        status: String(r.status || 'pending'),
        tx_hash: r.tx_hash ?? null,
        created_at: r.created_at,
      }));
    },
    async levelRewardTotalToday(date) {
      const { data, error } = await db
        .from('level_reward_claims')
        .select('reward_g')
        .gte('created_at', `${date}T00:00:00.000Z`)
        .neq('status', 'capped');
      if (error || !Array.isArray(data)) return 0;
      return (data as { reward_g: number }[]).reduce((acc, r) => acc + (Number(r.reward_g) || 0), 0);
    },
    async pendingRewardsTotalG() {
      const [c, l] = await Promise.all([
        db.from('claim_streak_milestones').select('reward_g').eq('status', 'pending'),
        db.from('level_reward_claims').select('reward_g').eq('status', 'pending'),
      ]);
      const sum = (rows: unknown) => (Array.isArray(rows) ? (rows as { reward_g: number }[]).reduce((a, r) => a + (Number(r.reward_g) || 0), 0) : 0);
      return sum(c.data) + sum(l.data);
    },
    async awardLevelReward(row) {
      const { error } = await rewardWriter.from('level_reward_claims').insert(automatic ? { ...row, automatic: true } : row);
      if (error && error.code !== '23505') throw new Error('Cannot save reward request');
      return !error;
    },
    async bestScore(wallet, game) {
      const { data } = await db.from('scores').select('id, score').eq('wallet_address', wallet).eq('game', game).order('score', { ascending: false }).limit(1);
      return data && data.length > 0 ? (data[0] as { id: unknown; score: number }) : null;
    },
    // A write that fails must be HEARD: these three used to fail in silence, which
    // is how a run could reach the chain and leave no row here. They still do not
    // stop the save (the player keeps their XP and missions); they say so loudly.
    async insertScore(entry) {
      const { error } = await db.from('scores').insert(entry);
      if (error) console.error(`🚨 scores insert FAILED · ${entry.game} · ${String(entry.wallet_address).slice(0, 10)}… · ${error.message ?? 'unknown'}`);
    },
    // Only the columns the old insert wrote. The scores table is not in the
    // migrations folder, so no column is assumed that the insert did not use.
    async replaceScore(id, entry) {
      const { error } = await db.from('scores').update(entry).eq('id', id);
      if (error) console.error(`🚨 scores update FAILED · ${entry.game} · ${String(entry.wallet_address).slice(0, 10)}… · ${error.message ?? 'unknown'}`);
    },
    async addActivity(row) {
      const { error } = await db.from('activity').insert(row);
      if (error) console.error(`🚨 activity insert FAILED · ${row.game} · ${String(row.wallet_address).slice(0, 10)}… · ${error.message ?? 'unknown'}`);
    },
    async feed(wallet, limit) {
      const { data, error } = await db.from('notifications_feed').select('id, wallet_address, category, title, body, url, tag, sent_at').or(`wallet_address.eq.${wallet},wallet_address.is.null`).order('sent_at', { ascending: false }).limit(limit);
      return error ? { ok: false, rows: [], reason: String(error.message || error) } : { ok: true, rows: (data || []) as FeedRow[] };
    },
    async isEnrolled(wallet) {
      const { data } = await db.from('season_v1_players').select('wallet').ilike('wallet', wallet).maybeSingle();
      return !!data;
    },
    async addClaimPoints(wallet, date) {
      await db.from('season_v1_points').insert({ wallet, action_type: 'daily_claim', points: 5, ref: `claim:${date}` });
    },
  };
}
