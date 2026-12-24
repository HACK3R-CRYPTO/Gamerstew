"use client";

// ─── Gamified 5,000 G$ Level-Unlock Trophy Road ──────────────────────────────
// LV 5 (250 G$) · LV 10 (500 G$) · LV 20 (1,000 G$) · LV 35 (1,250 G$) · LV 50 (2,000 G$).
// Retroactive-friendly: players who already passed any of these levels see
// pulsing golden chests ready to claim immediately (GoodDollar-verified +
// GamePass holders only, one-time per verified human identity).

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAccount, useSignMessage } from "wagmi";
import { useAuth } from "@/hooks/useAuth";
import { useIsMiniPay } from "@/hooks/useMiniPay";
import { useSelfVerification } from "@/contexts/SelfVerificationContext";
import { claimLevelReward, claimLevelRewardMiniPay } from "@/app/actions/claim";
import { playClick } from "@/hooks/useAppAudio";

const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:3005";
const DISPLAY = '"Melon Pop", "Fredoka", system-ui, sans-serif';
const BODY = 'ui-sans-serif, system-ui, -apple-system, "SF Pro Text", sans-serif';

interface RoadTier {
  level: number;
  requiredStreak: number;
  requiredGames: number;
  rewardG: number;
  title: string;
  emoji: string;
  status: "claimed" | "claimable" | "needs_activity" | "locked";
  payoutStatus: string | null;
  levelsAway: number;
  streakDaysAway: number;
  gamesAway: number;
}

interface RoadData {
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
  tiers: RoadTier[];
}

