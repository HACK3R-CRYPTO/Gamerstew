"use client";

// ─── Today's Daily Drop · 1 rotating item/day priced around 1 day of G$ ─────
// GoodBuilders Season 5 · Build Milestone 2.
// Gives players something worth spending their daily claimed G$ on right away.
// Always rotates live PerkShop consumables (50–100 G$) so purchases settle
// on-chain with the 20% GoodDollar UBI split AND even maxed-out LV 50+ veterans
// who own every cosmetic and habitat can buy & stack today's drop.

import { useEffect, useState } from "react";
import { useAccount } from "wagmi";
import { getPerk } from "@/lib/perks";
import { usePerks } from "@/hooks/usePerks";

const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:3005";
const DISPLAY = '"Melon Pop", "Fredoka", system-ui, sans-serif';
const BODY = 'ui-sans-serif, system-ui, -apple-system, "SF Pro Text", sans-serif';

interface DailyDropResponse {
  date: string;
  secondsUntilReset: number;
  item: {
    perkId: number;
    name: string;
    gameLabel: string;
    emoji: string;
    priceG: number;
    blurb: string;
    pitch: string;
  };
  claimedToday?: boolean;
  claimStreak?: number;
}

function fmtCountdown(sec: number): string {
  const s = Math.max(0, sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

export default function DailyDropCard({ isDesktop, guest }: { isDesktop?: boolean; guest?: boolean }) {
  const { address } = useAccount();
  const { buyAndStock, stock, gBalance } = usePerks();
  const [drop, setDrop] = useState<DailyDropResponse | null>(null);
  const [secLeft, setSecLeft] = useState(0);
  const [buying, setBuying] = useState(false);
  const [status, setStatus] = useState<{ kind: "ok" | "err"; msg: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    const url = address ? `${BACKEND_URL}/api/daily-drop/${address}` : `${BACKEND_URL}/api/daily-drop`;
    fetch(url)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: DailyDropResponse | null) => {
        if (!cancelled && d?.item) {
          setDrop(d);
          setSecLeft(Number(d.secondsUntilReset ?? 0));
        }
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [address]);

  useEffect(() => {
    if (secLeft <= 0) return;
    const t = setInterval(() => setSecLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(t);
  }, [secLeft > 0]);

  if (!drop) return null;

  const perk = getPerk(drop.item.perkId);
  if (!perk) return null;

  const owned = stock[perk.id] ?? 0;
  const isBuying = buying;
  const canAfford = gBalance >= perk.priceG$;

  const handleBuy = async () => {
    if (guest || isBuying) return;
    setStatus(null);
    setBuying(true);
    try {
      await buyAndStock(perk);
      setStatus({ kind: "ok", msg: `Added ${drop.item.name} to your bag! 20% went to the GoodDollar UBI pool.` });
    } catch (e) {
      setStatus({ kind: "err", msg: e instanceof Error ? e.message : "Purchase failed" });
    } finally {
      setBuying(false);
    }
  };

  return (
    <section
      aria-label="Today's Daily Drop"
      style={{
        position: "relative",
        borderRadius: 22,
        padding: isDesktop ? "20px 24px" : "16px 16px",
        background: "linear-gradient(135deg, #2e1065 0%, #4c1d95 58%, #6d28d9 100%)",
        color: "#ffffff",
        boxShadow: "0 14px 32px -14px rgba(76,29,149,0.65), inset 0 1px 0 rgba(255,255,255,0.22)",
        overflow: "hidden",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
        <div style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "4px 10px", borderRadius: 999, background: "rgba(251,191,36,0.2)", border: "1px solid rgba(251,191,36,0.55)", fontSize: 11, fontWeight: 800, letterSpacing: "0.08em", color: "#fde68a", fontFamily: BODY }}>
          ⚡ TODAY&apos;S DAILY DROP · 1 ITEM / DAY
        </div>
        <div style={{ fontSize: 11.5, fontWeight: 700, color: "rgba(233,213,255,0.92)", fontFamily: BODY }}>
          Rotates in {fmtCountdown(secLeft)}
        </div>
      </div>

      <div style={{ display: "flex", flexDirection: isDesktop ? "row" : "column", alignItems: isDesktop ? "center" : "stretch", justifyContent: "space-between", gap: 14 }}>
        <div style={{ display: "flex", alignItems: "flex-start", gap: 12, flex: 1, minWidth: 0 }}>
          <div style={{ width: 52, height: 52, borderRadius: 16, background: "rgba(255,255,255,0.14)", border: "1px solid rgba(255,255,255,0.22)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 26, flexShrink: 0 }}>
            {drop.item.emoji}
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase", color: "#ddd6fe", fontFamily: BODY }}>
              {drop.item.gameLabel} · {drop.item.pitch}
            </div>
            <div style={{ fontFamily: DISPLAY, fontSize: isDesktop ? 22 : 19, lineHeight: 1.15, marginTop: 2 }}>
              {drop.item.name}
            </div>
            <p style={{ margin: "4px 0 0", fontSize: 13, lineHeight: 1.4, color: "rgba(243,232,255,0.88)", fontFamily: BODY }}>
              {drop.item.blurb}
            </p>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
              <span style={{ fontSize: 11, fontWeight: 700, padding: "3px 8px", borderRadius: 999, background: "rgba(16,185,129,0.22)", border: "1px solid rgba(110,231,183,0.45)", color: "#a7f3d0", fontFamily: BODY }}>
                20% → GoodDollar UBI
              </span>
              {!guest && (
                <span style={{ fontSize: 11, fontWeight: 700, padding: "3px 8px", borderRadius: 999, background: "rgba(255,255,255,0.12)", color: "#ede9fe", fontFamily: BODY }}>
                  In bag: {owned} · Stackable
                </span>
              )}
              {drop.claimStreak && drop.claimStreak > 0 ? (
                <span style={{ fontSize: 11, fontWeight: 700, padding: "3px 8px", borderRadius: 999, background: "rgba(251,191,36,0.2)", color: "#fde68a", fontFamily: BODY }}>
                  🔥 {drop.claimStreak}d G$ streak
                </span>
              ) : null}
            </div>
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", alignItems: isDesktop ? "flex-end" : "stretch", gap: 6, flexShrink: 0 }}>
          <button
            onClick={handleBuy}
            disabled={guest || isBuying || (!guest && !canAfford)}
            style={{
              minHeight: 46,
              padding: "0 20px",
              borderRadius: 14,
              border: "none",
              cursor: guest || isBuying || (!guest && !canAfford) ? "not-allowed" : "pointer",
              fontFamily: DISPLAY,
              fontSize: 16,
              color: "#22104f",
              background: "linear-gradient(180deg, #fde047, #f59e0b)",
              boxShadow: "0 4px 0 #b45309",
              opacity: guest || (!guest && !canAfford) ? 0.65 : 1,
              whiteSpace: "nowrap",
            }}
          >
            {guest ? `${drop.item.priceG} G$ · Sign in to buy` : isBuying ? "Buying…" : !canAfford ? `Need ${drop.item.priceG} G$` : `Grab for ${drop.item.priceG} G$`}
          </button>
          <span style={{ fontSize: 11, color: "rgba(233,213,255,0.8)", textAlign: isDesktop ? "right" : "center", fontFamily: BODY }}>
            {drop.claimedToday ? "Spend today’s claimed G$ right away" : "Claim daily G$ to cover today’s drop"}
          </span>
        </div>
      </div>

      {status && (
        <div style={{ marginTop: 10, padding: "8px 12px", borderRadius: 12, fontSize: 12.5, fontWeight: 600, fontFamily: BODY, background: status.kind === "ok" ? "rgba(16,185,129,0.22)" : "rgba(239,68,68,0.22)", border: `1px solid ${status.kind === "ok" ? "rgba(110,231,183,0.5)" : "rgba(252,165,165,0.5)"}`, color: "#fff" }}>
          {status.msg}
        </div>
      )}
    </section>
  );
}
