"use client";
import ScoreCard from "@/components/ScoreCard";

import { useFriendRoom, type FriendRoom } from "@/hooks/useFriendRoom";
import FriendsPlay from "@/components/FriendsPlay";
import { toast, startProblem } from "@/lib/toast";
import { useRouter } from "next/navigation";
import { ATTRIBUTION_SUFFIX } from "@/lib/attribution";
import React, { useEffect, useRef, useState, useCallback } from "react";
import { useAccount, useSignMessage, useWriteContract, useReadContract } from "wagmi";
import { keccak256, toBytes } from "viem";
import MintScorePrompt from "@/components/MintScorePrompt";
import { useAuth } from "@/hooks/useAuth";
import { useIsMiniPay } from "@/hooks/useMiniPay";
import { useAuthStatus } from "@/hooks/useRequireAuth";
import GuestScorePrompt, { GuestPlayChip, SetupPlayChip } from "@/components/GuestScorePrompt";
import GameLobby from "@/components/GameLobby";
import RunSaveStatus from "@/components/RunSaveStatus";

import GameResult, { FreePlayNote } from "@/components/GameResult";
import GuestLimitPrompt from "@/components/GuestLimitPrompt";
import { guestPlaysLeft, bumpGuestPlayed } from "@/lib/guestLimit";
import SaveRunOverlay from "@/components/SaveRunOverlay";
import { getPerk } from "@/lib/perks";
import { useGameJuice, JuiceOverlay } from "@/hooks/useGameJuice";
import SimonMachine from "@/components/SimonMachine";
import SimonSky from "@/components/SimonSky";

import "./simon.css";
import { useAudioSettings, effectiveGains } from "@/hooks/useAudioSettings";
import { playRankReveal, playSaveSuccess, playLevelUp, playAchievementChime } from "@/hooks/useAppAudio";
import {
  signScore, signScoreMiniPay,
  submitScore, submitScoreMiniPay,
  startGame as startGameAction,
  startGameMiniPay as startGameMiniPayAction,
} from "@/app/actions/game";
import { useIsEmbedded, getVatarSession, vatarSubmitScore } from "@/lib/vatar";
import { startVatarGame, signVatarScore } from "@/app/actions/vatar";
import { CONTRACT_ADDRESSES, GAME_PASS_ABI, detectFeeSpread } from "@/lib/contracts";
import { fetchLeaderboard, type LeaderboardEntry } from "@/lib/subgraph";
import { fetchPreview, getCachedPreview } from "@/lib/leaderboardPreview";
import { hydrateAchievement } from "@/lib/achievements";
import LevelUpToast from "@/components/LevelUpToast";
import PetEvolveToast from "@/components/PetEvolveToast";
import { PushOptInModal } from "@/components/PushOptInModal";
import { GasHelpSheet } from "@/components/GasHelpSheet";
import { LowGasBanner } from "@/components/LowGasBanner";
import { useGasStatus } from "@/hooks/useGasStatus";
import { claimGas } from "@/app/actions/gas";
import { GASLESS_SKILL_GAMES } from "@/lib/gasless";
import ArenaCrossPromo from "@/components/ArenaCrossPromo";
import { recentAverage, recordRun } from "@/lib/skillStart";
import { readSimonBest, saveSimonBest, nextSimonMilestone, type SimonBest } from "@/lib/simonBest";
import NextUp from "@/components/NextUp";

const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:3005";

// ─── Pet stages (same data as rhythm — pet evolves with your level) ──────────
type PetStage = { id: string; name: string; src: string; minLevel: number; color: string };
import { petFrame, preloadPetFaces } from "@/lib/pets";
const PET_STAGES: PetStage[] = [
  { id: "egg",     name: "Mystery Egg",   src: "/pets/stage-1-egg.png",     minLevel: 1,  color: "#e2e8f0" },
  { id: "baby",    name: "Baby Slime",    src: "/pets/stage-2-baby.png",    minLevel: 5,  color: "#22c55e" },
  { id: "teen",    name: "Teen Slime",    src: "/pets/stage-3-teen.png",    minLevel: 15, color: "#a78bfa" },
  { id: "crystal", name: "Crystal Slime", src: "/pets/stage-4-crystal.png", minLevel: 30, color: "#06b6d4" },
  { id: "king",    name: "King Slime",    src: "/pets/stage-5-king.png",    minLevel: 50, color: "#fbbf24" },
];
function petForLevel(level: number): PetStage {
  let stage = PET_STAGES[0];
  for (const s of PET_STAGES) if (level >= s.minLevel) stage = s;
  return stage;
}

// ─── Game constants ───────────────────────────────────────────────────────────
const BASE_FLASH = 500;   // ms — how long each sequence button stays lit
const BASE_DELAY = 700;   // ms — gap between sequence flashes
const MIN_FLASH  = 200;   // ms — floor on flash as rounds get long
const MIN_DELAY  = 350;   // ms — floor on gap
const BASE_SCORE = 10;    // points per cleared round
const BONUS_UNLOCK_ROUND = 5; // round at which the 5th (purple) button appears

// ─── MODES ───────────────────────────────────────────────────────────────────
// RANKED is the game as it has always been and the only mode that is signed
// and submitted. The others change the rules for fun and never leave the
// device: no gas check, no session ticket, no score signing.
// "room" is a friend-room round: the pattern comes from the room, nothing is
// signed or sent to the chain, and the result goes to the room instead.
type ModeId = "ranked" | "practice" | "lightning" | "reverse" | "room";
const MODES: { id: ModeId; name: string; tag: string; blurb: string; color: string }[] = [
  { id: "ranked", name: "Ranked", tag: "RANKED", blurb: "The real thing. Your score goes on the weekly board.", color: "#fbbf24" },
  { id: "practice", name: "Practice", tag: "FREE", blurb: "Same game, no pressure. Nothing is saved or signed.", color: "#67e8f9" },
  { id: "lightning", name: "Lightning", tag: "FREE", blurb: "The sequence plays at top speed from round 1.", color: "#f43f5e" },
  { id: "reverse", name: "Reverse", tag: "FREE", blurb: "Watch it forwards. Tap it back BACKWARDS.", color: "#c084fc" },
];
const modeById = (id: ModeId) => MODES.find((m) => m.id === id) ?? MODES[0];

// A challenge from a friend arrives as a link: /games/simon?beat=9&mode=ranked&by=Tunde
type Challenge = { rounds: number; mode: ModeId; by: string };
function readChallenge(): Challenge | null {
  if (typeof window === "undefined") return null;
  const q = new URLSearchParams(window.location.search);
  const rounds = Number(q.get("beat"));
  if (!Number.isFinite(rounds) || rounds < 1 || rounds > 500) return null;
  const mode = (q.get("mode") || "ranked") as ModeId;
  const by = (q.get("by") || "A friend").replace(/[^\p{L}\p{N} _.@-]/gu, "").slice(0, 18) || "A friend";
  return { rounds: Math.floor(rounds), mode: MODES.some((m) => m.id === mode) ? mode : "ranked", by };
}

// ─── Hard time limit ─────────────────────────────────────────────────────────
// 10 minutes per run. Visible countdown in the HUD, game ends cleanly at 0
// so the score always submits inside the backend session window (11 min TTL).
// Turns Simon from open-ended memory into memory-under-pressure — deep rounds
// must be cleared faster as the clock burns down.
const GAME_DURATION_MS = 10 * 60 * 1000;

type BtnTheme = {
  id: string;
  wall: string;
  face: string;
  glow: string;
  accent: string;
  freq: number;
};
const BASE_COLORS: BtnTheme[] = [
  { id: "red",    wall: "#5e0000", face: "linear-gradient(160deg, #fecaca 0%, #ef4444 50%, #991b1b 100%)", glow: "rgba(239,68,68,0.85)", accent: "#ef4444", freq: 261.63 }, // C4
  { id: "cyan",   wall: "#083a6b", face: "linear-gradient(160deg, #a5f3fc 0%, #06b6d4 50%, #155e75 100%)", glow: "rgba(6,182,212,0.85)", accent: "#06b6d4", freq: 329.63 }, // E4
  { id: "yellow", wall: "#5c3900", face: "linear-gradient(160deg, #fde68a 0%, #eab308 50%, #854d0e 100%)", glow: "rgba(234,179,8,0.85)",  accent: "#eab308", freq: 392.00 }, // G4
  { id: "green",  wall: "#013220", face: "linear-gradient(160deg, #86efac 0%, #10b981 50%, #14532d 100%)", glow: "rgba(16,185,129,0.85)", accent: "#10b981", freq: 523.25 }, // C5
];
const BONUS_COLOR: BtnTheme = {
  id: "purple", wall: "#3a005c",
  face: "linear-gradient(160deg, #e9d5ff 0%, #a855f7 50%, #6b21a8 100%)",
  glow: "rgba(168,85,247,0.9)", accent: "#a855f7", freq: 659.25, // E5
};
const ALL_COLORS: BtnTheme[] = [...BASE_COLORS, BONUS_COLOR];

// ─── Server-seeded pattern PRNG ──────────────────────────────────────────────
// GAMEPLAY TRANSPARENCY (games-backend/ANTICHEAT.md): to make the taps
// verifiable server-side, the pattern is derived from the session token with a
// keccak PRNG (mirror of games-backend/lib/arenaMatch.js makeRand) instead of
// Math.random. The server derives the SAME sequence from the SAME token via
// simonScoring.derivePattern, so this MUST stay byte-for-byte identical to it:
//   seed = keccak256(utf8(token)); element i = colors[floor(r*count)] where
//   r = first-4-bytes(keccak256(utf8(`${seed}|${i}`)))/2^32, count = 4 if i<5
//   else 5 (BASE_COLORS ids then BONUS_COLOR id). It still feels random to the
//   player. GUESTS/UNMINTED players have no token and keep Math.random (below).
const SIMON_SEED_BASE_IDS = ["red", "cyan", "yellow", "green"];
const SIMON_SEED_ALL_IDS  = [...SIMON_SEED_BASE_IDS, "purple"];
const SIMON_BONUS_UNLOCK_INDEX = 5;
function simonSeedFromToken(token: string): string {
  return keccak256(toBytes(token));
}
function simonDrawColorId(seedHex: string, i: number): string {
  const ids = i >= SIMON_BONUS_UNLOCK_INDEX ? SIMON_SEED_ALL_IDS : SIMON_SEED_BASE_IDS;
  const h = keccak256(toBytes(`${seedHex}|${i}`));
  const r = parseInt(h.slice(2, 10), 16) / 0x100000000; // first 4 bytes → [0,1)
  return ids[Math.floor(r * ids.length)];
}

