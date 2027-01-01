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

function fmtParts(iso: string | null, nowMs: number): { d: number; h: string; m: string; s: string } | null {
  if (!iso) return null;
  const target = Date.parse(iso);
  if (!Number.isFinite(target)) return null;
  const total = Math.max(0, Math.floor((target - nowMs) / 1000));
  if (total <= 0) return null;
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    d: Math.floor(total / 86400),
    h: pad(Math.floor((total % 86400) / 3600)),
    m: pad(Math.floor((total % 3600) / 60)),
    s: pad(total % 60),
  };
}

function MiniTrophyArt() {
  return (
    <svg width="64" height="64" viewBox="0 0 120 120" fill="none" aria-hidden="true" style={{ flexShrink: 0, filter: "drop-shadow(0 8px 16px rgba(0,0,0,0.38))" }}>
      <defs>
        <radialGradient id="kt-glow" cx="50%" cy="46%" r="50%">
          <stop offset="0%" stopColor="#fff7cc" stopOpacity="0.95" />
          <stop offset="48%" stopColor="#fbbf24" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#f472b6" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="kt-gold" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#fff9b8" />
          <stop offset="40%" stopColor="#ffd43b" />
          <stop offset="80%" stopColor="#f59e0b" />
          <stop offset="100%" stopColor="#b45309" />
        </linearGradient>
        <linearGradient id="kt-base" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#7c3aed" />
          <stop offset="100%" stopColor="#2e1065" />
        </linearGradient>
      </defs>
      <circle cx="60" cy="54" r="52" fill="url(#kt-glow)" />
      {/* Handles */}
      <path d="M36 32 C16 32 16 62 38 64" stroke="url(#kt-gold)" strokeWidth="7" strokeLinecap="round" fill="none" />
      <path d="M84 32 C104 32 104 62 82 64" stroke="url(#kt-gold)" strokeWidth="7" strokeLinecap="round" fill="none" />
      {/* Cup body */}
      <path d="M32 24 H88 L83 56 C81 71 71 79 60 79 C49 79 39 71 37 56 Z" fill="url(#kt-gold)" stroke="#fff7cc" strokeWidth="2.5" />
      {/* Shine highlight */}
      <path d="M40 31 L43 56 C44 62 47 66 50 68" stroke="#ffffff" strokeOpacity="0.65" strokeWidth="4" strokeLinecap="round" />
      {/* Center star emblem */}
      <path d="M60 39 L63.5 46.5 L72 47.5 L65.8 53.2 L67.4 61.5 L60 57.4 L52.6 61.5 L54.2 53.2 L48 47.5 L56.5 46.5 Z" fill="#4c1d95" stroke="#fff7cc" strokeWidth="1.5" />
      {/* Stem & pedestal */}
      <path d="M53 78 H67 L70 91 H50 Z" fill="url(#kt-gold)" />
      <rect x="38" y="90" width="44" height="12" rx="6" fill="url(#kt-base)" stroke="#fde047" strokeWidth="2" />
      {/* Floating sparkles */}
      <circle cx="22" cy="24" r="3" fill="#fde047" />
      <circle cx="99" cy="28" r="2.5" fill="#f472b6" />
      <circle cx="96" cy="78" r="3" fill="#67e8f9" />
    </svg>
  );
}

