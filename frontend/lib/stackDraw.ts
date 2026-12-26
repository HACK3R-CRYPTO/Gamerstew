// How a Stack Tower block is drawn. Shared by the game (app/games/stack) and by
// the spectator's replay (components/StackReplay), so a watcher sees the same
// blocks the player does.

export const BLOCK_H = 28;                 // pixel height of each stacked slab
export const HUES = [195, 215, 245, 275, 300, 330, 0, 30, 50];

// Blocks cosmetic swaps in an icy-glass palette — a fixed cyan face with a
// brighter top gloss and a translucent inner highlight that reads as glass.
// `hue` is kept for the default skin; crystal ignores it so the whole tower
// stays a single cohesive material.
export function drawSlab(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, w: number, hue: number, crystal: boolean, moving: boolean,
) {
  // Every slab is a solid block seen slightly from above and to the left: a lit
  // top face and a shaded right side are drawn behind the front face. The front
  // face is still the one that counts for alignment, so the game plays exactly
  // as before; the tower just looks like a real stack with ledges where a block
  // was cut short.
  const DX = 13, DY = 8;
  ctx.fillStyle = crystal ? "hsl(188 90% 78%)" : `hsl(${hue} 88% ${moving ? 74 : 70}%)`;
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w + DX, y - DY); ctx.lineTo(x + DX, y - DY); ctx.closePath(); ctx.fill();
  ctx.fillStyle = crystal ? "hsl(200 70% 18%)" : `hsl(${hue} 78% 20%)`;
  ctx.beginPath(); ctx.moveTo(x + w, y); ctx.lineTo(x + w + DX, y - DY); ctx.lineTo(x + w + DX, y - DY + BLOCK_H); ctx.lineTo(x + w, y + BLOCK_H); ctx.closePath(); ctx.fill();
  if (crystal) {
    const fh = BLOCK_H - 3;                           // face height
    ctx.fillStyle = "hsl(200 65% 24%)";              // deep ice shadow
    ctx.fillRect(x, y + 3, w, BLOCK_H);
    ctx.fillStyle = "hsl(190 80% 56%)";              // cyan glass face
    ctx.fillRect(x, y, w, fh);
    // Cut-gem facets — a bright upper-left triangle and a darker lower-right
    // one split the face diagonally, so it reads as a faceted crystal, not a
    // flat cyan slab. This is the "I clearly paid for this" difference.
    ctx.fillStyle = "rgba(236,254,255,0.22)";        // lit facet
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w, y); ctx.lineTo(x, y + fh); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "rgba(8,42,64,0.28)";            // shaded facet
    ctx.beginPath(); ctx.moveTo(x + w, y); ctx.lineTo(x + w, y + fh); ctx.lineTo(x, y + fh); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "rgba(230,252,255,0.7)";         // bright top edge
    ctx.fillRect(x, y, w, 3);
    // Specular sparkle — a small 4-point glint near the top-left corner
    const gx = x + Math.min(14, w * 0.22), gy = y + 7, s = 3.2;
    ctx.fillStyle = "rgba(255,255,255,0.95)";
    ctx.beginPath();
    ctx.moveTo(gx, gy - s * 1.8); ctx.lineTo(gx + s * 0.7, gy); ctx.lineTo(gx + s * 1.8, gy);
    ctx.lineTo(gx + s * 0.7, gy + s * 0.4); ctx.lineTo(gx, gy + s * 1.8); ctx.lineTo(gx - s * 0.7, gy + s * 0.4);
    ctx.lineTo(gx - s * 1.8, gy); ctx.lineTo(gx - s * 0.7, gy); ctx.closePath(); ctx.fill();
    return;
  }
  ctx.fillStyle = `hsl(${hue} 80% 28%)`;
  ctx.fillRect(x, y + 3, w, BLOCK_H);
  ctx.fillStyle = `hsl(${hue} 78% 56%)`;
  ctx.fillRect(x, y, w, BLOCK_H - 3);
  ctx.fillStyle = `rgba(255,255,255,${moving ? 0.3 : 0.25})`;
  ctx.fillRect(x, y, w, 4);
}


