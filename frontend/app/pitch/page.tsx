"use client";

// ─── /pitch ───────────────────────────────────────────────────────────────────
// Live pitch deck for Game Arena. Shareable URL, keyboard + swipe navigation,
// full-screen friendly. Designed to be presented on a phone, laptop, or
// projector. Kept in-repo so the deck stays in sync with the product as it
// ships — no stale Canva exports to maintain.
//
// Controls:
//   • → / Space / click next-arrow → advance
//   • ← → previous
//   • F → full-screen toggle
//   • Swipe left / right on touch
//
// Intentionally minimal — no external slide library. A slide is a plain
// JSX element in the SLIDES array. Brand colors + Melon Pop font are
// inherited from globals.css so every slide feels consonant with the app.

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import { getBrandLogoSrc } from "@/lib/brandLogo";

// Brand palette references so every slide feels part of the app
const GOLD = "#fbbf24";
const MAGENTA = "#c026d3";
const ROYAL = "#6a18c8";
const GREEN = "#22c55e";
const CYAN = "#06b6d4";

// ─── Reusable slide primitives ─────────────────────────────────────────────────

function SlideFrame({ children, eyebrow }: { children: React.ReactNode; eyebrow?: string }) {
  return (
    <div style={{
      position: "relative",
      width: "100%", height: "100%",
      display: "flex", flexDirection: "column",
      padding: "clamp(24px, 6vh, 64px) clamp(20px, 6vw, 80px)",
      boxSizing: "border-box",
      overflow: "hidden",
    }}>
      {eyebrow && (
        <div style={{
          color: GOLD,
          fontSize: "clamp(10px, 1.4vw, 13px)",
          fontWeight: 900, letterSpacing: "0.4em",
          textShadow: `0 0 16px ${GOLD}aa`,
          marginBottom: "clamp(12px, 2vh, 28px)",
        }}>{eyebrow}</div>
      )}
      {children}
    </div>
  );
}

function H1({ children }: { children: React.ReactNode }) {
  return (
    <h1 style={{
      margin: 0,
      color: "white",
      fontSize: "clamp(32px, 6vw, 72px)",
      fontWeight: 900, lineHeight: 1.05,
      letterSpacing: "0.01em",
      textShadow: `0 0 20px ${GOLD}55, 0 4px 12px rgba(0,0,0,0.7)`,
    }}>{children}</h1>
  );
}

function H2({ children }: { children: React.ReactNode }) {
  return (
    <h2 style={{
      margin: 0,
      color: "white",
      fontSize: "clamp(22px, 4vw, 44px)",
      fontWeight: 900, lineHeight: 1.1,
    }}>{children}</h2>
  );
}

function Lead({ children, color = "rgba(255,255,255,0.88)" }: { children: React.ReactNode; color?: string }) {
  return (
    <p style={{
      color,
      fontSize: "clamp(15px, 2.2vw, 22px)",
      lineHeight: 1.55,
      margin: "clamp(10px, 2vh, 20px) 0",
      maxWidth: "960px",
    }}>{children}</p>
  );
}

function Bullet({ children, accent = MAGENTA }: { children: React.ReactNode; accent?: string }) {
  return (
    <li style={{
      display: "flex", gap: "12px",
      color: "rgba(255,255,255,0.88)",
      fontSize: "clamp(14px, 1.8vw, 20px)",
      lineHeight: 1.5,
      padding: "6px 0",
    }}>
      <span style={{
        flexShrink: 0,
        width: "10px", height: "10px",
        borderRadius: "50%",
        background: accent,
        boxShadow: `0 0 12px ${accent}`,
        marginTop: "10px",
      }} />
      <span>{children}</span>
    </li>
  );
}

function BulletList({ children }: { children: React.ReactNode }) {
  return (
    <ul style={{ listStyle: "none", margin: 0, padding: 0, maxWidth: "900px" }}>
      {children}
    </ul>
  );
}

// Big stat tile used on the "how it works" slide
function Step({ n, title, body }: { n: number; title: string; body: string }) {
  return (
    <div style={{
      display: "flex", gap: "clamp(14px, 2vw, 22px)", alignItems: "flex-start",
      padding: "clamp(10px, 1.5vh, 16px) 0",
    }}>
      <div style={{
        flexShrink: 0,
        width: "clamp(36px, 4vw, 54px)",
        height: "clamp(36px, 4vw, 54px)",
        borderRadius: "50%",
        background: `radial-gradient(circle at 35% 30%, ${GOLD}, ${MAGENTA} 75%)`,
        border: `2px solid rgba(255,255,255,0.5)`,
        boxShadow: `0 0 18px ${GOLD}66, inset 0 2px 6px rgba(255,255,255,0.4)`,
        display: "flex", alignItems: "center", justifyContent: "center",
        color: "white",
        fontSize: "clamp(14px, 2vw, 20px)",
        fontWeight: 900,
        textShadow: "0 1px 3px rgba(0,0,0,0.7)",
      }}>{n}</div>
      <div>
        <div style={{
          color: "white",
          fontSize: "clamp(15px, 2vw, 22px)",
          fontWeight: 900,
          letterSpacing: "0.04em",
        }}>{title}</div>
        <div style={{
          color: "rgba(200,180,255,0.78)",
          fontSize: "clamp(13px, 1.6vw, 17px)",
          marginTop: "4px",
          lineHeight: 1.5,
        }}>{body}</div>
      </div>
    </div>
  );
}

