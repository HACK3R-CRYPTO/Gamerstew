"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { HOME_GAMES } from "@/lib/gameCatalog";
import s from "./arena.module.css";

export type Entry = {
  name: string;
  points: number;
  rank: number;
  mine?: boolean;
};
export type ArenaProps = {
  phase: "draft" | "upcoming" | "live" | "ended";
  startAt?: string | null;
  endAt?: string | null;
  day?: number;
  games?: string[];
  entrants?: number;
  registered?: boolean;
  gameplay: Entry[];
  invites: Entry[];
  me?: {
    gameplay?: Entry;
    invites?: Entry;
    days?: number[];
    milestones?: number[];
    gamesToday?: string[];
    invited?: number;
    friends?: {days:number; games:number}[];
  };
  actionLabel?: string;
  onAction?: () => void;
  onInvite?: () => void;
  onPlay?: () => void;
  notice?: string;
  inviteChoice?: React.ReactNode;
  busy?: boolean;
  error?: string;
  loading?: boolean;
};

function Cup() {
  return (
    <svg aria-hidden="true" viewBox="0 0 500 360" className={s.art}>
      <defs>
        <linearGradient id="ko-metal">
          <stop stopColor="#d84d09" />
          <stop offset=".1" stopColor="#ffb11e" />
          <stop offset=".23" stopColor="#fff6a1" />
          <stop offset=".35" stopColor="#ffcd39" />
          <stop offset=".69" stopColor="#ff9310" />
          <stop offset=".86" stopColor="#f26600" />
          <stop offset="1" stopColor="#ffd554" />
        </linearGradient>
        <linearGradient id="ko-shine" x2=".18" y2="1">
          <stop stopColor="#fffbd6" />
          <stop offset=".35" stopColor="#ffdf42" />
          <stop offset=".7" stopColor="#ff8f00" />
          <stop offset="1" stopColor="#a12d02" />
        </linearGradient>
        <linearGradient id="ko-base">
          <stop stopColor="#291165" />
          <stop offset=".12" stopColor="#965aff" />
          <stop offset=".26" stopColor="#6a32d0" />
          <stop offset=".7" stopColor="#341076" />
          <stop offset=".92" stopColor="#190838" />
          <stop offset="1" stopColor="#946aff" />
        </linearGradient>
        <radialGradient id="ko-glow">
          <stop stopColor="#fff9df" />
          <stop offset=".4" stopColor="#ffd55c" stopOpacity=".65" />
          <stop offset="1" stopColor="#fc65a8" stopOpacity="0" />
        </radialGradient>
        <path
          id="ko-star"
          d="M0 -34L10 -11L35 -10L16 6L21 32L0 18L-21 32L-16 6L-35 -10L-10 -11Z"
        />
        <path
          id="ko-spark"
          d="M0 -18Q2 -1 14 0Q2 1 0 18Q-2 1 -14 0Q-2 -1 0 -18"
        />
      </defs>
      <circle cx="250" cy="150" r="201" fill="url(#ko-glow)" />
      <ellipse cx="250" cy="328" rx="195" ry="38" fill="#251151" />
      <ellipse
        cx="250"
        cy="336"
        rx="195"
        ry="35"
        fill="url(#ko-base)"
        stroke="#b88dff"
        strokeWidth="3"
      />
      <ellipse
        cx="250"
        cy="321"
        rx="196"
        ry="34"
        stroke="#e8caff"
        strokeWidth="4"
        fill="#9c71ff"
      />
      <ellipse cx="250" cy="321" rx="145" ry="25" fill="#572198" />
      <ellipse cx="250" cy="321" rx="101" ry="18" fill="#220647" />
      <g className={s.cup}>
        {[-1, 1].map((side) => (
          <g
            key={side}
            transform={side === 1 ? undefined : "translate(500 0) scale(-1 1)"}
          >
            <path
              d="M185 90C59 46 143 184 203 178"
              fill="none"
              stroke="#9e3607"
              strokeWidth="24"
            />
            <path
              d="M185 87C59 43 143 181 203 175"
              fill="none"
              stroke="url(#ko-shine)"
              strokeWidth="20"
            />
            <path
              d="M153 73C73 67 155 161 161 151"
              fill="none"
              stroke="#ffffbd"
              strokeWidth="4"
            />
            <path
              d="M140 168Q112 167 101 211L124 200L135 223Q152 202 146 174"
              fill="#aa2c70"
            />
            <path
              d="M140 167Q115 172 106 201L126 194L135 215L149 178"
              fill="#ff5192"
            />
            <path
              d="M133 154Q151 133 156 158Q179 188 174 236L158 222L140 239Q165 186 133 154"
              fill="#e22f82"
            />
            <path
              d="M130 154Q139 139 152 149L160 157L142 171Z"
              fill="#ff95b9"
            />
          </g>
        ))}
        <path
          d="M182 281H318L328 309Q328 326 250 326Q172 326 172 309Z"
          fill="url(#ko-base)"
          stroke="#ffe787"
          strokeWidth="4"
        />
        <ellipse
          cx="250"
          cy="280"
          rx="69"
          ry="11"
          fill="#451276"
          stroke="#fcc541"
          strokeWidth="5"
        />
        <path
          d="M210 271Q248 244 219 205H281Q252 244 290 271Q283 280 250 280Q217 280 210 271"
          fill="url(#ko-metal)"
          stroke="#ffce32"
          strokeWidth="3"
        />
        <ellipse cx="250" cy="222" rx="34" ry="10" fill="url(#ko-shine)" />
        <path
          d="M160 64Q164 216 250 221Q336 216 340 64Z"
          fill="url(#ko-metal)"
          stroke="#ffec8a"
          strokeWidth="3"
        />
        <path
          d="M165 73Q191 188 315 160Q290 215 250 218Q182 218 165 73"
          fill="#c45200"
          opacity=".3"
        />
        <path
          d="M179 77Q183 132 203 156L195 80Z"
          fill="#fffdd7"
          opacity=".93"
        />
        <path d="M158 59Q250 71 342 59V76Q250 92 158 76Z" fill="#b15300" />
        <path
          d="M154 54Q250 66 346 54V71Q250 85 154 71Z"
          fill="url(#ko-metal)"
          stroke="#fff596"
          strokeWidth="3"
        />
        <ellipse
          cx="250"
          cy="54"
          rx="96"
          ry="9"
          fill="#c5660a"
          stroke="#fff5a8"
          strokeWidth="4"
        />
        <g transform="translate(250 143)">
          <circle cy="4" r="49" fill="#c55508" />
          <circle r="48" fill="#933408" stroke="#ffec75" strokeWidth="5" />
          <circle r="43" fill="#482080" stroke="#ffc52c" strokeWidth="3" />
          <use href="#ko-star" y="4" fill="#a04508" />
          <use
            href="#ko-star"
            fill="url(#ko-shine)"
            stroke="#fff9a8"
            strokeLinejoin="round"
            strokeWidth="3"
          />
          <path d="M0 -34V1L-35 -10L-10 -11Z" fill="#fffacc" />
        </g>
        <path
          d="M208 292Q250 296 292 292V310Q250 315 208 310Z"
          fill="url(#ko-metal)"
        />
        <use href="#ko-spark" x="186" y="60" fill="white" />
      </g>
      {[
        [74, 118, 1],
        [366, 48, 0.76],
        [423, 213, 1.1],
        [105, 274, 0.64],
        [297, 27, 0.43],
        [46, 192, 0.42],
      ].map(([x, y, k]) => (
        <use
          key={x}
          href="#ko-spark"
          transform={`translate(${x} ${y}) scale(${k})`}
          fill="#fff4aa"
        />
      ))}
      <path
        d="M43 71l8 16M400 119l25-15M307 250l8-15"
        stroke="#ff7bb5"
        strokeWidth="9"
      />
      <path
        d="M79 216l-13 20M376 265l14 8M105 51l-8-16"
        stroke="#78ffef"
        strokeWidth="8"
      />
    </svg>
  );
}

