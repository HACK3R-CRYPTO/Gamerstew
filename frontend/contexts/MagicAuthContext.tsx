"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useAccount, useConfig, useConnect, useDisconnect } from "wagmi";
import { getAddress } from "viem";
import {
  extractMagicAddress,
  getMagic,
  getRememberedProvider,
  MAGIC_ENABLED,
  setRememberedProvider,
} from "@/lib/magic";
import { MAGIC_CONNECTOR_ID, magicConnector } from "@/lib/magicConnector";

const MAGIC_PREFIX = "magic:";
const OAUTH_NEXT_KEY = "ga_magic_oauth_next";

export type MagicAuthValue = {
  ready: boolean;
  authenticated: boolean;
  address: string | null;
  email: string | null;
  /** True while completing a Google OAuth redirect back to /connect. */
  completingOAuth: boolean;
  oauthError: string | null;
  loginWithEmail: (email: string) => Promise<string>;
  loginWithGoogle: (nextPath?: string) => Promise<void>;
  logout: () => Promise<void>;
  /** Returns "magic:<didToken>" for the server's lib/server/authProof.ts. */
  getAccessToken: () => Promise<string | null>;
  consumeOAuthNext: () => string | null;
  /** Ensures Magic's wagmi connector is registered and connected before on-chain writes. */
  ensureWagmiConnected: () => Promise<boolean>;
  /** Opens Magic's isolated secure modal so the user can reveal/copy their EVM private key. */
  exportWallet: () => Promise<void>;
};

const MagicAuthContext = createContext<MagicAuthValue>({
  ready: true,
  authenticated: false,
  address: null,
  email: null,
  completingOAuth: false,
  oauthError: null,
  loginWithEmail: async () => {
    throw new Error("MagicAuthProvider missing");
  },
  loginWithGoogle: async () => {
    throw new Error("MagicAuthProvider missing");
  },
  logout: async () => {},
  getAccessToken: async () => null,
  consumeOAuthNext: () => null,
  ensureWagmiConnected: async () => false,
  exportWallet: async () => {},
});

function hasMagicOAuthParams(): boolean {
  if (typeof window === "undefined") return false;
  const sp = new URLSearchParams(window.location.search);
  return sp.has("magic_credential") || sp.has("magic_oauth_request_id");
}

function stripMagicOAuthParams(): void {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  let changed = false;
  for (const key of [
    "magic_credential",
    "magic_oauth_request_id",
    "provider",
    "state",
    "code",
    "scope",
    "authuser",
    "prompt",
  ]) {
    if (url.searchParams.has(key)) {
      url.searchParams.delete(key);
      changed = true;
    }
  }
  if (changed) {
    window.history.replaceState(null, "", url.pathname + (url.search || ""));
  }
}

