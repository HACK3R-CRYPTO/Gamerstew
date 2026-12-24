// Clear of the stall ends and every cabinet. The two bends require
// opposite turns. Coordinates are shared by rendering, physics and radar.
export const spills=[-1,1].flatMap(side=>[
  {x:side*9.72,z:-1.44,side},
  {x:side*16.5,z:1.55,side},
]);
export const mudRadius=1.11;
export function muddy(x:number,z:number){
  if(Math.abs(x)<8 || Math.abs(z)>3) return false;
  return spills.some(p=>(x-p.x)**2+(z-p.z)**2<mudRadius**2);
}
export function traction(x:number,z:number){
  return muddy(x,z)?.46:1;
}
