"use client";

// ─── PowerPoints — the breaker boxes you switch on in Restore the Light ──────
// One per POWER_POINTS entry: a kerbside transformer with an indicator + a lamp
// head, plus a ground ring and a floating beacon so you can spot the ones still
// OFF from across the dark street. OFF reads as a pulsing cyan target; the moment
// you flip it on it flares warm gold and the lamp lights, and its ring/beacon
// fade out. All animation reads the hot pointState[idx] in useFrame.

import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Billboard } from "@react-three/drei";
import * as THREE from "three";
import Transformer from "./Transformer";
import { breakerFrame, POWER_POINTS, pointState, ACTIVATE_RADIUS, CRITICAL_TIME, timing, VIP_INDEX } from "./restore";

const OFF = new THREE.Color("#35e0ff"); // cyan "go here" target
const ON = new THREE.Color("#ffcf6a"); // warm restored glow
const WARN = new THREE.Color("#ffae3a"); // amber "this one is going"
const CRIT = new THREE.Color("#ff3b2f"); // red critical "save it NOW"
const SPARK = new THREE.Color("#a9d6ff"); // electric-blue shock spark

function PointMesh({ idx }: { idx: number }) {
  const indicatorMat = useRef<THREE.MeshStandardMaterial>(null);
  const lampMat = useRef<THREE.MeshStandardMaterial>(null);
  const ringMat = useRef<THREE.MeshBasicMaterial>(null);
  const beaconRef = useRef<THREE.Group>(null);
  const beaconMat = useRef<THREE.MeshBasicMaterial>(null);
  const burstRef = useRef<THREE.Mesh>(null);
  const burstMat = useRef<THREE.MeshBasicMaterial>(null);
  const sparkRef = useRef<THREE.Mesh>(null);
  const sparkMat = useRef<THREE.MeshBasicMaterial>(null);
  const tmp = useMemo(() => new THREE.Color(), []);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.1);
    const st = pointState[idx];
    const t = performance.now() * 0.004;
    const pulse = 0.5 + 0.5 * Math.sin(t + idx);
    // Triage states: a lit breaker can be stable (gold), WARNING (amber, pulsing),
    // or CRITICAL (red, fast strobe) in its last second before it trips. A warning
    // breaker reads as a target again (beacon + ring return) so you can run to save it.
    const warning = st.on && st.warnT > 0;
    const critical = warning && st.warnT <= CRITICAL_TIME;
    const warnPulse = 0.5 + 0.5 * Math.sin(performance.now() * (critical ? 0.03 : 0.012) + idx);
    const baseCol = critical ? CRIT : warning ? WARN : st.on ? ON : OFF;
    const showTarget = !st.on || warning; // beacon + ring for unlit OR dying breakers

    // Indicator + lamp: cyan off, gold on, amber/red while a lit breaker is dying.
    tmp.copy(baseCol);
    if (indicatorMat.current) {
      indicatorMat.current.color.copy(tmp);
      indicatorMat.current.emissive.copy(tmp);
      const target = warning
        ? (critical ? 1.4 : 0.9) + warnPulse * 1.4
        : st.on ? 0.8 + st.flash * 3 : 0.5 + pulse * 0.6;
      indicatorMat.current.emissiveIntensity += (target - indicatorMat.current.emissiveIntensity) * Math.min(1, dt * 12);
    }
    if (lampMat.current) {
      lampMat.current.color.copy(baseCol);
      lampMat.current.emissive.copy(baseCol);
      const target = warning
        ? (critical ? 2.2 : 1.4) * (0.5 + warnPulse)
        : st.on ? 1.6 + st.flash * 2 : 0.08;
      lampMat.current.emissiveIntensity += (target - lampMat.current.emissiveIntensity) * Math.min(1, dt * 8);
    }
    // Flip burst: a bright sphere flares out and fades the instant it lights.
    if (burstRef.current && burstMat.current) {
      const f = st.flash;
      burstRef.current.visible = f > 0.01;
      const s = 0.25 + (1 - f) * 1.25;
      burstRef.current.scale.setScalar(s);
      burstMat.current.color.copy(st.on ? ON : CRIT);
      burstMat.current.opacity = f * 0.46;
    }
    // Shock spark: a spiky blue flare when you mistime THIS breaker's switch.
    if (sparkRef.current && sparkMat.current) {
      const m = timing.activeIdx === idx ? timing.miss : 0;
      sparkRef.current.visible = m > 0.01;
      sparkRef.current.scale.setScalar(0.3 + m * 1.4);
      sparkRef.current.rotation.z += dt * 12;
      sparkMat.current.opacity = m * 0.85;
    }
    // Ground ring: a target ring for unlit OR dying breakers; fades out when stable.
    if (ringMat.current) {
      ringMat.current.color.copy(baseCol);
      const o = showTarget ? (warning ? 0.4 + warnPulse * 0.5 : 0.3 + pulse * 0.4) : 0.0;
      ringMat.current.opacity += (o - ringMat.current.opacity) * Math.min(1, dt * 8);
    }
    // Beacon: bobs + visible while a breaker is a target (unlit or dying); it spins
    // fast and red when the breaker is critical, so a dying one grabs your eye.
    if (beaconRef.current) {
      beaconRef.current.position.y = 2.2 + Math.sin(t + idx) * 0.15;
      beaconRef.current.rotation.y += dt * (critical ? 6 : 1.5);
      const s = showTarget && timing.activeIdx !== idx ? 1 : 0;
      beaconRef.current.scale.x += (s - beaconRef.current.scale.x) * Math.min(1, dt * 10);
      beaconRef.current.scale.y = beaconRef.current.scale.z = beaconRef.current.scale.x;
      beaconRef.current.visible = timing.activeIdx !== idx && beaconRef.current.scale.x > 0.03;
    }
    if (beaconMat.current) beaconMat.current.color.copy(baseCol);
  });

  const {x,z,nx,nz} = breakerFrame(idx);
  return (
    <group position={[x, 0, z]}>
      <group rotation={[0, Math.atan2(nx,nz), 0]}>
        <Transformer idx={idx} />
        <mesh position={[0, 1.233, .393]}>
          <boxGeometry args={[.49, .052, .015]} />
          <meshStandardMaterial ref={indicatorMat} emissive={OFF} emissiveIntensity={0.5} toneMapped={false} />
        </mesh>
        {/* indicator lamp on the lid (floods bright when restored) */}
        <mesh position={[0, 1.41, .205]}>
          <sphereGeometry args={[0.1, 12, 12]} />
          <meshStandardMaterial ref={lampMat} emissive={OFF} emissiveIntensity={0.08} toneMapped={false} />
        </mesh>
        {/* flip burst — a bright flare that pops when the transformer lights */}
        <mesh ref={burstRef} position={[0, 1.38, .24]} visible={false}>
          <sphereGeometry args={[0.45, 14, 14]} />
          <meshBasicMaterial ref={burstMat} color={ON} transparent opacity={0} toneMapped={false} depthWrite={false} blending={THREE.AdditiveBlending} />
        </mesh>
        {/* shock spark — a spiky blue flare on a mistimed switch */}
        <mesh ref={sparkRef} position={[0, 1.11, .55]} visible={false}>
          <octahedronGeometry args={[0.4, 0]} />
          <meshBasicMaterial ref={sparkMat} color={SPARK} transparent opacity={0} toneMapped={false} depthWrite={false} blending={THREE.AdditiveBlending} />
        </mesh>
      </group>

      {/* ground target ring */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
        <ringGeometry args={[ACTIVATE_RADIUS - 0.18, ACTIVATE_RADIUS, 44]} />
        <meshBasicMaterial ref={ringMat} color={OFF} transparent opacity={0.4} side={THREE.DoubleSide} toneMapped={false} depthWrite={false} />
      </mesh>

      {/* floating beacon (OFF only) */}
      <Billboard>
        <group ref={beaconRef} position={[0, 2.2, 0]}>
          <mesh>
            <octahedronGeometry args={[0.2, 0]} />
            <meshBasicMaterial ref={beaconMat} color={OFF} toneMapped={false} />
          </mesh>
        </group>
      </Billboard>

      {/* VIP hospital marker — a permanent red-cross sign floating above THE one
          breaker that must never trip, so you can pick it out of the street at a
          glance (losing it costs a life). Only on the VIP index. */}
      {idx === VIP_INDEX && (
        <Billboard position={[0, 3.0, 0]}>
          <mesh>
            <planeGeometry args={[0.6, 0.6]} />
            <meshBasicMaterial color="#ffffff" toneMapped={false} depthWrite={false} />
          </mesh>
          <mesh position={[0, 0, 0.01]}>
            <planeGeometry args={[0.36, 0.12]} />
            <meshBasicMaterial color="#e5342a" toneMapped={false} depthWrite={false} />
          </mesh>
          <mesh position={[0, 0, 0.01]}>
            <planeGeometry args={[0.12, 0.36]} />
            <meshBasicMaterial color="#e5342a" toneMapped={false} depthWrite={false} />
          </mesh>
        </Billboard>
      )}
    </group>
  );
}

export default function PowerPoints() {
  return (
    <>
      {POWER_POINTS.map((_, i) => (
        <PointMesh key={i} idx={i} />
      ))}
    </>
  );
}
