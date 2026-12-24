"use client";

import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { useAppStore } from "./appStore";
import { worldControls } from "./controls";
import { breakerFrame, POWER_POINTS, pointState } from "./restore";

// One circuit per breaker. Build in local +Z facing the road, then turn the
// whole fitting, pool and point light together on the two cross streets.
const posts = POWER_POINTS.map((_, i) => {
  const { x, z, nx, nz } = breakerFrame(i);
  const px = x - 1.7 * nx + (nz ? -2.5 : 0);
  const pz = z - 1.7 * nz + (nx ? (Math.abs(z) < 5 ? 5.05 : -2.55) : 0);
  return { x: px, z: pz, nx, nz, yaw: Math.atan2(nx, nz) };
});
const count = posts.length;
const warm = new THREE.Color("#ffcd79");
const reach = 2.22;
const lensHeight = 4.83;

export function circuitPower(i: number) {
  const mode = useAppStore.getState().mode;
  if (mode === "restore") return pointState[i].on ? 1 : 0;
  if (mode === "charge" && worldControls.phase === "cut") return 0;
  return THREE.MathUtils.smoothstep(worldControls.lit, .18, .82);
}

// Vertex paint keeps the steel, stripes, fittings and bolts in one draw.
// Components authored here are indexed primitives, assembled only on mount.
export function paintedParts() {
  const parts: THREE.BufferGeometry[] = [];
  function add(g: THREE.BufferGeometry, paint: string, x: number, y: number, z: number) {
    const col = new THREE.Color(paint);
    const colors = new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3);
    for (let i = 0; i < colors.count; i++) colors.setXYZ(i, col.r, col.g, col.b);
    g.setAttribute("color", colors);
    parts.push(g.translate(x, y, z));
  }
  function box(x:number, y:number, z:number, w:number, h:number, d:number, paint:string) {
    add(new THREE.BoxGeometry(w,h,d), paint, x,y,z);
  }
  function post(x:number, y:number, z:number, r:number, h:number, paint:string, top = r) {
    add(new THREE.CylinderGeometry(top,r,h,10), paint,x,y,z);
  }
  function finish(){
    const geometry=mergeGeometries(parts);
    parts.forEach(g => g.dispose());
    return geometry;
  }
  return {add, box, post, finish};
}

function lampGeometry() {
  const { add, box, post, finish } = paintedParts();
  const steel="#93a2ad", iron="#36434a", zinc="#c0cace", yellow="#ffb729";
  box(0,.25,0,.49,.21,.49,"#928979");
  box(0,.38,0,.39,.06,.39,iron);
  for(const x of [-.15,.15]) for(const z of [-.15,.15]) post(x,.43,z,.022,.04,zinc);
  // Green and ivory paint matches the alternating kerb blocks.
  post(0,.92,0,.143,1.05,"#155c4e",.11);
  for(const y of [.55,1.31]) post(0,y,0,.148-(y-.55)*.03,.105,"#f9f1d5");
  post(0,1.46,0,.12,.08,iron,.103);
  post(0,2.77,0,.094,2.56,steel,.058);
  box(0,.94,.131,.17,.41,.048,iron);
  box(0,.94,.16,.135,.36,.012,"#687980");
  box(0,1,.17,.096,.092,.01,yellow);
  for (const y of [.79,1.09]) box(0,y,.17,.024,.024,.01,zinc);
  for(const y of [3.53,3.9]) post(0,y,0,.079,.07,iron);
  const bend=new THREE.CubicBezierCurve3(
    new THREE.Vector3(0,4,0),new THREE.Vector3(0,4.78,0),
    new THREE.Vector3(0,4.98,.52),new THREE.Vector3(0,4.98,1.99));
  add(new THREE.TubeGeometry(bend,10,.058,7,false),steel,0,0,0);
  const strut=new THREE.LineCurve3(new THREE.Vector3(0,3.54,0),new THREE.Vector3(0,4.96,1.31));
  add(new THREE.TubeGeometry(strut,1,.029,6,false),iron,0,0,0);
  // Rounded weather hood, cooling fins, underside gasket and twin LEDs.
  add(new THREE.SphereGeometry(1,12,7).scale(.249,.125,.55),steel,0,5,reach);
  box(0,4.932,reach,.447,.085,.93,iron);
  box(0,4.88,reach,.405,.035,.86,zinc);
  for (let i=-2;i<=2;i++) box(i*.051,5.095,reach,.025,.06,.44,iron);
  box(0,4.934,reach-.463,.33,.054,.034,yellow);
  return finish();
}

