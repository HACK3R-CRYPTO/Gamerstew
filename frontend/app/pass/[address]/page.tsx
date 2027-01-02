// ─── /pass/[address] · the public player passport ────────────────────────────
// Every verified player gets a shareable public page: identity (username +
// GamePass status), rank, best scores, badges, pet in its habitat, and their
// lifetime UBI contribution. Server-rendered so link crawlers see real data,
// with a per-player OG image (opengraph-image.tsx beside this file). Every
// outbound CTA carries ?ref={address} — the passport is the referral engine.

import styles from "./passport.module.css";
import { HOME_GAMES } from "@/lib/gameCatalog";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPassport, resolvePassHandle } from "@/lib/passport";
import PassportActions from "@/components/PassportActions";
import PassTopBar from "@/components/PassTopBar";

export const revalidate = 60;

const T = {
  bg: "linear-gradient(180deg, #f3eeff 0%, #e6dcff 100%)",
  ink: "#22104f",
  inkDim: "rgba(34,16,79,0.68)",
  inkSoft: "rgba(34,16,79,0.66)",
  hairline: "rgba(76,29,149,0.14)",
  surface: "#ffffff",
  display: '"Melon Pop", "Fredoka", system-ui, sans-serif',
  body: 'ui-sans-serif, system-ui, -apple-system, "SF Pro Text", sans-serif',
};
const GOLD = "#b45309";

