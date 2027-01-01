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

/** Matches Arena.tsx's championship Cup visual language (metallic gold, ribbons, star emblem, sparks). */
function StageTrophy({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 260 210" className={className}>
      <defs>
        <linearGradient id="kt-metal">
          <stop stopColor="#d84d09" />
          <stop offset=".12" stopColor="#ffb11e" />
          <stop offset=".26" stopColor="#fff6a1" />
          <stop offset=".42" stopColor="#ffcd39" />
          <stop offset=".74" stopColor="#ff9310" />
          <stop offset="1" stopColor="#ffd554" />
        </linearGradient>
        <linearGradient id="kt-shine" x2=".18" y2="1">
          <stop stopColor="#fffbd6" />
          <stop offset=".38" stopColor="#ffdf42" />
          <stop offset=".72" stopColor="#ff8f00" />
          <stop offset="1" stopColor="#a12d02" />
        </linearGradient>
        <linearGradient id="kt-base">
          <stop stopColor="#291165" />
          <stop offset=".2" stopColor="#965aff" />
          <stop offset=".68" stopColor="#341076" />
          <stop offset="1" stopColor="#946aff" />
        </linearGradient>
        <radialGradient id="kt-glow">
          <stop stopColor="#fff9df" />
          <stop offset=".42" stopColor="#ffd55c" stopOpacity=".6" />
          <stop offset="1" stopColor="#fc65a8" stopOpacity="0" />
        </radialGradient>
        <path id="kt-spark" d="M0 -11Q1.2 -.6 8.5 0Q1.2 .6 0 11Q-1.2 .6 -8.5 0Q-1.2 -.6 0 -11" />
      </defs>
      <circle cx="136" cy="96" r="96" fill="url(#kt-glow)" />
      {/* Pedestal */}
      <ellipse cx="136" cy="184" rx="88" ry="17" fill="#251151" />
      <ellipse cx="136" cy="188" rx="88" ry="15" fill="url(#kt-base)" stroke="#b88dff" strokeWidth="2" />
      <ellipse cx="136" cy="181" rx="88" ry="15" fill="#9c71ff" stroke="#e8caff" strokeWidth="2.5" />
      <ellipse cx="136" cy="181" rx="60" ry="10" fill="#481986" />
      {/* Handles + magenta ribbons */}
      {[-1, 1].map((side) => (
        <g key={side} transform={side === 1 ? undefined : "translate(272 0) scale(-1 1)"}>
          <path d="M100 58C38 38 78 106 108 102" fill="none" stroke="#9e3607" strokeWidth="14" strokeLinecap="round" />
          <path d="M100 56C38 36 78 104 108 100" fill="none" stroke="url(#kt-shine)" strokeWidth="11" strokeLinecap="round" />
          <path d="M74 102Q58 106 54 128L67 121L73 134Q83 122 80 105" fill="#ff5192" />
          <path d="M78 96Q90 86 92 100Q103 116 98 140L88 131L79 140Q92 114 78 96" fill="#e22f82" />
        </g>
      ))}
      {/* Trophy stem & base */}
      <path d="M102 158H170L176 173Q176 182 136 182Q96 182 96 173Z" fill="url(#kt-base)" stroke="#ffe787" strokeWidth="2.5" />
      <path d="M116 154Q136 138 122 118H150Q136 138 156 154Q151 159 136 159Q121 159 116 154" fill="url(#kt-metal)" stroke="#ffce32" strokeWidth="2" />
      {/* Cup body */}
      <path d="M88 42Q91 124 136 127Q181 124 184 42Z" fill="url(#kt-metal)" stroke="#ffec8a" strokeWidth="2.5" />
      <path d="M98 50Q101 80 112 94L107 52Z" fill="#fffdd7" opacity=".9" />
      <path d="M85 37Q136 44 187 37V47Q136 55 85 47Z" fill="url(#kt-metal)" stroke="#fff596" strokeWidth="2" />
      {/* Star emblem */}
      <g transform="translate(136 86)">
        <circle r="24" fill="#933408" stroke="#ffec75" strokeWidth="3" />
        <circle r="20" fill="#482080" stroke="#ffc52c" strokeWidth="2" />
        <path d="M0 -14L4.2 -4.5L14.5 -4L6.6 2.6L8.8 13L0 7.4L-8.8 13L-6.6 2.6L-14.5 -4L-4.2 -4.5Z" fill="url(#kt-shine)" stroke="#fff9a8" strokeLinejoin="round" strokeWidth="1.5" />
      </g>
      {/* Sparks */}
      <use href="#kt-spark" x="48" y="64" fill="#fff4aa" />
      <use href="#kt-spark" x="216" y="42" transform="scale(.85) translate(38 8)" fill="#fff4aa" />
      <use href="#kt-spark" x="228" y="132" fill="#78ffef" />
      <path d="M36 42l5 9M208 82l12-7M52 142l-7 11" stroke="#ff7bb5" strokeWidth="5" strokeLinecap="round" />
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
  const clockStr = parts ? `${parts.d > 0 ? `${parts.d}d ` : ""}${parts.h}:${parts.m}:${parts.s}` : null;

  // ── HOME (/dashboard): calm, refined single-row announcement strip ────────
  // Matches GameArena's white card language so Stack Tower stays the #1 hero.
  if (compact) {
    return (
      <Link
        href="/tournament"
        className="kt-compact"
        style={{
          display: "flex",
          alignItems: "center",
          gap: 12,
          padding: "11px 14px",
          borderRadius: 18,
          textDecoration: "none",
          color: "#23134d",
          background: "#ffffff",
          border: "1px solid #e3d8f8",
          boxShadow: "0 3px 0 #e3d8f8, 0 10px 22px -16px rgba(65,17,132,0.35)",
          transition: "transform 140ms ease",
        }}
      >
        <div
          style={{
            width: 40,
            height: 40,
            borderRadius: 13,
            background: "linear-gradient(145deg, #3c1483, #170942)",
            boxShadow: "inset 0 0 0 1px #9141ef",
            display: "grid",
            placeItems: "center",
            flexShrink: 0,
          }}
        >
          <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="#ffdf64" strokeWidth="2.1" strokeLinejoin="round" aria-hidden="true">
            <path d="M7 3h10v6a5 5 0 0 1-10 0ZM7 5H3q0 7 5 7M17 5h4q0 7-5 7M12 14v5m-5 2q5-4 10 0Z" />
          </svg>
        </div>

        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
            <strong style={{ fontFamily: '"Melon Pop", ui-rounded, system-ui, sans-serif', fontWeight: 400, fontSize: 18, lineHeight: 1.1, color: "#23134d" }}>
              2027 Kickoff
            </strong>
            <span
              style={{
                fontSize: 10.5,
                fontWeight: 800,
                padding: "2px 8px",
                borderRadius: 999,
                background: isLive ? "#e6f9ef" : "#f3ecff",
                color: isLive ? "#157a44" : "#662ade",
                letterSpacing: "0.04em",
                textTransform: "uppercase",
              }}
            >
              {isLive ? `Day ${data?.day || 1}/9` : isOpen ? "Open" : "9 Days"}
            </span>
          </div>
          <div style={{ fontSize: 13, color: "#625482", marginTop: 2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>
            {clockStr
              ? `${isLive ? "Ends in" : "Starts in"} ${clockStr} · Gameplay & Invite boards`
              : "Gameplay & Invite boards · Free entry"}
          </div>
        </div>

        <span
          style={{
            flexShrink: 0,
            padding: "7px 13px",
            borderRadius: 12,
            background: "#f3ecff",
            color: "#662ade",
            fontSize: 13,
            fontWeight: 800,
            whiteSpace: "nowrap",
          }}
        >
          {isLive ? "View →" : "Enter →"}
        </span>
      </Link>
    );
  }

  // ── RANKS (/leaderboard): Arena.tsx-grade championship stage card ─────────
  const eyebrow = isLive
    ? `Day ${data?.day || 1} of 9 · Live now`
    : isOpen
      ? "Registration open · Free entry"
      : "2027 Kickoff · 9-day event";

  return (
    <Link href="/tournament" className="kt-hero-link" style={{ textDecoration: "none", display: "block" }}>
      <style>{`
        .kt-hero {
          position: relative;
          isolation: isolate;
          overflow: hidden;
          color: #ffffff;
          background:
            radial-gradient(ellipse 42% 115% at 80% 52%, #ce6bf7 0%, #7134dc 52%, transparent 94%),
            linear-gradient(125deg, #170942, #42118e 58%, #110732);
          border-radius: 28px;
          box-shadow:
            inset 0 0 0 1px #9141ef,
            0 5px #351472,
            0 18px 38px -20px #41118488;
          transition: transform 160ms ease;
        }
        .kt-hero::before {
          content: "";
          position: absolute;
          inset: 0;
          background: repeating-conic-gradient(
            from 12deg at 80% 50%,
            transparent 0deg 13deg,
            rgba(255, 255, 255, 0.1) 14deg 20deg
          );
          mask-image: radial-gradient(ellipse 38% 92% at 80% 50%, #000, transparent);
          -webkit-mask-image: radial-gradient(ellipse 38% 92% at 80% 50%, #000, transparent);
          z-index: -2;
          pointer-events: none;
        }
        .kt-hero-link:hover .kt-hero {
          transform: translateY(-2px);
        }
        .kt-hero-art {
          position: absolute;
          right: 8px;
          bottom: -10px;
          width: 245px;
          height: 196px;
          z-index: -1;
          pointer-events: none;
        }
        @media (max-width: 640px) {
          .kt-hero-art {
            width: 158px;
            height: 128px;
            right: -12px;
            bottom: -6px;
            opacity: 0.88;
          }
        }
      `}</style>
      <div className="kt-hero" style={{ padding: isDesktop ? "26px 32px 28px" : "20px 20px 22px" }}>
        <StageTrophy className="kt-hero-art" />

        <div style={{ maxWidth: isDesktop ? "66%" : "82%" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, color: "#fff5dc", letterSpacing: "0.14em", fontSize: 11, fontWeight: 900, textTransform: "uppercase" }}>
            <i style={{ display: "block", width: 8, height: 8, borderRadius: "50%", background: isLive ? "#67f5a6" : "#ffe56a", boxShadow: "0 0 0 4px rgba(255,194,67,0.18)" }} />
            {eyebrow}
          </div>

          <div
            style={{
              fontFamily: '"Melon Pop", ui-rounded, system-ui, sans-serif',
              fontWeight: 400,
              fontSize: isDesktop ? 42 : 30,
              lineHeight: 1.06,
              margin: "8px 0 6px",
              textShadow: "0 4px 0 #290959",
            }}
          >
            2027 <em style={{ color: "#ffdf64", fontStyle: "normal" }}>Kickoff</em>
          </div>

          <p style={{ margin: 0, color: "#f5eeff", fontSize: isDesktop ? 15 : 13.5, lineHeight: 1.45 }}>
            Nine days. Two leaderboards — play for the top spot or bring active friends.
          </p>

          <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap", marginTop: 18 }}>
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                minHeight: 44,
                padding: "0 20px",
                borderRadius: 15,
                background: "#ffdb57",
                color: "#391955",
                boxShadow: "0 4px #c76b0d, inset 0 2px 0 #fff5bc",
                fontSize: 15.5,
                fontWeight: 850,
                whiteSpace: "nowrap",
              }}
            >
              {isLive ? "Open standings →" : "Enter tournament →"}
            </span>

            {clockStr && (
              <span style={{ fontSize: 13.5, fontWeight: 700, color: "#fff5dc", fontVariantNumeric: "tabular-nums" }}>
                {isLive ? "Ends in " : "Starts in "}
                {clockStr}
              </span>
            )}
            {data && data.entrants > 0 && (
              <span style={{ fontSize: 13, fontWeight: 650, color: "rgba(245,238,255,0.8)" }}>
                {data.entrants.toLocaleString("en-US")} registered
              </span>
            )}
          </div>
        </div>
      </div>
    </Link>
  );
}
