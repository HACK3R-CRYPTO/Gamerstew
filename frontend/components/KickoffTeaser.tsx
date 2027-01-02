"use client";

import { useEffect, useState } from "react";
import s from "./KickoffTeaser.module.css";
import Link from "next/link";

interface KickoffSummary {
  phase: "draft" | "registration" | "live" | "ended";
  startsAt: string | null;
  endsAt: string | null;
  day: number;
  entrants: number;
}

function fmtParts(
  iso: string | null,
  nowMs: number,
): { d: number; h: string; m: string; s: string } | null {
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
        <path
          id="kt-spark"
          d="M0 -11Q1.2 -.6 8.5 0Q1.2 .6 0 11Q-1.2 .6 -8.5 0Q-1.2 -.6 0 -11"
        />
      </defs>
      <circle cx="136" cy="96" r="96" fill="url(#kt-glow)" />
      {/* Pedestal */}
      <ellipse cx="136" cy="184" rx="88" ry="17" fill="#251151" />
      <ellipse
        cx="136"
        cy="188"
        rx="88"
        ry="15"
        fill="url(#kt-base)"
        stroke="#b88dff"
        strokeWidth="2"
      />
      <ellipse
        cx="136"
        cy="181"
        rx="88"
        ry="15"
        fill="#9c71ff"
        stroke="#e8caff"
        strokeWidth="2.5"
      />
      <ellipse cx="136" cy="181" rx="60" ry="10" fill="#481986" />
      {/* Handles + magenta ribbons */}
      {[-1, 1].map((side) => (
        <g
          key={side}
          transform={side === 1 ? undefined : "translate(272 0) scale(-1 1)"}
        >
          <path
            d="M100 58C38 38 78 106 108 102"
            fill="none"
            stroke="#9e3607"
            strokeWidth="14"
            strokeLinecap="round"
          />
          <path
            d="M100 56C38 36 78 104 108 100"
            fill="none"
            stroke="url(#kt-shine)"
            strokeWidth="11"
            strokeLinecap="round"
          />
          <path
            d="M74 102Q58 106 54 128L67 121L73 134Q83 122 80 105"
            fill="#ff5192"
          />
          <path
            d="M78 96Q90 86 92 100Q103 116 98 140L88 131L79 140Q92 114 78 96"
            fill="#e22f82"
          />
        </g>
      ))}
      {/* Trophy stem & base */}
      <path
        d="M102 158H170L176 173Q176 182 136 182Q96 182 96 173Z"
        fill="url(#kt-base)"
        stroke="#ffe787"
        strokeWidth="2.5"
      />
      <path
        d="M116 154Q136 138 122 118H150Q136 138 156 154Q151 159 136 159Q121 159 116 154"
        fill="url(#kt-metal)"
        stroke="#ffce32"
        strokeWidth="2"
      />
      {/* Cup body */}
      <path
        d="M88 42Q91 124 136 127Q181 124 184 42Z"
        fill="url(#kt-metal)"
        stroke="#ffec8a"
        strokeWidth="2.5"
      />
      <path d="M98 50Q101 80 112 94L107 52Z" fill="#fffdd7" opacity=".9" />
      <path
        d="M85 37Q136 44 187 37V47Q136 55 85 47Z"
        fill="url(#kt-metal)"
        stroke="#fff596"
        strokeWidth="2"
      />
      {/* Star emblem */}
      <g transform="translate(136 86)">
        <circle r="24" fill="#933408" stroke="#ffec75" strokeWidth="3" />
        <circle r="20" fill="#482080" stroke="#ffc52c" strokeWidth="2" />
        <path
          d="M0 -14L4.2 -4.5L14.5 -4L6.6 2.6L8.8 13L0 7.4L-8.8 13L-6.6 2.6L-14.5 -4L-4.2 -4.5Z"
          fill="url(#kt-shine)"
          stroke="#fff9a8"
          strokeLinejoin="round"
          strokeWidth="1.5"
        />
      </g>
      {/* Sparks */}
      <use href="#kt-spark" x="48" y="64" fill="#fff4aa" />
      <use
        href="#kt-spark"
        x="216"
        y="42"
        transform="scale(.85) translate(38 8)"
        fill="#fff4aa"
      />
      <use href="#kt-spark" x="228" y="132" fill="#78ffef" />
      <path
        d="M36 42l5 9M208 82l12-7M52 142l-7 11"
        stroke="#ff7bb5"
        strokeWidth="5"
        strokeLinecap="round"
      />
    </svg>
  );
}

