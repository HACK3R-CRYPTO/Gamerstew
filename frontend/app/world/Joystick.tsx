"use client";

// ─── On-screen touch joystick ────────────────────────────────────────────────
// A DOM control (outside the Canvas) that feeds the SAME worldControls.input the
// keyboard writes, so the world is fully playable on a phone. Up on the stick =
// forward (negative z), matching the camera-relative controller in Player.tsx.
//
// Two thumbs, like a shooter on a phone: the LEFT HALF of the screen moves, the
// RIGHT HALF looks, both at once, with the phone upright or on its side.
//
// The stick FLOATS: it is drawn resting at the bottom-left, but the whole left
// half of the screen is its touch area, and it jumps to wherever the thumb
// lands. Before, only the small pad counted: a left thumb that landed a little
// off it fell on the 3D view instead, the view then had two fingers on it, and
// it read them as a pinch. That is why two thumbs did not work. A fixed pad has to be found without looking and is in the wrong place
// for half of all hands; this one is always under the thumb (the layout Apple's
// game-control guidance recommends: a stick where the thumb lands for movement,
// the rest of the screen for turning the view). The right side of the screen is
// left alone for looking around and for tapping.
//
// A quick tap inside the stick's area that does not move still counts as the
// game's tap (flipping a breaker), so that half of the screen is not dead.

import { useCallback, useEffect, useRef, useState } from "react";
import { useAppStore } from "./appStore";
import { worldControls } from "./controls";

const KNOB_RATIO = 0.44;
const DEAD_ZONE = 0.12;

export default function Joystick() {
  const zoneRef = useRef<HTMLDivElement>(null);
  const pointerId = useRef<number | null>(null);
  const press = useRef({ x: 0, y: 0, t: 0, far: false });
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  // where the pad is drawn, inside the zone: null = resting at the bottom-left
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  // a pad sized for the screen: big enough for a thumb on a small phone, never huge on a tablet
  const [base, setBase] = useState(118);
  useEffect(() => {
    const fit = () => setBase(Math.round(Math.max(104, Math.min(136, window.innerWidth * 0.3))));
    fit(); window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);
  const radius = base / 2, knobSize = Math.round(base * KNOB_RATIO);

  const setFromDelta = useCallback((dx: number, dy: number) => {
    const len = Math.hypot(dx, dy);
    const clamped = Math.min(len, radius);
    const nx = len > 0 ? (dx / len) * clamped : 0;
    const ny = len > 0 ? (dy / len) * clamped : 0;
    setKnob({ x: nx, y: ny });
    // a small dead centre, so a resting thumb does not creep the character
    const mag = clamped / radius;
    const live = Math.max(0, (mag - DEAD_ZONE) / (1 - DEAD_ZONE));
    worldControls.input.x = len > 0 ? (dx / len) * live : 0; // right +
    worldControls.input.z = len > 0 ? (dy / len) * live : 0; // down +, up (forward) -
  }, [radius]);

  const onDown = useCallback((e: React.PointerEvent) => {
    e.stopPropagation();
    if (pointerId.current !== null || e.button !== 0) return;
    const rect = zoneRef.current?.getBoundingClientRect();
    if (!rect) return;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { return; }
    // Clamp the drawing only. Even at a screen edge, movement starts at zero.
    const cx = Math.max(rect.left + radius + 6, Math.min(rect.right - radius - 6, e.clientX));
    const cy = Math.max(rect.top + radius + 6, Math.min(rect.bottom - radius - 6, e.clientY));
    setAt({ x: cx - rect.left, y: cy - rect.top });
    pointerId.current = e.pointerId;
    press.current = { x: e.clientX, y: e.clientY, t: performance.now(), far: false };
    setFromDelta(0, 0);
  }, [radius, setFromDelta]);

  const onMove = useCallback((e: React.PointerEvent) => {
    e.stopPropagation();
    if (pointerId.current !== e.pointerId) return;
    const dx = e.clientX - press.current.x;
    const dy = e.clientY - press.current.y;
    if (Math.hypot(dx, dy) > radius * DEAD_ZONE) press.current.far = true;
    setFromDelta(dx, dy);
  }, [radius, setFromDelta]);

  const resetStick = useCallback(() => {
    pointerId.current = null;
    setKnob({ x: 0, y: 0 });
    setAt(null);
    worldControls.input.x = 0;
    worldControls.input.z = 0;
  }, []);

  const onUp = useCallback((e: React.PointerEvent) => {
    e.stopPropagation();
    if (pointerId.current !== e.pointerId) return;
    resetStick();
    // a quick tap that never moved is the game's tap, not a step
    const { x, y, t, far } = press.current;
    if (e.type === "pointerup" && !far && performance.now() - t < 300 &&
        Math.hypot(e.clientX - x, e.clientY - y) <= radius * DEAD_ZONE &&
        useAppStore.getState().mode === "restore") {
      worldControls.actionTap = true;
    }
  }, [radius, resetStick]);
  // never leave the character running if the page is hidden or loses focus mid-drag
  useEffect(() => {
    const onVis = () => { if (document.hidden) resetStick(); };
    window.addEventListener("blur", resetStick);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.removeEventListener("blur", resetStick);
      document.removeEventListener("visibilitychange", onVis);
      worldControls.input.x = 0;
      worldControls.input.z = 0;
    };
  }, [resetStick]);

  return (
    <div
      ref={zoneRef}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onLostPointerCapture={onUp}
      aria-label="Move"
      style={{
        position: "absolute",
        left: 0,
        bottom: 0,
        width: "50%",
        // everything under the top row of buttons and readouts
        top: "calc(118px + env(safe-area-inset-top))",
        touchAction: "none",
        userSelect: "none",
        WebkitUserSelect: "none",
        WebkitTouchCallout: "none",
        zIndex: 9, // under the on-screen buttons (they stay pressable), over the 3D view
      }}
    >
      <div
        style={{
          position: "absolute",
          left: at ? at.x - radius : "max(18px, env(safe-area-inset-left))",
          ...(at ? { top: at.y - radius } : { bottom: "calc(22px + env(safe-area-inset-bottom))" }),
          width: base,
          height: base,
          borderRadius: "50%",
          background: at ? "rgba(20,8,40,0.5)" : "rgba(20,8,40,0.32)",
          border: `1.5px solid rgba(255,255,255,${at ? 0.45 : 0.25})`,
          boxShadow: at ? "0 0 0 6px rgba(255,255,255,0.06)" : "none",
          backdropFilter: "blur(4px)",
          WebkitBackdropFilter: "blur(4px)",
          pointerEvents: "none",
          transition: at ? "none" : "background .2s ease, border-color .2s ease",
        }}
      >
        <div
          style={{
            position: "absolute",
            left: radius - knobSize / 2 + knob.x,
            top: radius - knobSize / 2 + knob.y,
            width: knobSize,
            height: knobSize,
            borderRadius: "50%",
            background: "radial-gradient(circle at 35% 30%, #ffd98a, #d9a441)",
            boxShadow: "0 2px 8px rgba(0,0,0,0.4)",
          }}
        />
      </div>
    </div>
  );
}