export type Slab = { x: number; z: number; w: number; d: number; hue: number };
export const FIELD = 390;
export const REACH = FIELD * 0.46;

// A slider uses a single coordinate along the current rail. The other
// dimension inherits the previous cut, including its shifted centre.
export function rail(b: Slab, level: number) {
  return level % 2 ? { x: b.x, w: b.w } : { x: b.z, w: b.d };
}

export function place(b: Slab, level: number, x: number, w: number): Slab {
  const hue = 190 + level * 11;
  return level % 2 ? { ...b, x, w, hue } : { ...b, z: x, d: w, hue };
}

export function advance(m: { x: number; dir: 1 | -1; speed: number }, target: number, frames: number) {
  // Travel faster away from the landing line. Integrating in rail space
  // keeps the same arrival time even when a frame straddles a turn.
  const bend = 80;
  const limit = bend * Math.asinh(REACH / bend);
  let u = bend * Math.asinh((m.x - target) / bend) + m.dir * m.speed * frames;
  if (Math.abs(u) > limit) {
    m.dir = u > 0 ? -1 : 1;
    u = Math.sign(u) * (2 * limit - Math.abs(u));
  }
  m.x = target + bend * Math.sinh(u / bend);
}

// Project both horizontal axes with the same scale. Adjacent faces share
// vertices so the visible edge is the exact gameplay edge.
export function drawIso(ctx: CanvasRenderingContext2D, b: Slab, origin: number,
  y: number, scale: number, crystal: boolean, moving: boolean, pulse = 0) {
  const x = origin + (b.x - b.z) * scale;
  const back = y + (b.x + b.z - 2 * origin) * scale * .58;
  const right = x + b.w * scale, left = x - b.d * scale;
  const front = right - b.d * scale;
  const ry = back + b.w * scale * .58, ly = back + b.d * scale * .58;
  const fy = ry + ly - back;
  const hue = crystal ? 184 + 10 * Math.sin(b.hue / 20) : b.hue;
  const tone = (light: number) => `hsl(${hue} 74% ${light + (moving ? 9 : 0) + (crystal ? 6 : 0)}%)`;
  function face(ax:number, ay:number, bx:number, by:number, light:number) {
    ctx.beginPath();
    ctx.moveTo(ax,ay); ctx.lineTo(bx,by);
    ctx.lineTo(bx,by+BLOCK_H+.5); ctx.lineTo(ax,ay+BLOCK_H+.5);
    ctx.closePath(); ctx.fillStyle = tone(light); ctx.fill();
  }
  face(left,ly,front,fy,46);
  face(front,fy,right,ry,33);
  ctx.beginPath();
  ctx.moveTo(x,back); ctx.lineTo(right,ry); ctx.lineTo(front,fy); ctx.lineTo(left,ly); ctx.closePath();
  ctx.fillStyle = tone(67); ctx.fill();
  if (pulse || moving || crystal) {
    ctx.strokeStyle = `rgba(255,255,255,${pulse || (crystal ? .7 : .45)})`;
    ctx.lineWidth = 1 + pulse * 5;
    ctx.stroke();
    if (pulse) {
      const spread = (1 - pulse) * 54;
      ctx.lineWidth = 1 + pulse * 2;
      ctx.beginPath();
      ctx.moveTo(x, back - spread * .58);
      ctx.lineTo(right + spread, ry);
      ctx.lineTo(front, fy + spread * .58);
      ctx.lineTo(left - spread, ly);
      ctx.closePath();
      ctx.stroke();
    }
  }
}

// Speed in rail units per 60 Hz frame. Level 1 is the first moving slab.
export function stackSpeed(level: number, turbo: boolean) {
  if (turbo) {
    const ramp = level <= 1 ? 0 : level * .12 + Math.min(level * level * .002, 2);
    return Math.min(11, 5.4 + ramp) * 1.6;
  }
  if (level <= 5) return 2.5;
  if (level <= 15) return 2.5 + (level - 5) * .15;
  if (level <= 30) return 4 + (level - 15) * .14;
  return Math.min(11, 6.1 + (level - 30) * .16);
}