export default function KickoffTeaser({
  compact = false,
}: {
  compact?: boolean;
}) {
  const [data, setData] = useState<KickoffSummary | null>(null);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    let pending = false;
    async function refresh() {
      if (document.hidden || pending) return;
      clearTimeout(timer);
      pending = true;
      let delay = 30000;
      try {
        const r = await fetch("/api/kickoff", {
          signal: AbortSignal.timeout(9000),
        });
        if (!r.ok) return;
        const summary: KickoffSummary = await r.json();
        if (!active) return;
        setNow(Date.now());
        setData(summary);
        const target =
          summary.phase === "live" ? summary.endsAt : summary.startsAt;
        delay = target
          ? Math.max(
              5000,
              Math.min(90000, Date.parse(target) - Date.now() + 500),
            ) || 90000
          : 90000;
        if (summary.phase === "ended") delay = 0;
      } catch {
        /* Keep the last confirmed event until the next refresh. */
      } finally {
        pending = false;
        if (active && delay) timer = setTimeout(refresh, delay);
      }
    }
    void refresh();
    document.addEventListener("visibilitychange", refresh);
    return () => {
      active = false;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  const isLive = data?.phase === "live";
  const targetIso = isLive
    ? data.endsAt
    : data?.phase === "registration"
      ? data.startsAt
      : null;
  useEffect(() => {
    if (!targetIso) return;
    const target = Date.parse(targetIso);
    let timer: ReturnType<typeof setTimeout>;
    function tick() {
      const time = Date.now();
      const left = target - time;
      if (!document.hidden) setNow(time);
      if (left > 0)
        timer = setTimeout(
          tick,
          (left % (left > 86400000 ? 60000 : 1000)) + 20,
        );
    }
    timer = setTimeout(tick, 0);
    return () => clearTimeout(timer);
  }, [targetIso]);
  if (!data || data.phase === "draft" || data.phase === "ended") return null;
  const parts = fmtParts(targetIso, now);

  const clock =
    parts &&
    (parts.d > 0
      ? `${parts.d}d ${Number(parts.h)}h ${parts.m}m`
      : `${parts.h}:${parts.m}:${parts.s}`);
  const timing = (
    <span className={s.time}>
      {clock ? (
        <>
          {isLive ? "Ends" : "Starts"} in <b>{clock}</b>
        </>
      ) : (
        "Updating event…"
      )}
    </span>
  );
  const count = data.entrants > 0 && (
    <span className={s.count}>
      {data.entrants.toLocaleString("en-US")} registered
    </span>
  );
  const title = (
    <strong className={s.title}>
      2027 <em>Kickoff</em>
    </strong>
  );
  const status = (
    <span className={s.status}>
      {isLive ? `Live · Day ${data.day} of 9` : "Registration open"}
    </span>
  );
  const action = (
    <span className={s.action}>
      {isLive
        ? compact
          ? "View"
          : "View standings"
        : compact
          ? "Enter"
          : "Enter tournament"}{" "}
      <span aria-hidden>→</span>
    </span>
  );
  return (
    <Link className={s.ticket} href="/tournament">
      {compact ? (
        <div className={s.bar}>
          <StageTrophy className={s.cup} />
          <div className={s.info}>
            {title}
            <span className={s.note}>Free entry · Gameplay &amp; invites</span>
          </div>
          {timing}
          {count}
          {action}
        </div>
      ) : (
        <div className={s.hero}>
          <div className={s.head}>
            {status}
            {title}
            <p>
              ₦50,000 worth of G$ <span>Free entry</span>
            </p>
          </div>
          <StageTrophy className={s.cup} />
          <div className={s.footer}>
            {action}
            {timing}
            {count}
          </div>
        </div>
      )}
    </Link>
  );
}
