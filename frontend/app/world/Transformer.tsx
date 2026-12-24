"use client";

import { Component, Suspense, type ReactNode, useRef } from "react";
import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { pointState, timing } from "./restore";

const UP = 0.29;
const DOWN = Math.PI - UP;
const enamel = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .58, metalness: .18 });

// The meter, lamp, targeting and fallback switch stay live during a failed model request.
class CabinetGuard extends Component<{ children: ReactNode; fallback: ReactNode }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

function Parts({ idx, fallback = false, body, handle }: {
  idx?: number; fallback?: boolean; body?: THREE.BufferGeometry; handle?: THREE.BufferGeometry;
}) {
  const lever = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    if (idx === undefined || !lever.current) return;
    const st = pointState[idx];
    // Warning releases the latch. A successful save can now re-seat the handle.
    // Match the reach (130 ms), pull (210 ms) and spring rebound of the player.
    const elapsed = (1 - st.flash) / 1.8;
    const pull = THREE.MathUtils.smoothstep(elapsed, .13, .34);
    const rebound = Math.sin(Math.PI * THREE.MathUtils.clamp((elapsed - .34) / .12, 0, 1));
    const miss = timing.activeIdx === idx ? timing.miss : 0;
    if (st.on && st.warnT <= 0) {
      lever.current.rotation.x = UP + (DOWN - UP) * pull + rebound * .092;
    } else {
      const target = UP + .65 * Math.sin(Math.PI * miss);
      lever.current.rotation.x = THREE.MathUtils.damp(lever.current.rotation.x, target, 20, dt);
    }
  });
  return <>
    {fallback ? <mesh position={[0,.68,0]}>
      <boxGeometry args={[.97,1.36,.78]}/><meshStandardMaterial color="#658587"/>
    </mesh> : <mesh geometry={body} material={enamel} dispose={null} castShadow receiveShadow/>}
    <group name="Breaker yoke" ref={lever} position={[0,.87,.472]} rotation={[UP,0,0]}>
      {fallback ? <mesh position={[0,.15,0]}>
        <boxGeometry args={[.09,.30,.08]}/><meshStandardMaterial color="#ff4724"/>
      </mesh> : <mesh geometry={handle} material={enamel} dispose={null}/>}
    </group>
  </>;
}

function Enamelled({ idx }: { idx?: number }) {
  const { nodes } = useGLTF("/world/models/transformer.glb");
  return <Parts idx={idx} body={(nodes.Cabinet as THREE.Mesh).geometry}
    handle={(nodes.Disconnect as THREE.Mesh).geometry}/>;
}

export default function Transformer({ idx }: { idx?: number }) {
  const fallback = <Parts idx={idx} fallback/>;
  return <CabinetGuard fallback={fallback}>
    <Suspense fallback={fallback}><Enamelled idx={idx}/></Suspense>
  </CabinetGuard>;
}
