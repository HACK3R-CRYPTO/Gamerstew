import { NextRequest, NextResponse } from "next/server";

// Public, read-only aggregate metrics endpoint for Milestone 1 (/impact).
// Proxies games-backend /internal/public/metrics with INTERNAL_SECRET so the
// secret never reaches the browser, and exposes strictly aggregate on-chain &
// verification metrics (zero PII, zero wallet addresses) with 5-minute edge cache.

export const dynamic = "force-dynamic";

const ALLOWED_DAYS = new Set(["7", "30", "90", "365"]);

export async function GET(req: NextRequest) {
  const rawDays = req.nextUrl.searchParams.get("days") ?? "30";
  const days = ALLOWED_DAYS.has(rawDays) ? rawDays : "30";
  const backend = process.env.BACKEND_URL || process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:3005";

  try {
    const r = await fetch(`${backend}/internal/public/metrics?days=${days}`, {
      cache: "no-store",
      headers: { "x-internal-secret": process.env.INTERNAL_SECRET || "" },
      signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) {
      console.warn(`[public-metrics] backend responded ${r.status}`);
      return NextResponse.json({ error: "metrics_unavailable" }, { status: 503 });
    }
    const data = await r.json();
    return NextResponse.json(data, {
      headers: {
        "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
      },
    });
  } catch {
    return NextResponse.json({ error: "metrics_unreachable" }, { status: 503 });
  }
}

