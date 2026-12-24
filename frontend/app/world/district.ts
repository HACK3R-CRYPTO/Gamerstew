// Coordinates in metres. The playable area is the union of two corridors.
// The margin between the kerb and the shopfronts leaves room for street props.
export const SIDE_END = 25;
export const EDGE = 5.6;
export const NORTH_END = 30;
export const SOUTH_END = 25;
export const SIDE_START = 8;
export const onBranch = (x:number) => Math.abs(x)>EDGE;

export function normalAt(x:number,z:number) {
  return onBranch(x) ? { nx:0, nz:-Math.sign(z) } : { nx:-Math.sign(x), nz:0 };
}

export function restrictToStreet(p:{x:number;z:number}, previousX:number){
  p.x=Math.max(-SIDE_END,Math.min(SIDE_END,p.x));
  p.z=Math.max(-NORTH_END,Math.min(SOUTH_END,p.z));
  if(Math.abs(p.x)<=EDGE || Math.abs(p.z)<=EDGE) return;
  if(onBranch(previousX)) p.z=Math.sign(p.z)*EDGE;
  else p.x=Math.sign(p.x)*EDGE;
}

// Half cabinet footprint plus shoulder clearance. Slide along the face the
// player approached, including at corners where the nearest face can change.
export function separateCabinets(p:{x:number;z:number},previousX:number,points:readonly [number,number][]){
  const clearance=.91;
  for (const [x,z] of points){
    const dx=p.x-x, dz=p.z-z;
    if (Math.abs(dx)>=clearance || Math.abs(dz)>=clearance) continue;
    if (Math.abs(previousX-x)>=clearance-1e-6) p.x=x+Math.sign(previousX-x)*clearance;
    else p.z=z+(dz<0?-clearance:clearance);
  }
}

// Route around the inner corner of the block when a straight line would
// cross a building. The same waypoint drives the map and the 3D arrow.
export function route(x:number,z:number,tx:number,tz:number){
  const x0=Math.abs(x),z0=Math.abs(z),x1=Math.abs(tx),z1=Math.abs(tz);
  const direct=Math.hypot(tx-x,tz-z);
  if ((x0<=EDGE && x1<=EDGE)||(z0<=EDGE && z1<=EDGE))
    return {x:tx,z:tz,distance:direct};
  const cx=Math.sign(x0>EDGE?x:tx)*3.7;
  const cz=Math.sign(z0>EDGE?z:tz)*3.7;
  return {x:cx,z:cz,distance:Math.hypot(cx-x,cz-z)+Math.hypot(tx-cx,tz-cz)};
}

// Limit a camera boom before the first block corner, including diagonal views.
export function clearBoom(x:number,z:number,dx:number,dz:number,length:number){
  // Check each occupied corner as a pair of half-planes. A diagonal can
  // leave one corridor and enter the other without touching a building.
  let limit=length;
  if(dx!==0) limit=Math.min(limit,(Math.sign(dx)*27-x)/dx);
  if(dz!==0) limit=Math.min(limit,(Math.sign(dz)*57-z)/dz);
  for(let i=-1;i<=1;i+=2) for(let j=-1;j<=1;j+=2){
    const vx=i*dx, vz=j*dz, ax=7.35-i*x, az=7.35-j*z;
    if((vx<=0 && ax>0)||(vz<=0 && az>0)) continue;
    const entry=Math.max(0,vx>0?ax/vx:0,vz>0?az/vz:0);
    const leave=Math.min(vx<0?ax/vx:Infinity,vz<0?az/vz:Infinity);
    if(entry<=leave) limit=Math.min(limit,entry);
  }
  return Math.max(.85,limit);
}
