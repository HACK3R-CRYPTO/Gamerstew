"use client";

// ─── /games/challenge-ai · v3 "Instant Arena" ────────────────────────────────
// MARKOV goes free, instant, and reads you.
//
// Game-feel architecture: the round loop is anticipation → impact.
//   1. Round banner pops ("ROUND N") · buttons armed immediately
//   2. Player taps a move → request fires AND the shake starts: both
//      combatants pump fists in sync with a ROCK·PAPER·SCISSORS chant
//      (~1.05s). The network round-trip hides inside the shake, so the
//      reveal is always instant when the fists open.
//   3. Impact frame: white flash + screen shake + oversized move slam +
//      result text punch + MARKOV persona line.
//   4. Beat, then next round banner (or match result with confetti).
//
// Fairness: commit-reveal. keccak256(seed) arrives BEFORE round 1; the seed
// is revealed at match end; every MARKOV decision derives deterministically
// from seed + observed history, so the match is replayable and verifiable.

import { Component, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import AgentArena, { agentHue as lobbyAgentHue, useAgentLaunch, type LaunchPhase } from "@/components/AgentArena";
import { useOwnedAgents, type OwnedAgent } from "@/hooks/useOwnedAgents";
import { getSettingsCached, prefetchAgentData } from "@/lib/agentPrefetch";
import AppHeader from "@/components/AppHeader";
import { contactMs } from "../../../lib/fightTiming";
import dynamic from "next/dynamic";
// The 3D fight loads only when a match starts, so the lobby stays light.
const FightStage3D = dynamic(() => import("@/components/FightStage3D"), { ssr: false });
import AppBottomNav from "@/components/AppBottomNav";
import { useAccount, useReadContract } from "wagmi";
import { CONTRACT_ADDRESSES, GAME_PASS_ABI } from "@/lib/contracts";
import GuestScorePrompt from "@/components/GuestScorePrompt";
import MintScorePrompt from "@/components/MintScorePrompt";
import toast from "react-hot-toast";
import { useAuthStatus } from "@/hooks/useRequireAuth";
import { startDemoMatch, throwDemoMove, demoMatchesLeft, DEMO_MATCH_LIMIT, grantDemoMatches, CONTINUE_MATCHES } from "@/lib/markovDemo";
import { isEmbedded, vatarPurchase } from "@/lib/vatar";
import { renderArenaShareCard, canNativeShare, nativeShareCard, downloadCard } from "@/lib/arenaShareCard";
import { startWaapiFallback } from "@/lib/waapiFallback";
import {
  playFightSlam, playWin, playLose, playTie,
  playFistPump, playChantTick, playRevealSlam,
  playRoundWin, playRoundLose, playRoundTie,
  playCalledIt, playSuddenDeath, playWhooshIn,
} from "@/hooks/useAppAudio";
import { startArenaMatch, throwArenaMove, getArenaLadder, getArenaMatchReceipt, type RoundResult, type LadderData, type RefillOffer } from "@/app/actions/arena";
import { useMarkovVoice, rankTier, intro as markovIntro } from "@/hooks/useMarkovVoice";
import { grantPerk } from "@/app/actions/perks";
import { usePerks } from "@/hooks/usePerks";
import { getPerk } from "@/lib/perks";

// ─── Player pet (mirrors simon/rhythm pages) ─────────────────────────────────
type PetStage = { id: string; name: string; src: string; minLevel: number; color: string };
const PET_STAGES: PetStage[] = [
  { id: "egg",     name: "Mystery Egg",   src: "/pets/stage-1-egg.png",     minLevel: 1,  color: "#e2e8f0" },
  { id: "baby",    name: "Baby Slime",    src: "/pets/stage-2-baby.png",    minLevel: 5,  color: "#22c55e" },
  { id: "teen",    name: "Teen Slime",    src: "/pets/stage-3-teen.png",    minLevel: 15, color: "#a78bfa" },
  { id: "crystal", name: "Crystal Slime", src: "/pets/stage-4-crystal.png", minLevel: 30, color: "#06b6d4" },
  { id: "king",    name: "King Slime",    src: "/pets/stage-5-king.png",    minLevel: 50, color: "#fbbf24" },
];
function petForLevel(level: number): PetStage {
  let stage = PET_STAGES[0]!;
  for (const s of PET_STAGES) if (level >= s.minLevel) stage = s;
  return stage;
}

const MARKOV_ART = "/games/challenge-ai-v2/markov.webp";
const PLAYER_ART = "/games/challenge-ai-v2/challenger.webp";
const RIM = "#fbbf24";

// ─── app design tokens (in sync with /games, /dashboard, leaderboards) ──────
const T = {
  bg: "linear-gradient(180deg, #2a0d6e 0%, #1a0552 40%, #0a0226 100%)",
  ink: "#ffffff",
  inkDim: "rgba(220,210,255,0.7)",
  inkSoft: "rgba(220,210,255,0.45)",
  hairline: "rgba(255,255,255,0.08)",
  display: '"Melon Pop", "Fredoka", system-ui, sans-serif',
  body: 'ui-sans-serif, system-ui, -apple-system, "SF Pro Text", sans-serif',
};
// The lobby and the result are app screens, so they use the app's light look.
// The fight (VS sting and match) is a scene, and stays dark.
const L = {
  bg: "radial-gradient(120% 60% at 50% 0%, #fbf8ff 0%, #f0e8ff 45%, #e2d6ff 100%)",
  ink: "#22104f",
  inkDim: "rgba(34,16,79,0.7)",
  inkSoft: "rgba(34,16,79,0.62)",
  hairline: "rgba(76,29,149,0.16)",
};
// Challenge AI's identity from the games hub card: deep green + #22c55e glow
const AI_GREEN = "#22c55e";

const MOVES = [
  { id: 0, name: "ROCK",     art: "/games/challenge-ai-v2/moves/rock.png" },
  { id: 1, name: "PAPER",    art: "/games/challenge-ai-v2/moves/paper.png" },
  { id: 2, name: "SCISSORS", art: "/games/challenge-ai-v2/moves/scissors.png" },
] as const;
const FIST_ART = "/games/challenge-ai-v2/moves/fist.png";

const CHANT = ["ROCK", "PAPER", "SCISSORS"];
const SHAKE_MS = 1050;        // 3 fist pumps · network hides inside this
const IMPACT_HOLD_MS = 1900;  // reveal + persona line on screen
const BANNER_MS = 700;        // ROUND N banner

type Phase = "lobby" | "vs" | "match" | "result" | "agent";
type RoundBeat = "banner" | "armed" | "shaking" | "impact";

// Persistent local record vs MARKOV (client-side flavor; ladder = Phase B)
function useLocalRecord() {
  const [record, setRecord] = useState({ w: 0, l: 0, t: 0, streak: 0 });
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      try {
        const raw = localStorage.getItem("arena_v3_record");
        if (raw) setRecord(JSON.parse(raw));
      } catch {}
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  const update = useCallback((outcome: "player_won" | "ai_won" | "tie") => {
    setRecord((r) => {
      const next = {
        w: r.w + (outcome === "player_won" ? 1 : 0),
        l: r.l + (outcome === "ai_won" ? 1 : 0),
        t: r.t + (outcome === "tie" ? 1 : 0),
        streak: outcome === "player_won" ? r.streak + 1 : 0,
      };
      try { localStorage.setItem("arena_v3_record", JSON.stringify(next)); } catch {}
      return next;
    });
  }, []);
  return { record, update };
}


export default function ChallengeAiPage() {
  // Soft gate, not a redirect. Guests get a local 3-match demo against MARKOV
  // (see lib/markovDemo.ts) · meeting the AI is our strongest hook and it used
  // to sit behind a sign-in wall. Signed-in players go to the real server
  // engine: provable, ranked, GamePass-gated.
  const { authed, pending: authPending } = useAuthStatus();
  const { address } = useAccount();
  const router = useRouter();

  // The player's deployed GoodAgents agent (if any) · powers the YOU/YOUR AI
  // lobby switch. Strategy is the inline loadout choice; it rides into the
  // agent flow so a change is signed+saved on the same play tap.
  const { agents: ownedAgents, knowsNoAgent } = useOwnedAgents(authed ? [address] : [], 15000);
  const myAgent = ownedAgents[0] ?? null;
  const [agentStrategy, setAgentStrategy] = useState<string | null>(null);
  // Where the agent panel opens: "play" auto-launches the match; "settings"
  // jumps straight into the full editor (lobby ⚙️) and Done returns here.
  const [agentEntry, setAgentEntry] = useState<"play" | "settings">("play");
  // The lobby drives the launch: sign + wake + play happen HERE (button shows
  // the progress), and we only leave for the live view once a match exists.
  const agentLaunch = useAgentLaunch(myAgent, address);
  useEffect(() => {
    if (agentLaunch.match) { setAgentEntry("play"); setPhase("agent"); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [agentLaunch.match]);
  useEffect(() => {
    if (!myAgent || agentStrategy !== null) return;
    let cancelled = false;
    getSettingsCached(myAgent.ownerWallet || address || "").then((s) => {
      if (!cancelled) setAgentStrategy((s.configuration?.MARKOV_STRATEGY as string) || "random");
    });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myAgent?.deployId]);

  // Ready up the partner API from the lobby: warm the settings schema + the
  // agent's config so ⚙️ and the play flow open instant, no click-time fetch.
  useEffect(() => {
    if (!authed) return;
    prefetchAgentData(myAgent?.ownerWallet || address || null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authed, myAgent?.deployId]);
  // True while the CURRENT match is a local demo · routes throws to the demo
  // engine and keeps every ranked/provable claim off the demo UI.
  const [demoMatch, setDemoMatch] = useState(false);
  const [demoLeft, setDemoLeft] = useState(DEMO_MATCH_LIMIT);
  useEffect(() => { if (!authed) setDemoLeft(demoMatchesLeft()); }, [authed]);

  // Signed in but no GamePass · they are GoodDollar-verified and can play, but
  // nothing saves or ranks without a pass. Same rule as every other game, so
  // the result screen invites the mint instead of silently dropping the match.
  const { data: hasMinted } = useReadContract({
    address: CONTRACT_ADDRESSES.GAME_PASS as `0x${string}`,
    abi: GAME_PASS_ABI,
    functionName: "hasMinted",
    args: address ? [address] : undefined,
    query: { enabled: !!address },
  });
  const needsMint = authed && hasMinted === false;
  // Match tickets now route through PerkShop (perk #6) like every other perk —
  // gasless-first buy, 20/80 split — then the backend grants +5 matches.
  const { buyPerk } = usePerks();

  const [phase, setPhase] = useState<Phase>("lobby");
  const [introDone, setIntroDone] = useState(false);
  const [stageReady, setStageReady] = useState(false);
  const revealStage = useCallback(() => setStageReady(true), []);
  const [pet, setPet] = useState<PetStage>(PET_STAGES[0]!);
  const { record, update: updateRecord } = useLocalRecord();
  // MARKOV's voice · speaks its existing taunt text at 3+ moments per match.
  const { speak: markovSpeak, stop: markovStop } = useMarkovVoice();
  const [level, setLevel] = useState(1); // player level · feeds the rank tier

  // Match state
  const [matchId, setMatchId] = useState<string | null>(null);
  const [roundNum, setRoundNum] = useState(1);
  const [beat, setBeat] = useState<RoundBeat>("banner");
  const [chantIdx, setChantIdx] = useState(0);
  const [lastRound, setLastRound] = useState<RoundResult | null>(null);
  const [finalData, setFinalData] = useState<NonNullable<RoundResult["final"]> | null>(null);
  // On-chain GamePass receipt for the finished match (real matches only). The
  // backend writes it fire-and-forget after the match ends, so we poll for it
  // on the result screen and reveal a Celoscan link once the tx lands.
  const [onchainTx, setOnchainTx] = useState<string | null>(null);
  const [score, setScore] = useState({ player: 0, ai: 0, ties: 0 });
  const [matchStreak, setMatchStreak] = useState(0); // consecutive round wins inside this match
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const starting = useRef(false);
  const throwLock = useRef(false);
  const generation = useRef(0);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const cancelMatch = useCallback(() => {
    generation.current++;
    timers.current.forEach(clearTimeout);
    timers.current.clear();
    throwLock.current = false;
  }, []);

  const later = useCallback((fn: () => void, ms: number) => {
    const t = setTimeout(() => {
      timers.current.delete(t);
      fn();
    }, ms);
    timers.current.add(t);
  }, []);
  useEffect(() => cancelMatch, [cancelMatch]);

  // Pet level from the games-backend (same source as simon/rhythm pages —
  // the Next app has no /api/user route, so this must hit BACKEND_URL).
  useEffect(() => {
    if (!address) return;
    const base = process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:3005";
    fetch(`${base}/api/user/${address}`)
      .then((r) => r.json())
      .then((d) => { const lv = Number(d?.level) || 1; setLevel(lv); setPet(petForLevel(lv)); })
      .catch(() => {});
  }, [address]);

  // Weekly ladder — refreshed on lobby entry and after each match result.
  const [ladder, setLadder] = useState<LadderData | null>(null);
  useEffect(() => {
    if (phase !== "lobby" && phase !== "result") return;
    getArenaLadder(address).then((l) => {
      if (l.error) return;
      setLadder(l);
      // Counter on lobby entry — don't wait for the first match to start.
      if (typeof l.remainingToday === "number") setRemaining(l.remainingToday);
    }).catch(() => {});
  }, [phase, address]);

  // ── Voice · the "truth or bluff" psych-out ──
  // The moment a round arms, MARKOV shows a line predicting your throw (honest
  // ~55% of the time, a bluff otherwise). That is its signature mind game and
  // it lands hardest spoken, so we voice it right as it appears on screen —
  // low and slow, like it's reading you. Speaking cancels any prior line, so it
  // never overlaps the round or match taunts.
  useEffect(() => {
    if (phase === "match" && beat === "armed" && lastRound?.mindGame?.text) {
      // Speak the full on-screen line including the "truth or bluff?" tag (which
      // is layout decoration on the text, so we append it here to match).
      markovSpeak(`${lastRound.mindGame.text}. Truth or bluff?`, { pitch: 0.55, rate: 0.9 });
    }
  }, [phase, beat, lastRound, markovSpeak]);

  // On-chain receipt polling — once a REAL match ends (result screen, not the
  // guest demo), poll the backend for the GamePass tx it wrote fire-and-forget.
  // Stops on the first hash, on unmount, or after ~30s (the write is best-effort
  // and may be off if the validator key is unset — we just show nothing then).
  useEffect(() => {
    // Only players with a GamePass get an on-chain write, so only they poll for
    // the receipt. Guests (demo) and signed-in-but-unminted players call nothing.
    if (phase !== "result" || demoMatch || needsMint || !matchId || onchainTx) return;
    let cancelled = false;
    let tries = 0;
    const tick = async () => {
      if (cancelled) return;
      tries += 1;
      try {
        const r = await getArenaMatchReceipt(matchId);
        if (!cancelled && r.txHash) { setOnchainTx(r.txHash); return; }
      } catch { /* keep polling */ }
      if (!cancelled && tries < 15) setTimeout(tick, 2000);
    };
    tick();
    return () => { cancelled = true; };
  }, [phase, demoMatch, needsMint, matchId, onchainTx]);

  // Desktop breakpoint · same 900px rule as /games and the leaderboards,
  // so AppBottomNav renders its wide (docked-rail) variant on web.
  const [isDesktop, setIsDesktop] = useState(false);
  useEffect(() => {
    const update = () => setIsDesktop(window.innerWidth >= 900);
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  // Daily limit + refill purchase state
  const [remaining, setRemaining] = useState<number | null>(null);
  const [refillOffer, setRefillOffer] = useState<RefillOffer | null>(null);
  const [buying, setBuying] = useState(false);

  // Embedded in a Vatar (Lagos Life) world? Only then do we offer the paid
  // Continue · set after mount so server and first client render agree.
  const [embedded, setEmbedded] = useState(false);
  const [buyingContinue, setBuyingContinue] = useState(false);
  useEffect(() => { setEmbedded(isEmbedded()); }, []);

  // Out of free demo matches inside a Vatar world: sign-in can't be framed, so
  // the player buys a Continue through Vatar instead. Our server verifies the
  // purchase against the authenticated Vatar player and records it; the matches
  // themselves are credited in-session (a guest has no GameArena account).
  const onBuyContinue = useCallback(async () => {
    if (buyingContinue) return;
    setBuyingContinue(true);
    setError(null);
    try {
      const r = await vatarPurchase("continue_run");
      if (r.ok) {
        grantDemoMatches(CONTINUE_MATCHES);
        setDemoLeft(demoMatchesLeft());
        toast.success(`🎮 +${CONTINUE_MATCHES} matches · back in the ring`, { duration: 4000 });
      } else if (r.error && !/cancel/i.test(r.error)) {
        setError("Purchase didn't go through · try again");
      }
    } catch {
      setError("Purchase didn't go through · try again");
    }
    setBuyingContinue(false);
  }, [buyingContinue]);

  const buyRefill = useCallback(async () => {
    if (!address || buying) return;
    const ticket = getPerk(6);
    if (!ticket) return;
    setBuying(true);
    setError(null);
    try {
      // Buy the Match Pack via PerkShop — gasless-first (one signature, zero
      // CELO), MiniPay pays gas in stablecoin. 20% routes to UBI, 80% treasury.
      const txHash = await buyPerk(ticket);
      // Verify the purchase on-chain and grant +5 matches.
      const granted = await grantPerk(address, txHash);
      if (granted.ok) {
        setRefillOffer(null);
        setRemaining(granted.remaining ?? null);
        toast.success(
          `🎟 +5 matches added${typeof granted.remaining === "number" ? ` · ${granted.remaining} left today` : ""}`,
          { duration: 4000 },
        );
      } else {
        setError("Bought — matches will land in a few seconds · try Start again");
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setError(/cancel/i.test(msg) ? "Purchase cancelled" : "Couldn't buy the ticket · try again");
    }
    setBuying(false);
  }, [address, buying, buyPerk]);

  // ─── Start a match ─────────────────────────────────────────────────────────
  const startMatch = useCallback(async () => {
    if (busy || starting.current) return;
    // Guests play the local demo · no address, no API, nothing to farm.
    // Signed-in players hit the real engine.
    const isDemo = !authed;
    if (!isDemo && !address) return;
    void import("@/components/FightStage3D").then(m => m.preloadRing()).catch(() => {
      // FightGuard handles unavailable chunks or models on mount.
    });
    setBusy(true);
    setError(null);
    cancelMatch();
    const session = generation.current;
    starting.current = true;
    let res;
    try {
      res = isDemo ? startDemoMatch() : await startArenaMatch(address!);
    } catch {
      setError("Couldn’t reach the ring. Check your connection and try again.");
      setPhase("lobby");
      return;
    } finally {
      starting.current = false;
      setBusy(false);
    }
    if (generation.current !== session) return;
    if (isDemo && res.error === "demo_limit") {
      // Out of demo matches · the lobby shows the sign-in CTA.
      setDemoLeft(0);
      setPhase("lobby");
      return;
    }
    if (!isDemo && res.error === "daily_limit" && "refill" in res && res.refill) {
      setRefillOffer(res.refill);
      setRemaining(0);
      setPhase("lobby");
      return;
    }
    if (res.error || !res.matchId) {
      setError("MARKOV is unreachable · try again in a moment");
      setPhase("lobby");
      return;
    }
    setDemoMatch(isDemo);
    if (isDemo) setDemoLeft(demoMatchesLeft());
    if (typeof res.remainingToday === "number") setRemaining(res.remainingToday);
    setMatchId(res.matchId);
    setLastRound(null);
    setFinalData(null);
    setOnchainTx(null);
    setScore({ player: 0, ai: 0, ties: 0 });
    setMatchStreak(0);
    setRoundNum(1);
    setBeat("banner");
    setIntroDone(false);
    setStageReady(false);
    setPhase("vs");
    playFightSlam();
    // ── Voice moment 1/3+ · rank-aware opening taunt ──
    const introRank = ladder?.me?.rank
      ?? (ladder && address ? ladder.top.find((e) => e.wallet === address.toLowerCase())?.rank : null)
      ?? null;
    const tier = rankTier(introRank, level);
    markovStop();
    later(() => markovSpeak(
      markovIntro(tier, introRank, record.w + record.l + record.t),
      tier === "rookie" ? { pitch: 0.55, rate: 1.0 } : undefined,
    ), 750);
    later(() => setIntroDone(true), 1700);
  }, [address, authed, busy, later, ladder, level, record, markovSpeak, markovStop, cancelMatch]);

  useEffect(() => {
    if (phase !== "vs" || !introDone || !stageReady) return;
    setPhase("match");
    later(() => setBeat("armed"), BANNER_MS);
  }, [phase, introDone, stageReady, later]);

  // ─── Throw: fire request + run the shake in parallel ───────────────────────
  const throwMove = useCallback(
    async (move: number) => {
      if (!matchId || throwLock.current || beat !== "armed") return;
      const session = generation.current;
      throwLock.current = true;
      setBeat("shaking");
      // Chant + pump are one audiovisual beat: word pops as the fists rise.
      setChantIdx(0); playChantTick(0); playFistPump();
      later(() => { setChantIdx(1); playChantTick(1); playFistPump(); }, 350);
      later(() => { setChantIdx(2); playChantTick(2); playFistPump(); }, 700);

      const started = Date.now();
      // Same contract, swapped implementation · demo runs in-browser.
      let res: RoundResult;
      try {
        res = demoMatch ? throwDemoMove(matchId, move) : await throwArenaMove(matchId, move);
      } catch {
        if (generation.current !== session) return;
        cancelMatch();
        setError("Connection lost. Start a fresh match.");
        setPhase("lobby");
        throwLock.current = false;
        return;
      }
      if (generation.current !== session) return;
      if (res.error) {
        cancelMatch();
        setError(res.error === "match_not_found" ? "Match expired · start a fresh one" : "Connection hiccup · try again");
        setPhase("lobby");
        throwLock.current = false;
        return;
      }

      // Hold the reveal until the shake finishes — latency hides in the pumps.
      const wait = Math.max(0, SHAKE_MS - (Date.now() - started));
      later(() => {
        setLastRound(res);
        const contact = contactMs(res.playerMove, res.aiMove, res.result);
        setBeat("impact");
        // Impact = slam first (the physical hit), stinger rides on top a
        // beat later (the emotional read), CALLED IT stabs last if the
        // model predicted the throw. Layered, not simultaneous — mixes
        // clean and reads as cause → effect.
        later(() => {
          setScore(res.score);
          setMatchStreak((s) => (res.result === "win" ? s + 1 : 0));
          playRevealSlam(res.result === "win" ? res.playerMove : res.aiMove, res.result);
        }, contact);
        later(() => {
          if (res.result === "win") playRoundWin();
          else if (res.result === "loss") playRoundLose();
          else playRoundTie();
        }, contact + 110);
        if (res.called) later(() => playCalledIt(), contact + 250);
        // ── Voice · big-moment reactions. The backend/demo flag the lines worth
        // speaking (a read, a streak, sudden death) as `emphasis`; ordinary
        // rounds stay text-only so the per-round psych-out (mindGame) carries
        // the chatter and MARKOV's voice lands on beats that matter. ──
        if (res.markovLine && (res.emphasis || res.called)) {
          later(() => markovSpeak(res.markovLine), contact + 450);
        }

        if (res.final) {
          const fin = res.final;
          later(() => {
            setFinalData(fin);
            updateRecord(fin.outcome);
            // The demo engine burns the allowance as the match ends, so pull
            // the fresh count here · otherwise the counter only corrected on
            // a page refresh.
            if (demoMatch) setDemoLeft(demoMatchesLeft());
            setPhase("result");
            // Match-end fanfare — the big stingers stay reserved for this.
            if (fin.outcome === "player_won") playWin();
            else if (fin.outcome === "ai_won") playLose();
            else playTie();
            // ── Voice moment 3/3+ · MARKOV's closing line. Rides after the
            // stinger; louder machine when it wins, flatter when it loses. ──
            if (fin.matchLine) later(() => markovSpeak(fin.matchLine, fin.outcome === "ai_won" ? { pitch: 0.45 } : { pitch: 0.6 }), 650);
            throwLock.current = false;
          }, IMPACT_HOLD_MS);
        } else {
          later(() => {
            setRoundNum((n) => n + 1);
            setBeat("banner");
            // Banner sweep whoosh · sudden death gets the ominous sting.
            if (res.suddenDeath) playSuddenDeath();
            else playWhooshIn();
            later(() => { setBeat("armed"); throwLock.current = false; }, BANNER_MS);
          }, IMPACT_HOLD_MS);
        }
      }, wait);
    },
    [matchId, beat, demoMatch, later, updateRecord, markovSpeak, cancelMatch],
  );

  // WAAPI fallback: devices where CSS animations are suppressed (iOS
  // Reduce Motion, content blockers - see /animtest) get the same
  // animations replayed through element.animate(). No-op elsewhere.
  const rootRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!rootRef.current) return;
    return startWaapiFallback(rootRef.current);
  }, []);

  const inMatch = phase === "vs" || phase === "match";
  const light = phase === "lobby" || phase === "result"; // the agent screen is still dark

  return (
    <div
      ref={rootRef}
      style={{
        minHeight: "100dvh",
        background: light ? L.bg : T.bg,
        color: light ? L.ink : T.ink,
        fontFamily: T.body,
        position: "relative",
        overflow: "hidden",
      }}
    >

      {/* App shell on browse screens · fullscreen immersion during the fight */}
      {!inMatch && <AppHeader tone={light ? "light" : "dark"} />}

      {/* match-phase header: quit + format badge */}
      {inMatch && (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 16px", position: "relative", zIndex: 2 }}>
          <button
            onClick={() => { cancelMatch(); markovStop(); setPhase("lobby"); }}
            style={{
              background: "rgba(0,0,0,0.45)", border: `1px solid ${T.hairline}`,
              color: T.inkDim, borderRadius: 999, padding: "7px 14px",
              fontSize: 11.5, fontWeight: 700, cursor: "pointer", fontFamily: T.body,
            }}
          >
            ← Quit match
          </button>
          <div style={{ background: "rgba(34,197,94,0.12)", border: `1px solid ${AI_GREEN}55`, color: "#86efac", borderRadius: 999, padding: "6px 14px", fontSize: 10.5, fontWeight: 800, letterSpacing: "0.08em", fontFamily: T.body }}>
            BEST OF 5
          </div>
        </div>
      )}

      <div
        style={{
          maxWidth: inMatch ? 760 : 560,
          margin: "0 auto",
          padding: inMatch ? "8px 16px 40px" : "12px 16px 110px",
          position: "relative",
          zIndex: 2,
        }}
      >
        {phase === "lobby" && (
          <Lobby
            pet={pet}
            record={record}
            busy={busy}
            error={error}
            onStart={startMatch}
            ladder={ladder}
            myAddress={address}
            remaining={remaining}
            refillOffer={refillOffer}
            buying={buying}
            onBuyRefill={buyRefill}
            isGuest={!authed && !authPending}
            demoLeft={demoLeft}
            embedded={embedded}
            onBuyContinue={onBuyContinue}
            buyingContinue={buyingContinue}
            showAgentOption={authed}
            onAgent={agentLaunch.play}
            agentLaunchPhase={agentLaunch.phase}
            onAgentSettings={() => { setAgentEntry("settings"); setPhase("agent"); }}
            isDesktop={isDesktop}
            agent={myAgent}
            agentKnownAbsent={knowsNoAgent}
            agentStrategy={agentStrategy}
            onDeploy={() => router.push("/agents")}
          />
        )}
        {phase === "agent" && (
          <AgentArena
            wallet={address}
            onBack={() => { setPhase("lobby"); setAgentStrategy(null); agentLaunch.clearMatch(); }}
            onDeploy={() => router.push("/agents")}
            entry={agentEntry}
            initialMatch={agentLaunch.match}
            autoPlay={false}
          />
        )}
        {phase === "vs" && (
          <div style={{ position: "absolute", inset: "0 16px auto" }}>
            <VsSting pet={pet} />
            {introDone && <div role="status" style={{ textAlign: "center", color: "#dfd5ff" }}>Getting the ring ready…</div>}
          </div>
        )}
        {inMatch && (
          <div style={{ visibility: phase === "vs" ? "hidden" : "visible" }} inert={phase === "vs"}>
            <MatchStage
              onStageReady={revealStage}
              pet={pet}
              score={score}
              roundNum={roundNum}
              beat={beat}
              chantIdx={chantIdx}
              lastRound={lastRound}
              matchStreak={matchStreak}
              onThrow={throwMove}
            />
          </div>
        )}
        {phase === "result" && finalData && (
          <ResultStage
            pet={pet}
            final={finalData}
            score={score}
            record={record}
            onRematch={startMatch}
            onLobby={() => { markovStop(); setPhase("lobby"); }}
            busy={busy}
            isGuest={!authed && !authPending}
            needsMint={!!needsMint}
            demoLeft={demoLeft}
            onchainTx={onchainTx}
          />
        )}
      </div>

      {!inMatch && <AppBottomNav wide={isDesktop} tone={light ? "light" : "dark"} />}
    </div>
  );
}

// ═══ Lobby ════════════════════════════════════════════════════════════════════
function Lobby({
  pet, record, busy, error, onStart, ladder, myAddress, remaining, refillOffer, buying, onBuyRefill,
  isGuest, demoLeft, embedded, onBuyContinue, buyingContinue, showAgentOption, onAgent, onAgentSettings, isDesktop,
  agent, agentKnownAbsent, agentStrategy, onDeploy, agentLaunchPhase,
}: {
  pet: PetStage;
  record: { w: number; l: number; t: number; streak: number };
  busy: boolean;
  error: string | null;
  onStart: () => void;
  ladder: LadderData | null;
  myAddress?: string;
  remaining: number | null;
  refillOffer: RefillOffer | null;
  buying: boolean;
  onBuyRefill: () => void;
  isGuest: boolean;   // no account · gets the local demo, never ranked
  demoLeft: number;   // demo matches remaining before the sign-in ask
  embedded: boolean;        // inside a Vatar world · offer the paid Continue
  onBuyContinue: () => void; // buy continue_run through Vatar for more matches
  buyingContinue: boolean;   // pay sheet open / claim in flight
  showAgentOption: boolean; // signed-in players can hand the fight to their agent
  onAgent: () => void;      // launch the agent flow (sign → live match)
  agentLaunchPhase: LaunchPhase; // lobby CTA reflects signing/waking/starting
  onAgentSettings: () => void; // open the full agent settings editor
  isDesktop: boolean;       // wide layout
  agent: OwnedAgent | null;         // the player's deployed agent, if any
  agentKnownAbsent: boolean;        // live lookup CONFIRMED no agent (safe to pitch deploy)
  agentStrategy: string | null;     // current MARKOV_STRATEGY · summary pill display
  onDeploy: () => void;             // no agent yet → GoodAgents widget
}) {
  // WHO fights: one lobby, two modes. A segmented switch flips the same scene
  // between "you throw the moves" and "your AI fights, you watch" — no second
  // lobby screen (segmented control = same context, instant switch).
  const [mode, setMode] = useState<"you" | "ai">("you");
  const aiMode = mode === "ai" && showAgentOption;
  // Refill price shown MUST match what's actually charged. The refill buys the
  // Match Pack perk (#6) via buyPerk, so read the price from that perk itself
  // rather than trusting the backend offer's priceGs (which drifted: it showed
  // 2 G$ while 50 G$ was charged). Falls back to the offer only if the perk is
  // somehow missing.
  const refillPriceGs = (() => {
    const mp = getPerk(6);
    return mp ? Number(mp.priceG$ / 10n ** 18n) : refillOffer?.priceGs;
  })();
  // NEW badge on the YOUR AI segment · self-clears the first time the player
  // flips there (persistent badges become wallpaper — red-dot blindness).
  const [seenAiMode, setSeenAiMode] = useState(() => {
    try { return localStorage.getItem("ga_ai_mode_seen") === "1"; } catch { return true; }
  });
  const pickMode = (m: "you" | "ai") => {
    setMode(m);
    if (m === "ai" && !seenAiMode) {
      setSeenAiMode(true);
      try { localStorage.setItem("ga_ai_mode_seen", "1"); } catch {}
    }
  };
  // Rotating taunt · MARKOV talks at the gate like a boss NPC.
  // MARKOV talks at whoever is about to fight: you, or your bot.
  const HUMAN_TAUNTS = [
    "bring your best pattern. i've already modeled it.",
    "humans open with rock 41% of the time. just saying.",
    "i remember every throw you've ever made.",
    "the ladder resets. my memory doesn't.",
    "you're not random. nobody is.",
  ];
  const AI_TAUNTS = [
    "send your little bot. i'll model it too.",
    "i've beaten smarter code than yours.",
    "your agent learns? cute. so do i.",
    "deploy it. i'll study it. i'll break it.",
  ];
  const TAUNTS = aiMode ? AI_TAUNTS : HUMAN_TAUNTS;
  const [tauntIdx, setTauntIdx] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setTauntIdx((i) => (i + 1) % TAUNTS.length), 5000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const myRank = ladder?.me?.rank ?? (ladder && myAddress ? ladder.top.find((e) => e.wallet === myAddress.toLowerCase())?.rank : undefined);
  const myPts = ladder?.me?.points ?? (ladder && myAddress ? ladder.top.find((e) => e.wallet === myAddress.toLowerCase())?.points : undefined);
  const leader = ladder?.top?.[0];

  return (
    <div
      style={{
        // Full scene between AppHeader and bottom nav — but CAPPED. On tall
        // desktop viewports an uncapped 100dvh scene stretches the lockup
        // (bubble → boss → glow → nameplate) apart: voids open, the floor glow
        // detaches from MARKOV's feet, the pet floats in dead space. Capping
        // keeps the composition tight; the page centers it instead.
        minHeight: "min(calc(100dvh - 230px), 640px)",
        display: "flex",
        flexDirection: "column",
        position: "relative",
        animation: "riseIn 0.35s ease both",
      }}
    >
      {/* Back to the games hub · every sibling game lobby shows an explicit
          exit, and the global bottom nav alone wasn't reading as "leave this
          game" (its Play tab is the current section). Recognition over recall:
          a clear, consistent way out from the arena. */}
      <Link href="/games" aria-label="Back to games" style={{ textDecoration: "none", position: "relative", zIndex: 3, alignSelf: "flex-start", marginBottom: 10 }}>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "6px 13px 6px 10px", borderRadius: 999, background: "#fff", border: `1px solid ${L.hairline}`, fontFamily: T.body, fontSize: 11, fontWeight: 800, letterSpacing: "0.04em", color: L.inkDim, cursor: "pointer" }}>
          <span style={{ fontSize: 15, lineHeight: 1, marginTop: -1 }}>‹</span> GAMES
        </span>
      </Link>

      {/* ambient floating game icons · same texture as /home */}
      {[
        { src: "/splash_screen_icons/dice.png", top: "4%", left: -18, size: 84, rot: -18, glow: "#c026d3", delay: 0 },
        { src: "/splash_screen_icons/joystick.png", top: "30%", right: -14, size: 74, rot: 14, glow: "#06b6d4", delay: 1.2 },
        { src: "/splash_screen_icons/gamepad.png", top: "58%", left: -10, size: 64, rot: -8, glow: "#a78bfa", delay: 2.0 },
      ].map((ic, i) => (
        <img
          key={i}
          src={ic.src}
          alt=""
          aria-hidden
          style={{
            position: "absolute", top: ic.top, left: ic.left as number | undefined, right: (ic as { right?: number }).right,
            width: ic.size, opacity: 0.13, pointerEvents: "none",
            ["--rot" as string]: `${ic.rot}deg`,
            animation: `iconDrift ${4.5 + i}s ease-in-out ${ic.delay}s infinite`,
            zIndex: 0,
          }}
        />
      ))}

      {/* top chips row: record + ladder rank · info ON the scene, not cards */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, position: "relative", zIndex: 2 }}>
        {/* this week's record · same source of truth as the ladder */}
        {!isGuest && (() => {
          const mine = ladder?.me ?? (ladder && myAddress ? ladder.top.find((e) => e.wallet === myAddress.toLowerCase()) : undefined);
          return (
            <span style={{ display: "inline-flex", alignItems: "center", gap: 7, padding: "6px 12px", borderRadius: 999, background: "#fff", border: `1px solid ${L.hairline}`, fontFamily: T.body, fontSize: 11, fontWeight: 800 }}>
              <span style={{ color: L.inkSoft, letterSpacing: "0.06em" }}>WEEK</span>
              <span style={{ color: "#166534" }}>{mine?.wins ?? 0}W</span>
              <span style={{ color: L.inkDim }}>{mine?.matches ?? 0} played</span>
              {record.streak > 1 && <span style={{ color: RIM }}>⚡{record.streak}</span>}
            </span>
          );
        })()}

        {/* Guests have no tickets · they get the local demo. Honest label:
            these matches are practice, they never rank and never claim to be
            provably fair (the browser plays both sides). */}
        {isGuest ? (
          <span
            style={{
              display: "inline-flex", alignItems: "center", gap: 5,
              padding: "6px 13px", borderRadius: 999,
              background: demoLeft === 0 ? "rgba(167,139,250,0.2)" : "#fff",
              border: `1px solid ${demoLeft === 0 ? "rgba(167,139,250,0.6)" : L.hairline}`,
              fontFamily: T.display, fontSize: 12.5, letterSpacing: "0.04em",
              color: demoLeft === 0 ? "#6d28d9" : "#22104f",
            }}
          >
            🎮 {demoLeft > 0 ? `DEMO · ${demoLeft} of ${DEMO_MATCH_LIMIT}` : "DEMO OVER"}
          </span>
        ) : remaining !== null && (
          <span
            style={{
              display: "inline-flex", alignItems: "center", gap: 5,
              padding: "6px 13px", borderRadius: 999,
              background: remaining === 0 ? "rgba(239,68,68,0.18)" : "#fff",
              border: `1px solid ${remaining === 0 ? "rgba(239,68,68,0.6)" : remaining <= 2 ? "rgba(251,191,36,0.55)" : L.hairline}`,
              fontFamily: T.display, fontSize: 12.5, letterSpacing: "0.04em",
              color: remaining === 0 ? "#b91c1c" : remaining <= 2 ? "#864100" : "#22104f",
            }}
          >
            🎟 {remaining === 0 ? "NO MATCHES" : remaining}
          </span>
        )}
        <Link href="/games/challenge-ai/leaderboard" style={{ textDecoration: "none" }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "6px 12px", borderRadius: 999, background: "#fff", border: `1px solid ${myRank === 1 ? "rgba(251,191,36,0.5)" : L.hairline}`, fontFamily: T.body, fontSize: 11, fontWeight: 800, color: L.inkDim, cursor: "pointer" }}>
            🏆 {myRank ? (myRank === 1 ? <span style={{ color: RIM }}>#1 · {myPts} pts</span> : `#${myRank} · ${myPts} pts`) : leader ? `${leader.wallet.slice(0, 4)}… leads` : "Weekly ladder"}
            <span style={{ color: L.inkSoft }}>›</span>
          </span>
        </Link>
      </div>

      {/* THE STAGE · MARKOV owns the center */}
      <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", position: "relative", zIndex: 1, padding: "10px 0 0" }}>
        {/* speech bubble */}
        <div
          key={tauntIdx}
          style={{
            maxWidth: 270,
            background: "#ffffff",
            border: "1px solid rgba(251,191,36,0.4)",
            borderRadius: 14,
            padding: "9px 14px",
            fontFamily: T.body,
            fontSize: 12.5,
            fontStyle: "italic",
            color: "#22104f",
            textAlign: "center",
            animation: "bubblePop 0.4s cubic-bezier(0.22,1.4,0.36,1) both",
            position: "relative",
            marginBottom: 6,
          }}
        >
          “{TAUNTS[tauntIdx % TAUNTS.length]}”
          <span style={{ position: "absolute", bottom: -7, left: "50%", transform: "translateX(-50%) rotate(45deg)", width: 12, height: 12, background: "#ffffff", borderRight: "1px solid rgba(251,191,36,0.4)", borderBottom: "1px solid rgba(251,191,36,0.4)" }} />
        </div>

        <div style={{
          width:"100%", position:"relative", overflow:"hidden", borderRadius:24, marginTop:8,
          background:"linear-gradient(115deg,#0a3f8baa,transparent 50%,#a73b1655),url(/games/challenge-arena.webp) center 62% / cover",
          boxShadow:"0 5px 0 #261358", aspectRatio:"1.67", maxHeight:270,
        }}>
          <img src={aiMode && agent ? "/games/challenge-ai-v2/ai-bot-easy.png" : PLAYER_ART}
            alt={aiMode && agent ? agent.displayName : "Your fighter"}
            style={{ position:"absolute", width:"64%", height:"108%", objectFit:"contain", bottom:"-6%", left:"-8%",
              filter:aiMode && agent ? `hue-rotate(${lobbyAgentHue(agent.agentAddress)}deg)` : "drop-shadow(0 0 12px #46adff66)" }} />
          <img src={MARKOV_ART} alt="MARKOV" style={{position:"absolute", width:"64%", height:"108%", objectFit:"contain", bottom:"-6%", right:"-8%", filter:"drop-shadow(0 0 12px #f59e0b55)"}} />
          <div style={{position:"absolute",inset:0,display:"grid",placeItems:"center",color:"#fff",fontFamily:T.display,fontSize:36,transform:"skewX(-10deg)",textShadow:"0 3px 0 #492886,0 0 15px #490760"}}>VS</div>
          <div style={{position:"absolute",bottom:0,left:0,right:0,display:"flex",justifyContent:"space-around",background:"linear-gradient(transparent,#080326 85%)",color:"white",padding:"26px 0 10px",fontFamily:T.display,letterSpacing:1}}>
            <span>{aiMode ? "YOUR AI" : "YOU"}</span><span style={{color:"#ffdb68"}}>MARKOV</span>
          </div>
        </div>
        <div style={{fontFamily:T.body,fontSize:13,color:L.inkDim,fontWeight:700,marginTop:18,textAlign:"center"}}>
          Rock, paper, scissors · First to 3 wins
        </div>
      </div>

      {error && (
        <div style={{ background: "rgba(239,68,68,0.12)", border: "1px solid rgba(239,68,68,0.4)", borderRadius: 12, padding: "9px 14px", fontFamily: T.body, fontSize: 12, color: "#be123c", textAlign: "center", position: "relative", zIndex: 2, marginBottom: 8 }}>
          {error}
        </div>
      )}

      {/* thumb zone · one giant action */}
      <div style={{ position: "relative", zIndex: 2, paddingTop: 8 }}>
        {refillOffer ? (
          <div style={{ textAlign: "center" }}>
            <div style={{ fontFamily: T.display, fontSize: 14, color: RIM, letterSpacing: "0.03em" }}>OUT OF MATCHES FOR TODAY</div>
            <div style={{ fontFamily: T.body, fontSize: 11.5, color: L.inkDim, fontWeight: 700, margin: "5px 0 8px" }}>
              🎟 0 left → pay {refillPriceGs} G$ → play {refillOffer.grants} more right now
            </div>
            <div
              role="button"
              onClick={buying ? undefined : onBuyRefill}
              style={{ cursor: buying ? "wait" : "pointer", userSelect: "none", borderRadius: 18, background: "#052e16", paddingBottom: 6, boxShadow: "0 12px 26px -6px rgba(34,197,94,0.6), inset 0 -3px 8px rgba(0,0,0,0.4)" }}
            >
              <div style={{ borderRadius: "16px 16px 12px 12px", background: buying ? "rgba(34,197,94,0.45)" : "linear-gradient(160deg, #6ee76e 0%, #22c55e 50%, #15803d 100%)", padding: "16px 20px", position: "relative", overflow: "hidden", border: "2px solid rgba(76,29,149,0.16)", boxShadow: "inset 0 8px 18px rgba(255,255,255,0.6), inset 0 -4px 10px rgba(0,0,0,0.25)", textAlign: "center" }}>
                <div style={{ position: "absolute", top: 2, left: "4%", right: "4%", height: "48%", background: "linear-gradient(180deg, rgba(255,255,255,0.65) 0%, transparent 100%)", borderRadius: "14px 14px 60px 60px", pointerEvents: "none" }} />
                <span style={{ position: "relative", zIndex: 1, fontFamily: T.display, fontSize: 16, color: "#22104f", letterSpacing: "0.04em" }}>
                  {buying ? "CONFIRMING ON CELO…" : `🎟 +${refillOffer.grants} MATCHES · ${refillPriceGs} G$`}
                </span>
              </div>
            </div>
            <div style={{ fontFamily: T.body, fontSize: 10.5, color: L.inkSoft, marginTop: 7 }}>
              Resets daily · G$ feeds the prize pool
            </div>
          </div>
        ) : isGuest && demoLeft === 0 ? (
          embedded ? (
            /* Inside a Vatar world · sign-in can't be framed (Google blocks it),
               so the player buys a Continue through Vatar to keep going. The
               purchase is verified + recorded server-side against the
               authenticated Vatar player; the matches credit in-session. */
            <div style={{ textAlign: "center" }}>
              <div style={{ fontFamily: T.display, fontSize: 14, color: "#c4b5fd", letterSpacing: "0.03em" }}>DEMO OVER</div>
              <div style={{ fontFamily: T.body, fontSize: 11.5, color: T.inkDim, fontWeight: 700, margin: "5px 0 8px" }}>
                MARKOV has your number · grab {CONTINUE_MATCHES} more and break the read
              </div>
              <div
                role="button"
                onClick={buyingContinue ? undefined : onBuyContinue}
                style={{ cursor: buyingContinue ? "wait" : "pointer", userSelect: "none", borderRadius: 18, background: "#2e1065", paddingBottom: 6, boxShadow: "0 12px 26px -6px rgba(167,139,250,0.6), inset 0 -3px 8px rgba(0,0,0,0.4)" }}
              >
                <div style={{ borderRadius: "16px 16px 12px 12px", background: buyingContinue ? "rgba(167,139,250,0.45)" : "linear-gradient(160deg, #d6c8ff 0%, #a78bfa 50%, #6d28d9 100%)", padding: "16px 20px", position: "relative", overflow: "hidden", border: "2px solid rgba(255,255,255,0.4)", boxShadow: "inset 0 8px 18px rgba(255,255,255,0.6), inset 0 -4px 10px rgba(0,0,0,0.25)", textAlign: "center" }}>
                  <div style={{ position: "absolute", top: 2, left: "4%", right: "4%", height: "48%", background: "linear-gradient(180deg, rgba(255,255,255,0.65) 0%, transparent 100%)", borderRadius: "14px 14px 60px 60px", pointerEvents: "none" }} />
                  <span style={{ position: "relative", zIndex: 1, fontFamily: T.display, fontSize: 17, color: "#12043a", letterSpacing: "0.04em" }}>
                    {buyingContinue ? "OPENING PAY SHEET…" : `🎮 CONTINUE · +${CONTINUE_MATCHES} MATCHES`}
                  </span>
                </div>
              </div>
              <div style={{ textAlign: "center", marginTop: 7, fontFamily: T.body, fontSize: 10.5, color: T.inkSoft }}>
                Paid in Vatar · practice matches, never ranked
              </div>
            </div>
          ) : (
            /* Standalone site · demo spent, this is the ask. Ranked play, a
               provable match, the ladder and G$ all live behind sign-in. */
            <Link href="/home?signin=1" style={{ textDecoration: "none" }}>
              <div style={{ cursor: "pointer", userSelect: "none", borderRadius: 18, background: "#2e1065", paddingBottom: 6, boxShadow: "0 12px 26px -6px rgba(167,139,250,0.6), inset 0 -3px 8px rgba(0,0,0,0.4)" }}>
                <div style={{ borderRadius: "16px 16px 12px 12px", background: "linear-gradient(160deg, #d6c8ff 0%, #a78bfa 50%, #6d28d9 100%)", padding: "18px 20px", position: "relative", overflow: "hidden", border: "2px solid rgba(255,255,255,0.4)", boxShadow: "inset 0 8px 18px rgba(255,255,255,0.6), inset 0 -4px 10px rgba(0,0,0,0.25)", textAlign: "center" }}>
                  <div style={{ position: "absolute", top: 2, left: "4%", right: "4%", height: "48%", background: "linear-gradient(180deg, rgba(255,255,255,0.65) 0%, transparent 100%)", borderRadius: "14px 14px 60px 60px", pointerEvents: "none" }} />
                  <span style={{ position: "relative", zIndex: 1, fontFamily: T.display, fontSize: 18, color: "#12043a", letterSpacing: "0.04em" }}>
                    SIGN IN TO KEEP PLAYING
                  </span>
                </div>
              </div>
              <div style={{ textAlign: "center", marginTop: 8, fontFamily: T.body, fontSize: 10.5, color: L.inkSoft, fontWeight: 700 }}>
                That was the demo · sign in for ranked matches, the ladder, and G$
              </div>
            </Link>
          )
        ) : (
          <>
            {/* WHO FIGHTS · segmented switch, one lobby, instant flip. The
                scene + CTA adapt in place — no second screen (segmented
                control = same context, all options visible). */}
            {showAgentOption && (
              <div style={{ display: "flex", justifyContent: "center", marginBottom: 10 }}>
                <div style={{ display: "inline-flex", gap: 4, padding: 4, borderRadius: 999, background: "#fff", border: `1px solid ${L.hairline}` }}>
                  {([
                    { id: "you" as const, label: "🎮 YOU", on: "#22c55e", ink: "#fff" },
                    { id: "ai" as const, label: "🤖 YOUR AI", on: "#22d3ee", ink: "#062c38" },
                  ]).map((opt) => {
                    const active = mode === opt.id;
                    return (
                      <button key={opt.id} onClick={() => pickMode(opt.id)} style={{
                        padding: "11px 18px", borderRadius: 999, cursor: "pointer", // ≥44px touch height
                        minHeight: 40,
                        background: active ? opt.on : "transparent", border: "none",
                        // inkDim, not inkSoft: an unselected mode must read as
                        // tappable, never disabled.
                        color: active ? opt.ink : L.inkDim,
                        fontFamily: T.body, fontSize: 11.5, fontWeight: 800, letterSpacing: "0.06em",
                        boxShadow: active ? `0 6px 14px -4px ${opt.on}aa, inset 0 1px 0 rgba(255,255,255,0.3)` : "none",
                        transition: "background 0.15s, color 0.15s",
                        position: "relative",
                      }}>
                        {opt.label}
                        {/* novelty signpost · gold pulse until first visit, then gone forever */}
                        {opt.id === "ai" && !seenAiMode && (
                          <span style={{ position: "absolute", top: -8, right: -6, background: "#fbbf24", color: "#3b2004", fontFamily: T.body, fontSize: 8, fontWeight: 900, letterSpacing: "0.1em", borderRadius: 999, padding: "2px 7px", boxShadow: "0 3px 8px rgba(76,29,149,0.22)", animation: "glowPulse 2s ease-in-out infinite" }}>
                            NEW
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* AI mode loadout · ONE summary pill: current strategy as the
                tap-to-edit entry point (Android settings pattern). The editor
                lives in the settings subscreen, not in the lobby. */}
            {aiMode && agent && (
              <div style={{ display: "flex", justifyContent: "center", marginBottom: 10 }}>
                <button
                  onClick={onAgentSettings}
                  style={{ display: "inline-flex", alignItems: "center", gap: 7, padding: "9px 15px", minHeight: 38, borderRadius: 999, cursor: "pointer", background: "#fff", border: `1px solid ${L.hairline}`, fontFamily: T.body, transition: "background 0.15s" }}
                >
                  <span style={{ fontSize: 12 }}>⚙️</span>
                  <span style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: "0.06em", color: L.inkSoft }}>GAME PLAN</span>
                  <span style={{ fontSize: 11.5, fontWeight: 800, color: "#0e7490" }}>
                    {agentStrategy ? ({ random: "🎲 Random", counter: "🧠 Counter", sequence: "🔁 Sequence", fixed: "📌 Fixed" } as Record<string, string>)[agentStrategy] ?? agentStrategy : "…"}
                  </span>
                  <span style={{ color: L.inkSoft, fontSize: 12 }}>›</span>
                </button>
              </div>
            )}

            {/* ONE CTA · adapts to the mode. YOU = green fight; YOUR AI = cyan
                send-in (or deploy when no agent exists yet). */}
            {aiMode ? (() => {
              // The lobby button IS the launch: it shows signing/waking/starting
              // in place, the cap state routes to settings, no agent routes to
              // deploy. You only leave the lobby when the match is real.
              const busyAi = agentLaunchPhase !== "idle";
              const capped = !!agent?.dailyCapReached;
              const checking = !agent && !agentKnownAbsent; // lookup still in flight · never pitch deploy yet
              const unverified = !!agent && agent.verified === false;
              const label = checking ? "CHECKING YOUR AGENT…"
                : !agent ? "🤖 DEPLOY YOUR AGENT"
                : unverified ? "✅ VERIFY YOUR AGENT"
                : agentLaunchPhase === "signing" ? "CONFIRM IN YOUR WALLET…"
                : agentLaunchPhase === "waking" ? "WAKING YOUR AGENT…"
                : agentLaunchPhase === "starting" ? "SENDING AGENT IN…"
                : capped ? "⚙️ RAISE DAILY CAP"
                : `⚔️ SEND ${(agent.displayName || "YOUR AI").toUpperCase()} IN`;
              const sub = checking ? "" : !agent ? "ONE-TIME SETUP ON GOODAGENTS"
                : unverified ? "ONE FACE CHECK · THEN IT CAN FIGHT"
                : capped && !busyAi ? `${agent.matchesToday ?? ""}/${agent.dailyMatchCap ?? ""} MATCHES TODAY · RESETS DAILY`
                : "IT FIGHTS · YOU WATCH LIVE";
              return (
                <div
                  role="button"
                  onClick={busyAi || checking ? undefined : !agent || unverified ? onDeploy : capped ? onAgentSettings : onAgent}
                  style={{ cursor: busyAi || checking ? "wait" : "pointer", userSelect: "none", borderRadius: 18, background: "#083344", paddingBottom: 6, boxShadow: "0 12px 26px -6px rgba(34,211,238,0.6), inset 0 -3px 8px rgba(0,0,0,0.4)", transition: "transform 0.15s cubic-bezier(0.34,1.56,0.64,1)" }}
                  onMouseDown={(e) => { if (!busyAi) (e.currentTarget as HTMLDivElement).style.transform = "scale(0.97) translateY(3px)"; }}
                  onMouseUp={(e) => { (e.currentTarget as HTMLDivElement).style.transform = "scale(1)"; }}
                  onMouseLeave={(e) => { (e.currentTarget as HTMLDivElement).style.transform = "scale(1)"; }}
                >
                  <div style={{ borderRadius: "16px 16px 12px 12px", minHeight: 66, boxSizing: "border-box", background: busyAi ? "rgba(34,211,238,0.4)" : "linear-gradient(160deg, #a5f3fc 0%, #22d3ee 55%, #0e7490 100%)", padding: "13px 20px 11px", position: "relative", overflow: "hidden", border: "2px solid rgba(76,29,149,0.16)", boxShadow: "inset 0 8px 18px rgba(255,255,255,0.55), inset 0 -4px 10px rgba(0,0,0,0.25)", textAlign: "center", display: "flex", alignItems: "center", justifyContent: "center" }}>
                    <div style={{ position: "absolute", top: 2, left: "4%", right: "4%", height: "48%", background: "linear-gradient(180deg, rgba(255,255,255,0.6) 0%, transparent 100%)", borderRadius: "14px 14px 60px 60px", pointerEvents: "none" }} />
                    <div style={{ position: "relative", zIndex: 1 }}>
                      <div style={{ fontFamily: T.display, fontSize: busyAi || checking ? 15 : 18, color: "#062c38", letterSpacing: "0.04em" }}>
                        {label}
                      </div>
                      {!busyAi && sub && (
                        <div style={{ fontFamily: T.body, fontSize: 10, color: "#083344", fontWeight: 800, letterSpacing: "0.06em", marginTop: 2, opacity: 0.85, whiteSpace: "nowrap" }}>
                          {sub}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })() : (
              <div
                role="button"
                tabIndex={busy ? -1 : 0}
                aria-disabled={busy}
                onKeyDown={(e) => {
                  if (!busy && !e.repeat && (e.key === "Enter" || e.key === " ")) {
                    e.preventDefault();
                    onStart();
                  }
                }}
                onClick={busy ? undefined : onStart}
                style={{ cursor: busy ? "wait" : "pointer", userSelect: "none", borderRadius: 18, background: "#4c1d95", paddingBottom: 6, boxShadow: "0 16px 26px -12px rgba(76,29,149,0.9), inset 0 -3px 8px rgba(0,0,0,0.4)", transition: "transform 0.15s cubic-bezier(0.34,1.56,0.64,1)" }}
                onMouseDown={(e) => { if (!busy) (e.currentTarget as HTMLDivElement).style.transform = "scale(0.97) translateY(3px)"; }}
                onMouseUp={(e) => { (e.currentTarget as HTMLDivElement).style.transform = "scale(1)"; }}
                onMouseLeave={(e) => { (e.currentTarget as HTMLDivElement).style.transform = "scale(1)"; }}
              >
                <div style={{ borderRadius: "16px 16px 12px 12px", minHeight: 66, boxSizing: "border-box", background: busy ? "#a78bfa" : "linear-gradient(180deg, #7c3aed, #6d28d9)", padding: "13px 20px 11px", position: "relative", overflow: "hidden", border: "none", boxShadow: "none", textAlign: "center", display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <div style={{ position: "absolute", top: 2, left: "4%", right: "4%", height: "48%", background: "linear-gradient(180deg, rgba(255,255,255,0.16) 0%, transparent 100%)", borderRadius: "14px 14px 60px 60px", pointerEvents: "none" }} />
                  <div style={{ position: "absolute", top: 7, left: 14, width: 28, height: 10, background: "rgba(255,255,255,0.25)", borderRadius: "50%", filter: "blur(2px)", transform: "rotate(-14deg)", pointerEvents: "none" }} />
                  <div style={{ position: "relative", zIndex: 1 }}>
                    <div style={{ fontFamily: T.display, fontSize: 21, color: "#fff", letterSpacing: "0.05em" }}>
                      {busy ? "Summoning MARKOV…" : "Fight"}
                    </div>
                    {!busy && (
                      <div style={{ fontFamily: T.body, fontSize: 11, color: "rgba(255,255,255,0.9)", fontWeight: 800, letterSpacing: "0.08em", marginTop: 2, whiteSpace: "nowrap" }}>
                        You throw the moves
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            <div style={{ display: "flex", justifyContent: "center", gap: 14, marginTop: 8, fontFamily: T.body, fontSize: 10.5, color: L.inkSoft, fontWeight: 700 }}>
              <span>{isGuest ? "Practice match · No ranking" : aiMode ? "Live AI match" : "Provably fair"}</span>
            </div>
            {/* Play a friend for a stake, in this game. */}
          </>
        )}
      </div>
    </div>
  );
}

// ═══ VS sting ═════════════════════════════════════════════════════════════════
function VsSting({ pet }: { pet: PetStage }) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 18,
        minHeight: 380,
        animation: "arenaFadeIn 0.3s ease",
      }}
    >
      <div style={{ textAlign: "center", animation: "slamL 0.5s cubic-bezier(0.22,1.4,0.36,1) both" }}>
        <img src={PLAYER_ART} alt="Your fighter" style={{ width: "min(30vw, 130px)", height: "min(30vw, 130px)", objectFit: "contain", filter: `drop-shadow(0 0 24px ${pet.color}88)` }} />
        <div style={{ fontWeight: 800, fontSize: 14, marginTop: 6 }}>YOU</div>
      </div>
      <div
        style={{
          fontSize: 48,
          fontWeight: 900,
          color: RIM,
          textShadow: `0 0 30px ${RIM}aa`,
          animation: "vsPop 0.6s 0.45s cubic-bezier(0.22,1.6,0.36,1) both",
        }}
      >
        VS
      </div>
      <div style={{ textAlign: "center", animation: "slamR 0.5s cubic-bezier(0.22,1.4,0.36,1) both" }}>
        <img src={MARKOV_ART} alt="MARKOV" style={{ width: "min(30vw, 130px)", height: "min(30vw, 130px)", objectFit: "contain", filter: `drop-shadow(0 0 24px ${RIM}88)` }} />
        <div style={{ fontWeight: 800, fontSize: 14, marginTop: 6 }}>MARKOV</div>
      </div>
    </div>
  );
}

// ═══ Match stage ══════════════════════════════════════════════════════════════
// If WebGL is missing or the 3D scene throws, fall back to the 2D fighters.
class FightGuard extends Component<{ onFail: () => void; children: ReactNode }, { dead: boolean }> {
  state = { dead: false };
  static getDerivedStateFromError() { return { dead: true }; }
  componentDidCatch() { this.props.onFail(); }
  render() { return this.state.dead ? null : this.props.children; }
}

function MatchStage({
  onStageReady, pet, score, roundNum, beat, chantIdx, lastRound, matchStreak, onThrow,
}: {
  pet: PetStage;
  score: { player: number; ai: number; ties: number };
  roundNum: number;
  beat: RoundBeat;
  chantIdx: number;
  lastRound: RoundResult | null;
  matchStreak: number;
  onStageReady: () => void;
  onThrow: (m: number) => void;
}) {
  const armed = beat === "armed";
  const [canRender, setCanRender] = useState(true);
  const [ready, setReady] = useState(false);
  const showRing = useCallback(() => setReady(true), []);
  const fight3d = canRender && ready;
  useEffect(() => {
    if (ready || !canRender) {
      onStageReady();
      return;
    }
    // Settle on one stage for the match, even if a slow request finishes later.
    const timeout = window.setTimeout(() => setCanRender(false), 12000);
    return () => window.clearTimeout(timeout);
  }, [canRender, ready, onStageReady]);
  const contact = lastRound ? contactMs(lastRound.playerMove, lastRound.aiMove, lastRound.result) : 0;
  useEffect(() => {
    if (!armed) return;
    const key = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.target instanceof HTMLInputElement) return;
      if (["1","2","3"].includes(e.key)) onThrow(Number(e.key) - 1);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [armed, onThrow]);
  const impact = beat === "impact" && lastRound;
  const playerWonRound = impact && lastRound!.result === "win";
  const aiWonRound = impact && lastRound!.result === "loss";
  // Read meter + sudden death derive from the latest server response.
  const readLevel = lastRound?.readLevel ?? 8;
  const sudden = !!lastRound?.suddenDeath && !lastRound?.final && beat !== "impact";
  const hint = !impact ? lastRound?.mindGame?.text : null;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12, animation: impact && !fight3d ? `screenShake 0.35s ${contact}ms ease` : undefined }}>
      {/* impact flash overlay */}
      {impact && !fight3d && (
        <div
          aria-hidden
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 40,
            pointerEvents: "none",
            background:
              lastRound!.result === "win"
                ? "radial-gradient(circle, rgba(134,239,172,0.55), transparent 65%)"
                : lastRound!.result === "loss"
                  ? "radial-gradient(circle, rgba(252,165,165,0.5), transparent 65%)"
                  : "radial-gradient(circle, rgba(255,255,255,0.5), transparent 65%)",
            animation: `impactFlash 0.5s ${contact}ms ease-out`,
          }}
        />
      )}

      {/* score pips */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <ScorePips label="YOU" color={pet.color} count={score.player} align="left" />
        <div style={{ fontSize: 12, fontWeight: 800, color: sudden ? "#fca5a5" : "rgba(226,220,255,0.9)", letterSpacing: "0.1em", textShadow: sudden ? "0 0 14px #ef4444" : undefined }}>
          {sudden ? "FINAL ROUND" : `ROUND ${Math.min(roundNum, 9)}`}
        </div>
        <ScorePips label="MARKOV" color={RIM} count={score.ai} align="right" />
      </div>

      {/* MARKOV's read meter — the model's grip on you, visible */}
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <span style={{ fontSize: 9.5, fontWeight: 800, letterSpacing: "0.12em", color: readLevel >= 60 ? "#fca5a5" : "#ddd0ff", whiteSpace: "nowrap" }}>
          🧠 MARKOV’S READ
        </span>
        <div style={{ flex: 1, height: 8, borderRadius: 999, background: "rgba(255,255,255,0.08)", overflow: "hidden" }}>
          <div
            style={{
              height: "100%",
              width: `${readLevel}%`,
              borderRadius: 999,
              background: readLevel >= 60
                ? "linear-gradient(90deg, #f59e0b, #ef4444)"
                : `linear-gradient(90deg, ${RIM}, #f59e0b)`,
              boxShadow: readLevel >= 60 ? "0 0 12px rgba(239,68,68,0.7)" : `0 0 8px ${RIM}66`,
              transition: "width 0.8s cubic-bezier(0.22,1,0.36,1)",
              animation: readLevel >= 75 ? "readPulse 1.1s ease-in-out infinite" : undefined,
            }}
          />
        </div>
        <span style={{ fontSize: 10.5, fontWeight: 900, color: readLevel >= 60 ? "#fca5a5" : "rgba(226,220,255,0.9)", width: 34, textAlign: "right" }}>
          {readLevel}%
        </span>
      </div>

      {/* THE STAGE — combatants always present */}
      <div
        style={{
          position: "relative",
          // The stage is a painted night arena now, and taller: it used to be a
          // small dark box with half the screen empty beneath it.
          minHeight: "clamp(244px, min(48dvh, 113vw), 460px)",
          borderRadius: 22,
          background: "linear-gradient(180deg, rgba(8,2,32,0.5) 0%, rgba(8,2,32,0.15) 45%, rgba(10,4,34,0.55) 100%), url(/games/challenge-arena.webp) center 72% / cover no-repeat, #0a0424",
          border: `1px solid ${sudden ? "rgba(239,68,68,0.45)" : "rgba(255,255,255,0.1)"}`,
          overflow: "hidden",
          display: "flex",
          flexDirection: "column",
          justifyContent: "flex-end",
          animation: sudden ? "dangerPulse 1.4s ease-in-out infinite" : undefined,
        }}
      >
        {/* The floor: a grid of light lying flat and running away from you, so the
            two fighters stand ON something with depth, not against a flat wall. */}
        <div aria-hidden style={{ display: fight3d ? "none" : "block", position: "absolute", left: "-20%", right: "-20%", bottom: 0, height: "46%", perspective: "260px", perspectiveOrigin: "50% 0%", pointerEvents: "none", zIndex: 1 }}>
          <div style={{
            position: "absolute", inset: 0, transform: "rotateX(66deg)", transformOrigin: "50% 100%",
            backgroundImage: `repeating-linear-gradient(90deg, ${sudden ? "rgba(248,113,113,0.5)" : "rgba(192,132,252,0.42)"} 0 1.5px, transparent 1.5px 44px), repeating-linear-gradient(0deg, ${sudden ? "rgba(248,113,113,0.42)" : "rgba(192,132,252,0.34)"} 0 1.5px, transparent 1.5px 44px)`,
            WebkitMaskImage: "linear-gradient(to top, #000 0%, #000 45%, transparent 100%)",
            maskImage: "linear-gradient(to top, #000 0%, #000 45%, transparent 100%)",
          }} />
        </div>

        {/* arena floor glow */}
        <div aria-hidden style={{ position: "absolute", left: "10%", right: "10%", bottom: 18, height: 26, borderRadius: "50%", background: "radial-gradient(ellipse, rgba(167,139,250,0.28), transparent 70%)", filter: "blur(4px)" }} />

        {/* round banner sweep */}
        {beat === "banner" && (
          <div
            style={{
              position: "absolute",
              top: "42%",
              left: 0,
              right: 0,
              textAlign: "center",
              zIndex: 5,
              animation: `bannerSweep ${BANNER_MS}ms cubic-bezier(0.4,0,0.2,1) both`,
            }}
          >
            <span
              style={{
                display: "inline-block",
                background: sudden
                  ? "linear-gradient(90deg, transparent, rgba(239,68,68,0.25) 20%, rgba(239,68,68,0.45) 50%, rgba(239,68,68,0.25) 80%, transparent)"
                  : `linear-gradient(90deg, transparent, ${RIM}33 20%, ${RIM}55 50%, ${RIM}33 80%, transparent)`,
                padding: "10px 46px",
                fontSize: 26,
                fontWeight: 900,
                letterSpacing: "0.18em",
                color: "#fff",
                textShadow: sudden ? "0 0 26px #ef4444" : `0 0 24px ${RIM}`,
              }}
            >
              {sudden ? "⚔️ FINAL ROUND ⚔️" : `ROUND ${roundNum}`}
            </span>
          </div>
        )}

        {/* The fight itself, in 3D: two fighters on the platform acting out each
            round. The server still decides the round; this only shows it. If the
            3D scene cannot start on this device the 2D fighters below take over. */}
        {canRender && (
          <FightGuard onFail={() => setCanRender(false)}>
            <div aria-hidden style={{ position: "absolute", inset: 0, zIndex: 1, opacity: fight3d ? 1 : 0 }}>
              <FightStage3D
                onReady={showRing}
                beat={beat}
                result={impact ? lastRound!.result : null}
                playerMove={lastRound ? lastRound.playerMove : null}
                aiMove={lastRound ? lastRound.aiMove : null}
                moveArt={MOVES.map((m) => m.art)}
                matchOver={lastRound?.final ? (lastRound.final.outcome === "player_won" ? "win" : lastRound.final.outcome === "ai_won" ? "loss" : null) : null}
                playerColor={pet.color}
                danger={sudden}
              />
            </div>
          </FightGuard>
        )}

        {fight3d && beat !== "banner" && (
          <div aria-live="polite" style={{ position:"absolute", top:12, left:8, right:8, textAlign:"center", zIndex:3, pointerEvents:"none" }}>
            <div key={beat + chantIdx} style={{ display:"inline-block", padding:"6px 14px", borderRadius:16, background:"#0c062be6", color:impact ? playerWonRound ? "#86efac" : aiWonRound ? "#ffaaaa" : "#ddd6fe" : "#fff", fontWeight:900, letterSpacing:1, fontSize:14, animation:impact ? `resultPunch .28s ${contact}ms both` : "chantPop .23s both" }}>
              {armed ? sudden ? "SUDDEN DEATH" : "PICK YOUR MOVE" : !impact ? CHANT[chantIdx] : playerWonRound ? "ROUND WON" : aiWonRound ? "MARKOV SCORES" : "DRAW"}
            </div>
            {impact && <div style={{marginTop:4, fontSize:12, color:"white",fontWeight:700,textShadow:"0 1px 4px black",animation:`linePop .25s ${contact}ms both`}}>
              You · {MOVES[lastRound.playerMove].name} &nbsp; / &nbsp; {MOVES[lastRound.aiMove].name} · MARKOV
            </div>}
          </div>
        )}
        {fight3d && (impact || (armed && hint)) && (
          <div style={{position:"absolute", bottom:8, zIndex:3, left:"5%", right:"5%", textAlign:"center", color:RIM,fontSize:13, background:"#090622e6",borderRadius:14,padding:"6px 10px",animation:impact ? `linePop .25s ${contact+150}ms both` : undefined}}>
            {impact && lastRound.called && !/^called it/i.test(lastRound.markovLine) ? "CALLED IT · " : ""}{impact ? lastRound.markovLine : hint}
          </div>
        )}
        {/* combatants — corners, watching the fight */}
        <div style={{ display: fight3d ? "none" : "flex", alignItems: "flex-end", justifyContent: "space-between", padding: "14px 20px 22px", position: "relative", zIndex: 2 }}>
          <div style={{ textAlign: "center", width: 124, position: "relative" }}>
            <div aria-hidden style={{ display: fight3d ? "none" : "block", position: "absolute", left: "50%", bottom: 12, width: 118, height: 30, marginLeft: -59, borderRadius: "50%", background: `radial-gradient(ellipse, ${pet.color}99 0%, ${pet.color}33 45%, transparent 72%)`, boxShadow: `0 0 0 2px ${pet.color}66, 0 6px 0 rgba(0,0,0,0.45)` }} />
            <img
              src={PLAYER_ART}
              alt="you"
              style={{
                position: "relative",
                width: 112,
                height: 112,
                visibility: fight3d ? "hidden" : "visible", // the 3D fighter stands here instead
                filter: "drop-shadow(0 10px 10px rgba(0,0,0,0.55))",
                objectFit: "contain",
                animation: playerWonRound
                  ? "winnerBounce 0.7s cubic-bezier(0.22,1.4,0.36,1)"
                  : aiWonRound
                    ? "loserDim 0.5s ease both"
                    : "idleBob 2.6s ease-in-out infinite",
              }}
            />
            <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: "0.1em", color: "rgba(226,220,255,0.9)" }}>YOU</div>
          </div>

          {/* center: armed-state prompts only — the clash overlay owns shake/impact */}
          <div style={{ flex: 1, textAlign: "center", alignSelf: "center", minHeight: 90, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 8 }}>
            {armed && (
              <>
                <div style={{ fontSize: 14, fontWeight: 800, letterSpacing: "0.1em", color: sudden ? "#fca5a5" : "rgba(226,220,255,0.95)", animation: "chantPop 0.3s ease both" }}>
                  {sudden ? "NEXT ROUND DECIDES IT 💀" : "PICK YOUR THROW ⚡"}
                </div>
                {hint && (
                  <div
                    style={{
                      background: "rgba(0,0,0,0.55)",
                      border: "1px dashed rgba(251,191,36,0.5)",
                      borderRadius: 12,
                      padding: "6px 12px",
                      fontSize: 11.5,
                      fontStyle: "italic",
                      color: RIM,
                      maxWidth: 230,
                      animation: "linePop 0.35s 0.15s ease both",
                    }}
                  >
                    MARKOV: “{hint}” <span style={{ color: "rgba(220,210,255,0.45)", fontStyle: "normal" }}>· truth or bluff?</span>
                  </div>
                )}
                {matchStreak >= 2 && (
                  <div style={{ fontSize: 13, fontWeight: 900, color: "#fb923c", animation: "streakFlame 0.9s ease-in-out infinite" }}>
                    ⚡ {matchStreak} ROUND STREAK
                  </div>
                )}
              </>
            )}
          </div>

          <div style={{ textAlign: "center", width: 124, position: "relative" }}>
            <div aria-hidden style={{ display: fight3d ? "none" : "block", position: "absolute", left: "50%", bottom: 12, width: 118, height: 30, marginLeft: -59, borderRadius: "50%", background: "radial-gradient(ellipse, rgba(251,191,36,0.6) 0%, rgba(251,191,36,0.2) 45%, transparent 72%)", boxShadow: "0 0 0 2px rgba(251,191,36,0.45), 0 6px 0 rgba(0,0,0,0.45)" }} />
            <img
              src={MARKOV_ART}
              alt="MARKOV"
              style={{
                position: "relative",
                width: 112,
                height: 112,
                visibility: fight3d ? "hidden" : "visible", // the 3D fighter stands here instead
                filter: "drop-shadow(0 10px 10px rgba(0,0,0,0.55))",
                objectFit: "contain",
                animation: aiWonRound
                  ? "winnerBounce 0.7s cubic-bezier(0.22,1.4,0.36,1)"
                  : playerWonRound
                    ? "loserDim 0.5s ease both"
                    : "idleBobAlt 2.6s ease-in-out infinite",
              }}
            />
            <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: "0.1em", color: "rgba(226,220,255,0.9)" }}>MARKOV</div>
          </div>
        </div>

        {/* THE CLASH — Mortal Kombat center stage. Two big hands face off,
            pump in sync, then the thrown moves smash together mid-screen. */}
        {!fight3d && (beat === "shaking" || impact) && (
          <div
            style={{
              position: "absolute",
              inset: 0,
              zIndex: 3,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: 6,
              pointerEvents: "none",
            }}
          >
            {/* chant above the hands */}
            {beat === "shaking" && (
              <div
                key={chantIdx}
                style={{
                  fontSize: 26,
                  fontWeight: 900,
                  letterSpacing: "0.16em",
                  color: chantIdx === 2 ? RIM : "rgba(237,233,254,0.95)",
                  textShadow: chantIdx === 2 ? `0 0 24px ${RIM}` : "0 2px 8px rgba(0,0,0,0.6)",
                  animation: "chantPop 0.3s cubic-bezier(0.22,1.5,0.36,1) both",
                }}
              >
                {CHANT[chantIdx]}
              </div>
            )}
            {impact && lastRound!.called && (
              <div
                style={{
                  border: "3px solid #ef4444",
                  color: "#fca5a5",
                  borderRadius: 8,
                  padding: "3px 12px",
                  fontSize: 13,
                  fontWeight: 900,
                  letterSpacing: "0.14em",
                  background: "rgba(239,68,68,0.2)",
                  textShadow: "0 0 12px #ef4444",
                  animation: "stampSlam 0.45s 0.2s cubic-bezier(0.22,1.3,0.36,1) both",
                }}
              >
                CALLED IT
              </div>
            )}

            {/* the hands / the clash */}
            <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: impact ? 4 : 26, position: "relative" }}>
              {impact && (
                <div
                  aria-hidden
                  style={{
                    position: "absolute",
                    left: "50%",
                    top: "50%",
                    width: 90,
                    height: 90,
                    marginLeft: -45,
                    marginTop: -45,
                    borderRadius: "50%",
                    background: `radial-gradient(circle, rgba(255,255,255,0.9) 0%, ${RIM}66 40%, transparent 70%)`,
                    animation: `clashBurst 0.5s ${contact}ms ease-out both`,
                  }}
                />
              )}
              {beat === "shaking" ? (
                <>
                  <div style={{ animation: "handEnterL 0.25s ease-out both" }}>
                    <img src={FIST_ART} alt="" style={{ height: 110, display: "block", animation: "handPumpL 0.35s 0.25s ease-in-out infinite", willChange: "transform", transform: "translateZ(0)" }} />
                  </div>
                  <div style={{ animation: "handEnterR 0.25s ease-out both" }}>
                    <img src={FIST_ART} alt="" style={{ height: 110, display: "block", transform: "scaleX(-1) translateZ(0)", animation: "handPumpR 0.35s 0.25s ease-in-out infinite", willChange: "transform" }} />
                  </div>
                </>
              ) : (
                <>

                  <img src={MOVES[lastRound!.playerMove]!.art} alt={MOVES[lastRound!.playerMove]!.name} style={{ height: 118, filter: "drop-shadow(0 8px 20px rgba(0,0,0,0.65))", animation: "clashL 0.5s cubic-bezier(0.22,1.2,0.36,1) both" }} />
                  <img src={MOVES[lastRound!.aiMove]!.art} alt={MOVES[lastRound!.aiMove]!.name} style={{ height: 118, filter: "drop-shadow(0 8px 20px rgba(0,0,0,0.65))", animation: "clashR 0.5s cubic-bezier(0.22,1.2,0.36,1) both" }} />
                </>
              )}
            </div>

            {impact && (
              <>
                <div
                  style={{
                    fontSize: 25,
                    fontWeight: 900,
                    letterSpacing: "0.06em",
                    color: lastRound!.result === "win" ? "#86efac" : lastRound!.result === "loss" ? "#fca5a5" : "#c4b5fd",
                    textShadow: "0 0 22px currentColor, 0 2px 8px rgba(0,0,0,0.7)",
                    animation: `resultPunch 0.5s ${contact}ms cubic-bezier(0.22,1.4,0.36,1) both`,
                  }}
                >
                  {lastRound!.result === "win" ? "YOU TAKE IT!" : lastRound!.result === "loss" ? "MARKOV TAKES IT" : "TIE"}
                </div>
                <div
                  style={{
                    background: "rgba(0,0,0,0.65)",
                    border: "1px solid rgba(251,191,36,0.35)",
                    borderRadius: 12,
                    padding: "7px 13px",
                    fontSize: 12,
                    fontStyle: "italic",
                    color: "rgba(240,230,255,0.92)",
                    maxWidth: 250,
                    animation: `linePop 0.35s ${contact+150}ms ease both`,
                  }}
                >
                  “{lastRound!.markovLine}”
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* move buttons */}
      <div style={{ display: "flex", gap: 10 }}>
        {MOVES.map((m) => (
          <button
            key={m.id}
            aria-label={m.name}
            aria-keyshortcuts={String(m.id + 1)}
            onPointerCancel={(e) => { e.currentTarget.style.transform = ""; }}
            onClick={() => onThrow(m.id)}
            disabled={!armed}
            style={{
              flex: 1,
              // Thick arcade keys: a lit face on a dark wall, which sinks when pressed.
              background: armed ? "linear-gradient(180deg, #2b1f6b 0%, #170f45 100%)" : "rgba(30,20,60,0.55)",
              border: `1px solid ${armed ? "rgba(192,132,252,0.7)" : "rgba(255,255,255,0.06)"}`,
              boxShadow: armed ? "inset 0 2px 0 rgba(255,255,255,0.22), 0 7px 0 #0a0527, 0 14px 22px rgba(0,0,0,0.55)" : "0 3px 0 #0a0527",
              marginBottom: 7,
              borderRadius: 18,
              padding: "clamp(6px, 1.7dvh, 16px) 0 8px",
              cursor: armed ? "pointer" : "default",
              opacity: armed ? 1 : 0.5,
              transform: "scale(1)",
              transition: "transform 0.12s cubic-bezier(0.22,1.4,0.36,1), opacity 0.2s ease",
            }}
            onMouseDown={(e) => { if (armed) (e.currentTarget as HTMLButtonElement).style.transform = "translateY(6px) scale(0.98)"; }}
            onTouchStart={(e) => { if (armed) (e.currentTarget as HTMLButtonElement).style.transform = "translateY(6px) scale(0.98)"; }}
            onTouchEnd={(e) => { (e.currentTarget as HTMLButtonElement).style.transform = "scale(1)"; }}
            onMouseUp={(e) => { (e.currentTarget as HTMLButtonElement).style.transform = "scale(1)"; }}
            onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.transform = "scale(1)"; }}
          >
            <img src={m.art} alt={m.name} style={{ display:"block", margin:"0 auto", height: 52, filter: armed ? "drop-shadow(0 3px 8px rgba(0,0,0,0.5))" : "grayscale(0.5)" }} />
            <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: "0.1em", color: "rgba(226,220,255,0.95)", marginTop: 4 }}>
              {m.name}
            </div>
          </button>
        ))}
      </div>

      <div style={{ fontSize: 11, color: "rgba(226,220,255,0.85)", textAlign: "center" }}>
        First to 3 wins · Tap a move or press 1, 2, 3
      </div>
    </div>
  );
}

function ScorePips({ label, color, count, align }: { label: string; color: string; count: number; align: "left" | "right" }) {
  return (
    <div style={{ textAlign: align }}>
      <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: "0.1em", color: "rgba(226,220,255,0.85)", marginBottom: 4 }}>
        {label}
      </div>
      <div style={{ display: "flex", gap: 5, flexDirection: align === "right" ? "row-reverse" : "row" }}>
        {[0, 1, 2].map((i) => (
          <div
            key={`${i}-${i < count ? "on" : "off"}`}
            style={{
              width: 14,
              height: 14,
              borderRadius: 999,
              background: i < count ? color : "rgba(255,255,255,0.1)",
              boxShadow: i < count ? `0 0 10px ${color}88` : "none",
              animation: i === count - 1 ? "pipPop 0.45s cubic-bezier(0.22,1.5,0.36,1)" : undefined,
            }}
          />
        ))}
      </div>
    </div>
  );
}