const rotation = ["ladder", "rhythm", "strike"];
const scoring = [
  ["Score in the day's featured game", 50],
  ["Finish in the daily top 10%", 30],
  ["Play all three games in one day", 15],
  ["Play on seven different days", 100],
] as const;
const referral = [
  ["First scored game", 10],
  ["All three games played", 5],
  ["Played on two different days", 5],
  ["Played on five different days", 10],
] as const;
function FriendProgress({friends}:{friends:{days:number;games:number}[]}) {
  const [page,setPage]=useState(0);
  const last=Math.max(0, Math.ceil(friends.length / 5)-1);
  const current=Math.min(page,last);
  return <details className={s.friends}>
    <summary>View each friend’s progress</summary>
    <p>Friends are numbered in the order they joined. Only you can see this list.</p>
    {friends.slice(current*5,current*5+5).map(({games,days}, index)=>{
      const number=current*5+index+1;
      const earned=[days>=1,games>=3,days>=2,days>=5];
      const points=referral.reduce((sum,[,amount],i)=>sum+(earned[i]?amount:0),0);
      return <div className={s.friend} key={number}>
        <div><b>Friend {number}</b><strong>{points} / 30 pts</strong></div>
        <div>{["First game","3 games","2 days","5 days"].map((label,i)=>
          <span key={label} data-earned={earned[i]} aria-label={label+(earned[i]?", complete":", pending")}>{earned[i]?"✓ ":"○ "}{label}</span>
        )}</div>
      </div>;
    })}
    {last>0&&<div className={s.pager}><button disabled={!current} onClick={()=>setPage(current-1)}>Previous</button><span>{current+1} / {last+1}</span><button disabled={current===last} onClick={()=>setPage(current+1)}>Next</button></div>}
  </details>;
}

