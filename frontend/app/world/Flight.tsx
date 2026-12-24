"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

// Local +X is forward. Vertex paint keeps every aircraft fitting in the same
// opaque draw, including navigation lights. No texture or model downloads.
type Point = [number, number, number];
const TAU = Math.PI * 2;

function painter() {
  const xyz: number[] = [], rgb: number[] = [], faces: number[] = [];
  const color = new THREE.Color();
  function vertex(point: Point, paint: number, value = 1) {
    color.setHex(paint).multiplyScalar(value);
    rgb.push(color.r, color.g, color.b);
    xyz.push(...point);
    return xyz.length / 3 - 1;
  }
  function panel(paint: number, ...points: Point[]) {
    const start = xyz.length / 3;
    for (const p of points) vertex(p, paint);
    for (let k = 2; k < points.length; k++) faces.push(start, start + k - 1, start + k);
  }
  // Lofts are specified as [longitudinal position, centre height, radius].
  function loft(paint: number, z: number, sides: number, ...rings: Point[]) {
    let previous = -1;
    for (const [x, y, radius] of rings) {
      const start = xyz.length / 3;
      for (let i = 0; i < sides; i++) {
        const a = TAU * i / sides;
        vertex([x, y + Math.cos(a) * radius, z + Math.sin(a) * radius], paint, .65 + .35 * Math.cos(a));
        if (previous < 0) continue;
        const j = (i + 1) % sides;
        faces.push(previous+i, start+i, start+j, previous+i, start+j, previous+j);
      }
      previous = start;
    }
  }
  function geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(xyz, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(rgb, 3));
    g.setIndex(faces);
    return g;
  }
  return { panel, loft, geometry, xyz };
}

export function aircraft() {
  const { panel, loft, geometry } = painter();
  const pearl = 0xfbe5c9, metal = 0x958d91, teal = 0x157e76, glass = 0x192132, gold = 0xffbb47;
  loft(pearl, 0, 16, [-6.2,.42,.01],[-5.5,.36,.19],[-3.8,.08,.54],[-3,0,.63],
    [4.36,0,.63],[4.95,-.035,.565],[5.55,-.115,.36],[5.9,-.14,.175],[6,-.14,0]);
  // Swept tail fin with a painted sun stripe.
  panel(teal, [-6,.37,0],[-5.85,2.32,0],[-5.28,2.32,0],[-3.67,.5,0]);
  for (const s of [-1,1]) {
    panel(gold, [-5.925,1.26,s*.01],[-4.87,1.85,s*.01],[-4.72,1.67,s*.01],[-5.95,.99,s*.01]);
    panel(metal, [-5.99,.39,s*.09],[-6.12,.63,s*2.34],[-5.58,.63,s*2.34],[-4.05,.39,s*.12]);
    panel(teal, [-3.25,-.14,s*.618],[4.6,-.14,s*.61],[4.5,-.27,s*.576],[-3.25,-.27,s*.575]);
    panel(glass, [4.75,.31,s*.467],[5.19,.26,s*.34],[5.57,.105,0],[5.57,.055,s*.305],[4.73,.13,s*.574]);
    for (let j=0; j<23; j++) {
      const x = 4.05 - j*.31;
      panel(glass,[x,.195,s*.604],[x+.16,.195,s*.604],[x+.16,.014,s*.635],[x,.014,s*.635]);
    }
    // Wing root, kink, raked tip, winglet and position lamp.
    panel(metal,[1.36,-.22,s*.35],[.11,-.12,s*2.6],[-1.82,.26,s*5.76],
      [-2.28,.26,s*5.76],[-1.24,-.12,s*2.48],[-1.38,-.22,s*.35]);
    panel(pearl,[1.36,-.22,s*.35],[-1.82,.26,s*5.76],[-1.96,.26,s*5.76],[1.12,-.22,s*.35]);
    panel(teal,[-1.82,.26,s*5.76],[-2.2,.88,s*5.95],[-2.42,.86,s*5.95],[-2.28,.26,s*5.76]);
    loft(s < 0 ? 0xff3527 : 0x33ff91,s*5.76,6,[-2.08,.29,0],[-1.92,.29,.106],[-1.78,.29,0]);
    const z = 2.14*s;
    panel(metal,[-.55,-.12,z],[.3,-.15,z],[.85,-.57,z],[-.25,-.55,z]);
    loft(teal,z,12,[-.58,-.66,.205],[.19,-.66,.38],[1.05,-.66,.38]);
    loft(pearl,z,12,[1.05,-.66,.38],[1.12,-.66,.35],[1.12,-.66,.3]);
    loft(glass,z,12,[1.121,-.66,.30],[1.125,-.66,.01]);
    loft(metal,z,8,[1.13,-.66,.1],[1.23,-.66,0]);
  }
  return geometry();
}

