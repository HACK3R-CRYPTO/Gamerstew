"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useAccount, useSignMessage } from "wagmi";
import { useAuth } from "@/hooks/useAuth";
import { useIsMiniPay } from "@/hooks/useMiniPay";
import { useSelfVerification } from "@/contexts/SelfVerificationContext";
import { claimLevelReward, claimLevelRewardMiniPay } from "@/app/actions/claim";
import { playClick } from "@/hooks/useAppAudio";
import styles from "./LevelRewardsRoad.module.css";

const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:3005";

interface Tier {
  level: number;
  rewardG: number;
  txHash?: string;
  status: "pending" | "claimed" | "claimable" | "needs_activity" | "locked";
  payoutStatus: string | null;
  levelsAway: number;
  gamesAway: number;
  streakDaysAway: number;
  requiredStreak: number;
}

interface Rewards {
  road: { playerLevel: number; bestClaimStreak: number; tiers: Tier[] };
  treasuryAvailableG: number | null;
}

interface Props {
  compact?: boolean;
  hasPass?: boolean;
  onNavigate?: () => void;
  onDaily?: () => void;
  refreshKey?: number;
}

function payout(status: string | null) {
  switch (status) {
    case "paid": return "Paid";
    case "pending": return "Payment pending · No transfer confirmed";
    case "capped": return "Payout capped";
    case "failed": return "Payout failed. Contact support with your level and wallet address.";
    default: return "Payment unconfirmed";
  }
}

export default function LevelRewardsRoad(props: Props) {
  const { address } = useAccount();
  // A new wallet must never inherit a selection, response or receipt.
  return address ? <WalletRoad key={address} {...props} address={address} /> : null;
}

