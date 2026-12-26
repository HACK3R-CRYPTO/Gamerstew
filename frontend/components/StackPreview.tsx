"use client";

import { useEffect, useRef } from "react";
import { BLOCK_H, drawIso, place } from "@/lib/stackDraw";

export default function StackPreview() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(ctx.canvas.width / 640, 0, 0, ctx.canvas.height / 360, 0, 0);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const base = { x: 190, z: 190, w: 260, d: 260, hue: 190 };
    let frame = 0;
    const render = (time: number) => {
      ctx.clearRect(0, 0, 640, 360);
      for (let i = -10; i <= 0; i++) {
        drawIso(ctx, { ...base, hue: 202 - i * 8 }, 320, 192 - i * BLOCK_H, .51, false, false);
      }
      const offset = reduced.matches ? -146 : -170 * Math.cos(time / 650);
      drawIso(ctx, place(base, 1, base.x + offset, base.w), 320, 192 - BLOCK_H, .51, false, true);
      if (!reduced.matches) frame = requestAnimationFrame(render);
    };
    render(0);
    return () => cancelAnimationFrame(frame);
  }, []);
  return <canvas ref={ref} width={640} height={360} style={{display:"block", width:"100%", borderRadius:"inherit", background:"linear-gradient(#30116955,#ef729c33),url(/games/stack-sky.webp) center 90% / cover"}} />;
}
