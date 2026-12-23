'use server';

import { tokenPrimaryWallet } from '@/lib/server/authProof';
import { verifyMessage } from 'viem';

// ─── Daily G$ Claim Streak server actions ────────────────────────────────────
// Mirrors actions/missions.ts: caller proves control of the wallet (Privy token
// or MiniPay signed message), and only then does the server forward to
// POST /api/record-claim with INTERNAL_SECRET.

const BACKEND_URL     = process.env.BACKEND_URL || 'http://localhost:3005';
const INTERNAL_SECRET = process.env.INTERNAL_SECRET;

export interface RecordClaimResult {
  ok?: boolean;
  error?: string;
  claimStreak?: number;
  claimStreakBest?: number;
  alreadyClaimed?: boolean;
  unlockedMilestone?: { day: number; rewardG: number; label: string; status: 'pending' | 'capped' } | null;
  veteranBonus?: { day: number; xpAwarded: number; freezeGranted: boolean } | null;
}

async function verifyMiniPayClaimSig(
  sig: string,
  message: string,
  claimedAddress: string,
): Promise<boolean> {
  try {
    const parts = message.split('|');
    if (parts.length !== 3 || parts[0] !== 'GameArena' || parts[1] !== 'daily-claim') return false;
    const ts = parseInt(parts[2], 10);
    if (isNaN(ts) || Date.now() - ts > 5 * 60 * 1000) return false;
    return await verifyMessage({
      address: claimedAddress as `0x${string}`,
      message,
      signature: sig as `0x${string}`,
    });
  } catch {
    return false;
  }
}

async function forwardRecordClaim(wallet: string, txHash?: string | null, amountG?: number | null): Promise<RecordClaimResult> {
  const res = await fetch(`${BACKEND_URL}/api/record-claim`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-internal-secret': INTERNAL_SECRET ?? '',
    },
    body: JSON.stringify({
      walletAddress: wallet,
      txHash: txHash ?? undefined,
      amountG: typeof amountG === 'number' && Number.isFinite(amountG) ? amountG : undefined,
    }),
    cache: 'no-store',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) return { error: String(data?.error || 'record_failed') };
  return {
    ok: true,
    claimStreak: Number(data?.claimStreak ?? 0),
    claimStreakBest: Number(data?.claimStreakBest ?? 0),
    alreadyClaimed: Boolean(data?.alreadyClaimed),
    unlockedMilestone: data?.unlockedMilestone ?? null,
    veteranBonus: data?.veteranBonus ?? null,
  };
}

export async function recordDailyClaim(
  accessToken: string,
  wallet: string,
  txHash?: string | null,
  amountG?: number | null,
): Promise<RecordClaimResult> {
  if (!/^0x[0-9a-fA-F]{40}$/.test(wallet)) return { error: 'bad_wallet' };
  if (!(await tokenPrimaryWallet(accessToken, wallet))) return { error: 'auth_failed' };
  return forwardRecordClaim(wallet, txHash, amountG);
}

export async function recordDailyClaimMiniPay(
  sig: string,
  message: string,
  wallet: string,
  txHash?: string | null,
  amountG?: number | null,
): Promise<RecordClaimResult> {
  if (!/^0x[0-9a-fA-F]{40}$/.test(wallet)) return { error: 'bad_wallet' };
  if (!(await verifyMiniPayClaimSig(sig, message, wallet))) return { error: 'auth_failed' };
  return forwardRecordClaim(wallet, txHash, amountG);
}

// ─── Level-Unlock G$ Reward claim server actions (LV 5/10/20/35/50) ─────────
export interface ClaimLevelRewardResult {
  ok?: boolean;
  error?: string;
  claimedTier?: { level: number; rewardG: number; title: string; status: string };
}

async function verifyMiniPayLevelSig(
  sig: string,
  message: string,
  claimedAddress: string,
  level: number,
): Promise<boolean> {
  try {
    const parts = message.split('|');
    if (parts.length !== 4 || parts[0] !== 'GameArena' || parts[1] !== 'level-reward') return false;
    if (parseInt(parts[2], 10) !== level) return false;
    const ts = parseInt(parts[3], 10);
    if (isNaN(ts) || Date.now() - ts > 5 * 60 * 1000) return false;
    return await verifyMessage({
      address: claimedAddress as `0x${string}`,
      message,
      signature: sig as `0x${string}`,
    });
  } catch {
    return false;
  }
}

async function forwardLevelClaim(wallet: string, level: number): Promise<ClaimLevelRewardResult> {
  const res = await fetch(`${BACKEND_URL}/api/level-rewards/claim`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-internal-secret': INTERNAL_SECRET ?? '',
    },
    body: JSON.stringify({ wallet, level }),
    cache: 'no-store',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) return { error: String(data?.error || 'claim_failed') };
  return { ok: true, claimedTier: data?.claimedTier };
}

export async function claimLevelReward(
  accessToken: string,
  wallet: string,
  level: number,
): Promise<ClaimLevelRewardResult> {
  if (!/^0x[0-9a-fA-F]{40}$/.test(wallet)) return { error: 'bad_wallet' };
  if (!(await tokenPrimaryWallet(accessToken, wallet))) return { error: 'auth_failed' };
  return forwardLevelClaim(wallet, level);
}

export async function claimLevelRewardMiniPay(
  sig: string,
  message: string,
  wallet: string,
  level: number,
): Promise<ClaimLevelRewardResult> {
  if (!/^0x[0-9a-fA-F]{40}$/.test(wallet)) return { error: 'bad_wallet' };
  if (!(await verifyMiniPayLevelSig(sig, message, wallet, level))) return { error: 'auth_failed' };
  return forwardLevelClaim(wallet, level);
}
