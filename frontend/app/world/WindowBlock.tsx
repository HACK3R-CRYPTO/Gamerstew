"use client";

// The street faces local +Z. All street rows wrap these static props in Batch,
// which combines the plain colours and merges the powered shopfronts by map.
import { useMemo } from "react";
import * as THREE from "three";
import { shopPainting } from "./shopfront";
import { WORLD, flat } from "./theme";
import { facadeMaterial, shopfrontMaterial } from "./facade";

export const WALLS = WORLD.walls;

export interface WindowBlockProps {
  w: number;
  h: number;
  d: number;
  wi?: number;
  awn?: number;
  dish?: boolean;
  shop?: boolean;
  r?: number;
}

// Unit primitives are shared across streets. Build one static group per block
// so rails, sills and fittings don't each need their own React components.
const cube = new THREE.BoxGeometry();
const drum = new THREE.CylinderGeometry(.5, .5, 1, 10);
const hip = new THREE.CylinderGeometry(.26, Math.SQRT1_2, 1, 4).rotateY(Math.PI / 4);
const dishBowl = new THREE.SphereGeometry(.47, 10, 4, 0, Math.PI * 2, 0, 1.1);
const SHOP_H = 3;

export default function WindowBlock({ w, h, d, wi = 0, awn = 0, dish = false, shop = true, r = 0 }: WindowBlockProps) {
  const block = useMemo(() => {
    const group = new THREE.Group();
    const wall = WALLS[wi % WALLS.length];
    const base = shop ? SHOP_H : 0;
    const floors = Math.max(1, Math.round((h - base) / 3));
    const storey = (h - base) / floors;
    const face = d / 2;
    // Side streets omit r. Keep their variation stable across remounts too.
    const seed = r || ((w * 29 + h * 13 + wi * 7 + awn * 3) % 17) / 17;
    const side = wi % 2 ? -1 : 1;
    const steel = flat("#343941");
    const concrete = flat(["#c1b6a3", "#b3abb1", "#bfa48b"][wi % 3]);
    const trim = flat(["#eee3cd", "#d5d5c6", "#e2cbb5"][awn % 3]);
    const dark = flat("#292733");
    const band = flat(WORLD.shopBand[(wi + awn) % WORLD.shopBand.length]);
    const canvas = flat(WORLD.awning[awn % WORLD.awning.length]);
    const sheet = flat(["#974732", "#536d73", "#5c423f", "#596578"][wi % 4]);

    function part(material: THREE.Material, x: number, y: number, z: number,
      width: number, height: number, depth: number, shape: THREE.BufferGeometry = cube) {
      const mesh = new THREE.Mesh(shape, material);
      mesh.position.set(x, y, z);
      mesh.scale.set(width, height, depth);
      mesh.castShadow = mesh.receiveShadow = true;
      group.add(mesh);
      return mesh;
    }

    part(facadeMaterial(wall, w, h - base), 0, (base + h) / 2, 0, w, h - base, d);
    if (shop) {
      // Full-depth plinth behind the street bays, including the end walls.
      part(band, 0, base / 2, 0, w, base, d);
      part(concrete, 0, .13, face + .07, w, .26, .15);
      const bays = w > 10.5 ? 3 : 2;
      const span = (w - .84) / bays;
      for (let i = 0; i < bays; i++) {
        const x = (i - (bays - 1) / 2) * span;
        const width = span - .26;
        const variant = (awn+i+wi)%3;
        const closed = seed < .32 && i === wi % bays;
        // One bay sometimes remains shuttered while its neighbours trade.
        if (closed) {
          part(sheet, x, 1.32, face + .03, width, 2.16, .06);
          const mural = shopPainting(12 + wi%2);
          part(mural.material, x, 1.32, face + .073, width-.04, 2.12, 1, mural.geometry);
          part(steel, x, .46, face + .09, .38, .08, .05);
        } else {
          part(shopfrontMaterial(variant), x, 1.32, face + .035, width, 2.14, .06);
        }
        part(concrete, x - span / 2, 1.44, face + .07, .21, 2.88, .15);
        const shade = seed > .66 && i === 0 ? sheet : canvas;
        const depth = seed < .33 ? .75 : 1.12;
        const pitch = seed < .33 ? .19 : .32;
        const drop = Math.tan(pitch) * depth;
        part(shade, x, 2.74 - drop / 2, face + depth / 2, span - .04, .075, depth / Math.cos(pitch)).rotation.x = pitch;
        part(shade, x, 2.66 - drop, face + depth, span - .04, .19, .055);
        if (!closed && i === Math.floor(seed*bays)) {
          // One painted sign per shop row, projecting just beyond its awning.
          const art = shopPainting(3*Math.floor(seed*4)+variant);
          part(steel, x, 2.62-drop, face+depth, span-.03, .56, .084);
          part(art.material, x, 2.62-drop, face+depth+.045, span-.1, .52, 1, art.geometry);
        } else {
          part(trim, x, 2.58 - drop, face + depth + .03, span - .04, .035, .016);
          if (wi%3 === 0) {
            for(let stripe=-2;stripe<=2;stripe++) {
              part(trim,x+stripe*span*.18,2.784-drop/2,face+depth/2,span*.07,.01,depth/Math.cos(pitch)).rotation.x=pitch;
            }
          }
        }
      }
      part(concrete, (w - .84) / 2, 1.44, face + .07, .21, 2.88, .15);
      part(trim, 0, base - .12, face + .09, w, .24, .2);
    }

    // Floor bands and projecting verandas share the wall map's floor spacing.
    // The top of the first canopy always clears the first balcony slab.
    for (let i = 1; i < floors; i++) {
      const y = base + i * storey;
      if (seed > .42 && (i === 1 || (seed > .78 && i % 2 === 1))) {
        const width = w * (seed > .78 ? .72 : .46);
        const x = seed > .78 ? 0 : side * w * .17;
        part(concrete, x, y - .08, face + .51, width, .18, 1.04);
        part(trim, x, y + .16, face + .98, width, .33, .1);
        part(steel, x, y + .98, face + .98, width, .065, .07);
        part(steel, x, y + .59, face + .98, width, .038, .05);
        const count = Math.ceil(width / .91);
        for (let j = 0; j <= count; j++) {
          part(steel, x + (j / count - .5) * (width - .08), y + .64, face + .98, .052, .66, .055);
        }
        for (const edge of [-1, 1]) {
          part(trim, x + edge * (width / 2 - .05), y + .47, face + .47, .1, .94, .94);
        }
      } else if (seed < .68) {
        part(concrete, 0, y - .08, face + .06, w, .14, .14);
      }
    }

    // Rainwater downpipe, retaining collars and an off-white split AC unit.
    const pipe = side * (w / 2 - .19);
    part(steel, pipe, h / 2 + .18, face + .115, .1, h - .14, .1, drum);
    for (let i = 0; i < floors; i += 2) {
      part(concrete, pipe, base + .42 + storey * i, face + .1, .16, .085, .18);
    }
    if (seed < .59) {
      const x = -side * w * .32;
      const y = base + storey - .28;
      part(trim, x, y, face + .18, .86, .5, .38);
      part(steel, x + .13, y, face + .38, .4, .035, .4, drum).rotation.x = Math.PI / 2;
      part(concrete, x + .13, y, face + .4, .105, .04, .105, drum).rotation.x = Math.PI / 2;
    }

    // Two distinct rooflines: painted hip roofs or flat decks with a parapet.
    part(concrete, 0, h + .08, 0, w + .28, .16, d + .28);
    if (seed < .33) {
      const rise = d * .19;
      part(sheet, 0, h + .16 + rise / 2, 0, w + .32, rise, d + .32, hip);
      part(sheet, 0, h + .17 + rise, 0, w * .38, .08, d * .39);
    } else {
      part(dark, 0, h + .17, 0, w, .03, d);
      for (const s of [-1, 1]) {
        part(trim, 0, h + .39, s * (face - .07), w, .46, .14);
        part(trim, s * (w / 2 - .07), h + .39, 0, .14, .46, d - .28);
      }
      const x = side * w * .25, z = -d * .1;
      part(concrete, x, h + .46, z, 1.32, .56, 1.32);
      part(dark, x, h + 1.38, z, 1.22, 1.28, 1.22, drum);
      for (const y of [.94, 1.78]) part(steel, x, h + y, z, 1.26, .07, 1.26, drum);
      part(steel, x, h + 2.08, z, .49, .12, .49, drum);
      if (dish) {
        part(steel, -x, h + .66, d * .24, .065, .97, .065);
        part(trim, -x, h + 1.27, d * .24, 1, 1, 1, dishBowl).rotation.x = -2.42;
      }
    }
    return group;
  }, [awn, d, dish, h, r, shop, w, wi]);
  return <primitive object={block} />;
}