function WalletRoad({ address, compact, hasPass, onNavigate, onDaily, refreshKey }: Props & { address: string }) {
  const router = useRouter();
  const trailId = useId();
  const viewport = useRef<HTMLDivElement>(null);
  const isMiniPay = useIsMiniPay();
  const { getAccessToken } = useAuth();
  const { signMessageAsync } = useSignMessage();
  const { isVerified, isVerificationResolved } = useSelfVerification();
  const [data, setData] = useState<Rewards>();
  const [selection, select] = useState<number>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [failed, setFailed] = useState(false);
  const [revision, reload] = useState(0);
  const [receipts, setReceipts] = useState<number[]>([]);

  useEffect(() => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    let current = true;
    setFailed(false);
    fetch(`${BACKEND_URL}/api/level-rewards/${address}`, { signal: controller.signal, cache: "no-store" })
      .then(async response => {
        if (!response.ok) throw new Error();
        const result: Rewards = await response.json();
        if (!Array.isArray(result?.road?.tiers) || !result.road.tiers.length) throw new Error();
        if (current) setData(result);
      })
      .catch(() => { if (current) setFailed(true); })
      .finally(() => clearTimeout(timeout));
    return () => {
      current = false;
      clearTimeout(timeout);
      controller.abort();
    };
  }, [address, refreshKey, revision]);

  // Check for settlement while the road is visible. Back off to manual refresh
  // after two minutes so a delayed treasury never causes endless polling.
  const awaitingPayment = data?.road.tiers.some(t => t.status !== "claimed" &&
    (t.payoutStatus === "pending" || receipts.includes(t.level)));
  useEffect(() => {
    if (!awaitingPayment) return;
    let attempts = 0;
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      reload(value => value + 1);
      if (++attempts >= 8) window.clearInterval(timer);
    }, 15000);
    return () => window.clearInterval(timer);
  }, [awaitingPayment, receipts]);

  const retry = () => reload(value => value + 1);
  const refresh = <button className={styles.retry} type="button" onClick={retry}>Refresh</button>;
  // Only pan the road. Never scroll the profile or the surrounding dialog.
  useEffect(() => {
    const el = viewport.current;
    if (!el) return;
    const reveal = () => {
      const stop = el.querySelector<HTMLButtonElement>('[aria-pressed="true"]');
      if (stop) el.scrollLeft = stop.offsetLeft - el.clientWidth / 2;
    };
    reveal();
    const observer = new ResizeObserver(reveal);
    observer.observe(el);
    return () => observer.disconnect();
  }, [data, selection]);

  if (!data) return (
    <div className={styles.notice} role="status">
      {failed ? <>Rewards unavailable. {refresh}</> : "Loading rewards…"}
    </div>
  );

  const { road, treasuryAvailableG } = data;
  // The claim endpoint can succeed before the read endpoint reflects the payout.
  const tiers = road.tiers.map((t): Tier => {
    if (t.status === "claimed" && t.payoutStatus === "paid" && /^0x[0-9a-f]{64}$/i.test(t.txHash ?? "")) return t;
    if (t.status === "claimed" || t.status === "pending" || receipts.includes(t.level)) {
      return { ...t, status: "pending", payoutStatus: t.payoutStatus === "paid" ? "unconfirmed" : t.payoutStatus ?? "pending" };
    }
    return t;
  });
  const tier = tiers.find(t => t.level === selection)
    ?? tiers.find(t => t.status === "claimable")
    ?? tiers.find(t => t.status !== "claimed")
    ?? tiers[tiers.length - 1];
  const requested = tier.status === "claimed" || tier.status === "pending";
  const ready = tier.status === "claimable";
  const lowPool = ready && treasuryAvailableG != null && treasuryAvailableG < tier.rewardG;
  const play = tier.gamesAway > 0 || tier.levelsAway > 0;
  const goals = [
    tier.levelsAway > 0 && `Reach level ${tier.level}`,
    tier.gamesAway > 0 && `${tier.gamesAway} more win${tier.gamesAway === 1 ? "" : "s"}`,
    tier.streakDaysAway > 0 && `Best daily G$ streak ${road.bestClaimStreak}/${tier.requiredStreak} days`,
  ].filter(Boolean).join(" · ");
  const needsPass = compact && hasPass === false;
  const checking = !isVerificationResolved || (compact && hasPass === undefined);
  const eligibility = checking ? "Checking eligibility…" : needsPass ? "GamePass required"
    : !isVerified ? "Verification required" : "Ready to claim";
  const action = !ready ? (play ? "Play games" : "Daily G$")
    : busy ? "Claiming…" : checking ? "Checking…" : needsPass ? "Finish setup"
    : isVerified ? "Claim reward" : "Verify to claim";

  function navigate(path: string) {
    onNavigate?.();
    router.push(path);
  }

  async function activate() {
    if (busy || requested || lowPool) return;
    playClick();
    if (!ready) {
      if (!play && onDaily) return onDaily();
      return navigate(play ? "/dashboard" : "/dashboard?claim=1");
    }
    if (checking) return;
    if (needsPass) return navigate("/home?ob=1");
    if (!isVerified) return navigate("/verify?next=%2Fprofile");
    setBusy(true);
    setError("");
    try {
      let result;
      if (isMiniPay) {
        const message = `GameArena|level-reward|${tier.level}|${Date.now()}`;
        const signature = await signMessageAsync({ message });
        result = await claimLevelRewardMiniPay(signature, message, address, tier.level);
      } else {
        const token = await getAccessToken();
        if (!token) return setError("Please sign in again to claim.");
        result = await claimLevelReward(token, address, tier.level);
      }
      if (!result.ok) return setError(result.error || "Couldn’t claim. Try again.");
      select(tier.level);
      setReceipts(previous => [...previous, tier.level]);
      retry();
    } catch {
      setError("Claim interrupted. Check your rewards before trying again.");
      retry();
    } finally {
      setBusy(false);
    }
  }

  // The road and its buttons share the same coordinates. Browsing a future
  // chest never changes how far the player has travelled.
  const stops = tiers.map((item, index) => ({
    ...item, x: (index + 0.5) * 100 / tiers.length, y: index % 2 ? 42 : 64,
  }));
  const path = stops.map(({ x, y }, i) => {
    if (!i) return `M-5 47 C0 47 2 ${y} ${x} ${y}`;
    const previous = stops[i - 1];
    const mid = (previous.x + x) / 2;
    return `C${mid} ${previous.y} ${mid} ${y} ${x} ${y}`;
  }).join(" ");
  const next = stops.findIndex(t => t.level > road.playerLevel);
  const from = stops[next - 1] ?? { x: 0, level: 0 };
  const progress = next < 0 ? 100 : from.x + (stops[next].x - from.x)
    * (road.playerLevel - from.level) / (stops[next].level - from.level);

  const index = tiers.indexOf(tier);
  function choose(level: number) {
    playClick();
    select(level);
    setError("");
  }

  return (
    <section className={styles.road} aria-label="Reward Road">
      <div className={styles.layout}>
        <div className={styles.heading}>
          <h2>Reward Road</h2>
          <div className={styles.arrows}>
            <button type="button" aria-label="Previous reward" disabled={busy || index === 0}
              onClick={() => choose(tiers[index - 1].level)}>‹</button>
            <button type="button" aria-label="Next reward" disabled={busy || index === tiers.length - 1}
              onClick={() => choose(tiers[index + 1].level)}>›</button>
          </div>
        </div>
        <div className={styles.viewport} ref={viewport}>
            <div className={styles.steps} role="group" aria-label="Reward levels">
              <svg className={styles.trail} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                <path d={path} className={styles.edge} />
                <path d={path} className={styles.paving} />
                <defs>
                  <clipPath id={trailId}>
                    <rect x="-10" width={progress + 10} height="100" />
                  </clipPath>
                </defs>
                <path d={path} className={styles.lit} clipPath={`url(#${trailId})`} />
                <path d={path} className={styles.dashes} />
              </svg>
              {stops.map(t => {
                const opened = t.status === "claimed";
                const available = t.status === "claimable";
                const chest = opened ? "opened" : available ? "ready" : "locked";
                const state = opened || t.status === "pending" ? payout(t.payoutStatus) : available ? "Ready to claim"
                  : t.status === "needs_activity" ? "Level reached" : "Level locked";
                return (
                  <button key={t.level} type="button" aria-pressed={tier.level === t.level}
                    style={{ left: `${t.x}%`, top: `${t.y}%` }}
                    aria-label={`Level ${t.level}, ${t.rewardG} G$, ${state}`}
                    title={state} disabled={busy} data-state={t.status}
                    onClick={() => choose(t.level)}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={`/rewards/chest-${chest}.png`} alt="" />
                    <span>{opened ? "✓ " : t.status === "pending" ? "◷ " : ""}LV {t.level}</span>
                  </button>
                );
              })}
            </div>
        </div>
        <div className={styles.controls}>
          <div className={styles.footer}>
            <div role="status" aria-atomic="true">
              <strong>Level {tier.level} · {tier.rewardG.toLocaleString("en-US")} G$</strong>
              <span>{requested ? payout(tier.payoutStatus) : lowPool ? "Pool refilling. Your reward is saved."
                : ready ? eligibility : goals}</span>
            </div>
            {tier.status === "claimed" ? (
              <a href={`https://celoscan.io/tx/${tier.txHash}`} target="_blank" rel="noopener noreferrer">View transfer</a>
            ) : requested || lowPool ? (!failed && refresh) : (
              <button type="button" className={styles.action} disabled={busy || (ready && checking)}
                onClick={activate}>{action}</button>
            )}
          </div>
          {error && <p role="alert">{error}</p>}
          {failed && <div role="alert">Couldn’t update rewards. {refresh}</div>}
        </div>
      </div>
    </section>
  );
}
