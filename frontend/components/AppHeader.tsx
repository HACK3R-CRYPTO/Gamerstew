"use client";

import Pet from "@/components/Pet";
import EnergyLine from "@/components/EnergyLine";
import StreakFlame from "@/components/StreakFlame";
import { FestiveHeaderLights, SantaCapBadge } from "@/components/DecemberDecor";
import { petForLevel, restingMood } from "@/lib/pets";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useLogin } from "@privy-io/react-auth";
import { useAuth } from "@/hooks/useAuth";
import SignInSheet from "@/components/SignInSheet";
import { MAGIC_ENABLED } from "@/lib/magic";
import { useAccount, useBalance, useReadContract } from "wagmi";
import { celo } from "viem/chains";
import { formatEther } from "viem";
import { CONTRACT_ADDRESSES, ERC20_ABI, GAME_PASS_ABI } from "@/lib/contracts";
import { useAudioSettings } from "@/hooks/useAudioSettings";
import { useIsMiniPay } from "@/hooks/useMiniPay";
import { useSelfVerification } from "@/contexts/SelfVerificationContext";
import { AccountSheet } from "@/components/AccountSheet";
import { playClick } from "@/hooks/useAppAudio";
import NotificationsSheet, { useUnreadNotificationsCount } from "@/components/NotificationsSheet";
import { useGasStatus } from "@/hooks/useGasStatus";
import { isEmbedded, getVatarPlayer, type VatarPlayer } from "@/lib/vatar";

const DARK = {
  ink: "#ffffff",
  inkDim: "rgba(220,210,255,0.7)",
  inkSoft: "rgba(220,210,255,0.45)",
  hairline: "rgba(255,255,255,0.08)",
  accent: "#a78bfa",
  display: '"Melon Pop", "Fredoka", system-ui, sans-serif',
  body: 'ui-sans-serif, system-ui, -apple-system, "SF Pro Text", sans-serif',
  band: "rgba(6,1,24,0.78)",
  chip: "rgba(255,255,255,0.05)",
  gold: "#fde68a",
  streak: "#bae6fd",
  shadow: "0 8px 20px -16px rgba(0,0,0,0.6)",
};
const LIGHT: typeof DARK = {
  ...DARK,
  ink: "#22104f",
  inkDim: "rgba(34,16,79,0.68)",
  inkSoft: "rgba(34,16,79,0.66)",
  hairline: "rgba(76,29,149,0.14)",
  accent: "#6d28d9",
  band: "rgba(243,238,255,0.86)",
  chip: "rgba(109,40,217,0.07)",
  gold: "#92400e",
  streak: "#0369a1",
  shadow: "0 8px 20px -16px rgba(76,29,149,0.5)",
};

const BoltIcon = ({ size = 13 }: { size?: number }) => <svg width={size} height={size} viewBox="0 0 24 24" fill="#fff"><path d="M13 2 4 14h6l-1 8 9-12h-6z" /></svg>;
const BellIcon = ({ size = 17 }: { size?: number }) => <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor"><path d="M12 22a2.5 2.5 0 0 0 2.5-2.5h-5A2.5 2.5 0 0 0 12 22m7-6V11a7 7 0 1 0-14 0v5l-2 2v1h18v-1z" /></svg>;

// Compact 2-3 decimal formatter for native CELO display.
function fmtCelo(wei?: bigint) {
  if (!wei) return "0";
  const n = Number(formatEther(wei));
  if (n >= 1) return n.toFixed(2);
  if (n >= 0.01) return n.toFixed(3);
  return n.toFixed(4);
}