export function MagicAuthProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(!MAGIC_ENABLED);
  const [authenticated, setAuthenticated] = useState(false);
  const [address, setAddress] = useState<string | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  const [completingOAuth, setCompletingOAuth] = useState(false);
  const [oauthError, setOauthError] = useState<string | null>(null);

  const config = useConfig();
  const { address: wagmiAddress, connector: activeConnector } = useAccount();
  const { connectors, connectAsync } = useConnect();
  const { disconnectAsync } = useDisconnect();
  const initStarted = useRef(false);

  const attachWagmi = useCallback(async (): Promise<boolean> => {
    let magicConn =
      config.connectors.find((c) => c.id === MAGIC_CONNECTOR_ID) ??
      connectors.find((c) => c.id === MAGIC_CONNECTOR_ID);

    // Defense-in-depth: if anything ever removed the Magic connector from
    // wagmi's store, re-register it before connecting.
    if (!magicConn) {
      const setupConn = config._internal.connectors.setup(magicConnector());
      config._internal.connectors.setState((prev) => [
        ...prev.filter((c) => c.id !== MAGIC_CONNECTOR_ID),
        setupConn,
      ]);
      magicConn = setupConn;
    }

    try {
      await config.storage?.removeItem(`${MAGIC_CONNECTOR_ID}.disconnected`);
    } catch {
      // non-fatal
    }

    // Already connected with the Magic connector.
    if (
      config.state.status === "connected" &&
      config.state.current === magicConn.uid
    ) {
      return true;
    }

    try {
      await connectAsync({ connector: magicConn });
      return true;
    } catch {
      // Already connected or transient error — check actual wagmi state.
      return (
        config.state.status === "connected" &&
        config.state.current === magicConn.uid
      );
    }
  }, [config, connectors, connectAsync]);

  const syncFromMagic = useCallback(async () => {
    const magic = getMagic();
    if (!magic) return null;
    const info = await magic.user.getInfo();
    const rawAddr = extractMagicAddress(info);
    if (!rawAddr) return null;
    const checksummed = getAddress(rawAddr);
    setAuthenticated(true);
    setAddress(checksummed);
    setEmail(info.email ?? null);
    setRememberedProvider("magic");
    await attachWagmi();
    return checksummed;
  }, [attachWagmi]);

  // Restore an existing Magic session or finish a Google OAuth redirect.
  useEffect(() => {
    if (!MAGIC_ENABLED || initStarted.current) return;
    initStarted.current = true;

    let cancelled = false;
    (async () => {
      const magic = getMagic();
      if (!magic) {
        if (!cancelled) setReady(true);
        return;
      }

      try {
        if (hasMagicOAuthParams()) {
          if (!cancelled) setCompletingOAuth(true);
          try {
            await magic.oauth2.getRedirectResult();
            stripMagicOAuthParams();
            if (!cancelled) await syncFromMagic();
          } catch (err) {
            stripMagicOAuthParams();
            if (!cancelled) {
              setOauthError(
                err instanceof Error ? err.message : "Google sign-in failed",
              );
            }
          } finally {
            if (!cancelled) setCompletingOAuth(false);
          }
        } else if (getRememberedProvider() === "magic") {
          // Only probe the Magic iframe for returning Magic users, and cap it
          // at 3.5s so blocked 3rd-party cookies or slow networks never freeze
          // `useAuth().ready = false` across the app.
          const loggedIn = await Promise.race<boolean>([
            magic.user.isLoggedIn().catch(() => false),
            new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 3500)),
          ]);
          if (loggedIn && !cancelled) await syncFromMagic();
        }
      } catch {
        // Magic iframe unreachable or blocked — treat as signed out.
      } finally {
        if (!cancelled) setReady(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [syncFromMagic]);

  // Keep wagmi attached when Magic is authenticated but wagmi dropped its
  // connector (e.g. after a tab reload before wagmi hydrated).
  useEffect(() => {
    if (!ready || !authenticated || !address) return;
    if (wagmiAddress?.toLowerCase() === address.toLowerCase()) return;
    if (activeConnector && activeConnector.id !== MAGIC_CONNECTOR_ID) return;
    attachWagmi();
  }, [ready, authenticated, address, wagmiAddress, activeConnector, attachWagmi]);

  const loginWithEmail = useCallback(
    async (rawEmail: string): Promise<string> => {
      const magic = getMagic();
      if (!magic) throw new Error("Magic sign-in is not configured yet");
      const trimmed = rawEmail.trim().toLowerCase();
      await magic.auth.loginWithEmailOTP({ email: trimmed });
      const addr = await syncFromMagic();
      if (!addr) throw new Error("Could not load Magic wallet");
      return addr;
    },
    [syncFromMagic],
  );

  const loginWithGoogle = useCallback(async (nextPath?: string) => {
    const magic = getMagic();
    if (!magic) throw new Error("Magic sign-in is not configured yet");
    if (nextPath && typeof window !== "undefined") {
      try {
        window.sessionStorage.setItem(OAUTH_NEXT_KEY, nextPath);
      } catch {
        // non-fatal
      }
    }
    const redirectURI = `${window.location.origin}/connect`;
    await magic.oauth2.loginWithRedirect({
      provider: "google",
      redirectURI,
    });
  }, []);

  const logout = useCallback(async () => {
    const magic = getMagic();
    if (magic) {
      try {
        if (await magic.user.isLoggedIn()) {
          await magic.user.logout();
        }
      } catch {
        // best-effort
      }
    }
    if (activeConnector?.id === MAGIC_CONNECTOR_ID) {
      try {
        await disconnectAsync();
      } catch {
        // best-effort
      }
    }
    setAuthenticated(false);
    setAddress(null);
    setEmail(null);
    setOauthError(null);
  }, [activeConnector, disconnectAsync]);

  const getAccessToken = useCallback(async (): Promise<string | null> => {
    if (!authenticated) return null;
    const magic = getMagic();
    if (!magic) return null;
    try {
      const didToken = await magic.user.getIdToken({ lifespan: 900 });
      return didToken ? `${MAGIC_PREFIX}${didToken}` : null;
    } catch {
      return null;
    }
  }, [authenticated]);

  const consumeOAuthNext = useCallback((): string | null => {
    if (typeof window === "undefined") return null;
    try {
      const val = window.sessionStorage.getItem(OAUTH_NEXT_KEY);
      if (val) window.sessionStorage.removeItem(OAUTH_NEXT_KEY);
      return val;
    } catch {
      return null;
    }
  }, []);

  const exportWallet = useCallback(async () => {
    const magic = getMagic();
    if (!magic || !authenticated) return;
    await magic.user.revealEVMPrivateKey();
  }, [authenticated]);

  const value = useMemo<MagicAuthValue>(
    () => ({
      ready,
      authenticated,
      address,
      email,
      completingOAuth,
      oauthError,
      loginWithEmail,
      loginWithGoogle,
      logout,
      getAccessToken,
      consumeOAuthNext,
      ensureWagmiConnected: attachWagmi,
      exportWallet,
    }),
    [
      ready,
      authenticated,
      address,
      email,
      completingOAuth,
      oauthError,
      loginWithEmail,
      loginWithGoogle,
      logout,
      getAccessToken,
      consumeOAuthNext,
      attachWagmi,
      exportWallet,
    ],
  );

  return (
    <MagicAuthContext.Provider value={value}>
      {children}
    </MagicAuthContext.Provider>
  );
}

export function useMagicAuth(): MagicAuthValue {
  return useContext(MagicAuthContext);
}
