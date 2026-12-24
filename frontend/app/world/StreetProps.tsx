"use client";

import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { worldControls } from "./controls";
import { quality } from "./quality";
import StreetLamps, { paintedParts } from "./StreetLamps";

// Keep the intersection between Oshodi and Ajegunle open. Stalls sit on the
// building side of the footpath, leaving both the walkway and the kerb clear.
const STALLS = [
  { z: -14, canopy: "#c33e2a" },
  { z: -7.8, canopy: "#148b73" },
  { z: 10.8, canopy: "#2565aa" },
];
const MARKET_X = -6.95;

// One solid mesh for trestles, produce, parasol hardware and battery lantern.
// Mobile draws three stalls in one pass and reuses the same geometry.
function stallGeometry() {
  const { add, box, post, finish } = paintedParts();
  const dark = "#643d28", timber = "#be8552", zinc = "#abb9b9";
  for (const x of [-.29,.29]) for(const z of [-.75,.75]){
    box(x,.38,z,.07,.76,.07,dark);
  }
  for (const x of [-.29,.29]) box(x,.19,0,.068,.09,1.55,dark);
  for (const z of [-.8,.8]) box(0,.69,z,.74,.16,.06,dark);
  for(let i=0;i<5;i++) box((i-2)*.16,.78,0,.153,.085,1.8,i%2 ? timber : "#ab7143");
  // Market trays with small pyramids of tomato, lime and tangerine.
  const fruit = [["#ee4221","#bd2d17"],["#92b736","#488533"],["#eda321","#ec7013"]];
  for(let t=0;t<3;t++){
    const z=(t-1)*.57;
    box(.07,.85,z,.58,.05,.53,dark);
    for(const side of [-1,1]){
      box(.07+side*.28,.91,z,.036,.15,.53,timber);
      box(.07,.91,z+side*.25,.58,.15,.035,timber);
    }
    for(let i=0;i<3;i++) for(let j=0;j<3;j++) {
      const top=i<2&&j<2;
      add(new THREE.SphereGeometry(.085,6,4),fruit[t][(i+j)%2],.07+(i-1)*.163,.956,z+(j-1)*.155);
      if(top) add(new THREE.SphereGeometry(.083,6,4),fruit[t][j],.07+(i-.5)*.163,1.085,z+(j-.5)*.155);
    }
  }
  // Ice chest with a rubber closure and carry grips below the counter.
  box(.095,.28,-.33,.55,.4,.55,"#237a9f");
  box(.095,.50,-.33,.56,.065,.565,"#ede4c9");
  box(.379,.46,-.33,.035,.10,.086,"#14353e");
  for(const side of [-1,1]) box(.095,.4,-.33+side*.289,.19,.05,.035,zinc);
  post(-.274,1.295,0,.035,2.59,zinc);
  post(-.274,2.56,0,.052,.126,dark);
  // Small rechargeable lantern beside the post runs during a cut.
  for(const y of [.865,1.16]) post(-.244,y,.515,.09,.07,"#b1291d");
  for(const side of [-1,1]) post(-.244,1.01,.515+side*.08,.01,.26,zinc);
  return finish();
}

function parasolGeometry() {
  const {add,finish}=paintedParts();
  const panel=Math.PI/6;
  // Each panel has a matching folded valance. Cut the rear at the shop
  // wall and bake the three fabric palettes into the same vertex buffer.
  for(const {z,canopy} of STALLS) for(let i=0;i<12;i++){
    const color=i%2?"#fff1d8":canopy;
    for(const [top,h,y] of [[.055,.53,.265],[1.18,.11,-.055]]){
      const gore=new THREE.CylinderGeometry(top,1.18,h,1,1,true,i*panel,panel);
      const v=gore.attributes.position;
      for(let j=0;j<v.count;j++) v.setX(j,Math.max(-.24,v.getX(j)));
      gore.computeVertexNormals();
      add(gore,color,0,y,z);
    }
  }
  return finish();
}