function lenses(){
  return mergeGeometries([-.19,.19].map(z =>
    new THREE.SphereGeometry(1,10,6).scale(.175,.065,.172).translate(0,.008,z)));
}

export default function StreetLamps({ real }: {real:boolean}) {
  const poles = useRef<THREE.InstancedMesh>(null);
  const bulbs = useRef<THREE.InstancedMesh>(null);
  const pools = useRef<THREE.InstancedMesh>(null);
  const lights = useRef<(THREE.PointLight|null)[]>([]);
  const previous = useRef(new Float32Array(count));
  const color = useMemo(()=>new THREE.Color(),[]);
  const housing=useMemo(() => lampGeometry(), []);
  const glass=useMemo(() => lenses(), []);
  const falloff = useMemo(()=>{
    const c=document.createElement("canvas");
    c.width=c.height=64;
    const ctx=c.getContext("2d")!;
    const gradient=ctx.createRadialGradient(32,32,0,32,32,32);
    gradient.addColorStop(0,"#ffffffc9");
    gradient.addColorStop(.52,"#ffffff55");
    gradient.addColorStop(1,"#ffffff00");
    ctx.fillStyle=gradient;
    ctx.fillRect(0,0,64,64);
    return new THREE.CanvasTexture(c);
  },[]);
  useLayoutEffect(()=>{
    const m=new THREE.Matrix4();
    const horizontal=new THREE.Matrix4().makeRotationX(-Math.PI/2);
    previous.current.fill(-1);
    posts.forEach(({x,z,nx,nz,yaw},i)=>{
      m.makeRotationY(yaw).setPosition(x,0,z);
      poles.current!.setMatrixAt(i,m);
      const bx=x+reach*nx, bz=z+reach*nz;
      bulbs.current!.setMatrixAt(i,m.setPosition(bx,lensHeight,bz));
      pools.current!.setMatrixAt(i,m.multiply(horizontal).setPosition(bx,.032,bz));
    });
    for (const mesh of [poles,bulbs,pools]) {
      mesh.current!.instanceMatrix.needsUpdate=true;
      mesh.current!.computeBoundingSphere();
    }
    return ()=>{
      housing.dispose();
      glass.dispose();
      falloff.dispose();
    };
  },[falloff,housing,glass]);

  useFrame(()=>{
    let dirty=false;
    for(let i=0;i<count;i++){
      const power=circuitPower(i);
      if(Math.abs(previous.current[i]-power)<.002) continue;
      previous.current[i]=power;
      bulbs.current!.setColorAt(i,color.copy(warm).multiplyScalar(power*1.8));
      pools.current!.setColorAt(i,color.copy(warm).multiplyScalar(power));
      const light=lights.current[i];
      if(light) light.intensity=power*11;
      dirty=true;
    }
    if(dirty){
      bulbs.current!.instanceColor!.needsUpdate=true;
      pools.current!.instanceColor!.needsUpdate=true;
    }
  });
  return <>
    <instancedMesh name="Street fittings" ref={poles} args={[housing,undefined,count]} castShadow={real}>
      <meshStandardMaterial vertexColors roughness={.57} metalness={.22}/>
    </instancedMesh>
    <instancedMesh name="Street bulbs" ref={bulbs} args={[glass,undefined,count]}>
      <meshBasicMaterial toneMapped={false}/>
    </instancedMesh>
    <instancedMesh name="Lamp pools" ref={pools} args={[undefined,undefined,count]}>
      <planeGeometry args={[7.4,4.9]}/>
      <meshBasicMaterial transparent opacity={.42} map={falloff} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false}/>
    </instancedMesh>
    {real && posts.map(({x,z,nx,nz},i)=>i%2===0 &&
      <pointLight key={i} ref={el=>{lights.current[i]=el}} color="#ffcf87" intensity={0}
        position={[x+reach*nx,lensHeight-.14,z+reach*nz]} distance={12} decay={2}/>)}
  </>;
}
