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

  // ── HOME (/dashboard): sleek, slim championship ticker bar (~68px tall) ───
  // High-craft royal-violet + golden trophy emblem + live countdown in the
  // center (desktop) + tactile gold CTA — slim enough that Stack Tower stays
  // the clear #1 hero, clean & breathable on 360px+ mobile screens.
  if (compact) {
    const mobileSub = clockStr
      ? `${isLive ? `Day ${data?.day || 1}/9 · ` : "Starts in "}${clockStr}`
      : isLive
        ? `Day ${data?.day || 1} of 9 · Live now`
        : "Starts Wed Jan 6 · Free entry";

    return (
      <Link href="/tournament" className="kt-bar-link" style={{ textDecoration: "none", display: "block" }}>
        <style>{`
          .kt-bar {
            position: relative;
            isolation: isolate;
            overflow: hidden;
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 10px;
            padding: 10px 12px 10px 10px;
            border-radius: 18px;
            color: #ffffff;
            background:
              radial-gradient(ellipse 36% 140% at 8% 50%, rgba(255, 213, 92, 0.30), transparent 72%),
              radial-gradient(ellipse 40% 140% at 90% 50%, rgba(206, 107, 247, 0.36), transparent 75%),
              linear-gradient(108deg, #170942 0%, #3d1285 52%, #5820b0 100%);
            box-shadow:
              inset 0 0 0 1px rgba(176, 128, 255, 0.55),
              0 4px #2a0d5e,
              0 12px 24px -16px rgba(42, 13, 94, 0.72);
            transition: transform 150ms ease;
          }
          .kt-bar::before {
            content: "";
            position: absolute;
            inset: 0;
            background: repeating-conic-gradient(
              from 15deg at 8% 50%,
              transparent 0deg 14deg,
              rgba(255, 245, 190, 0.08) 15deg 21deg
            );
            mask-image: radial-gradient(ellipse 28% 120% at 8% 50%, #000, transparent);
            -webkit-mask-image: radial-gradient(ellipse 28% 120% at 8% 50%, #000, transparent);
            z-index: -1;
            pointer-events: none;
          }
          .kt-bar-link:hover .kt-bar { transform: translateY(-1.5px); }
          .kt-bar-left { display: flex; align-items: center; gap: 9px; min-width: 0; flex: 1; }
          .kt-mini-cup { width: 42px; height: 36px; flex-shrink: 0; margin: -2px -2px -2px -2px; filter: drop-shadow(0 3px 8px rgba(0,0,0,0.42)); }
          .kt-bar-title { font-family: "Melon Pop", ui-rounded, system-ui, sans-serif; font-weight: 400; font-size: 17px; line-height: 1.08; color: #ffffff; text-shadow: 0 2px 0 #240850; white-space: nowrap; }
          .kt-bar-badge { display: none; }
          .kt-bar-sub-mob { font-size: 12px; font-weight: 650; color: #ffe89e; margin-top: 2px; font-variant-numeric: tabular-nums; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
          .kt-bar-sub-desk { display: none; }
          .kt-bar-mid { display: none; }
          .kt-bar-cta {
            flex-shrink: 0;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            min-height: 36px;
            padding: 0 13px;
            border-radius: 12px;
            background: #ffdb57;
            color: #331450;
            box-shadow: 0 3px #c76b0d, inset 0 1.5px 0 #fff5bc;
            font-size: 13px;
            font-weight: 850;
            white-space: nowrap;
          }
          @media (min-width: 760px) {
            .kt-bar { gap: 14px; padding: 11px 18px 11px 14px; border-radius: 20px; }
            .kt-bar-left { gap: 11px; flex: 0 1 auto; }
            .kt-mini-cup { width: 52px; height: 44px; margin: -4px -2px -4px -4px; }
            .kt-bar-title { font-size: 19px; }
            .kt-bar-badge { display: inline-flex; }
            .kt-bar-sub-mob { display: none; }
            .kt-bar-sub-desk { display: block; font-size: 12.5px; color: rgba(243,234,255,0.86); margin-top: 2px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
            .kt-bar-mid { display: flex; align-items: center; gap: 10px; }
            .kt-bar-cta { min-height: 38px; padding: 0 16px; border-radius: 13px; font-size: 13.5px; }
          }
        `}</style>
        <div className="kt-bar">
          {/* Left: Metallic Trophy + Title */}
          <div className="kt-bar-left">
            <StageTrophy className="kt-mini-cup" />
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
                <strong className="kt-bar-title">
                  2027 <em style={{ color: "#ffdf64", fontStyle: "normal" }}>Kickoff</em>
                </strong>
                <span
                  className="kt-bar-badge"
                  style={{
                    alignItems: "center",
                    gap: 4,
                    fontSize: 10,
                    fontWeight: 900,
                    padding: "2px 8px",
                    borderRadius: 999,
                    background: isLive ? "rgba(74,222,128,0.2)" : "rgba(255,223,100,0.18)",
                    border: `1px solid ${isLive ? "rgba(74,222,128,0.5)" : "rgba(255,223,100,0.42)"}`,
                    color: isLive ? "#86efac" : "#fff2ad",
                    letterSpacing: "0.08em",
                    textTransform: "uppercase",
                    whiteSpace: "nowrap",
                  }}
                >
                  <i style={{ width: 6, height: 6, borderRadius: "50%", background: isLive ? "#4ade80" : "#ffdf64", display: "block" }} />
                  {isLive ? `Day ${data?.day || 1}/9` : isOpen ? "Open" : "9 Days"}
                </span>
              </div>
              <div className="kt-bar-sub-mob">{mobileSub}</div>
              <div className="kt-bar-sub-desk">Gameplay + Invite Challenge · Free entry</div>
            </div>
          </div>

          {/* Center (desktop): Live Countdown + Entrant count so zero dead space */}
          <div className="kt-bar-mid">
            <span
              style={{
                padding: "6px 12px",
                borderRadius: 12,
                background: "rgba(15, 4, 42, 0.48)",
                border: "1px solid rgba(255, 223, 100, 0.34)",
                fontSize: 12.5,
                fontWeight: 800,
                fontVariantNumeric: "tabular-nums",
                color: "#ffdf64",
                whiteSpace: "nowrap",
              }}
            >
              {clockStr ? `${isLive ? "Ends in " : "Starts in "}${clockStr}` : "Starts Wed Jan 6 · 9 Days"}
            </span>
            {data && data.entrants > 0 && (
              <span style={{ fontSize: 12.5, fontWeight: 700, color: "rgba(243,234,255,0.85)", whiteSpace: "nowrap" }}>
                {data.entrants.toLocaleString("en-US")} entered
              </span>
            )}
          </div>

          {/* Right: Crisp tactile gold CTA */}
          <span className="kt-bar-cta">
            {isLive ? "Open →" : "Enter →"}
          </span>
        </div>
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
          border-radius: 24px;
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
        .kt-hero-copy { max-width: 66%; }
        .kt-hero-cta {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          min-height: 44px;
          padding: 0 20px;
          border-radius: 15px;
          background: #ffdb57;
          color: #391955;
          box-shadow: 0 4px #c76b0d, inset 0 2px 0 #fff5bc;
          font-size: 15.5px;
          font-weight: 850;
          white-space: nowrap;
        }
        @media (max-width: 640px) {
          .kt-hero { border-radius: 22px; }
          .kt-hero-art {
            width: 118px;
            height: 96px;
            top: 10px;
            right: 4px;
            bottom: auto;
            opacity: 0.96;
          }
          .kt-hero-copy { max-width: 100%; }
          .kt-hero-head { padding-right: 104px; }
          .kt-hero-cta { width: 100%; min-height: 44px; font-size: 15px; }
        }
      `}</style>
      <div className="kt-hero" style={{ padding: isDesktop ? "26px 32px 28px" : "18px 18px 20px" }}>
        <StageTrophy className="kt-hero-art" />

        <div className="kt-hero-copy">
          <div className="kt-hero-head">
            <div style={{ display: "flex", alignItems: "center", gap: 7, color: "#fff5dc", letterSpacing: "0.12em", fontSize: 10.5, fontWeight: 900, textTransform: "uppercase" }}>
              <i style={{ display: "block", width: 7, height: 7, borderRadius: "50%", flexShrink: 0, background: isLive ? "#67f5a6" : "#ffe56a", boxShadow: "0 0 0 4px rgba(255,194,67,0.18)" }} />
              <span>{eyebrow}</span>
            </div>

            <div
              style={{
                fontFamily: '"Melon Pop", ui-rounded, system-ui, sans-serif',
                fontWeight: 400,
                fontSize: isDesktop ? 42 : 28,
                lineHeight: 1.06,
                margin: "7px 0 6px",
                textShadow: "0 3px 0 #290959",
              }}
            >
              2027 <em style={{ color: "#ffdf64", fontStyle: "normal" }}>Kickoff</em>
            </div>
          </div>

          <p style={{ margin: 0, color: "#f5eeff", fontSize: isDesktop ? 15 : 13.5, lineHeight: 1.45 }}>
            Nine days. Two leaderboards — play for the top spot or bring active friends.
          </p>

          <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", marginTop: 16 }}>
            <span className="kt-hero-cta">
              {isLive ? "Open standings →" : "Enter tournament →"}
            </span>

            {clockStr && (
              <span style={{ fontSize: 13, fontWeight: 700, color: "#fff5dc", fontVariantNumeric: "tabular-nums" }}>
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
