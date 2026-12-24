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

// Each stall extends from the closed side past the centreline. The gap
// alternates, so neither pavement offers a straight sprint through the market.
export const marketRows = [-22,-14,-7.6,7.6,14,22].map(x=>({x, gap:Math.abs(x)===14?1:-1}));
export const rowHalfWidth=.85;
// Pass the dry edge of each spill before cutting back across the aisle.
const openings=[...marketRows.map(r=>({...r,half:rowHalfWidth})),
  ...[-1,1].flatMap(side=>[{x:side*11.55,gap:-1,half:0},{x:side*18.65,gap:1,half:0}])
].sort((a,b)=>a.x-b.x);
export const rowTip=2.25;
export function restrictToStreet(p:{x:number;z:number}, previousX:number){
  p.x=Math.max(-SIDE_END,Math.min(SIDE_END,p.x));
  p.z=Math.max(-NORTH_END,Math.min(SOUTH_END,p.z));
  if(onBranch(p.x)) for(const {x,gap} of marketRows){
    if(Math.abs(p.x-x)>=rowHalfWidth-1e-6 || p.z*gap>=rowTip) continue;
    if(Math.abs(previousX-x)>=rowHalfWidth-1e-6)
      p.x=x+Math.sign(previousX-x)*rowHalfWidth;
    else p.z=gap*rowTip;
  }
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

// Walk the ordered openings from the player to the target. The minimap
// and warning budget include the bends, while the arrow shows the next one.
export function route(x:number,z:number,tx:number,tz:number){
  const step=tx>x?1:-1;
  let px=x,pz=z,distance=0;
  let nextX=tx,nextZ=tz;
  function visit(u:number,v:number){
    const d=Math.hypot(u-px,v-pz);
    if(distance===0){ nextX=u;nextZ=v; }
    distance+=d;
    px=u;pz=v;
  }
  if(onBranch(tx) && Math.abs(z)>EDGE) visit(Math.sign(tx)*3.7,Math.sign(z)*3.7);
  if(onBranch(x)||onBranch(tx)) for(let i=0;i<openings.length;i++){
    const row=openings[step>0?i:openings.length-1-i];
    const start=row.x-step*row.half;
    const end=row.x+step*row.half;
    if((tx-start)*step<=0 || (end-x)*step<=0) continue;
    const lane=row.gap*3.15;
    if((start-x)*step>0 || ((start-x)*step===0 && z*row.gap<rowTip))
      visit(start,lane);
    if(row.half && (tx-end)*step>0) visit(end,lane);
  }
  if(onBranch(x) && Math.abs(tz)>EDGE) visit(Math.sign(x)*3.7,Math.sign(tz)*3.7);
  visit(tx,tz);
  return {x:nextX,z:nextZ,distance};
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
