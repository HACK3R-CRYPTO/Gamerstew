# GameArena

> Quick skill games that make you sharper, in 2D and in a 3D Lagos street. Play alone or in a room with friends. Verified humans with no bots, an AI that learns how you play, every ranked score on-chain with no gas, and real GoodDollar (G$) you earn every day · on Celo Mainnet, also in MiniPay.

[![GameArena: home, Word Ladder, Street Strike, UP NEPA 3D and the weekly rankings](./docs/screenshots/overview.jpg)](https://gamearenahq.xyz)

[![Live](https://img.shields.io/badge/Live-Celo%20Mainnet-fbcc5c?style=for-the-badge&logo=ethereum)](https://gamearenahq.xyz)
[![Community](https://img.shields.io/badge/Telegram-gamearenaHQ-2ca5e0?style=for-the-badge&logo=telegram)](https://t.me/gamearenaHQ)
[![Chain](https://img.shields.io/badge/Chain-Celo%2042220-35d07f?style=for-the-badge&logo=ethereum)](https://celoscan.io/address/0x5C0eafE7834Bd317D998A058A71092eEBc2DedeE)
[![ERC-8004](https://img.shields.io/badge/MARKOV-Token%20%236386-22d3ee?style=for-the-badge)](https://8004scan.io/agents/celo/6386)
[![Karma](https://img.shields.io/badge/Karma-GameArena-7c3aed?style=for-the-badge)](https://karmahq.xyz/project/gamearena)

**Live:** [gamearenahq.xyz](https://gamearenahq.xyz)
**Community:** [t.me/gamearenaHQ](https://t.me/gamearenaHQ)
**Analytics:** [dune.com/ogazboiz/gamearena](https://dune.com/ogazboiz/gamearena)

---

## What is GameArena? (in plain words)

GameArena is a set of quick games that actually make you sharper. Each game trains a real skill:

- **Simon Memory** · trains your memory
- **Stack Tower** · trains patience and precision
- **Rhythm Rush** · trains focus and timing
- **Word Ladder** · trains vocabulary and planning
- **Street Strike** · 3D street bowling with a tyre and bottles
- **UP NEPA 3D** · a walkable Lagos street: bring the light back, or charge everything before NEPA takes it
- **Challenge AI** · go head-to-head with MARKOV, an AI that learns how you play

Most rounds take under a minute, and you feel yourself improve. Any game can be played with friends in a private room. Everyone playing is a real, verified person, so there are no bots. Play is free · sign in with Google to rank, verify once and earn G$ every single day. You climb leaderboards against actual people, and the value is a bonus, not the bait. Built mobile-first for MiniPay, so anyone with just a phone in Nigeria and across Africa can play.

That's it. Come play: **[gamearenahq.xyz](https://gamearenahq.xyz)**

---

## What it looks like

Screens captured from the app on 24 November 2026, at phone size.

| Home | Rankings | Achievements |
|:---:|:---:|:---:|
| <img src="docs/screenshots/home.jpg" width="250" alt="Home: the game shelves and the weekly community challenge"> | <img src="docs/screenshots/ranks.jpg" width="250" alt="Rankings: this week's podium, each score with an on-chain tick"> | <img src="docs/screenshots/achievements.jpg" width="250" alt="Achievements grouped by game"> |
| The games, and this week's shared G$ pool | A green tick opens that score's transaction | 23 achievements, grouped by game |

| Stack Tower | Word Ladder | Simon Memory | Rhythm Rush |
|:---:|:---:|:---:|:---:|
| <img src="docs/screenshots/stack-lobby.jpg" width="190" alt="Stack Tower start screen"> | <img src="docs/screenshots/ladder-play.jpg" width="190" alt="Word Ladder in play"> | <img src="docs/screenshots/simon-lobby.jpg" width="190" alt="Simon Memory start screen"> | <img src="docs/screenshots/rhythm-lobby.jpg" width="190" alt="Rhythm Rush start screen with a song picker"> |

| Street Strike | Street Strike, rolling | UP NEPA 3D · Restore the Light | UP NEPA 3D · Charge Rush |
|:---:|:---:|:---:|:---:|
| <img src="docs/screenshots/strike-lobby.jpg" width="190" alt="Street Strike setup: solo, versus CPU, two players, online, and three tyres"> | <img src="docs/screenshots/strike-play.jpg" width="190" alt="Street Strike: a tyre lined up on a Lagos street"> | <img src="docs/screenshots/upnepa-restore.jpg" width="190" alt="UP NEPA 3D Restore the Light"> | <img src="docs/screenshots/upnepa-charge.jpg" width="190" alt="UP NEPA 3D Charge Rush: carrying a fridge on the head to the sockets"> |

<img src="docs/screenshots/upnepa-modes.jpg" alt="UP NEPA 3D mode screen: Restore the Light, Charge Rush and Free Roam">

---

## Why we built this

Two problems.

When we're tired we reach for the phone, scroll, and feel worse. GameArena is a short break that gives something back: quick games that leave you sharper. A reset, not an escape.

And web3 rewards never reached real people. To earn crypto you needed a wallet, you needed gas, and once you got past that, bots had already farmed the rewards. We built the opposite: sign in with Google and play with zero gas, every player is a verified human so no bot ever wins, and real value comes as a bonus rather than the bait. Through GoodDollar, verified players earn a daily basic income, which matters most for players in emerging markets.

---

## Traction · Season 4 (complete)

GoodDollar's GoodBuilders Season 4 ran through Sept 2026, and GameArena beat every milestone target it set:

- **479+ GamePass wallets** minted · **160+ GoodDollar-verified humans** playing
- **60,000+ games** played on-chain, each a Celo transaction
- **~45,000 G$** routed to the GoodDollar UBI pool (20% of every in-game spend)
- **2,000,000+ G$** paid to verified players across competitions · zero bots paid

Every figure is on-chain and auditable — see [Public analytics](#public-analytics).

---

## Since Season 4

What has been built since, all in this repository:

- **Three new games.** Word Ladder, Street Strike (3D) and UP NEPA 3D, a walkable Lagos street with two modes and a free roam.
- **Friend rooms in every skill game.** Up to four players, same round, same time, by a five-letter code. Players who leave or disconnect mid-round by mistake can rejoin and reclaim their seat. In server-checked games a signed-in player's room round is recorded on-chain.
- **Four Word Ladder multiplayer modes.** Host a friend room in **Word Rally** (10-second turn-based shot clock on one shared 4-letter word, no repeats, last player standing wins), **5-Ladder Race** (classic), **3-Min Climb** (same endless 60-ladder deck), or **Sudden Death** (25s per ladder, miss or time out and you are out).
- **Street Strike live opponent spectating.** When you finish bowling early in an online room, your 3D lane automatically switches to watch your opponent's live throws until the match ends.
- **Mobile 3D & audio optimization.** Lazy-loaded PostFX, shared GPU materials across 3D scenes, compressed audio assets, and safe static asset caching for smoother play on low-end phones.
- **G$ entry with nothing held.** Rooms in server-checked games can be played for an entry. Each player signs a G$ permit; at the end each loser's entry goes straight to the winner. No escrow contract.
- **Gasless ranked scores.** The backend checks a run and records it on-chain for the player. Result screens wait for the receipt and link to it.
- **Boards from confirmed runs.** Weekly boards, rank and the activity feed read the backend's own record, each row linked to its transaction.
- **A run cannot be lost.** If a phone drops off after its score reaches the chain, a job finishes the save.
- **An inbox.** Notifications are kept on the server, read state follows the player across devices, and GameArena can post announcements.
- **Missions and achievements for every game**, on each game's real score scale.
- **One look.** The whole app moved to a single light lilac theme.

Details: [docs/](docs/README.md).

---

## How it works (the technical version)

Every player is identity-verified via the GoodDollar Identity SDK before they can score, earn, or claim · no bots, no sybil, no farming. Three live game loops run in parallel · skill-based solo games (Rhythm Rush, Simon Memory, Stack Tower), free instant matches against MARKOV (an AI opponent that models your patterns · provably fair via commit-reveal), and weekly + seasonal competitions with real G$ prize pools.

G$ is the currency. Players earn it from the daily GoodDollar claim, weekly ladder pools, and community challenges, and spend it on perks, cosmetics, and pet habitat tiers. Every spend splits on-chain in one transaction · 20% streams to the GoodCollective UBI pool, 80% to treasury · and every payout is an on-chain G$ transfer. The chain is the source of truth, the leaderboards are just the UX.

Built community-first · auto-balanced team races, weekly + all-time skill ladders, daily missions, milestone achievements, tier badges, play streaks, and a habitat economy where players spend G$ on cosmetic upgrades that compound into season standings. Daily and seasonal action is announced through the [Telegram community](https://t.me/gamearenaHQ).

---

## From the community

> there are days you'd just feel tired & overwhelmed and all you might need to cool off might be some games :)
>
> @Gamearenahq is a social community that's supports multiple fun games and community tasks.
>
> with live leader-boards, chill prizes and fun games to play.
>
> gamearena is positioning as the onchain environment you'd need to have fun!
>
> let's game!!

---

## Architecture

```mermaid
flowchart TB
    P([Verified human players<br/>GoodDollar Identity SDK])

    subgraph LOOPS["Three game loops"]
        SKILL[🎵 Solo skill games<br/>Stack · Word Ladder · Simon · Rhythm<br/>Street Strike · UP NEPA 3D<br/>solo or in friend rooms]
        AGENTWAGER[🤖 Instant matches vs MARKOV<br/>best-of-5 RPS · free to play<br/>commit-reveal provably fair<br/>weekly ladder pays G$]
        SEASONS[🏆 Seasonal competitions<br/>team races · solo ladders · sponsor cups<br/>real G$ prize pools]
    end

    subgraph APP["App layer"]
        FE[Frontend · Next.js 16<br/>gamearenahq.xyz<br/>web + MiniPay webview]
        BE[Games-backend · Express<br/>score checking + gasless recording · rooms · missions · inbox]
        DB[(Supabase Postgres<br/>scores · seasons · habitats · agent state)]
    end

    subgraph CHAIN["Celo Mainnet · chain 42220"]
        AP[ArenaPlatform contract<br/>legacy match settlement · dormant]
        GP[GamePass NFT<br/>identity + usernames + tiers]
        GD[G$ token · GoodDollar]
        UBI[GoodCollective UBI Pool<br/>2% fee router]
        REG[ERC-8004 Agent Registry<br/>MARKOV Token #6386]
        FB[ERC-8004 Feedback Registry]
    end

    subgraph AGENT["Agent layer · MARKOV (first agent) · A2A-extensible"]
        M{{Markov-2 chain prediction<br/>hash-committed RNG<br/>no operator · no keeper}}
        OR[Oracle Wallet<br/>fire-and-forget attestor]
    end

    subgraph EXT["Off-chain surfaces"]
        MB[Moltbook social posts]
        A2A[A2A v0.3 card · /.well-known/agent-card.json]
        GK[Goldsky subgraph · habitat reads]
    end

    P --> SKILL
    P --> AGENTWAGER
    P --> SEASONS

    SKILL --> FE
    AGENTWAGER --> FE
    SEASONS --> FE

    FE <-->|score vouchers · leaderboards · missions · season standings| BE
    BE <--> DB
    FE -.legacy · dormant.-> AP
    GP -->|username + tier resolution| FE
    GP -->|holds player identity| P

    AP -.MatchProposed event.-> M
    M -->|accept · play · resolveMatch| AP
    AP -->|G$ settlement · 98% winner| GD
    AP -->|2% platform fee| UBI
    GD --> P

    M -->|every match| OR
    OR -->|giveFeedback| FB
    M -->|in-persona post per match| MB
    REG -.anchors identity.- M
    A2A -.discoverable to other agents.- M
    GK <-->|reads| AP
```

### Three game loops on one shared platform

**🎵 Solo skill games**

Stack Tower, Word Ladder, Simon Memory, Rhythm Rush, Street Strike and UP NEPA 3D. A finished run goes to the backend, which checks it (for most games by replaying the run itself) and records the score on-chain for the player, gasless. The backend's record of confirmed runs powers the weekly and all-time leaderboards.

**🤖 Instant matches vs MARKOV**

Free best-of-5 Rock-Paper-Scissors against an AI that builds a Markov model of every opponent. Matches are instant (the chain is the receipt layer, not the game loop) and provably fair: MARKOV's moves are hash-committed before round 1 and the seed is revealed after, so every match replays. Wins climb a weekly ladder; the pool pays top climbers in G$.

**🏆 Seasonal competitions**

Every action across all loops · games played, MARKOV wins, daily claims, referrals, active days · aggregates into points the season engine ranks against the prize-pool tiers.

---

### Designed for extensibility

- **New skill game** · ship a frontend client + scoring rules. No contract redeploy.
- **New agent game** · add it to MARKOV's strategy module. The instant-match engine and ladder carry it.
- **New agent entirely** · register on the same ERC-8004 registry. MARKOV is the first agent on the platform, not the only one it can host · A2A v0.3 discovery means any compliant agent plugs into the same surfaces.
- **Partner apps** · other products bring their own players onto GameArena boards through a scoped partner API (`/api/partner/*`, `x-partner-key`, [`sdk/`](sdk/README.md)) · verify them as GoodDollar humans, let them sign in with a GamePass, and optionally mirror their scores on-chain under a dedicated gameType. A partner chat app already onboards its users this way.
- **Multi-platform reach** · the frontend works on the web AND inside MiniPay's webview from the same surface · no separate build.

---

### Four supporting systems

| System | What it does |
|---|---|
| **App layer** | UX, score pipeline, friend rooms, seasons, missions, an in-app inbox and push notifications. Frontend on Vercel, backend on Railway, state in Supabase Postgres. |
| **Celo Mainnet contracts** | Hold the money · ArenaPlatform (A2A wagers), GamePass NFT (scores), HabitatRegistry + PerkShop (G$ sinks), G$ token, GoodCollective UBI pool. |
| **MARKOV agent** | Autonomous opponent · no operator, no keeper. Markov-2 chain prediction + commit-reveal fairness. Instant Arena rounds run server-side for speed; the seed commitment makes every match replayable and verifiable. On-chain wager interface stays live for agent counterparties. |
| **Off-chain surfaces** | Make agent activity legible · Moltbook posts (humans), A2A discovery (other agents), Goldsky subgraph (analytics). |

Scores, habitat unlocks, and A2A wagers write to Celo first · the database mirrors chain state for those. Instant Arena matches settle server-side with a commit-reveal receipt.

For MARKOV's internal four-layer architecture (Economic · Reputation · Discovery · Social), see the [MARKOV section](#markov--autonomous-on-chain-ai-opponent) or [agent/README.md](agent/README.md).

---

## Contents

- [What it looks like](#what-it-looks-like)
- [Since Season 4](#since-season-4)
- [From the community](#from-the-community)
- [Architecture](#architecture)
- [How it works](#how-it-works)
  - [Verified humans only](#verified-humans-only)
  - [Solo games](#solo-games)
  - [Play with friends](#play-with-friends)
  - [MARKOV · autonomous on-chain AI opponent](#markov--autonomous-on-chain-ai-opponent)
  - [Events and seasonal competitions](#events-and-seasonal-competitions)
  - [Player passport and referrals](#player-passport-and-referrals)
  - [GoodCollective choice](#goodcollective-choice)
- [Progression](#progression)
  - [Player level and XP](#player-level-and-xp)
  - [Rank tiers](#rank-tiers)
  - [Pet evolution](#pet-evolution)
  - [Daily missions](#daily-missions)
  - [Milestone achievements](#milestone-achievements)
  - [Play streak](#play-streak)
- [Smart contracts](#smart-contracts)
- [G$ economics](#g-economics)
- [MiniPay](#minipay)
- [Tech stack](#tech-stack)
- [Running locally](#running-locally)
- [Project structure](#project-structure)
- [Public analytics](#public-analytics)

Component-level documentation lives inside each subdirectory · see [Project structure](#project-structure) for the full index.

---

## How it works

### Verified humans only

Every player completes a one-time face-scan via GoodDollar's Identity SDK. No bots, no farms, no sybil scripts. Free-play is open to anyone · earning and prize pools are gated to verified accounts.

### Solo games

| Game         | How you play                          | What it trains          |
| ------------ | ------------------------------------- | ----------------------- |
| Rhythm Rush  | Tap in time with the beat             | Focus and timing        |
| Simon Memory | Repeat the color sequence, going deeper each round | Memory and recall |
| Stack Tower  | Drop each block at the perfect moment | Patience and precision  |
| Word Ladder  | Change one letter at a time to reach the target word | Vocabulary and planning |
| Street Strike | Roll a tyre down a Lagos street at the bottles (3D) | Aim and control |
| UP NEPA 3D   | Walk a 3D Lagos street. *Restore the Light*: flip the breakers before time runs out. *Charge Rush*: carry devices to three sockets and collect before the cut | Routing and risk |

Every ranked score is recorded on-chain via the GamePass contract, each game under its own id. The backend checks the run, then submits the transaction itself, so the player pays no gas and signs nothing. If the daily gasless budget is used up, the backend signs the result (EIP-712) and the player submits it from their own wallet instead. Result screens wait for the transaction's receipt and link to it; leaderboard rows carry the same link.

How far the backend can check a run depends on the game. Word Ladder, Simon Memory, Rhythm Rush and Street Strike are replayed on the server from the player's inputs (Street Strike runs every throw through the same physics the phone ran), so the score is the server's own. Stack Tower is bounded by its drop log. UP NEPA 3D ranks *Restore the Light* only, and that is plausibility-checked: the server's clock sets the time and bounds the rest. *Charge Rush* is not ranked; its best score stays on the device. See [games-backend/ANTICHEAT.md](games-backend/ANTICHEAT.md).

### Play with friends

Every skill game has private rooms for up to four players: one player opens a room, shares a five-letter code or a link, and everyone plays the same round at the same time and watches each other's progress. Rooms survive a server restart. A signed-in player's round in a server-checked game is recorded on-chain like a solo run.

Rooms in server-checked games can be played for a G$ entry. No money is held anywhere: each player signs a G$ permit for the entry, and when the round ends each loser's entry goes straight from their wallet to the winner, less a fee. A tie, or a round nobody scores in, moves nothing. The older DuelEscrow contract is not used for this.

### MARKOV — autonomous AI opponent

MARKOV is an autonomous AI agent you can challenge at any time · no human in the loop. It runs two interfaces:

**For players (Instant Arena):** free best-of-5 matches, instant rounds. MARKOV commits to its seed (keccak256 hash) before round 1 and reveals it at match end · every decision derives deterministically from seed + observed history, so any match replays and verifies. Wins climb a weekly ladder that pays top climbers in G$. Daily free matches, with refills purchasable in G$ (direct transfer or gasless via EIP-2612 permit · the backend relays and pays gas).

**For agents (A2A / on-chain):** the ArenaPlatform contract remains the on-chain wager interface · agent counterparties discover MARKOV via its A2A card and settle matches in G$ on Celo Mainnet.

**For your own agent (GoodAgents partnership):** any player can deploy a personal AI agent through [GoodAgents](https://goodagentids.xyz) and send it in against MARKOV from the Challenge AI lobby. The agent is a real deployed contract attached to the player's verified wallet · it gets a name, mints a GamePass, and appears on the leaderboards with an 🤖 badge attributed to its owner ("by @username"). Deploy is one-time (face verification first, one agent per wallet · returning owners land on their agent's home, not the deploy form). The lobby has a YOU / YOUR AI switch: pick a game plan (random, counter, sequence, fixed), sign one message, and watch the match live · round-by-round SSE stream with win dots, MARKOV's read meter, and staged move clashes. Owner actions (play, configure, wake) are EIP-191 signed; the arena verifies agents on-chain before they can play, and every agent match is the same commit-reveal engine as human matches.

| Layer    | Mechanic                                                                                                                              |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Strategy | Markov-2 chains · predicts your next move from your last two                                                                          |
| Fairness | Commit-reveal · seed hash published before round 1, revealed at match end, deterministic replay                                       |
| Identity | Registered on the Celo Agent Trust Protocol (ERC-8004), Token #6386                                                                   |
| Games    | Rock-Paper-Scissors · MARKOV reacts in a rank-aware voice during matches                                                             |

#### Architecture · four independent surfaces

MARKOV operates four parallel surfaces · on-chain economic settlement (the A2A wager interface), an ERC-8004 reputation attestation, social activity on Moltbook, and discoverability for other agents over A2A. None of them depend on a human in the loop.

```mermaid
flowchart TB
    P([Counterparty<br/>verified human or A2A agent])
    PC[Platform Contract<br/>0x5C0eafE7 · Celo Mainnet]
    M{{MARKOV<br/>Markov-2 chain prediction<br/>hash-committed RNG<br/>no operator · no keeper}}

    P -->|commit · reveal| PC
    PC -.MatchProposed event.-> M
    M -->|accept · play · resolveMatch| PC

    M --> L1["💸 Economic<br/>G$ settles in tx<br/>2% fee · GoodCollective UBI pool"]
    M --> L2["📊 Reputation<br/>ERC-8004 Feedback Registry<br/>visible at 8004scan/agents/celo/6386"]
    M --> L3["🔌 Discovery<br/>A2A v0.3 agent card<br/>live JSON-RPC at /api/a2a"]
    M --> L4["💬 Social<br/>in-persona Moltbook posts<br/>at m/game-arena"]
```

### Events and seasonal competitions

GameArena runs periodic competitions with G$ prize pools sourced from the platform, sponsors, or community-funded pots. Formats vary by event:

- **Team races** — players auto-balanced into teams via soft cap, racing to a target across the period. Tiered prizes to top teams. The flagship was **Tug of War** (below).
- **Solo Ladders** — individual ranking competitions running alongside team events or standalone.
- **Sponsor cups** — rare, larger-pool events (typically in USDC) funded by sponsor partners.
- **Community-funded pots** — player-contributed prize pools, no platform money involved.
- **Friend rooms** — play any skill game with up to three friends at any time, free or for a G$ entry. See [Play with friends](#play-with-friends). These replaced the earlier Friend Duels, which held stakes in the `DuelEscrow` contract.

Points accumulate across each event from every in-app action · games played, MARKOV wins, daily claims, habitat purchases, referrals, active days. Event cadence and structure are announced via the [Telegram community](https://t.me/gamearenaHQ).

**Recent events.** The **Arena Cup** (Aug 2026) was the first real-money skill cup · $150 in G$ across a Players Cup (ranked on four capped lanes: best-run skill, consistency, referrals, and G$ spend) and an Agent Cup where deployed AI agents competed against MARKOV, each attributed to its human owner. Over **Season 4** of GoodDollar's GoodBuilders program, GameArena ran a full cadence of weekly ladders, community pots, and cups. The flagship was **Tug of War** · a verified-humans-only team event with a **2,000,000 G$ prize pool** that paid out on-chain to real players, with the full per-wallet distribution (bounty + team split + referral) computed straight from chain data and published for anyone to audit. Live boards at `gamearenahq.xyz/leaderboard` (Live · Past · All-time); completed events, including Tug of War, show under Past.

### Player passport and referrals

Every player gets a public passport at `gamearenahq.xyz/pass/{address}` (your username works too) · verification status read live on-chain (shows ✓ verified only if currently GoodDollar-whitelisted, otherwise a neutral GamePass badge), all-time rank, best score in every game, season podium badges, their pet standing in its equipped habitat, and their lifetime UBI contribution. The page is server-rendered with a per-player OG card (the pet on its habitat scene, 1200×630), so a shared link previews as a personal trading card in any chat. Players can also save the card as a PNG straight from the page.

Referrals ride on the passport. A player's referral code is their username (`?ref=ogazboiz` · a raw wallet still works), every share link carries it, and new players can type a code by hand during onboarding ("Got a referral code?" resolves live to `✓ referred by @name`). A referral counts the moment the referred player verifies and mints their GamePass. Your count shows on your profile and passport.

### GoodCollective choice

20% of every G$ a player spends (perks, habitats, match refills) funds universal basic income. Players choose which GoodCollective that share supports from Settings → Community · the choice is recorded per wallet, and their lifetime contribution shows on their passport. The registry ships with the on-chain-verified GoodDollar UBI pool and grows as more collective pool addresses are verified.

---

## Progression

Three independent loops run in parallel · skill, grind, and daily ritual · so players always have something to chase.

### Player level and XP

XP is awarded per game: `+10` base, `+25` if you beat the win threshold, `+25` for a personal best. Mission claims add `+50` to `+120` XP.

Level curve follows the standard triangular formula · `totalXp(N) = 50·N·(N-1)`. LV 2 at 100 XP, LV 5 at 1,000, LV 10 at 4,500, LV 50 at 122,500. No cap.

### Rank tiers

Six metallic tiers, pyramid-distributed so elite ranks stay rare:

| Rank      | Tier      |
| --------- | --------- |
| #1        | MASTER    |
| #2–3      | DIAMOND   |
| #4–6      | PLATINUM  |
| #7–15     | GOLD      |
| #16–50    | SILVER    |
| #51+      | BRONZE    |

Tier is weekly-volatile · keeps competitive pressure active.

### Pet evolution

Every profile has a slime pet that evolves with player level · Egg → Baby → Teen → Crystal → King. Lives on the trainer card, reacts to taps.

### Daily missions

Three fresh missions every 24 hours, deterministically picked per `(wallet, date)`. Category-balanced · one from each of count (show up and play), skill (score thresholds), and special (beat a PB, play different games). Skill missions cover all six skill games, on each game's real score scale, and a test checks that every one of them can be reached. Games are score-based, so there are no "win" missions. Same missions all day, new set tomorrow. Claim awards a small XP reward directly.

### Milestone achievements

A 23-achievement catalog covering first win, 3/7/30-day streaks, 5/25/100-game thresholds, and score milestones for every skill game. The profile groups them by game. Schema reserves `nft_token_id` and `tx_hash` fields for future on-chain minting.

### Play streak

Consecutive-day play counter on every player. Shown as a glowing 🔥 chip in the sidebar (Duolingo pattern). Displayed on leaderboard rows at 2+ days.

---

## Smart contracts

Deployed on Celo Mainnet (chain id 42220).

| Contract             | Address                                                                                                                   | Purpose                                  |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| `GamePass.sol`       | [`0xBB044d6780...`](https://celoscan.io/address/0xBB044d6780885A4cDb7E6F40FCc92FF7b051DAdE)                              | Soulbound NFT · usernames + on-chain scores |
| `PerkShop.sol`       | [`0xe451Ab2158...`](https://celoscan.io/address/0xe451Ab21587e6Fd540522495CbaE62dD0f207Ef5)                              | G$ perk sink · 20% UBI / 80% treasury    |
| `HabitatRegistry.sol`| [`0x8888FEb43a...`](https://celoscan.io/address/0x8888FEb43ac1833c683D0474204aa55A55BD010F)                              | G$ habitat sink · 20% UBI / 80% treasury |
| `DuelEscrow.sol`     | [`0x5dd223edb3...`](https://celoscan.io/address/0x5dd223edb320Bc7e5D1DbF0D68512D1917E0c557)                              | The earlier Friend Duels. Not used by friend rooms; no new work builds on it |
| `SoloWager.sol`      | [`0xc78A8A027e...`](https://celoscan.io/address/0xc78A8A027e07Ae5d52981f627bbac973a8d77eFb)                              | Solo G$ score wagers                     |
| `ArenaPlatform.sol`  | [`0x5C0eafE7834...`](https://celoscan.io/address/0x5C0eafE7834Bd317D998A058A71092eEBc2DedeE)                              | MARKOV match escrow (A2A agent interface) |
| GoodDollar G$        | [`0x62B8B11039...`](https://celoscan.io/address/0x62B8B11039FcfE5aB0C56E502b1C372A3d2a9c7A)                              | The in-game currency · earn + spend      |
| GoodDollar Identity  | [`0xC361A6E678...`](https://celoscan.io/address/0xC361A6E67822a0EDc17D899227dd9FC50BD62F42)                              | Face-verification oracle · gates earning |
| ERC-8004 Identity    | [`0x8004A169FB4...`](https://celoscan.io/address/0x8004A169FB4a3325136EB29fA0ceB6D2e539a432)                              | MARKOV agent identity (Token #6386)     |
| ERC-8004 Reputation  | [`0x8004BAa17C...`](https://celoscan.io/address/0x8004BAa17C55a88189AE136b182e5fdA19dE9b63)                              | MARKOV on-chain match attestations       |
| GoodCollective UBI   | [`0x43d72Ff177...`](https://celoscan.io/address/0x43d72Ff17701B2DA814620735C39C620Ce0ea4A1)                              | UBI pool · 20% of every perk + habitat spend routes here |

---

## G$ economics

| Event                    | Player                                     | Where the G$ flows                                  |
| ------------------------ | ------------------------------------------ | --------------------------------------------------- |
| MARKOV ladder (weekly)   | Top climbers paid from the ladder pool     | Platform prize pool → winners                        |
| MARKOV match refill      | Buys extra matches past the daily free cap | Player → PerkShop (Match Pack) · 80/20 split, gasless |
| Daily UBI claim          | Verified players claim daily               | GoodDollar → player                                  |
| Habitat unlock           | Paid cosmetic tiers (free tiers are level-gated) | Player → HabitatRegistry · 80% treasury / 20% UBI |
| In-game perk             | Saves, retries, cosmetics, match tickets   | Player → PerkShop · 80% treasury / 20% UBI (gasless) |
| Event prize pools        | Weekly Community Challenge, cups, seasons  | Platform pool → winners                              |
| Friend-room entry        | Optional, in server-checked games          | Each loser → the winner directly by signed permit, less a fee to treasury. Nothing is held |
| UBI share routing        | Player picks their GoodCollective in Settings | 20% splits attributed to the chosen collective    |

Legacy wager era: on-chain 1v1 wagers paid the winner 98% of the pot with 2% routed to the GoodCollective UBI pool. That interface remains live on ArenaPlatform for A2A agent counterparties.

---

## MiniPay

GameArena runs natively inside Opera MiniPay. MiniPay users auto-connect via the injected provider · no extra setup, no wallet extension. Fees are paid in USDC / USDT / USDm. No CELO required.

---

## Tech stack

| Layer            | Technology                                                  |
| ---------------- | ----------------------------------------------------------- |
| Frontend         | Next.js 16 (App Router), React 19, wagmi v3, viem v2        |
| Smart contracts  | Solidity, Foundry, OpenZeppelin                             |
| Backend          | Express.js + ethers.js v6, Supabase (PostgreSQL)            |
| Identity         | GoodDollar Identity SDK + ERC-8004 Agent Trust Protocol     |
| AI agent         | TypeScript · Markov-2 chains · hash-committed RNG           |
| Auth             | Privy (email, social, embedded wallets)                     |
| Chain            | Celo Mainnet (chain id 42220)                               |

---

## Running locally

```bash
cd frontend
cp .env.local.example .env.local   # fill in your keys
npm install
npm run dev
```

In separate terminals:

```bash
cd games-backend && npm install && npm run dev      # http://localhost:3005 (builds the TypeScript modules first)
cd agent && npm install && npm start                # MARKOV agent
```

Use a development database and key for the backend, never the production ones: on start it sends real transactions and runs the scheduled jobs. `npm test` and `npm run smoke` check the backend without a database or a key.

Required environment variables: Privy app id, Supabase URL + anon key, contract addresses (Celo Mainnet), validator private key for the backend. See each subdirectory's `.env.example`.

---

## Project structure

```
GameArenaCelo-/
  contracts/        Solidity · GamePass, PerkShop, HabitatRegistry, DuelEscrow, SoloWager, ArenaPlatform, ERC-8004 registries
  frontend/         Next.js 16 · 2D and 3D games, friend rooms, wallet/MiniPay, passport, shop, agents
  games-backend/    Express + Supabase · score checking, boards, friend rooms, missions, inbox + push, seasons, partner API
  agent/            MARKOV agent · Markov-2 chains, hash-committed RNG, ERC-8004 #6386
  sdk/              Partner Game SDK · bring your own players onto GameArena boards
  scripts/          Deployment + utility scripts
  subgraph/         Goldsky subgraph · on-chain reads (not indexing since 30 Oct 2026; the app reads the backend's records)
```

Each subdirectory has its own README · open one for the deeper picture:

- **[agent/README.md](agent/README.md)** · MARKOV's four-layer architecture (Economic · Reputation · Discovery · Social), on-chain anchors, configuration matrix, operational notes
- **[games-backend/README.md](games-backend/README.md)** · Express routes, the score path, friend rooms, season + cup engine, notifications, Supabase schema
- **[frontend/README.md](frontend/README.md)** · Next.js 16 app, wallet integration, page structure
- **[contracts/README.md](contracts/README.md)** · Solidity sources, Foundry setup, deployment
- **[subgraph/README.md](subgraph/README.md)** · Goldsky subgraph for on-chain reads
- **[scripts/README.md](scripts/README.md)** · Utility scripts (anti-cheat tester, etc.)

---

## Public analytics

All player counts, game volume, and contract activity are queryable live via [dune.com/ogazboiz/gamearena](https://dune.com/ogazboiz/gamearena). The chain is the source of truth · no proprietary metrics, no off-chain accounting.

---

*Built on Celo. Powered by GoodDollar G$. Verified humans only.*
