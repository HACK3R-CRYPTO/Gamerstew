// ─── Facade materials — windows that come on with the power ──────────────────
// One canvas pair shared by every building: a colour map (white wall so the
// wall tint is exact, dark glass, light frames, floor bands) and an emissive
// map (which windows are lit). Materials are cached per (wall colour, repeat),
// so a whole neighbourhood costs a few dozen materials. Lights.tsx drives every
// facade's emissive strength from the NEPA light level each frame: power on →
// the street's windows glow gold, NEPA takes the light → they die, bar a few
// on generator.

import * as THREE from "three";
import { shopMaps } from "./shopfront";

const S = 512;
const COLS = 4;
const ROWS = 4;

let maps: { map: THREE.CanvasTexture; emap: THREE.CanvasTexture } | null | undefined;

function build() {
  if (maps !== undefined) return maps;
  if (typeof document === "undefined") return (maps = null);
  const mk = () => {
    const c = document.createElement("canvas");
    c.width = c.height = S;
    return [c, c.getContext("2d")!] as const;
  };
  const [c1, x] = mk();
  const [c2, e] = mk();
  let seed = 11;
  const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);

  // A single neutral render tile, tinted by the building material. Mottled
  // plaster, rain trails and sill shadows stay visible when power goes out.
  const plaster = x.createImageData(S,S);
  for (let i=0;i<S*S;i++) {
    const grain = 226 + 24*rnd();
    plaster.data[4*i] = grain;
    plaster.data[4*i+1] = grain-1;
    plaster.data[4*i+2] = grain-4;
    plaster.data[4*i+3] = 255;
  }
  x.putImageData(plaster,0,0);
  e.fillStyle = "#000";
  e.fillRect(0,0,S,S);
  const cw = S/COLS, ch = S/ROWS;
  for (let row=0; row<ROWS; row++) {
    const y = row*ch;
    const shade = x.createLinearGradient(0,y,0,y+ch);
    shade.addColorStop(0,"#22182c66");
    shade.addColorStop(.16,"#48312d10");
    shade.addColorStop(.73,"#25160b00");
    shade.addColorStop(1,"#64412538");
    x.fillStyle = shade;
    x.fillRect(0,y,S,ch);
    for (let col=0; col<COLS; col++) {
      const a = col*cw;
      const left = a+25, top = y+24, w=78, h=68;
      const on = rnd()<.4;
      // Runoff gathers below the outside edges of a sill.
      x.fillStyle = "rgba(83,51,19,.05)";
      for (let i=0;i<24;i++) {
        x.fillRect(left+(i%2?w:0)+rnd()*10-5,top+h,1+rnd()*4,5+rnd()*29);
      }
      x.fillStyle = "#968677";
      x.fillRect(left-5,top-5,w+10,h+10);
      x.fillStyle = "#e8e4da";
      x.fillRect(left-4,top-4,w+8,h+8);
      const pane = x.createLinearGradient(left,top,left+10,top+h);
      pane.addColorStop(0,"#182433");
      pane.addColorStop(.2,"#617788");
      pane.addColorStop(.65,"#334658");
      pane.addColorStop(1,"#151923");
      x.fillStyle=pane;
      x.fillRect(left,top,w,h);
      if (on) {
        const lamp=e.createRadialGradient(left+w*rnd(),top+15,2,left+39,top+22,65);
        lamp.addColorStop(0,"#fff8db");
        lamp.addColorStop(1,"#995c37");
        e.fillStyle=lamp;
        e.fillRect(left,top,w,h);
      }
      const curtain = 5+Math.round(17*rnd());
      const slats = rnd() < .34;
      for (const ctx of [x,e]) {
        ctx.save();
        ctx.translate(left,top);
        const lightMask = ctx===e;
        ctx.fillStyle=lightMask ? "#0007" : "#c1bcb14a";
        ctx.fillRect(0,0,curtain,h);
        for(let k=0;k<curtain;k+=5) ctx.fillRect(k,0,2,h);
        ctx.fillStyle=lightMask ? "#000" : "#232731";
        ctx.fillRect(0,0,w,5);
        ctx.fillRect(0,0,4,h);
        ctx.fillRect(37,0,4,h);
        ctx.fillRect(0,15,w,3);
        if (slats) for(let k=24;k<h;k+=9) ctx.fillRect(0,k,w,2);
        ctx.restore();
      }
      x.fillStyle="#55463166";
      x.fillRect(left-7,top+h+6,w+14,6);
      x.fillStyle="#f4efdd";
      x.fillRect(left-8,top+h+3,w+16,4);
    }
  }
  const fin = (c: HTMLCanvasElement, srgb: boolean) => {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = 4;
    return t;
  };
  return (maps = { map: fin(c1, true), emap: fin(c2, true) });
}

// Every facade material, so the light rig can drive their glow together.
export const facadeMaterials = new Set<THREE.MeshStandardMaterial>();
let currentGlow = 1;
const cache = new Map<string, THREE.MeshStandardMaterial>();

/** Wall material for a block w×h metres, tinted `wall`. */
export function facadeMaterial(wall: string, w: number, h: number): THREE.MeshStandardMaterial {
  const rx = Math.max(1, Math.round(w / 2.7)) / COLS;
  const ry = Math.max(1, Math.round(h / 3)) / ROWS;
  const key = `${wall}|${rx}|${ry}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const base = build();
  const m = new THREE.MeshStandardMaterial({ color: wall, roughness: 0.95, metalness: 0, flatShading: true });
  if (base) {
    const map = base.map.clone();
    const emap = base.emap.clone();
    for (const t of [map, emap]) {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(rx, ry);
      const offset = parseInt(wall.slice(1,3),16) || 0;
      t.offset.set((offset%COLS)/COLS,(offset%ROWS)/ROWS);
      t.needsUpdate = true;
    }
    m.map = map;
    m.emissiveMap = emap;
    m.emissive = new THREE.Color("#ffdeb3");
    m.emissiveIntensity = currentGlow;
  }
  cache.set(key, m);
  facadeMaterials.add(m);
  return m;
}

/** Called once per frame by the light rig. `glow` is 0..1. */
export function setFacadeGlow(glow: number) {
  const v = glow * 1.35;
  currentGlow = v;
  facadeMaterials.forEach((m) => {
    m.emissiveIntensity = v;
  });
}

// Shopfront glass: warm light spilling onto the pavement, on the same switch.
const shops = new Map<number, THREE.MeshStandardMaterial>();
export function shopfrontMaterial(variant = 0): THREE.MeshStandardMaterial {
  const id = Math.abs(Math.trunc(variant)) % 3;
  const hit = shops.get(id);
  if (hit) return hit;
  const maps = shopMaps(id);
  const shop = new THREE.MeshStandardMaterial({
    ...maps,
    color: maps ? "#ffffff" : "#2a1d14",
    emissive: maps ? "#fff3e0" : "#ffd08a",
    emissiveIntensity: currentGlow,
    roughness: 0.42,
    metalness: 0.08,
  });
  shops.set(id, shop);
  facadeMaterials.add(shop);
  return shop;
}
