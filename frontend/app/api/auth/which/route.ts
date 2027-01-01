import { NextResponse } from "next/server";
import { PrivyClient } from "@privy-io/server-auth";
import { originAllowed } from "@/lib/walletProof";

// ─── Email → sign-in provider lookup ─────────────────────────────────────────
// Asks Privy whether an email already has a GameArena account (a read lookup,
// not a login, so Privy does not bill it as an active user).
//   · Existing Privy user → "privy" (their GamePass, G$ and scores live there)
//   · New email           → "magic" (cheaper per active wallet)
//
// Fails safe to "privy" if Magic isn't configured or if the lookup errors, so
// an existing player is never accidentally routed to a fresh empty wallet.

let privy: PrivyClient | null = null;
const privyClient = () =>
  (privy ??= new PrivyClient(
    process.env.NEXT_PUBLIC_PRIVY_APP_ID!,
    process.env.PRIVY_APP_SECRET!,
  ));

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(req: Request) {
  if (!originAllowed(req)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  // If Magic is not configured on both client and server, always route to Privy.
  if (!process.env.NEXT_PUBLIC_MAGIC_API_KEY || !process.env.MAGIC_SECRET_KEY) {
    return NextResponse.json({ provider: "privy" as const });
  }

  let body: { email?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!EMAIL_RE.test(email)) {
    return NextResponse.json({ error: "Enter a valid email address" }, { status: 400 });
  }

  try {
    const existing = await privyClient().getUserByEmail(email);
    if (existing) {
      return NextResponse.json({ provider: "privy" as const });
    }
    // Check bulk email filter first.
    const matches = await privyClient().getUsers({ emails: [email] });
    if (matches.length > 0) {
      return NextResponse.json({ provider: "privy" as const });
    }
    // Also run Privy's full-text searchTerm lookup because `{ emails: [...] }`
    // only searches `email` linked accounts and misses players who signed up
    // with "Continue with Google" (google_oauth) or Apple (apple_oauth).
    const searched = await privyClient().getUsers(email);
    const hasOAuthEmailMatch = searched.some((u) => {
      const linked = (u.linkedAccounts ?? []) as Array<{
        address?: string;
        email?: string;
      }>;
      return linked.some(
        (a) =>
          a.address?.toLowerCase() === email ||
          a.email?.toLowerCase() === email,
      );
    });
    if (hasOAuthEmailMatch) {
      return NextResponse.json({ provider: "privy" as const });
    }
    return NextResponse.json({ provider: "magic" as const });
  } catch {
    // Fail safe to Privy so existing players are never sent to a new wallet.
    return NextResponse.json({ provider: "privy" as const });
  }
}