// ─── Grades — same bands as rhythm for UI consistency ────────────────────────
function gradeFor(rounds: number) {
  if (rounds >= 15) return { letter: "S", color: "#b45309", desc: "LEGENDARY" };
  if (rounds >= 10) return { letter: "A", color: "#475569", desc: "EXCELLENT" };
  if (rounds >= 7)  return { letter: "B", color: "#0e7490", desc: "GREAT" };
  if (rounds >= 4)  return { letter: "C", color: "#15803d", desc: "GOOD" };
  return { letter: "D", color: "#c2410c", desc: "KEEP PRACTICING" };
}

// ─── Page ──────────────────────────────────────────────────────────────────────
type Phase = "idle" | "countdown" | "showing" | "playing" | "saving" | "finished";

// ─── Pet reaction event — shared by the page state + PetCompanion ─────────
// Correct = green bounce, Wrong = red wilt, Clear = gold sparkle, Bonus =
// rainbow celebration. Timestamp forces re-render/re-animate even when the
// same event type repeats (two correct taps in a row, for example).
type PetEvent = { type: "correct" | "wrong" | "clear" | "bonus"; ts: number };

export default function SimonGamePage() {
  const router = useRouter();
  const { address } = useAccount();
  // Free-play route: guests can play full runs without connecting.
  // handleGameOver self-guards (bails without an address) and the
  // finish screen shows a sign-in CTA instead of the rank/XP panel.
  // Signing in is the gate for SAVING, not PLAYING.
  const { authed, pending: authPending } = useAuthStatus();
  // Connected wallet without a GamePass (e.g. a whitelisted UBI claimer)
  // can play but scores can't save on-chain. needsMint shows a "mint to
  // save" invite instead of firing a tx that reverts "No game pass".
  const { data: hasMinted } = useReadContract({
    address: CONTRACT_ADDRESSES.GAME_PASS as `0x${string}`,
    abi: GAME_PASS_ABI,
    functionName: "hasMinted",
    args: address ? [address] : undefined,
    query: { enabled: !!address },
  });
  const needsMint = authed && hasMinted === false;

  // ─── Guest free-play limit ───────────────────────────────────────────────
  // Guests (not signed in) get GUEST_PLAY_LIMIT free runs, then a sign-in
  // gate — same funnel as Challenge AI's demo matches. isGuest is true only
  // for the not-signed-in bucket; signed-in-unminted players play unlimited.
  const isGuest = !authed && !authPending;
  // Vatar embed player (Lagos Life iframe) · no browser wallet but a custodial
  // GamePass. Their runs record on-chain via the Vatar session (effects below).
  const inVatar = useIsEmbedded();
  const [guestLeft, setGuestLeft] = useState<number>(3);
  const [guestLimitOpen, setGuestLimitOpen] = useState(false);
  const guestCountedRef = useRef(false);
  useEffect(() => { setGuestLeft(guestPlaysLeft("simon")); }, []);

  // Mobile flag drives lighter-weight GPU effects on the Simon device.
  // Stacked 80/160/240px box-shadow blurs + triple drop-shadow filters
  // cause "Aww, snap!" renderer OOMs on low-end Android and the MiniPay
  // webview. Mobile gets slimmer shadows; desktop keeps the full drama.

  // Decode the six small renders while the lobby is open.
  useEffect(() => {
    const images = ["idle", ...ALL_COLORS.map(c => c.id)].map(id => {
      const img = new Image();
      img.src = "/games/simon/" + id + ".webp";
      return img;
    });
    return () => { images.length = 0; };
  }, []);
  const [phase, setPhase] = useState<Phase>("idle");

  // Count a guest's free run once it finishes (guarded so it fires once per
  // run). guestCountedRef is reset in startGame at the top of each run.
  useEffect(() => {
    if (phase === "finished" && isGuest && !guestCountedRef.current) {
      guestCountedRef.current = true;
      bumpGuestPlayed("simon");
      setGuestLeft(guestPlaysLeft("simon"));
    }
  }, [phase, isGuest]);

  // Hard time limit · 10-minute countdown visible in HUD.
  // Game ends automatically when this hits 0 so the score always submits
  // inside the backend session TTL (no more "Session expired" at minute 10).
  const [timeLeftMs, setTimeLeftMs] = useState(GAME_DURATION_MS);

  // User audio preferences (same pattern as rhythm page)
  const audioSettings = useAudioSettings();
  const gainsRef = useRef(effectiveGains(audioSettings));
  useEffect(() => { gainsRef.current = effectiveGains(audioSettings); }, [audioSettings]);

  // Fetch player level so pet matches
  const [playerLevel, setPlayerLevel] = useState(1);
  useEffect(() => {
    if (!address) return;
    fetch(`${BACKEND_URL}/api/user/${address}`)
      .then(r => r.json())
      .then(d => setPlayerLevel(d.level || 1))
      .catch(() => {});
  }, [address]);
  const pet = petForLevel(playerLevel);

  // GasHelpSheet covers the pre-game lobby gate · same shape rhythm uses.
  // Simon's existing post-fail card already routes the player to Telegram,
  // so the sheet here is gate-only.
  const [gasHelpOpen, setGasHelpOpen] = useState(false);
  const { status: gasStatus, approxSavesLeft } = useGasStatus();

  // ═══ Audio — Web Audio synth for tones + hit feedback ═══
  const audioCtxRef = useRef<AudioContext | null>(null);
  const getAudioCtx = useCallback(() => {
    if (!audioCtxRef.current) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (Ctx) audioCtxRef.current = new Ctx();
    }
    return audioCtxRef.current;
  }, []);

  // Bell-like tone used for both sequence reveal AND player taps. Rich
  // fundamental + 2nd harmonic for a pleasant pluck. Gated on the sfx setting.
  const playBell = useCallback((freq: number, volume = 0.22) => {
    const ctx = getAudioCtx();
    if (!ctx) return;
    const v = volume * gainsRef.current.sfx;
    if (v <= 0) return;
    const now = ctx.currentTime;
    const master = ctx.createGain();
    master.gain.setValueAtTime(0, now);
    master.gain.linearRampToValueAtTime(v, now + 0.005);
    master.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    master.connect(ctx.destination);

    const o1 = ctx.createOscillator();
    o1.type = "sine"; o1.frequency.value = freq;
    o1.connect(master); o1.start(now); o1.stop(now + 0.45);

    const o2 = ctx.createOscillator();
    const o2Gain = ctx.createGain();
    // Short mallet attack over a longer pitched body. Higher pads sound glassier.
    o2Gain.gain.setValueAtTime(.22 + freq / 2600, now);
    o2Gain.gain.exponentialRampToValueAtTime(.004, now + .14);
    o2.type = "triangle"; o2.frequency.value = freq * 2.01;
    o2.connect(o2Gain); o2Gain.connect(master);
    o2.start(now); o2.stop(now + 0.35);
  }, [getAudioCtx]);

  // Wrong-tap "buzz" — low sawtooth descending, clearly "bad"
  const playWrong = useCallback(() => {
    const ctx = getAudioCtx();
    if (!ctx) return;
    const v = 0.18 * gainsRef.current.sfx;
    if (v <= 0) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(80, now + 0.35);
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(v, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
    osc.connect(gain); gain.connect(ctx.destination);
    osc.start(now); osc.stop(now + 0.42);
  }, [getAudioCtx]);

  // Haptic — gated on user's hapticsOn preference
  const haptic = useCallback((ms = 10) => {
    if (!audioSettings.hapticsOn) return;
    if ("vibrate" in navigator) navigator.vibrate(ms);
  }, [audioSettings.hapticsOn]);

  // ═══ Game state ═══
  const [countdown, setCountdown] = useState(3);
  const [score, setScore] = useState(0);
  const [sequences, setSequences] = useState(0);        // cleared rounds
  const [bonusUnlocked, setBonusUnlocked] = useState(false);
  const [miss, setMiss] = useState<{tap:string; expected:string; count:number; length:number} | null>(null);
  const [breaking, setBreaking] = useState(false);
  useEffect(() => {
    if (!breaking) return;
    const t = setTimeout(() => setBreaking(false), 480);
    return () => clearTimeout(t);
  }, [breaking]);
  const inputOpen = useRef(false);
  const tapLight = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [activeBtn, setActiveBtn] = useState<string | null>(null); // flashing button id
  const [tappedCount, setTappedCount] = useState(0);     // taps this round (for progress dots)
  const [isShowingSequence, setIsShowingSequence] = useState(false);
  const [roundFlash, setRoundFlash] = useState<string | null>(null);

  // Shared game-feel layer: floating "+X" popups on correct taps, screen
  // shake + "WRONG" popup on misses, big round-clear callouts at 5/10/25/50,
  // danger vignette when the 10-min timer is running low.
  const juice = useGameJuice();

  // Pet reaction events — drives the companion's bounce/wilt/celebrate states.
  // Timestamps let the component re-fire animations when the same event type
  // repeats back-to-back (e.g. two correct taps in a row).
  const [petEvent, setPetEvent] = useState<PetEvent | null>(null);
  const firePetEvent = useCallback((type: PetEvent["type"]) => {
    setPetEvent({ type, ts: performance.now() });
  }, []);

  const patternRef     = useRef<string[]>([]);       // sequence the player must match
  const userPatternRef = useRef<string[]>([]);       // what they've tapped so far this round
  // Shadow anti-cheat: every color id the player taps, in order, across the run.
  // Threaded to the backend at submit time so the server can replay the taps
  // against the seeded pattern and log serverScore vs clientScore. Additive and
  // optional — nothing breaks when it's absent (guests/unminted never submit).
  const tapLogRef      = useRef<string[]>([]);
  const scoreRef       = useRef(0);
  const sequencesRef   = useRef(0);
  const colorsRef      = useRef<BtnTheme[]>(BASE_COLORS);
  const startTimeRef   = useRef(0);                  // wall-clock start (for speed bonus)
  const timeoutsRef    = useRef<ReturnType<typeof setTimeout>[]>([]);
  const clearTimeouts = useCallback(() => {
    inputOpen.current = false;
    if (tapLight.current) clearTimeout(tapLight.current);
    timeoutsRef.current.forEach(clearTimeout);
    timeoutsRef.current = [];
  }, []);
  useEffect(() => () => clearTimeouts(), [clearTimeouts]);

  // Re-entry guard for startGame. Without it, two clicks within the
  // session-ticket round trip (~0.5s) trigger two /api/start-game
  // inserts → duplicate game_sessions rows. Caught in prod when a
  // wallet's "2 games" reading showed 5 sessions for the same period.
  const startingRef = useRef<boolean>(false);

  // ═══ Score submission state (mirrors rhythm) ═══
  const submittedRef = useRef<boolean>(false);
  const continuedRef = useRef(false); // true once a paid continue was used in this run
  // what the run was worth at the moment of the first continue: this, not the final score, is what is ranked
  const bankedRef = useRef<{ score: number; time: number; log: string[]; rounds: number } | null>(null);
  const [bankedScore, setBankedScore] = useState<number | null>(null);
  // Retry perk (M1): a wrong tap opens the retry prompt (casual mode only).
  // Buying replays the round; the run then stays off the ranked ladder.
  const usedPerkRef = useRef(false);
  const pendingEndRef = useRef<{ score: number; time: number } | null>(null);
  // Anti-cheat: server-issued session ticket. Required by /api/sign-score.
  // Lives in a ref (not localStorage) so it dies with the component.
  const sessionTokenRef = useRef<string | null>(null);
  type SubmitResult = {
  txHash?: string | null; // the transaction that recorded the score
    rank?: number;
    xpEarned?: number;
    xp?: number;
    level?: number;
    leveledUp?: boolean;
    isNewPb?: boolean;
    prevBest?: number;
    newAchievements?: { id: string; name: string; icon?: string; desc?: string }[];
  };
  const [submitResult, setSubmitResult] = useState<SubmitResult | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [signingOnChain, setSigningOnChain] = useState(false);
  const [txError, setTxError] = useState<string | null>(null);
  // Celebrations — mirrors the rhythm page wiring. LEVEL UP is the
  // primary moment; PET EVOLUTION queues ~3.8s later when the new
  // level crosses a pet-stage threshold so the two don't stack.
  const [levelUpToastLevel, setLevelUpToastLevel] = useState<number | null>(null);
  const [petEvolveToPet, setPetEvolveToPet] = useState<typeof PET_STAGES[number] | null>(null);
  const [petEvolveAtLevel, setPetEvolveAtLevel] = useState<number>(1);
  const [gameTimeMs, setGameTimeMs] = useState(0);

  const { getAccessToken, isEmbeddedWallet } = useAuth();
  const { signMessageAsync } = useSignMessage();
  const { writeContractAsync } = useWriteContract();
  const isMiniPay = useIsMiniPay();

  // dev only: lets an automated test play (read the pattern, tap a colour)
  useEffect(() => {
    if (process.env.NODE_ENV === "production") return;
    (window as unknown as { __simon?: unknown }).__simon = { pattern: () => [...patternRef.current], showing: isShowingSequence, phase, tap: handleButtonClick, tapped: () => userPatternRef.current.length, setMode, runMode: () => runModeRef.current };
  });

  // ─── Mode + an incoming friend challenge ─────────────────────────────────────
  const [mode, setMode] = useState<ModeId>("ranked");
  const modeRef = useRef<ModeId>("ranked");
  // The mode a run is PLAYED with, pinned when it starts. The rules and whether
  // it is submitted read this, never the live lobby choice.
  const runModeRef = useRef<ModeId>("ranked");
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  useEffect(() => { const c = readChallenge(); if (c) { setChallenge(c); setMode(c.mode); } }, []);

  // ─── Personal best (device only, display only) ──────────────────────────────
  const bestRef = useRef<SimonBest | null>(null);
  const [bestRounds, setBestRounds] = useState<number | null>(null);
  const [bestResult, setBestResult] = useState<{ prev: number | null; isNew: boolean } | null>(null);
  const runCountedRef = useRef(false);
  useEffect(() => { modeRef.current = mode; const b = readSimonBest(mode); bestRef.current = b; setBestRounds(b ? b.rounds : null); }, [mode]);
  useEffect(() => {
    // re-armed when play starts (not on PLAY AGAIN, when the counters have just been zeroed)
    if (phase === "showing" || phase === "playing" || phase === "countdown") {
      runCountedRef.current = false;
      if (phase === "countdown") { setBestResult(null); const h = runModeRef.current === "lightning" ? 20 : runModeRef.current === "room" ? 0 /* a room starts everyone at the same pace */ : readHeadStart(); headStartRef.current = h; setHeadStart(h); }
      return;
    }
    if ((phase !== "finished" && phase !== "saving") || runCountedRef.current) return;
    runCountedRef.current = true;
    const prev = bestRef.current;
    const isNew = sequences > 0 && (!prev || sequences > prev.rounds);
    if (isNew) {
      const next = { rounds: sequences, score };
      saveSimonBest(next, runModeRef.current);
      bestRef.current = next;
      setBestRounds(sequences);
    }
    setBestResult({ prev: prev ? prev.rounds : null, isNew });
    if (runModeRef.current === "ranked" || runModeRef.current === "practice") recordRun("simon", sequences); // feeds the skill-matched start of the next run
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, sequences, score]);

  // ─── Timing helpers — flashes get faster each round (skill ceiling) ──────────
  // FAST START: someone who usually clears many rounds does not need rounds 1 to
  // 5 shown at teaching speed. The playback starts `headStart` rounds "ahead" in
  // speed (never in the pattern: every round is still played, one colour longer
  // each time). It comes from the average of the last few runs and eases back
  // down after rough ones. New players get 0.
  const headStartRef = useRef(0);
  const [headStart, setHeadStart] = useState(0);
  const readHeadStart = () => { const avg = recentAverage("simon"); return avg == null ? 0 : Math.max(0, Math.min(8, Math.floor(avg * 0.6))); };
  useEffect(() => { const h = readHeadStart(); headStartRef.current = h; setHeadStart(h); }, []);
  const getFlashDur = (round: number) => Math.max(MIN_FLASH, BASE_FLASH - (round + headStartRef.current) * 30);
  const getSeqDelay = (round: number) => Math.max(MIN_DELAY, BASE_DELAY - (round + headStartRef.current) * 35);

  // ─── Flash a single button: light it up, play its tone, then unlight ────────
  const flashButton = useCallback((colorId: string, duration: number, onDone: (() => void) | null) => {
    const btn = ALL_COLORS.find(b => b.id === colorId);
    if (!btn) return;
    setActiveBtn(colorId);
    playBell(btn.freq, 0.22);
    const t = setTimeout(() => { setActiveBtn(null); onDone?.(); }, duration);
    timeoutsRef.current.push(t);
  }, [playBell]);

  // ─── Show the full sequence — flashes each color in order, then hands over ─
  // ── What a friend room is told ───────────────────────────────────────────
  // The pattern as it is shown, then each pad as it is pressed, so someone
  // watching sees the pad light up the way this player's does
  // (components/SimonReplay.tsx). Pads go as numbers; a long pattern sends its
  // last twelve.
  const tellRoom = (pattern: string[], show: boolean, taps: number, wrongPad = "") => {
    if (runModeRef.current !== "room") return;
    const ix = (c: string) => Math.max(0, ALL_COLORS.findIndex((b) => b.id === c)); const round = Math.max(0, pattern.length - 1);
    roomRef.current.progress(round, { round: pattern.length, pts: scoreRef.current, show: show ? 1 : 0, seq: pattern.slice(-12).map(ix), fd: getFlashDur(round), sd: getSeqDelay(round), n: taps, bad: wrongPad ? ix(wrongPad) + 1 : 0 });
  };
  const showSequence = useCallback((pattern: string[], round: number) => {
    inputOpen.current = false;
    setIsShowingSequence(true);
    userPatternRef.current = [];
    const flashDur = getFlashDur(round);
    const seqDelay = getSeqDelay(round);
    tellRoom(pattern, true, 0);
    pattern.forEach((colorId, i) => {
      const t = setTimeout(() => flashButton(colorId, flashDur, null), i * seqDelay);
      timeoutsRef.current.push(t);
    });
    const doneAt = pattern.length * seqDelay + flashDur;
    const done = setTimeout(() => { inputOpen.current = true; setIsShowingSequence(false); tellRoom(pattern, false, 0); }, doneAt);
    timeoutsRef.current.push(done);
  }, [flashButton]);

  // ─── Append a new random color to the sequence, then show it ─────────────────
  const addNext = useCallback((current: string[]) => {
    const colors = colorsRef.current;
    // Signed-in minted players have a session token → derive the next color
    // deterministically from (token, index) so the server can verify the taps
    // (same PRNG/rules as simonScoring.derivePattern). The index is the current
    // pattern length (0-based position of the element being appended). Guests /
    // unminted players have no token → keep Math.random exactly as before.
    const token = sessionTokenRef.current;
    const next  = token
      ? simonDrawColorId(simonSeedFromToken(token), current.length)
      : colors[Math.floor(Math.random() * colors.length)].id;
    const newPat = [...current, next];
    patternRef.current = newPat;
    setTappedCount(0);  // reset progress dots for the new round
    const t = setTimeout(() => showSequence(newPat, newPat.length), 600);
    timeoutsRef.current.push(t);
  }, [showSequence]);

  // ─── Game over — dispatches the 3-step on-chain-gated score submission ─────
  // ─── Friend rooms ──────────────────────────────────────────────────────────
  // Everyone in the room watches the same sequence (the room's seed makes it)
  // and plays at once. The server checks the taps and the time.
  const room = useFriendRoom("simon");
  const roomRef = useRef(room);
  roomRef.current = room;
  const roomRound = useRef(0);

  const handleGameOver = useCallback(async (finalScore: number, gameTime: number) => {
    playWrong();
    firePetEvent("wrong");  // pet wilts — the run ended badly
    setPhase("finished");
    setIsShowingSequence(false);
    setActiveBtn(null);
    setGameTimeMs(gameTime);
    clearTimeouts();

    // A run that was continued hands in the score it had BEFORE the continue (bankedRef):
    // paying to carry on never buys a place on the board, and never costs the place already earned.
    const banked = bankedRef.current;
    if (banked) { finalScore = banked.score; gameTime = banked.time; }

    if (runModeRef.current === "room") { void roomRef.current.finish({ simonTapLog: tapLogRef.current.slice(), score: Math.max(0, Math.round(finalScore)) }); return; }
    if (runModeRef.current !== "ranked") return; // free modes are never signed or sent
    if (submittedRef.current) return;
    // Unminted: nothing to submit — the finish screen shows the mint
    // prompt instead of a bogus 'session missing' error.
    if (!address || needsMint) return;
    if (hasMinted === false) return; // no pass · show mint prompt, don't revert
    submittedRef.current = true;

    const scoreToSubmit = Math.min(1_000_000, Math.max(0, Math.round(finalScore)));

    // Quick-exit guard — 0-score, sub-5s ends are the player tapping
    // START and bailing before anything happened. There's no score to
    // save, so skip the network round-trip and surface a calm message.
    // The 5s threshold is an internal anti-fraud guard the player
    // never needs to know about — copy speaks to gameplay, not to a
    // hidden clock they're supposed to beat.
    if (scoreToSubmit === 0 && gameTime < 5000) {
      setSubmitting(false);
      setTxError(null);
      setSubmitError("No score yet. Tap PLAY AGAIN and play a round to land on the board.");
      return;
    }

    const clampedGameTime = Math.max(5000, gameTime);
    const baseScoreData = { game: "simon" as const, score: scoreToSubmit, gameTime: clampedGameTime };

    setSubmitting(true);
    setTxError(null);
    try {
      // ── STEP 1: backend voucher ──
      let sig:
        | { success: true; gasless: true; txHash: string | null; queued?: boolean; gameType: number; score?: number }
        | { success: true; gasless?: false; signature: string; nonce: string; gameType: number; score?: number }
        | { success: false; error: string };
      let authToken: string | null = null;

      if (isMiniPay) {
        // MiniPay forbids personal_sign — call the unsigned MiniPay
        // path. Empty strings satisfy the action signature; the server
        // action ignores them. See celopedia minipay-guide §"No message
        // signing".
        sig = await signScoreMiniPay(
          address, "", "",
          { game: "simon", score: scoreToSubmit },
          sessionTokenRef.current ?? "",
          undefined, undefined,
          // Simon shadow payload · additive, does not change the signed score.
          { tapLog: banked ? banked.log : tapLogRef.current, rounds: banked ? banked.rounds : sequencesRef.current, elapsedMs: clampedGameTime },
        );
      } else {
        authToken = await getAccessToken();
        if (!authToken) {
          setSubmitError("Not signed in — score not recorded");
          return;
        }
        sig = await signScore(
          authToken, address,
          { game: "simon", score: scoreToSubmit },
          sessionTokenRef.current ?? "",
          undefined, undefined,
          // Simon shadow payload · additive, does not change the signed score.
          { tapLog: banked ? banked.log : tapLogRef.current, rounds: banked ? banked.rounds : sequencesRef.current, elapsedMs: clampedGameTime },
        );
      }

      if (!sig.success) {
        setSubmitError(sig.error || "Voucher signing failed");
        return;
      }

      // ── STEP 2: on-chain tx ──
      let txHash: string | null = null;
      if (sig.gasless) {
        // Gasless: the backend already recorded the score on-chain — no wallet
        // prompt, no CELO. Just take the tx hash it submitted.
        txHash = sig.txHash;
      } else {
      setSigningOnChain(true);
      try {
        txHash = await writeContractAsync({
          dataSuffix: ATTRIBUTION_SUFFIX,
          address: CONTRACT_ADDRESSES.GAME_PASS as `0x${string}`,
          abi: GAME_PASS_ABI,
          functionName: "recordScoreWithBackendSig",
          args: [sig.gameType, BigInt(typeof sig.score === "number" ? sig.score : scoreToSubmit), BigInt(sig.nonce), sig.signature as `0x${string}`],
          ...(isEmbeddedWallet ? { gas: 300000n } : {}),
          // MiniPay pays network fees in USDC via Celo's fee-currency
          // adapter since the wallet holds no CELO.
          ...(await detectFeeSpread(isMiniPay, address as `0x${string}` | undefined)),
        });
      } catch (err: unknown) {
        const e = err as {
          name?: string; code?: number;
          message?: string; shortMessage?: string; details?: string;
          cause?: { name?: string; code?: string; message?: string };
        };
        const name      = e?.name ?? "";
        const code      = e?.code ?? 0;
        const causeName = e?.cause?.name ?? "";
        const causeCode = e?.cause?.code ?? "";
        const msg       = (e?.message ?? e?.shortMessage ?? e?.details ?? e?.cause?.message ?? "").toLowerCase();
        const isRejected =
          name === "UserRejectedRequestError" || code === 4001 || code === -32003 ||
          causeName === "UserRejectedRequestError" ||
          causeCode === "policy_violation" ||
          msg.includes("user rejected") ||
          msg.includes("rejected the request") ||
          msg.includes("user denied");
        // Broad gas/funds detection. We catch the obvious cases (insufficient
        // funds, gas-limit, EstimateGas errors) AND the JSON-RPC fallbacks
        // Privy embedded wallets surface as generic codes (-32000, -32603)
        // when a no-CELO wallet tries to write. Anything that's neither a
        // user rejection nor a clear gas case still gets the gas-help card
        // downstream, since for new accounts that's the dominant failure.
        const matchedGasPattern =
          name === "InsufficientFundsError" || name === "EstimateGasExecutionError" ||
          code === -32000 || code === -32010 || code === -32603 ||
          causeCode === "insufficient_funds" ||
          msg.includes("insufficient funds") || msg.includes("insufficient balance") ||
          msg.includes("gas limit") || msg.includes("exceeds gas") ||
          msg.includes("gas required") || msg.includes("intrinsic gas") ||
          msg.includes("cannot estimate") || msg.includes("estimate gas");
        // Forno mask · Celo's RPC returns a generic revert when the real
        // cause is insufficient funds (per celo-insufficient-funds-trap).
        // Privy embedded wallets surface generic errors for the same shape.
        // If the keyword match missed BUT the player's gas bucket says
        // they're below the warn floor, reclassify as gas so the help
        // card fires instead of a dead-end "try again."
        const lowBalanceLikelyGas =
          !isRejected && !matchedGasPattern &&
          (gasStatus === "warn" || gasStatus === "block");
        const isGasOrFunds = matchedGasPattern || lowBalanceLikelyGas;
        // Three buckets, three messages. The render layer keys off the
        // text to choose the correct UI variant — rejection (red banner),
        // gas (orange help card), other (red with retry hint).
        if (isRejected)        setTxError("Transaction rejected. Tap PLAY AGAIN to try again.");
        else if (isGasOrFunds) setTxError("Score didn't save — needs a top up.");
        else                   setTxError("Score didn't save. Tap PLAY AGAIN to try again.");
        return;
      } finally {
        setSigningOnChain(false);
      }
      } // end legacy (player-pays) on-chain path

      // ── STEP 3: save off-chain ──
      let result;
      // the score the server approved (it may be lower than the claim), and the
        // run's ticket so a queued score can be saved before its transaction exists
        const fullScoreData = { ...baseScoreData, score: typeof sig.score === "number" ? sig.score : baseScoreData.score, txHash, sessionToken: sessionTokenRef.current };
      if (isMiniPay) {
        // MiniPay path: no client signature (celopedia minipay-guide
        // §"No message signing"). submitScoreMiniPay ignores the
        // sig/msg args; empty strings keep the action signature stable.
        result = await submitScoreMiniPay(address, "", "", fullScoreData);
      } else if (authToken) {
        result = await submitScore(authToken, address, fullScoreData);
      }

      if (result?.success) {
        setSubmitResult({
          rank: result.rank,
          xpEarned: result.xpEarned,
          xp: result.xp,
          level: result.level,
          leveledUp: result.leveledUp,
          isNewPb: result.isNewPb,
          prevBest: result.prevBest,
          newAchievements: result.newAchievements || [],
          txHash, // so the result screen can show whether the chain confirmed it
        });
        // Staged celebrations — LEVEL UP first, pet evolution queued
        // after if the new level crossed a pet-stage boundary.
        if (result.leveledUp && typeof result.level === "number") {
          const newLv = result.level;
          const prevLv = playerLevel;
          const prevPet = petForLevel(prevLv);
          const newPet = petForLevel(newLv);
          setTimeout(() => setLevelUpToastLevel(newLv), 700);
          if (prevPet.id !== newPet.id) {
            setPetEvolveAtLevel(newLv);
            setTimeout(() => setPetEvolveToPet(newPet), 700 + 3800);
          }
        }
      } else {
        setSubmitError(result?.error || "Score not recorded");
      }
    } catch {
      setSubmitError("Unexpected error — score not recorded");
    } finally {
      setSubmitting(false);
    }
  }, [playWrong, firePetEvent, clearTimeouts, address, isMiniPay, signMessageAsync, getAccessToken, writeContractAsync, isEmbeddedWallet]);

  // ─── Button click handler — validates against the pattern ────────────────────
  const handleButtonClick = useCallback((colorId: string) => {
    if (phase !== "playing" || isShowingSequence || !inputOpen.current) return;
    const btn = ALL_COLORS.find(b => b.id === colorId);
    if (!btn) return;
    // Shadow anti-cheat: record every real tap (including the run-ending wrong
    // one) so the server can replay them against the seeded pattern.
    tapLogRef.current.push(colorId);
    playBell(btn.freq, 0.24);
    haptic(8);
    setActiveBtn(colorId);
    if (tapLight.current) clearTimeout(tapLight.current);
    tapLight.current = setTimeout(() => setActiveBtn(null), 150);

    const newUserPat = [...userPatternRef.current, colorId];
    userPatternRef.current = newUserPat;
    const idx = newUserPat.length - 1;

    // Wrong tap → game over (pet wilts in handleGameOver). Big shake +
    // a floating "WRONG" popup at the failed button so the player sees
    // exactly which one they hit (and which one they should have).
    // Reverse mode: the answer is the sequence read from the end.
    const want = runModeRef.current === "reverse" ? patternRef.current[patternRef.current.length - 1 - idx] : patternRef.current[idx];
    tellRoom(patternRef.current, false, newUserPat.length, want !== colorId ? colorId : "");
    if (want !== colorId) {
      inputOpen.current = false;
      setMiss({tap:colorId,expected:want,count:idx,length:patternRef.current.length});
      setBreaking(runModeRef.current !== "room");
      // Offer a retry (casual) before ending — signed-in, minted players only,
      // and only for a run that will actually be submitted.
      if (runModeRef.current !== "room" && address && !needsMint) { // any solo run: a continue is for fun, and a continued run is never ranked
        pendingEndRef.current = { score: scoreRef.current, time: Date.now() - startTimeRef.current };
        setActiveBtn(null);
        setIsShowingSequence(false);
        clearTimeouts();
        setPhase("saving");
      } else {
        handleGameOver(scoreRef.current, Date.now() - startTimeRef.current);
      }
      return;
    }

    // Correct tap — update progress dots + pet cheers
    setTappedCount(newUserPat.length);
    firePetEvent("correct");

    // Completed the round → award points, unlock bonus at round 5, advance
    if (newUserPat.length === patternRef.current.length) {
      inputOpen.current = false;
      setIsShowingSequence(true);
      const newSeqs = sequencesRef.current + 1;
      sequencesRef.current = newSeqs;
      setSequences(newSeqs);
      const elapsed    = Date.now() - startTimeRef.current;
      const speedBonus = Math.max(0, Math.floor((60000 - elapsed) / 1000));
      const roundBonus = newSeqs * 2;
      const newScore   = newSeqs * BASE_SCORE + speedBonus + roundBonus;
      if (runModeRef.current === "room") roomRef.current.progress(newSeqs); // friends see how far you are
      scoreRef.current = newScore;
      setScore(newScore);

      const bonus = newSeqs === BONUS_UNLOCK_ROUND && !bonusUnlocked;
      if (bonus) {
        setBonusUnlocked(true);
        colorsRef.current = ALL_COLORS;
      }
      firePetEvent(bonus ? "bonus" : "clear");
      setRoundFlash(bonus ? "Core unlocked!" : `Round ${newSeqs} clear!`);
      timeoutsRef.current.push(setTimeout(() => setRoundFlash(null), 880));

      const t = setTimeout(() => addNext(patternRef.current), 700);
      timeoutsRef.current.push(t);
    }
  }, [phase, isShowingSequence, playBell, haptic, handleGameOver, addNext, bonusUnlocked, firePetEvent, juice, address, needsMint, clearTimeouts]);

  // ─── Retry perk: replay the current round (casual) or end the run ───────────
  const resumeAfterRetry = useCallback(() => {
    continuedRef.current = true; // what is added from here on is for fun (see bankedRef)
    if (!bankedRef.current) {
      const at = pendingEndRef.current ?? { score: scoreRef.current, time: Date.now() - startTimeRef.current };
      bankedRef.current = { score: at.score, time: at.time, log: tapLogRef.current.slice(), rounds: sequencesRef.current };
      if (runModeRef.current === "ranked") setBankedScore(Math.round(at.score));
    }
    usedPerkRef.current = true;
    pendingEndRef.current = null;
    userPatternRef.current = [];
    setMiss(null);
    setTappedCount(0);
    setPhase("playing");
    // Re-show the same sequence so the player can attempt this round again.
    showSequence(patternRef.current, patternRef.current.length);
  }, [showSequence]);

  const declineRetry = useCallback(() => {
    const end = pendingEndRef.current ?? { score: scoreRef.current, time: Date.now() - startTimeRef.current };
    pendingEndRef.current = null;
    handleGameOver(end.score, end.time);
  }, [handleGameOver]);

  // ─── Countdown → showing → playing ───────────────────────────────────────────
  const startGame = useCallback(async (roomSeed?: unknown) => {
    // a room round passes its seed; a tap on the start button passes a click event
    const inRoom = typeof roomSeed === "string" && roomSeed.length > 0;
    // Re-entry guard: bail if a session ticket request is already
    // in flight. Without this, a double-click or duplicated synthetic
    // event during the ~500ms round trip dispatches two /api/start-game
    // inserts, leaving a stale game_sessions row that inflates the
    // counted-games total.
    if (startingRef.current) return;

    // ═══ Guest free-play gate ════════════════════════════════════════════
    // Once a guest has used their free runs, block a new one and offer the
    // sign-in that unlocks unlimited play. Signed-in players skip this.
    if (!inRoom && isGuest && guestPlaysLeft("simon") <= 0) {
      setGuestLimitOpen(true);
      return;
    }
    guestCountedRef.current = false;

    // ═══ Pre-game gas gate ═══════════════════════════════════════════════
    // Onchain finality is binary · we can't predict per-tx gas exactly, so
    // when the bucket reads "block" we stop the player here rather than
    // letting them play a full sequence and lose the score to a guaranteed
    // insufficient-funds throw. MiniPay (USDC fee adapter) and guests both
    // bypass this check via the bucket itself.
    // Unminted players play the GUEST path: no gas gate (they submit
    // nothing on-chain), no session ticket (the backend would refuse it
    // anyway). Play is free — the finish screen sells the mint.
    runModeRef.current = inRoom ? "room" : modeRef.current; // pinned for the whole run
    continuedRef.current = false; bankedRef.current = null; setBankedScore(null); // a fresh run
    const ranked = runModeRef.current === "ranked";
    if (ranked && !GASLESS_SKILL_GAMES && !needsMint && gasStatus === "block") {
      // Low on gas · try a one-tap faucet top-up before sending them to beg for
      // CELO in Telegram. If the drip lands, the wallet now has gas so the score
      // will save — proceed into play. Only if it can't help do we open the sheet.
      let topped = false;
      try {
        const token = await getAccessToken();
        if (token && address) topped = !!(await claimGas(token, address)).success;
      } catch { /* fall through to the help sheet */ }
      if (!topped) {
        setGasHelpOpen(true);
        return;
      }
    }
    startingRef.current = true;

    // Reset everything for a fresh run
    setMiss(null);
    setBreaking(false);
    inputOpen.current = false;
    patternRef.current = [];
    userPatternRef.current = [];
    tapLogRef.current = [];
    scoreRef.current = 0;
    sequencesRef.current = 0;
    colorsRef.current = BASE_COLORS;
    submittedRef.current = false;
    vatarSubmittedRef.current = false;
    usedPerkRef.current = false;
    pendingEndRef.current = null;
    sessionTokenRef.current = inRoom ? (roomSeed as string) : null; // the seed that makes the pattern
    juice.reset();
    setScore(0);
    setSequences(0);
    setTappedCount(0);
    setTimeLeftMs(GAME_DURATION_MS);
    setBonusUnlocked(false);
    setActiveBtn(null);
    setRoundFlash(null);
    setIsShowingSequence(false);
    setSubmitResult(null);
    setSubmitError(null);
    setTxError(null);
    setGameTimeMs(0);

    // ═══ Anti-cheat: request a session ticket BEFORE the countdown ═══
    // No ticket = backend refuses to sign the score at submit time.
    // Free modes submit nothing, so they need no ticket.
    if (ranked && address && !needsMint) {
      try {
        let res;
        if (isMiniPay) {
          // MiniPay forbids personal_sign (celopedia minipay-guide §"No
          // message signing"). Identity check happens on-chain at score-
          // submit time instead. Empty sig args kept for action-signature
          // compatibility; the server action ignores them.
          res = await startGameMiniPayAction(address, "", "", "simon");
        } else {
          const token = await getAccessToken();
          if (!token) {
            setSubmitError("Sign in required to start a run.");
            startingRef.current = false;
            return;
          }
          res = await startGameAction(token, address, "simon");
        }
        if (!res.success) {
          setSubmitError(res.error || "Couldn't start session. Try again.");
          toast(startProblem(res.error));
          startingRef.current = false;
          return;
        }
        sessionTokenRef.current = res.sessionToken;
      } catch {
        setSubmitError("Couldn't start session. Try again.");
        toast(startProblem());
        startingRef.current = false;
        return;
      }
    } else if (inVatar) {
      // Vatar embed · no browser wallet. Bind a session ticket to the player's
      // custodial wallet (backend resolves it from the Vatar session) so the
      // finished run can record on-chain. Non-blocking: play continues on failure.
      try {
        const vs = await getVatarSession();
        if (vs) {
          const r = await startVatarGame(vs, "simon");
          if (r.success) sessionTokenRef.current = r.sessionToken;
        }
      } catch { /* ignore · play continues */ }
    }

    setPhase("countdown");
    // Lock releases once the phase has flipped — at this point the
    // idle/play-again button isn't on screen, so a second dispatch is
    // structurally impossible anyway. Explicit release keeps the next
    // post-gameover replay click responsive.
    startingRef.current = false;
    setCountdown(3);
    getAudioCtx();  // warm up audio on user gesture
  }, [getAudioCtx, address, isMiniPay, signMessageAsync, getAccessToken, gasStatus, needsMint, isGuest, inVatar]);

  // ═══ Vatar embed · record the finished run ═══════════════════════════════
  // The embed player has no browser wallet, so handleGameOver's on-chain path
  // (gated on `address`) skips them. Record their run to the GameArena on-chain
  // ladder (backend-signed gasless write, keyed to their custodial wallet via
  // the Vatar session) AND to Vatar's own in-world board. Best-effort.
  const vatarSubmittedRef = useRef(false);
  useEffect(() => {
    if (phase !== "finished" || !inVatar) return;
    if (vatarSubmittedRef.current) return;
    vatarSubmittedRef.current = true;
    const token = sessionTokenRef.current;
    const scoreToSave = Math.min(1_000_000, Math.max(0, Math.round(scoreRef.current)));
    void (async () => {
      void vatarSubmitScore(scoreToSave);
      if (!token || scoreToSave <= 0) return;
      const vs = await getVatarSession();
      if (!vs) return;
      await signVatarScore(vs, "simon", scoreToSave, token).catch(() => {});
    })();
  }, [phase, inVatar]);

  // Arriving with ?play=1 starts a run at once (see the same door in Stack Tower).
  const autoStartRef = useRef(false);
  useEffect(() => {
    if (autoStartRef.current || authPending) return;
    const q = new URLSearchParams(window.location.search);
    if (q.get("play") !== "1") return;
    autoStartRef.current = true;
    q.delete("play");
    window.history.replaceState(null, "", window.location.pathname + (q.toString() ? `?${q}` : ""));
    startGame();
  }, [authPending, startGame]);

  // the host pressed start: play the room's round
  useEffect(() => {
    const v = room.view;
    if (!v || v.status !== "playing" || v.round === roomRound.current) return;
    const seed = (v.deal as { seed?: string } | undefined)?.seed;
    if (!seed || v.players[v.you]?.done) return;
    roomRound.current = v.round;
    startingRef.current = false;
    void startGame(seed);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room.view]);
  // leaving the room, or a rematch being called, returns to the start screen
  useEffect(() => {
    if (runModeRef.current !== "room") return;
    if (!room.inRoom || room.view?.status === "waiting") { clearTimeouts(); setPhase("idle"); runModeRef.current = modeRef.current === "room" ? "ranked" : modeRef.current; }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room.inRoom, room.view?.status]);

  // The wallet callbacks can change identity on every render. Keep the interval stable.
  const endAtTimeout = useRef(handleGameOver);
  useEffect(() => { endAtTimeout.current = handleGameOver; }, [handleGameOver]);

  // ─── Hard 10-minute timer ─────────────────────────────────────────────────
  // Ticks 4×/sec while playing, computes remaining time off startTimeRef so
  // pauses for sequence-flashes don't desync the countdown. At 0, ends the
  // run with the current score (same path as a miss · handleGameOver replays
  // the score-submit dance). Cleanup on phase change so we don't leak intervals.
  useEffect(() => {
    if (phase !== "playing" && phase !== "showing") return;
    const tick = () => {
      const remaining = GAME_DURATION_MS - (Date.now() - startTimeRef.current);
      if (remaining <= 0) {
        setTimeLeftMs(0);
        endAtTimeout.current(scoreRef.current, GAME_DURATION_MS);
        return;
      }
      setTimeLeftMs(remaining);
    };
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [phase]);

  // Countdown ticks (same pattern as rhythm)
  useEffect(() => {
    if (phase !== "countdown") return;
    if (countdown <= 0) {
      playBell(783.99, 0.28);  // GO = G5
      startTimeRef.current = Date.now();
      setPhase("playing");
      setIsShowingSequence(true);
      // Kick off the first round after a brief delay
      const t = setTimeout(() => addNext([]), 500);
      timeoutsRef.current.push(t);
      return;
    }
    playBell(523.25, 0.22);  // tick = C5
    const t = setTimeout(() => setCountdown(c => c - 1), 750);
    return () => clearTimeout(t);
  }, [phase, countdown, playBell, addNext]);

  // ─── Render helpers ──────────────────────────────────────────────────────────
  const grade = gradeFor(sequences);

  return (
    <div style={{
      position: "fixed", inset: 0,
      background: "#0e0528",
      overflow: "hidden",
      fontFamily: "inherit",
      touchAction: "manipulation",
    }}>
      <SimonSky round={sequences + 1} mode={mode} />

      <FriendsPlay room={room} gameName="Simon Memory" sharePath="/games/simon" atStart={phase === "idle"} progressWord="round" part="overlays" />

      {/* IDLE */}
      {phase === "idle" && (
        <IdleView
          room={room}
          mode={mode}
          onPickMode={setMode}
          challenge={challenge}
          onStart={startGame}
          onExit={() => router.push("/games")}
          onLeaderboard={() => router.push("/games/simon/leaderboard")}
          guest={!authed && !authPending}
          guestLeft={guestLeft}
          needsSetup={needsMint}
          onFinishSetup={() => router.push("/home?ob=1")}
          /* Banner self-hides for safe / guest / minipay buckets · only
             renders for warn (amber strip) or block (red-amber pulse,
             nudging the player to top up before starting). Single tap
             routes to the GasHelpSheet mounted below. Suppressed for
             unminted players — "out of gas" is the wrong diagnosis when
             the real blocker is unfinished setup; the SetupPlayChip
             carries the honest message instead. */
          gasBanner={
            needsMint ? null : (
              <LowGasBanner
                status={gasStatus}
                approxSavesLeft={approxSavesLeft}
                onOpenHelp={() => setGasHelpOpen(true)}
              />
            )
          }
        />
      )}

      {/* RETRY PERK · the M1 in-game prompt (casual mode only) */}
      {!breaking && phase === "saving" && (
        <SaveRunOverlay
          open
          score={score}
          game="simon"
          perk={getPerk(5)}
          headline="WRONG!"
          ranked={runModeRef.current === "ranked"}
          onSaved={resumeAfterRetry}
          onDecline={declineRetry}
        />
      )}

      {/* COUNTDOWN */}
      {phase === "countdown" && <CountdownView n={countdown} />}

      {/* PLAYING (shows the sequence OR accepts input, same layout either way) */}
      {(breaking || phase === "countdown" || phase === "playing" || phase === "showing") && (
        <PlayingView
          preparing={phase === "countdown"}
          breaking={breaking}
          score={score}
          round={sequences + 1}
          bestRounds={bestRounds}
          target={challenge ? { by: challenge.by, rounds: challenge.rounds } : null}
          backwards={mode === "reverse"}
          speed={Math.round((BASE_DELAY / Math.max(MIN_DELAY, BASE_DELAY - (sequences + 1 + headStart) * 35)) * 10) / 10}
          modeName={modeById(mode).name}
          bonusUnlocked={bonusUnlocked}
          activeBtn={breaking && miss ? miss.expected : activeBtn}
          isShowingSequence={phase === "countdown" || breaking || isShowingSequence}
          roundFlash={roundFlash}
          pet={pet}
          petEvent={petEvent}
          tappedCount={tappedCount}
          totalInRound={Math.max(1, sequences + 1)}
          timeLeftMs={timeLeftMs}
          onButtonClick={handleButtonClick}
          onQuit={() => handleGameOver(scoreRef.current, Date.now() - startTimeRef.current)}
        />
      )}
      {/* Shared juice overlay — same component Rhythm + Survivor use. The
          last 30s of the 10-min timer pulse the danger vignette so the
          player feels the clock running out. */}
      {(phase === "playing" || phase === "showing") && (
        <JuiceOverlay {...juice} timeLeft={Math.floor(timeLeftMs / 1000)} dangerSeconds={30} />
      )}

      {/* FINISHED */}
      {/* in a friend room the room's standings are the result screen */}
      {!breaking && phase === "finished" && runModeRef.current !== "room" && (
        <FinishedView
          miss={miss}
          bankedScore={bankedScore}
          grade={grade}
          score={score}
          rounds={sequences}
          bestResult={bestResult}
          practice={mode === "ranked" ? null : modeById(mode).name}
          challenge={challenge}
          onChallenge={() => {
            const url = `${window.location.origin}/games/simon?beat=${sequences}&mode=${runModeRef.current}&by=${encodeURIComponent("A friend")}`;
            const text = `I reached round ${sequences} in Simon Memory. Go deeper if you can 🔥`;
            if (navigator.share) navigator.share({ title: "Simon Memory", text, url }).catch(() => {});
            else window.open(`https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`, "_blank");
          }}
          gameTimeMs={gameTimeMs}
          onPlayAgain={startGame}
          // Exit returns to THIS game's lobby (idle phase) instead of
          // bouncing to /games. The hub is one bottom-nav tap away;
          // players who finish almost always want to play again or
          // check the leaderboard from the same screen.
          onExit={() => { setPhase("idle"); setScore(0); setSequences(0); setSubmitResult(null); setSubmitError(null); submittedRef.current = false; }}
          submitting={submitting}
          signingOnChain={signingOnChain}
          submitResult={submitResult}
          submitError={submitError}
          txError={txError}
          guest={!authed && !authPending}
          needsMint={needsMint}
        />
      )}

      {/* ═══ LEVEL-UP CELEBRATION ═══ */}
      <LevelUpToast
        level={levelUpToastLevel}
        onClose={() => setLevelUpToastLevel(null)}
      />

      {/* ═══ PET EVOLUTION CELEBRATION ═══ */}
      <PetEvolveToast
        pet={petEvolveToPet}
        newLevel={petEvolveAtLevel}
        onClose={() => setPetEvolveToPet(null)}
      />

      {/* ═══ PUSH OPT-IN — fires after any successful submit so the ask
            lands after value is delivered, not on first paint. Only ever
            shown once per device via localStorage gating inside the modal. ═══ */}
      <PushOptInModal
        walletAddress={address}
        trigger={!!submitResult}
      />

      {/* GasHelpSheet · pre-game gate destination. Opens when the player
          taps START while blocked, or when they tap the LowGasBanner on
          the lobby. Simon's existing post-fail Telegram card stays as the
          rescue path. */}
      <GasHelpSheet
        open={gasHelpOpen}
        onClose={() => setGasHelpOpen(false)}
        intent="gas-help"
        game="simon"
      />

      {/* Guest free-play limit · sign-in gate once the free runs are used. */}
      <GuestLimitPrompt open={guestLimitOpen} onClose={() => setGuestLimitOpen(false)} game="Simon" />
    </div>
  );
}

// ─── Idle: "GET READY" splash ────────────────────────────────────────────────
function IdleView({ room, mode, onPickMode, challenge, onStart, onExit, onLeaderboard, guest, guestLeft, needsSetup, onFinishSetup, gasBanner }: {
  room: FriendRoom;
  mode: ModeId; onPickMode: (m: ModeId) => void; challenge: Challenge | null;
  onStart: () => void;
  onExit: () => void;
  onLeaderboard: () => void;
  guest?: boolean;
  guestLeft?: number;
  // Signed in but no GamePass yet — play works, saving doesn't. Gets the
  // honest SetupPlayChip instead of the misleading gas banner.
  needsSetup?: boolean;
  onFinishSetup?: () => void;
  // Slot for the LowGasBanner · parent owns the gas state and the sheet,
  // IdleView just renders the node it gets. Null in the happy-path case
  // so the lobby reads clean.
  gasBanner?: React.ReactNode;
}) {
  return (
    <GameLobby
      title="Simon Memory" howTo="simon"
      headline={<>Watch. Remember.<br />Repeat.</>}
      rules={<>Follow the lights. Tap them back when it’s your turn. <b>Clear five rounds to unlock the purple core.</b></>}
      cover={<div className="sm-lobby-art" />}
      onExit={onExit} onStart={onStart}
      modes={MODES} mode={mode} onPickMode={onPickMode}
      gameType={1} onLeaderboard={onLeaderboard}
      guest={guest} guestLeft={guestLeft} needsSetup={needsSetup} onFinishSetup={onFinishSetup} gasBanner={gasBanner}
      challenge={challenge ? <>{challenge.by} reached <b>round {challenge.rounds}</b>. Go deeper.</> : null}
      friends={<FriendsPlay room={room} gameName="Simon Memory" sharePath="/games/simon" atStart part="button" />}
    />
  );
}

// ─── Countdown: 3 · 2 · 1 · GO ────────────────────────────────────────────────
function CountdownView({ n }: { n: number }) {
  const label = n <= 0 ? "GO!" : String(n);
  const color = n <= 0 ? "#fbbf24" : "#06b6d4";
  return (
    <div key={label} style={{
      position: "absolute", inset: 0, zIndex: 10,
      display: "flex", alignItems: "center", justifyContent: "center",
      animation: "bounce-scale-in 0.35s cubic-bezier(0.34, 1.56, 0.64, 1) both",
    }}>
      <div style={{
        fontSize: "clamp(120px, 24vw, 200px)", fontWeight: 900, color: "white",
        textShadow: `0 0 40px ${color}, 0 0 80px ${color}aa, 0 4px 12px rgba(0,0,0,0.6)`,
        letterSpacing: "0.04em", lineHeight: 1,
      }}>{label}</div>
    </div>
  );
}

// ─── PetCompanion — small mascot with real reactions to gameplay events ────
// Stays in the top-right corner so it doesn't compete with the Simon device,
// but becomes VERY alive when events fire:
//   correct  → green ring + bouncing pet-poke + "✓" emoji bubble
//   wrong    → red ring + grayscale wilt + "💔" emoji bubble (longer)
//   clear    → gold ring + sparkles + "⭐" emoji bubble
//   bonus    → rainbow ring + bigger pop + "🎉" emoji bubble
// Each event lasts 700ms (longer than the old 420ms so players actually notice).
function PetCompanion({ pet, event }: { pet: PetStage; event: PetEvent | null }) {
  type Reaction = "idle" | "correct" | "wrong" | "clear" | "bonus";
  const [expired, setExpired] = useState<PetEvent | null>(null);
  const reaction: Reaction = event && event !== expired ? event.type : "idle";
  const bubble = {idle:"", correct:"✓", wrong:"💔", clear:"✨", bonus:"🎉"}[reaction];
  useEffect(() => {
    if (!event) return;
    const hold = event.type === "wrong" ? 1600 : event.type === "bonus" ? 1100 : 700;
    const t = setTimeout(() => setExpired(event), hold);
    return () => clearTimeout(t);
  }, [event]);

  // Ring palette avoids the 4 Simon button colors (red / cyan / yellow / green)
  // AND the purple bonus button. Using the same hues as the buttons would
  // leak information and blur the visual language of the memory game.
  //
  //   correct → WHITE (universal success, no hue overlap)
  //   wrong   → SLATE / dark (universal failure)
  //   clear   → PINK #ec4899 (festive but NOT in the palette)
  //   bonus   → rainbow conic (the one moment where color explosion is fine)
  //   idle    → soft SILVER (neutral, doesn't mimic any pet stage's own color)
  const ringBg = reaction === "correct"
    ? "linear-gradient(180deg, #ffffff 0%, #cbd5e1 100%)"
    : reaction === "wrong"
    ? "linear-gradient(180deg, #64748b 0%, #1e293b 100%)"
    : reaction === "clear"
    ? "linear-gradient(180deg, #f9a8d4 0%, #ec4899 100%)"
    : reaction === "bonus"
    ? "conic-gradient(from 0deg, #ffffff, #f9a8d4, #ec4899, #c084fc, #ffffff)"
    : "linear-gradient(180deg, #e2e8f0cc 0%, #94a3b888 100%)";

  const ringGlow = reaction === "correct"
    ? "rgba(255,255,255,0.95)"
    : reaction === "wrong"
    ? "rgba(71,85,105,0.85)"
    : reaction === "clear"
    ? "rgba(236,72,153,0.95)"
    : reaction === "bonus"
    ? "rgba(236,72,153,0.95)"
    : "rgba(200,205,230,0.65)";

  const animClass = reaction === "correct" || reaction === "clear" || reaction === "bonus"
    ? "pet-poke"
    : "pet-breathe";

  const wilt = reaction === "wrong";
  useEffect(() => { preloadPetFaces(pet); }, [pet]);
  // the face follows what just happened: joy for a right tap or a cleared round, sad for the wrong one
  const face = petFrame(pet, reaction === "wrong" ? "sad" : reaction === "idle" ? "happy" : "joy");
  const popScale = reaction === "bonus" ? 1.35 : reaction === "clear" ? 1.2 : reaction === "correct" ? 1.1 : 1;

  return (
    <div style={{
      flexShrink: 0, position: "relative",
      width: "84px", height: "84px",
      transform: `scale(${popScale})`,
      transition: "transform 0.18s cubic-bezier(0.34, 1.56, 0.64, 1)",
    }}>
      {/* Color-coded ring — this is what makes the reaction legible at a glance */}
      <div style={{
        width: "100%", height: "100%",
        borderRadius: "50%", padding: "4px",
        background: ringBg,
        boxShadow: `0 0 26px ${ringGlow}, 0 6px 14px rgba(0,0,0,0.55)`,
        transition: "background 0.15s, box-shadow 0.15s",
      }}>
        <div style={{
          width: "100%", height: "100%", borderRadius: "50%",
          background: "linear-gradient(180deg, #2a0c6e 0%, #07021a 100%)",
          display: "flex", alignItems: "center", justifyContent: "center",
          overflow: "hidden",
        }}>
          <div className={animClass} style={{
            width: "88%", height: "88%",
            filter: wilt ? "grayscale(0.35) brightness(0.86)" : "none", // the sad face says it now; the grey only underlines it
            transition: "filter 0.2s",
          }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={face} alt="" draggable={false}
              style={{
                width: "100%", height: "100%", objectFit: "contain",
                filter: `drop-shadow(0 0 6px ${pet.color}cc)`,
              }} />
          </div>
        </div>
      </div>

      {/* Emoji bubble — floats above the pet on every reaction */}
      {bubble && (
        <div key={event?.ts} style={{
          position: "absolute",
          top: "-26px", left: "50%", transform: "translateX(-50%)",
          fontSize: reaction === "bonus" ? "28px" : "22px",
          filter: `drop-shadow(0 0 10px ${ringGlow})`,
          animation: "bubble-pop 0.5s cubic-bezier(0.34, 1.56, 0.64, 1) both",
          pointerEvents: "none",
          whiteSpace: "nowrap",
        }}>{bubble}</div>
      )}
    </div>
  );
}

// ─── Playing view — the iconic Simon device ──────────────────────────────────
// Top-left: QUIT. Top-right: tiny pet + status chip.
// Center of screen: the CIRCULAR 4-quadrant Simon device with a glowing
//   center dome showing the round number (and acting as the bonus button
//   once unlocked at round 5).
// Bottom: SCORE chip + progress dots showing taps remaining this round.
function PlayingView({
  preparing, breaking,
  bestRounds, speed, modeName, target, backwards,
  score, round, bonusUnlocked, activeBtn, isShowingSequence, roundFlash,
  pet, petEvent, tappedCount, totalInRound, timeLeftMs, onButtonClick, onQuit,
}: {
  preparing: boolean;
  breaking: boolean;
  bestRounds: number | null; // deepest round ever cleared on this device
  speed: number; // how much faster the sequence plays now than in round 1
  modeName: string;
  target: { by: string; rounds: number } | null; // a friend's round being chased
  backwards: boolean; // Reverse mode: tap the sequence from the end
  score: number;
  round: number;
  bonusUnlocked: boolean;
  activeBtn: string | null;
  isShowingSequence: boolean;
  roundFlash: string | null;
  pet: PetStage;
  petEvent: PetEvent | null;
  tappedCount: number;
  totalInRound: number;
  timeLeftMs: number;
  onButtonClick: (id: string) => void;
  onQuit: () => void;
}) {
  const [symbols,setSymbols] = useState(() => {
    try { return localStorage.getItem("simon-symbols")==="on"; } catch { return false; }
  });
  const status = breaking ? "Missed it!" : roundFlash || (isShowingSequence ? "Watch" : backwards ? "Tap backwards" : "Your turn");
  const color = roundFlash ? "#ffe2a2" : isShowingSequence ? "#fff0c8" : "#79ffed";
  const seconds = Math.ceil(timeLeftMs / 1000);
  const padIds = ["red","cyan","yellow","green","purple"];
  const positions = [[29,28],[71,28],[29,62],[71,62],[50,45]];
  const glyphs = ["▲","◆","●","■"];
  const active = ALL_COLORS.find(c => c.id === activeBtn);
  const unlocked = bonusUnlocked ? 5 : 4;
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if (isShowingSequence || e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
      const index = Number(e.key) - 1;
      if (index >= 0 && index < unlocked && Number.isInteger(index)) onButtonClick(ALL_COLORS[index].id);
    };
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  }, [onButtonClick, isShowingSequence, unlocked]);

  return (
    <main className="sm-game" data-mode={modeName} data-break={breaking} inert={breaking || preparing} style={{visibility:preparing?"hidden":"visible"}}>
      <header>
        <button aria-label="Quit run" onClick={onQuit}>✕</button>
        <button className="sm-symbols" aria-label="Pad symbols" aria-pressed={symbols} title="Pad symbols" onClick={()=>{
          setSymbols(!symbols);
          try {localStorage.setItem("simon-symbols",symbols?"off":"on");} catch { /* session only */ }
        }}><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="6" cy="16" r="4"/><path d="M14 12h8v8h-8zM12 2l5 7H7z"/></svg></button>
        <div className="sm-time" style={{color:seconds < 30 ? "#ff9c98" : "#eeeaff"}}>{Math.floor(seconds/60)}:{String(seconds%60).padStart(2,"0")}</div>
        <div className="sm-score"><small>Score</small> {score}</div>
      </header>
      <div className="sm-play">
        <div className="sm-status">
          <small>{modeName === "Ranked" ? "Simon Memory" : modeName} · Round {round}</small>
          <div role="status" style={{color}}>{status}</div>
        </div>
        <div className="sm-dial" data-clear={!!roundFlash} style={{"--light":active?.accent || "#7c59ff"} as React.CSSProperties}>
          <div className="sm-fallback" />
          {["idle",...padIds].map(id =>
            <div key={id} className="sm-layer" style={{backgroundImage:`url(/games/simon/${id}.webp)`,opacity:id==="idle" || id===activeBtn ? 1 : 0}} />)}
          <SimonMachine pad={activeBtn} mode={modeName} energy={Math.min(round-1,10)} failed={breaking}/>
          {padIds.map((id,i)=>{
            const center=i===4;
            const lit=activeBtn===id;
            const [x,y]=positions[i];
            return <button key={id} aria-label={id} data-lit={lit} disabled={isShowingSequence || i>=unlocked}
              style={{left:center?"34%":i%2?"50%":"2%",top:center?"32%":i>1?"45%":"6%",width:center?"32%":"48%",height:center?"26%":"39%",borderRadius:center?"50%":"0",clipPath:center?undefined:`ellipse(100% 100% at ${i%2?0:100}% ${i>1?0:100}%)`}}
              onPointerDown={e=>{if(e.button===0 && e.isPrimary)onButtonClick(id)}}
              onClick={e=>{if(e.detail===0)onButtonClick(id)}}>
              {(center || symbols) && <span style={{left:center?"50%":i%2?`${(x-50)/.48}%`:`${(x-2)/.48}%`,top:center?"50%":`${(y-(i>1?45:6))/.39}%`, background:center && bonusUnlocked?"radial-gradient(ellipse at 50% 65%,#a634ffe0,#6e10c3a6 60%,transparent 75%)":undefined}}>
                {center ? <><b>ROUND</b>{round}</> : glyphs[i]}
              </span>}
            </button>
          })}
        </div>
        <div className="sm-progress">
          <div className="sm-dots">{Array.from({length:Math.min(totalInRound,16)},(_,i)=>
            <i key={i} style={{background:i<Math.floor(tappedCount*Math.min(16,totalInRound)/totalInRound)?"#76ffdd":"#ffffff4a"}}/>)}</div>
          <div>{target ? `${target.by} · ${target.rounds} rounds` : totalInRound>16 ? `${tappedCount} / ${totalInRound}` : bonusUnlocked ? "Purple core unlocked" : bestRounds ? `Best · ${bestRounds} rounds` : "Clear 5 rounds to unlock the core"} · {speed}×</div>
        </div>
      </div>
      <div className="sm-pet"><PetCompanion pet={pet} event={petEvent}/></div>
    </main>
  );
}

