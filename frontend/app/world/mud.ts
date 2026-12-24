// Mud affects footing. Only a direct throw can interrupt movement.
export const spills=[-1,1].flatMap(side=>[
  {x:side*9.72,z:-1.44,side},
  {x:side*16.5,z:1.55,side},
]);
export const mudRadius=1.11;
// The rim blends into dry pavement. Recovery protection also restores
// traction, so a clod or cart cannot trap a player in the same crossing.
export function traction(x:number,z:number,invuln:number){
  if(invuln>0 || Math.abs(x)<8 || Math.abs(z)>3) return 1;
  for(const p of spills){
    const d2=((x-p.x)**2+(z-p.z)**2)/(mudRadius*mudRadius);
    if(d2<1) return .75+.25*Math.max(0,(d2-.49)/.51);
  }
  return 1;
}
export function muddy(x:number,z:number){
  return traction(x,z,0)<1;
}

export const WINDUP=.82;
export const FLIGHT=.78;
export const SPLASH_RADIUS=.92;
export const FLINCH=.68;
export const mudAim={active:false,x:0,z:0,hitAt:-10};

// Each thrower stays in one aisle. A player can escape across the aisle
// boundary without a projectile tracking through a stall.
export function aisle(x:number){
  const d=Math.abs(x);
  return d>=8.6 && d<=12.95 ? 1 : d>=15.15 && d<=20.9 ? 2 : 0;
}

export function aimPoint(x:number,z:number,vx:number,vz:number,lane:number){
  const side=Math.sign(x);
  const low=lane===1?9.45:16;
  const high=lane===1?12.15:20;
  return {
    x:side*Math.max(low,Math.min(high,Math.abs(x)+side*vx*.83)),
    z:Math.max(-4.9,Math.min(4.9,z+vz*.83)),
  };
}

export function hitsPlayer(x:number,z:number,tx:number,tz:number){
  return (x-tx)**2+(z-tz)**2<=SPLASH_RADIUS**2;
}
