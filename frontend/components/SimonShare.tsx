"use client";

import { useEffect, useState } from "react";

type Run = { score: number; rounds: number; mode: string; guest?: boolean; continued?: boolean };

async function makeCard({ score, rounds, mode, guest, continued }: Run) {
  const art = new Image();
  art.src = "/games/covers/simon-core.jpg";
  await Promise.all([
    art.decode().catch(() => undefined),
    document.fonts?.load('80px "Melon Pop"').catch(() => undefined),
  ]);

  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1080;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");
  const bg = ctx.createLinearGradient(0, 0, 0, 1080);
  bg.addColorStop(0, "#170735");
  bg.addColorStop(.5, "#482493");
  bg.addColorStop(1, "#100625");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1080, 1080);
  if (art.naturalWidth) {
    ctx.drawImage(art, 0, 0, 1080, 608);
    const fade = ctx.createLinearGradient(0, 0, 0, 608);
    fade.addColorStop(0, "#100628ed");
    fade.addColorStop(.24, "#10062800");
    fade.addColorStop(.63, "#10062800");
    fade.addColorStop(1, "#26104f");
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, 1080, 608);
    ctx.fillStyle = "#26104f";
    ctx.fillRect(0, 608, 1080, 472);
  }
  const label = (copy: string, x: number, y: number, size: number, color: string, display = false, width = 972) => {
    ctx.fillStyle = color;
    ctx.font = display ? `${size}px "Melon Pop", system-ui, sans-serif` : `800 ${size}px system-ui, sans-serif`;
    ctx.fillText(copy, x, y, width);
  };
  label("Game Arena", 48, 82, 55, "#fff", true, 400);
  ctx.textAlign = "right";
  label("SIMON MEMORY", 1032, 74, 34, "#fff", false, 430);
  ctx.textAlign = "center";
  // Place the cleared round count inside the same display as the game.
  ctx.fillStyle = "#130d30";
  ctx.beginPath();
  ctx.ellipse(540, 278, 82, 67, 0, 0, Math.PI * 2);
  ctx.fill();
  label("CLEARED", 540, 257, 18, "#e4dcff");
  label(String(rounds), 540, 324, 72, "#ffdb75", true, 120);
  const run = continued ? "CONTINUED RUN" : guest && mode === "ranked" ? "GUEST RUN" : mode.toUpperCase();
  label(run + "   ·   FINAL SCORE", 540, 620, 31, "#d6c8ff");
  label(score.toLocaleString("en-US"), 540, 767, 158, "#8effe4", true);
  label(rounds ? `Can you clear round ${rounds + 1}?` : "How far can you go?", 540, 862, 52, "#fff");
  ctx.fillStyle = "#ffffff36";
  ctx.fillRect(72, 919, 936, 2);
  label("gamearenahq.xyz", 540, 1010, 57, "#ffda78", true);
  return new Promise<File>((resolve, reject) => {
    canvas.toBlob(blob => {
      if (!blob) return reject(new Error("PNG unavailable"));
      resolve(new File([blob], "simon-memory.png", { type: "image/png" }));
    }, "image/png");
  });
}

export default function SimonShare({ score, rounds, mode, guest, continued }: Run) {
  const id = `${guest}/${continued}/${mode}/${rounds}/${score}`;
  const [card, setCard] = useState<{ id: string; file: File | null }>();
  // Keep the eventual share call inside the tap gesture, including on iOS.
  useEffect(() => {
    let cancelled = false;
    makeCard({ score, rounds, mode, guest, continued }).catch(() => null).then(file => {
      if (!cancelled) setCard({ id, file });
    });
    return () => { cancelled = true; };
  }, [id, mode, rounds, score, guest, continued]);

  if (card?.id !== id || !card.file) return null;
  const file = card.file;
  const files = [file];
  const share = async () => {
    try {
      if (navigator.share && navigator.canShare?.({ files })) {
        const url = new URL("https://gamearenahq.xyz/games/simon");
        if (rounds > 0) {
          url.searchParams.set("beat", String(rounds));
          url.searchParams.set("mode", mode);
        }
        await navigator.share({ files, text: `Try Simon Memory on Game Arena! ${url}` });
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
    <button type="button" onClick={share} style={{
      display: "inline-flex", gap: 8, alignItems: "center", justifyContent: "center",
      minHeight: 44, borderRadius: 16, border: "1px solid #cbb8ff", width: "100%",
      background: "#f3eeff", color: "#5028a6", fontSize: 14, fontWeight: 800,
    }}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M12 15V3m-5 5 5-5 5 5M4 13v6a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6" />
      </svg>
      Share score card
    </button>
  );
}