// ─── Finished view ─────────────────────────────────────────────────────────────
type FinishedSubmit = {
  rank?: number;
  xpEarned?: number;
  xp?: number;
  level?: number;
  leveledUp?: boolean;
  isNewPb?: boolean;
  prevBest?: number;
  newAchievements?: { id: string; name: string; icon?: string; desc?: string }[];
};

function FinishedView({
  miss,
  bankedScore,
  bestResult, practice, challenge, onChallenge,
  grade, score, rounds, gameTimeMs,
  onPlayAgain, onExit,
  submitting, signingOnChain, submitResult, submitError, txError,
  guest, needsMint,
}: {
  miss: {tap:string; expected:string; count:number; length:number} | null;
  bankedScore: number | null; // the ranked score of a continued run: what it was worth before the continue
  bestResult: { prev: number | null; isNew: boolean } | null; // deepest round before this run, and whether this run beat it
  practice: string | null; // name of the free mode just played, null for a ranked run
  challenge: Challenge | null; // a friend's round this run was chasing
  onChallenge: () => void; // send this run to a friend to beat
  grade: ReturnType<typeof gradeFor>;
  score: number; rounds: number; gameTimeMs: number;
  onPlayAgain: () => void;
  onExit: () => void;
  submitting: boolean;
  signingOnChain: boolean;
  submitResult: FinishedSubmit | null;
  submitError: string | null;
  txError: string | null;
  guest?: boolean;
  needsMint?: boolean;
}) {
  const seconds = Math.max(0, Math.floor(gameTimeMs / 1000));
  const ms = nextSimonMilestone(rounds);
  const padLabel = (id: string) => (
    <b><i aria-hidden style={{background: ALL_COLORS.find(c => c.id === id)?.accent}} />{id}</b>
  );
  return (
    <GameResult
      eyebrow="Simon Memory" scoreLabel={bankedScore != null ? "Total after retry" : "Final score"} tone={grade.color} banner="/games/covers/simon-core.jpg" score={score}
      notes={<>
        {miss && <div className="sm-recap">
          <strong>You remembered {miss.count} of {miss.length}.</strong>
          <div>
            <span>You tapped {padLabel(miss.tap)}</span>
            <span>Next was {padLabel(miss.expected)}</span>
          </div>
        </div>}
        {bankedScore != null && <span className="warm">Ranked score: <b>{bankedScore.toLocaleString()}</b>, from before your continue. The rest was for fun.</span>}
        {challenge && rounds > 0 && (
          <span className={rounds > challenge.rounds ? "good" : "warm"}>
            {rounds > challenge.rounds ? `You beat ${challenge.by} by ${rounds - challenge.rounds} round${rounds - challenge.rounds === 1 ? "" : "s"}!` : rounds === challenge.rounds ? `Level with ${challenge.by}. One more round takes it` : `${challenge.rounds - rounds} round${challenge.rounds - rounds === 1 ? "" : "s"} short of ${challenge.by}. Go again`}
          </span>
        )}
        {bestResult && rounds > 0 && (
          <span className={bestResult.isNew ? "gold" : ""}>
            {bestResult.isNew
              ? (bestResult.prev == null ? `Your first best: round ${rounds}` : `New best! Round ${rounds}, ${rounds - bestResult.prev} deeper than before`)
              : bestResult.prev === rounds ? `Tied your best, round ${rounds}. One more beats it` : `Your best is round ${bestResult.prev} · ${bestResult.prev! - rounds + 1} more to beat it`}
          </span>
        )}
        {ms && ms.at - rounds <= 3 && <span>Only <b>{ms.at - rounds}</b> round{ms.at - rounds === 1 ? "" : "s"} from <b>{ms.name}</b></span>}
      </>}
      stats={[{ label: "Cleared", value: rounds }, { label: "Grade", value: grade.letter, tone: grade.color }, { label: "Time", value: `${seconds}s` }]}
      saving={submitting || signingOnChain}
      onPlayAgain={onPlayAgain} onExit={onExit}
      challengeLabel={rounds > 0 ? `Challenge a friend to beat round ${rounds}` : null} onChallenge={onChallenge}
      status={practice
        ? <FreePlayNote mode={practice} />
        : guest ? <GuestScorePrompt nextPath="/games/simon" />
        : needsMint ? <MintScorePrompt score={score} />
        : <RunSaveStatus submitting={submitting} signingOnChain={signingOnChain} result={submitResult} error={submitError} txError={txError} score={score} />}
      after={<><ScoreCard game="simon" guest={guest} continued={bankedScore != null} score={score} rounds={rounds} mode={(practice ?? "ranked").toLowerCase()} /><NextUp />{!(submitting || signingOnChain) && <ArenaCrossPromo />}</>}
    />
  );
}