function displayTime(value?: string | null) {
  if (!value || !Number.isFinite(Date.parse(value))) return null;
  return (
    new Intl.DateTimeFormat("en-GB", {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Africa/Lagos",
    }).format(new Date(value)) + " WAT"
  );
}

function formatCountdown(targetIso?: string | null, nowMs = Date.now()): string | null {
  if (!targetIso) return null;
  const target = Date.parse(targetIso);
  if (!Number.isFinite(target)) return null;
  const diff = Math.max(0, Math.floor((target - nowMs) / 1000));
  if (diff <= 0) return null;
  const d = Math.floor(diff / 86400);
  const h = Math.floor((diff % 86400) / 3600);
  const m = Math.floor((diff % 3600) / 60);
  const sec = diff % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return d > 0 ? `${d}d ${pad(h)}h ${pad(m)}m ${pad(sec)}s` : `${pad(h)}h ${pad(m)}m ${pad(sec)}s`;
}

export default function Arena({
  phase,
  startAt,
  endAt,
  day,
  registered,
  gameplay,
  invites,
  me,
  actionLabel,
  onAction,
  onPlay,
  onInvite,
  notice,
  inviteChoice,
  error,
  busy,
  loading,
  entrants,
  games,
}: ArenaProps) {
  const [friends, setFriends] = useState(false);
  const [page, setPage] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const rules = useRef<HTMLDetailsElement>(null);
  const targetIso = phase === "live" ? endAt : phase === "upcoming" ? startAt : null;
  useEffect(() => {
    if (!targetIso) return;
    const t = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, [targetIso]);
  const liveClock = formatCountdown(targetIso, nowMs);
  const board = friends ? invites : gameplay;
  const mine = friends ? me?.invites : me?.gameplay;
  const pages = Math.max(1, Math.ceil(board.length / 10));
  const current = Math.min(page, pages - 1);
  const live = phase === "live",
    draft = phase === "draft",
    ended = phase === "ended";
  const schedule = games?.length ? games : rotation;
  const gameAt = (i: number) => schedule[i % schedule.length];
  const today = live && day ? gameAt(day - 1) : null;
  const days = Array.from({ length: 9 }, (_, i) => i + 1);
  const when = live ? displayTime(endAt) : displayTime(startAt);
  const unavailable = !!error && draft && entrants == null;
  const cutoff =
    live && day && startAt && Number.isFinite(Date.parse(startAt))
      ? displayTime(
          new Date(Date.parse(startAt) + day * 86400000).toISOString(),
        )
      : null;
  const status = unavailable
    ? "Status unavailable"
    : loading
      ? "Tournament"
      : ended
        ? "Final standings"
        : live
          ? `Day ${day ?? 1} of 9`
          : draft
            ? "Coming soon"
            : "Registration open";
  const dateText = unavailable
    ? ""
    : draft
      ? "Start date to be announced"
      : ended
        ? "Competition closed"
        : liveClock
          ? `${live ? "Ends in" : "Starts in"} ${liveClock}${when ? ` · ${when}` : ""}`
          : when
            ? `${live ? "Ends" : "Starts"} ${when}`
            : "";
  const showAction = Boolean(onAction && actionLabel);
  const canInvite = Boolean(
    registered && onInvite && (phase === "upcoming" || phase === "live"),
  );
  const label = showAction
    ? actionLabel
    : canInvite
      ? "Invite friends"
      : live && registered
        ? "Choose a game"
        : ended
          ? "View results"
          : "Explore games";
  const action = showAction
    ? onAction
    : canInvite
      ? onInvite
      : live && registered
        ? onPlay
        : undefined;
  const entries = board.slice(current * 10, current * 10 + 10);
  return (
    <main className={s.arena}>
      <div className={s.wrap}>
        <nav className={s.nav} aria-label="Tournament">
          <Link href="/dashboard" aria-label="Back to Game Arena">
            <span>←</span>Game Arena
          </Link>
          <button
            onClick={() => {
              if (rules.current) {
                rules.current.open = true;
                rules.current.querySelector("summary")?.focus();
                rules.current.scrollIntoView({ block: "center" });
              }
            }}
          >
            Event rules
          </button>
        </nav>
        <section className={s.hero}>
          <div className={s.banner}>
          <Cup />
          <div>
          <div className={s.eyebrow}>
            <i />
            {status}
          </div>
          <h1>
            2027 <em>Kickoff</em>
          </h1>
          </div>
          </div>
          <p>
            {live && !registered ? (
              "Enter once to compete in gameplay and invites."
            ) : ended ? (
              "See who led the gameplay and invite boards across nine days of play."
            ) : live ? (
              "Score in today’s featured game, play all three for a bonus, and keep inviting active friends."
            ) : registered ? (
              "You’re in. Invite friends now. Earn points when they play during the event."
            ) : phase === "upcoming" ? (
              "One entry, two leaderboards. Verify your account and get your GamePass to join."
            ) : (
              <>
                Nine days. Two leaderboards.
                <br />
                Play for the top spot or bring friends who keep playing.
              </>
            )}
          </p>
          <div className={s.actions}>
            {action ? (
              <button
                className={s.primary}
                disabled={busy || loading}
                onClick={action}
              >
                {busy ? "Please wait…" : label}
              </button>
            ) : (
              <a className={s.primary} href={ended ? "#standings" : "#games"}>
                {label} <span>↓</span>
              </a>
            )}
            {!loading && dateText && <span className={s.timing}>
              {dateText.split(" · ").map((part,i)=><span key={i}>{part}</span>)}
            </span>}
          </div>
        </section>
        {error && (
          <p className={s.error} role="alert">
            {error}
          </p>
        )}
        {notice && (
          <p className={s.notice} role="status">
            {notice}
          </p>
        )}
        {inviteChoice}
        {registered && (live || ended) && (
          <section className={s.progress}>
            <div>
              <h2>Your climb</h2>
              <span>{me?.days?.length ?? 0} of 9 days played</span>
            </div>
            <ol aria-label="Days played">
              {days.map((n) => {
                const done = me?.days?.includes(n);
                return (
                  <li
                    key={n}
                    aria-current={live && day === n ? "date" : undefined}
                    aria-label={`Day ${n}${done ? ", played" : ""}`}
                    className={done ? s.done : undefined}
                  >
                    {done ? "✓" : n}
                  </li>
                );
              })}
            </ol>
          </section>
        )}
        {!ended && (
          <section className={s.games} id="games">
            <div className={s.heading}>
              <h2>{live ? "Today’s games" : "The lineup"}</h2>
              <span>{cutoff ? `Day ends ${cutoff}` : "3 games · 9 days"}</span>
            </div>
            <div className={s.cards}>
              {[...new Set(today ? [today,...schedule] : schedule)].map((id) => {
                const game = HOME_GAMES.find(
                  (g) => g.id === (id === "strike" ? "streetstrike" : id),
                );
                if (!game) return null;
                const featured = days.filter((n) => gameAt(n - 1) === id);
                const played = live && me?.gamesToday?.includes(id);
                return (
                  <Link key={id} className={s.game} href={game.href}>
                    <div style={{ backgroundImage: `url(${game.cover})` }}>
                      {id === today && <b>Featured</b>}
                    </div>
                    <section>
                      <strong>{game.title}</strong>
                      <span>
                        {played
                          ? "✓ Played today"
                          : `Days ${featured.join(" · ")}`}
                      </span>
                    </section>
                  </Link>
                );
              })}
            </div>
          </section>
        )}
        <section id="standings" className={s.standings}>
          <div className={s.heading}>
            <h2>Standings</h2>
            {entrants != null && !draft && !loading && (
              <span>{entrants.toLocaleString("en-US")} registered</span>
            )}
          </div>
          <div className={s.tabs} role="group" aria-label="Leaderboard">
            {["Gameplay", "Invites"].map((text, i) => (
              <button
                key={text}
                aria-pressed={friends === !!i}
                onClick={() => {
                  setFriends(!!i);
                  setPage(0);
                }}
              >
                {text}
              </button>
            ))}
          </div>
          <div className={s.split}>
            <div className={s.panel} aria-live="polite">
              {(live || ended) && (
                <div className={s.caption}>
                  Top 50 players
                  {registered ? " · Your rank includes everyone" : ""}. Scores
                  may take a few minutes to appear.
                </div>
              )}
              {registered && (
                <div className={s.self}>
                  <strong>{mine?.rank ? "#" + mine.rank : "—"}</strong>
                  <b>My {friends ? "invites" : "gameplay"}</b>
                  <strong>
                    {mine?.points?.toLocaleString("en-US") ?? 0} pts
                  </strong>
                </div>
              )}
              {loading ? (
                <div className={s.skeleton} role="status" aria-label="Loading standings">
                  <span/><span/><span/>
                </div>
              ) : board.length ? (
                <>
                  <ol
                    className={s.rows}
                    aria-label={
                      friends ? "Invite rankings" : "Gameplay rankings"
                    }
                  >
                    {entries.map((row, i) => (
                      <li key={i} className={row.mine ? s.me : undefined}>
                        <b data-rank={row.rank}>{row.rank}</b>
                        <span dir="auto">{row.name}</span>
                        <strong>
                          {row.points.toLocaleString("en-US")} pts
                        </strong>
                      </li>
                    ))}
                  </ol>
                  {pages > 1 && (
                    <div className={s.pager}>
                      <button
                        disabled={!current}
                        onClick={() => setPage(current - 1)}
                      >
                        Previous
                      </button>
                      <span>
                        {current + 1} / {pages}
                      </span>
                      <button
                        disabled={current + 1 >= pages}
                        onClick={() => setPage(current + 1)}
                      >
                        Next
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <div className={s.empty}>
                  <div className={s.podium} aria-hidden>
                    <b>2</b>
                    <b>1</b>
                    <b>3</b>
                  </div>
                  <h3>
                    {unavailable
                      ? "Standings unavailable"
                      : ended
                        ? "No scores recorded"
                        : friends
                          ? "Who will bring the most players?"
                          : "Who will top the table?"}
                  </h3>
                  {!unavailable && !ended && (
                    <p>
                      {friends
                        ? "Invite points appear when new players start scoring."
                        : "Players appear here after their first points."}
                    </p>
                  )}
                </div>
              )}
            </div>
            <section className={s.panel}>
              {friends && registered && (
                <div style={{ marginBottom: 16, paddingBottom: 14, borderBottom: "1px solid rgba(76,29,149,0.12)" }}>
                  <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: "0.1em", textTransform: "uppercase", color: "#6d28d9", marginBottom: 8 }}>
                    Your invitations
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr auto", rowGap: 6, columnGap: 12, fontSize: 14 }}>
                    <span style={{ opacity: 0.78 }}>Friends joined</span>
                    <strong>{(me?.invited ?? 0).toLocaleString("en-US")}</strong>
                    <span style={{ opacity: 0.78 }}>Verified and playing</span>
                    <strong>{(me?.milestones?.[0] ?? 0).toLocaleString("en-US")}</strong>
                    <span style={{ opacity: 0.78 }}>Returning players</span>
                    <strong>{(me?.milestones?.[2] ?? 0).toLocaleString("en-US")}</strong>
                    <span style={{ opacity: 0.78, paddingTop: 4, borderTop: "1px dashed rgba(76,29,149,0.14)" }}>Referral points</span>
                    <strong style={{ paddingTop: 4, borderTop: "1px dashed rgba(76,29,149,0.14)", color: "#5b21b6" }}>{(me?.invites?.points ?? 0).toLocaleString("en-US")}</strong>
                    <span style={{ opacity: 0.78 }}>Your position</span>
                    <strong>{me?.invites?.rank ? `#${me.invites.rank}` : "—"}</strong>
                  </div>
                  {!!me?.friends?.length && <FriendProgress friends={me.friends} />}
                  {canInvite && (
                    <button
                      className={s.invite}
                      style={{ marginTop: 12 }}
                      onClick={onInvite}
                      disabled={busy}
                    >
                      Invite a friend
                    </button>
                  )}
                </div>
              )}
              <h3>{friends ? "Points per friend" : "How to score"}</h3>
              <p>
                {friends
                  ? "Invite as many friends as you like. Each friend can earn you up to 30 points through ranked play. Joining alone earns zero."
                  : "Play ranked games during the event. Invite points stay on a separate board."}
              </p>
              <ul className={s.rules}>
                {(friends ? referral : scoring).map(([rule, points], i) => (
                  <li key={rule}>
                    <span>
                      {rule}
                      {friends && me?.milestones?.[i] != null && (
                        <small>
                          {" "}
                          · {me.milestones[i]}{" "}
                          {me.milestones[i] === 1 ? "friend" : "friends"}
                        </small>
                      )}
                    </span>
                    <b>+{points}</b>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </section>
        <details ref={rules} className={s.details}>
          <summary>Event rules</summary>
          <h3>Prize pool</h3>
          <p>₦50,000 worth of G$ across the tournament. Entry is free.</p>
          {startAt && endAt && <p>Starts {displayTime(startAt)}. Ends {displayTime(endAt)}.</p>}
          <h3>How to enter</h3>
          <p>
            Verify your account, get your GamePass and enter before kickoff or
            at any point during the nine days. One registration enters you on
            both leaderboards. Only runs started after registration and confirmed during the event count.
          </p>
          <h3>Gameplay</h3>
          <p>
            Each day lasts 24 hours from kickoff. Only valid ranked runs with a
            positive score count. Your best featured score that day decides
            whether you qualify for the top 10% bonus. Tied scores at the cutoff
            qualify too. The bonus is added when that day closes.
          </p>
          <p>
            Score in any listed game on seven different days for a one-time 100
            point bonus.
          </p>
          <h3>Invites</h3>
          <p>
            After you register, share your invite link with new players before
            kickoff and throughout all nine days. They need to join through your
            link, verify, get their first GamePass and register before the event
            ends. Existing accounts and self-invites do not count.
          </p>
          <p>
            Registration alone earns zero. Your friend’s first confirmed ranked score earns you 10 points. Each milestone counts once. Their three different
            games can be spread across the event. You can invite as many new
            players as you like.
          </p>
        </details>
      </div>
    </main>
  );
}