function displayName(p: { username: string | null; address: string }): string {
  return p.username
    ? `@${p.username.replace(/^@/, "")}`
    : `${p.address.slice(0, 6)}…${p.address.slice(-4)}`;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ address: string }>;
}): Promise<Metadata> {
  const { address: handle } = await params;
  const resolved = await resolvePassHandle(handle);
  const p = resolved ? await getPassport(resolved) : null;
  if (!p) return { title: "Player Passport" };
  const name = displayName(p);
  const title = `${name} · Game Arena Passport`;
  const description = `${p.rank ? `Ranked #${p.rank} · ` : ""}LV ${p.level} · ${p.gamesPlayed} games played · ${
    p.badges.gold + p.badges.silver + p.badges.bronze
  } podium badges. Quick games that make you sharper, on Celo — think you can beat them?`;
  return {
    title,
    description,
    openGraph: { title, description },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default async function PassportPage({
  params,
}: {
  params: Promise<{ address: string }>;
}) {
  const { address: handle } = await params;
  const resolved = await resolvePassHandle(handle);
  const p = resolved ? await getPassport(resolved) : null;
  if (!p) notFound();

  const name = displayName(p);
  const totalBadges = p.badges.gold + p.badges.silver + p.badges.bronze;

  return (
    <div
      style={{
        minHeight: "100vh",
        width: "100%",
        background: T.bg,
        color: T.ink,
        fontFamily: T.body,
      }}
    >
      <div className={styles.wrap}>
        <PassTopBar />
        <main className={styles.layout}>
          <div className={styles.identity}>
            <section
              className={styles.hero}
              style={{ background: p.habitat?.gradient || "#5428b2" }}
            >
              {p.habitat?.bgImage && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  data-pass-scene
                  className={styles.scene}
                  src={p.habitat.bgImage}
                  alt=""
                />
              )}
              <div className={styles.tag}>Player passport</div>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                data-pass-pet
                className={styles.pet}
                src={p.pet.src}
                alt={p.pet.name}
              />
              <h1>{name}</h1>
              <div className={styles.tags}>
                <span>Level {p.level}</span>
                {p.verified ? (
                  <span>✓ Verified</span>
                ) : (
                  p.minted && <span>GamePass</span>
                )}
                {p.habitat && <small>{p.habitat.name}</small>}
              </div>
            </section>
            <div className={styles.stats}>
              <Stat
                label="ALL-TIME RANK"
                value={p.rank ? `#${p.rank}` : "—"}
                tone={GOLD}
              />
              <Stat label="GAMES PLAYED" value={String(p.gamesPlayed)} />
              <Stat
                label="PLAY STREAK"
                value={p.streak > 0 ? `🔥 ${p.streak}d` : "0"}
              />
              <Stat
                label="G$ CLAIM STREAK"
                value={
                  p.claimStreak >= 30
                    ? `🏆 ${p.claimStreak}d`
                    : p.claimStreak > 0
                      ? `💰 ${p.claimStreak}d`
                      : "0"
                }
                tone={p.claimStreak >= 7 ? "#15803d" : undefined}
              />
            </div>

            <PassportActions
              stats={{
                level: p.level,
                verified: p.verified,
                rank: p.rank,
                gamesPlayed: p.gamesPlayed,
                streak: p.streak,
              }}
              address={p.address}
              name={name}
              refCode={p.username}
            />
          </div>
          <div className={styles.records}>
            <Section title="Best scores">
              {Object.entries({
                stack: p.bestStack,
                ladder: p.bestLadder,
                simon: p.bestSimon,
                rhythm: p.bestRhythm,
                streetstrike: p.bestStrike,
                upnepa3d: p.bestNepa3d,
                arena: p.bestChallenge,
              }).map(([id, score]) => {
                const game = HOME_GAMES.find((g) => g.id === id);
                return (
                  game && (
                    <div key={id} className={styles.row}>
                      <span
                        style={{
                          backgroundImage: "url(" + game.cover + ")",
                          backgroundPosition: game.focus,
                        }}
                      />
                      <b>{game.title}</b>
                      <strong>
                        {score > 0 ? score.toLocaleString("en-US") : "–"}
                      </strong>
                    </div>
                  )
                );
              })}
            </Section>
            {/* badges */}
            {totalBadges > 0 && (
              <Section title="Season podiums">
                <div
                  style={{
                    display: "flex",
                    gap: 8,
                    flexWrap: "wrap",
                    padding: "10px 14px",
                  }}
                >
                  {p.badges.gold > 0 && (
                    <Medal emoji="🥇" count={p.badges.gold} />
                  )}
                  {p.badges.silver > 0 && (
                    <Medal emoji="🥈" count={p.badges.silver} />
                  )}
                  {p.badges.bronze > 0 && (
                    <Medal emoji="🥉" count={p.badges.bronze} />
                  )}
                </div>
              </Section>
            )}

            {/* social impact · lifetime UBI routed by this player's G$ spending */}
            {p.ubiTotalG > 0 && (
              <Section title="Social impact">
                <div
                  style={{
                    padding: "12px 14px",
                    display: "flex",
                    alignItems: "center",
                    gap: 12,
                  }}
                >
                  <div
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 10,
                      background: "rgba(34,197,94,0.14)",
                      border: "1px solid rgba(134,239,172,0.35)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: 16,
                      flexShrink: 0,
                    }}
                  >
                    💚
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 13, fontWeight: 700 }}>
                      {p.ubiTotalG} G$ to universal basic income
                    </div>
                    <div
                      style={{
                        fontSize: 10.5,
                        color: T.inkSoft,
                        fontWeight: 600,
                        marginTop: 2,
                      }}
                    >
                      20% of every G$ this player spends supports{" "}
                      {p.collective.emoji} {p.collective.name}
                    </div>
                  </div>
                </div>
              </Section>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}

function Stat({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: string;
}) {
  return (
    <div
      style={{
        background: T.surface,
        border: `1px solid ${T.hairline}`,
        borderRadius: 14,
        padding: "12px 8px",
        textAlign: "center",
      }}
    >
      <div
        style={{
          fontFamily: T.display,
          fontSize: 24,
          color: tone || T.ink,
          letterSpacing: "0.02em",
        }}
      >
        {value}
      </div>
      <div
        style={{
          fontSize: 10,
          fontWeight: 800,
          letterSpacing: "0.12em",
          color: T.inkSoft,
          marginTop: 3,
        }}
      >
        {label}
      </div>
    </div>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <h2>{title}</h2>
      <div className={styles.sheet}>{children}</div>
    </div>
  );
}

function Medal({ emoji, count }: { emoji: string; count: number }) {
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        background: "#ede9fe",
        color: T.ink,
        border: `1px solid ${T.hairline}`,
        borderRadius: 999,
        padding: "7px 13px",
        fontSize: 14,
      }}
    >
      {emoji}{" "}
      <span style={{ fontFamily: T.display, fontSize: 15 }}>{count}</span>
    </span>
  );
}
