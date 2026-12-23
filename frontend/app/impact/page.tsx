"use client";

// ─── /impact · Interactive Milestone 1 Public Metrics Studio ───────────────
// Zero-login on-chain transparency experience for GoodDollar, Flow State
// voters, grant reviewers, and players. Powered by GET /api/public-metrics
// (same SQL RPCs & Celo chain indexers as /admin, strictly aggregate-only,
// 5-minute cached, zero PII).
//
// Interactive features:
//   • 1-click "Copy Report" snapshot (formatted live summary for Demo Days / Flow State)
//   • Interactive G$ → 20% UBI Pool split visualizer (All-time + interactive presets)
//   • Inline SVG sparklines on secondary KPI tiles
//   • Tabbed Full-Width Chart Spotlight (with Peak Day, Daily Avg & Period Total + "All Charts" toggle)
//   • Interactive Retention Cohort Heatmap inspector (hover/tap any cell for exact wallet counts)
//   • Clean SQL & Definition Inspector Modal on every metric (never stretches the grid)

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import AppHeader from "@/components/AppHeader";
import AppBottomNav from "@/components/AppBottomNav";
import { Donut, TimeChart, type Point } from "@/components/admin/charts";
import { CONTRACT_ADDRESSES } from "@/lib/contracts";

// ─── Types ───────────────────────────────────────────────────────────────
interface SeriesRow { day: string; metric: string; value: number }
interface RetentionRow { cohort: string; cohortSize: number; weekOffset: number; players: number }
interface GameRow { game: string; played: number; players: number }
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
  claimStreak?: {
    totalUniqueClaimers: number;
    goalUniqueClaimers: number;
    active7dStreak: number;
    ever7dStreak: number;
    goal7dStreak: number;
    claimedToday: number;
    claims7d: number;
    claims30d: number;
    topStreak: number;
    milestones: { day3: number; day7: number; day14: number; day30: number };
    bonusGPending: number;
    bonusGPaid: number;
  };
  games: GameRow[];
  retention: RetentionRow[];
  series: SeriesRow[];
}

// ─── Constants & Specs ───────────────────────────────────────────────────
const FLOW_STATE_URL = "https://flowstate.network/flow-councils/42220/0x889e0aadaa3f8b28a794ef70da147827c620a590";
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

type ChartTab = "players" | "verified" | "games" | "economy";

const T = {
  bg: "linear-gradient(180deg, #f5f2ff 0%, #ebe4ff 100%)",
  ink: "#1c0e42",
  inkMuted: "#52407a",
  surface: "#ffffff",
  soft: "#f4f0ff",
  line: "rgba(76, 29, 149, 0.11)",
  accent: "#6d28d9",
  green: "#15803d",
  amber: "#b45309",
  cyan: "#0e7490",
  display: '"Melon Pop", "Fredoka", system-ui, sans-serif',
  body: 'ui-sans-serif, system-ui, -apple-system, "SF Pro Text", sans-serif',
  mono: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
};