// ═══ Result stage ═════════════════════════════════════════════════════════════
const CONFETTI_COLORS = ["#fbbf24", "#a78bfa", "#22c55e", "#38bdf8", "#fb7185", "#f59e0b"];

function Confetti() {
  // 26 deterministic pieces — indexes drive position/timing so SSR + client agree.
  return (
    <div aria-hidden style={{ position: "fixed", inset: 0, pointerEvents: "none", zIndex: 30, overflow: "hidden" }}>
      {Array.from({ length: 26 }, (_, i) => {
        const left = (i * 37) % 100;
        const delay = (i % 9) * 0.14;
        const dur = 2.4 + ((i * 13) % 10) / 6;
        const size = 7 + ((i * 7) % 8);
        return (
          <span
            key={i}
            style={{
              position: "absolute",
              top: 0,
              left: `${left}%`,
              width: size,
              height: size * 0.45,
              borderRadius: 2,
              background: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
              animation: `confettiFall ${dur}s ${delay}s linear both`,
            }}
          />
        );
      })}
    </div>
  );
}

function ResultStage({
  pet, final, score, record, onRematch, onLobby, busy, isGuest, needsMint, demoLeft, onchainTx,
}: {
  pet: PetStage;
  final: NonNullable<RoundResult["final"]>;
  score: { player: number; ai: number; ties: number };
  record: { w: number; l: number; t: number; streak: number };
  onRematch: () => void;
  onLobby: () => void;
  busy: boolean;
  isGuest: boolean;    // played the demo · nothing saved, invite the sign-in
  needsMint: boolean;  // signed in, verified, but no GamePass · invite the mint
  demoLeft: number;    // demo matches left, drives rematch vs sign-in
  onchainTx: string | null; // GamePass tx for this match, once written (real matches)
}) {
  const won = final.outcome === "player_won";
  const tied = final.outcome === "tie";
  const reveal = final.modelReveal;
  // Share preview modal state — show the card BEFORE sharing/saving.
  const [shareBlob, setShareBlob] = useState<Blob | null>(null);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const closeShare = () => {
    if (shareUrl) URL.revokeObjectURL(shareUrl);
    setShareUrl(null); setShareBlob(null);
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14, animation: "riseIn 0.4s ease both" }}>
      {won && <Confetti />}

      {/* outcome hero */}
      <div
        style={{
          borderRadius: 24,
          border: `1px solid ${won ? "rgba(134,239,172,0.4)" : tied ? "rgba(196,181,253,0.4)" : "rgba(252,165,165,0.35)"}`,
          background: "linear-gradient(#1d114583,#110730 76%),url(/games/challenge-arena.webp) center / cover",
          padding: "20px",
          textAlign: "center",
        }}
      >
        <div style={{display:"flex",justifyContent:"center",gap:12}}>
          {(tied ? [PLAYER_ART, MARKOV_ART] : [won ? PLAYER_ART : MARKOV_ART]).map(src=>(
            <img key={src} src={src} alt="" style={{
              width:112, height:112, objectFit:"cover", borderRadius:"50%",
              background:"#1e134c", border:`2px solid ${src===PLAYER_ART ? pet.color : RIM}`,
              animation:"winnerBounce .9s .15s cubic-bezier(.22,1.4,.36,1)"
            }} />
          ))}
        </div>
        <div
          style={{
            fontSize: 32,
            fontWeight: 900,
            marginTop: 8,
            color: won ? "#86efac" : tied ? "#ddd0ff" : "#ffb8ad",
            animation: "resultPunch 0.55s 0.1s cubic-bezier(0.22,1.4,0.36,1) both",
          }}
        >
          {won ? "VICTORY!" : tied ? "DEAD EVEN" : "MARKOV WINS"}
        </div>
        <div style={{ fontSize: 15, fontWeight: 700, color: "#fff", marginTop: 4 }}>
          {score.player} — {score.ai}{score.ties > 0 ? ` · ${score.ties} tied` : ""}
        </div>
        <div
          style={{
            display: "inline-block",
            marginTop: 12,
            background: "#ffffff",
            border: "1px solid rgba(76,29,149,0.16)",
            borderRadius: 12,
            padding: "8px 14px",
            fontSize: 12.5,
            fontStyle: "italic",
            color: "#22104f",
            animation: "linePop 0.4s 0.5s ease both",
          }}
        >
          MARKOV: “{final.matchLine}”
        </div>
      </div>

      {/* on-chain receipt · this match wrote a GamePass score on Celo, same as
          the skill games. Guests never see it (nothing was written); real
          players see a Celoscan link once the tx lands (polled after the match). */}
      {!isGuest && onchainTx && (
        <a
          href={`https://celoscan.io/tx/${onchainTx}`}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
            borderRadius: 12,
            border: "1px solid rgba(52,211,153,0.35)",
            background: "#ffffff",
            padding: "9px 14px",
            textDecoration: "none",
            fontSize: 11.5, fontWeight: 800, letterSpacing: "0.04em",
            color: "#22104f",
            animation: "riseIn 0.4s 0.3s ease both",
          }}
        >
          <span aria-hidden style={{ fontSize: 13 }}>⛓️</span>
          Recorded on-chain · view on Celoscan
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 6l6 6-6 6" />
          </svg>
        </a>
      )}

      {/* how MARKOV read you */}
      {reveal && (
        <div
          style={{
            borderRadius: 18,
            border: "1px solid rgba(251,191,36,0.3)",
            background: "#ffffff",
            padding: "16px 18px",
            animation: "riseIn 0.45s 0.25s ease both",
          }}
        >
          <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: "0.12em", color: RIM, marginBottom: 8 }}>
            🧠 HOW MARKOV READ YOU
          </div>
          <div style={{ fontSize: 13.5, lineHeight: 1.65, color: "#22104f" }}>
            {typeof final.calledCount === "number" && (final.calledCount ?? 0) > 0 && (
              <div style={{ marginBottom: 6 }}>
                MARKOV <b style={{ color: "#be123c" }}>called your exact throw {final.calledCount}×</b> in{" "}
                {final.totalRounds} rounds this match.
              </div>
            )}
            Across <b>{reveal.totalObserved}</b> observed throws your favorite is{" "}
            <b style={{ color: RIM }}>{reveal.favoriteMove}</b> ({reveal.favoritePct}%).
            {reveal.pattern && (
              <>
                {" "}After throwing <b>{reveal.pattern.after}</b> you play{" "}
                <b style={{ color: RIM }}>{reveal.pattern.plays}</b> {reveal.pattern.pct}% of the
                time — that’s the pattern it hunted.
              </>
            )}
          </div>
          <div style={{ fontSize: 11.5, color: "rgba(34,16,79,0.68)", marginTop: 8 }}>
            Break your pattern. Run it back.
          </div>
        </div>
      )}

      {/* Fairness proof · signed-in matches ONLY. A demo runs in the browser,
          which means it generated its own seed and the commitment proves
          nothing. Showing this block on a demo would be a lie, so it is gated.
          The real, verifiable match is one of the reasons to sign in. */}
      {!isGuest && (
      <details
        style={{
          borderRadius: 14,
          border: "1px solid rgba(76,29,149,0.16)",
          background: "#ffffff",
          padding: "10px 14px",
          fontSize: 11.5,
          color: "rgba(34,16,79,0.68)",
          animation: "riseIn 0.45s 0.35s ease both",
        }}
      >
        <summary style={{ cursor: "pointer", fontWeight: 700 }}>🔒 Fairness proof (commit-reveal)</summary>
        <div style={{ marginTop: 8, lineHeight: 1.7, wordBreak: "break-all" }}>
          Committed before round 1: <code>{final.commitHash}</code>
          <br />
          Seed revealed: <code>{final.seed}</code>
          <br />
          keccak256(seed) must equal the commitment — MARKOV’s moves derive
          deterministically from this seed, so the whole match is replayable.
        </div>
      </details>
      )}

      {/* The ask · mirrors every other game's finish screen.
          Guest → sign in. Signed in + verified but no pass → mint.
          Without this the match just ended in silence and nothing saved. */}
      {isGuest ? (
        // Never signed in · the ask is the account.
        <GuestScorePrompt
          nextPath="/games/challenge-ai"
          eyebrow="Demo match · not ranked"
          headline="Sign in to play MARKOV for real."
          sub="Ranked matches, the weekly ladder, and G$ on the line."
          cta="SIGN IN & CLIMB"
        />
      ) : needsMint ? (
        // Already verified and signed in · do NOT tell them to sign in, they
        // are in. The only thing between them and the ladder is the pass.
        <MintScorePrompt
          eyebrow="Match not ranked yet"
          headline="Get your free pass to rank on the ladder."
          sub="You are verified already. One tap, gas is on us."
          cta="GET FREE PASS & RANK"
        />
      ) : null}

      {/* CTAs · a guest with no demo matches left has nothing to rematch into,
          so the button goes quiet instead of firing a request that fails. */}
      {(() => {
        const demoSpent = isGuest && demoLeft === 0;
        return (
      <div style={{ display: "flex", gap: 10, animation: "riseIn 0.45s 0.4s ease both" }}>
        <button
          onClick={demoSpent ? undefined : onRematch}
          disabled={busy || demoSpent}
          style={{
            flex: 2,
            background: demoSpent ? "rgba(255,255,255,0.08)" : `linear-gradient(180deg, ${RIM}, #f59e0b)`,
            color: demoSpent ? "rgba(34,16,79,0.68)" : "#04001a",
            border: "none",
            borderRadius: 16,
            padding: "15px 0",
            fontSize: 15,
            fontWeight: 900,
            letterSpacing: "0.05em",
            cursor: demoSpent ? "default" : "pointer",
            animation: demoSpent ? "none" : "glowPulse 2.2s ease-in-out infinite",
          }}
        >
          {demoSpent ? "DEMO OVER" : "⚔️ REMATCH"}
        </button>
        <button
          onClick={onLobby}
          style={{
            flex: 1,
            background: "#ffffff",
            border: "1px solid rgba(76,29,149,0.16)",
            color: "#22104f",
            borderRadius: 16,
            padding: "15px 0",
            fontSize: 14,
            fontWeight: 700,
            cursor: "pointer",
          }}
        >
          Lobby
        </button>
      </div>
        );
      })()}

      {/* Share card · free forever — every shared win is an ad. Most
          prominent after a victory (that's the shareable moment); still
          available on losses (the "it read my mind" stat is share-bait too). */}
      <button
        onClick={async () => {
          const blob = await renderArenaShareCard({
            outcome: final.outcome,
            playerScore: score.player,
            aiScore: score.ai,
            calledCount: final.calledCount,
            totalRounds: final.totalRounds,
            favoriteMove: reveal?.favoriteMove ?? null,
            favoritePct: reveal?.favoritePct ?? null,
          });
          setShareBlob(blob);
          setShareUrl(URL.createObjectURL(blob));
        }}
        style={{
          background: won ? "rgba(134,239,172,0.1)" : "rgba(255,255,255,0.04)",
          border: `1px solid ${won ? "rgba(134,239,172,0.45)" : "rgba(255,255,255,0.14)"}`,
          color: won ? "#166534" : "#22104f",
          borderRadius: 14,
          padding: "12px 0",
          fontSize: 13,
          fontWeight: 800,
          letterSpacing: "0.06em",
          cursor: "pointer",
          animation: "riseIn 0.45s 0.45s ease both",
        }}
      >
        📸 SHARE {won ? "YOUR WIN" : "THE MATCH"}
      </button>

      {/* Card preview modal · show-then-share */}
      {shareUrl && shareBlob && (
        <div
          onClick={closeShare}
          style={{
            position: "fixed", inset: 0, zIndex: 60,
            background: "#ffffff", backdropFilter: "blur(6px)",
            display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
            padding: 20, gap: 14, animation: "arenaFadeIn 0.2s ease",
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={shareUrl}
            alt="Match card"
            onClick={(e) => e.stopPropagation()}
            style={{ width: "min(86vw, 420px, 70dvh)", borderRadius: 20, boxShadow: "0 24px 60px rgba(76,29,149,0.22)", animation: "riseIn 0.3s ease both" }}
          />
          <div onClick={(e) => e.stopPropagation()} style={{ display: "flex", gap: 10, width: "min(86vw, 420px, 70dvh)" }}>
            <button
              onClick={async () => {
                if (canNativeShare()) {
                  const ok = await nativeShareCard(shareBlob);
                  if (ok) toast.success("Shared! ⚔️");
                } else {
                  downloadCard(shareBlob);
                  toast.success("Saved to your downloads 📸");
                }
              }}
              style={{
                flex: 2, background: "linear-gradient(180deg, #4ade80, #16a34a)", color: "#04160a",
                border: "none", borderRadius: 14, padding: "14px 0", fontSize: 14, fontWeight: 900,
                letterSpacing: "0.05em", cursor: "pointer",
              }}
            >
              {canNativeShare() ? "SHARE ›" : "⬇ SAVE IMAGE"}
            </button>
            <button
              onClick={closeShare}
              style={{
                flex: 1, background: "#ffffff", border: "1px solid rgba(76,29,149,0.16)",
                color: "#22104f", borderRadius: 14, padding: "14px 0", fontSize: 13, fontWeight: 700, cursor: "pointer",
              }}
            >
              Close
            </button>
          </div>
        </div>
      )}

      <div style={{ fontSize: 11, color: "rgba(34,16,79,0.68)", textAlign: "center" }}>
        Record vs MARKOV: {record.w}W · {record.l}L · {record.t}T
        {record.streak > 1 ? ` · ⚡ ${record.streak} win streak` : ""}
      </div>
    </div>
  );
}
