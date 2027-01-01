"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

interface KickoffSummary {
  phase: "draft" | "registration" | "live" | "ended";
  startsAt: string | null;
  endsAt: string | null;
  day: number;
  entrants: number;
}

function fmtClock(iso: string | null, nowMs: number): string | null {
  if (!iso) return null;
  const target = Date.parse(iso);
  if (!Number.isFinite(target)) return null;
  const s = Math.max(0, Math.floor((target - nowMs) / 1000));
  if (s <= 0) return null;
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return d > 0 ? `${d}d ${pad(h)}h ${pad(m)}m ${pad(sec)}s` : `${pad(h)}h ${pad(m)}m ${pad(sec)}s`;
}

export default function KickoffTeaser({ isDesktop }: { isDesktop?: boolean }) {
  const [data, setData] = useState<KickoffSummary | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    let cancelled = false;
    fetch("/api/kickoff", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: KickoffSummary | null) => {
        if (!cancelled && d && d.phase) setData(d);
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);

  const targetIso = data?.phase === "live" ? data.endsAt : data?.phase === "registration" ? data.startsAt : null;
  useEffect(() => {
    if (!targetIso) return;
    const t = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, [targetIso]);

  if (!data || data.phase === "ended") return null;

  const clock = fmtClock(targetIso, nowMs);
  const tag =
    data.phase === "live"
      ? `LIVE · DAY ${data.day || 1} OF 9`
      : data.phase === "registration"
        ? "REGISTRATION OPEN · 9-DAY EVENT"
        : "COMING SOON · 9-DAY EVENT";

  return (
    <Link
      href="/tournament"
      style={{
        display: "flex",
        flexDirection: isDesktop ? "row" : "column",
        alignItems: isDesktop ? "center" : "stretch",
        justifyContent: "space-between",
        gap: 14,
        padding: isDesktop ? "20px 24px" : "16px 18px",
        borderRadius: 22,
        textDecoration: "none",
        color: "#ffffff",
        background: "linear-gradient(125deg, #240b52 0%, #4c1d95 55%, #6d28d9 100%)",
        border: "1px solid rgba(251,191,36,0.4)",
        boxShadow: "0 14px 32px -16px rgba(76,29,149,0.65)",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 14, minWidth: 0 }}>
        <div
          style={{
            width: 50,
            height: 50,
            borderRadius: 16,
            background: "rgba(251,191,36,0.16)",
            border: "1px solid rgba(251,191,36,0.45)",
            display: "grid",
            placeItems: "center",
            flexShrink: 0,
          }}
        >
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#fde047" strokeWidth="1.9" strokeLinejoin="round" aria-hidden="true">
            <path d="M7 3h10v6a5 5 0 0 1-10 0ZM7 5H3q0 7 5 7M17 5h4q0 7-5 7M12 14v5m-5 2q5-4 10 0Z" />
          </svg>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 10.5, fontWeight: 900, letterSpacing: "0.14em", color: "#fde68a", textTransform: "uppercase" }}>
            {tag}
          </div>
          <div style={{ fontFamily: '"Melon Pop", "Fredoka", system-ui, sans-serif', fontSize: isDesktop ? 24 : 20, lineHeight: 1.12, marginTop: 3 }}>
            2027 Kickoff Tournament
          </div>
          <div style={{ fontSize: 13, color: "rgba(243,232,255,0.88)", marginTop: 4 }}>
            Two leaderboards: Gameplay + Invite Challenge · {data.entrants.toLocaleString("en-US")} registered
          </div>
        </div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", alignItems: isDesktop ? "flex-end" : "stretch", gap: 6, flexShrink: 0 }}>
        {clock && (
          <div
            style={{
              padding: "6px 12px",
              borderRadius: 999,
              background: "rgba(15,4,42,0.5)",
              border: "1px solid rgba(253,224,71,0.45)",
              fontSize: 12.5,
              fontWeight: 800,
              fontVariantNumeric: "tabular-nums",
              color: "#fde047",
              textAlign: "center",
              whiteSpace: "nowrap",
            }}
          >
            {data.phase === "live" ? "Ends in " : "Starts in "}
            {clock}
          </div>
        )}
        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "9px 18px",
            borderRadius: 12,
            background: "linear-gradient(180deg, #fde047, #f59e0b)",
            color: "#220b52",
            fontFamily: '"Melon Pop", "Fredoka", system-ui, sans-serif',
            fontSize: 15,
            boxShadow: "0 3px 0 #b45309",
            whiteSpace: "nowrap",
          }}
        >
          {data.phase === "live" ? "Open standings →" : "Enter free →"}
        </span>
      </div>
    </Link>
  );
}
