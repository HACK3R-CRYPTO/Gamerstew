"use client";

// ─── Right-half mobile camera LookPad ────────────────────────────────────────
// Dedicated dual-thumb touch zone for rotating the 3D camera on phones without
// Three.js OrbitControls fighting the left movement joystick.
//
//   • Owns its own `pointerId` via setPointerCapture (100% isolated from
//     Joystick.tsx on the left 50% of the screen).
//   • Velocity-accelerated Roblox/PUBG look curve: slow drag = precise aim,
//     fast flick = crisp 180° turn; pitch clamped [0.16, 1.12] rad so the
//     camera never clips underground or flips over the character's head.
//   • Preserves quick-tap action (Restore flip) when the finger stays within
//     the tap deadzone, and supports double-tap to recenter (bypassed while
//     standing next to a Restore breaker so rapid flips are never swallowed).
//   • Hardened against OS interruptions via onLostPointerCapture, window blur,
//     and document visibilitychange.

import { useCallback, useEffect, useRef } from "react";
import { worldControls } from "./controls";
import { useAppStore } from "./appStore";
import { useRestoreStore } from "./restore";

const MIN_PITCH = 0.16; // ~9° above ground — never clips the street
const MAX_PITCH = 1.12; // ~64° overhead — never gimbal-flips
const YAW_SENS = 0.0058;
const PITCH_SENS = 0.0044;
const MOVE_DEADZONE = 4; // px before camera moves (keeps quick taps rock-steady)
const DRAG_THRESHOLD = 10; // px before a press is classified as a look drag

export default function LookPad() {
  const pointerId = useRef<number | null>(null);
  const last = useRef({ x: 0, y: 0, t: 0 });
  const start = useRef({ x: 0, y: 0, t: 0, dragged: false, moved: false });
  const lastTapAt = useRef(0);

  const releasePointer = useCallback(() => {
    if (pointerId.current === null && !worldControls.orbiting) return;
    pointerId.current = null;
    worldControls.orbiting = false;
  }, []);

  const onDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerId.current !== null) return;
    e.stopPropagation();
    pointerId.current = e.pointerId;
    const now = performance.now();
    last.current = { x: e.clientX, y: e.clientY, t: now };
    start.current = { x: e.clientX, y: e.clientY, t: now, dragged: false, moved: false };
    worldControls.orbiting = true;
    worldControls.lookedAt = now;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* ignore */ }
  }, []);

  const onMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerId.current !== e.pointerId) return;
    e.stopPropagation();
    const now = performance.now();
    const totalDist = Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y);
    if (!start.current.moved && totalDist <= MOVE_DEADZONE) {
      last.current = { x: e.clientX, y: e.clientY, t: now };
      return;
    }
    start.current.moved = true;
    if (!start.current.dragged && totalDist > DRAG_THRESHOLD) {
      start.current.dragged = true;
    }

    const dx = e.clientX - last.current.x;
    const dy = e.clientY - last.current.y;
    const dtMs = Math.max(8, now - last.current.t);
    last.current = { x: e.clientX, y: e.clientY, t: now };

    // Velocity-accelerated look curve: precise when slow, snappy on flicks
    const speed = Math.hypot(dx, dy) / dtMs; // px/ms
    const accel = 1 + Math.max(0, Math.min(1.1, (speed - 0.35) * 0.8));
    worldControls.camTargetYaw -= dx * YAW_SENS * accel;
    worldControls.camTargetPitch = Math.max(
      MIN_PITCH,
      Math.min(MAX_PITCH, worldControls.camTargetPitch + dy * PITCH_SENS * accel),
    );
    worldControls.lookedAt = now;
  }, []);

  const onUp = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerId.current !== e.pointerId) return;
    e.stopPropagation();
    pointerId.current = null;
    const now = performance.now();
    worldControls.orbiting = false;
    worldControls.lookedAt = now;

    if (e.type === "pointerup" && !start.current.dragged && now - start.current.t < 280) {
      const nearBreaker =
        useAppStore.getState().mode === "restore" &&
        useRestoreStore.getState().nearIdx != null;
      if (!nearBreaker && now - lastTapAt.current < 300) {
        // Double-tap on the right look pad: smoothly recenter behind the character
        worldControls.camRecenter = true;
        lastTapAt.current = 0;
      } else {
        worldControls.actionTap = true;
        lastTapAt.current = nearBreaker ? 0 : now;
      }
    }
  }, []);

  useEffect(() => {
    const onVis = () => { if (document.hidden) releasePointer(); };
    window.addEventListener("blur", releasePointer);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.removeEventListener("blur", releasePointer);
      document.removeEventListener("visibilitychange", onVis);
      releasePointer();
    };
  }, [releasePointer]);

  return (
    <div
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onLostPointerCapture={releasePointer}
      aria-label="Look around"
      style={{
        position: "absolute",
        right: 0,
        bottom: 0,
        width: "50%",
        top: "calc(118px + env(safe-area-inset-top))",
        touchAction: "none",
        userSelect: "none",
        WebkitUserSelect: "none",
        WebkitTouchCallout: "none",
        zIndex: 9, // under HUD action buttons (zIndex 20), over the 3D canvas
      }}
    />
  );
}