// Round-down G$ to whole units (token is 18 decimals), then abbreviate with the
// right unit: B (billions), M (millions), k (thousands). Trailing zeros trimmed
// so 3.00M -> 3M, 2.50M -> 2.5M. Millions were previously shown as thousands
// (e.g. 2,571,400 -> "2571.4k"); now they read "2.57M".
function fmtG(rawWei?: bigint) {
  if (!rawWei) return "0";
  const whole = Number(rawWei / BigInt(1e18));
  const trim = (s: string) => s.replace(/\.0+$|(\.\d*?)0+$/, "$1");
  if (whole >= 1e9) return `${trim((whole / 1e9).toFixed(2))}B`;
  if (whole >= 1e6) return `${trim((whole / 1e6).toFixed(2))}M`;
  if (whole >= 1e3) return `${trim((whole / 1e3).toFixed(1))}k`;
  return String(whole);
}

type HeaderAs = { name: string; level: number; streak: number; g: number; celo: number; low?: boolean };
const noSubscribe = () => () => {};
const readHeaderAs = (): HeaderAs | null => (process.env.NODE_ENV !== "production" ? (window as unknown as { __headerAs?: HeaderAs }).__headerAs ?? null : null);

export default function AppHeader({ tone = "light" }: { tone?: "light" | "dark" } = {}) {
  const T = tone === "light" ? LIGHT : DARK;
  const router = useRouter();
  const { authenticated, logout } = useAuth();
  const { address } = useAccount();
  const audio = useAudioSettings();
  // Notifications sheet · slides up from the bottom when the bell is
  // tapped. Wires to the player's recent score events + achievement
  // unlocks; the unread count drives the red dot on the bell.
  const [notifOpen, setNotifOpen] = useState(false);
  // Dual-token chip opens the AccountSheet · the slide-up hub for wallet
  // (G$ send/receive, CELO address copy) + quick nav (profile, settings).
  // Replaces the previous "tap chip → /profile" routing, which made the
  // chip a dead-end for the daily action (send G$) that actually matters.
  const [accountSheetOpen, setAccountSheetOpen] = useState(false);
  // dev only: /dashboard?__sheet opens the account sheet, so its look can be checked without signing in
  useEffect(() => { if (process.env.NODE_ENV !== "production" && new URLSearchParams(window.location.search).has("__sheet")) setAccountSheetOpen(true); }, []);
  const unreadCount = useUnreadNotificationsCount(address);
  // Gas-low signal on the dual-token chip. Same source of truth as the
  // lobby gate + AccountSheet status pill · pulses on the CELO icon so a
  // player tapping into ANY surface sees the warning without having to
  // open the sheet first. Tap behavior is unchanged (still opens
  // AccountSheet) so the rich top-up flow stays in one place.
  const { status: gasStatus } = useGasStatus();
  const [signInOpen, setSignInOpen] = useState(false);
  // Only redirect to onboarding when the user explicitly clicked Sign in —
  // never on background Privy session restore while browsing /impact or other pages.
  const explicitSignInRef = useRef(false);
  const { login: privyLogin } = useLogin({
    onComplete: () => {
      if (!explicitSignInRef.current) return;
      explicitSignInRef.current = false;
      router.push("/home?ob=1");
    },
  });
  const startPrivyLogin = () => {
    explicitSignInRef.current = true;
    privyLogin();
  };
  const handleSignInClick = () => {
    playClick();
    if (authenticated && address) {
      router.push("/home?ob=1");
      return;
    }
    if (MAGIC_ENABLED) {
      setSignInOpen(true);
      return;
    }
    startPrivyLogin();
  };
  useEffect(() => {
    const onOpenSignIn = () => handleSignInClick();
    window.addEventListener("ga:open-signin", onOpenSignIn);
    return () => window.removeEventListener("ga:open-signin", onOpenSignIn);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authenticated, address]);
  // a stand-in player for LOOKING at the signed-in header while developing (window.__headerAs); never in the real build
  const as0 = useSyncExternalStore(noSubscribe, readHeaderAs, () => null);
  const showGasDot = gasStatus === "warn" || gasStatus === "block" || !!as0?.low;
  const gasDotColor = gasStatus === "block" ? "#fb7185" : "#fbbf24";
  // Mute icon only kills the ambient pad (the constant loop on menu
  // surfaces). UI feedback, SFX, and in-game music are untouched —
  // granular per-channel control lives in Settings → Audio.
  const muted = !audio.appAudioOn;
  // Breakpoint mirrors /dashboard's so the centered content column lines up
  // with the page's content. Header band itself spans the full viewport.
  const [isDesktop, setIsDesktop] = useState(false);
  useEffect(() => {
    const update = () => setIsDesktop(window.innerWidth >= 900);
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);
  // Inside a Vatar world there is no GameArena sign-in to offer (the player is
  // already the authenticated Vatar player, and Privy/Google can't be framed),
  // so the guest "Sign in" button is hidden. Computed after mount — SSR always
  // renders the standalone site.
  const [embedded, setEmbedded] = useState(false);
  useEffect(() => { setEmbedded(isEmbedded()); }, []);
  // The authenticated Vatar player, inside a Vatar world. Read on mount (init
  // usually resolved already via VatarBridge) and kept fresh by the
  // "vatar:player" event lib/vatar.ts fires when init resolves. Lets the header
  // show the real player instead of "Guest" in the embed.
  const [vatarPlayer, setVatarPlayer] = useState<VatarPlayer | null>(null);
  useEffect(() => {
    setVatarPlayer(getVatarPlayer());
    const onPlayer = (e: Event) => setVatarPlayer((e as CustomEvent).detail ?? getVatarPlayer());
    window.addEventListener("vatar:player", onPlayer);
    return () => window.removeEventListener("vatar:player", onPlayer);
  }, []);
  const innerMax = isDesktop ? 1180 : 480;
  const innerPad = isDesktop ? "0 32px" : "0 16px";

  // GamePass gate — "connected" means the player has finished onboarding
  // (mint completed). Authenticated-only users haven't picked a slime name
  // yet, so the design treats them as guests until the pass lands.
  const { data: hasMinted } = useReadContract({
    address: CONTRACT_ADDRESSES.GAME_PASS as `0x${string}`,
    abi: GAME_PASS_ABI,
    functionName: "hasMinted",
    args: address ? [address] : undefined,
    query: { enabled: !!address },
  });
  const { data: chainUsername } = useReadContract({
    address: CONTRACT_ADDRESSES.GAME_PASS as `0x${string}`,
    abi: GAME_PASS_ABI,
    functionName: "getUsername",
    args: address ? [address] : undefined,
    query: { enabled: !!address && hasMinted === true },
  });

  useEffect(() => {
    if (typeof chainUsername === "string" && chainUsername.trim() && address) {
      try { localStorage.setItem(`ga_name:${address.toLowerCase()}`, chainUsername.trim()); } catch { /* ignore */ }
    }
  }, [chainUsername, address]);

  // MiniPay users never sign in to Privy (the canonical MiniPay flow
  // skips Privy entirely · injected wallet is the identity). Treat them
  // as authenticated once they've minted GamePass · same gate as Privy
  // users from there.
  const isMiniPay = useIsMiniPay();
  const connected = !!as0 || ((authenticated || isMiniPay) && !!address && hasMinted === true);
  // Signed in but never minted a GamePass — the "wrong Gmail / bailed on
  // onboarding" state. Gets its own header treatment (finish setup +
  // switch account) instead of masquerading as Guest.
  const authedUnminted = (authenticated || isMiniPay) && !!address && hasMinted === false;
  // Signed in but we DON'T KNOW the mint state yet (wallet still hydrating
  // or the hasMinted read in flight). Players were being labeled "Guest"
  // for these seconds — the #1 "I signed in but it shows guest" complaint.
  // Unknown is a loading state, never a guest state.
  const identityResolving = (authenticated || isMiniPay) && (!address || hasMinted === undefined);
  // In a Vatar world the player isn't Privy-connected but is a real, named
  // Vatar player (and on-chain, a provisioned custodial GamePass holder). Show
  // them as themselves, not "Guest". Only when embedded, not Privy-connected,
  // and init has handed us the player.
  const showVatar = embedded && !connected && !!vatarPlayer;
  // "Has an identity to show" — drives the active (not greyed-out) avatar look.
  const identified = connected || showVatar;
  // GoodDollar / Self verification status · drives the ✓ overlay on the
  // avatar. Only shows when the player is fully connected AND verified ·
  // unverified state shows no badge at all (per design: never mark people
  // with a negative badge, just reward the positive).
  const { isVerified } = useSelfVerification();

  // Real on-chain balances — only fetched when fully connected.
  const { data: celoBal } = useBalance({
    address,
    chainId: celo.id,
    query: { enabled: connected, refetchInterval: 60_000 },
  });
  const { data: gBal } = useReadContract({
    address: CONTRACT_ADDRESSES.G_TOKEN as `0x${string}`,
    abi: ERC20_ABI,
    functionName: "balanceOf",
    args: address ? [address] : undefined,
    query: { enabled: connected, refetchInterval: 90_000 },
  });

  // Display name = on-chain GamePass username (the slime name they picked).
  // We deliberately NEVER fall back to the wallet address — the design
  // treats anyone without a username as a guest.
  const name = as0?.name || (chainUsername as string | undefined) || "";

  // Real level + streak come from games-backend (`/api/user/{address}`),
  // same source profile uses. A previous version hardcoded `LV 1` and
  // streak `0` so the header didn't reflect any actual play.
  const [meta, setMeta] = useState<{ level: number; streak: number; playedToday: boolean; freezes: number; frozen: boolean } | null>(null);
  useEffect(() => {
    if (as0) { setMeta({ level: as0.level, streak: as0.streak, playedToday: true, freezes: 0, frozen: false }); return; }
    if (!connected || !address) { setMeta(null); return; }
    let cancelled = false;
    const backend = process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:3005";
    fetch(`${backend}/api/user/${address}`)
      .then(r => r.ok ? r.json() : null)
      .then(d => {
        if (cancelled || !d) return;
        setMeta({ level: Number(d.level ?? 1), streak: Number(d.streak ?? 0), playedToday: d.playedToday === undefined ? true : !!d.playedToday, freezes: Number(d.streakFreezes ?? 0), frozen: !!d.streakFrozen });
      })
      .catch(() => { });
    return () => { cancelled = true; };
  }, [connected, address, as0]);

  const toggleMute = () => {
    // Flip the ambient pad only. SFX + in-game music untouched.
    audio.update({ appAudioOn: muted });
    playClick();
  };

  return (
    <header style={{
      // Full-viewport sticky band. Background fills edge-to-edge so the
      // dark strip never breaks at the content gutter — same pattern every
      // modern game lobby uses (Discord, Riot launcher, Apple Arcade).
      position: "sticky", top: 0, zIndex: 50,
      width: "100%",
      // Installed on a phone, the app draws under the clock and the notch. This
      // keeps the buttons below them, where a finger can reach. It is zero in a browser tab.
      paddingTop: "env(safe-area-inset-top)",
      background: T.band,
      backdropFilter: "blur(16px) saturate(160%)",
      WebkitBackdropFilter: "blur(16px) saturate(160%)",
      borderBottom: `1px solid ${T.hairline}`,
      // Soft shadow that only registers once you scroll under it — gives
      // the band depth without weight at rest.
      boxShadow: T.shadow,
    }}>
      <div style={{
        maxWidth: innerMax, margin: "0 auto",
        padding: innerPad,
        display: "flex", alignItems: "center",
        // Tighter gap on mobile so the daily-use cluster (mute · shop ·
        // wallet) doesn't get crowded against the avatar / name block.
        // Desktop keeps the original spacing now that it carries an
        // extra icon (bell) and the dual-token pill.
        gap: isDesktop ? 12 : 8,
        height: 68,
      }}>
        {/* Pet avatar · taps to /profile · verified players get a ✓ overlay
            (green = GoodDollar's G$ green, universally readable). The
            overlay anchors to a relative wrapper around the button so it
            never breaks layout flex alignment. */}
        <div style={{ position: "relative", flexShrink: 0 }}>
        <SantaCapBadge />
        <button onClick={showVatar ? undefined : () => router.push("/profile")} style={{
          width: 42, height: 42, borderRadius: 14, overflow: "hidden",
          background: identified
            ? `radial-gradient(circle at 35% 30%, ${T.accent}dd, ${T.accent}33)`
            : "radial-gradient(circle at 35% 30%, rgba(148,163,184,0.6), rgba(148,163,184,0.12))",
          border: `1.5px solid ${identified ? T.accent + "66" : "rgba(148,163,184,0.4)"}`,
          display: "flex", alignItems: "center", justifyContent: "center",
          padding: 0, cursor: showVatar ? "default" : "pointer",
          boxShadow: identified ? `0 0 14px ${T.accent}33, inset 0 1px 0 rgba(255,255,255,0.2)` : "inset 0 1px 0 rgba(255,255,255,0.15)",
        }}>
          {showVatar && vatarPlayer?.avatar ? (
            <img src={vatarPlayer.avatar} alt="" style={{ width: 42, height: 42, objectFit: "cover" }} />
          ) : (
            identified && meta
              ? <Pet stage={petForLevel(meta.level)} mood={restingMood(meta)} size={36} filter="drop-shadow(0 1px 2px rgba(0,0,0,0.4))" />
              : <img src="/pets/stage-2-baby.png" alt="" style={{ width: 34, height: 34, objectFit: "contain", filter: identified ? "drop-shadow(0 1px 2px rgba(0,0,0,0.4))" : "grayscale(0.7) brightness(0.9)" }} />
          )}
        </button>
        {connected && isVerified && (
          <span
            aria-label="Verified human"
            title="Verified human"
            style={{
              position: "absolute", right: -3, bottom: -3,
              width: 16, height: 16, borderRadius: 999,
              background: "#22c55e",
              border: "1.5px solid #050010",
              display: "flex", alignItems: "center", justifyContent: "center",
              boxShadow: "0 1px 4px rgba(34,197,94,0.55)",
              pointerEvents: "none",
            }}
          >
            <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 12l5 5L20 7" />
            </svg>
          </span>
        )}
        </div>

        {/* Who is playing: the name, and under it the level and the streak. It used to share a
            phone's width with mute, the bell and two balances, so this column was squeezed until
            "LV 17" broke onto two lines. Mute and the CELO balance moved out (the account sheet has
            both) and energy is shown beside Play and on the home screen, so these two have room. */}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 7, minWidth: 0 }}>
            <span style={{ minWidth: 0, fontFamily: T.body, fontSize: connected ? 15.5 : 14, color: T.ink, fontWeight: 700, lineHeight: 1.15, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
              {connected ? name : showVatar ? (vatarPlayer?.name || "Player") : authedUnminted ? "Almost there" : identityResolving ? "Connecting…" : "Guest"}
            </span>
          </div>
          {connected ? (
            <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 4, whiteSpace: "nowrap" }}>
              <span style={{ flexShrink: 0, padding: "2px 8px", borderRadius: 999, background: T.chip, border: `1px solid ${T.hairline}`, fontFamily: T.body, fontSize: 11, lineHeight: 1.3, color: T.inkDim, letterSpacing: "0.05em", fontWeight: 800 }}>LV {meta?.level ?? 1}</span>
              {/* the streak as a flame: lit, dying, held in ice, or out */}
              <span style={{ flexShrink: 0, display: "inline-flex", alignItems: "center", padding: "2px 8px", borderRadius: 999, background: T.chip, border: `1px solid ${T.hairline}`, lineHeight: 1.3 }}><StreakFlame streak={meta?.streak ?? 0} playedToday={meta?.playedToday ?? true} frozen={meta?.frozen ?? false} size={12} /></span>
            </div>
          ) : identityResolving ? (
          <span style={{ width: 38, height: 38 }} />
        ) : authedUnminted ? (
            // Signed in but no GamePass — an account exists, setup was never
            // finished (or they signed into the wrong Gmail and bailed).
            // Copy stays SHORT and the row is wrap-proof: on a narrow
            // phone this column sits beside four buttons, and the longer
            // "finish your setup" line exploded into a 4-line tower.
            <div style={{ display: "flex", alignItems: "center", gap: 5, marginTop: 2, minWidth: 0 }}>
              <span style={{ width: 5, height: 5, borderRadius: 999, background: "#fbbf24", boxShadow: "0 0 6px #fbbf24", flexShrink: 0 }} />
              <span style={{ fontFamily: T.body, fontSize: 10.5, color: T.inkDim, fontWeight: 700, letterSpacing: "0.02em", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>Signed in</span>
            </div>
          ) : identityResolving ? (
            <div style={{ display: "flex", alignItems: "center", gap: 5, marginTop: 2 }}>
              <span style={{ width: 5, height: 5, borderRadius: 999, background: "rgba(220,210,255,0.5)" }} />
              <span style={{ fontFamily: T.body, fontSize: 10.5, color: T.inkSoft, fontWeight: 700, letterSpacing: "0.02em" }}>One moment</span>
            </div>
          ) : (
            <div style={{ display: "flex", alignItems: "center", gap: 5, marginTop: 2 }}>
              <span style={{ width: 5, height: 5, borderRadius: 999, background: "#22c55e", boxShadow: "0 0 6px #22c55e" }} />
              <span className="ah-guest-sub" style={{ fontFamily: T.body, fontSize: 10.5, color: T.inkDim, fontWeight: 700, letterSpacing: "0.02em", whiteSpace: "nowrap" }}>{showVatar ? "Lagos Life" : "Playing free"}<style>{`@media (max-width: 420px) { .ah-guest-sub { display: none; } }`}</style></span>
            </div>
          )}
        </div>

        {/* Mute · in the bar where there is room (a wide screen, or a guest's shorter bar).
            A signed-in phone finds it in the account sheet, one tap on the balance away. */}
        {(isDesktop || !connected) && <button onClick={toggleMute} title={muted ? "Unmute" : "Mute"} aria-label={muted ? "Unmute" : "Mute"} style={{
          position: "relative", width: 38, height: 38, borderRadius: 12, flexShrink: 0,
          background: muted ? "rgba(244,63,94,0.12)" : T.chip,
          border: `1px solid ${muted ? "rgba(244,63,94,0.4)" : T.hairline}`,
          display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer",
          color: muted ? "#fda4af" : T.inkDim,
        }}>
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none">
            <path d="M4 9v6h3.5L13 19.5V4.5L7.5 9H4z" fill="currentColor" />
            {muted ? (
              <path d="M16 9.5l5 5M21 9.5l-5 5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            ) : (
              <path d="M16.5 8.5a5 5 0 0 1 0 7M18.8 6.2a8.5 8.5 0 0 1 0 11.6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" fill="none" />
            )}
          </svg>
        </button>}

        {/* Bell · opens the notifications sheet (slide-up from the bottom).
            Unread count drives the small accent dot in the top-right
            corner — capped at 9+ so the badge never gets wide enough to
            push the button. */}
        <button type="button" aria-haspopup="dialog" aria-expanded={notifOpen} onClick={() => { setNotifOpen(true); playClick(); }} aria-label="Notifications" title="Notifications" style={{
          position: "relative", width: isDesktop ? 38 : 44, height: isDesktop ? 38 : 44, borderRadius: isDesktop ? 12 : 14, flexShrink: 0,
          background: T.chip, border: `1px solid ${T.hairline}`,
          display: "flex", alignItems: "center", justifyContent: "center",
          cursor: "pointer", color: T.inkDim,
        }}>
          <BellIcon />
          {unreadCount > 0 && (
            <span style={{
              position: "absolute", top: 4, right: 4,
              minWidth: 14, height: 14, padding: "0 4px",
              borderRadius: 999,
              background: T.accent,
              border: "1.5px solid rgba(6,1,24,1)",
              boxShadow: `0 0 8px ${T.accent}99`,
              fontFamily: T.body, fontSize: 8.5, fontWeight: 900,
              color: "#fff", letterSpacing: "0.02em",
              display: "flex", alignItems: "center", justifyContent: "center",
              lineHeight: 1,
            }}>
              {unreadCount > 9 ? "9+" : unreadCount}
            </span>
          )}
        </button>

        {/* Right cluster · dual-token wallet pill (connected) OR Sign in
          (guest). CELO (gas) on the left, G$ (engagement currency) on
          the right with a subtle gold wash. Players need both visible —
          CELO so they can spot empty-gas before a tx, G$ so they always
          know what they can spend in the shop. */}
        {connected ? (
          <button onClick={() => { playClick(); setAccountSheetOpen(true); }} aria-label="Open account" title="Account · wallet, profile, settings" style={{
            display: "flex", alignItems: "stretch",
            padding: 0, borderRadius: isDesktop ? 12 : 14, cursor: "pointer", flexShrink: 0,
            background: T.chip,
            border: `1px solid ${T.hairline}`,
            height: isDesktop ? 38 : 44,
          }}>
            {isDesktop && <>
            <span style={{ display: "flex", alignItems: "center", gap: 5, padding: "0 9px" }} title={showGasDot ? (gasStatus === "block" ? "CELO · out of gas, scores can't save" : "CELO · running low, top up soon") : "CELO · network gas"}>
              <span style={{ position: "relative", display: "inline-flex" }}>
                <img src="/tokens/celo.png" alt="" width={14} height={14} style={{ width: 14, height: 14, objectFit: "contain" }} />
                {/* Status dot · pulses on block (urgent), steady on warn
                    (informational). 8×8 with a dark ring so it reads on
                    any header background. Tap inherits from the chip ·
                    opens AccountSheet which has the full top-up row. */}
                {showGasDot && (
                  <span aria-hidden style={{
                    position: "absolute", top: -3, right: -4,
                    width: 8, height: 8, borderRadius: 999,
                    background: gasDotColor,
                    border: "1.5px solid #0a0228",
                    boxShadow: `0 0 6px ${gasDotColor}, 0 0 12px ${gasDotColor}66`,
                    animation: gasStatus === "block" ? "hdr-gas-pulse 1.4s ease-in-out infinite" : undefined,
                  }} />
                )}
              </span>
              <span style={{ fontFamily: T.display, fontSize: 12.5, color: showGasDot ? gasDotColor : T.ink, lineHeight: 1 }}>{fmtCelo(celoBal?.value)}</span>
              <style>{`
                @keyframes hdr-gas-pulse {
                  0%, 100% { transform: scale(1); opacity: 1; }
                  50%      { transform: scale(1.25); opacity: 0.7; }
                }
              `}</style>
            </span>
            <span style={{ width: 1, background: T.hairline }} />
            </>}
            <span style={{ position: "relative", display: "flex", alignItems: "center", gap: isDesktop ? 5 : 6, padding: isDesktop ? "0 11px 0 9px" : "0 13px 0 11px", background: "linear-gradient(90deg, transparent, rgba(251,191,36,0.08))", borderRadius: isDesktop ? undefined : 11 }} title="G$ · game token">
              <img src="/tokens/g-dollar.svg" alt="" width={isDesktop ? 14 : 16} height={isDesktop ? 14 : 16} style={{ width: isDesktop ? 14 : 16, height: isDesktop ? 14 : 16, objectFit: "contain" }} />
              <span style={{ fontFamily: T.display, fontSize: isDesktop ? 12.5 : 14.5, color: T.gold, lineHeight: 1 }}>{fmtG(as0 ? BigInt(as0.g) * 10n ** 18n : (gBal as bigint | undefined))}</span>
              {/* on a phone the CELO balance is in the account sheet; a low one still shows here, as a dot */}
              {!isDesktop && showGasDot && <span role="img" aria-label={gasStatus === "block" ? "Out of gas" : "Gas is running low"} style={{ position: "absolute", top: -4, right: -4, width: 11, height: 11, borderRadius: 999, background: gasDotColor, border: "2px solid #fff", boxShadow: `0 0 6px ${gasDotColor}` }} />}
            </span>
          </button>
        ) : identityResolving ? (
          <span style={{ width: 38, height: 38 }} />
        ) : authedUnminted ? (
          <>
            {/* Two exits from the half-done state: finish setup (reopens
                the onboarding overlay via ?ob=1) or switch account (the
                escape hatch for "I signed in with the wrong Gmail" —
                without it that player is permanently stuck). */}
            <button onClick={() => router.push("/home?ob=1")} style={{
              display: "flex", alignItems: "center", gap: 6,
              padding: "9px 14px", borderRadius: 999, cursor: "pointer", flexShrink: 0,
              background: "linear-gradient(180deg, #fde68a, #d97706)",
              border: "1px solid rgba(251,191,36,0.8)",
              boxShadow: "0 6px 16px -4px rgba(251,191,36,0.5), inset 0 1px 0 rgba(255,255,255,0.45)",
              color: "#231005", fontFamily: T.body, fontSize: 12, fontWeight: 800, letterSpacing: "0.03em",
            }}>
              Finish setup
            </button>
            <button
              onClick={async () => { playClick(); await logout(); router.push("/home"); }}
              title="Switch account" aria-label="Switch account"
              style={{
                width: 38, height: 38, borderRadius: 12, flexShrink: 0,
                background: T.chip, border: `1px solid ${T.hairline}`,
                display: "flex", alignItems: "center", justifyContent: "center",
                cursor: "pointer", color: T.inkDim,
              }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M16 17l5-5-5-5M21 12H9M13 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h8" />
              </svg>
            </button>
          </>
        ) : embedded ? (
          <span style={{ width: 38, height: 38, flexShrink: 0 }} />
        ) : (
          <button type="button" onClick={handleSignInClick} style={{
            display: "flex", alignItems: "center", gap: 6,
            padding: "9px 16px", borderRadius: 999, cursor: "pointer", flexShrink: 0,
            background: `linear-gradient(180deg, ${T.accent}, ${T.accent}cc)`,
            border: `1px solid ${T.accent}`,
            boxShadow: `0 6px 16px -4px ${T.accent}88, inset 0 1px 0 rgba(255,255,255,0.35)`,
            color: "#fff", fontFamily: T.body, fontSize: 12.5, fontWeight: 800, letterSpacing: "0.03em",
          }}>
            <BoltIcon /> Sign in
          </button>
        )}

      </div>

      {/* Notifications · mounted at header root so the sheet overlays
          the whole viewport regardless of which page the header is
          rendered inside. */}
      <NotificationsSheet key={address ?? "guest"} address={address} open={notifOpen} onClose={() => setNotifOpen(false)} />

      {/* Account hub · opens from the dual-token chip. Includes the player
          identity strip + wallet (G$ tappable for Send/Receive, CELO for
          copy-address) + quick nav to profile / settings. Address-gated
          internally so guest taps no-op. */}
      <AccountSheet open={accountSheetOpen} onClose={() => setAccountSheetOpen(false)} />
      <SignInSheet
        open={signInOpen}
        onClose={() => setSignInOpen(false)}
        onPrivyLogin={startPrivyLogin}
        onMagicSuccess={() => router.push("/home?ob=1")}
      />
      <FestiveHeaderLights />
    </header>
  );
}
