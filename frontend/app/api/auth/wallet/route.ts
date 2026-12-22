import { NextResponse } from "next/server";
import { verifyMessage } from "viem";
import { originAllowed } from "@/lib/walletProof";
import { issueWalletToken } from "@/lib/server/authProof";

// ─── Direct own-wallet sign-in (MetaMask, Rabby, etc.) ───────────────────────
// Lets players who already have a browser wallet sign in with a single
// personal_sign message instead of passing through Privy (so they are never
// billed as Privy MAUs and never get an unwanted embedded wallet).

const ADDR_RE = /^0x[0-9a-fA-F]{40}$/;
const SIG_RE = /^0x[0-9a-fA-F]+$/;
const MAX_AGE_MS = 5 * 60 * 1000;

function parseSignInMessage(message: string, expectedLower: string): number | null {
  const lines = message.split("\n");
  if (lines.length !== 3) return null;
  if (lines[0] !== "Sign in to GameArena") return null;
  if (lines[1] !== `Wallet: ${expectedLower}`) return null;
  if (!lines[2].startsWith("Timestamp: ")) return null;
  const ts = Number(lines[2].slice("Timestamp: ".length));
  if (!Number.isFinite(ts)) return null;
  return ts;
}

export async function POST(req: Request) {
  if (!originAllowed(req)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  let body: { address?: unknown; message?: unknown; signature?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const address = typeof body.address === "string" ? body.address : "";
  const message = typeof body.message === "string" ? body.message : "";
  const signature = typeof body.signature === "string" ? body.signature : "";

  if (!ADDR_RE.test(address) || !SIG_RE.test(signature)) {
    return NextResponse.json({ error: "Invalid wallet or signature" }, { status: 400 });
  }

  const lower = address.toLowerCase();
  const ts = parseSignInMessage(message, lower);
  if (ts === null || Math.abs(Date.now() - ts) > MAX_AGE_MS) {
    return NextResponse.json({ error: "Sign-in message expired. Try again." }, { status: 400 });
  }

  try {
    const valid = await verifyMessage({
      address: address as `0x${string}`,
      message,
      signature: signature as `0x${string}`,
    });
    if (!valid) {
      return NextResponse.json({ error: "Signature does not match wallet" }, { status: 401 });
    }
  } catch {
    return NextResponse.json({ error: "Could not verify signature" }, { status: 401 });
  }

  try {
    const { token, exp } = issueWalletToken(lower);
    return NextResponse.json({ token, address: lower, exp });
  } catch {
    return NextResponse.json({ error: "Server auth misconfigured" }, { status: 500 });
  }
}

