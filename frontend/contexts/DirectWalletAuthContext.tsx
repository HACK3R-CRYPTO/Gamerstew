"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useAccount, useConnect, useDisconnect, useSignMessage } from "wagmi";
import { getAddress } from "viem";

const STORAGE_KEY = "ga_wallet_session";

type StoredSession = {
  token: string;
  address: string;
  exp: number;
};

export function hasInjectedWallet(): boolean {
  if (typeof window === "undefined") return false;
  const eth = (window as unknown as { ethereum?: { isMiniPay?: boolean } }).ethereum;
  return Boolean(eth && !eth.isMiniPay);
}

function readStoredSession(): StoredSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredSession>;
    if (
      typeof parsed.token === "string" &&
      typeof parsed.address === "string" &&
      typeof parsed.exp === "number" &&
      parsed.exp > Date.now()
    ) {
      return { token: parsed.token, address: parsed.address, exp: parsed.exp };
    }
    window.localStorage.removeItem(STORAGE_KEY);
    return null;
  } catch {
    return null;
  }
}

function writeStoredSession(session: StoredSession | null): void {
  if (typeof window === "undefined") return;
  try {
    if (session) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    else window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // non-fatal
  }
}

export type DirectWalletAuthValue = {
  ready: boolean;
  authenticated: boolean;
  address: string | null;
  loginWithInjectedWallet: () => Promise<string>;
  logout: () => Promise<void>;
  getAccessToken: () => Promise<string | null>;
};

const DirectWalletAuthContext = createContext<DirectWalletAuthValue>({
  ready: true,
  authenticated: false,
  address: null,
  loginWithInjectedWallet: async () => {
    throw new Error("DirectWalletAuthProvider missing");
  },
  logout: async () => {},
  getAccessToken: async () => null,
});

export function DirectWalletAuthProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<StoredSession | null>(null);

  const { address: wagmiAddress, connector: activeConnector } = useAccount();
  const { connectors, connectAsync } = useConnect();
  const { disconnectAsync } = useDisconnect();
  const { signMessageAsync } = useSignMessage();

  useEffect(() => {
    setSession(readStoredSession());
    setReady(true);
  }, []);

  // If the user switches accounts in MetaMask/Rabby, drop the old wallet
  // session immediately so we never send a token for a different address.
  useEffect(() => {
    if (!session || !wagmiAddress) return;
    if (wagmiAddress.toLowerCase() !== session.address.toLowerCase()) {
      writeStoredSession(null);
      setSession(null);
    }
  }, [session, wagmiAddress]);

  const loginWithInjectedWallet = useCallback(async (): Promise<string> => {
    const injectedConn = connectors.find((c) => c.id === "injected");
    if (!injectedConn) {
      throw new Error("No browser wallet extension found");
    }

    let addr = wagmiAddress;
    if (!addr || activeConnector?.id !== "injected") {
      const res = await connectAsync({ connector: injectedConn });
      addr = res.accounts[0];
    }
    if (!addr) throw new Error("No wallet account returned");

    const checksummed = getAddress(addr);
    const lower = checksummed.toLowerCase();
    const message = `Sign in to GameArena\nWallet: ${lower}\nTimestamp: ${Date.now()}`;

    const signature = await signMessageAsync({
      account: checksummed,
      message,
    });

    const resp = await fetch("/api/auth/wallet", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ address: checksummed, message, signature }),
    });

    const data = (await resp.json().catch(() => ({}))) as {
      token?: string;
      exp?: number;
      error?: string;
    };

    if (!resp.ok || !data.token || !data.exp) {
      throw new Error(data.error || "Wallet sign-in failed");
    }

    const next: StoredSession = {
      token: data.token,
      address: checksummed,
      exp: data.exp,
    };
    writeStoredSession(next);
    setSession(next);
    return checksummed;
  }, [connectors, wagmiAddress, activeConnector, connectAsync, signMessageAsync]);

  const logout = useCallback(async () => {
    writeStoredSession(null);
    setSession(null);
    if (activeConnector?.id === "injected") {
      try {
        await disconnectAsync();
      } catch {
        // best-effort
      }
    }
  }, [activeConnector, disconnectAsync]);

  const getAccessToken = useCallback(async (): Promise<string | null> => {
    if (!session) return null;
    if (Date.now() > session.exp) {
      writeStoredSession(null);
      setSession(null);
      return null;
    }
    return session.token;
  }, [session]);

  const authenticated = Boolean(session && Date.now() <= session.exp);

  const value = useMemo<DirectWalletAuthValue>(
    () => ({
      ready,
      authenticated,
      address: authenticated ? session!.address : null,
      loginWithInjectedWallet,
      logout,
      getAccessToken,
    }),
    [ready, authenticated, session, loginWithInjectedWallet, logout, getAccessToken],
  );

  return (
    <DirectWalletAuthContext.Provider value={value}>
      {children}
    </DirectWalletAuthContext.Provider>
  );
}

export function useDirectWalletAuth(): DirectWalletAuthValue {
  return useContext(DirectWalletAuthContext);
}

