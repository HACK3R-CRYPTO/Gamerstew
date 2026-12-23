"use client";

// ─── /impact · Milestone 1 Public Metrics Panel ──────────────────────────
// Public, zero-login on-chain metrics dashboard for GoodDollar, Flow State
// voters, grant reviewers, and players. Powered by GET /api/public-metrics
// (same SQL RPCs and Celo chain indexers as /admin, strictly aggregate-only,
// 5-minute cached, zero PII). Every metric carries its written definition and
// the exact SQL/chain query behind it.

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import AppHeader from "@/components/AppHeader";
import AppBottomNav from "@/components/AppBottomNav";
import { Donut, TimeChart, type Point } from "@/components/admin/charts";
import { CONTRACT_ADDRESSES } from "@/lib/contracts";

// ─── Types ───────────────────────────────────────────────────────────────
interface SeriesRow {
  day: string;
  metric: string;
  value: number;
}
interface RetentionRow {
  cohort: string;
  cohortSize: number;
  weekOffset: number;
  players: number;
}
interface GameRow {
  game: string;
  played: number;
  players: number;
}
interface PublicMetrics {
  updatedAt: string;
  days: number;
  from: string;
  to: string;
  overview: {
    historyFrom: string | null;
    registered: number;
    playersEver: number;
    playersScored: number;
    gamesPlayed: number;
    dau: number;
    wau: number;
    mau: number;
    markovMatches: number;
    payoutsG: number;
    gamepassBlock: number;
    gamepassSyncedAt: string | null;
    purchasesBlock: number;
    purchasesSyncedAt: string | null;
  };
  verification: {
    verified: number;
    lapsed: number;
    never: number;
    blacklisted: number;
    expiring14d: number;
    onProbation: number;
    notCheckedYet: number;
    verifiedPlayed: number;
    verifiedNeverPlayed: number;
    lastChecked: string | null;
  };
  money: {
    period: { purchases: number; buyers: number; spentG: number; keptG: number; ubiG: number; prizesPaidG: number };
    allTime: { purchases: number; buyers: number; spentG: number; keptG: number; ubiG: number; prizesPaidG: number };
    readToBlock: number | null;
    readAt: string | null;
  };
  games: GameRow[];
  retention: RetentionRow[];
  series: SeriesRow[];
}

// ─── Constants & Definitions (Milestone 1 Deliverable 2) ──────────────────
const FLOW_STATE_URL =
  "https://flowstate.network/flow-councils/42220/0x889e0aadaa3f8b28a794ef70da147827c620a590";
const KARMA_URL = "https://www.karmahq.org/project/gamearena";
const DUNE_URL = "https://dune.com/ogazboiz/gamearena";
const UBI_POOL_ADDRESS = "0x43d72Ff17701B2DA814620735C39C620Ce0ea4A1";
const GOODDOLLAR_IDENTITY = "0xC361A6E67822a0EDc17D899227dd9FC50BD62F42";

const RANGES = [
  { days: 7, label: "7D" },
  { days: 30, label: "30D" },
  { days: 90, label: "90D" },
  { days: 365, label: "1Y" },
] as const;

const T = {
  bg: "linear-gradient(180deg, #f3eeff 0%, #e6dcff 100%)",
  ink: "#22104f",
  inkMuted: "#4c3575", // >= 7:1 on #ffffff
  surface: "#ffffff",
  soft: "#f3eeff",
  line: "#e6dcff",
  accent: "#6d28d9",
  green: "#15803d",
  amber: "#b45309",
  red: "#be123c",
  cyan: "#0e7490",
  display: '"Melon Pop", "Fredoka", system-ui, sans-serif',
  body: 'ui-sans-serif, system-ui, -apple-system, "SF Pro Text", sans-serif',
  mono: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
};

interface MetricSpec {
  id: string;
  definition: string;
  formula: string;
  query: string;
  verifyUrl: string;
  verifyLabel: string;
}

