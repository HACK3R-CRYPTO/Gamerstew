"use client";

import { useEffect, useState } from "react";
import { useMagicAuth } from "@/contexts/MagicAuthContext";
import { hasInjectedWallet, useDirectWalletAuth } from "@/contexts/DirectWalletAuthContext";
import { getRememberedProvider, type AuthProviderKind } from "@/lib/magic";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface SignInSheetProps {
  open: boolean;
  onClose: () => void;
  /** Opens Privy's login modal (used for existing Privy accounts and wallets). */
  onPrivyLogin: () => void;
  /** Called once Magic email login finishes and the wallet is attached. */
  onMagicSuccess: () => void;
  /** Post-auth route stored across Magic's Google OAuth redirect. */
  nextPath?: string;
  /** Whether to show the Crypto Wallet button inside the sheet (used on /home). */
  showWalletOption?: boolean;
}

async function lookupProvider(email: string): Promise<AuthProviderKind> {
  try {
    const res = await fetch("/api/auth/which", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    });
    if (!res.ok) return "privy";
    const data = (await res.json()) as { provider?: string };
    return data.provider === "magic" ? "magic" : "privy";
  } catch {
    return "privy";
  }
}

export default function SignInSheet({
  open,
  onClose,
  onPrivyLogin,
  onMagicSuccess,
  nextPath = "/dashboard",
  showWalletOption = false,
}: SignInSheetProps) {
  const magic = useMagicAuth();
  const directWallet = useDirectWalletAuth();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState<"email" | "google" | "wallet" | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [remembered, setRemembered] = useState<AuthProviderKind | null>(null);

  useEffect(() => {
    if (open) {
      setRemembered(getRememberedProvider());
      setError(null);
      setStatusNote(null);
      setBusy(null);
    }
  }, [open]);

  if (!open) return null;

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = email.trim().toLowerCase();
    if (!EMAIL_RE.test(cleaned)) {
      setError("Enter a valid email address.");
      return;
    }

    setError(null);
    setStatusNote("Checking your email…");
    setBusy("email");
    try {
      const provider = await lookupProvider(cleaned);
      if (provider === "privy") {
        setStatusNote("Existing account found — opening Privy sign-in…");
        await new Promise((r) => setTimeout(r, 550));
        setBusy(null);
        setStatusNote(null);
        onClose();
        onPrivyLogin();
        return;
      }
      setStatusNote("New account — sending Magic login code…");
      await magic.loginWithEmail(cleaned);
      setBusy(null);
      setStatusNote(null);
      onClose();
      onMagicSuccess();
    } catch (err) {
      setBusy(null);
      setStatusNote(null);
      setError(
        err instanceof Error && err.message
          ? err.message
          : "Sign-in was cancelled or failed. Try again.",
      );
    }
  };

  const handleGoogle = async () => {
    setError(null);

    // Returning device: skip the email check and route straight to the
    // provider this device already uses.
    if (remembered === "privy" && !email.trim()) {
      onClose();
      onPrivyLogin();
      return;
    }
    if (remembered === "magic" && !email.trim()) {
      setBusy("google");
      try {
        await magic.loginWithGoogle(nextPath);
      } catch (err) {
        setBusy(null);
        setError(
          err instanceof Error && err.message
            ? err.message
            : "Google sign-in failed. Try again.",
        );
      }
      return;
    }

    // New device: require the email first so existing Privy Google players
    // never land on a fresh Magic wallet by accident.
    const cleaned = email.trim().toLowerCase();
    if (!EMAIL_RE.test(cleaned)) {
      setError("Enter your Google email above first so we match your account.");
      return;
    }

    setStatusNote("Checking your email…");
    setBusy("google");
    try {
      const provider = await lookupProvider(cleaned);
      if (provider === "privy") {
        setStatusNote("Existing account found — opening Privy sign-in…");
        await new Promise((r) => setTimeout(r, 550));
        setBusy(null);
        setStatusNote(null);
        onClose();
        onPrivyLogin();
        return;
      }
      setStatusNote("New account — redirecting to Magic Google sign-in…");
      await magic.loginWithGoogle(nextPath);
    } catch (err) {
      setBusy(null);
      setStatusNote(null);
      setError(
        err instanceof Error && err.message
          ? err.message
          : "Google sign-in failed. Try again.",
      );
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Sign in to Game Arena"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 9999,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "20px",
        background: "rgba(6, 2, 20, 0.78)",
        backdropFilter: "blur(8px)",
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: "390px",
          borderRadius: "24px",
          background: "#1a0550",
          paddingBottom: "6px",
          boxShadow:
            "0 0 0 2px #6d28d9, 0 0 50px rgba(109,40,217,0.55), 0 30px 70px rgba(0,0,0,0.9)",
        }}
      >
        <div
          style={{
            borderRadius: "22px 22px 18px 18px",
            background: "linear-gradient(180deg, #2a0c6e 0%, #13063a 55%, #07021a 100%)",
            border: "1.5px solid rgba(255,255,255,0.14)",
            overflow: "hidden",
          }}
        >
          {/* Header */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "16px 20px",
              background:
                "linear-gradient(90deg, #4c1d95 0%, #7c3aed 50%, #4c1d95 100%)",
              borderBottom: "1.5px solid rgba(255,255,255,0.16)",
            }}
          >
            <div>
              <div
                style={{
                  color: "#fff",
                  fontSize: "14px",
                  fontWeight: 900,
                  letterSpacing: "0.1em",
                }}
              >
                SIGN IN
              </div>
              <div
                style={{
                  color: "rgba(255,255,255,0.75)",
                  fontSize: "11px",
                  marginTop: "2px",
                }}
              >
                Enter your email to continue
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={!!busy}
              aria-label="Close"
              style={{
                width: "30px",
                height: "30px",
                borderRadius: "10px",
                border: "1px solid rgba(255,255,255,0.2)",
                background: "rgba(0,0,0,0.25)",
                color: "rgba(255,255,255,0.85)",
                fontSize: "16px",
                fontWeight: 800,
                cursor: busy ? "wait" : "pointer",
                lineHeight: 1,
              }}
            >
              ×
            </button>
          </div>

          {/* Body */}
          <div style={{ padding: "18px 20px 20px", display: "flex", flexDirection: "column", gap: "12px" }}>
            <form onSubmit={handleEmailSubmit} style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              <input
                type="email"
                autoComplete="email"
                inputMode="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (error) setError(null);
                }}
                disabled={!!busy}
                style={{
                  width: "100%",
                  boxSizing: "border-box",
                  padding: "13px 14px",
                  borderRadius: "12px",
                  border: "1.5px solid rgba(167,139,250,0.35)",
                  background: "rgba(10, 3, 30, 0.85)",
                  color: "#fff",
                  fontSize: "14px",
                  fontFamily: "inherit",
                  outline: "none",
                }}
              />

              <button
                type="submit"
                disabled={!!busy}
                style={{
                  width: "100%",
                  padding: "13px 16px",
                  borderRadius: "12px",
                  border: "1.5px solid rgba(255,255,255,0.35)",
                  background:
                    "linear-gradient(160deg, #6ee76e 0%, #22c55e 50%, #15803d 100%)",
                  color: "#fff",
                  fontSize: "13px",
                  fontWeight: 900,
                  letterSpacing: "0.08em",
                  cursor: busy ? "wait" : "pointer",
                  opacity: busy && busy !== "email" ? 0.6 : 1,
                  fontFamily: "inherit",
                  boxShadow: "0 6px 18px -4px rgba(34,197,94,0.5)",
                }}
              >
                {busy === "email" ? "CHECKING…" : "CONTINUE WITH EMAIL"}
              </button>
            </form>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "10px",
                color: "rgba(196,181,253,0.45)",
                fontSize: "10.5px",
                fontWeight: 800,
                letterSpacing: "0.1em",
              }}
            >
              <div style={{ flex: 1, height: "1px", background: "rgba(167,139,250,0.2)" }} />
              OR
              <div style={{ flex: 1, height: "1px", background: "rgba(167,139,250,0.2)" }} />
            </div>

            <button
              type="button"
              onClick={handleGoogle}
              disabled={!!busy}
              style={{
                width: "100%",
                padding: "12px 16px",
                borderRadius: "12px",
                border: "1.5px solid rgba(255,255,255,0.2)",
                background: "rgba(255,255,255,0.08)",
                color: "#fff",
                fontSize: "13px",
                fontWeight: 800,
                letterSpacing: "0.04em",
                cursor: busy ? "wait" : "pointer",
                opacity: busy && busy !== "google" ? 0.6 : 1,
                fontFamily: "inherit",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "10px",
              }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="white">
                <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
              </svg>
              {busy === "google" ? "REDIRECTING…" : "CONTINUE WITH GOOGLE"}
            </button>

            {showWalletOption && (
              <button
                type="button"
                onClick={async () => {
                  if (!hasInjectedWallet()) {
                    onClose();
                    onPrivyLogin();
                    return;
                  }
                  setError(null);
                  setBusy("wallet");
                  try {
                    await directWallet.loginWithInjectedWallet();
                    setBusy(null);
                    onClose();
                    onMagicSuccess();
                  } catch (err) {
                    setBusy(null);
                    setError(
                      err instanceof Error && err.message
                        ? err.message
                        : "Wallet sign-in was cancelled.",
                    );
                  }
                }}
                disabled={!!busy}
                style={{
                  width: "100%",
                  padding: "11px 16px",
                  borderRadius: "12px",
                  border: "1px solid rgba(103,232,249,0.35)",
                  background: "rgba(6,182,212,0.1)",
                  color: "#67e8f9",
                  fontSize: "12px",
                  fontWeight: 800,
                  letterSpacing: "0.06em",
                  cursor: busy ? "wait" : "pointer",
                  opacity: busy && busy !== "wallet" ? 0.6 : 1,
                  fontFamily: "inherit",
                }}
              >
                {busy === "wallet" ? "SIGN MESSAGE IN WALLET…" : "CONNECT CRYPTO WALLET"}
              </button>
            )}

            {statusNote && !error && (
              <div
                style={{
                  padding: "9px 12px",
                  borderRadius: "10px",
                  background: "rgba(139,92,246,0.16)",
                  border: "1px solid rgba(167,139,250,0.4)",
                  color: "#ddd6fe",
                  fontSize: "11.5px",
                  lineHeight: 1.4,
                  textAlign: "center",
                }}
              >
                {statusNote}
              </div>
            )}

            {error && (
              <div
                style={{
                  padding: "9px 12px",
                  borderRadius: "10px",
                  background: "rgba(244,63,94,0.14)",
                  border: "1px solid rgba(244,63,94,0.4)",
                  color: "#fda4af",
                  fontSize: "11.5px",
                  lineHeight: 1.4,
                }}
              >
                {error}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

