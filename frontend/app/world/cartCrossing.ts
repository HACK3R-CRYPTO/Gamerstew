const END = 6.10;
const SPEED = 2.6;
const WARNING = 1.8;
const TRAVEL = (2 * END) / SPEED;
const LEG = 12; // Includes a 5.51 s rest after reaching the opposite pavement.

// Use the round clock, not wall time, so pausing freezes the entire crossing.
export function cartAt(seconds: number, index: number) {
  const x = index === 0 ? -17.8 : 17.8;
  const elapsed = seconds - index * LEG / 2;
  const leg = Math.floor(Math.max(0, elapsed) / LEG);
  const start = leg * LEG + index * LEG / 2;
  const departure = start + WARNING;
  const dir: 1 | -1 = (leg + index) % 2 === 0 ? 1 : -1;
  const moving = seconds >= departure && seconds < departure + TRAVEL;
  const warning = seconds >= start && seconds < departure;
  const distance = Math.min(2 * END, Math.max(0, seconds - departure) * SPEED);
  const z = dir * (distance - END);
  return { x, z, dir, moving, warning };
}

export type Cart = ReturnType<typeof cartAt>;

// Point against the trolley footprint, then the narrower porter and handles.
export function touchesCart(cart: Cart, x: number, z: number): boolean {
  if (!cart.moving) return false;
  const across = Math.abs(x - cart.x);
  const along = (z - cart.z) * cart.dir;
  return (across <= .625 && Math.abs(along) <= .75)
    || (across <= .35 && along < -.75 && along >= -1.7);
}

// Pivot after arrival, before the return warning. Both the barrow and its
// handles stay outside the crossing during the turn.
export function cartYaw(seconds:number,index:number,dir:number) {
  const local = seconds-index*LEG/2;
  const rest = local%LEG-WARNING-TRAVEL;
  const t = local<0 ? 0 : Math.min(1,Math.max(0,rest/1.4));
  return Math.PI*((dir<0?1:0)+t*t*(3-2*t));
}