function getSpecs(days: number, from: string, to: string): Record<string, MetricSpec> {
  return {
    active: {
      id: "active",
      definition: "Unique wallets that played at least one verified session or recorded an on-chain score on Celo mainnet within the window (1d = DAU, 7d = WAU, 30d = MAU).",
      formula: "COUNT(DISTINCT wallet) FROM (chain_scores UNION game_sessions) IN window",
      query: `-- Window: ${from} to ${to} (${days}d) · synced from GamePass & verified sessions
SELECT
  COUNT(DISTINCT wallet) FILTER (WHERE at >= NOW() - INTERVAL '1 day')   AS dau,
  COUNT(DISTINCT wallet) FILTER (WHERE at >= NOW() - INTERVAL '7 days')  AS wau,
  COUNT(DISTINCT wallet) FILTER (WHERE at >= NOW() - INTERVAL '30 days') AS mau
FROM (
  SELECT wallet, at FROM chain_scores
  UNION ALL
  SELECT wallet, created_at AS at FROM game_sessions WHERE saved_at IS NOT NULL
) activity;`,
      verifyUrl: `https://celoscan.io/address/${CONTRACT_ADDRESSES.GAME_PASS}`,
      verifyLabel: "GamePass on CeloScan",
    },
    wallets: {
      id: "wallets",
      definition: "Total unique player wallets holding a minted GamePass NFT on Celo mainnet, plus new GamePass mints in the selected window.",
      formula: "COUNT(DISTINCT wallet) FROM GamePass Mint events",
      query: `-- Window: ${from} to ${to} (${days}d)
SELECT
  COUNT(*) AS registered_total,
  COUNT(*) FILTER (WHERE minted_at::date BETWEEN '${from}' AND '${to}') AS registered_new
FROM chain_mints; -- GamePass (${CONTRACT_ADDRESSES.GAME_PASS})`,
      verifyUrl: `https://celoscan.io/address/${CONTRACT_ADDRESSES.GAME_PASS}`,
      verifyLabel: "Verify GamePass",
    },
    verified: {
      id: "verified",
      definition: "Wallets currently passing GoodDollar Identity.isWhitelisted(wallet) on Celo mainnet, plus wallets whose verification window expired (lapsed).",
      formula: "isWhitelisted(wallet) = true (Active) vs everVerified = true AND isWhitelisted = false (Lapsed)",
      query: `-- Swept continuously against GoodDollar Identity (${GOODDOLLAR_IDENTITY})
SELECT
  COUNT(*) FILTER (WHERE status = 'verified') AS verified_now,
  COUNT(*) FILTER (WHERE status = 'lapsed')   AS lapsed,
  COUNT(*) FILTER (WHERE expires_at <= NOW() + INTERVAL '14 days') AS expiring_14d
FROM wallet_verification_state;`,
      verifyUrl: `https://celoscan.io/address/${GOODDOLLAR_IDENTITY}`,
      verifyLabel: "GoodDollar Identity",
    },
    games: {
      id: "games",
      definition: "Total skill-game rounds verified by the backend and written on-chain via GamePass.recordScore() on Celo mainnet.",
      formula: "COUNT(*) FROM GamePass ScoreRecorded events (all skill games)",
      query: `-- Window: ${from} to ${to} (${days}d)
SELECT
  SUM(value) AS games_played_all_time,
  SUM(value) FILTER (WHERE day BETWEEN '${from}' AND '${to}') AS period_games
FROM daily_metrics WHERE metric = 'games_played';`,
      verifyUrl: DUNE_URL,
      verifyLabel: "Open in Dune",
    },
    economy: {
      id: "economy",
      definition: "Total G$ spent on PerkShop and HabitatRegistry on-chain. Every purchase splits automatically inside the contract: 80% treasury, 20% to GoodDollar UBI Pool.",
      formula: "SUM(amount_g) from PerkPurchased & HabitatUnlocked events; UBI = 20% contract split",
      query: `-- Window: ${from} to ${to} (${days}d)
SELECT
  SUM(total_g)    AS spent_g,
  SUM(ubi_g)      AS ubi_pool_g,   -- 20% routed to ${UBI_POOL_ADDRESS}
  SUM(treasury_g) AS treasury_g    -- 80% operations
FROM indexed_purchases; -- PerkShop + HabitatRegistry on Celo`,
      verifyUrl: `https://celoscan.io/address/${UBI_POOL_ADDRESS}`,
      verifyLabel: "UBI Pool on CeloScan",
    },
    retention: {
      id: "retention",
      definition: "Percentage of each weekly new-player cohort that recorded at least one on-chain game in week +1, +2, +3 and beyond.",
      formula: "cohort_active_in_week_k / cohort_size * 100",
      query: `SELECT cohort_week, cohort_size, week_offset,
  ROUND(100.0 * active_players / NULLIF(cohort_size, 0), 1) AS retention_pct
FROM admin_retention(8); -- 8-week on-chain cohort matrix`,
      verifyUrl: DUNE_URL,
      verifyLabel: "Open in Dune",
    },
  };
}

const GAME_LABELS: Record<string, { name: string; color: string }> = {
  rhythm: { name: "Rhythm Rush", color: "#6d28d9" },
  simon: { name: "Simon Memory", color: "#0e7490" },
  stack: { name: "Stack Tower", color: "#b45309" },
  ladder: { name: "Word Ladder", color: "#15803d" },
  strike: { name: "Street Strike", color: "#db2777" },
  nepa3d: { name: "UP NEPA 3D", color: "#4338ca" },
  "challenge-ai": { name: "Challenge AI", color: "#64748b" },
};

const CONTRACTS = [
  { name: "GamePass NFT (Scores & Identity)", address: CONTRACT_ADDRESSES.GAME_PASS },
  { name: "GoodDollar (G$) Token", address: CONTRACT_ADDRESSES.G_TOKEN },
  { name: "PerkShop (80/20 UBI Split)", address: CONTRACT_ADDRESSES.PERK_SHOP },
  { name: "HabitatRegistry (80/20 UBI Split)", address: CONTRACT_ADDRESSES.HABITAT_REGISTRY },
  { name: "GoodDollar UBI Pool Receiver", address: UBI_POOL_ADDRESS },
  { name: "GoodDollar Identity Contract", address: GOODDOLLAR_IDENTITY },
];

