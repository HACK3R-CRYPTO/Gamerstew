import * as THREE from "three";

import { NORTH_END, SOUTH_END } from "./district";

export function impactLanding(x: number, z: number, restore: boolean) {
  const side = x >= 0 ? 1 : -1;
  // Clear both moving traffic and the cabinet face. Each game has its own end caps.
  return {
    x: side * (restore ? 3.3 : 3.68),
    z: THREE.MathUtils.clamp(z + side * 1.35, restore ? -NORTH_END : -54, restore ? SOUTH_END : 54),
  };
}

export const HIT_SECONDS = 2.38;

// The source take has a long anticipation, a side fall, then a prone hold.
// Bake the fall and a new stand-up into one clip once, before mixer binding.
// Knee flexion follows an analytic two-link solve for the loaded leg lengths.
function recovery(t: number) {
  const rise = THREE.MathUtils.smootherstep(t, 1.42, 2.24);
  const height = .405 + .50 * rise;
  const pose: Record<string,number[]> = { "Hips.position": [0,height,0] };
  const rotate = (bone: string, x: number, y = 0, z = 0) => {
    const rad = Math.PI / 180;
    pose[bone+".quaternion"] = new THREE.Quaternion().setFromEuler(new THREE.Euler(x*rad,y*rad,z*rad)).toArray();
  };
  const brace = 1-rise;
  rotate("Hips",0,0,0);
  rotate("Spine", 15*brace, 6*brace, 8*brace);
  rotate("Spine1", 9+13*brace);
  rotate("Spine2", 9+13*brace);
  rotate("Neck", -13*brace);
  rotate("Head", -9*brace);
  for (const side of [1,-1]) {
    const limb = side === 1 ? "Left" : "Right";
    const reach = side===1 ? .15 : -.13;
    const drop = height - .17;
    const length = Math.hypot(drop, reach);
    const angle = Math.atan2(reach,drop);
    const upper = Math.acos((.42**2+length**2-.4**2)/(.84*length))+angle;
    const lower = Math.acos((.4**2+length**2-.42**2)/(.8*length))-angle;
    const deg = 180/Math.PI;
    rotate(limb+"UpLeg",-upper*deg,0,side*174);
    rotate(limb+"Leg",-(upper+lower)*deg);
    rotate(limb+"Foot",52+lower*deg);
    rotate(limb+"ToeBase",38);
    rotate(limb+"Shoulder",90,-12*side,-90*side);
    rotate(limb+"Arm",47,-10*side,side*(13+brace*(side===1 ? 20 : 37)));
    rotate(limb+"ForeArm",0,0,side*(40+brace*(side===1 ? 30 : -24)));
    rotate(limb+"Hand",0,0,-side*brace*12);
  }
  return pose;
}

export function impactClip(fall: THREE.AnimationClip, idle: THREE.AnimationClip) {
  const frames: {t:number; pose:Record<string,number[]>}[]=[];
  for(let i=0;i<=22;i++){
    const t=1.42+i*.04;
    frames.push({t,pose:recovery(t)});
  }
  const tracks=fall.tracks.map(track=>{
    const name=track.name.replace(/^mixamorig\d*:?/,"");
    const idleTrack=idle.tracks.find(tr=>tr.name===track.name);
    const size=track.getValueSize();
    const times:number[]=[], values:number[]=[];
    for(let i=0;i<track.times.length;i++){
      const t=(track.times[i]-2.54)/1.4;
      if(t<0 || t>.95) continue;
      times.push(t);
      for(let j=0;j<size;j++){
        // Give the elbow and shoulder clearance as the body rolls onto its side.
        const clearance=name==="Hips.position" && j===1 ? .117 * THREE.MathUtils.smoothstep(t,.32,.48) : 0;
        values.push(track.values[i*size+j]+clearance);
      }
    }
    if(!times.length) return track;
    for(const frame of frames){
      const pose=frame.pose[name];
      if(!pose) continue;
      times.push(frame.t);
      values.push(...pose);
    }
    if(idleTrack){
      times.push(HIT_SECONDS);
      for(let j=0;j<size;j++)values.push(idleTrack.values[j]);
    }
    track.times=new Float32Array(times);
    track.values=new Float32Array(values);
    return track;
  });
  return new THREE.AnimationClip("Hit",HIT_SECONDS,tracks);
}
