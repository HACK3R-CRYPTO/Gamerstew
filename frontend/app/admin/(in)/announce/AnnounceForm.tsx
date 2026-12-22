"use client";

// Broadcast Studio for GameArena admins: pick the kind ("What is new" vs "Announcement"),
// customize the CTA button label and destination page, load a ready-made template or
// auto-fill the push, and preview all three player surfaces live before sending.

import { useState } from "react";
import { points } from "@/components/WhatsNewModal";
import { sendAnnouncement } from "../actions";
import { C, input, button } from "@/components/admin/ui";

const PAGES: [string, string][] = [
  ["/dashboard", "Home"],
  ["/games/ladder", "Word Ladder"],
  ["/bowling", "Street Strike"],
  ["/world", "UP NEPA 3D"],
  ["/games/stack", "Stack Tower"],
  ["/games/rhythm", "Rhythm Rush"],
  ["/games/simon", "Simon Memory"],
  ["/leaderboard", "Ranks"],
  ["/friends", "Friends"],
  ["/watch", "Live rounds"],
  ["/profile", "Profile (their pet)"],
  ["/shop", "Shop"],
];

interface Template {
  label: string;
  kind: "whats_new" | "announcement";
  title: string;
  body: string;
  url: string;
  cta: string;
  pushTitle: string;
  pushBody: string;
}

const TEMPLATES: Template[] = [
  {
    label: "Word Rally + Spectating",
    kind: "whats_new",
    title: "New Word Ladder modes + live Street Strike view",
    body: "Word Ladder now has 3 new multiplayer modes: Word Rally (10-second turns), 3-Min Climb Race, and Sudden Death. In Street Strike, finishing early lets you watch your opponent bowl live. Left a room by mistake? Rejoin your seat mid-round.",
    url: "/games/ladder",
    cta: "Play Word Rally",
    pushTitle: "New: Word Rally + live opponent spectating",
    pushBody: "Challenge friends to 10-second Word Rally turns, 3-Min Climb, or Sudden Death in Word Ladder, and watch opponents bowl live in Street Strike.",
  },
  {
    label: "Daily Pot Live",
    kind: "announcement",
    title: "Today's Daily Pot is live",
    body: "Climb the board today and claim your share of the G$ pot. Every verified score counts on-chain with zero gas. Jump in before tonight's reset.",
    url: "/leaderboard",
    cta: "See today's pot",
    pushTitle: "Today's Daily Pot is open",
    pushBody: "Play now and climb the board before tonight's reset to win G$.",
  },
  {
    label: "Quick Heads-up",
    kind: "announcement",
    title: "Quick update from GameArena",
    body: "We just shipped performance upgrades across all games for smoother play on phones. Open the arena and test your best score today.",
    url: "/dashboard",
    cta: "Open arena",
    pushTitle: "Smoother play on GameArena",
    pushBody: "We just pushed speed and stability upgrades across every game. Jump in and play.",
  },
];

const D = '"Melon Pop", "Fredoka", system-ui, sans-serif';
const count = (n: number, max: number) => (
  <span style={{ fontSize: 12, fontWeight: 700, color: n > max ? C.bad : n > max * 0.9 ? C.warn : C.dim }}>
    {n} / {max}
  </span>
);
const label: React.CSSProperties = {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "baseline",
  fontSize: 13,
  fontWeight: 700,
  color: C.ink,
  margin: "12px 0 5px",
};