export default function KickoffTeaser({ isDesktop, compact = false }: { isDesktop?: boolean; compact?: boolean }) {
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

  if (data?.phase === "ended") return null;

  const phase = data?.phase ?? "draft";
  const parts = fmtParts(targetIso, nowMs);
  const isLive = phase === "live";
  const isOpen = phase === "registration";

  const pillText = isLive
    ? `LIVE · DAY ${data?.day || 1} OF 9`
    : isOpen
      ? "REGISTRATION OPEN · 9-DAY EVENT"
      : "2027 KICKOFF · 9-DAY EVENT";

  // Compact single-row bar for Home (/dashboard) so it NEVER competes with
  // the Stack Tower PLAY hero card right below it.
  if (compact) {
    return (
      <Link
        href="/tournament"
        style={{
          display: "flex",
          alignItems: "center",
          gap: 12,
          padding: "11px 14px",
          borderRadius: 18,
          textDecoration: "none",
          color: "#22104f",
          background: "linear-gradient(95deg, #ffffff 0%, #faf5ff 68%, #fefce8 100%)",
          border: "1px solid rgba(109, 40, 217, 0.16)",
          boxShadow: "0 8px 20px -14px rgba(76, 29, 149, 0.25)",
        }}
      >
        <div
          style={{
            width: 38,
            height: 38,
            borderRadius: 12,
            background: "linear-gradient(145deg, #fef08a, #f59e0b)",
            display: "grid",
            placeItems: "center",
            flexShrink: 0,
            boxShadow: "0 3px 0 #b45309",
          }}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#220b52" strokeWidth="2.2" strokeLinejoin="round" aria-hidden="true">
            <path d="M7 3h10v6a5 5 0 0 1-10 0ZM7 5H3q0 7 5 7M17 5h4q0 7-5 7M12 14v5m-5 2q5-4 10 0Z" />
          </svg>
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
            <strong style={{ fontFamily: '"Melon Pop", "Fredoka", system-ui, sans-serif', fontSize: 16, lineHeight: 1.1, color: "#22104f" }}>
              2027 Kickoff
            </strong>
            <span
              style={{
                fontSize: 10,
                fontWeight: 800,
                padding: "2px 7px",
                borderRadius: 999,
                background: isLive ? "#dcfce7" : "#ede9fe",
                color: isLive ? "#15803d" : "#5b21b6",
                letterSpacing: "0.04em",
                textTransform: "uppercase",
              }}
            >
              {isLive ? `Day ${data?.day || 1}/9` : "9-Day Event"}
            </span>
          </div>
          <div style={{ fontSize: 12.5, color: "rgba(34,16,79,0.68)", marginTop: 2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {parts
              ? `${isLive ? "Ends in" : "Starts in"} ${parts.d > 0 ? `${parts.d}d ` : ""}${parts.h}:${parts.m}:${parts.s} · Gameplay & Invites`
              : "Gameplay & Invite leaderboards · Free entry"}
          </div>
        </div>
        <span aria-hidden="true" style={{ fontSize: 18, fontWeight: 800, color: "#6d28d9", flexShrink: 0 }}>
          ›
        </span>
      </Link>
    );
  }

  return (
    <Link href="/tournament" className="kt-card" style={{ textDecoration: "none", display: "block" }}>
      <style>{`
        .kt-card > div {
          transition: transform 180ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 180ms ease;
        }
        .kt-card:hover > div {
          transform: translateY(-2px);
          box-shadow: 0 20px 38px -18px rgba(76, 29, 149, 0.72), 0 0 0 1px rgba(253, 224, 71, 0.55);
        }
        .kt-cta {
          position: relative;
          overflow: hidden;
        }
        .kt-cta::after {
          content: "";
          position: absolute;
          inset: 0;
          width: 45%;
          background: linear-gradient(105deg, transparent 0%, rgba(255,255,255,0.55) 50%, transparent 100%);
          transform: translateX(-140%);
          animation: ktSheen 3.2s ease-in-out infinite;
          pointer-events: none;
        }
        @keyframes ktSheen {
          0%, 62% { transform: translateX(-140%); }
          100% { transform: translateX(300%); }
        }
        @media (prefers-reduced-motion: reduce) {
          .kt-cta::after { animation: none !important; }
        }
      `}</style>
      <div
        style={{
          position: "relative",
          overflow: "hidden",
          borderRadius: 22,
          padding: isDesktop ? "18px 22px" : "15px 16px",
          color: "#ffffff",
          background:
            "radial-gradient(circle at 8% 15%, rgba(251,191,36,0.22), transparent 42%), " +
            "radial-gradient(circle at 92% 85%, rgba(244,114,182,0.22), transparent 45%), " +
            "linear-gradient(120deg, #1b0740 0%, #3b1278 52%, #5b21b6 100%)",
          border: "1.5px solid rgba(253, 224, 71, 0.36)",
          boxShadow: "0 16px 34px -18px rgba(46, 16, 101, 0.72), inset 0 1px 0 rgba(255,255,255,0.18)",
          display: "flex",
          flexDirection: isDesktop ? "row" : "column",
          alignItems: isDesktop ? "center" : "stretch",
          justifyContent: "space-between",
          gap: 14,
        }}
      >
        {/* Left: Bespoke Trophy + Title + Dual-Board Pills */}
        <div style={{ display: "flex", alignItems: "center", gap: 14, minWidth: 0 }}>
          <MiniTrophyArt />
          <div style={{ minWidth: 0 }}>
            <div style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 10.5, fontWeight: 900, letterSpacing: "0.14em", color: "#fde68a", textTransform: "uppercase" }}>
              <span
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: "50%",
                  background: isLive ? "#4ade80" : "#fde047",
                  boxShadow: isLive ? "0 0 8px #4ade80" : "0 0 8px #fde047",
                }}
              />
              {pillText}
            </div>
            <div
              style={{
                fontFamily: '"Melon Pop", "Fredoka", system-ui, sans-serif',
                fontSize: isDesktop ? 25 : 21,
                lineHeight: 1.08,
                marginTop: 4,
                letterSpacing: "-0.01em",
              }}
            >
              2027 <span style={{ color: "#fde047" }}>Kickoff</span> Tournament
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap", marginTop: 7 }}>
              <span style={{ fontSize: 11.5, fontWeight: 700, padding: "3px 9px", borderRadius: 999, background: "rgba(255,255,255,0.12)", border: "1px solid rgba(255,255,255,0.16)", color: "#f5f3ff" }}>
                Gameplay Board
              </span>
              <span style={{ fontSize: 11.5, fontWeight: 700, padding: "3px 9px", borderRadius: 999, background: "rgba(251,191,36,0.16)", border: "1px solid rgba(251,191,36,0.34)", color: "#fde68a" }}>
                Invite Challenge · +30 pts/friend
              </span>
              {data && data.entrants > 0 && (
                <span style={{ fontSize: 11.5, fontWeight: 700, color: "rgba(233,213,255,0.88)" }}>
                  · {data.entrants.toLocaleString("en-US")} in
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Right: Segmented Live Countdown + Tactile 3D Gold CTA */}
        <div style={{ display: "flex", flexDirection: isDesktop ? "row" : "column", alignItems: isDesktop ? "center" : "stretch", gap: 10, flexShrink: 0 }}>
          {parts && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 6,
                padding: "7px 12px",
                borderRadius: 14,
                background: "rgba(12, 3, 34, 0.56)",
                border: "1px solid rgba(253, 224, 71, 0.35)",
                fontVariantNumeric: "tabular-nums",
              }}
            >
              <span style={{ fontSize: 10.5, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.08em", color: "rgba(233,213,255,0.8)" }}>
                {isLive ? "Ends" : "Starts"}
              </span>
              <span style={{ fontFamily: '"Melon Pop", "Fredoka", system-ui, sans-serif', fontSize: 15, color: "#fde047", whiteSpace: "nowrap" }}>
                {parts.d > 0 ? `${parts.d}d ` : ""}
                {parts.h}:{parts.m}:{parts.s}
              </span>
            </div>
          )}
          <span
            className="kt-cta"
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              minHeight: 42,
              padding: "0 20px",
              borderRadius: 14,
              background: "linear-gradient(180deg, #fef08a 0%, #f59e0b 100%)",
              color: "#220b52",
              fontFamily: '"Melon Pop", "Fredoka", system-ui, sans-serif',
              fontSize: 15.5,
              boxShadow: "0 4px 0 #b45309",
              whiteSpace: "nowrap",
            }}
          >
            {isLive ? "View Standings →" : "Enter Free →"}
          </span>
        </div>
      </div>
    </Link>
  );
}
