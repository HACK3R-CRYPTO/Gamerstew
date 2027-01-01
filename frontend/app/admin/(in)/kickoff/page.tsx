import Link from "next/link";
import { adminRead } from "@/lib/server/adminApi";
import { Card, Funnel, Kpi, Page, Problem, Table, Who, num, when, C } from "@/components/admin/ui";

interface KickoffAdminData {
  phase: "draft" | "registration" | "live" | "ended";
  starts_at: string | null;
  ends_at: string | null;
  day: number;
  entrants: number;
  invited_entrants: number;
  direct_entrants: number;
  active_players: number;
  qualifying_runs: number;
  runs_today: number;
  total_gameplay_points: number;
  total_invite_points: number;
  milestones: { activated: number; variety: number; returned: number; regular: number };
  daily: { day: number; players: number; runs: number }[];
  top_gameplay: { wallet: string; username: string | null; points: number; days: number; joined_at: string }[];
  top_invites: { wallet: string; username: string | null; points: number; invited: number; activated: number; variety: number; returned: number; regular: number }[];
}

const PHASE_LABEL: Record<string, string> = {
  draft: "Draft (unscheduled)",
  registration: "Registration open",
  live: "Live",
  ended: "Ended",
};

export default async function KickoffAdminPage() {
  const res = await adminRead<KickoffAdminData>("kickoff");
  if (!res.ok || !res.data) {
    return (
      <Page title="2027 Kickoff" sub="9-day tournament & invite challenge analytics.">
        <Problem error={res.error || "Run 2027-01-01_kickoff.sql in Supabase first to enable Kickoff analytics."} />
      </Page>
    );
  }

  const d = res.data;
  const sub = d.starts_at
    ? `${PHASE_LABEL[d.phase] ?? d.phase} · Starts ${when(d.starts_at)}${d.ends_at ? ` · Ends ${when(d.ends_at)}` : ""}`
    : "Draft — run the schedule SQL to set kickoff time.";

  return (
    <Page
      title="2027 Kickoff"
      sub={sub}
      right={
        <Link
          href="/tournament"
          style={{
            display: "inline-flex",
            alignItems: "center",
            padding: "8px 14px",
            borderRadius: 12,
            background: C.accent,
            color: "#fff",
            textDecoration: "none",
            fontWeight: 700,
            fontSize: 13,
          }}
        >
          Open /tournament ↗
        </Link>
      }
    >
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12, marginBottom: 14 }}>
        <Kpi
          dark
          label="Registered entrants"
          value={num(d.entrants)}
          sub={`${num(d.invited_entrants)} via invite · ${num(d.direct_entrants)} direct`}
        />
        <Kpi
          label="Active players"
          value={num(d.active_players)}
          color="#16a34a"
          sub={`${num(d.qualifying_runs)} valid runs · ${num(d.runs_today)} today`}
        />
        <Kpi
          label="Invite points awarded"
          value={num(d.total_invite_points)}
          color="#6d28d9"
          sub={`${num(d.milestones.activated)} verified & playing · ${num(d.milestones.returned)} returning`}
        />
        <Kpi
          label="Event status"
          value={d.phase === "live" ? `Day ${d.day}/9` : PHASE_LABEL[d.phase] ?? d.phase}
          color="#b45309"
          sub={`${num(d.total_gameplay_points)} total gameplay pts`}
        />
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 14, marginBottom: 14 }}>
        <Card title="Invite challenge funnel" note="Only new verified players who play validated games count.">
          <Funnel
            steps={[
              { label: "Joined via invite link (0 pts)", value: d.invited_entrants },
              { label: "Verified & first scored game (+10 pts)", value: d.milestones.activated },
              { label: "Played all 3 games (+5 pts)", value: d.milestones.variety },
              { label: "Returned another day (+5 pts)", value: d.milestones.returned },
              { label: "Played 5 different days (+10 pts)", value: d.milestones.regular },
            ]}
          />
        </Card>

        <Card title="Daily participation" note="Unique active entrants and validated runs per tournament day.">
          <Table
            empty="No qualifying tournament runs yet."
            cols={[
              { head: "Day", cell: (r) => <b>Day {r.day}</b> },
              { head: "Active players", right: true, cell: (r) => num(r.players) },
              { head: "Valid runs", right: true, cell: (r) => num(r.runs) },
            ]}
            rows={d.daily}
          />
        </Card>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(360px, 1fr))", gap: 14 }}>
        <Card title="Top gameplay leaders" note="Top 15 by tournament gameplay points.">
          <Table
            empty="No gameplay points recorded yet."
            cols={[
              { head: "Player", cell: (r) => <Who wallet={r.wallet} username={r.username} /> },
              { head: "Days", right: true, cell: (r) => `${r.days}/9` },
              { head: "Points", right: true, cell: (r) => <b>{num(r.points)}</b> },
            ]}
            rows={d.top_gameplay}
          />
        </Card>

        <Card title="Top invite leaders" note="Top 15 referrers with active friend breakdowns.">
          <Table
            empty="No invite points recorded yet."
            cols={[
              { head: "Referrer", cell: (r) => <Who wallet={r.wallet} username={r.username} /> },
              { head: "Joined", right: true, cell: (r) => num(r.invited) },
              { head: "Active", right: true, cell: (r) => num(r.activated) },
              { head: "Return", right: true, cell: (r) => num(r.returned) },
              { head: "Pts", right: true, cell: (r) => <b>{num(r.points)}</b> },
            ]}
            rows={d.top_invites}
          />
        </Card>
      </div>
    </Page>
  );
}