export default function LevelRewardsRoad({
  compact = false,
  onNavigate,
}: {
  compact?: boolean;
  onNavigate?: () => void;
}) {
  const router = useRouter();
  const { address } = useAccount();
  const isMiniPay = useIsMiniPay();
  const { getAccessToken } = useAuth();
  const { signMessageAsync } = useSignMessage();
  const { isVerified, isVerificationResolved } = useSelfVerification();

  const [road, setRoad] = useState<RoadData | null>(null);
  const [treasuryAvail, setTreasuryAvail] = useState<number | null>(null);
  const [claimingLevel, setClaimingLevel] = useState<number | null>(null);
  const [justClaimed, setJustClaimed] = useState<{ level: number; rewardG: number } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadRoad = useCallback(() => {
    if (!address) { setRoad(null); return; }
    fetch(`${BACKEND_URL}/api/level-rewards/${address}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.road) setRoad(d.road as RoadData);
        setTreasuryAvail(typeof d?.treasuryAvailableG === "number" ? d.treasuryAvailableG : null);
      })
      .catch(() => {});
  }, [address]);

  useEffect(() => { loadRoad(); }, [loadRoad]);

  if (!address || !road) return null;

  const handleClaim = async (tier: RoadTier) => {
    if (claimingLevel !== null) return;
    playClick();
    setErrorMsg(null);
    if (isVerificationResolved && !isVerified) {
      onNavigate?.();
      router.push(`/verify?next=${encodeURIComponent("/profile")}`);
      return;
    }
    setClaimingLevel(tier.level);
    try {
      let res;
      if (isMiniPay) {
        const message = `GameArena|level-reward|${tier.level}|${Date.now()}`;
        const sig = await signMessageAsync({ message });
        res = await claimLevelRewardMiniPay(sig, message, address, tier.level);
      } else {
        const token = await getAccessToken();
        if (!token) { setErrorMsg("Please sign in again to claim."); setClaimingLevel(null); return; }
        res = await claimLevelReward(token, address, tier.level);
      }
      if (res?.ok) {
        setJustClaimed({ level: tier.level, rewardG: tier.rewardG });
        loadRoad();
        setTimeout(() => setJustClaimed(null), 4000);
      } else {
        setErrorMsg(res?.error || "Could not claim reward right now.");
      }
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : "Could not claim reward.");
    } finally {
      setClaimingLevel(null);
    }
  };

  return (
    <section
      aria-label="Level-Unlock G$ Rewards"
      style={{
        borderRadius: compact ? 18 : 22,
        padding: compact ? "14px 14px" : "18px 18px",
        background: "linear-gradient(180deg, #ffffff 0%, #faf5ff 100%)",
        border: "1px solid rgba(109,40,217,0.18)",
        boxShadow: "0 12px 28px -18px rgba(76,29,149,0.38)",
        position: "relative",
        overflow: "hidden",
      }}
    >
      <style>{`
        @keyframes lrPulse {
          0%, 100% { transform: translateY(0) scale(1); box-shadow: 0 4px 14px rgba(245,158,11,0.32); }
          50% { transform: translateY(-2px) scale(1.02); box-shadow: 0 8px 22px rgba(245,158,11,0.52); }
        }
        @keyframes lrPop {
          0% { transform: scale(0.85); opacity: 0; }
          60% { transform: scale(1.04); opacity: 1; }
          100% { transform: scale(1); opacity: 1; }
        }
      `}</style>

      {/* Header */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
        <div>
          <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: "0.12em", textTransform: "uppercase", color: "#6d28d9", fontFamily: BODY }}>
            🏆 5,000 G$ LEVEL ROAD · VERIFIED GAMEPASS
          </div>
          <div style={{ fontFamily: DISPLAY, fontSize: compact ? 17 : 20, color: "#22104f", marginTop: 2, lineHeight: 1.15 }}>
            {road.prestigeUnlocked
              ? "👑 All 5,000 G$ Level Tiers Claimed!"
              : road.claimableCount > 0
                ? `${road.claimableG.toLocaleString()} G$ Ready to Claim!`
                : road.needsActivityCount > 0 && road.nextTier
                  ? `LV ${road.nextTier.level} ✓ · Play & claim daily to open ${road.nextTier.rewardG.toLocaleString()} G$`
                  : road.nextTier
                    ? `${road.nextTier.levelsAway} LV to unlock ${road.nextTier.rewardG.toLocaleString()} G$`
                    : "Level up to earn 5,000 G$"}
          </div>
        </div>

        <div style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "5px 11px", borderRadius: 999, background: "#fef3c7", border: "1px solid #fcd34d", color: "#92400e", fontSize: 12, fontWeight: 800, fontFamily: BODY }}>
          <span>💰 {road.claimedG.toLocaleString()} / {road.totalPossibleG.toLocaleString()} G$</span>
        </div>
      </div>

      {/* Animated level progress rail */}
      <div style={{ marginTop: 12 }}>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, fontWeight: 700, color: "rgba(34,16,79,0.66)", fontFamily: BODY, marginBottom: 5 }}>
          <span>You are <b style={{ color: "#22104f" }}>LV {road.playerLevel}</b></span>
          <span>{road.nextTier ? `Next chest: LV ${road.nextTier.level} (${road.nextTier.rewardG.toLocaleString()} G$)` : "Max reward tier reached"}</span>
        </div>
        <div style={{ height: 9, borderRadius: 999, background: "#ede9fe", overflow: "hidden", position: "relative" }}>
          <div
            style={{
              height: "100%",
              width: `${Math.max(4, road.progressPct)}%`,
              borderRadius: 999,
              background: "linear-gradient(90deg, #7c3aed 0%, #a855f7 55%, #f59e0b 100%)",
              transition: "width 0.55s cubic-bezier(0.22, 1, 0.36, 1)",
            }}
          />
        </div>
      </div>

      {/* Celebration banner on claim */}
      {justClaimed && (
        <div style={{ marginTop: 10, padding: "9px 12px", borderRadius: 12, background: "linear-gradient(90deg, #dcfce7, #fef9c3)", border: "1px solid #4ade80", color: "#14532d", fontSize: 12.5, fontWeight: 800, fontFamily: BODY, animation: "lrPop 0.35s ease-out" }}>
          🎉 LV {justClaimed.level} chest opened! +{justClaimed.rewardG.toLocaleString()} G$ queued for your verified wallet.
        </div>
      )}

      {errorMsg && (
        <div style={{ marginTop: 10, padding: "8px 11px", borderRadius: 12, background: "#fef2f2", border: "1px solid #fecaca", color: "#991b1b", fontSize: 12, fontWeight: 700, fontFamily: BODY }}>
          {errorMsg}
        </div>
      )}

      {/* 5-node Trophy Road */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(92px, 1fr))",
          gap: 8,
          marginTop: 12,
        }}
      >
        {road.tiers.map((tier) => {
          const isClaimable = tier.status === "claimable";
          const isClaimed = tier.status === "claimed";
          const needsActivity = tier.status === "needs_activity";
          const isBusy = claimingLevel === tier.level;
          const vaultShort = treasuryAvail !== null && treasuryAvail < tier.rewardG;

          return (
            <div
              key={tier.level}
              style={{
                borderRadius: 16,
                padding: "10px 8px",
                textAlign: "center",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 6,
                background: isClaimed
                  ? "linear-gradient(180deg, #ecfdf5 0%, #d1fae5 100%)"
                  : isClaimable && !vaultShort
                    ? "linear-gradient(180deg, #fffbeb 0%, #fef3c7 100%)"
                    : needsActivity
                      ? "linear-gradient(180deg, #f5f3ff 0%, #ede9fe 100%)"
                      : "#ffffff",
                border: isClaimed
                  ? "1.5px solid #34d399"
                  : isClaimable && !vaultShort
                    ? "1.5px solid #f59e0b"
                    : needsActivity
                      ? "1.5px solid rgba(109,40,217,0.35)"
                      : "1px solid rgba(76,29,149,0.12)",
                animation: isClaimable && !vaultShort ? "lrPulse 2.2s ease-in-out infinite" : undefined,
                transition: "transform 0.15s ease",
              }}
            >
              <div style={{ fontSize: 10, fontWeight: 900, letterSpacing: "0.06em", color: isClaimed ? "#065f46" : isClaimable ? "#92400e" : "#6d28d9", fontFamily: BODY }}>
                LV {tier.level}{needsActivity ? " ✓" : ""}
              </div>
              <div style={{ fontSize: 22, lineHeight: 1, filter: tier.status === "locked" ? "grayscale(0.6) opacity(0.7)" : "none" }}>
                {isClaimed ? "✅" : tier.emoji}
              </div>
              <div style={{ fontFamily: DISPLAY, fontSize: 14.5, color: "#22104f", lineHeight: 1.1 }}>
                {tier.rewardG.toLocaleString()} G$
              </div>

              {isClaimed ? (
                <span style={{ fontSize: 10, fontWeight: 800, color: "#047857", fontFamily: BODY }}>
                  {tier.payoutStatus === "paid" ? "Paid ✓" : "Claimed ✓"}
                </span>
              ) : isClaimable ? (
                vaultShort ? (
                  <span style={{ fontSize: 9.5, fontWeight: 800, color: "#92400e", background: "#fef3c7", padding: "3px 6px", borderRadius: 8, fontFamily: BODY }}>
                    ⏳ Refilling
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleClaim(tier)}
                    style={{
                      width: "100%",
                      padding: "6px 6px",
                      borderRadius: 10,
                      border: "none",
                      cursor: isBusy ? "wait" : "pointer",
                      background: "linear-gradient(180deg, #7c3aed, #6d28d9)",
                      color: "#ffffff",
                      fontFamily: BODY,
                      fontSize: 11,
                      fontWeight: 800,
                      boxShadow: "0 2px 0 #4c1d95",
                    }}
                  >
                    {isBusy ? "…" : isVerificationResolved && !isVerified ? "Verify" : "Claim"}
                  </button>
                )
              ) : needsActivity ? (
                <div style={{ display: "flex", flexDirection: "column", gap: 2, fontSize: 9.5, fontWeight: 800, color: "#5b21b6", fontFamily: BODY }}>
                  <span>🔥 {Math.min(road.bestClaimStreak, tier.requiredStreak)}/{tier.requiredStreak}d G$</span>
                  <span>🏅 {Math.min(road.gamesPlayedSinceLaunch, tier.requiredGames)}/{tier.requiredGames} wins</span>
                </div>
              ) : (
                <span style={{ fontSize: 9.5, fontWeight: 700, color: "rgba(34,16,79,0.55)", fontFamily: BODY }}>
                  🔒 +{tier.levelsAway} LV · {tier.requiredStreak}d
                </span>
              )}
            </div>
          );
        })}
      </div>

      {/* Footer note explaining streak + real wins + verification requirement */}
      <div style={{ marginTop: 10, fontSize: 11, color: "rgba(34,16,79,0.62)", fontFamily: BODY, lineHeight: 1.4 }}>
        {road.needsActivityCount > 0
          ? "Already passed these levels? Verify with GoodDollar, score real wins (3–25, play-and-exit doesn’t count), and build your daily G$ streak (1d–30d) to open each chest."
          : "Verify with GoodDollar, win games (real scores only), and claim G$ daily to open all 5 chests (5,000 G$ total)."}
      </div>
    </section>
  );
}