interface MetricSpec {
  id: string;
  title: string;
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
      title: "Active Players (DAU / WAU / MAU)",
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
      title: "Registered GamePass Wallets",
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
      title: "GoodDollar Verified Humans & Lapses",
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
      title: "On-Chain Verified Games",
      definition: "Total skill-game rounds verified by the backend and written on-chain via GamePass.recordScore() on Celo mainnet.",
      formula: "SUM(value) FROM daily_metrics WHERE metric = 'games_played'",
      query: `-- Window: ${from} to ${to} (${days}d)
SELECT
  SUM(value) AS games_played_all_time,
  SUM(value) FILTER (WHERE day BETWEEN '${from}' AND '${to}') AS period_games
FROM daily_metrics WHERE metric = 'games_played';`,
      verifyUrl: `https://celoscan.io/address/${CONTRACT_ADDRESSES.GAME_PASS}`,
      verifyLabel: "GamePass on CeloScan",
    },
    economy: {
      id: "economy",
      title: "G$ Economy & 20% UBI Pool Split",
      definition: "Total G$ spent on PerkShop and HabitatRegistry on-chain. Every purchase splits automatically inside the contract: 80% treasury, 20% directly to the GoodDollar UBI Pool.",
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
      title: "Week-over-Week Retention Cohorts",
      definition: "Percentage of each weekly new-player cohort that returned to record at least one on-chain game in week +1, +2, +3 and beyond.",
      formula: "cohort_active_in_week_k / cohort_size * 100",
      query: `SELECT cohort_week, cohort_size, week_offset,
  ROUND(100.0 * active_players / NULLIF(cohort_size, 0), 1) AS retention_pct
FROM admin_retention(8); -- 8-week on-chain cohort matrix`,
      verifyUrl: `https://celoscan.io/address/${CONTRACT_ADDRESSES.GAME_PASS}`,
      verifyLabel: "Verify on CeloScan",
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
const shortDay = (iso: string) => {
  const d = new Date(iso + "T00:00:00Z");
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
};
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

function seriesStats(pts: Point[]): { sum: number; avg: number; peak: Point | null } {
  if (!pts.length) return { sum: 0, avg: 0, peak: null };
  let sum = 0;
  let peak = pts[0]!;
  for (const p of pts) {
    sum += p.value;
    if (p.value > peak.value) peak = p;
  }
  return { sum, avg: sum / pts.length, peak };
}

// ─── Inline Mini Sparkline (Stripe / GrowThePie touch) ───────────────────
function Sparkline({ points, color }: { points: Point[]; color: string }) {
  if (points.length < 2) return null;
  const W = 96;
  const H = 30;
  const vals = points.map((p) => p.value);
  const max = Math.max(1, ...vals);
  const min = Math.min(...vals);
  const span = Math.max(1, max - min);
  const coords = points.map((p, i) => {
    const x = (i / (points.length - 1)) * W;
    const y = H - 3 - ((p.value - min) / span) * (H - 6);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const d = `M${coords.join(" L")}`;
  const area = `${d} L${W},${H} L0,${H} Z`;
  const gid = `sp-${color.replace("#", "")}`;
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true" style={{ flex: "none", overflow: "visible" }}>
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.24" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${gid})`} />
      <path d={d} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// ─── Clean SQL & Definition Inspector Modal ──────────────────────────────
function SourceModal({ spec, onClose }: { spec: MetricSpec | null; onClose: () => void }) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!spec) return;
    setCopied(false);
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [spec, onClose]);

  if (!spec) return null;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(spec.query);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch { /* ignore */ }
  };

  return (
    <div className="im-modal-bg" role="dialog" aria-modal="true" aria-label={spec.title} onClick={onClose}>
      <div className="im-modal" onClick={(e) => e.stopPropagation()}>
        <div className="im-modal-head">
          <div>
            <div className="im-k">METRIC DEFINITION &amp; SQL SOURCE</div>
            <h3 style={{ fontFamily: T.display }}>{spec.title}</h3>
          </div>
          <button type="button" className="im-modal-x" onClick={onClose} aria-label="Close">✕</button>
        </div>
        <p className="im-modal-def">{spec.definition}</p>
        <div className="im-modal-formula">
          <span>FORMULA</span>
          <code>{spec.formula}</code>
        </div>
        <pre className="im-modal-sql">{spec.query}</pre>
        <div className="im-modal-foot">
          <button type="button" className="im-btn-dark" onClick={copy}>
            {copied ? "✓ SQL copied" : "Copy SQL query"}
          </button>
          <a href={spec.verifyUrl} target="_blank" rel="noopener noreferrer" className="im-btn-link">
            {spec.verifyLabel} ↗
          </a>
        </div>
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
  const [activeSpecId, setActiveSpecId] = useState<string | null>(null);
  const [copiedAddr, setCopiedAddr] = useState<string | null>(null);
  const [copiedReport, setCopiedReport] = useState(false);
  const [isDesktop, setIsDesktop] = useState(false);

  // Interactive states
  const [chartTab, setChartTab] = useState<ChartTab>("players");
  const [showAllCharts, setShowAllCharts] = useState(false);
  const [simAmount, setSimAmount] = useState<number | null>(null); // null = live all-time
  const [hoverCohort, setHoverCohort] = useState<{ cohort: string; size: number; week: number; players: number; pct: number } | null>(null);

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
  const activeSpec = activeSpecId ? (SPECS[activeSpecId] ?? null) : null;

  const checkedWallets = vr ? vr.verified + vr.lapsed + vr.never + vr.blacklisted : 0;
  const everVerified = vr ? vr.verified + vr.lapsed : 0;
  const verifiedPct = everVerified > 0 ? Math.round(((vr?.verified ?? 0) / everVerified) * 100) : 0;
  const hasSpend = !!mo && mo.allTime.spentG > 0;
  const ubiSharePct = hasSpend ? Math.round((mo!.allTime.ubiG / mo!.allTime.spentG) * 100) : 20;

  // Interactive UBI split numbers (either live all-time or simulated amount)
  const displaySpentG = simAmount ?? (mo?.allTime.spentG ?? 0);
  const displayUbiG = simAmount !== null ? Math.round(simAmount * 0.2) : (mo?.allTime.ubiG ?? 0);
  const displayTreasuryG = simAmount !== null ? Math.round(simAmount * 0.8) : (mo?.allTime.keptG ?? 0);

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

  const copyDemoDayReport = async () => {
    if (!data || !ov || !vr || !mo) return;
    const text = [
      `GameArena Live On-Chain Snapshot (${data.to} UTC · Celo Block #${fmt(ov.gamepassBlock)})`,
      `• Active Players: ${fmt(ov.dau)} DAU · ${fmt(ov.wau)} WAU · ${fmt(ov.mau)} MAU`,
      `• GamePass Wallets: ${fmt(ov.registered)} registered (+${fmt(sumMetric("registered_new"))} in ${days}d)`,
      `• GoodDollar Verified: ${fmt(vr.verified)} active · ${fmt(vr.lapsed)} lapsed · ${fmt(vr.expiring14d)} expiring <=14d`,
      `• On-Chain Games: ${fmt(ov.gamesPlayed)} total (+${fmt(sumMetric("games_played"))} in ${days}d)`,
      `• G$ Economy: ${fmt(mo.allTime.spentG)} G$ spent · ${fmt(mo.allTime.ubiG)} G$ routed to GoodDollar UBI Pool (20%)`,
      `Verify live: https://gamearenahq.xyz/impact`,
    ].join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopiedReport(true);
      setTimeout(() => setCopiedReport(false), 2000);
    } catch { /* ignore */ }
  };

  // Spotlight chart summary stats
  const activePts = seriesMap.get("active_players") ?? [];
  const gamesPts = seriesMap.get("games_played") ?? [];
  const spentPts = seriesMap.get("spent_g") ?? [];
  const ubiPts = seriesMap.get("ubi_g") ?? [];
  const regPts = seriesMap.get("registered_new") ?? [];
  const activeSt = useMemo(() => seriesStats(activePts), [activePts]);
  const gamesSt = useMemo(() => seriesStats(gamesPts), [gamesPts]);
  const spentSt = useMemo(() => seriesStats(spentPts), [spentPts]);
  const ubiSt = useMemo(() => seriesStats(ubiPts), [ubiPts]);

  return (
    <div className="im-root">
      <AppHeader />

      <main className="im-main">
        {/* Top Bar: Title + Live Status + Copy Report + Range Switcher */}
        <section className="im-head">
          <div>
            <h1 style={{ fontFamily: T.display }}>Impact &amp; On-Chain Metrics</h1>
            <div className="im-meta-row">
              <span className="im-live">
                <i className="im-dot" aria-hidden="true" />
                Celo Mainnet
                {ov?.gamepassBlock ? ` · Block #${fmt(ov.gamepassBlock)}` : ""}
                {data?.updatedAt ? ` · Synced ${relTime(data.updatedAt)}` : ""}
              </span>
              <span className="im-sep" aria-hidden="true">·</span>
              <a href={`https://celoscan.io/address/${CONTRACT_ADDRESSES.GAME_PASS}`} target="_blank" rel="noopener noreferrer">CeloScan ↗</a>
              <a href={FLOW_STATE_URL} target="_blank" rel="noopener noreferrer">Flow State ↗</a>
              <a href={KARMA_URL} target="_blank" rel="noopener noreferrer">Karma GAP ↗</a>
              <a href={`/api/public-metrics?days=${days}`} target="_blank" rel="noopener noreferrer">JSON API ↗</a>
            </div>
          </div>

          <div className="im-controls">
            <button
              type="button"
              className="im-copy-report"
              disabled={!data}
              onClick={() => void copyDemoDayReport()}
            >
              {copiedReport ? "✓ Snapshot copied" : "📋 Copy report"}
            </button>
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
          </div>
        </section>

        {err && (
          <div className="im-err" role="alert">
            <span>{err}</span>
            <button type="button" onClick={() => void load(days)}>Retry</button>
          </div>
        )}

        {/* GoodBuilders Season 5 · Build Milestone 2 Progress (Daily G$ Claim Streak) */}
        {data?.claimStreak && (
          <section
            aria-label="Build Milestone 2 Daily G$ Claim Streak Progress"
            style={{
              background: "#ffffff",
              border: `1px solid ${T.line}`,
              borderRadius: 20,
              padding: "16px 18px",
              marginBottom: 14,
              boxShadow: "0 10px 26px -18px rgba(76,29,149,0.28)",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
              <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: "0.1em", textTransform: "uppercase", color: T.accent }}>
                🔥 SEASON 5 · BUILD MILESTONE 2 · DAILY G$ CLAIM STREAK
              </div>
              <div style={{ fontSize: 12, fontWeight: 700, color: T.inkMuted }}>
                Today: <b style={{ color: T.ink }}>{data.claimStreak.claimedToday}</b> claims · Top streak: <b style={{ color: T.ink }}>{data.claimStreak.topStreak}d</b>
              </div>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 14 }}>
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, fontWeight: 700, color: T.ink }}>
                  <span>Unique In-App G$ Claimers</span>
                  <span>{data.claimStreak.totalUniqueClaimers} / {data.claimStreak.goalUniqueClaimers}</span>
                </div>
                <div style={{ height: 8, borderRadius: 999, background: T.soft, marginTop: 6, overflow: "hidden" }}>
                  <div style={{ height: "100%", borderRadius: 999, background: "linear-gradient(90deg, #7c3aed, #a855f7)", width: `${Math.min(100, Math.round((data.claimStreak.totalUniqueClaimers / Math.max(1, data.claimStreak.goalUniqueClaimers)) * 100))}%` }} />
                </div>
              </div>
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, fontWeight: 700, color: T.ink }}>
                  <span>7-Day Streak Holders</span>
                  <span>{data.claimStreak.ever7dStreak} / {data.claimStreak.goal7dStreak} <small style={{ color: T.inkMuted, fontWeight: 600 }}>({data.claimStreak.active7dStreak} active)</small></span>
                </div>
                <div style={{ height: 8, borderRadius: 999, background: T.soft, marginTop: 6, overflow: "hidden" }}>
                  <div style={{ height: "100%", borderRadius: 999, background: "linear-gradient(90deg, #16a34a, #4ade80)", width: `${Math.min(100, Math.round((data.claimStreak.ever7dStreak / Math.max(1, data.claimStreak.goal7dStreak)) * 100))}%` }} />
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Row 1 · Asymmetric 2-Card Hero Row */}
        <section className="im-hero-grid" aria-label="Core GoodDollar impact metrics">
          {/* Signature Violet Hero: Interactive G$ Economy & 20% UBI Split */}
          <article className="im-hero-dark">
            <div className="im-card-top">
              <span className="im-k-dark">G$ ECONOMY · AUTOMATIC 80 / 20 CONTRACT SPLIT</span>
              <button type="button" className="im-src-dark" onClick={() => setActiveSpecId("economy")} aria-label="View G$ economy SQL definition">
                SQL ⓘ
              </button>
            </div>

            <div className="im-hero-val">
              {loading && !mo ? "—" : fmtG(displaySpentG)}
              <small>{simAmount !== null ? "G$ simulated spend" : "G$ spent on-chain"}</small>
            </div>

            {/* Interactive split presets: Live All-Time vs Simulate */}
            <div className="im-sim-pills" role="group" aria-label="Inspect live or simulated G$ split">
              <button type="button" className={simAmount === null ? "on" : ""} onClick={() => setSimAmount(null)}>Live total</button>
              <button type="button" className={simAmount === 1000 ? "on" : ""} onClick={() => setSimAmount(1000)}>1k G$</button>
              <button type="button" className={simAmount === 10000 ? "on" : ""} onClick={() => setSimAmount(10000)}>10k G$</button>
              <button type="button" className={simAmount === 100000 ? "on" : ""} onClick={() => setSimAmount(100000)}>100k G$</button>
            </div>

            <div className="im-flow-bar" aria-hidden="true">
              <span className="im-flow-ubi" style={{ width: `${simAmount !== null ? 20 : Math.min(100, Math.max(15, ubiSharePct))}%` }} />
              <span className="im-flow-ops" />
            </div>

            <div className="im-hero-stats">
              <div>
                <b style={{ color: "#fde68a" }}>{loading && !mo ? "—" : `${fmtG(displayUbiG)} G$`}</b>
                <span>→ GoodDollar UBI Pool ({simAmount !== null ? "20%" : hasSpend ? `${ubiSharePct}%` : "20% split"})</span>
              </div>
              <div>
                <b>{loading && !mo ? "—" : `${fmtG(displayTreasuryG)} G$`}</b>
                <span>
                  {simAmount !== null
                    ? "→ Arena operations (80%)"
                    : mo?.period.spentG
                      ? `Operations · +${fmtG(mo.period.spentG)} G$ in ${days}d`
                      : `${fmt(mo?.allTime.purchases ?? 0)} on-chain purchases`}
                </span>
              </div>
            </div>
          </article>

          {/* Elevated Light Hero: GoodDollar Verified Humans + Lapses */}
          <article className="im-card im-hero-light">
            <div className="im-card-top">
              <span className="im-k">GOODDOLLAR VERIFIED HUMANS</span>
              <button type="button" className="im-src" onClick={() => setActiveSpecId("verified")} aria-label="View verification SQL definition">
                SQL ⓘ
              </button>
            </div>
            <div className="im-val-lg" style={{ color: T.green }}>
              {loading && !vr ? "—" : fmt(vr?.verified ?? 0)}
              <small>active right now</small>
            </div>
            <div className="im-ver-bar" aria-hidden="true">
              <i style={{ width: `${verifiedPct}%`, background: T.green }} />
              <i style={{ width: `${Math.max(0, 100 - verifiedPct)}%`, background: "#f59e0b" }} />
            </div>
            <div className="im-hero-stats light">
              <div>
                <b style={{ color: T.amber }}>{loading && !vr ? "—" : fmt(vr?.lapsed ?? 0)}</b>
                <span>Lapsed (expired)</span>
              </div>
              <div>
                <b>{loading && !vr ? "—" : fmt(vr?.expiring14d ?? 0)}</b>
                <span>Expiring ≤14d</span>
              </div>
              <div>
                <b>{everVerified ? fmt(everVerified) : "—"}</b>
                <span>Ever face-verified</span>
              </div>
            </div>
          </article>
        </section>

        {/* Row 2 · 3 Crisp Secondary KPI Tiles with Inline Sparklines */}
        <section className="im-tri" aria-label="Activity and growth metrics">
          <article className="im-card">
            <div className="im-card-top">
              <span className="im-k">ACTIVE PLAYERS</span>
              <button type="button" className="im-src" onClick={() => setActiveSpecId("active")}>SQL ⓘ</button>
            </div>
            <div className="im-kpi-body">
              <div>
                <div className="im-val">{loading && !ov ? "—" : fmt(ov?.dau ?? 0)} <small>DAU</small></div>
                <div className="im-sub-row">
                  <span><b>{loading && !ov ? "—" : fmt(ov?.wau ?? 0)}</b> WAU</span>
                  <span><b>{loading && !ov ? "—" : fmt(ov?.mau ?? 0)}</b> MAU</span>
                </div>
              </div>
              <Sparkline points={activePts} color={T.cyan} />
            </div>
          </article>

          <article className="im-card">
            <div className="im-card-top">
              <span className="im-k">GAMEPASS WALLETS</span>
              <button type="button" className="im-src" onClick={() => setActiveSpecId("wallets")}>SQL ⓘ</button>
            </div>
            <div className="im-kpi-body">
              <div>
                <div className="im-val">{loading && !ov ? "—" : fmt(ov?.registered ?? 0)}</div>
                <div className="im-sub-row">
                  <span className="im-pill good">+{fmt(sumMetric("registered_new"))} ({days}d)</span>
                  <span>{ov?.playersScored ? `${fmt(ov.playersScored)} scored` : "on-chain"}</span>
                </div>
              </div>
              <Sparkline points={regPts} color={T.green} />
            </div>
          </article>

          <article className="im-card">
            <div className="im-card-top">
              <span className="im-k">ON-CHAIN GAMES</span>
              <button type="button" className="im-src" onClick={() => setActiveSpecId("games")}>SQL ⓘ</button>
            </div>
            <div className="im-kpi-body">
              <div>
                <div className="im-val">{loading && !ov ? "—" : fmt(ov?.gamesPlayed ?? 0)}</div>
                <div className="im-sub-row">
                  <span className="im-pill brand">+{fmt(sumMetric("games_played"))} ({days}d)</span>
                  <span>Celo verified</span>
                </div>
              </div>
              <Sparkline points={gamesPts} color={T.accent} />
            </div>
          </article>
        </section>

        {/* Row 3 · Interactive Chart Spotlight (Tabbed Full-Width OR All 4 Grid) */}
        <section className="im-card" aria-label="Interactive trend explorer">
          <div className="im-spot-head">
            <div className="im-tabs" role="tablist" aria-label="Metric charts">
              {([
                ["players", "Active & New"],
                ["verified", "Registered & Verified"],
                ["games", "On-Chain Games"],
                ["economy", "G$ & 20% UBI"],
              ] as [ChartTab, string][]).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={!showAllCharts && chartTab === id}
                  className={!showAllCharts && chartTab === id ? "on" : ""}
                  onClick={() => { setShowAllCharts(false); setChartTab(id); }}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="im-spot-actions">
              <button
                type="button"
                className={`im-src${showAllCharts ? " active-chip" : ""}`}
                onClick={() => setShowAllCharts((v) => !v)}
              >
                {showAllCharts ? "Spotlight view" : "Show all 4"}
              </button>
              <button
                type="button"
                className="im-src"
                onClick={() => setActiveSpecId(chartTab === "players" ? "active" : chartTab)}
              >
                SQL ⓘ
              </button>
            </div>
          </div>

          {!showAllCharts ? (
            <>
              {/* Summary Strip for the active tab */}
              <div className="im-spot-strip">
                {chartTab === "players" && (
                  <>
                    <span>Daily avg active: <b>{activeSt.avg.toFixed(1)}</b></span>
                    <span>Peak day: <b>{activeSt.peak ? `${fmt(activeSt.peak.value)} on ${shortDay(activeSt.peak.day)}` : "—"}</b></span>
                    <span>New wallets ({days}d): <b>+{fmt(sumMetric("registered_new"))}</b></span>
                  </>
                )}
                {chartTab === "verified" && (
                  <>
                    <span>Verified now: <b>{fmt(vr?.verified ?? 0)}</b></span>
                    <span>Lapsed: <b>{fmt(vr?.lapsed ?? 0)}</b></span>
                    <span>Total registered: <b>{fmt(ov?.registered ?? 0)}</b></span>
                  </>
                )}
                {chartTab === "games" && (
                  <>
                    <span>Total ({days}d): <b>{fmt(gamesSt.sum)} games</b></span>
                    <span>Daily avg: <b>{gamesSt.avg.toFixed(1)}</b></span>
                    <span>Peak day: <b>{gamesSt.peak ? `${fmt(gamesSt.peak.value)} on ${shortDay(gamesSt.peak.day)}` : "—"}</b></span>
                  </>
                )}
                {chartTab === "economy" && (
                  <>
                    <span>Spent ({days}d): <b>{fmtG(spentSt.sum)} G$</b></span>
                    <span>20% to UBI ({days}d): <b>{fmtG(ubiSt.sum)} G$</b></span>
                    <span>Peak day: <b>{spentSt.peak ? `${fmtG(spentSt.peak.value)} G$ on ${shortDay(spentSt.peak.day)}` : "—"}</b></span>
                  </>
                )}
              </div>

              {chartTab === "players" && (
                <TimeChart
                  height={270}
                  mode="last"
                  series={[
                    { name: "Active players", color: T.cyan, points: activePts },
                    { name: "New GamePass wallets", color: T.green, points: regPts },
                  ]}
                />
              )}
              {chartTab === "verified" && (
                <TimeChart
                  height={270}
                  mode="last"
                  series={[
                    { name: "Registered wallets", color: T.accent, points: seriesMap.get("registered_total") ?? [] },
                    { name: "Verified humans", color: T.green, points: seriesMap.get("verified_total") ?? [] },
                  ]}
                />
              )}
              {chartTab === "games" && (
                <TimeChart
                  height={270}
                  kind="bar"
                  series={[{ name: "Games played", color: T.accent, points: gamesPts }]}
                />
              )}
              {chartTab === "economy" && (
                <TimeChart
                  height={270}
                  kind="bar"
                  unit=" G$"
                  series={[
                    { name: "G$ Spent", color: T.accent, points: spentPts },
                    { name: "20% to UBI", color: T.cyan, points: ubiPts },
                  ]}
                />
              )}
            </>
          ) : (
            <div className="im-charts-all">
              <div>
                <h3 className="im-sub-h">Active &amp; New GamePass Wallets</h3>
                <TimeChart height={210} mode="last" series={[{ name: "Active players", color: T.cyan, points: activePts }, { name: "New GamePass wallets", color: T.green, points: regPts }]} />
              </div>
              <div>
                <h3 className="im-sub-h">Registered &amp; Verified Wallets</h3>
                <TimeChart height={210} mode="last" series={[{ name: "Registered wallets", color: T.accent, points: seriesMap.get("registered_total") ?? [] }, { name: "Verified humans", color: T.green, points: seriesMap.get("verified_total") ?? [] }]} />
              </div>
              <div>
                <h3 className="im-sub-h">On-Chain Games per Day</h3>
                <TimeChart height={210} kind="bar" series={[{ name: "Games played", color: T.accent, points: gamesPts }]} />
              </div>
              <div>
                <h3 className="im-sub-h">G$ Spent &amp; 20% UBI Flow</h3>
                <TimeChart height={210} kind="bar" unit=" G$" series={[{ name: "G$ Spent", color: T.accent, points: spentPts }, { name: "20% to UBI", color: T.cyan, points: ubiPts }]} />
              </div>
            </div>
          )}
        </section>

        {/* Row 4 · Interactive Retention Cohort Heatmap + Verification Breakdown */}
        <section className="im-split" aria-label="Retention and verification breakdown">
          <article className="im-card">
            <div className="im-card-top">
              <div>
                <h2 style={{ fontFamily: T.display }}>Week-over-Week Retention</h2>
                <p className="im-desc">Hover or tap any cell to inspect exact returning wallet counts.</p>
              </div>
              <button type="button" className="im-src" onClick={() => setActiveSpecId("retention")}>SQL ⓘ</button>
            </div>

            <div className="im-cohort-readout" aria-live="polite">
              {hoverCohort ? (
                <>
                  Cohort <b>{shortDay(hoverCohort.cohort)}</b> ({fmt(hoverCohort.size)} wallets) → Week <b>+{hoverCohort.week}</b>: <b>{fmt(hoverCohort.players)} returned ({hoverCohort.pct}%)</b>
                </>
              ) : (
                "Tap or hover any retention cell to inspect exact wallet counts."
              )}
            </div>

            {cohorts.length > 0 ? (
              <div className="im-table-wrap">
                <table className="im-cohort" onMouseLeave={() => setHoverCohort(null)}>
                  <thead>
                    <tr>
                      <th scope="col">Cohort</th>
                      <th scope="col">N</th>
                      {weekOffsets.map((w) => (
                        <th key={w} scope="col" className={hoverCohort?.week === w ? "hi" : ""}>+{w}w</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {cohorts.map((c) => {
                      const size = cellOf(c, 0)?.cohortSize ?? 0;
                      const rowActive = hoverCohort?.cohort === c;
                      return (
                        <tr key={c} className={rowActive ? "row-hi" : ""}>
                          <td className="im-c-date">{c.slice(5, 10)}</td>
                          <td className="im-c-n">{fmt(size)}</td>
                          {weekOffsets.map((w) => {
                            const x = cellOf(c, w);
                            const pct = x && size > 0 ? Math.round((x.players / size) * 100) : null;
                            const fill = pct === null ? "#f8f5ff" : `rgba(109, 40, 217, ${Math.min(1, 0.12 + (pct / 100) * 0.88)})`;
                            const fg = pct !== null && pct >= 72 ? "#ffffff" : T.ink;
                            const selected = rowActive && hoverCohort?.week === w;
                            return (
                              <td
                                key={w}
                                style={{ background: fill, color: fg }}
                                className={`im-c-cell${selected ? " sel" : ""}${pct !== null ? " live" : ""}`}
                                onMouseEnter={() => { if (pct !== null && x) setHoverCohort({ cohort: c, size, week: w, players: x.players, pct }); }}
                                onClick={() => { if (pct !== null && x) setHoverCohort({ cohort: c, size, week: w, players: x.players, pct }); }}
                              >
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
                <p className="im-desc">GoodDollar Identity status across checked wallets ({everVerified ? `${Math.round(((vr?.lapsed ?? 0) / everVerified) * 100)}% historical lapse rate` : "swept daily"}).</p>
              </div>
              <button type="button" className="im-src" onClick={() => setActiveSpecId("verified")}>SQL ⓘ</button>
            </div>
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
                  <p className="im-desc" style={{ marginTop: 4 }}>{fmt(vr.notCheckedYet)} additional wallets queued for initial sweep.</p>
                )}
              </>
            ) : (
              <p className="im-empty">{loading ? "Loading verification state…" : "Verification summary unavailable."}</p>
            )}
          </article>
        </section>

        {/* Row 5 · Games Breakdown */}
        {activeGames.length > 0 && (
          <section className="im-card" aria-label="Games breakdown">
            <div className="im-card-top">
              <div>
                <h2 style={{ fontFamily: T.display }}>What Gets Played ({days}d)</h2>
                <p className="im-desc">On-chain runs and unique players per game across the selected {days}-day window.</p>
              </div>
              <button type="button" className="im-src" onClick={() => setActiveSpecId("games")}>SQL ⓘ</button>
            </div>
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

        {/* Row 6 · Flow State CTA + Contract Registry */}
        <section className="im-vote">
          <div>
            <div className="im-k-dark" style={{ color: "#fde68a" }}>GOODBUILDERS SEASON 5 · FLOW STATE</div>
            <h2 style={{ fontFamily: T.display, color: "#ffffff", margin: "4px 0 6px" }}>Back GameArena with your GoodDollar vote</h2>
            <p style={{ margin: 0, fontSize: 14, color: "rgba(255,255,255,0.88)", lineHeight: 1.5 }}>
              Every verified human gets a fresh allocation every Wednesday. Every number above is auditable on Celo mainnet.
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
              <p className="im-desc">Every figure on this page comes from these Celo mainnet contracts (chain 42220).</p>
            </div>
            <a href={DUNE_URL} target="_blank" rel="noopener noreferrer" className="im-mini-link">Historical Dune ↗</a>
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

      <SourceModal spec={activeSpec} onClose={() => setActiveSpecId(null)} />
      {isDesktop && <AppBottomNav wide />}

      <style>{`
        .im-root { min-height: 100dvh; background: ${T.bg}; color: ${T.ink}; font-family: ${T.body}; padding-bottom: 44px; }
        .im-main { max-width: 1140px; margin: 0 auto; padding: 20px 18px 36px; display: flex; flex-direction: column; gap: 18px; }

        .im-head { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 14px; }
        .im-head h1 { margin: 0; font-size: clamp(28px, 5vw, 38px); line-height: 1.05; color: ${T.ink}; font-weight: 400; letter-spacing: -0.01em; }
        .im-meta-row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; margin-top: 8px; font-size: 13px; font-weight: 600; color: ${T.inkMuted}; }
        .im-meta-row a { color: ${T.accent}; font-weight: 700; text-decoration: none; }
        .im-meta-row a:hover { text-decoration: underline; }
        .im-sep { opacity: 0.4; }
        .im-live { display: inline-flex; align-items: center; gap: 8px; font-variant-numeric: tabular-nums; }
        .im-dot { width: 8px; height: 8px; border-radius: 50%; background: ${T.green}; box-shadow: 0 0 0 4px rgba(21,128,61,0.18); flex: none; }

        .im-controls { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
        .im-copy-report {
          min-height: 44px; padding: 0 14px; border-radius: 14px; border: 1px solid ${T.line};
          background: #fff; color: ${T.ink}; font-size: 13px; font-weight: 800; cursor: pointer;
          box-shadow: 0 4px 16px -10px rgba(76,29,149,0.22); transition: transform 0.12s, background 0.15s;
        }
        .im-copy-report:hover { background: ${T.soft}; }
        .im-copy-report:active { transform: scale(0.97); }
        .im-copy-report:disabled { opacity: 0.5; cursor: default; }

        .im-ranges { display: inline-flex; background: rgba(255,255,255,0.88); border: 1px solid ${T.line}; border-radius: 14px; padding: 3px; gap: 3px; box-shadow: 0 4px 16px -10px rgba(76,29,149,0.25); }
        .im-ranges button { min-width: 46px; min-height: 38px; border: none; border-radius: 10px; background: transparent; color: ${T.inkMuted}; font-weight: 800; font-size: 13px; cursor: pointer; transition: background 0.15s, color 0.15s; }
        .im-ranges button.on { background: ${T.accent}; color: #fff; box-shadow: 0 2px 8px -2px rgba(109,40,217,0.5); }

        .im-err { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 12px 16px; border-radius: 16px; background: #fee2e2; color: #991b1b; font-size: 13.5px; font-weight: 700; }
        .im-err button { min-height: 40px; border: none; border-radius: 10px; padding: 0 16px; background: #991b1b; color: #fff; font-weight: 800; cursor: pointer; }

        /* Row 1: Asymmetric 2-Card Hero */
        .im-hero-grid { display: grid; grid-template-columns: 1fr; gap: 16px; }
        @media (min-width: 820px) { .im-hero-grid { grid-template-columns: 1.15fr 1fr; } }

        .im-hero-dark {
          border-radius: 22px; padding: 22px; color: #fff; display: flex; flex-direction: column; gap: 12px;
          background: radial-gradient(120% 140% at 0% 0%, #6d28d9 0%, #3b1086 58%, #22094f 100%);
          box-shadow: 0 18px 40px -20px rgba(46, 16, 101, 0.65);
        }
        .im-k-dark { font-size: 11px; font-weight: 800; letter-spacing: 0.13em; color: rgba(255,255,255,0.75); }
        .im-src-dark {
          min-height: 34px; padding: 0 11px; border-radius: 999px; border: 1px solid rgba(255,255,255,0.22);
          background: rgba(255,255,255,0.1); color: #fff; font-size: 11.5px; font-weight: 800; cursor: pointer;
        }
        .im-src-dark:hover { background: rgba(255,255,255,0.18); }
        .im-hero-val { font-size: clamp(34px, 6vw, 46px); font-weight: 900; line-height: 1.02; color: #fff; font-variant-numeric: tabular-nums; display: flex; align-items: baseline; gap: 10px; flex-wrap: wrap; }
        .im-hero-val small { font-size: 14px; font-weight: 700; color: rgba(255,255,255,0.76); }

        .im-sim-pills { display: flex; flex-wrap: wrap; gap: 6px; }
        .im-sim-pills button {
          min-height: 30px; padding: 0 11px; border-radius: 999px; border: 1px solid rgba(255,255,255,0.22);
          background: rgba(255,255,255,0.08); color: rgba(255,255,255,0.86); font-size: 11.5px; font-weight: 800; cursor: pointer; transition: all 0.15s;
        }
        .im-sim-pills button.on { background: #fde68a; border-color: #fde68a; color: #3b0764; }

        .im-flow-bar { height: 9px; border-radius: 999px; background: rgba(255,255,255,0.16); overflow: hidden; display: flex; gap: 3px; }
        .im-flow-ubi { display: block; height: 100%; border-radius: 999px; background: linear-gradient(90deg, #fde68a, #f59e0b); transition: width 0.3s ease; }
        .im-flow-ops { flex: 1; height: 100%; border-radius: 999px; background: rgba(255,255,255,0.28); }

        .im-hero-stats { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; padding-top: 2px; }
        .im-hero-stats.light { grid-template-columns: repeat(3, minmax(0, 1fr)); }
        .im-hero-stats b { display: block; font-size: 18px; font-weight: 900; font-variant-numeric: tabular-nums; }
        .im-hero-stats span { display: block; font-size: 12px; color: rgba(255,255,255,0.75); margin-top: 2px; line-height: 1.3; }
        .im-hero-stats.light span { color: ${T.inkMuted}; }

        .im-hero-light { justify-content: space-between; }
        .im-val-lg { font-size: clamp(34px, 6vw, 46px); font-weight: 900; line-height: 1.02; font-variant-numeric: tabular-nums; display: flex; align-items: baseline; gap: 10px; flex-wrap: wrap; }
        .im-val-lg small { font-size: 14px; font-weight: 700; color: ${T.inkMuted}; }
        .im-ver-bar { height: 9px; border-radius: 999px; background: #f3effc; overflow: hidden; display: flex; gap: 3px; }
        .im-ver-bar i { display: block; height: 100%; border-radius: 999px; transition: width 0.35s ease; }

        /* Row 2: 3 Secondary Stat Tiles with Sparklines */
        .im-tri { display: grid; grid-template-columns: 1fr; gap: 14px; }
        @media (min-width: 720px) { .im-tri { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
        .im-kpi-body { display: flex; align-items: flex-end; justify-content: space-between; gap: 10px; }

        .im-card {
          background: #fff; border: 1px solid ${T.line}; border-radius: 22px; padding: 20px;
          display: flex; flex-direction: column; gap: 12px; min-width: 0;
          box-shadow: 0 1px 2px rgba(28, 14, 66, 0.04), 0 14px 32px -22px rgba(76, 29, 149, 0.25);
        }
        .im-card h2 { margin: 0; font-size: 19px; font-weight: 400; color: ${T.ink}; }
        .im-desc { margin: 3px 0 0; font-size: 12.5px; line-height: 1.45; color: ${T.inkMuted}; }
        .im-card-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; }
        .im-k { font-size: 11px; font-weight: 800; letter-spacing: 0.12em; color: ${T.inkMuted}; }
        .im-src {
          flex: none; min-height: 34px; padding: 0 11px; border-radius: 999px; border: 1px solid ${T.line};
          background: ${T.soft}; color: ${T.accent}; font-size: 11.5px; font-weight: 800; cursor: pointer;
          display: inline-flex; align-items: center; transition: background 0.15s;
        }
        .im-src:hover { background: #e9d5ff; }
        .im-src.active-chip { background: ${T.accent}; color: #fff; border-color: ${T.accent}; }
        .im-val { font-size: clamp(28px, 4.5vw, 34px); font-weight: 900; line-height: 1.05; color: ${T.ink}; font-variant-numeric: tabular-nums; }
        .im-val small { font-size: 13px; font-weight: 700; color: ${T.inkMuted}; }
        .im-sub-row { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; margin-top: 6px; font-size: 12.5px; color: ${T.inkMuted}; font-variant-numeric: tabular-nums; }
        .im-sub-row b { color: ${T.ink}; }
        .im-pill { display: inline-flex; align-items: center; padding: 2px 9px; border-radius: 999px; font-size: 11.5px; font-weight: 800; }
        .im-pill.good { background: #dcfce7; color: #166534; }
        .im-pill.brand { background: #f3e8ff; color: ${T.accent}; }

        /* Row 3: Interactive Spotlight Charts */
        .im-spot-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; }
        .im-tabs { display: flex; flex-wrap: wrap; gap: 6px; }
        .im-tabs button {
          min-height: 38px; padding: 0 14px; border-radius: 12px; border: 1px solid ${T.line};
          background: ${T.soft}; color: ${T.inkMuted}; font-size: 13px; font-weight: 800; cursor: pointer; transition: all 0.15s;
        }
        .im-tabs button.on { background: ${T.accent}; border-color: ${T.accent}; color: #fff; box-shadow: 0 4px 12px -4px rgba(109,40,217,0.45); }
        .im-spot-actions { display: inline-flex; align-items: center; gap: 6px; }
        .im-spot-strip {
          display: flex; flex-wrap: wrap; gap: 8px 20px; padding: 10px 14px; border-radius: 14px;
          background: #faf7ff; border: 1px solid ${T.line}; font-size: 13px; color: ${T.inkMuted}; font-variant-numeric: tabular-nums;
        }
        .im-spot-strip b { color: ${T.ink}; }
        .im-charts-all { display: grid; grid-template-columns: 1fr; gap: 20px; }
        @media (min-width: 820px) { .im-charts-all { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
        .im-sub-h { margin: 0 0 8px; font-size: 14px; font-weight: 800; color: ${T.ink}; }

        /* Row 4: Interactive Retention Heatmap + Verification Donut */
        .im-split { display: grid; grid-template-columns: 1fr; gap: 16px; }
        @media (min-width: 860px) { .im-split { grid-template-columns: 1.35fr 1fr; } }
        .im-cohort-readout {
          padding: 9px 12px; border-radius: 12px; background: #faf7ff; border: 1px solid ${T.line};
          font-size: 12.5px; color: ${T.inkMuted}; font-variant-numeric: tabular-nums;
        }
        .im-cohort-readout b { color: ${T.ink}; }
        .im-table-wrap { width: 100%; overflow-x: auto; }
        .im-cohort { width: 100%; border-collapse: separate; border-spacing: 5px; font-size: 12.5px; font-variant-numeric: tabular-nums; }
        .im-cohort th { font-size: 11px; font-weight: 800; color: ${T.inkMuted}; text-align: center; padding: 4px 2px; }
        .im-cohort th:first-child { text-align: left; }
        .im-cohort th.hi { color: ${T.accent}; }
        .im-cohort tr.row-hi .im-c-date { color: ${T.accent}; }
        .im-c-date { font-weight: 700; color: ${T.ink}; white-space: nowrap; }
        .im-c-n { font-weight: 800; color: ${T.inkMuted}; text-align: center; }
        .im-c-cell { min-width: 44px; height: 34px; border-radius: 9px; text-align: center; font-weight: 800; transition: transform 0.12s, box-shadow 0.12s; }
        .im-c-cell.live { cursor: pointer; }
        .im-c-cell.sel { transform: scale(1.06); box-shadow: 0 0 0 2px ${T.ink}; }
        .im-empty { margin: 8px 0 0; font-size: 13.5px; color: ${T.inkMuted}; }

        .im-vote { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 14px; padding: 22px 24px; border-radius: 22px; background: linear-gradient(135deg, #4c1d95 0%, #6d28d9 60%, #3b0f8f 100%); color: #fff; box-shadow: 0 16px 36px -20px rgba(76, 29, 149, 0.65); }
        .im-vote-actions { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; }
        .im-vote-primary { display: inline-flex; align-items: center; justify-content: center; min-height: 46px; padding: 0 22px; border-radius: 14px; background: #fde68a; color: #3b0764; font-size: 17px; text-decoration: none; box-shadow: 0 4px 0 rgba(0,0,0,0.2); }
        .im-vote-sec { display: inline-flex; align-items: center; justify-content: center; min-height: 46px; padding: 0 16px; border-radius: 14px; border: 1.5px solid rgba(255,255,255,0.45); color: #fff; font-size: 13.5px; font-weight: 800; text-decoration: none; }

        .im-ledger { display: flex; flex-direction: column; gap: 8px; margin-top: 4px; }
        .im-ledger-row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; padding: 11px 14px; border-radius: 14px; background: #faf7ff; border: 1px solid ${T.line}; }
        .im-ledger-name { font-size: 13px; font-weight: 800; color: ${T.ink}; }
        .im-ledger-right { display: inline-flex; align-items: center; gap: 8px; flex-wrap: wrap; }
        .im-ledger-right code { font-family: ${T.mono}; font-size: 12px; color: ${T.inkMuted}; }
        .im-mini-btn { min-height: 36px; padding: 0 12px; border-radius: 10px; border: 1px solid ${T.line}; background: #fff; color: ${T.ink}; font-size: 12px; font-weight: 800; cursor: pointer; display: inline-flex; align-items: center; }
        .im-mini-link { min-height: 36px; padding: 0 6px; font-size: 12.5px; font-weight: 800; color: ${T.accent}; text-decoration: none; display: inline-flex; align-items: center; }

        /* Clean SQL Inspector Modal */
        .im-modal-bg {
          position: fixed; inset: 0; z-index: 900; display: flex; align-items: flex-end; justify-content: center;
          background: rgba(20, 8, 48, 0.56); backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px); padding: 16px;
        }
        @media (min-width: 640px) { .im-modal-bg { align-items: center; } }
        .im-modal {
          width: 100%; max-width: 560px; max-height: 88dvh; overflow-y: auto;
          background: #fff; color: ${T.ink}; border-radius: 24px; padding: 22px;
          box-shadow: 0 28px 70px -20px rgba(20, 8, 48, 0.65); display: flex; flex-direction: column; gap: 14px;
        }
        .im-modal-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
        .im-modal-head h3 { margin: 4px 0 0; font-size: 22px; font-weight: 400; color: ${T.ink}; }
        .im-modal-x { width: 40px; height: 40px; border-radius: 12px; border: 1px solid ${T.line}; background: ${T.soft}; color: ${T.ink}; font-size: 16px; font-weight: 800; cursor: pointer; flex: none; }
        .im-modal-def { margin: 0; font-size: 14.5px; line-height: 1.55; color: ${T.ink}; }
        .im-modal-formula { display: flex; flex-direction: column; gap: 4px; padding: 10px 12px; border-radius: 12px; background: ${T.soft}; border: 1px solid ${T.line}; }
        .im-modal-formula span { font-size: 10px; font-weight: 800; letter-spacing: 0.12em; color: ${T.inkMuted}; }
        .im-modal-formula code { font-family: ${T.mono}; font-size: 12.5px; color: ${T.accent}; word-break: break-word; }
        .im-modal-sql { margin: 0; padding: 14px; border-radius: 14px; background: #160a38; color: #e9d5ff; font-family: ${T.mono}; font-size: 12px; line-height: 1.55; overflow-x: auto; white-space: pre; }
        .im-modal-foot { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; padding-top: 2px; }
        .im-btn-dark { min-height: 44px; padding: 0 18px; border: none; border-radius: 12px; background: ${T.accent}; color: #fff; font-size: 13.5px; font-weight: 800; cursor: pointer; }
        .im-btn-link { min-height: 44px; padding: 0 14px; border-radius: 12px; border: 1.5px solid ${T.line}; color: ${T.accent}; font-size: 13.5px; font-weight: 800; text-decoration: none; display: inline-flex; align-items: center; }

        @media (max-width: 640px) {
          .im-src, .im-src-dark, .im-mini-btn, .im-mini-link, .im-ranges button, .im-tabs button, .im-sim-pills button { min-height: 44px; }
        }
      `}</style>
    </div>
  );
}
