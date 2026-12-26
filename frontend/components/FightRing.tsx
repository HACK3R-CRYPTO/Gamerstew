"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

const width = 4.06, depth = 2.6;
const gold = "#ffba40";

// Bake all ropes, uprights, spacers and turnbuckles into a single opaque draw.
// The camera looks in over the open apron, clear of the fighters' silhouettes.
function rails(left: string, rim: string) {
  const parts: T.BufferGeometry[] = [];
  function add(source: T.BufferGeometry, tint: string, x: number, y: number, z: number) {
    const g = source.index ? source.toNonIndexed() : source;
    const colors = new Float32Array(g.attributes.position.count * 3);
    const c = new T.Color(tint);
    for (let i = 0; i < colors.length; i += 3) c.toArray(colors, i);
    g.setAttribute("color", new T.BufferAttribute(colors, 3));
    parts.push(g.translate(x, y, z));
  }
  const dark = "#251c4a";
  const steel = "#9c9bbe";
  const box = (w: number, h: number, d: number) => new T.BoxGeometry(w, h, d);
  const bar = (length: number, r: number) => new T.CylinderGeometry(r, r, length, 8, 1, true);
  add(box(width, .24, depth), dark, 0, -.125, 0);
  add(box(width + .01, .035, depth + .01), rim, 0, -.035, 0);
  add(box(width + .01, .012, depth + .01), steel, 0, -.216, 0);
  for (const side of [-1, 1]) {
    const tint = side < 0 ? left : gold;
    const x = side * 1.84;
    add(bar(1.56, .06), steel, x, .78, -1.11);
    add(bar(1.56, .075), dark, x, .78, 1.26);
    add(new RoundedBoxGeometry(.19, 1.23, .19, 1, .06), tint, x, .88, 1.26);
    add(new RoundedBoxGeometry(.16, .1, .16, 1, .03), dark, x, 1.54, 1.26);
    add(new RoundedBoxGeometry(.24, 1.2, .24, 1, .07), tint, x, .88, -1.07);
    add(new RoundedBoxGeometry(.16, .1, .16, 1, .03), dark, x, 1.54, -1.11);
    for (const y of [.44,.87,1.3]) {
      add(box(.247,.052,.247), dark, x, y, -1.07);
      add(bar(2.42,.023).rotateX(Math.PI / 2), tint, x, y, .06);
    }
    for (const at of [.53,1.4]) add(box(.03,.9,.061), dark, side * at, .87, -1.11);
    for (let i = 0; i < 10; i++) {
      add(box(.115,.045,.01).rotateZ(side * .28), tint, side * (.3 + i * .17), -.14, depth / 2);
    }
  }
  for (const y of [.44,.87,1.3]) {
    add(bar(3.68,.022).rotateZ(Math.PI / 2), y === .87 ? steel : "#655696", 0, y, -1.11);
  }
  return mergeGeometries(parts);
}

function map(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext("2d")!);
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function canvasMat(left: string, rim: string, side: number) {
  return map(768, 512, ctx => {
    const wash = ctx.createRadialGradient(384, 240, 0, 384, 240, 450);
    wash.addColorStop(0, "#584e95");
    wash.addColorStop(1, "#161433");
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, 768, 512);
    ctx.strokeStyle = rim;
    ctx.lineWidth = 7;
    ctx.strokeRect(7, 7, 754, 498);
    ctx.strokeStyle = "#ffffff55";
    ctx.lineWidth = 2;
    ctx.strokeRect(18, 18, 732, 476);
    ctx.setLineDash([9, 7]);
    ctx.beginPath(); ctx.moveTo(384,18); ctx.lineTo(384,494); ctx.stroke();
    for (const d of [-1,1]) {
      const x = 384 + d * side * 768 / width;
      ctx.strokeStyle = d < 0 ? left : gold;
      ctx.setLineDash([]);
      ctx.lineWidth = 6;
      ctx.beginPath(); ctx.arc(x, 256, 103, 0, Math.PI * 2); ctx.stroke();
      ctx.lineWidth = 3;
      ctx.setLineDash([3, 8]);
      ctx.beginPath(); ctx.arc(x, 256, 116, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.fillStyle = "#ece6ff88";
    ctx.font = "italic 900 62px Arial";
    ctx.textAlign = "center";
    ctx.fillText("GAME ARENA", 384, 464);
  });
}

function Contact({ name, x, texture }: { name: string; x: number; texture: T.Texture }) {
  const shadow = useRef<T.Mesh<T.PlaneGeometry,T.MeshBasicMaterial>>(null);
  const fighter = useRef<T.Object3D | null>(null);
  useFrame(({scene}) => {
    const obj = shadow.current;
    if (!obj) return;
    if (!fighter.current?.parent) fighter.current = scene.getObjectByName(name) ?? null;
    const pos = fighter.current?.position;
    if (!pos) return;
    obj.position.x = pos.x;
    obj.position.z = pos.z;
    obj.material.opacity = .95 / (1 + Math.max(0,pos.y) * 4);
  });
  return (
    <mesh ref={shadow} rotation-x={-Math.PI / 2} position={[x,.004,0]}>
      <planeGeometry args={[1.19,.77]} />
      <meshBasicMaterial map={texture} transparent depthWrite={false} />
    </mesh>
  );
}

export default function FightRing({playerColor, danger, side}: {playerColor:string; danger:boolean; side:number}) {
  const rim = danger ? "#ff4646" : "#b59aff";
  const frame = useMemo(() => rails(playerColor, rim), [playerColor, rim]);
  const floor = useMemo(() => canvasMat(playerColor, rim, side), [playerColor, rim, side]);
  const shade = useMemo(() => map(64,64, ctx => {
    const gradient = ctx.createRadialGradient(32,32,0,32,32,32);
    gradient.addColorStop(0,"#05041a");
    gradient.addColorStop(.45,"#05041ab0");
    gradient.addColorStop(1,"#05041a00");
    ctx.fillStyle = gradient;
    ctx.fillRect(0,0,64,64);
  }), []);
  useEffect(() => () => { floor.dispose(); frame.dispose(); }, [floor, frame]);
  useEffect(() => () => shade.dispose(), [shade]);
  return (
    <group name="Boxing ring">
      <mesh geometry={frame}>
        <meshStandardMaterial vertexColors roughness={.49} metalness={.14} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2}>
        <planeGeometry args={[width,depth]} />
        <meshStandardMaterial map={floor} roughness={.94} />
      </mesh>
      <Contact name="player-fighter" x={-side} texture={shade} />
      <Contact name="ai-fighter" x={side} texture={shade} />
    </group>
  );
}
