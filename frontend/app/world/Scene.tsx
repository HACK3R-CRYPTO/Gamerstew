"use client";

// ─── Everything that lives inside the <Canvas> ───────────────────────────────
// Assembles the street, the NEPA light rig + director, props, the danfo and the
// player, plus the mobile perf governor (AdaptiveDpr + PerformanceMonitor +
// a hard fps cap driven by a manual render loop).

import { nextFrame } from "./pacing";
import { quality } from "./quality";
import { Component, lazy, memo, Suspense, useEffect, useRef } from "react";
import { useThree, useStore } from "@react-three/fiber";
import {
  OrbitControls,
  Environment,
  Lightformer,
} from "@react-three/drei";
import Lights from "./Lights";
import Batch from "./Batch";
import Street from "./Street";
import Neighbourhood from "./Neighbourhood";
import SideStreet from "./SideStreet";
import LoopRoads from "./LoopRoads";
import StreetProps from "./StreetProps";
import Danfo from "./Danfo";
import Keke from "./Keke";
import Cars from "./Cars";

// Lazy-load FreeRoam (@react-three/rapier WASM) and desktop-only PostFX
// (@react-three/postprocessing) so mobile gameplay never downloads either.
const FreeRoam = lazy(() => import("./FreeRoam"));
const PostFX = lazy(() => import("./PostFX"));
const MarketCrossings = lazy(() => import("./MarketCrossings"));

// Optional scenery must never take the whole game down on an asset error.
class MarketBoundary extends Component {
  state = { unavailable:false };
  static getDerivedStateFromError() { return { unavailable:true }; }
  render() {
    return this.state.unavailable ? null : <Suspense fallback={null}><MarketCrossings /></Suspense>;
  }
}
import MarketStalls from "./MarketStalls";
import Traffic from "./Traffic";
import Pickups from "./Pickups";
import Billboard from "./Billboard";
import Trees from "./Trees";
import GasStation from "./GasStation";
import StreetClutter from "./StreetClutter";
import Signboards from "./Signboards";
import Generators from "./Generators";
import PolesAndWires from "./PolesAndWires";
import LaundryLines from "./LaundryLines";
import Player from "./Player";
import Pedestrians from "./Pedestrians";
import LagosBuildings from "./LagosBuildings";
import NepaDirector from "./NepaDirector";
import Devices from "./Devices";
import GameDirector from "./GameDirector";
import PowerPoints from "./PowerPoints";
import RestoreDirector from "./RestoreDirector";
import GuideArrow from "./GuideArrow";
import IntroDirector from "./IntroDirector";
import PerfProbe from "./PerfProbe";
import { useWorldStore } from "./store";
import { useAppStore } from "./appStore";
import { worldControls } from "./controls";
import { rememberSettled, deviceFacts } from "./quality";
import { track } from "@/lib/track";
import { setObstaclesActive } from "./obstacles";