export default function AnnounceForm({
  canSend,
  devices,
}: {
  canSend: boolean;
  /** phones with notifications switched on right now; null when it could not be read */
  devices: { devices: number; players: number } | null;
}) {
  const [kind, setKind] = useState<"whats_new" | "announcement">("whats_new");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [cta, setCta] = useState("");
  const [pt, setPt] = useState("");
  const [pb, setPb] = useState("");
  const [url, setUrl] = useState("/games/ladder");
  const [customUrl, setCustomUrl] = useState("");
  const [live, setLive] = useState(false);
  const [pushOnly, setPushOnly] = useState(false);

  const effectiveUrl = url === "__custom__" ? customUrl.trim() || "/dashboard" : url;
  const customUrlBad = url === "__custom__" && (!/^\/[a-z0-9/_?=&.%+-]*$/i.test(customUrl.trim()) || customUrl.trim().startsWith("//") || customUrl.trim().startsWith("/admin"));
  const lines = points(body);
  const pushHalf = !!pt.trim() !== !!pb.trim();
  const bad = pushOnly
    ? !(pt.trim() && pb.trim()) || pt.length > 60 || pb.length > 160 || customUrlBad
    : !title.trim() || !body.trim() || title.length > 80 || body.length > 400 || cta.length > 28 || pt.length > 60 || pb.length > 160 || pushHalf || customUrlBad;
  const today = new Date().toLocaleDateString(undefined, { day: "numeric", month: "short" });

  const applyTemplate = (t: Template) => {
    setKind(t.kind);
    setTitle(t.title);
    setBody(t.body);
    setUrl(t.url);
    setCustomUrl("");
    setCta(t.cta);
    setPt(t.pushTitle);
    setPb(t.pushBody);
    setPushOnly(false);
  };

  const syncPushFromMessage = () => {
    if (title.trim()) setPt(title.trim().slice(0, 60));
    if (body.trim()) setPb(body.trim().slice(0, 160));
  };

  const clearAll = () => {
    setTitle("");
    setBody("");
    setCta("");
    setPt("");
    setPb("");
    setLive(false);
    setPushOnly(false);
  };

  const pillBtn = (active: boolean): React.CSSProperties => ({
    flex: 1,
    padding: "10px 12px",
    borderRadius: 12,
    border: active ? `1.5px solid ${C.accent}` : `1.5px solid ${C.line}`,
    background: active ? "#f3e8ff" : "#fff",
    color: active ? C.accent : C.ink,
    fontWeight: 800,
    fontSize: 13.5,
    cursor: "pointer",
    textAlign: "left",
  });

  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(330px, 1fr))", gap: 16, alignItems: "start" }}>
      <form action={sendAnnouncement} style={{ background: "#fff", borderRadius: 20, padding: 18, boxShadow: `0 0 0 1px ${C.line}` }}>
        <input type="hidden" name="kind" value={kind} />

        {/* Quick-fill templates */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 8 }}>
          <span style={{ fontSize: 12, fontWeight: 800, letterSpacing: "0.08em", color: C.dim }}>QUICK TEMPLATES</span>
          {(title || body || pt || pb) && (
            <button type="button" onClick={clearAll} style={{ border: "none", background: "none", color: C.dim, fontSize: 12, fontWeight: 700, cursor: "pointer", textDecoration: "underline" }}>
              Clear
            </button>
          )}
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 14 }}>
          {TEMPLATES.map((t) => (
            <button
              key={t.label}
              type="button"
              onClick={() => applyTemplate(t)}
              style={{
                padding: "7px 11px",
                borderRadius: 999,
                border: `1px solid ${C.line}`,
                background: C.soft,
                color: C.ink,
                fontSize: 12.5,
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              ✦ {t.label}
            </button>
          ))}
        </div>

        {/* Kind selector */}
        <div style={{ fontSize: 16, fontWeight: 800, color: C.ink }}>The message</div>
        <p style={{ margin: "4px 0 0", fontSize: 13, color: C.dim, lineHeight: 1.45 }}>
          It goes into every player&apos;s bell and pops up once on their home screen. Write short sentences: each one becomes a bullet line.
        </p>

        <div style={label}><span>Kind</span></div>
        <div style={{ display: "flex", gap: 8 }} role="radiogroup" aria-label="Announcement kind">
          <button type="button" role="radio" aria-checked={kind === "whats_new"} onClick={() => setKind("whats_new")} style={pillBtn(kind === "whats_new")}>
            <div>✨ What is new</div>
            <div style={{ fontSize: 11.5, fontWeight: 600, color: C.dim, marginTop: 2 }}>Feature drops &amp; game updates</div>
          </button>
          <button type="button" role="radio" aria-checked={kind === "announcement"} onClick={() => setKind("announcement")} style={pillBtn(kind === "announcement")}>
            <div>📣 Announcement</div>
            <div style={{ fontSize: 11.5, fontWeight: 600, color: C.dim, marginTop: 2 }}>Events, pots &amp; heads-ups</div>
          </button>
        </div>

        <div style={label}><span>Title</span>{count(title.length, 80)}</div>
        <input name="title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="New Word Ladder modes + live Street Strike view" style={input} />

        <div style={label}><span>Text</span>{count(body.length, 400)}</div>
        <textarea name="body" value={body} onChange={(e) => setBody(e.target.value)} rows={5} placeholder="Word Ladder now has 3 new multiplayer modes. In Street Strike, watch your opponent bowl live." style={{ ...input, resize: "vertical", lineHeight: 1.45, fontFamily: "inherit" }} />

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <div>
            <div style={label}><span>Button label</span>{count(cta.length, 28)}</div>
            <input name="cta" value={cta} onChange={(e) => setCta(e.target.value)} placeholder="Show me (default)" maxLength={32} style={input} />
          </div>
          <div>
            <div style={label}><span>Button opens</span></div>
            <select name="url" value={url} onChange={(e) => setUrl(e.target.value)} style={input}>
              {PAGES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              <option value="__custom__">Custom path…</option>
            </select>
          </div>
        </div>
        {url === "__custom__" && (
          <div style={{ marginTop: 8 }}>
            <input name="customUrl" value={customUrl} onChange={(e) => setCustomUrl(e.target.value)} placeholder="/games/ladder" style={input} />
            {customUrlBad && <div style={{ marginTop: 4, fontSize: 12, fontWeight: 700, color: C.bad }}>Path must start with / (not /admin or another site).</div>}
          </div>
        )}

        {/* Push section */}
        <div style={{ marginTop: 18, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
          <div style={{ fontSize: 16, fontWeight: 800, color: C.ink }}>
            The push <span style={{ fontWeight: 600, fontSize: 13, color: C.dim }}>optional</span>
          </div>
          <button
            type="button"
            disabled={!title.trim() && !body.trim()}
            onClick={syncPushFromMessage}
            style={{
              padding: "5px 10px",
              borderRadius: 999,
              border: `1px solid ${C.line}`,
              background: "#fff",
              color: C.accent,
              fontSize: 12,
              fontWeight: 700,
              cursor: !title.trim() && !body.trim() ? "default" : "pointer",
              opacity: !title.trim() && !body.trim() ? 0.45 : 1,
            }}
          >
            Auto-fill from message
          </button>
        </div>
        <p style={{ margin: "4px 0 0", fontSize: 13, color: C.dim, lineHeight: 1.45 }}>
          Sent to phones that allowed notifications. One hook, one line. Leave both empty to send no push.
        </p>
        <div style={{ marginTop: 8, padding: "9px 12px", borderRadius: 12, background: C.soft, fontSize: 13.5, color: C.ink }}>
          {devices ? (
            <><b>{devices.devices}</b> {devices.devices === 1 ? "phone has" : "phones have"} notifications switched on, from <b>{devices.players}</b> {devices.players === 1 ? "player" : "players"}.</>
          ) : (
            "Could not read how many phones have notifications on."
          )}
        </div>
        <label style={{ display: "flex", gap: 9, alignItems: "center", marginTop: 10, fontSize: 13.5, color: C.ink, cursor: "pointer" }}>
          <input type="checkbox" name="pushOnly" checked={pushOnly} onChange={(e) => setPushOnly(e.target.checked)} style={{ width: 17, height: 17 }} />
          <span><b>Only the push.</b> The news is already in the bell; send just the push for it.</span>
        </label>
        <div style={label}><span>Push title</span>{count(pt.length, 60)}</div>
        <input name="pushTitle" value={pt} onChange={(e) => setPt(e.target.value)} placeholder="New: Word Rally + live opponent spectating" style={input} />
        <div style={label}><span>Push text</span>{count(pb.length, 160)}</div>
        <textarea name="pushBody" value={pb} onChange={(e) => setPb(e.target.value)} rows={2} placeholder="Challenge friends to 10-second Word Rally turns, 3-Min Climb, or Sudden Death in Word Ladder." style={{ ...input, resize: "vertical", lineHeight: 1.4, fontFamily: "inherit" }} />
        {pushHalf && <div style={{ marginTop: 6, fontSize: 12.5, fontWeight: 700, color: C.bad }}>A push needs both a title and a text.</div>}

        <label style={{ display: "flex", gap: 10, alignItems: "flex-start", marginTop: 18, padding: 12, borderRadius: 14, background: C.soft, fontSize: 13.5, lineHeight: 1.4, color: C.ink, cursor: "pointer" }}>
          <input type="checkbox" name="live" checked={live} onChange={(e) => setLive(e.target.checked)} style={{ marginTop: 2, width: 18, height: 18, flex: "none" }} />
          <span><b>Everything in this message is live on gamearenahq.xyz.</b> It goes to every player and cannot be taken back.</span>
        </label>
        <button type="submit" disabled={!canSend || bad || !live} style={{ ...button, width: "100%", marginTop: 12, padding: "13px 16px", fontSize: 15, opacity: !canSend || bad || !live ? 0.45 : 1, cursor: !canSend || bad || !live ? "default" : "pointer" }}>
          {pushOnly ? "Send the push" : "Send to every player"}
        </button>
        {!canSend && <div style={{ marginTop: 8, fontSize: 12.5, color: C.dim }}>Only an Admin or a Super Admin can send. You can write and preview.</div>}
      </form>

      {/* Live 3-Way Preview */}
      <div style={{ display: "grid", gap: 14 }}>
        <div>
          <div style={{ fontSize: 12, fontWeight: 800, letterSpacing: "0.12em", color: C.dim, marginBottom: 6 }}>1. THE POP-UP · ONCE, ON THE HOME SCREEN</div>
          <div style={{ maxWidth: 360, borderRadius: 26, overflow: "hidden", background: "#fff", boxShadow: "0 14px 40px rgba(27,13,66,0.22)", opacity: pushOnly ? 0.45 : 1 }}>
            <div style={{ position: "relative", height: 126, background: "radial-gradient(120% 130% at 20% 0%, #8b5cf6 0%, #6d28d9 45%, #3b0f8f 100%)" }}>
              <div style={{ position: "absolute", left: "50%", bottom: 12, width: 132, height: 82, marginLeft: -66 }}>
                <div style={{ position: "absolute", inset: 0, borderRadius: 13, background: "#ede4ff" }} />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/pets/m/baby-joy.webp" alt="" style={{ position: "absolute", left: "50%", bottom: 20, width: 84, height: 84, marginLeft: -42 }} />
                <div style={{ position: "absolute", inset: 0, borderRadius: 13, background: "linear-gradient(180deg, #fff, #f3ecff)", clipPath: "polygon(0 28%, 50% 72%, 100% 28%, 100% 100%, 0 100%)" }} />
              </div>
            </div>
            <div style={{ padding: "14px 16px 16px", fontFamily: '"Fredoka", system-ui, sans-serif' }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <b style={{ padding: "3px 9px", borderRadius: 999, background: kind === "announcement" ? "#e0e7ff" : "#fde68a", color: "#3b0764", fontSize: 9.5, letterSpacing: "0.12em" }}>
                  {kind === "announcement" ? "ANNOUNCEMENT" : "NEW FROM GAMEARENA"}
                </b>
                <span style={{ fontSize: 11.5, color: "rgba(34,16,79,0.56)" }}>{today}</span>
              </div>
              <div style={{ fontFamily: D, fontSize: 22, lineHeight: 1.12, color: "#22104f", marginTop: 8 }}>{title || "Your title"}</div>
              {(lines.length ? lines : ["Your text, one sentence to a line."]).map((l, i) => (
                <div key={i} style={{ display: "flex", gap: 8, marginTop: 8, fontSize: 13.5, lineHeight: 1.4, color: "rgba(34,16,79,0.84)" }}>
                  <i style={{ flex: "none", width: 19, height: 19, borderRadius: "50%", display: "grid", placeItems: "center", background: "#ede4ff", color: "#6d28d9", fontStyle: "normal", fontSize: 11, fontWeight: 800 }}>✓</i>
                  <span>{l}</span>
                </div>
              ))}
              <div style={{ marginTop: 14, padding: "12px 0", borderRadius: 14, textAlign: "center", background: "linear-gradient(180deg, #7c3aed, #6d28d9)", color: "#fff", fontFamily: D, fontSize: 17 }}>
                {cta.trim() || "Show me"}
              </div>
              <div style={{ marginTop: 8, textAlign: "center", fontSize: 11.5, color: "rgba(34,16,79,0.56)" }}>
                Opens {PAGES.find(([v]) => v === effectiveUrl)?.[1] ?? effectiveUrl}. Stays in the bell.
              </div>
            </div>
          </div>
          {body.length > 0 && lines.length > 6 && <div style={{ marginTop: 6, fontSize: 12.5, fontWeight: 700, color: C.warn }}>Only the first six sentences are shown as lines.</div>}
        </div>

        <div>
          <div style={{ fontSize: 12, fontWeight: 800, letterSpacing: "0.12em", color: C.dim, marginBottom: 6 }}>2. IN THE BELL INBOX</div>
          <div style={{ maxWidth: 360, display: "flex", gap: 10, padding: 12, borderRadius: 18, background: "#fff", boxShadow: `0 0 0 1px ${C.line}`, opacity: pushOnly ? 0.45 : 1 }}>
            <span style={{ flex: "none", width: 36, height: 36, borderRadius: 12, display: "grid", placeItems: "center", background: "#f3e8ff", fontSize: 18 }}>
              {kind === "announcement" ? "📣" : "✨"}
            </span>
            <span style={{ minWidth: 0 }}>
              <span style={{ display: "block", fontSize: 10.5, fontWeight: 800, letterSpacing: "0.08em", color: C.accent }}>
                {kind === "announcement" ? "GAMEARENA" : "WHAT'S NEW"} · {today}
              </span>
              <b style={{ display: "block", fontSize: 14, color: C.ink, marginTop: 1 }}>{title || "Your title"}</b>
              <span style={{ display: "block", fontSize: 12.5, color: C.dim, lineHeight: 1.35, marginTop: 2 }}>{body || "Your message shows up here under From GameArena."}</span>
            </span>
          </div>
        </div>

        <div>
          <div style={{ fontSize: 12, fontWeight: 800, letterSpacing: "0.12em", color: C.dim, marginBottom: 6 }}>3. THE PUSH · ON THEIR PHONE</div>
          <div style={{ maxWidth: 360, display: "flex", gap: 10, padding: 12, borderRadius: 18, background: "#fff", boxShadow: `0 0 0 1px ${C.line}`, opacity: pt || pb ? 1 : 0.5 }}>
            <span style={{ flex: "none", width: 38, height: 38, borderRadius: 10, display: "grid", placeItems: "center", background: "linear-gradient(140deg, #fbbf24, #f472b6 60%, #7c3aed)", fontFamily: D, fontSize: 20, color: "#1b0d42" }}>G</span>
            <span style={{ minWidth: 0 }}>
              <b style={{ display: "block", fontSize: 14, color: C.ink }}>{pt || "No push will be sent"}</b>
              <span style={{ fontSize: 13, color: C.dim, lineHeight: 1.35 }}>{pb || "Fill both push fields or click Auto-fill."}</span>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