// ─── Refined stat chip · matches rhythm's StatChip ────────────────────────
function StatChip({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div style={{
      borderRadius: 11,
      background: "rgba(76,29,149,0.05)",
      border: `1px solid ${color}33`,
      padding: "9px 4px 7px",
      textAlign: "center",
      boxShadow: `inset 0 0 16px ${color}10`,
    }}>
      <div style={{
        fontFamily: '"Melon Pop", "Fredoka", system-ui, sans-serif',
        color, fontSize: 17, fontWeight: 900,
        lineHeight: 1,
      }}>{value}</div>
      <div style={{
        fontFamily: 'ui-sans-serif, system-ui, -apple-system, "SF Pro Text", sans-serif',
        color: "rgba(34,16,79,0.68)", fontSize: 8.5, fontWeight: 800,
        letterSpacing: "0.14em", marginTop: 4,
      }}>{label}</div>
    </div>
  );
}

// ─── Refined dual CTA · primary cyan-filled, ghost outline ───────────────
function SheetBtn({ label, variant, onClick }: { label: string; variant: "primary" | "ghost"; onClick: () => void }) {
  const primary = variant === "primary";
  return (
    <button onClick={onClick} style={{
      flex: 1, cursor: "pointer", userSelect: "none",
      borderRadius: 14,
      padding: "13px 10px",
      fontFamily: 'ui-sans-serif, system-ui, -apple-system, "SF Pro Text", sans-serif',
      fontSize: 12.5, fontWeight: 900, letterSpacing: "0.14em",
      color: "#22104f",
      background: primary
        ? "linear-gradient(180deg, #a5f3fc 0%, #06b6d4 50%, #0e7490 100%)"
        : "rgba(255,255,255,0.04)",
      border: primary ? "1px solid rgba(255,255,255,0.35)" : "1px solid rgba(6,182,212,0.35)",
      boxShadow: primary
        ? "0 10px 22px -6px rgba(6,182,212,0.55), inset 0 1px 0 rgba(255,255,255,0.35)"
        : "inset 0 1px 0 rgba(255,255,255,0.06)",
      transition: "transform 0.15s ease",
    }}>{label}</button>
  );
}