const formation = [
  [0,0,0], [-1.65,.43,1.4], [-2.4,-.6,-1.3], [-4.35,-.2,2.6],
  [-4.1,.38,-2.8], [-5.8,.98,-1.35], [-7.45,-.12,1.1],
];

export function flock() {
  const { panel, loft, geometry, xyz } = painter();
  const ink = 0x302633, feather = 0x504350;
  const offsets = formation.map(() => {
    const start = xyz.length / 3;
    loft(ink,0,6,[-.29,.01,.024],[0,0,.105],[.17,.02,.073],[.25,.066,.077],[.33,.05,0]);
    panel(0xba8844,[.28,.042,-.028],[.407,.03,0],[.28,.042,.028],[.28,.08,0]);
    panel(ink,[-.14,.015,0],[-.52,.04,-.154],[-.457,.045,0],[-.52,.04,.154]);
    for (const s of [-1,1]) {
      // Two hinged sections, fanned primaries and a tapered trailing edge.
      panel(feather,[.13,.02,0],[.195,.037,s*.39],[-.195,.012,s*.39],[-.21,0,0]);
      panel(ink,[.195,.037,s*.39],[.08,.01,s*.68],[-.145,.015,s*.68],[-.195,.012,s*.39]);
      for (let j=0; j<5; j++) {
        const x=.08-.045*j;
        panel(ink,[x,.01,s*.675],[x-.086-j*.028,-.017,s*(.93-j*.046)],[x-.053,.01,s*.675]);
      }
    }
    return start;
  });
  const mesh = geometry();
  const pos = mesh.getAttribute("position") as THREE.BufferAttribute;
  pos.setUsage(THREE.DynamicDrawUsage);
  // Conservative bounds for every pose avoid recomputing the sphere each frame.
  mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(-3.7,0,0),6);
  function animate(t: number) {
    for (let i=0; i<formation.length; i++) {
      const [x,y,z] = formation[i];
      const phase = t * (3.45+.09*i) * TAU + i*2.7;
      const beat = THREE.MathUtils.smoothstep(Math.sin(t*1.86-i*.46),-.66,.11);
      const flap = .16 + beat * .81 * Math.sin(phase);
      const tip = flap - .21 + beat * .56 * Math.sin(phase-.96);
      const rootY = Math.sin(flap), rootZ = Math.cos(flap);
      const tipY = Math.sin(tip), tipZ = Math.cos(tip);
      const lift = y + .26*Math.sin(t*1.23+i) - .046*beat*Math.sin(phase);
      const drift = z + .38*Math.sin(t*.84+i*.77);
      for (let j=offsets[i]; j<(offsets[i+1] ?? pos.count); j++) {
        const span = xyz[3*j+2];
        const arm = Math.min(.39,Math.abs(span)), hand = Math.abs(span)-arm;
        pos.setXYZ(j, x+xyz[3*j], lift+xyz[3*j+1]+arm*rootY+hand*tipY, drift+Math.sign(span)*(arm*rootZ+hand*tipZ));
      }
    }
    pos.needsUpdate = true;
  }
  return { mesh, animate };
}

export default function Flight({ night }: { night: {value: number} }) {
  const jet = useMemo(() => aircraft(), []);
  const birds = useMemo(() => flock(), []);
  const plane = useRef<THREE.Mesh<THREE.BufferGeometry,THREE.MeshBasicMaterial>>(null);
  const group = useRef<THREE.Mesh>(null);
  useEffect(() => () => {
    jet.dispose();
    birds.mesh.dispose();
  }, [jet, birds]);
  useFrame(({clock, camera}) => {
    if (!plane.current || !group.current) return;
    const t = clock.elapsedTime;
    // Distant traffic uses a compressed scale within the 118 m sky dome.
    // A shallow bank follows the bend, with a little translation parallax.
    const a = t*.096-.29;
    plane.current.position.set(camera.position.x*.87+89*Math.sin(a), 23+3*Math.sin(a+.6), camera.position.z*.87-85*Math.cos(a));
    plane.current.rotation.set(.12*Math.cos(a), -a, .033*Math.cos(a+.6), "YZX");
    plane.current.material.color.setScalar(1-.77*night.value);

    // The flock crosses the street independently, bobbing between glide cycles.
    const b=t*.205-.83;
    group.current.position.set(39*Math.sin(b),26+1.6*Math.cos(b*2),-47*Math.cos(b));
    group.current.rotation.set(.18+.08*Math.cos(b*3),-Math.atan2(47*Math.sin(b),39*Math.cos(b)),.07*Math.sin(2*b),"YZX");
    birds.animate(t);
  });
  return <>
    <mesh ref={plane} geometry={jet} name="Evening airliner">
      <meshBasicMaterial vertexColors side={THREE.DoubleSide} fog={false} toneMapped={false}/>
    </mesh>
    <mesh ref={group} geometry={birds.mesh} name="Circling flock">
      <meshBasicMaterial vertexColors side={THREE.DoubleSide} fog={false} toneMapped={false}/>
    </mesh>
  </>;
}
