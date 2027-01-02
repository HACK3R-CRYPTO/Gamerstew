import { tokenPrimaryWallet } from "@/lib/server/authProof";
import { verifyMessage } from "viem";

const backend = process.env.BACKEND_URL || "http://localhost:3005";
const unavailable = "Standings are unavailable. Please retry.";
const reply = (data: unknown, status = 200) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });

async function request(
  action: "public" | "view" | "register",
  wallet?: string,
  referrer?: string,
) {
  const secret = process.env.INTERNAL_SECRET;
  if (action !== "public" && !secret) return reply({ error: unavailable }, 503);
  try {
    const url =
      action === "public" ? "/api/kickoff" : "/internal/kickoff/" + action;
    const res = await fetch(backend + url, {
      cache: "no-store",
      signal: AbortSignal.timeout(action === "public" ? 6000 : 12000),
      redirect: "error",
      ...(action === "public"
        ? { headers: { "x-internal-secret": secret ?? "" } }
        : {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-internal-secret": secret!,
            },
            body: JSON.stringify({ wallet, referrer }),
          }),
    });
    if (!res.ok) {
      if (res.status === 403)
        return reply({ error: "Verify your GamePass before entering." }, 403);
      if (res.status === 409) {
        const { code } = await res.json();
        if (code === "invalid_invite")
          return reply(
            {
              code,
              error:
                "This invite is ineligible. You can still enter on your own.",
            },
            409,
          );
        if (code === "mint_pending")
          return reply(
            {
              code,
              error: "Your GamePass hasn’t synced yet. Try again in a minute.",
            },
            409,
          );
        return reply({ code: "closed", error: "Registration is closed." }, 409);
      }
      return reply({ error: unavailable }, 503);
    }
    const data = await res.json();
    if (
      !["draft", "registration", "live", "ended"].includes(data?.phase) ||
      !Array.isArray(data.gameplay) ||
      !Array.isArray(data.invites) ||
      !Array.isArray(data.games)
    )
      return reply({ error: unavailable }, 503);
    if (action !== "public") return reply(data);
    const {phase,startsAt,endsAt,day,games,entrants,gameplay,invites} = data;
    return Response.json({phase,startsAt,endsAt,day,games,entrants,gameplay,invites,me:null}, {
      headers: {"Cache-Control":"public, max-age=0, s-maxage=5, stale-while-revalidate=5"},
    });
  } catch {
    return reply({ error: unavailable }, 503);
  }
}

export async function GET() {
  return request("public");
}

async function verifyMiniPayKickoffSig(
  sig: string | null,
  message: string | null,
  wallet: string,
  action: "view" | "register",
  referrer?: string,
): Promise<boolean> {
  if (!sig || !message) return false;
  try {
    const parts = message.split("|");
    if (parts.length !== (action === "register" ? 5 : 4) || parts[0] !== "GameArena" || parts[1] !== "kickoff") return false;
    if (action === "register" && parts[4] !== (referrer ?? "direct")) return false;
    if (parts[2] !== action) return false;
    if (!/^\d+$/.test(parts[3])) return false;
    const ts = Number(parts[3]);
    const maxAgeMs = action === "register" ? 5 * 60 * 1000 : 30 * 60 * 1000;
    if (!Number.isFinite(ts) || Math.abs(Date.now() - ts) > maxAgeMs) return false;
    return await verifyMessage({
      address: wallet as `0x${string}`,
      message,
      signature: sig as `0x${string}`,
    });
  } catch {
    return false;
  }
}

// Never trust a connected address alone, including an injected browser wallet.
export async function POST(req: Request) {
  const token = req.headers.get("authorization")?.match(/^Bearer (.+)$/)?.[1];
  const miniSig = req.headers.get("x-minipay-sig");
  const miniMsg = req.headers.get("x-minipay-msg");
  const wallet = req.headers.get("x-player")?.toLowerCase();
  const action = req.headers.get("x-event-action");
  if (action !== "view" && action !== "register")
    return reply({ error: "Unknown action." }, 400);
  if (!wallet || !/^0x[0-9a-f]{40}$/.test(wallet)) {
    return reply(
      { error: "Sign in again to confirm your player account." },
      401,
    );
  }
  const referrer = req.headers.get("x-invite") ?? undefined;
  const authed = token
    ? await tokenPrimaryWallet(token, wallet).catch(() => false)
    : await verifyMiniPayKickoffSig(miniSig, miniMsg, wallet, action, referrer);
  if (!authed) {
    return reply(
      { error: "Sign in again to confirm your player account." },
      401,
    );
  }
  if (referrer !== undefined && !/^[a-f0-9]{32}$/.test(referrer))
    return reply(
      { error: "Invalid invite link.", code: "invalid_invite" },
      409,
    );
  return request(action, wallet, action === "register" ? referrer : undefined);
}
