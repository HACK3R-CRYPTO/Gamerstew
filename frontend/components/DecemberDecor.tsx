"use client";

import { isDecemberSeason } from "@/lib/brandLogo";

// ─── Seasonal December UI touches ────────────────────────────────────────────
// Every component here renders `null` outside December (month !== 11), so the
// entire app automatically returns to normal on January 1.
//
// Craft rules:
//   · pointer-events: none + aria-hidden (never blocks taps or screen readers)
//   · pure CSS transform/opacity only (zero JS animation loops, 60fps safe)
//   · completely disabled under prefers-reduced-motion: reduce
//   · only mounted on hub/lobby pages — never over active game canvases

const FLAKES = [
  { left: "6%",  size: 5, dur: 11, delay: -2,  drift: 18, op: 0.55 },
  { left: "14%", size: 3, dur: 14, delay: -7,  drift: -14, op: 0.4 },
  { left: "22%", size: 6, dur: 12, delay: -4,  drift: 22, op: 0.5 },
  { left: "31%", size: 4, dur: 15, delay: -9,  drift: -18, op: 0.38 },
  { left: "40%", size: 5, dur: 10, delay: -1,  drift: 14, op: 0.52 },
  { left: "49%", size: 3, dur: 16, delay: -11, drift: -12, op: 0.35 },
  { left: "58%", size: 6, dur: 13, delay: -6,  drift: 20, op: 0.48 },
  { left: "67%", size: 4, dur: 11, delay: -3,  drift: -16, op: 0.42 },
  { left: "76%", size: 5, dur: 14, delay: -8,  drift: 16, op: 0.5 },
  { left: "85%", size: 3, dur: 12, delay: -5,  drift: -20, op: 0.38 },
  { left: "93%", size: 5, dur: 15, delay: -10, drift: 12, op: 0.46 },
  { left: "27%", size: 3, dur: 17, delay: -13, drift: 10, op: 0.3 },
  { left: "63%", size: 4, dur: 16, delay: -12, drift: -14, op: 0.35 },
  { left: "81%", size: 4, dur: 13, delay: -2,  drift: 15, op: 0.4 },
];

/** Gentle ambient snowfall for hub/splash/connect screens only (light or dark). */
export function DecemberSnow({ tone = "light" }: { tone?: "light" | "dark" }) {
  if (!isDecemberSeason()) return null;
  const fill = tone === "dark" ? "rgba(255, 255, 255, 0.85)" : "rgba(255, 255, 255, 0.95)";
  const shadow =
    tone === "dark"
      ? "0 0 6px rgba(255, 255, 255, 0.45)"
      : "0 0 6px rgba(124, 58, 237, 0.25)";

  return (
    <div
      aria-hidden="true"
      className="ga-dec-snow"
      style={{
        position: "fixed",
        inset: 0,
        pointerEvents: "none",
        overflow: "hidden",
        zIndex: 40,
      }}
    >
      {FLAKES.map((f, i) => (
        <span
          key={i}
          className="ga-dec-flake"
          style={{
            left: f.left,
            width: f.size,
            height: f.size,
            background: fill,
            boxShadow: shadow,
            opacity: f.op,
            animationDuration: `${f.dur}s`,
            animationDelay: `${f.delay}s`,
            ["--drift" as string]: `${f.drift}px`,
          }}
        />
      ))}
      <style>{`
        .ga-dec-flake {
          position: absolute;
          top: -12px;
          border-radius: 999px;
          animation-name: gaDecFall;
          animation-timing-function: linear;
          animation-iteration-count: infinite;
          will-change: transform;
        }
        @keyframes gaDecFall {
          0%   { transform: translate3d(0, 0, 0); }
          50%  { transform: translate3d(var(--drift), 52vh, 0); }
          100% { transform: translate3d(0, 106vh, 0); }
        }
        @media (prefers-reduced-motion: reduce) {
          .ga-dec-snow { display: none !important; }
        }
      `}</style>
    </div>
  );
}

/** Tiny tilted vector Santa cap perched on the top-left of the AppHeader pet avatar. */
export function SantaCapBadge() {
  if (!isDecemberSeason()) return null;
  return (
    <span
      aria-hidden="true"
      style={{
        position: "absolute",
        top: -9,
        left: -7,
        width: 24,
        height: 20,
        transform: "rotate(-16deg)",
        pointerEvents: "none",
        filter: "drop-shadow(0 1px 2px rgba(0,0,0,0.35))",
        zIndex: 2,
      }}
    >
      <svg viewBox="0 0 36 30" width="24" height="20" fill="none" xmlns="http://www.w3.org/2000/svg">
        {/* Red cap body */}
        <path
          d="M6 21C7 10 15 3 25 5C29 6 31 10 32 14C29 12 25 12 22 14C20 16 20 19 21 21H6Z"
          fill="#DC2626"
          stroke="#991B1B"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        {/* Soft highlight */}
        <path
          d="M11 16C12 10 17 7 23 7.5"
          stroke="rgba(255,255,255,0.45)"
          strokeWidth="2"
          strokeLinecap="round"
        />
        {/* Fluffy white trim */}
        <rect x="4" y="19" width="20" height="6" rx="3" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="1" />
        {/* Pom-pom */}
        <circle cx="31.5" cy="15.5" r="3.5" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="1" />
      </svg>
    </span>
  );
}

const BULB_COLORS = ["#FACC15", "#EF4444", "#22C55E", "#38BDF8", "#F472B6"];

/** Delicate fairy-light micro-bulbs tucked along the bottom hairline of AppHeader. */
export function FestiveHeaderLights() {
  if (!isDecemberSeason()) return null;
  return (
    <div
      aria-hidden="true"
      className="ga-dec-lights"
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        bottom: -2,
        height: 4,
        display: "flex",
        alignItems: "center",
        justifyContent: "space-around",
        padding: "0 18px",
        pointerEvents: "none",
        overflow: "hidden",
      }}
    >
      {Array.from({ length: 18 }).map((_, i) => {
        const c = BULB_COLORS[i % BULB_COLORS.length];
        return (
          <span
            key={i}
            className="ga-dec-bulb"
            style={{
              width: 4,
              height: 4,
              borderRadius: 999,
              background: c,
              boxShadow: `0 0 6px ${c}`,
              animationDelay: `${(i % 5) * 0.45}s`,
            }}
          />
        );
      })}
      <style>{`
        .ga-dec-bulb {
          opacity: 0.85;
          animation: gaDecTwinkle 2.8s ease-in-out infinite;
        }
        @keyframes gaDecTwinkle {
          0%, 100% { opacity: 0.9; transform: scale(1); }
          50%      { opacity: 0.35; transform: scale(0.8); }
        }
        @media (prefers-reduced-motion: reduce) {
          .ga-dec-bulb { animation: none; opacity: 0.65; }
        }
      `}</style>
    </div>
  );
}

