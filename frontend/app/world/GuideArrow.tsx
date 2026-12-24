"use client";

import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { worldControls } from "./controls";

// A flat arrow stays legible when the camera looks straight along the route.
const arrow = new THREE.Shape();
arrow.moveTo(0,.30);
arrow.lineTo(-.25,.02);
arrow.lineTo(-.09,.02);
arrow.lineTo(-.09,-.23);
arrow.lineTo(.09,-.23);
arrow.lineTo(.09,.02);
arrow.lineTo(.25,.02);
arrow.closePath();

export default function GuideArrow() {
  const group=useRef<THREE.Group>(null);
  useFrame(({camera})=>{
    const g=group.current;
    if(!g) return;
    const {guide, playerPos:p}=worldControls;
    g.visible=guide.active;
    if(!guide.active) return;
    g.position.set(p.x,p.y+2.45,p.z);
    g.quaternion.copy(camera.quaternion);
    // Rotate the street vector into screen space, using the actual camera yaw.
    const m=camera.matrixWorld.elements;
    const dx=guide.x-p.x, dz=guide.z-p.z;
    g.rotateZ(Math.atan2(-(dx*m[0]+dz*m[2]),-(dx*m[8]+dz*m[10])));
  });
  return <group ref={group} visible={false}>
    <mesh scale={1.17}>
      <shapeGeometry args={[arrow]}/>
      <meshBasicMaterial color="#271a30" toneMapped={false}/>
    </mesh>
    <mesh position={[0,0,.008]}>
      <shapeGeometry args={[arrow]}/>
      <meshBasicMaterial color="#ffe264" toneMapped={false}/>
    </mesh>
  </group>;
}