// ─── Helpers ─────────────────────────────────────────────────────────────
const fmt = (n: number) => Math.round(n).toLocaleString("en-US");
const fmtG = (n: number) => {
  const abs = Math.abs(n);
  if (abs >= 1_000_000) return `${(n / 1_000_000).toFixed(2).replace(/\.00$/, "")}M`;
  if (abs >= 10_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, "")}k`;
  return Math.round(n).toLocaleString("en-US");
};
const shortAddr = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
const relTime = (iso: string | null) => {
  if (!iso) return "syncing";
  const mins = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60_000));
  if (mins < 2) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 48) return `${hrs}h ago`;
  return `${Math.round(hrs / 24)}d ago`;
};

function pivotSeries(rows: SeriesRow[], from: string, to: string): Map<string, Point[]> {
  const days: string[] = [];
  const start = Date.parse(from + "T00:00:00Z");
  const end = Date.parse(to + "T00:00:00Z");
  if (Number.isFinite(start) && Number.isFinite(end) && end >= start) {
    for (let t = start; t <= end && days.length <= 400; t += 86_400_000) {
      days.push(new Date(t).toISOString().slice(0, 10));
    }
  }
  const byMetric = new Map<string, Map<string, number>>();
  for (const r of rows) {
    let m = byMetric.get(r.metric);
    if (!m) { m = new Map(); byMetric.set(r.metric, m); }
    m.set(r.day, r.value);
  }
  const CARRY_FORWARD = new Set(["registered_total", "verified_total"]);
  const out = new Map<string, Point[]>();
  for (const [metric, map] of byMetric) {
    if (CARRY_FORWARD.has(metric)) {
      let last = 0;
      out.set(
        metric,
        days.map((day) => {
          const v = map.get(day);
          if (v !== undefined) last = v;
          return { day, value: last };
        }),
      );
    } else {
      out.set(metric, days.map((day) => ({ day, value: map.get(day) ?? 0 })));
    }
  }
  return out;
}

// ─── Reusable Source / Definition Tray ───────────────────────────────────
function SourceTray({ spec, open }: { spec: MetricSpec; open: boolean }) {
  const [copied, setCopied] = useState(false);
  if (!open) return null;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(spec.query);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch { /* ignore */ }
  };
  return (
    <div className="im-tray" role="region" aria-label="Metric definition and query">
      <p className="im-tray-def"><b>Definition:</b> {spec.definition}</p>
      <p className="im-tray-form"><b>Formula:</b> <code>{spec.formula}</code></p>
      <pre className="im-tray-sql">{spec.query}</pre>
      <div className="im-tray-foot">
        <button type="button" onClick={copy} className="im-mini-btn">{copied ? "✓ Query copied" : "Copy SQL"}</button>
        <a href={spec.verifyUrl} target="_blank" rel="noopener noreferrer" className="im-mini-link">{spec.verifyLabel} ↗</a>
      </div>
    </div>
  );
}

// ─── Main Page ───────────────────────────────────────────────────────────
export default function ImpactPage() {
  const [days, setDays] = useState<number>(30);
  const [data, setData] = useState<PublicMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [openSource, setOpenSource] = useState<string | null>(null);
  const [copiedAddr, setCopiedAddr] = useState<string | null>(null);
  const [isDesktop, setIsDesktop] = useState(false);

  useEffect(() => {
    const update = () => setIsDesktop(window.innerWidth >= 900);
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  const load = useCallback(async (d: number, signal?: AbortSignal) => {
    setLoading(true);
    setErr(null);
    try {
      const res = await fetch(`/api/public-metrics?days=${d}`, { cache: "no-store", signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as PublicMetrics;
      setData(json);
    } catch (e) {
      if ((e as { name?: string })?.name === "AbortError") return;
      setErr("Could not reach the live metrics indexer right now. Try refreshing in a moment.");
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void load(days, controller.signal);
    return () => controller.abort();
  }, [days, load]);

  const seriesMap = useMemo(() => {
    if (!data) return new Map<string, Point[]>();
    return pivotSeries(data.series, data.from, data.to);
  }, [data]);

  const sumMetric = (name: string) => (seriesMap.get(name) ?? []).reduce((a, p) => a + p.value, 0);
  const toggleSource = (id: string) => setOpenSource((cur) => (cur === id ? null : id));

  const copyAddress = async (addr: string) => {
    try {
      await navigator.clipboard.writeText(addr);
      setCopiedAddr(addr);
      setTimeout(() => setCopiedAddr(null), 1500);
    } catch { /* ignore */ }
  };

  const ov = data?.overview;
  const vr = data?.verification;
  const mo = data?.money;
  const SPECS = useMemo(
    () => getSpecs(days, data?.from ?? "start", data?.to ?? "today"),
    [days, data?.from, data?.to],
  );
  const checkedWallets = vr ? vr.verified + vr.lapsed + vr.never + vr.blacklisted : 0;
  const everVerified = vr ? vr.verified + vr.lapsed : 0;
  const hasSpend = !!mo && mo.allTime.spentG > 0;
  const ubiSharePct = hasSpend ? Math.round((mo!.allTime.ubiG / mo!.allTime.spentG) * 100) : 20;
  const activeGames = useMemo(
    () => (data?.games ?? []).filter((g) => g.played > 0).sort((a, b) => b.played - a.played),
    [data],
  );
  const periodGamesTotal = useMemo(
    () => activeGames.reduce((acc, g) => acc + g.played, 0),
    [activeGames],
  );

  const cohorts = useMemo(() => {
    if (!data?.retention.length) return [];
    return [...new Set(data.retention.map((r) => r.cohort))].slice(-6);
  }, [data]);
  const cellOf = (cohort: string, off: number) =>
    data?.retention.find((r) => r.cohort === cohort && r.weekOffset === off);
  const weekOffsets = isDesktop ? [1, 2, 3, 4, 5, 6] : [1, 2, 3];

  return (
    <div className="im-root">
      <AppHeader />

      <main className="im-main">
        {/* Header · Stripe/Linear live status bar */}
        <section className="im-head">
          <div>
            <h1 style={{ fontFamily: T.display }}>Impact &amp; On-Chain Metrics</h1>
            <div className="im-live">
              <span className="im-dot" aria-hidden="true" />
              <span>
                Celo Mainnet
                {ov?.gamepassBlock ? ` · Block #${fmt(ov.gamepassBlock)}` : ""}
                {data?.updatedAt ? ` · Synced ${relTime(data.updatedAt)}` : ""}
              </span>
            </div>
          </div>
          <div className="im-ranges" role="group" aria-label="Time window">
            {RANGES.map((r) => (
              <button
                key={r.days}
                type="button"
                className={days === r.days ? "on" : ""}
                onClick={() => setDays(r.days)}
                aria-pressed={days === r.days}
              >
                {r.label}
              </button>
            ))}
          </div>
        </section>

        {/* 5-Second Proof Strip */}
        <nav className="im-proof" aria-label="Independent verification links">
          <a href={`https://celoscan.io/address/${CONTRACT_ADDRESSES.GAME_PASS}`} target="_blank" rel="noopener noreferrer">CeloScan GamePass ↗</a>
          <a href={FLOW_STATE_URL} target="_blank" rel="noopener noreferrer">Flow State Council ↗</a>
          <a href={KARMA_URL} target="_blank" rel="noopener noreferrer">Karma GAP ↗</a>
          <a href={`/api/public-metrics?days=${days}`} target="_blank" rel="noopener noreferrer">Public JSON API ↗</a>
        </nav>

        {err && (
          <div className="im-err" role="alert">
            <span>{err}</span>
            <button type="button" onClick={() => void load(days)}>Retry</button>
          </div>
        )}

        {/* Tier 1 · 5-Card KPI Bento */}
        <section className="im-bento" aria-label="Key metrics">
          {/* 1. Active Players */}
          <article className="im-card">
            <div className="im-card-top">
              <span className="im-k">ACTIVE PLAYERS</span>
              <button type="button" className="im-src" aria-expanded={openSource === "active"} onClick={() => toggleSource("active")}>ⓘ Source</button>
            </div>
            <div className="im-val">{loading && !ov ? "—" : fmt(ov?.dau ?? 0)} <small>DAU</small></div>
            <div className="im-sub-row">
              <span><b>{loading && !ov ? "—" : fmt(ov?.wau ?? 0)}</b> WAU (7d)</span>
              <span><b>{loading && !ov ? "—" : fmt(ov?.mau ?? 0)}</b> MAU (30d)</span>
            </div>
            <SourceTray spec={SPECS.active} open={openSource === "active"} />
          </article>

          {/* 2. Wallets */}
          <article className="im-card">
            <div className="im-card-top">
              <span className="im-k">WALLETS</span>
              <button type="button" className="im-src" aria-expanded={openSource === "wallets"} onClick={() => toggleSource("wallets")}>ⓘ Source</button>
            </div>
            <div className="im-val">{loading && !ov ? "—" : fmt(ov?.registered ?? 0)}</div>
            <div className="im-sub-row">
              <span className="im-pill good">+{fmt(sumMetric("registered_new"))} minted ({days}d)</span>
              <span>{ov?.playersScored ? `${fmt(ov.playersScored)} scored` : "on-chain"}</span>
            </div>
            <SourceTray spec={SPECS.wallets} open={openSource === "wallets"} />
          </article>

          {/* 3. Verified Humans + Lapses */}
          <article className="im-card">
            <div className="im-card-top">
              <span className="im-k">VERIFIED HUMANS</span>
              <button type="button" className="im-src" aria-expanded={openSource === "verified"} onClick={() => toggleSource("verified")}>ⓘ Source</button>
            </div>
            <div className="im-val" style={{ color: T.green }}>{loading && !vr ? "—" : fmt(vr?.verified ?? 0)}</div>
            <div className="im-sub-row">
              <span className="im-pill warn">{fmt(vr?.lapsed ?? 0)} lapsed</span>
              <span>{vr?.expiring14d ? `${fmt(vr.expiring14d)} expiring ≤14d` : checkedWallets ? `${Math.round(((vr?.verified ?? 0) / checkedWallets) * 100)}% of checked` : "GoodDollar"}</span>
            </div>
            <SourceTray spec={SPECS.verified} open={openSource === "verified"} />
          </article>

          {/* 4. On-Chain Games */}
          <article className="im-card">
            <div className="im-card-top">
              <span className="im-k">ON-CHAIN GAMES</span>
              <button type="button" className="im-src" aria-expanded={openSource === "games"} onClick={() => toggleSource("games")}>ⓘ Source</button>
            </div>
            <div className="im-val">{loading && !ov ? "—" : fmt(ov?.gamesPlayed ?? 0)}</div>
            <div className="im-sub-row">
              <span className="im-pill brand">+{fmt(sumMetric("games_played"))} in {days}d</span>
              <span>Celo verified</span>
            </div>
            <SourceTray spec={SPECS.games} open={openSource === "games"} />
          </article>

          {/* 5. G$ Spent & 20% UBI Pool */}
          <article className="im-card im-card-wide">
            <div className="im-card-top">
              <span className="im-k">G$ SPENT &amp; 20% UBI POOL</span>
              <button type="button" className="im-src" aria-expanded={openSource === "economy"} onClick={() => toggleSource("economy")}>ⓘ Source</button>
            </div>
            <div className="im-val">
              {loading && !mo ? "—" : fmtG(mo?.allTime.spentG ?? 0)} <small>G$ spent</small>
            </div>
            <div className="im-sub-row">
              <span className="im-pill ubi">
                {fmtG(mo?.allTime.ubiG ?? 0)} G$ to UBI Pool ({hasSpend ? `${ubiSharePct}%` : "20% split"})
              </span>
              {mo && mo.period.spentG > 0 && <span><b>+{fmtG(mo.period.spentG)} G$</b> in {days}d</span>}
              <span><b>{fmtG(mo?.allTime.prizesPaidG ?? 0)} G$</b> paid to players</span>
            </div>
            <SourceTray spec={SPECS.economy} open={openSource === "economy"} />
          </article>
        </section>

        {/* Tier 2 · Interactive SVG Trend Charts */}
        <section className="im-charts" aria-label="Trend charts">
          <article className="im-card">
            <div className="im-card-top">
              <div>
                <h2 style={{ fontFamily: T.display }}>Active &amp; New Players</h2>
                <p className="im-desc">Daily wallets recording an on-chain score vs newly registered GamePass wallets.</p>
              </div>
              <button type="button" className="im-src" aria-expanded={openSource === "chart-active"} onClick={() => toggleSource("chart-active")}>ⓘ Source</button>
            </div>
            <SourceTray spec={SPECS.active} open={openSource === "chart-active"} />
            <TimeChart
              height={230}
              mode="last"
              series={[
                { name: "Active players", color: T.cyan, points: seriesMap.get("active_players") ?? [] },
                { name: "New GamePass wallets", color: T.green, points: seriesMap.get("registered_new") ?? [] },
              ]}
            />
          </article>

          <article className="im-card">
            <div className="im-card-top">
              <div>
                <h2 style={{ fontFamily: T.display }}>Registered &amp; Verified Wallets</h2>
                <p className="im-desc">Cumulative GamePass wallets vs currently verified GoodDollar humans. Live lapses ({fmt(vr?.lapsed ?? 0)}) are shown in the KPI and breakdown below.</p>
              </div>
              <button type="button" className="im-src" aria-expanded={openSource === "chart-ver"} onClick={() => toggleSource("chart-ver")}>ⓘ Source</button>
            </div>
            <SourceTray spec={SPECS.verified} open={openSource === "chart-ver"} />
            <TimeChart
              height={230}
              mode="last"
              series={[
                { name: "Registered wallets", color: T.accent, points: seriesMap.get("registered_total") ?? [] },
                { name: "Verified humans", color: T.green, points: seriesMap.get("verified_total") ?? [] },
              ]}
            />
          </article>

          <article className="im-card">
            <div className="im-card-top">
              <div>
                <h2 style={{ fontFamily: T.display }}>On-Chain Games per Day</h2>
                <p className="im-desc">Verified runs recorded via GamePass.recordScore() on Celo mainnet.</p>
              </div>
              <button type="button" className="im-src" aria-expanded={openSource === "chart-games"} onClick={() => toggleSource("chart-games")}>ⓘ Source</button>
            </div>
            <SourceTray spec={SPECS.games} open={openSource === "chart-games"} />
            <TimeChart
              height={230}
              kind="bar"
              series={[{ name: "Games played", color: T.accent, points: seriesMap.get("games_played") ?? [] }]}
            />
          </article>

          <article className="im-card">
            <div className="im-card-top">
              <div>
                <h2 style={{ fontFamily: T.display }}>G$ Spent &amp; 20% UBI Flow</h2>
                <p className="im-desc">On-chain G$ spend across PerkShop and HabitatRegistry, with 20% routed automatically to UBI.</p>
              </div>
              <button type="button" className="im-src" aria-expanded={openSource === "chart-money"} onClick={() => toggleSource("chart-money")}>ⓘ Source</button>
            </div>
            <SourceTray spec={SPECS.economy} open={openSource === "chart-money"} />
            <TimeChart
              height={230}
              kind="bar"
              unit=" G$"
              series={[
                { name: "G$ Spent", color: T.accent, points: seriesMap.get("spent_g") ?? [] },
                { name: "20% to UBI", color: T.cyan, points: seriesMap.get("ubi_g") ?? [] },
              ]}
            />
          </article>
        </section>

        {/* Tier 3 · Week-over-Week Retention Cohort Heatmap + Verification Breakdown */}
        <section className="im-split" aria-label="Retention and verification breakdown">
          <article className="im-card">
            <div className="im-card-top">
              <div>
                <h2 style={{ fontFamily: T.display }}>Week-over-Week Retention</h2>
                <p className="im-desc">Share of each weekly new-wallet cohort that returned to record an on-chain score in later weeks.</p>
              </div>
              <button type="button" className="im-src" aria-expanded={openSource === "retention"} onClick={() => toggleSource("retention")}>ⓘ Source</button>
            </div>
            <SourceTray spec={SPECS.retention} open={openSource === "retention"} />
            {cohorts.length > 0 ? (
              <div className="im-table-wrap">
                <table className="im-cohort">
                  <thead>
                    <tr>
                      <th scope="col">Cohort</th>
                      <th scope="col">N</th>
                      {weekOffsets.map((w) => (
                        <th key={w} scope="col">+{w}w</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {cohorts.map((c) => {
                      const size = cellOf(c, 0)?.cohortSize ?? 0;
                      return (
                        <tr key={c}>
                          <td className="im-c-date">{c.slice(5, 10)}</td>
                          <td className="im-c-n">{fmt(size)}</td>
                          {weekOffsets.map((w) => {
                            const x = cellOf(c, w);
                            const pct = x && size > 0 ? Math.round((x.players / size) * 100) : null;
                            const fill = pct === null ? "#f8f5ff" : `rgba(109, 40, 217, ${Math.min(1, 0.12 + (pct / 100) * 0.88)})`;
                            const fg = pct !== null && pct >= 72 ? "#ffffff" : T.ink;
                            return (
                              <td key={w} style={{ background: fill, color: fg }} className="im-c-cell">
                                {pct === null ? "—" : `${pct}%`}
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="im-empty">{loading ? "Loading retention cohorts…" : "Not enough weekly cohorts yet."}</p>
            )}
          </article>

          <article className="im-card">
            <div className="im-card-top">
              <div>
                <h2 style={{ fontFamily: T.display }}>Verification Breakdown</h2>
                <p className="im-desc">Live GoodDollar Identity status across checked wallets ({everVerified ? `${Math.round(((vr?.lapsed ?? 0) / everVerified) * 100)}% historical lapse rate` : "swept daily"}).</p>
              </div>
              <button type="button" className="im-src" aria-expanded={openSource === "ver-donut"} onClick={() => toggleSource("ver-donut")}>ⓘ Source</button>
            </div>
            <SourceTray spec={SPECS.verified} open={openSource === "ver-donut"} />
            {vr ? (
              <>
                <Donut
                  center={checkedWallets ? `${Math.round((vr.verified / checkedWallets) * 100)}%` : "—"}
                  sub="of checked"
                  parts={[
                    { label: "Verified now", value: vr.verified, color: "#15803d" },
                    { label: "Lapsed", value: vr.lapsed, color: "#b45309" },
                    { label: "Never verified", value: vr.never, color: "#c4b5fd" },
                    { label: "Blacklisted", value: vr.blacklisted, color: "#be123c" },
                  ].filter((p) => p.value > 0 || p.label === "Verified now")}
                />
                {vr.notCheckedYet > 0 && (
                  <p className="im-desc" style={{ marginTop: 4 }}>{fmt(vr.notCheckedYet)} additional wallets queued for initial on-chain sweep.</p>
                )}
              </>
            ) : (
              <p className="im-empty">{loading ? "Loading verification state…" : "Verification summary unavailable."}</p>
            )}
          </article>
        </section>

        {/* Games Breakdown ({days}d) */}
        {activeGames.length > 0 && (
          <section className="im-card" aria-label="Games breakdown">
            <div className="im-card-top">
              <div>
                <h2 style={{ fontFamily: T.display }}>What Gets Played ({days}d)</h2>
                <p className="im-desc">On-chain runs and unique players per game across the selected {days}-day window.</p>
              </div>
              <button type="button" className="im-src" aria-expanded={openSource === "games-dist"} onClick={() => toggleSource("games-dist")}>ⓘ Source</button>
            </div>
            <SourceTray spec={SPECS.games} open={openSource === "games-dist"} />
            <Donut
              center={fmt(periodGamesTotal)}
              sub={`runs (${days}d)`}
              parts={activeGames.slice(0, 7).map((g) => ({
                label: `${GAME_LABELS[g.game]?.name ?? g.game} (${fmt(g.players)} players)`,
                value: g.played,
                color: GAME_LABELS[g.game]?.color ?? T.accent,
              }))}
            />
          </section>
        )}

        {/* Tier 4 · Flow State Vote Banner + On-Chain Contract Registry */}
        <section className="im-vote">
          <div>
            <div className="im-k" style={{ color: "#fde68a" }}>GOODBUILDERS SEASON 5 · FLOW STATE</div>
            <h2 style={{ fontFamily: T.display, color: "#ffffff", margin: "4px 0 6px" }}>Back GameArena with your GoodDollar vote</h2>
            <p style={{ margin: 0, fontSize: 14, color: "rgba(255,255,255,0.88)", lineHeight: 1.5 }}>
              Every verified human gets a fresh allocation every Wednesday. Every metric above is auditable on Celo mainnet and Dune.
            </p>
          </div>
          <div className="im-vote-actions">
            <a href={FLOW_STATE_URL} target="_blank" rel="noopener noreferrer" className="im-vote-primary" style={{ fontFamily: T.display }}>
              Vote on Flow State ↗
            </a>
            <Link href="/vote" className="im-vote-sec">How to vote</Link>
          </div>
        </section>

        <section className="im-card" aria-label="On-chain contract registry">
          <div className="im-card-top">
            <div>
              <h2 style={{ fontFamily: T.display }}>On-Chain Verification Ledger</h2>
              <p className="im-desc">Every figure on this page is derived from these Celo mainnet contracts (chain 42220) and cross-checked on Dune.</p>
            </div>
            <a href={DUNE_URL} target="_blank" rel="noopener noreferrer" className="im-mini-link">Dune Dashboard ↗</a>
          </div>
          <div className="im-ledger">
            {CONTRACTS.map((c) => (
              <div key={c.name} className="im-ledger-row">
                <span className="im-ledger-name">{c.name}</span>
                <div className="im-ledger-right">
                  <code>{shortAddr(c.address)}</code>
                  <button type="button" className="im-mini-btn" onClick={() => void copyAddress(c.address)}>
                    {copiedAddr === c.address ? "✓ Copied" : "Copy"}
                  </button>
                  <a href={`https://celoscan.io/address/${c.address}`} target="_blank" rel="noopener noreferrer" className="im-mini-link">
                    CeloScan ↗
                  </a>
                </div>
              </div>
            ))}
          </div>
        </section>
      </main>

      {isDesktop && <AppBottomNav wide />}

      <style>{`
        .im-root { min-height: 100dvh; background: ${T.bg}; color: ${T.ink}; font-family: ${T.body}; padding-bottom: 36px; }
        .im-main { max-width: 1160px; margin: 0 auto; padding: 14px 16px 32px; display: flex; flex-direction: column; gap: 14px; }
        .im-head { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 12px; }
        .im-head h1 { margin: 0; font-size: clamp(26px, 6vw, 38px); line-height: 1.05; color: ${T.ink}; font-weight: 400; }
        .im-live { display: inline-flex; align-items: center; gap: 8px; margin-top: 6px; font-size: 13px; font-weight: 700; color: ${T.inkMuted}; font-variant-numeric: tabular-nums; }
        .im-dot { width: 9px; height: 9px; border-radius: 50%; background: ${T.green}; box-shadow: 0 0 0 4px rgba(21,128,61,0.2); flex: none; }
        .im-ranges { display: inline-flex; background: #fff; border: 1px solid ${T.line}; border-radius: 14px; padding: 3px; gap: 3px; }
        .im-ranges button { min-width: 46px; min-height: 44px; border: none; border-radius: 10px; background: transparent; color: ${T.inkMuted}; font-weight: 800; font-size: 13px; cursor: pointer; }
        .im-ranges button.on { background: ${T.accent}; color: #fff; }
        .im-proof { display: flex; flex-wrap: wrap; gap: 8px; padding: 10px 12px; border-radius: 16px; background: #fff; border: 1px solid ${T.line}; }
        .im-proof a { display: inline-flex; align-items: center; min-height: 44px; padding: 0 14px; border-radius: 999px; background: ${T.soft}; color: ${T.accent}; font-size: 12.5px; font-weight: 800; text-decoration: none; }
        .im-proof a:hover { background: #e9d5ff; }
        .im-err { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 12px 14px; border-radius: 14px; background: #fee2e2; color: #991b1b; font-size: 13.5px; font-weight: 700; }
        .im-err button { min-height: 44px; border: none; border-radius: 10px; padding: 0 16px; background: #991b1b; color: #fff; font-weight: 800; cursor: pointer; }

        .im-bento { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
        .im-card-wide { grid-column: 1 / -1; }
        @media (min-width: 900px) {
          .im-bento { grid-template-columns: repeat(5, minmax(0, 1fr)); }
          .im-card-wide { grid-column: auto; }
        }
        .im-card { background: #fff; border: 1px solid ${T.line}; border-radius: 18px; padding: 16px; display: flex; flex-direction: column; gap: 8px; min-width: 0; }
        .im-card h2 { margin: 0; font-size: 19px; font-weight: 400; color: ${T.ink}; }
        .im-desc { margin: 3px 0 0; font-size: 12.5px; line-height: 1.4; color: ${T.inkMuted}; }
        .im-card-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; }
        .im-k { font-size: 10.5px; font-weight: 800; letter-spacing: 0.12em; color: ${T.inkMuted}; }
        .im-src { flex: none; min-height: 44px; padding: 0 12px; border-radius: 999px; border: 1px solid ${T.line}; background: ${T.soft}; color: ${T.accent}; font-size: 12px; font-weight: 800; cursor: pointer; display: inline-flex; align-items: center; }
        .im-val { font-size: clamp(24px, 5vw, 32px); font-weight: 900; line-height: 1.05; color: ${T.ink}; font-variant-numeric: tabular-nums; }
        .im-val small { font-size: 13px; font-weight: 700; color: ${T.inkMuted}; }
        .im-sub-row { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; font-size: 12.5px; color: ${T.inkMuted}; font-variant-numeric: tabular-nums; }
        .im-sub-row b { color: ${T.ink}; }
        .im-pill { display: inline-flex; align-items: center; padding: 3px 8px; border-radius: 999px; font-size: 11.5px; font-weight: 800; }
        .im-pill.good { background: #dcfce7; color: #166534; }
        .im-pill.warn { background: #fef3c7; color: #92400e; }
        .im-pill.brand { background: #f3e8ff; color: ${T.accent}; }
        .im-pill.ubi { background: ${T.accent}; color: #fff; }

        .im-tray { margin-top: 6px; padding: 12px; border-radius: 14px; background: #faf7ff; border: 1px solid ${T.line}; display: flex; flex-direction: column; gap: 6px; }
        .im-tray-def, .im-tray-form { margin: 0; font-size: 12.5px; line-height: 1.45; color: ${T.ink}; }
        .im-tray-form code { font-family: ${T.mono}; font-size: 11.5px; color: ${T.accent}; word-break: break-word; }
        .im-tray-sql { margin: 4px 0 0; padding: 10px; border-radius: 10px; background: #1b0d42; color: #e9d5ff; font-family: ${T.mono}; font-size: 11.5px; line-height: 1.45; overflow-x: auto; white-space: pre; }
        .im-tray-foot { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: 2px; }
        .im-mini-btn { min-height: 44px; padding: 0 14px; border-radius: 10px; border: 1px solid ${T.line}; background: #fff; color: ${T.ink}; font-size: 12.5px; font-weight: 800; cursor: pointer; display: inline-flex; align-items: center; }
        .im-mini-link { min-height: 44px; padding: 0 6px; font-size: 12.5px; font-weight: 800; color: ${T.accent}; text-decoration: none; display: inline-flex; align-items: center; }

        .im-charts { display: grid; grid-template-columns: 1fr; gap: 12px; }
        @media (min-width: 820px) { .im-charts { grid-template-columns: repeat(2, minmax(0, 1fr)); } }

        .im-split { display: grid; grid-template-columns: 1fr; gap: 12px; }
        @media (min-width: 860px) { .im-split { grid-template-columns: 1.35fr 1fr; } }

        .im-table-wrap { width: 100%; overflow-x: auto; }
        .im-cohort { width: 100%; border-collapse: separate; border-spacing: 4px; font-size: 12.5px; font-variant-numeric: tabular-nums; }
        .im-cohort th { font-size: 11px; font-weight: 800; color: ${T.inkMuted}; text-align: center; padding: 4px 2px; }
        .im-cohort th:first-child { text-align: left; }
        .im-c-date { font-weight: 700; color: ${T.ink}; white-space: nowrap; }
        .im-c-n { font-weight: 800; color: ${T.inkMuted}; text-align: center; }
        .im-c-cell { min-width: 44px; height: 32px; border-radius: 8px; text-align: center; font-weight: 800; }
        .im-empty { margin: 8px 0 0; font-size: 13.5px; color: ${T.inkMuted}; }

        .im-vote { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 14px; padding: 20px; border-radius: 20px; background: linear-gradient(135deg, #4c1d95 0%, #6d28d9 60%, #3b0f8f 100%); color: #fff; }
        .im-vote-actions { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; }
        .im-vote-primary { display: inline-flex; align-items: center; justify-content: center; min-height: 46px; padding: 0 20px; border-radius: 14px; background: #fde68a; color: #3b0764; font-size: 17px; text-decoration: none; box-shadow: 0 4px 0 rgba(0,0,0,0.2); }
        .im-vote-sec { display: inline-flex; align-items: center; justify-content: center; min-height: 46px; padding: 0 16px; border-radius: 14px; border: 1.5px solid rgba(255,255,255,0.45); color: #fff; font-size: 13.5px; font-weight: 800; text-decoration: none; }

        .im-ledger { display: flex; flex-direction: column; gap: 8px; margin-top: 4px; }
        .im-ledger-row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; padding: 10px 12px; border-radius: 12px; background: #faf7ff; border: 1px solid ${T.line}; }
        .im-ledger-name { font-size: 13px; font-weight: 800; color: ${T.ink}; }
        .im-ledger-right { display: inline-flex; align-items: center; gap: 8px; flex-wrap: wrap; }
        .im-ledger-right code { font-family: ${T.mono}; font-size: 12px; color: ${T.inkMuted}; }
      `}</style>
    </div>
  );
}
