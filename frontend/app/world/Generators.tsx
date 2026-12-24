"use client";

import { Component, Suspense, type ReactNode, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { worldControls } from "./controls";
import { mixGenerator } from "./audio";

// Metres, yaw. Five copies of one vertex-painted model in one draw.
const GENS = [
  [-6, -18, 0.5], [6.1, 8.6, -0.6], [-6.1, 6, 0.2], [6, 20, Math.PI], [-6, 44, -0.4],
];

class GeneratorGuard extends Component<{children: ReactNode}> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? null : this.props.children; }
}

export default function Generators() {
  return <GeneratorGuard><Suspense fallback={null}><RoadsideUnits /></Suspense></GeneratorGuard>;
}

function RoadsideUnits() {
  const { nodes } = useGLTF("/world/models/roadside-generator.glb");
  const frames = useRef<THREE.InstancedMesh>(null);
  const lamps = useRef<THREE.InstancedMesh>(null);
  const smoke = useRef<THREE.InstancedMesh>(null);
  const matrix = useMemo(() => new THREE.Matrix4(), []);
  const bases = useMemo(() => GENS.map(([x,z,yaw]) =>
    new THREE.Matrix4().makeRotationY(yaw).setPosition(x,0.16,z)), []);

  useLayoutEffect(() => {
    bases.forEach((base,i) => {
      frames.current!.setMatrixAt(i,base);
      lamps.current!.setMatrixAt(i,matrix.makeTranslation(.24,.36,.225).premultiply(base));
    });
    frames.current!.instanceMatrix.needsUpdate = true;
    lamps.current!.instanceMatrix.needsUpdate = true;
  }, [bases,matrix]);

  useFrame(({clock,camera}) => {
    const p = worldControls.playerPos;
    let nearest = 144, pan = 0;
    bases.forEach((base,i) => {
      const [x,z] = GENS[i];
      const dx = x-p.x, dz = z-p.z;
      const d2 = dx*dx + dz*dz;
      if (d2 < nearest) {
        nearest = d2;
        const right = camera.matrixWorld.elements;
        pan = (dx*right[0]+dz*right[2])/Math.max(1,Math.sqrt(d2));
      }
      const f = (clock.elapsedTime*.64 + i*.37)%1;
      const radius = (.06 + .12*f)*(1-f*f);
      matrix.makeScale(radius,radius,radius).setPosition(.2+f*.14,.58+f*.73,-.205);
      smoke.current!.setMatrixAt(i,matrix.premultiply(base));
    });
    smoke.current!.instanceMatrix.needsUpdate = true;
    mixGenerator(nearest,pan,worldControls.lit);
  });

  return (
    <>
      <instancedMesh ref={frames} args={[(nodes.Genset as THREE.Mesh).geometry,undefined,GENS.length]} receiveShadow>
        <meshStandardMaterial vertexColors roughness={.62} metalness={.18}/>
      </instancedMesh>
      <instancedMesh ref={lamps} args={[undefined,undefined,GENS.length]}>
        <boxGeometry args={[.027,.026,.012]}/>
        <meshBasicMaterial color="#5dff8e" toneMapped={false}/>
      </instancedMesh>
      <instancedMesh ref={smoke} args={[undefined,undefined,GENS.length]}>
        <sphereGeometry args={[1,6,5]}/>
        <meshBasicMaterial color="#a5a0ac" transparent opacity={.23} depthWrite={false}/>
      </instancedMesh>
    </>
  );
}