// Close the shallow gaps where the main shop row meets each side street.
// The utility tank and corrugated compound gates share one static draw.
function yardGeometry() {
  const {box,post,finish}=paintedParts();
  const petrol="#233844";
  for(const x of [-.45,.45]) for(const z of [-.45,.45]) box(x,.72,z,.075,1.44,.075,"#495664");
  box(0,1.47,0,1.22,.11,1.21,"#879292");
  post(0,2.15,0,.62,1.25,petrol);
  post(0,2.835,0,.63,.16,petrol,.39);
  post(0,2.944,0,.34,.08,"#161e27");
  for(let i=0;i<6;i++) post(0,1.62+i*.211,0,.645,.045,"#344854");
  post(-.52,1.11,.47,.035,2.1,"#a5bbba");
  box(-.48,2.18,.45,.15,.08,.08,"#a5bbba");
  const tank=finish();
  tank.translate(7.25,.16,16);
  const yard=paintedParts();
  // Corner reveals between the seeded main row and the side-street returns.
  for(const [side,from,to] of [[-1,-16.18,-8.1],[-1,8.1,12.45],[1,-9.73,-8.1],[1,8.1,18.62]]){
    const x=side*8.04, span=to-from, z=(from+to)/2;
    const ribs=Math.ceil(span/.21);
    const paint=side*from>0?"#327e7d":"#a14a33";
    yard.box(x,1.52,z,.08,2.78,span,paint);
    for(let i=0;i<ribs;i++) yard.box(x-side*.056,1.5,from+(i+.5)*span/ribs,.051,2.75,.06,paint);
    for(const y of [.33,2.36,2.88]) yard.box(x-side*.092,y,z,.045,.08,span,"#404742");
    for(const dz of [-.48,0,.48]){
      yard.box(x-side*.03,1.58,z+span*dz,.21,3,.22,"#b8a88f");
      yard.box(x-side*.03,3.1,z+span*dz,.28,.12,.31,"#d8c8af");
    }
  }
  const gates=yard.finish();
  const combined=mergeGeometries([tank,gates]);
  tank.dispose();
  gates.dispose();
  return combined;
}

export default function StreetProps() {
  const real = quality().propLights;
  const table=useRef<THREE.InstancedMesh>(null);
  const lantern=useRef<THREE.InstancedMesh>(null);
  const lanterns=useRef<(THREE.PointLight|null)[]>([]);
  const lampMat=useRef<THREE.MeshStandardMaterial>(null);
  const stall=useMemo(() => stallGeometry(), []);
  const parasol=useMemo(() => parasolGeometry(), []);
  const yard=useMemo(() => yardGeometry(), []);

  useLayoutEffect(()=>{
    const m=new THREE.Matrix4();
    STALLS.forEach(({z},i)=>{
      table.current!.setMatrixAt(i,m.makeTranslation(MARKET_X,.16,z));
      lantern.current!.setMatrixAt(i,m.makeTranslation(MARKET_X-.244,1.17,z+.515));
    });
    for(const mesh of [table,lantern]){
      mesh.current!.instanceMatrix.needsUpdate=true;
      mesh.current!.computeBoundingSphere();
    }
    return ()=>{
      stall.dispose();
      parasol.dispose();
      yard.dispose();
    };
  },[stall,parasol,yard]);

  useFrame(()=>{
    const dark=Math.max(0,1-worldControls.lit);
    if(lampMat.current) lampMat.current.emissiveIntensity=dark*2.1;
    for(const l of lanterns.current) if(l) l.intensity=dark*1.6;
  });
  return (
    <group>
      <StreetLamps real={real} />
      <instancedMesh name="Produce stalls" ref={table} args={[stall,undefined,STALLS.length]} receiveShadow castShadow={real}>
        <meshStandardMaterial vertexColors roughness={.84}/>
      </instancedMesh>
      <mesh name="Market parasols" geometry={parasol} position={[MARKET_X-.274,2.17,0]} castShadow={real}>
        <meshStandardMaterial vertexColors roughness={.91} side={THREE.DoubleSide}/>
      </mesh>
      <instancedMesh ref={lantern} args={[undefined,undefined,STALLS.length]}>
        <cylinderGeometry args={[.072,.072,.246,8]} />
        <meshStandardMaterial ref={lampMat} color="#dbd6cb" emissive="#ffae55" emissiveIntensity={0}/>
      </instancedMesh>
      {real&&STALLS.map(({z},i)=>
        <pointLight key={z} ref={l=>{lanterns.current[i]=l}} position={[MARKET_X+.06,1.35,z+.515]}
          color="#ffb556" intensity={0} distance={3} decay={2}/>
      )}
      <mesh name="Compound gates and water tank" geometry={yard} castShadow={real}>
        <meshStandardMaterial vertexColors roughness={.69}/>
      </mesh>
    </group>
  );
}
