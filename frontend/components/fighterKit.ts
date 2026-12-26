import * as THREE from "three";

// Pose the Blender fighters over the shared animation clips.
export function equipFighter(model: THREE.Object3D, bot: boolean) {
  const bones = new Map<string, THREE.Object3D>();
  model.traverse(o => { if (o instanceof THREE.Bone) bones.set(o.name.replace(/^mixamorig\d*/, ""),o); });
  const legs = ["Left","Right"].flatMap((side,i)=>{
    const thigh=bones.get(side+"UpLeg"), shin=bones.get(side+"Leg"), foot=bones.get(side+"Foot");
    if (!thigh || !shin || !foot) return [];
    return [{thigh,shin,foot,lead: i === (bot ? 0 : 1)}];
  });
  const arms = ["Left","Right"].flatMap((side,i)=>{
    const upper = bones.get(side+"Arm"), fore = bones.get(side+"ForeArm"), hand = bones.get(side+"Hand");
    if (!upper || !fore || !hand) return [];
    const sign = i ? -1 : 1;
    return [{upper,fore,sign,lead:bot ? i===0 : i===1}];
  });
  const axis=new THREE.Vector3(0,1,0), target=new THREE.Vector3(), rotation=new THREE.Quaternion();
  function aim(bone:THREE.Object3D,x:number,y:number,z:number,weight:number) {
    bone.parent!.getWorldQuaternion(rotation).invert();
    target.set(x,y,z).normalize().applyQuaternion(rotation);
    rotation.setFromUnitVectors(axis,target);
    bone.quaternion.slerp(rotation,weight);
  }
  // The mixer skips unchanged tracks. Restore the authored pose before
  // sampling it again so the stance never accumulates across frames.
  const pose = [...legs.flatMap(l=>[l.thigh,l.shin,l.foot]), ...arms.flatMap(a=>[a.upper,a.fore])]
    .map(bone=>({bone,base:bone.quaternion.clone()}));
  let applied = false;
  const turn = new THREE.Quaternion();
  function bend(bone:THREE.Object3D, radians:number) {
    bone.parent!.getWorldQuaternion(rotation).invert();
    target.set(0,0,1).applyQuaternion(rotation);
    bone.quaternion.premultiply(turn.setFromAxisAngle(target,radians));
  }
  return {
    reset() {
      if (!applied) return;
      for (const {bone,base} of pose) bone.quaternion.copy(base);
      applied = false;
    },
    guard(dir:number,punch:number,pump:number,weight:number) {
      for (const {bone,base} of pose) base.copy(bone.quaternion);
      applied = true;
      // Split stance, knees bent, counter-rotate ankles to keep soles flat.
      for (const {thigh,shin,foot,lead} of legs) {
        const step = (lead ? .22 : -.22) * dir;
        const knee = (.18 + .08*pump) * dir;
        bend(thigh,step+knee);
        bend(shin,-2*knee);
        bend(foot,knee-step);
      }
      for(const {upper,fore,sign,lead} of arms) {
        const reach = lead ? punch : 0;
        aim(upper,dir*(.24+reach),-.92+reach*.96,-sign*dir*.22,weight);
        aim(fore,dir*((lead ? .68 : .32)+reach),.9+pump*.38-reach*.84,sign*dir*.28,weight);
      }
    },
  };
}
