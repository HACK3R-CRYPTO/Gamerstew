"use client";

import { Magic } from "magic-sdk";
import { OAuthExtension } from "@magic-ext/oauth2";

// ─── Browser-side Magic singleton ────────────────────────────────────────────
// Only active when NEXT_PUBLIC_MAGIC_API_KEY is set. Until the owner adds the
// publishable key to .env / Vercel, getMagic() returns null and every sign-in
// path falls back cleanly to Privy.

export const MAGIC_API_KEY = process.env.NEXT_PUBLIC_MAGIC_API_KEY || "";
export const MAGIC_ENABLED = MAGIC_API_KEY.length > 0;

export const CELO_CHAIN_ID = 42220;
export const CELO_RPC_URL = "https://forno.celo.org";

export type MagicInstance = Magic<[OAuthExtension]>;

let instance: MagicInstance | null = null;

export function getMagic(): MagicInstance | null {
  if (typeof window === "undefined" || !MAGIC_ENABLED) return null;
  if (!instance) {
    instance = new Magic(MAGIC_API_KEY, {
      network: {
        rpcUrl: CELO_RPC_URL,
        chainId: CELO_CHAIN_ID,
      },
      extensions: [new OAuthExtension()],
    });
  }
  return instance;
}

export function extractMagicAddress(
  info: { wallets?: { ethereum?: { publicAddress?: string | null } }; publicAddress?: string | null } | null | undefined,
): string | null {
  return info?.wallets?.ethereum?.publicAddress ?? info?.publicAddress ?? null;
}

// ─── Remembered sign-in provider ─────────────────────────────────────────────
// Avoids asking returning players to type their email before Google sign-in
// or re-checking Privy on every visit. Cleared on explicit log out.

export type AuthProviderKind = "privy" | "magic";

const PROVIDER_STORAGE_KEY = "ga_auth_provider";

export function getRememberedProvider(): AuthProviderKind | null {
  if (typeof window === "undefined") return null;
  try {
    const v = window.localStorage.getItem(PROVIDER_STORAGE_KEY);
    return v === "privy" || v === "magic" ? v : null;
  } catch {
    return null;
  }
}

export function setRememberedProvider(kind: AuthProviderKind | null): void {
  if (typeof window === "undefined") return;
  try {
    if (kind) window.localStorage.setItem(PROVIDER_STORAGE_KEY, kind);
    else window.localStorage.removeItem(PROVIDER_STORAGE_KEY);
  } catch {
    // Private browsing or disabled storage — non-fatal.
  }
}