// Play-now slide renders a QR code to the live app. Generated at mount
// so we never ship a stale PNG; link is the single source of truth.
function PlayNowSlide() {
  const URL = "https://gamearenahq.xyz/";
  const [dataUrl, setDataUrl] = useState<string>("");

  useEffect(() => {
    QRCode.toDataURL(URL, {
      errorCorrectionLevel: "H",
      margin: 1,
      width: 720,
      color: { dark: "#0a0120", light: "#ffffff" },
    })
      .then(setDataUrl)
      .catch(() => { });
  }, []);

  return (
    <SlideFrame eyebrow="PLAY NOW">
      <H1>Scan. Play. Win.</H1>
      <div style={{
        marginTop: "clamp(20px, 4vh, 48px)",
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        justifyContent: "center",
        gap: "clamp(24px, 4vw, 56px)",
      }}>
        {/* QR tile with a gold border so it reads as a target, not decor */}
        <div style={{
          padding: "clamp(14px, 2vh, 22px)",
          borderRadius: "24px",
          background: "white",
          boxShadow: `0 0 0 4px ${GOLD}, 0 0 60px ${GOLD}66, 0 20px 50px rgba(0,0,0,0.6)`,
        }}>
          {dataUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={dataUrl}
              alt="QR code for gamearenahq.xyz"
              style={{
                display: "block",
                width: "clamp(220px, 28vw, 360px)",
                height: "clamp(220px, 28vw, 360px)",
              }}
            />
          ) : (
            <div style={{
              width: "clamp(220px, 28vw, 360px)",
              height: "clamp(220px, 28vw, 360px)",
              background: "#eee",
            }} />
          )}
        </div>

        <div style={{ maxWidth: "460px" }}>
          <div style={{
            color: GOLD,
            fontSize: "clamp(18px, 2.4vw, 26px)",
            fontWeight: 900,
            letterSpacing: "0.08em",
            textShadow: `0 0 16px ${GOLD}aa`,
          }}>
            gamearenahq.xyz
          </div>
          <ul style={{
            listStyle: "none", padding: 0,
            margin: "clamp(14px, 2vh, 22px) 0 0",
            color: "rgba(230,220,255,0.9)",
            fontSize: "clamp(14px, 1.7vw, 18px)",
            lineHeight: 1.55,
          }}>
            <li>Point your camera at the code.</li>
            <li>Sign in with Google in 10 seconds.</li>
            <li>Claim G$. Play Rhythm or Simon.</li>
            <li>Every match feeds a player-funded prize pool.</li>
          </ul>
          <a href={URL} target="_blank" rel="noreferrer"
            style={{
              display: "inline-block",
              marginTop: "clamp(16px, 2.4vh, 26px)",
              padding: "clamp(10px, 1.4vh, 14px) clamp(20px, 2.6vw, 32px)",
              borderRadius: "999px",
              background: `linear-gradient(160deg, ${GREEN} 0%, #15803d 100%)`,
              border: "2px solid rgba(255,255,255,0.5)",
              color: "white",
              fontWeight: 900,
              fontSize: "clamp(13px, 1.7vw, 16px)",
              letterSpacing: "0.1em",
              textDecoration: "none",
              boxShadow: "0 0 24px rgba(34,197,94,0.5), inset 0 4px 10px rgba(255,255,255,0.4)",
            }}>
            OPEN LINK
          </a>
        </div>
      </div>
    </SlideFrame>
  );
}

// Traction slide pulls live numbers from the backend so the deck is always
// honest about where we are. Falls back gracefully if the API is down.
function TractionSlide() {
  const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:3005";
  const [stats, setStats] = useState<{
    totalUsers: number; totalGames: number; totalWagered: string;
    rhythmPlayers: number; simonPlayers: number;
    topRhythm: number; topSimon: number;
    estimatedPrizePot: string;
  } | null>(null);

  useEffect(() => {
    fetch(`${BACKEND_URL}/api/stats`)
      .then(r => r.json())
      .then(setStats)
      .catch(() => { });
  }, [BACKEND_URL]);

  const fmt = (n: number) => {
    if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
    if (n >= 1_000) return `${(n / 1000).toFixed(1)}K`;
    return String(n);
  };

  const tiles = [
    { label: "PLAYERS", value: stats ? fmt(stats.totalUsers) : "…", c: GOLD },
    { label: "GAMES PLAYED", value: stats ? fmt(stats.totalGames) : "…", c: MAGENTA },
    { label: "TOP RHYTHM", value: stats ? fmt(stats.topRhythm) : "…", c: GREEN },
    { label: "TOP SIMON", value: stats ? fmt(stats.topSimon) : "…", c: CYAN },
  ];

  return (
    <SlideFrame eyebrow="TRACTION">
      <H1>People are playing. Scores hit the chain.</H1>
      <div style={{
        marginTop: "clamp(20px, 3vh, 40px)",
        display: "grid",
        gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
        gap: "clamp(14px, 2vw, 22px)",
        maxWidth: "1200px",
      }}>
        {tiles.map((s, i) => (
          <div key={i} style={{
            borderRadius: "18px",
            background: "linear-gradient(180deg, rgba(20,10,50,0.8), rgba(6,1,24,0.9))",
            border: `2px solid ${s.c}`,
            boxShadow: `0 0 22px ${s.c}44`,
            padding: "clamp(16px, 2.4vh, 24px)",
            textAlign: "center",
          }}>
            <div style={{
              color: s.c,
              fontSize: "clamp(32px, 5vw, 56px)",
              fontWeight: 900, lineHeight: 1,
              textShadow: `0 0 18px ${s.c}`,
            }}>{s.value}</div>
            <div style={{
              color: "rgba(200,180,255,0.7)",
              fontSize: "clamp(10px, 1.2vw, 12px)",
              fontWeight: 800,
              letterSpacing: "0.16em",
              marginTop: "8px",
            }}>{s.label}</div>
          </div>
        ))}
      </div>
      <Lead>
        Two games live on Celo mainnet. Free play by default. Weekly seasons and the 3 Week Cup run on one signed score rail. These numbers are live, pulled as you read this.
      </Lead>
      {stats && (
        <div style={{
          marginTop: "clamp(10px, 1.6vh, 18px)",
          color: "rgba(200,180,255,0.65)",
          fontSize: "clamp(12px, 1.3vw, 15px)",
          fontWeight: 600,
        }}>
          3 Week Cup prize: <strong style={{ color: GOLD }}>$30 USDC</strong> split across the top three
          {" · "}
          GoodDollar UBI pool: <strong style={{ color: GREEN }}>500k verified humans</strong>
        </div>
      )}
    </SlideFrame>
  );
}

