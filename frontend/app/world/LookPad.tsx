"use client";

// ─── Right-half mobile camera LookPad ────────────────────────────────────────
// Dedicated dual-thumb touch zone for rotating the 3D camera on phones without
// Three.js OrbitControls fighting the left movement joystick.
//
//   • Owns its own `pointerId` via setPointerCapture (100% isolated from
//     Joystick.tsx on the left 50% of the screen).
//   • Velocity-accelerated Roblox/PUBG look curve: slow drag = precise aim,
//     fast flick = crisp 180° turn; pitch clamped [0.04, 1.12] rad so the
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

const MIN_PITCH = 0.04; // ~2° above ground — never clips the street
const MAX_PITCH = 1.12; // ~64° overhead — never gimbal-flips
const YAW_SENS = 0.0058;
const PITCH_SENS = 0.0044;
const MOVE_DEADZONE = 4; // px before camera moves (keeps quick taps rock-steady)
const DOUBLE_TAP_RADIUS = 40;

export default function LookPad() {
  const pointerId = useRef<number | null>(null);
  const last = useRef({ x: 0, y: 0, t: 0 });
  const start = useRef({ x: 0, y: 0, t: 0, moved: false });
  const lastTap = useRef<{ x: number; y: number; t: number } | null>(null);

  const releasePointer = useCallback(() => {
    lastTap.current = null;
    if (pointerId.current === null) return;
    pointerId.current = null;
    worldControls.orbiting = false;
  }, []);

  const onDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (pointerId.current !== null || e.button !== 0) return;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { return; }
    pointerId.current = e.pointerId;
    const now = performance.now();
    last.current = { x: e.clientX, y: e.clientY, t: now };
    start.current = { x: e.clientX, y: e.clientY, t: now, moved: false };
    worldControls.orbiting = true;
    worldControls.lookedAt = now;
  }, []);

  const onMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (pointerId.current !== e.pointerId) return;
    const now = performance.now();
    const totalDist = Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y);
    if (!start.current.moved && totalDist <= MOVE_DEADZONE) {
      last.current = { x: e.clientX, y: e.clientY, t: now };
      return;
    }
    start.current.moved = true;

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
    e.stopPropagation();
    if (pointerId.current !== e.pointerId) return;
    pointerId.current = null;
    const now = performance.now();
    worldControls.orbiting = false;
    worldControls.lookedAt = now;

    const previous = lastTap.current;
    lastTap.current = null;
    const { x, y, t, moved } = start.current;
    if (e.type !== "pointerup" || moved || now - t >= 280 ||
        Math.hypot(e.clientX - x, e.clientY - y) > MOVE_DEADZONE) return;

    // In Charge, actionTap means "put down". Camera gestures must never drop a device.
    if (useAppStore.getState().mode === "restore" && useRestoreStore.getState().nearIdx != null) {
      worldControls.actionTap = true;
    } else if (previous && now - previous.t < 300 &&
               Math.hypot(x - previous.x, y - previous.y) <= DOUBLE_TAP_RADIUS) {
      worldControls.camRecenter = true;
    } else {
      lastTap.current = { x, y, t: now };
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
      onLostPointerCapture={onUp}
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