function SimonTopPlayersPreview({ onViewAll }: { onViewAll: () => void }) {
  // Cache-seeded initial state · prefetch from /games or /dashboard
  // tap warms the cache, so on mount we already have data to paint.
  const seed = getCachedPreview(1);
  const [top, setTop] = useState<LeaderboardEntry[] | null>(seed?.top ?? null);
  const [seasonNum, setSeasonNum] = useState<number | null>(seed?.seasonNum ?? null);

  useEffect(() => {
    let cancelled = false;
    fetchPreview(1).then(v => {
      if (cancelled) return;
      setTop(v.top);
      setSeasonNum(v.seasonNum);
    }).catch(() => { if (!cancelled && top === null) setTop([]); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const tierColor = (i: number) => i === 0 ? "#fbbf24" : i === 1 ? "#e2e8f0" : "#f97316";
  const medal = (i: number) => i === 0 ? "🥇" : i === 1 ? "🥈" : "🥉";
  const fmtName = (e: LeaderboardEntry) => e.username ? `@${e.username.replace(/^@/, "")}` : `${e.player.slice(0, 6)}…${e.player.slice(-4)}`;

  return (
    <div style={{
      width: "min(320px, 86vw)",
      borderRadius: 18,
      padding: 2,
      background: "linear-gradient(135deg, rgba(6,182,212,0.6), rgba(6,182,212,0.18))",
      boxShadow: "0 8px 22px -8px rgba(6,182,212,0.55), 0 0 32px rgba(6,182,212,0.15)",
    }}>
      <div style={{
        borderRadius: 16,
        background: "linear-gradient(180deg, rgba(15,5,42,0.92), rgba(8,2,28,0.95))",
        padding: "12px 14px 10px",
        display: "flex", flexDirection: "column", gap: 6,
      }}>
        <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", fontFamily: "inherit" }}>
          <span style={{
            fontSize: 10, fontWeight: 900, letterSpacing: "0.18em",
            color: "rgba(103,232,249,0.9)",
            textTransform: "uppercase",
          }}>Top players</span>
          <span style={{ fontSize: 9.5, color: "rgba(220,200,255,0.45)", fontWeight: 800, letterSpacing: "0.08em" }}>{seasonNum ? `SEASON ${seasonNum} · LIVE` : "LIVE"}</span>
        </div>

        {top === null && (
          <div style={{ fontSize: 11, color: "rgba(220,200,255,0.55)", padding: "6px 2px" }}>Loading…</div>
        )}
        {top !== null && top.length === 0 && (
          <div style={{ fontSize: 11, color: "rgba(220,200,255,0.55)", padding: "6px 2px" }}>No scores yet — be first.</div>
        )}
        {top !== null && top.length > 0 && (
          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            {top.map((e, i) => (
              <div key={e.player} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12 }}>
                <span style={{ width: 18, textAlign: "center", fontSize: 13, color: tierColor(i), textShadow: `0 0 6px ${tierColor(i)}88` }}>{medal(i)}</span>
                <span style={{ flex: 1, color: "rgba(255,255,255,0.95)", fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{fmtName(e)}</span>
                <span style={{ color: tierColor(i), fontWeight: 900, textShadow: `0 0 6px ${tierColor(i)}55`, letterSpacing: "0.02em" }}>{e.score.toLocaleString()}</span>
              </div>
            ))}
          </div>
        )}

        <button onClick={onViewAll} style={{
          marginTop: 2, padding: "7px 0", borderRadius: 10,
          background: "transparent", border: "none",
          color: "#22d3ee", fontFamily: "inherit",
          fontSize: 11, fontWeight: 900, letterSpacing: "0.12em",
          cursor: "pointer",
        }}>VIEW LEADERBOARD ›</button>
      </div>
    </div>
  );
}