// ─── Slide content ────────────────────────────────────────────────────────────

const SLIDES: { key: string; render: () => React.ReactNode }[] = [
  // 1. COVER
  {
    key: "cover",
    render: () => (
      <div style={{
        width: "100%", height: "100%",
        display: "flex", flexDirection: "column",
        alignItems: "center", justifyContent: "center",
        padding: "40px", textAlign: "center",
      }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={getBrandLogoSrc()}
          alt="Game Arena"
          style={{
            width: "clamp(260px, 55vw, 640px)",
            filter: `drop-shadow(0 0 30px ${GOLD}66) drop-shadow(0 0 60px ${MAGENTA}44)`,
          }}
        />
        <div style={{
          marginTop: "clamp(20px, 4vh, 40px)",
          color: "rgba(254,215,170,0.95)",
          fontSize: "clamp(16px, 3vw, 28px)",
          fontWeight: 800,
          letterSpacing: "0.14em",
          textShadow: "0 0 16px rgba(251,191,36,0.6)",
        }}>
          SKILL LADDERS · BEAT THE AI · SEASONAL CUPS
        </div>
        <div style={{
          marginTop: "clamp(14px, 2.5vh, 22px)",
          color: "rgba(220,210,255,0.78)",
          fontSize: "clamp(13px, 1.7vw, 17px)",
          fontWeight: 500,
          maxWidth: "720px",
          lineHeight: 1.5,
          padding: "0 8px",
        }}>
          The arena for verified humans. Free skill games, an AI opponent that learns your patterns, weekly ladders paying real G$ · on Celo Mainnet, all auditable, no bots, no stakes.
        </div>
        <div style={{
          marginTop: "clamp(24px, 5vh, 44px)",
          color: "rgba(200,180,255,0.65)",
          fontSize: "clamp(12px, 1.5vw, 16px)",
          fontWeight: 700,
          letterSpacing: "0.2em",
        }}>
          CELO · GOODDOLLAR · ERC-8004 · MINIPAY
        </div>
        <div style={{
          marginTop: "clamp(18px, 3vh, 28px)",
          display: "flex",
          flexWrap: "wrap",
          gap: "clamp(8px, 1.2vw, 14px)",
          justifyContent: "center",
        }}>
          {[
            { label: "LIVE · CELO MAINNET", c: GREEN },
            { label: "MARKOV · TOKEN #6386", c: "#22d3ee" },
            { label: "KARMA · GAMEARENA", c: "#a78bfa" },
          ].map((b, i) => (
            <span key={i} style={{
              padding: "clamp(5px, 0.8vh, 7px) clamp(10px, 1.4vw, 16px)",
              borderRadius: "999px",
              border: `1px solid ${b.c}`,
              background: `${b.c}1a`,
              color: "white",
              fontSize: "clamp(10px, 1.2vw, 13px)",
              fontWeight: 800,
              letterSpacing: "0.12em",
              textShadow: `0 0 10px ${b.c}77`,
            }}>{b.label}</span>
          ))}
        </div>
      </div>
    ),
  },

  // 2. PROBLEM
  {
    key: "problem",
    render: () => (
      <SlideFrame eyebrow="THE PROBLEM">
        <H1>Verified humans on Celo have nowhere to play.</H1>
        <Lead>
          GoodDollar gave Celo hundreds of thousands of verified humans. Most of them never had a reason to use their G$ outside basic-income claims. There is no home for them to log in, compete, and have fun together.
        </Lead>
        <BulletList>
          <Bullet accent="#ef4444">
            <strong>On-chain games extract, they do not entertain.</strong> Casino primitives and click-to-earn loops. Not games you would recommend to a friend.
          </Bullet>
          <Bullet accent="#f97316">
            <strong>GoodDollar identity is underused.</strong> The strongest sybil-resistance layer in Web3 protects hundreds of thousands of humans. Almost no consumer apps gate on it.
          </Bullet>
          <Bullet accent="#fbbf24">
            <strong>Communities lack durable competitive loops.</strong> Tournaments run in centralized brackets. No on-chain standings, no automated payouts, no continuity between events.
          </Bullet>
        </BulletList>
      </SlideFrame>
    ),
  },

  // 3. SOLUTION
  {
    key: "solution",
    render: () => (
      <SlideFrame eyebrow="THE SOLUTION">
        <H1>Three game loops. Three reasons people show up.</H1>
        <Lead>
          Free play is open to anyone. Earning and prize pools gated by GoodDollar Identity. G$ is the currency: spend it on match refills and perks (every spend routes to the transparent pool wallet), earn it from weekly ladder payouts. Cup prizes pay USDC or G$ depending on the event · sponsor cups skew USDC, community-funded pots skew G$.
        </Lead>
        <div style={{
          marginTop: "clamp(16px, 3vh, 32px)",
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
          gap: "clamp(12px, 1.6vw, 22px)",
          maxWidth: "1100px",
        }}>
          {[
            {
              icon: "🎵",
              title: "Skill games",
              body: "Rhythm Rush, Simon Memory. Weekly and all-time leaderboards. Top finishers earn G$ from platform pools.",
              c: GREEN,
            },
            {
              icon: "🤖",
              title: "1v1 vs MARKOV",
              body: "Autonomous AI opponent. Token #6386 on ERC-8004. Markov-2 prediction, hash-committed RNG, no operator. Provably fair on Celoscan.",
              c: GOLD,
            },
            {
              icon: "🏆",
              title: "Seasonal cups",
              body: "Team races, solo ladders, sponsor cups, community-funded pots. Real G$ pools, sealed standings, on-chain payouts.",
              c: MAGENTA,
            },
          ].map((card, i) => (
            <div key={i} style={{
              borderRadius: "16px",
              background: `linear-gradient(180deg, ${card.c}22 0%, rgba(0,0,0,0.3) 100%)`,
              border: `1.5px solid ${card.c}`,
              padding: "clamp(14px, 2vh, 22px)",
            }}>
              <div style={{ fontSize: "clamp(28px, 3.5vw, 42px)" }}>{card.icon}</div>
              <div style={{
                color: "white", fontWeight: 900,
                fontSize: "clamp(14px, 1.8vw, 18px)",
                marginTop: "8px",
              }}>{card.title}</div>
              <div style={{
                color: "rgba(200,180,255,0.75)",
                fontSize: "clamp(12px, 1.4vw, 14px)",
                marginTop: "4px", lineHeight: 1.45,
              }}>{card.body}</div>
            </div>
          ))}
        </div>
      </SlideFrame>
    ),
  },

  // 4. PRODUCT: THE GAMES
  {
    key: "games",
    render: () => (
      <SlideFrame eyebrow="THE PRODUCT">
        <H1>Three experiences live. Platform open to developers.</H1>
        <div style={{
          marginTop: "clamp(16px, 3vh, 32px)",
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
          gap: "clamp(16px, 2vw, 24px)",
          maxWidth: "1100px",
        }}>
          {[
            {
              name: "RHYTHM RUSH", icon: "🥁", accent: MAGENTA,
              body: "30 second track. Four lanes. Tap the beat. Keep your combo to unlock ENCORE, a three life survival mode.",
            },
            {
              name: "SIMON MEMORY", icon: "🧠", accent: CYAN,
              body: "Four pads. Repeat the sequence. Round 5 adds a fifth pad. No score cap. Difficulty keeps scaling.",
            },
            {
              name: "1V1 VS MARKOV", icon: "🤖", accent: GOLD,
              body: "Free instant best-of-5 RPS against MARKOV, our AI agent. Token #6386 on ERC-8004 Agent Trust Protocol. It models your patterns (watch its read meter climb), every match is commit-reveal provably fair, and wins climb a weekly G$ ladder. First agent on the platform · A2A v0.3 discovery, open to other agents next.",
            },
          ].map((g, i) => (
            <div key={i} style={{
              borderRadius: "18px",
              background: "linear-gradient(180deg, #230d6b 0%, #0e0535 60%, #060118 100%)",
              border: `2px solid ${g.accent}`,
              boxShadow: `0 0 24px ${g.accent}33`,
              padding: "clamp(16px, 2.4vh, 22px)",
            }}>
              <div style={{ fontSize: "clamp(30px, 4vw, 48px)" }}>{g.icon}</div>
              <div style={{
                color: "white", fontWeight: 900,
                fontSize: "clamp(16px, 2vw, 22px)",
                letterSpacing: "0.06em",
                marginTop: "clamp(8px, 1vh, 12px)",
                textShadow: `0 0 14px ${g.accent}99`,
              }}>{g.name}</div>
              <div style={{
                color: "rgba(200,180,255,0.82)",
                fontSize: "clamp(12.5px, 1.5vw, 15px)",
                marginTop: "8px", lineHeight: 1.5,
              }}>{g.body}</div>
            </div>
          ))}
        </div>
      </SlideFrame>
    ),
  },

  // 5. USER JOURNEY
  {
    key: "journey",
    render: () => (
      <SlideFrame eyebrow="USER JOURNEY">
        <H1>Play first. Everything else is optional.</H1>
        <div style={{ height: "clamp(12px, 2vh, 24px)" }} />
        <Step n={1} title="Play" body="Open Rhythm or Simon. No wallet required. Pure skill." />
        <Step n={2} title="Connect" body="Google, email, or wallet via Privy. 10 seconds. No seed phrase." />
        <Step n={3} title="Mint Game Pass" body="Soulbound NFT with your username. A few cents of CELO for gas. Unlocks leaderboards and hosted Cups." />
        <Step n={4} title="Verify (optional)" body="One GoodDollar face scan. Only needed if you want to claim free G$ and earn from the ladder." />
        <Step n={5} title="Climb" body="Earn XP. Level up. Evolve your pet. Win weekly badges." />
      </SlideFrame>
    ),
  },

  // 6. THE ECONOMY
  {
    key: "economy",
    render: () => (
      <SlideFrame eyebrow="THE ECONOMY">
        <H1>Free to play. Prizes are real.</H1>
        <BulletList>
          <Bullet accent={GREEN}>
            <strong>Play costs nothing.</strong> No token to buy. No deposit. Open the app and play.
          </Bullet>
          <Bullet accent={GOLD}>
            <strong>Cups pay real prizes.</strong> Seasonal cups, sponsor partnerships, and challenge events route USDC and G$ to the top of the standings. Sealed on-chain. Paid straight to the wallet.
          </Bullet>
          <Bullet accent={MAGENTA}>
            <strong>Weekly seasons mint badges.</strong> Bronze, Silver, and Gold per game, per week. On chain and auditable.
          </Bullet>
          <Bullet accent={CYAN}>
            <strong>The arena is live.</strong> Challenge MARKOV free in instant best-of-5 RPS · it learns your patterns, matches are provably fair, wins climb the weekly ladder. G$ powers refills and perks; the pool pays climbers. Free G$ claims every 24h from GoodDollar.
          </Bullet>
          <Bullet accent="#f472b6">
            <strong>Habitat economy.</strong> Players spend G$ to unlock cosmetic habitat tiers. Every purchase routes 20% G$ to the GoodDollar UBI pool, 80% to platform sustainability. G$ activity recycles into the economy that gates entry.
          </Bullet>
        </BulletList>
      </SlideFrame>
    ),
  },

  // 7. RETENTION STACK
  {
    key: "retention",
    render: () => (
      <SlideFrame eyebrow="RETENTION">
        <H1>Seven loops that keep you coming back.</H1>
        <div style={{
          marginTop: "clamp(16px, 2vh, 28px)",
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
          gap: "clamp(10px, 1.4vw, 18px)",
          maxWidth: "1180px",
        }}>
          {[
            { icon: "📊", title: "XP and Levels", body: "Every game earns XP. No cap.", c: GOLD },
            { icon: "🐣", title: "Pet Evolution", body: "5 stages. Egg to King Slime.", c: GREEN },
            { icon: "🏆", title: "Rank Tiers", body: "Bronze to Master. Updates weekly.", c: MAGENTA },
            { icon: "🎯", title: "Daily Missions", body: "3 missions. Refresh every 24h.", c: "#f97316" },
            { icon: "🔥", title: "Streaks", body: "Skip a day, your flame freezes. Play to thaw.", c: CYAN },
            { icon: "✦", title: "Achievements", body: "13 milestones. NFT badges ship next.", c: "#f472b6" },
            { icon: "🏡", title: "Habitats", body: "5 free + 5 paid tiers. G$ unlocks route 90% to the UBI pool.", c: "#a78bfa" },
          ].map((loop, i) => (
            <div key={i} style={{
              borderRadius: "14px",
              background: "rgba(20,10,50,0.6)",
              border: `1.5px solid ${loop.c}66`,
              padding: "clamp(10px, 1.4vh, 14px)",
              boxShadow: `0 0 16px ${loop.c}22`,
            }}>
              <div style={{
                display: "flex", alignItems: "center", gap: "10px",
              }}>
                <span style={{ fontSize: "clamp(20px, 2.4vw, 26px)" }}>{loop.icon}</span>
                <span style={{
                  color: "white", fontWeight: 900,
                  fontSize: "clamp(13px, 1.6vw, 16px)",
                  letterSpacing: "0.04em",
                }}>{loop.title}</span>
              </div>
              <div style={{
                color: "rgba(200,180,255,0.75)",
                fontSize: "clamp(11.5px, 1.35vw, 13.5px)",
                marginTop: "6px", lineHeight: 1.45,
              }}>{loop.body}</div>
            </div>
          ))}
        </div>
      </SlideFrame>
    ),
  },

  // 8. DISTRIBUTION
  {
    key: "distribution",
    render: () => (
      <SlideFrame eyebrow="DISTRIBUTION">
        <H1>Players are already here.</H1>
        <BulletList>
          <Bullet accent={GREEN}>
            <strong>MiniPay native.</strong> Runs inside the largest stablecoin wallet on Celo · millions of monthly actives across Africa, LatAm, and South Asia. No separate install. Auto-connect via the injected provider.
          </Bullet>
          <Bullet accent={GOLD}>
            <strong>Celo mainnet.</strong> Sub-cent fees, one-second finality. No gas wall, no L2 bridge friction.
          </Bullet>
          <Bullet accent={MAGENTA}>
            <strong>Web, not app store.</strong> Share a link. It opens. Updates ship instantly. No review queue, no platform tax.
          </Bullet>
          <Bullet accent={CYAN}>
            <strong>Social login.</strong> Most of our base has never used a wallet. Privy lets them play in 10 seconds via Google, email, or any embedded wallet · no seed phrase.
          </Bullet>
        </BulletList>
      </SlideFrame>
    ),
  },

  // 9. DEVELOPER PLATFORM
  {
    key: "platform",
    render: () => (
      <SlideFrame eyebrow="THE PLATFORM">
        <H1>Open to games. Open to agents. Open to extension.</H1>
        <Lead>
          GameArena is the social on-chain community where verified humans on Celo come to play. The arena is open to external skill games AND to other autonomous agents. New game, new agent, new economy primitive · all three plug into the same identity, leaderboard, prize, and on-chain attestation infrastructure we already built.
        </Lead>
        <div style={{
          marginTop: "clamp(16px, 3vh, 32px)",
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
          gap: "clamp(12px, 1.6vw, 20px)",
          maxWidth: "1100px",
        }}>
          {[
            { icon: "🔌", title: "Plug in a skill game", body: "Ship a frontend client + scoring rules. Score vouchers, leaderboards, and seasons are already built. No contract redeploy.", c: GREEN },
            { icon: "🤖", title: "Plug in an agent", body: "Register on the same ERC-8004 Agent Trust Protocol. A2A v0.3 discovery means any compliant agent slots into the same match and attestation surfaces MARKOV uses today.", c: "#22d3ee" },
            { icon: "🏆", title: "Shared infrastructure", body: "Identity, scores, seasons, cups, XP, streaks, pet system, and prize pools. Every new game and agent inherits all of it.", c: MAGENTA },
            { icon: "🌍", title: "Instant reach", body: "Verified humans, MiniPay distribution, and a built community on day one. No cold start.", c: GOLD },
          ].map((card, i) => (
            <div key={i} style={{
              borderRadius: "16px",
              background: `linear-gradient(180deg, ${card.c}18 0%, rgba(0,0,0,0.3) 100%)`,
              border: `1.5px solid ${card.c}55`,
              padding: "clamp(14px, 2vh, 20px)",
            }}>
              <div style={{ fontSize: "clamp(26px, 3vw, 38px)" }}>{card.icon}</div>
              <div style={{ color: "white", fontWeight: 900, fontSize: "clamp(13px, 1.6vw, 17px)", marginTop: "8px" }}>{card.title}</div>
              <div style={{ color: "rgba(200,180,255,0.75)", fontSize: "clamp(11.5px, 1.3vw, 13.5px)", marginTop: "4px", lineHeight: 1.45 }}>{card.body}</div>
            </div>
          ))}
        </div>
      </SlideFrame>
    ),
  },

  // 10. TRACTION (live numbers from /api/stats)
  {
    key: "traction",
    render: () => <TractionSlide />,
  },

  // 10. TECH & TRUST
  {
    key: "tech",
    render: () => (
      <SlideFrame eyebrow="TECH AND TRUST">
        <H1>Every score, settlement, and attestation lives on chain.</H1>
        <BulletList>
          <Bullet accent={GOLD}>
            <strong>Celo mainnet.</strong> Scores, G$ flows, and badges write to the chain first. The database mirrors chain state, not the other way around.
          </Bullet>
          <Bullet accent={GREEN}>
            <strong>Signed scores.</strong> EIP-712 vouchers. Backend signs, wallet countersigns. Neither side can post a score alone.
          </Bullet>
          <Bullet accent="#22d3ee">
            <strong>ERC-8004 trust layer.</strong> MARKOV is Token #6386. Every match produces four parallel signals · economic settlement on the platform contract, reputation attestation on the ERC-8004 Feedback Registry, A2A v0.3 discovery for other agents, and an in-persona Moltbook post. No human in the loop.
          </Bullet>
          <Bullet accent={MAGENTA}>
            <strong>Soulbound Game Pass.</strong> One per human. No transfers. No bot secondary market.
          </Bullet>
          <Bullet accent="#f472b6">
            <strong>Face scan.</strong> GoodDollar Identity SDK at the door. No bots, no farms, no sybil scripts.
          </Bullet>
        </BulletList>
      </SlideFrame>
    ),
  },

  // 11. ROADMAP
  {
    key: "roadmap",
    render: () => (
      <SlideFrame eyebrow="ROADMAP">
        <H1>What you get. What is next.</H1>
        <div style={{
          marginTop: "clamp(18px, 3vh, 30px)",
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
          gap: "clamp(14px, 2vw, 22px)",
          maxWidth: "1200px",
        }}>
          {[
            {
              label: "SHIPPED",
              c: GREEN,
              items: [
                "Rhythm Rush and Simon Memory live",
                "MARKOV · Token #6386 on ERC-8004 Agent Trust Protocol",
                "A2A v0.3 discovery card · open to other agents",
                "Player-signed reputation feedback on chain after every match",
                "Free play, no wallet required",
                "Weekly seasons with Bronze, Silver, Gold badges",
                "Arena Cups with USDC and G$ prize pools",
                "XP, levels, and 5 stage pet evolution",
                "Daily missions, achievements, play streaks",
                "Arena + GamePass contracts deployed on Celo mainnet",
                "Game Pass, username mint, MiniPay and Privy auth",
                "Karma project page for builder reputation",
              ],
            },
            {
              label: "NEXT",
              c: GOLD,
              items: [
                "Instant AI arena inside the game flow",
                "Achievement NFT badge mint",
                "Tournament brackets",
                "True player vs player with matchmaking",
                "Third skill game",
                "MCP server surface for MARKOV",
              ],
            },
            {
              label: "HORIZON",
              c: MAGENTA,
              items: [
                "Open developer platform · plug in your game, pay to list, access the player base",
                "Second autonomous agent on the platform via A2A discovery",
                "Signed oracle anti cheat at scale",
                "Public SDK for third party game integration",
                "Native shells for app stores",
              ],
            },
          ].map((col, i) => (
            <div key={i} style={{
              borderRadius: "18px",
              background: "linear-gradient(180deg, rgba(20,10,50,0.8), rgba(6,1,24,0.95))",
              border: `1.5px solid ${col.c}`,
              padding: "clamp(16px, 2.4vh, 22px)",
              boxShadow: `0 0 22px ${col.c}33`,
            }}>
              <div style={{
                color: col.c,
                fontSize: "clamp(13px, 1.6vw, 16px)",
                fontWeight: 900,
                letterSpacing: "0.22em",
                textShadow: `0 0 14px ${col.c}aa`,
                marginBottom: "clamp(10px, 1.6vh, 16px)",
              }}>{col.label}</div>
              <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
                {col.items.map((item, j) => (
                  <li key={j} style={{
                    color: "rgba(255,255,255,0.85)",
                    fontSize: "clamp(12.5px, 1.55vw, 15px)",
                    lineHeight: 1.5,
                    padding: "4px 0",
                    borderLeft: `2px solid ${col.c}66`,
                    paddingLeft: "10px",
                    marginBottom: "6px",
                  }}>{item}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </SlideFrame>
    ),
  },

  // 12. ASK + CONTACT
  {
    key: "ask",
    render: () => (
      <SlideFrame eyebrow="THE ASK">
        <H1>Build the arena with us.</H1>
        <Lead>
          Three lanes. Pick the one that fits you.
        </Lead>
        <div style={{
          marginTop: "clamp(14px, 2vh, 22px)",
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
          gap: "clamp(14px, 1.8vw, 22px)",
          maxWidth: "1100px",
        }}>
          {[
            { c: GREEN, title: "Funding", body: "Seed. Tournaments, a third skill game, MCP surface for MARKOV, and a two engineer team for 12 months." },
            { c: GOLD, title: "Distribution", body: "MiniPay dapp store, Celo Foundation intros, wallet integrations, GoodDollar co-marketing." },
            { c: MAGENTA, title: "Partnership", body: "Skill-game studios, autonomous-agent teams, and brands sponsoring verified-human-only cups." },
          ].map((a, i) => (
            <div key={i} style={{
              borderRadius: "18px",
              background: `linear-gradient(180deg, ${a.c}22 0%, rgba(0,0,0,0.35) 100%)`,
              border: `1.5px solid ${a.c}`,
              padding: "clamp(14px, 2vh, 20px)",
            }}>
              <div style={{
                color: "white", fontWeight: 900,
                fontSize: "clamp(16px, 2vw, 22px)",
                textShadow: `0 0 14px ${a.c}aa`,
              }}>{a.title}</div>
              <div style={{
                color: "rgba(200,180,255,0.82)",
                fontSize: "clamp(12.5px, 1.5vw, 15px)",
                marginTop: "8px", lineHeight: 1.5,
              }}>{a.body}</div>
            </div>
          ))}
        </div>
        <div style={{
          marginTop: "clamp(22px, 4vh, 40px)",
          display: "flex", flexWrap: "wrap", gap: "clamp(10px, 1.5vw, 16px)",
          alignItems: "center",
        }}>
          <a href="https://gamearenahq.xyz" target="_blank" rel="noreferrer"
            style={{
              padding: "clamp(10px, 1.4vh, 14px) clamp(18px, 2.4vw, 28px)",
              borderRadius: "999px",
              background: `linear-gradient(160deg, ${GREEN} 0%, #15803d 100%)`,
              border: "2px solid rgba(255,255,255,0.5)",
              color: "white", fontWeight: 900,
              fontSize: "clamp(13px, 1.7vw, 16px)",
              letterSpacing: "0.1em",
              textDecoration: "none",
              boxShadow: "0 0 24px rgba(34,197,94,0.5), inset 0 4px 10px rgba(255,255,255,0.4)",
            }}>
            PLAY NOW →
          </a>
          {/* Telegram + X as compact icon-only chips so the row stays
              one-line on a 390px phone instead of wrapping into a busy
              stack. Tooltip via aria-label preserves accessibility. */}
          <a href="https://t.me/+oY4inbBoglViNmE0" target="_blank" rel="noreferrer"
            aria-label="Join our Telegram"
            style={{
              padding: "clamp(10px, 1.4vh, 14px)",
              borderRadius: "999px",
              background: "rgba(20,10,50,0.6)",
              border: `1.5px solid ${CYAN}`,
              color: "white",
              display: "inline-flex", alignItems: "center", justifyContent: "center",
              textDecoration: "none",
            }}>
            <svg width="clamp(18px, 2vw, 22px)" height="clamp(18px, 2vw, 22px)" viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 0C5.373 0 0 5.373 0 12s5.373 12 12 12 12-5.373 12-12S18.627 0 12 0zm5.894 8.221-1.97 9.28c-.145.658-.537.818-1.084.508l-3-2.21-1.447 1.394c-.16.16-.295.295-.605.295l.213-3.053 5.56-5.023c.242-.213-.054-.333-.373-.12L7.19 13.367l-2.96-.924c-.643-.204-.657-.643.136-.953l11.57-4.461c.537-.194 1.006.131.958.192z" />
            </svg>
          </a>
          <a href="https://x.com/gamearenahq" target="_blank" rel="noreferrer"
            aria-label="Follow @gamearenahq on X"
            style={{
              padding: "clamp(10px, 1.4vh, 14px)",
              borderRadius: "999px",
              background: "rgba(20,10,50,0.6)",
              border: "1.5px solid rgba(255,255,255,0.6)",
              color: "white",
              display: "inline-flex", alignItems: "center", justifyContent: "center",
              textDecoration: "none",
            }}>
            <svg width="clamp(16px, 1.8vw, 20px)" height="clamp(16px, 1.8vw, 20px)" viewBox="0 0 24 24" fill="currentColor">
              <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
            </svg>
          </a>
          <span style={{
            color: "rgba(200,180,255,0.6)",
            fontSize: "clamp(11px, 1.3vw, 13px)",
            fontFamily: "monospace",
          }}>gamearenahq.xyz</span>
        </div>
      </SlideFrame>
    ),
  },

  // 13. PLAY NOW (QR)
  {
    key: "play",
    render: () => <PlayNowSlide />,
  },
];

// ─── The deck shell ───────────────────────────────────────────────────────────

export default function PitchDeckPage() {
  const [i, setI] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const touchStartX = useRef<number | null>(null);

  const total = SLIDES.length;
  const go = (delta: number) => setI(n => Math.max(0, Math.min(total - 1, n + delta)));
  const goTo = (n: number) => setI(Math.max(0, Math.min(total - 1, n)));

  // Keyboard navigation — arrow keys, space, f for fullscreen
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || e.key === " ") { e.preventDefault(); go(1); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); go(-1); }
      else if (e.key === "Home") { e.preventDefault(); setI(0); }
      else if (e.key === "End") { e.preventDefault(); setI(total - 1); }
      else if (e.key.toLowerCase() === "f") {
        e.preventDefault();
        if (document.fullscreenElement) document.exitFullscreen();
        else containerRef.current?.requestFullscreen?.();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [total]);

  // Touch swipe
  const onTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current == null) return;
    const dx = (e.changedTouches[0]?.clientX ?? 0) - touchStartX.current;
    if (Math.abs(dx) > 60) go(dx < 0 ? 1 : -1);
    touchStartX.current = null;
  };

  const slide = SLIDES[i];

  return (
    <div
      ref={containerRef}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
      style={{
        position: "fixed", inset: 0, overflow: "hidden",
        background: `radial-gradient(ellipse 80% 60% at 50% 15%, ${ROYAL} 0%, #3b0a9e 30%, #1a044a 60%, #0a0120 100%)`,
        fontFamily: "inherit",
      }}
    >
      {/* Vignette */}
      <div style={{
        position: "absolute", inset: 0, pointerEvents: "none",
        background: "radial-gradient(ellipse at 50% 50%, transparent 35%, rgba(5,1,20,0.55) 100%)",
      }} />

      {/* Slide */}
      <div key={slide.key} style={{
        position: "absolute", inset: 0,
        animation: "fadeIn 0.35s ease both",
      }}>
        {slide.render()}
      </div>

      {/* Prev / Next arrows — chevrons rendered as SVG so they're font
          independent. Previously used ‹ › text characters, but the custom
          Melon Pop body font has no glyph for those, and the browser fell
          back to a .notdef box that looked like a tiny white rectangle.
          zIndex guards against slide content painting on top. */}
      {i > 0 && (
        <button
          onClick={() => go(-1)}
          aria-label="Previous slide"
          style={{
            position: "absolute", top: "50%", left: "clamp(10px, 2.4vw, 28px)",
            transform: "translateY(-50%)", zIndex: 20,
            width: "clamp(48px, 5.2vw, 60px)", height: "clamp(48px, 5.2vw, 60px)",
            borderRadius: "50%",
            background: "rgba(20,10,50,0.88)",
            border: `2px solid ${GOLD}`,
            boxShadow: `0 0 0 4px rgba(251,191,36,0.15), 0 10px 26px rgba(0,0,0,0.6), inset 0 2px 6px rgba(255,255,255,0.1)`,
            cursor: "pointer",
            display: "flex", alignItems: "center", justifyContent: "center",
            backdropFilter: "blur(8px)",
            padding: 0,
          }}
        >
          <svg width="60%" height="60%" viewBox="0 0 24 24" fill="none"
            stroke={GOLD} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"
            style={{ filter: `drop-shadow(0 0 8px ${GOLD}aa)` }}>
            <polyline points="15 18 9 12 15 6" />
          </svg>
        </button>
      )}
      {i < total - 1 && (
        <button
          onClick={() => go(1)}
          aria-label="Next slide"
          style={{
            position: "absolute", top: "50%", right: "clamp(10px, 2.4vw, 28px)",
            transform: "translateY(-50%)", zIndex: 20,
            width: "clamp(48px, 5.2vw, 60px)", height: "clamp(48px, 5.2vw, 60px)",
            borderRadius: "50%",
            background: "rgba(20,10,50,0.88)",
            border: `2px solid ${GOLD}`,
            boxShadow: `0 0 0 4px rgba(251,191,36,0.15), 0 10px 26px rgba(0,0,0,0.6), inset 0 2px 6px rgba(255,255,255,0.1)`,
            cursor: "pointer",
            display: "flex", alignItems: "center", justifyContent: "center",
            backdropFilter: "blur(8px)",
            padding: 0,
          }}
        >
          <svg width="60%" height="60%" viewBox="0 0 24 24" fill="none"
            stroke={GOLD} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"
            style={{ filter: `drop-shadow(0 0 8px ${GOLD}aa)` }}>
            <polyline points="9 18 15 12 9 6" />
          </svg>
        </button>
      )}

      {/* Progress dots + slide counter */}
      <div style={{
        position: "absolute", bottom: "clamp(14px, 2.4vh, 24px)", left: 0, right: 0,
        display: "flex", justifyContent: "center", gap: "6px",
        pointerEvents: "none",
      }}>
        {SLIDES.map((_, idx) => (
          <button
            key={idx}
            onClick={() => goTo(idx)}
            aria-label={`Go to slide ${idx + 1}`}
            style={{
              pointerEvents: "auto",
              width: idx === i ? "24px" : "8px",
              height: "8px",
              borderRadius: "999px",
              background: idx === i ? GOLD : "rgba(255,255,255,0.25)",
              border: "none",
              cursor: "pointer",
              transition: "all 0.2s",
              boxShadow: idx === i ? `0 0 12px ${GOLD}` : "none",
              padding: 0,
            }}
          />
        ))}
      </div>

      {/* Slide counter + hint */}
      <div style={{
        position: "absolute", top: "clamp(12px, 2vh, 20px)", right: "clamp(12px, 2vw, 24px)",
        color: "rgba(200,180,255,0.45)",
        fontSize: "clamp(10px, 1.2vw, 12px)",
        fontWeight: 800,
        letterSpacing: "0.14em",
      }}>
        {String(i + 1).padStart(2, "0")} / {String(total).padStart(2, "0")}
      </div>

      {/* Back to app — top-left */}
      <Link href="/home" style={{
        position: "absolute", top: "clamp(12px, 2vh, 20px)", left: "clamp(12px, 2vw, 24px)",
        color: "rgba(200,180,255,0.55)",
        fontSize: "clamp(10px, 1.2vw, 12px)",
        fontWeight: 700,
        letterSpacing: "0.14em",
        textDecoration: "none",
      }}>← APP</Link>
    </div>
  );
}
