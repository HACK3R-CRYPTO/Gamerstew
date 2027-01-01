"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useMagicAuth } from "@/contexts/MagicAuthContext";
import { type AuthProviderKind } from "@/lib/magic";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface SignInSheetProps {
  open: boolean;
  onClose: () => void;
  /** Opens Privy's login modal (used for existing Privy accounts). */
  onPrivyLogin: () => void;
  /** Called once Magic email login finishes and the wallet is attached. */
  onMagicSuccess: () => void;
  /** Unused now that email-only is shown; kept for caller compatibility. */
  nextPath?: string;
}

async function lookupProvider(email: string): Promise<AuthProviderKind> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch("/api/auth/which", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
      signal: controller.signal,
    });
    if (!res.ok) return "privy";
    const data = (await res.json()) as { provider?: string };
    return data.provider === "magic" ? "magic" : "privy";
  } catch {
    return "privy";
  } finally {
    window.clearTimeout(timer);
  }
}

export default function SignInSheet({
  open,
  onClose,
  onPrivyLogin,
  onMagicSuccess,
}: SignInSheetProps) {
  const magic = useMagicAuth();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** Holds the checked email when no Privy account was found, so returning
   *  Google/Privy players never accidentally create a duplicate Magic wallet. */
  const [pendingMagicEmail, setPendingMagicEmail] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setError(null);
      setStatusNote(null);
      setBusy(false);
      setPendingMagicEmail(null);
    }
  }, [open]);

  if (!open || typeof document === "undefined") return null;

  const openPrivyDirect = () => {
    if (busy) return;
    setError(null);
    setStatusNote(null);
    setPendingMagicEmail(null);
    onClose();
    onPrivyLogin();
  };

  const handleConfirmMagic = async () => {
    if (!pendingMagicEmail || busy) return;
    setError(null);
    setStatusNote("Sending Magic login code…");
    setBusy(true);
    try {
      await magic.loginWithEmail(pendingMagicEmail);
      setBusy(false);
      setStatusNote(null);
      setPendingMagicEmail(null);
      onClose();
      onMagicSuccess();
    } catch (err) {
      setBusy(false);
      setStatusNote(null);
      setError(
        err instanceof Error && err.message
          ? err.message
          : "Sign-in was cancelled or failed. Try again.",
      );
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = email.trim().toLowerCase();
    if (!EMAIL_RE.test(cleaned)) {
      setError("Enter a valid email address.");
      return;
    }

    setError(null);
    setStatusNote("Checking your email…");
    setBusy(true);
    try {
      const provider = await lookupProvider(cleaned);
      if (provider === "privy") {
        setStatusNote("Existing account found — opening Privy sign-in…");
        await new Promise((r) => setTimeout(r, 450));
        setBusy(false);
        setStatusNote(null);
        onClose();
        onPrivyLogin();
        return;
      }
      // Pause for 1-tap confirmation before issuing a Magic code so returning
      // players who used Google or another email never spin up a duplicate wallet.
      setBusy(false);
      setStatusNote(null);
      setPendingMagicEmail(cleaned);
    } catch (err) {
      setBusy(false);
      setStatusNote(null);
      setError(
        err instanceof Error && err.message
          ? err.message
          : "Sign-in was cancelled or failed. Try again.",
      );
    }
  };

  return createPortal(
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
              disabled={busy}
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
            {pendingMagicEmail ? (
              <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                <div
                  style={{
                    padding: "12px 13px",
                    borderRadius: "12px",
                    background: "rgba(251, 191, 36, 0.12)",
                    border: "1px solid rgba(251, 191, 36, 0.42)",
                    color: "#fef3c7",
                    fontSize: "12px",
                    lineHeight: 1.45,
                  }}
                >
                  <div style={{ fontWeight: 800, marginBottom: "4px", color: "#fde68a" }}>
                    No older account found for {pendingMagicEmail}
                  </div>
                  If you already played before with <b>Google</b>, a wallet, or a different email, sign in with Google / Privy below so you don&apos;t create a second empty profile.
                </div>

                <button
                  type="button"
                  onClick={openPrivyDirect}
                  disabled={busy}
                  style={{
                    width: "100%",
                    padding: "13px 16px",
                    borderRadius: "12px",
                    border: "1.5px solid rgba(196, 181, 253, 0.55)",
                    background: "linear-gradient(160deg, #7c3aed 0%, #5b21b6 100%)",
                    color: "#fff",
                    fontSize: "12.5px",
                    fontWeight: 900,
                    letterSpacing: "0.06em",
                    cursor: busy ? "wait" : "pointer",
                    fontFamily: "inherit",
                  }}
                >
                  I ALREADY HAVE AN ACCOUNT (GOOGLE / PRIVY)
                </button>

                <button
                  type="button"
                  onClick={handleConfirmMagic}
                  disabled={busy}
                  style={{
                    width: "100%",
                    padding: "12px 16px",
                    borderRadius: "12px",
                    border: "1.5px solid rgba(255,255,255,0.3)",
                    background:
                      "linear-gradient(160deg, #6ee76e 0%, #22c55e 50%, #15803d 100%)",
                    color: "#fff",
                    fontSize: "12.5px",
                    fontWeight: 900,
                    letterSpacing: "0.06em",
                    cursor: busy ? "wait" : "pointer",
                    fontFamily: "inherit",
                    boxShadow: "0 6px 18px -4px rgba(34,197,94,0.45)",
                  }}
                >
                  {busy ? "SENDING CODE…" : "SEND MAGIC CODE (NEW / MAGIC ACCOUNT)"}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (busy) return;
                    setPendingMagicEmail(null);
                    setError(null);
                  }}
                  disabled={busy}
                  style={{
                    background: "transparent",
                    border: "none",
                    color: "rgba(221,214,254,0.8)",
                    fontSize: "12px",
                    fontWeight: 700,
                    cursor: busy ? "wait" : "pointer",
                    padding: "4px 0 0",
                    fontFamily: "inherit",
                  }}
                >
                  ← Try a different email
                </button>
              </div>
            ) : (
              <>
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
                    disabled={busy}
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
                    disabled={busy}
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
                      fontFamily: "inherit",
                      boxShadow: "0 6px 18px -4px rgba(34,197,94,0.5)",
                    }}
                  >
                    {busy ? "CHECKING…" : "CONTINUE WITH EMAIL"}
                  </button>
                </form>

                <div style={{ display: "flex", alignItems: "center", gap: "10px", margin: "2px 0" }}>
                  <div style={{ flex: 1, height: "1px", background: "rgba(167,139,250,0.22)" }} />
                  <span style={{ fontSize: "10.5px", fontWeight: 700, color: "rgba(221,214,254,0.65)", letterSpacing: "0.08em" }}>
                    OR
                  </span>
                  <div style={{ flex: 1, height: "1px", background: "rgba(167,139,250,0.22)" }} />
                </div>

                <button
                  type="button"
                  onClick={openPrivyDirect}
                  disabled={busy}
                  style={{
                    width: "100%",
                    padding: "11px 14px",
                    borderRadius: "12px",
                    border: "1.5px solid rgba(167,139,250,0.4)",
                    background: "rgba(124, 58, 237, 0.22)",
                    color: "#ede9fe",
                    fontSize: "12px",
                    fontWeight: 800,
                    letterSpacing: "0.04em",
                    cursor: busy ? "wait" : "pointer",
                    fontFamily: "inherit",
                  }}
                >
                  Returning player? Sign in with Google / Privy
                </button>
              </>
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
    </div>,
    document.body,
  );
}
