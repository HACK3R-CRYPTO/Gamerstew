"use client";

import { useEffect, useState } from "react";

type Run = {
  score: number;
  mode: string;
  guest?: boolean;
  continued?: boolean;
} & (
  | { game: "simon"; rounds: number }
  | {
      game: "rhythm";
      song: string;
      songId: string;
      accuracy: number;
      combo: number;
      grade: string;
    }
  | { game: "ladder"; solved: number; perfect: number }
);

const themes = {
  simon: ["Simon Memory", "simon-core.jpg", "#84ffdf", "#241047"],
  rhythm: ["Rhythm Rush", "rhythm.jpg", "#69edff", "#130d39"],
  ladder: ["Word Ladder", "ladder-summit.webp", "#ffe278", "#28155b"],
} as const;

function challenge(run: Run) {
  const url = new URL("https://gamearenahq.xyz/games/" + run.game);
  if (run.game !== "ladder") {
    const beat = run.game === "simon" ? run.rounds : run.score;
    if (beat > 0) {
      url.searchParams.set("beat", String(beat));
      url.searchParams.set("mode", run.mode);
      if (run.game === "rhythm") url.searchParams.set("song", run.songId);
    }
  }
  return `I scored ${run.score.toLocaleString("en-US")} in ${themes[run.game][0]}. Your turn! ${url}`;
}

async function makeCard(run: Run) {
  const [title, src, accent, base] = themes[run.game];
  const art = new Image();
  art.src = "/games/covers/" + src;
  await Promise.all([
    art.decode().catch(() => undefined),
    document.fonts.load('80px "Melon Pop"').catch(() => undefined),
  ]);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1080;
  const c = canvas.getContext("2d");
  if (!c) throw Error("Canvas unavailable");
  c.fillStyle = base;
  c.fillRect(0, 0, 1080, 1080);
  if (art.naturalWidth) {
    const h = (1080 * art.naturalHeight) / art.naturalWidth;
    c.drawImage(art, 0, run.game === "simon" ? 0 : 30, 1080, h);
  }
  const shade = c.createLinearGradient(0, 0, 0, 650);
  shade.addColorStop(0, base);
  shade.addColorStop(0.17, base + "40");
  shade.addColorStop(0.53, base + "00");
  shade.addColorStop(0.94, base);
  c.fillStyle = shade;
  c.fillRect(0, 0, 1080, 1080);
  const label = (
    text: string,
    x: number,
    y: number,
    size: number,
    color: string,
    width = 950,
    display = false,
  ) => {
    c.fillStyle = color;
    c.font = display
      ? `${size}px "Melon Pop",system-ui`
      : `800 ${size}px system-ui`;
    c.fillText(text, x, y, width);
  };
  c.shadowColor = "#130727";
  c.shadowBlur = 12;
  label("Game Arena", 48, 78, 52, "white", 380, true);
  c.textAlign = "right";
  label(title.toUpperCase(), 1032, 72, 34, "white", 450);
  c.textAlign = "center";
  if (run.game === "simon") {
    c.fillStyle = "#130d30";
    c.beginPath();
    c.ellipse(540, 278, 82, 67, 0, 0, Math.PI * 2);
    c.fill();
    label("CLEARED", 540, 257, 18, "white");
    label(String(run.rounds), 540, 324, 72, "#ffdb75", 120, true);
  }
  const mode = run.continued
    ? "Continued run"
    : run.guest && run.mode === "ranked"
      ? "Guest run"
      : run.mode === "speed"
        ? "Max speed"
        : run.mode === "sudden"
          ? "Sudden death"
          : run.mode;
  const ribbon = run.game === "rhythm" ? run.song + "   ·   " + mode : mode;
  label(ribbon.toUpperCase(), 540, 552, 34, "white");
  label(run.score.toLocaleString("en-US"), 540, 706, 150, accent, 940, true);
  c.shadowBlur = 0;
  const stats =
    run.game === "rhythm"
      ? [
          `Grade ${run.grade}`,
          `${run.accuracy}% accuracy`,
          `${run.combo}× combo`,
        ]
      : run.game === "ladder"
        ? [`${run.solved} solved`, `${run.perfect} perfect`]
        : [`${run.rounds} ${run.rounds === 1 ? "round" : "rounds"} cleared`];
  label(stats.join("   ·   "), 540, 784, 39, "#e5dcff");
  const hook =
    run.game === "simon"
      ? `Can you clear round ${run.rounds + 1}?`
      : run.game === "ladder"
        ? "Can you beat my climb?"
        : "Your turn. Beat my score!";
  label(hook, 540, 888, 58, "white", 960, true);
  c.fillStyle = "#ffffff38";
  c.fillRect(64, 936, 952, 2);
  label("gamearenahq.xyz", 540, 1020, 52, accent, 900, true);
  return new Promise<File>((resolve, reject) =>
    canvas.toBlob((blob) => {
      if (!blob) return reject(Error("PNG unavailable"));
      resolve(
        new File([blob], title.toLowerCase().replace(" ", "-") + ".png", {
          type: "image/png",
        }),
      );
    }, "image/png"),
  );
}

export default function ScoreCard(run: Run) {
  // Snapshot primitives so unrelated result updates don't re-render the PNG.
  const id = JSON.stringify(run);
  const [card, setCard] = useState<{ id: string; file: File | null }>();
  useEffect(() => {
    let cancelled = false;
    makeCard(JSON.parse(id))
      .catch(() => null)
      .then((file) => {
        if (!cancelled) setCard({ id, file });
      });
    return () => {
      cancelled = true;
    };
  }, [id]);
  if (card?.id !== id || !card.file) return null;
  const file = card.file;
  const files = [file];
  const share = async () => {
    try {
      if (navigator.share && navigator.canShare?.({ files })) {
        await navigator.share({ files, text: challenge(run) });
        return;
      }
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
    }
    const link = document.createElement("a");
    link.href = URL.createObjectURL(file);
    link.download = file.name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  };
  return (
    <button
      type="button"
      onClick={share}
      style={{
        display: "inline-flex",
        gap: 8,
        alignItems: "center",
        justifyContent: "center",
        minHeight: 44,
        borderRadius: 16,
        border: "1px solid #cbb8ff",
        width: "100%",
        background: "#f3eeff",
        color: "#5028a6",
        fontSize: 14,
        fontWeight: 800,
      }}
    >
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        <path d="M12 15V3m-5 5 5-5 5 5M4 13v6a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6" />
      </svg>
      Share score card
    </button>
  );
}