// Hard fps cap + pause-when-hidden, implemented with a manual render loop.
// The Canvas runs with frameloop="never" and we call `advance` ourselves at the
// target rate; when `running` is false (tab/canvas hidden) we stop advancing,
// which fully pauses rendering.
//
// It also looks after sharpness. The world starts at the tier's sharpest
// setting. If this phone then draws well under its target rate for four seconds,
// the picture is made one step softer. If it runs easily for six seconds, it is
// made one step sharper, up to the sharpest worth drawing. The frame target
// moves the same way: a phone at its softest that still cannot reach 60 is
// held to a steady 30, and a phone guessed at 30 that has room is given 60. A level that proved
// too much is not tried again, so the picture never flips back and forth. The first seconds are ignored: loading the street stutters on
// any phone. So a strong phone stays crisp and a weak one stays smooth, without
// anyone choosing a setting.
function FrameGovernor({ fps, running, maxDpr, minDpr, climb, isMobile, onDecline }: { fps: number; running: boolean; maxDpr: number; minDpr: number; climb: boolean; isMobile: boolean; onDecline: () => void }) {
  const simTime = useRef(0);
  const advance = useThree((s) => s.advance);
  const setDpr = useThree((s) => s.setDpr);
  const onDeclineRef = useRef(onDecline);
  onDeclineRef.current = onDecline;
  useEffect(() => {
    if (!running) return;
    let raf = 0;
    let last = 0;
    let rate = fps;
    let deadline = 0;
    let ticks = 0, tickMs = 0, lastTick = 0, tried60 = false, windows = 0;
    const maxClimb = isMobile ? 1.5 : 1.75;
    const top = climb ? Math.min(maxClimb, window.devicePixelRatio || 1) : Math.min(maxDpr, window.devicePixelRatio || 1);
    const cap = Math.min(maxDpr, top); const floor = Math.min(minDpr, cap);
    let dpr = cap; let frames = 0; let since = 0; let slow = 0; let quick = 0; let tooMuch = Infinity; let born = 0;
    setDpr(dpr);
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      if (lastTick && t - lastTick < 500) { ticks++; tickMs += t - lastTick; }
      lastTick = t;
      if (t + 0.75 >= deadline) {
        deadline = nextFrame(deadline, t, rate);
        const gap = last ? t - last : 0;
        last = t;
        if (!born) born = t;
        if (gap > 0 && gap < 500 && t - born > 5000) {
          frames++; since += gap;
          if (since >= 2000) {
            const got = (frames * 1000) / since; frames = 0; since = 0;
            const tick = ticks ? tickMs / ticks : 0; ticks = 0; tickMs = 0;
            if (process.env.NODE_ENV !== "production") (window as unknown as { __gov?: unknown }).__gov = { got: Math.round(got), rate, dpr, tick: Math.round(tick) };
            windows++;
            if (windows === 10) { if (climb) rememberSettled(dpr, rate); track("device_profile", { ...deviceFacts(), game: "UP NEPA 3D", settled_dpr: dpr, settled_fps: rate, got_fps: Math.round(got) }); }
            slow = got < rate * 0.72 ? slow + 1 : 0; quick = got > rate * 0.93 ? quick + 1 : 0;
            if (slow >= 2 && dpr > floor) { tooMuch = dpr; dpr = Math.max(floor, dpr - 0.25); setDpr(dpr); onDeclineRef.current(); slow = 0; quick = 0; }
            else if (slow >= 2 && rate > 30) { rate = 30; deadline = 0; onDeclineRef.current(); slow = 0; quick = 0; tried60 = true; }
            else if (quick >= 3 && dpr + 0.25 <= top && dpr + 0.25 < tooMuch) { dpr += 0.25; setDpr(dpr); quick = 0; }
            else if (climb && quick >= 3 && rate < 60 && !tried60 && tick > 0 && tick < 19) { rate = 60; deadline = 0; quick = 0; tried60 = true; }
          }
        }
        // R3F manual clocks take absolute seconds. Exclude background time.
        simTime.current += gap / 1000;
        advance(simTime.current);
      }
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [advance, fps, running, maxDpr, minDpr, climb, isMobile, setDpr]);
  return null;
}

// Dev-only: stash the R3F store on window so the headless QA harness can frame
// the camera (with __cineActive) and pump a frame. Mirrors __appStore/__wc.
function DevStoreHook() {
  const store = useStore();
  useEffect(() => {
    if (process.env.NODE_ENV === "production") return;
    (window as unknown as { __r3fStore?: unknown }).__r3fStore = store;
  }, [store]);
  return null;
}

const Scene = memo(function Scene({
  isMobile,
  running,
}: {
  isMobile: boolean;
  running: boolean;
}) {
  const lowPerf = useWorldStore((s) => s.lowPerf);
  const setLowPerf = useWorldStore((s) => s.setLowPerf);
  const mode = useAppStore((s) => s.mode);
  const lobby = useAppStore((s) => s.lobby);

  // Parked-vehicle colliders exist only in free-roam; both game modes hide the
  // parked cars (moving traffic instead), so their colliders must be off there too.
  useEffect(() => {
    setObstaclesActive(mode === "menu");
    return () => setObstaclesActive(true);
  }, [mode]);

  // On mobile gameplay, the dedicated dual-thumb LookPad + spherical rig owns
  // the camera instead of OrbitControls (zero multi-touch pinch/shake conflicts).
  const useMobileRig = isMobile && !lobby && mode !== "intro";
  useEffect(() => {
    worldControls.mobileRig = useMobileRig;
    return () => { worldControls.mobileRig = false; };
  }, [useMobileRig]);

  const q = quality();

  return (
    <>
      <FrameGovernor
        fps={q.fps}
        running={running}
        maxDpr={q.dpr}
        minDpr={q.minDpr}
        climb={q.climb}
        isMobile={isMobile}
        onDecline={() => setLowPerf(true)}
      />
      {process.env.NODE_ENV !== "production" && <DevStoreHook />}
      {process.env.NODE_ENV !== "production" && <PerfProbe />}

      {/* Per-mode brains + interactive objects (no geometry in the directors). */}
      {mode === "intro" && <IntroDirector />}
      {mode === "charge" && (
        <>
          <NepaDirector />
          <GameDirector />
          <Traffic />
          <Pickups />
          <GuideArrow />
        </>
      )}
      {mode === "restore" && (
        <>
          <RestoreDirector />
          <MarketStalls/>
          <MarketBoundary/>
          <PowerPoints />
          <Traffic />
          <Pickups />
          <GuideArrow />
        </>
      )}

      {/* Warm reactive light rig. */}
      <Lights lowPerf={lowPerf || isMobile} />

      {/* Subtle environment specular — desktop only (saves expensive per-pixel
          PMREM IBL sampling across every standard material on mobile GPUs). */}
      {!isMobile && !lowPerf && (
        <Environment resolution={64} frames={1} background={false}>
          <Lightformer intensity={1.2} color="#ffd9a0" position={[0, 8, 4]} scale={[12, 12, 1]} />
          <Lightformer intensity={0.5} color="#ff9e5e" position={[-8, 4, -6]} scale={[8, 8, 1]} />
        </Environment>
      )}

      <Street isMobile={isMobile || lowPerf} />
      <Neighbourhood key={mode === "menu" ? "free" : "timed"} roaming={mode === "menu"} />
      {/* Phase 1 map: a side street branching off at the junction (free-roam only). */}
      {mode === "menu" && <Batch><SideStreet /></Batch>}
      {/* Loop roads: close the east cross-street into a drivable circuit. */}
      {mode === "menu" && <Batch><LoopRoads /></Batch>}
      <Batch><LagosBuildings /></Batch>
      <Billboard position={[7, 7, -30]} rotation={-0.6} />
      <Billboard position={[-7.5, 8, -70]} rotation={0.5} />
      <Trees />
      <Batch><GasStation position={[-12.5, 0, -40]} /></Batch>
      {!(q.tier === "low" && mode !== "menu") && <Batch><StreetClutter /></Batch>}
      <StreetProps />
      <Batch><Signboards /></Batch>
      <Generators />
      <Batch><PolesAndWires /></Batch>
      {!(q.tier === "low" && mode !== "menu") && <LaundryLines />}
      {/* Parked roadside vehicles — free-roam ONLY. Both game modes now carry the
          MOVING traffic (Traffic.tsx) in the lanes instead, so parked cars don't
          clutter the road or block the dodge. */}
      {mode === "menu" && (
        <>
          <Danfo position={[3.1, 0, -6]} rotation={0} variant={0} />
          <Danfo position={[-2.6, 0, 22]} rotation={Math.PI} variant={1} />
          <Keke position={[-3.0, 0, -18]} rotation={Math.PI + 0.2} />
          <Cars />
        </>
      )}
      <Suspense fallback={null}>
        {/* Free-roam runs on real Rapier physics (character +
            colliders). The game modes keep the hand-coded Player for now. */}
        {mode === "menu" ? <FreeRoam /> : <Player />}
        <Pedestrians />
      </Suspense>

      {/* Read the final player pose when positioning hand-carried props. */}
      {mode === "charge" && <Suspense fallback={null}><Devices /></Suspense>}

      {/* Desktop & Lobby orbit. On mobile gameplay, LookPad + spherical rig
          owns the camera directly so two thumbs never fight OrbitControls. */}
      {!useMobileRig && (
        <OrbitControls
          makeDefault
          autoRotate={lobby && mode === "menu"}
          autoRotateSpeed={0.45}
          enableRotate={!lobby}
          enableZoom={!lobby && !isMobile}
          enablePan={false}
          enableDamping
          dampingFactor={0.12}
          rotateSpeed={isMobile ? 1.05 : 0.7}
          onStart={() => { worldControls.orbiting = true; worldControls.lookedAt = performance.now(); }}
          onChange={() => { if (worldControls.orbiting) worldControls.lookedAt = performance.now(); }}
          onEnd={() => { worldControls.orbiting = false; worldControls.lookedAt = performance.now(); }}
          zoomSpeed={0.8}
          minDistance={isMobile ? 4 : 5}
          maxDistance={isMobile ? 14 : 18}
          minPolarAngle={0.35}
          maxPolarAngle={1.53}
          target={[0, 1.1, 0]}
        />
      )}

      {/* Premium post stack — desktop only, lazy-loaded so mobile never downloads it. */}
      {!isMobile && !lowPerf && (
        <Suspense fallback={null}>
          <PostFX />
        </Suspense>
      )}
    </>
  );
});

export default Scene;
