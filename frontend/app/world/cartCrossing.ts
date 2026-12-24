const END = 6.1;
const RUSH = 24;
export type CrossingIndex = 0 | 1 | 2 | 3;
export const cartSpeed = (index:number) => index < 2 ? 2.6 : 3.15;

// Two staggered gates per street. After 24 seconds shorten only the rest
// between trips. No speeding up or teleporting in the middle of a crossing.
function schedule(seconds:number,index:number) {
  const inner = index >= 2;
  const offset = [0,6,3,9][index];
  const elapsed = seconds-offset;
  const leg = elapsed<RUSH ? Math.max(0,Math.floor(elapsed/12))
    : 2+Math.floor((elapsed-RUSH)/9);
  const start = offset + (leg<2 ? leg*12 : RUSH + (leg-2)*9);
  const warning = inner ? 1.55 : 1.8;
  const travel = 2*END/cartSpeed(index);
  return {leg, departure:start+warning, start, travel};
}

export function cartAt(seconds:number,index:number) {
  const {leg,departure,start,travel}=schedule(seconds,index);
  const x=(index%2===0?-1:1)*(index<2?17.8:10.4);
  const dir:1|-1=(leg+index+(index>=2?1:0))%2===0?1:-1;
  const moving=seconds>=departure && seconds<departure+travel;
  const warning=seconds>=start && seconds<departure;
  const distance=Math.min(2*END,Math.max(0,seconds-departure)*cartSpeed(index));
  return {x,z:dir*(distance-END),dir,moving,warning};
}

export type Cart = ReturnType<typeof cartAt>;

const PORTER_REAR = -1.7;

// The porter follows behind the load. Both must be clear before the
// crossing is safe. An active mud target has priority over cart chatter.
export function cartHint(cart: Cart, x: number, z: number, mudActive: boolean) {
  if (mudActive || (!cart.warning && !cart.moving)) return null;
  const across = Math.abs(x - cart.x);
  if (across >= 3.5 || (z - cart.z) * cart.dir < PORTER_REAR) return null;
  return across <= .625 ? "Cart! Step off the arrows" : "Cart crossing · Wait";
}

export function arrowOffset(seconds: number, dir: Cart["dir"], reducedMotion: boolean) {
  return reducedMotion ? 0 : dir * ((seconds * 1.8) % 1.8 - .9);
}

export function touchesCart(cart: Cart, x: number, z: number): boolean {
  if (!cart.moving) return false;
  const across = Math.abs(x - cart.x);
  const along = (z - cart.z) * cart.dir;
  return (across <= .625 && Math.abs(along) <= .75)
    || (across <= .35 && along < -.75 && along >= PORTER_REAR);
}

export function cartYaw(seconds:number,index:number,dir:number) {
  const {departure,travel}=schedule(seconds,index);
  const t=Math.min(1,Math.max(0,(seconds-departure-travel)/1.4));
  return Math.PI*((dir<0?1:0)+t*t*(3-2*t));
}
