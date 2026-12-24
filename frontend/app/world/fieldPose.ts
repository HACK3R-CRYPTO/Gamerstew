import { normalAt } from "./district";
import * as THREE from "three";

// Grip positions relative to the player, in metres. The three pocket-size items
// are cradled at chest height. The wider loads ride overhead with elbows out.
const chest = { high: false, width: 0.106, y: 1.095, z: 0.40 };
const overhead = { high: true, width: 0.209, y: 1.805, z: 0.065 };
export function grip(id: string) {
  return id === "phone" || id === "lamp" || id === "powerbank" ? chest : overhead;
}

export const flipDuration = 0.55;
const smooth = THREE.MathUtils.smoothstep;
export function pull(t: number) {
  // The transformer linkage moves between 130 and 340 ms.
  return smooth(t, 0.13, 0.34);
}

const axisX = new THREE.Vector3(1,0,0);
const axisY = new THREE.Vector3(0,1,0);

// Layer a two-link arm solve over the Mixamo locomotion clips. Undo the layer
// before every mixer evaluation, since unchanged animation tracks can skip writes.
export function fieldPose(scene: THREE.Object3D) {
  const joints = scene.getObjectsByProperty("isBone", true);
  const find = (suffix: string) => joints.find(o => o.name.endsWith(suffix));
  const spine = find("Spine");
  const neck = find("Neck");
  const lu = find("LeftArm"), lf = find("LeftForeArm"), lh = find("LeftHand");
  const ru = find("RightArm"), rf = find("RightForeArm"), rh = find("RightHand");
  if (!spine || !neck || !lu || !lf || !lh || !ru || !rf || !rh) return null;
  const bones = [spine, neck, lu, lf, lh, ru, rf, rh];
  const initial = bones.map(b => b.quaternion.clone());
  let applied = false;

  const shoulder = new THREE.Vector3(), target = new THREE.Vector3(), dir = new THREE.Vector3();
  const pole = new THREE.Vector3(), elbow = new THREE.Vector3(), current = new THREE.Vector3();
  const parent = new THREE.Quaternion(), delta = new THREE.Quaternion(), rotation = new THREE.Quaternion();
  const facing = new THREE.Quaternion();
  const save = (g: THREE.Group) => {
    applied = true;
    for (let i = 0; i < bones.length; i++) initial[i].copy(bones[i].quaternion);
    g.getWorldQuaternion(facing);
  };
  // Swing each link from its animated direction. This preserves the twist
  // already authored into the clip and keeps the wrists from flipping on turns.
  function aim(b: THREE.Object3D, towards: THREE.Vector3, weight: number) {
    b.parent!.getWorldQuaternion(parent);
    rotation.multiplyQuaternions(parent, b.quaternion);
    current.copy(axisY).applyQuaternion(rotation);
    delta.setFromUnitVectors(current, towards.normalize());
    rotation.premultiply(delta).premultiply(parent.invert());
    b.quaternion.slerp(rotation, weight);
  }
  function arm(upper: THREE.Object3D, lower: THREE.Object3D, hand: THREE.Object3D, side: number, weight: number, high: boolean) {
    upper.getWorldPosition(shoulder);
    dir.subVectors(target, shoulder);
    // Measured on the shipped character. The second link includes the palm.
    const a = .27, b = .292;
    const d = THREE.MathUtils.clamp(dir.length(), .07, a+b-.001);
    if (dir.lengthSq() < 1e-7) return;
    dir.normalize();
    pole.set(side, high ? -.12 : -.68, -.65).applyQuaternion(facing);
    pole.addScaledVector(dir, -pole.dot(dir));
    if (pole.lengthSq() < 1e-7) pole.crossVectors(dir, axisY);
    const proj = (a*a - b*b + d*d) / (2*d);
    elbow.copy(dir).multiplyScalar(proj).addScaledVector(pole.normalize(), Math.sqrt(Math.max(0, a*a - proj*proj)));
    dir.multiplyScalar(d).sub(elbow);
    aim(upper, elbow, weight);
    aim(lower, dir, weight);
    aim(hand, dir, weight);
  }
  return {
    restore() {
      if (!applied) return;
      for (let i = 0; i < bones.length; i++) bones[i].quaternion.copy(initial[i]);
      applied = false;
    },
    flip(g: THREE.Group, x: number, z: number, t: number, weight: number) {
      save(g);
      const stroke = pull(t);
      spine.rotateOnAxis(axisX, (.32 + .58*stroke) * weight);
      spine.rotateOnAxis(axisY, .24 * weight);
      neck.rotateOnAxis(axisX, -.23*stroke*weight);
      // Follow the arc of the 27 cm disconnect yoke, including its brief
      // spring rebound. The grip moves out towards the hand at mid-stroke.
      const rebound = Math.sin(Math.PI * THREE.MathUtils.clamp((t-.34)/.12,0,1));
      const angle = .29 + (Math.PI - .58)*stroke + rebound*.092;
      const {nx,nz}=normalAt(x,z);
      const handle=.472+.27*Math.sin(angle);
      target.set(x+nx*handle,.87+.27*Math.cos(angle),z+nz*handle);
      arm(ru, rf, rh, -1, weight, false);
      // Counterbalance with the free arm.
      target.set(.37, 1.03 - .2*stroke, -.06).applyQuaternion(facing).add(g.position);
      arm(lu, lf, lh, 1, weight*.78, false);
    },
    carry(g: THREE.Group, id: string, weight: number, lift: number, release: number, step: number) {
      save(g);
      const load = grip(id);
      const dip = 1 - lift;
      spine.rotateOnAxis(axisX, (.35*dip + .27*release - (load.high ? .09 : .025))*weight);
      neck.rotateOnAxis(axisX, (.19*dip + .1*release)*weight);
      const y = THREE.MathUtils.lerp(.78, load.y, lift) + step - (load.high ? .78 : .14)*release;
      const z = THREE.MathUtils.lerp(.45, load.z, lift) + (load.high ? .46 : .16)*release;
      target.set(-load.width, y, z).applyQuaternion(facing).add(g.position);
      arm(ru, rf, rh, -1, weight, load.high);
      target.set(load.width, y, z).applyQuaternion(facing).add(g.position);
      arm(lu, lf, lh, 1, weight, load.high);
    },
  };
}
