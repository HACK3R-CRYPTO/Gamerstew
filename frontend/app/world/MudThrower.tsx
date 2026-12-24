"use client";

import { useMemo, useRef, type MutableRefObject } from "react";
import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import * as THREE from "three";

type Point = [number, number, number];
export const RELEASE: Point = [-0.35, 1.83, 0.49];

// Timed in gameplay phases. Take the clod back slowly, then whip it over
// the shoulder and carry the arm across the body before recovering.
const beats = [0, 0.31, 0.72, 0.9, 1, 1.18, 1.46, 2];
const ready: Point = [-0.38, 0.925, 0.18];
const free: Point = [0.31, 0.94, 0.13];
const arc = (points: Point[]) => new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
const throwArc = arc([
  ready,
  [-0.53, 1.25, 0.29],
  [-0.56, 1.76, -0.36],
  [-0.43, 2, -0.12],
  RELEASE,
  [0.02, 1.23, 0.66],
  [0.06, 0.99, 0.38],
  ready,
]);
const balance = arc([
  free,
  [0.32, 1.23, 0.37],
  [0.21, 1.53, 0.64],
  [0.39, 1.38, 0.34],
  [0.43, 1.16, 0.06],
  [0.47, 1.12, -0.24],
  [0.35, 1.02, -0.03],
  free,
]);

function makeRig(scene: THREE.Group, idle: THREE.AnimationClip) {
  const body = clone(scene);
  const prefix = body.getObjectByProperty("type", "Bone")!.name.replace(/Hips$/, "");
  const bone = (suffix: string) => body.getObjectByName(prefix + suffix)!;
  // Sample a planted stance once. Advance the pose only from the parent's
  // clock so pausing, restarting and skipped frames cannot shift the release.
  const clip = idle.clone();
  for (const track of clip.tracks) track.name = track.name.replace(/^mixamorig\d+/, prefix);
  const mixer = new THREE.AnimationMixer(body);
  mixer.clipAction(clip).play();
  mixer.update(0);
  const hips = bone("Hips");
  hips.position.x = hips.position.z = 0;
  hips.position.y -= 0.025; // Align the ch06 shoe soles with the local pavement.
  const spine = bone("Spine"),
    neck = bone("Neck");
  const bones = [spine, neck];
  const rest = bones.map((b) => b.quaternion.clone());
  const up = new THREE.Vector3(0, 1, 0);
  const shoulder = new THREE.Vector3(),
    target = new THREE.Vector3(),
    axis = new THREE.Vector3();
  const pole = new THREE.Vector3(),
    elbow = new THREE.Vector3(),
    local = new THREE.Vector3();
  function aim(link: THREE.Object3D, to: THREE.Vector3) {
    body.localToWorld(local.copy(to));
    link.parent!.worldToLocal(local);
    link.quaternion.setFromUnitVectors(up, local.sub(link.position).normalize());
  }
  function arm(side: number) {
    const name = side < 0 ? "Right" : "Left";
    const upper = bone(name + "Arm"),
      lower = bone(name + "ForeArm"),
      hand = bone(name + "Hand");
    const a = lower.position.length();
    // Include the palm and part of the held clod in the second link.
    const b = hand.position.length() + (side < 0 ? 0.212 : 0.081);
    const chain = [upper, lower, hand];
    const neutral = chain.map((j) => j.quaternion.clone());
    return (goal: THREE.Vector3, weight: number) => {
      body.worldToLocal(upper.getWorldPosition(shoulder));
      axis.subVectors(goal, shoulder);
      const d = THREE.MathUtils.clamp(axis.length(), Math.abs(a - b) + 0.001, a + b - 0.001);
      axis.normalize();
      pole.set(side, -0.7, -0.52);
      pole.addScaledVector(axis, -pole.dot(axis)).normalize();
      const along = (a * a + d * d - b * b) / (2 * d);
      elbow
        .copy(shoulder)
        .addScaledVector(axis, along)
        .addScaledVector(pole, Math.sqrt(Math.max(0, a * a - along * along)));
      aim(upper, elbow);
      aim(lower, goal);
      aim(hand, goal);
      if (weight < 1) for (let i = 0; i < chain.length; i++) chain[i].quaternion.slerp(neutral[i], 1 - weight);
    };
  }
  const right = arm(-1),
    left = arm(1);
  const smooth = THREE.MathUtils.smootherstep;
  return {
    body,
    pose(t: number, clod: THREE.Mesh) {
      const wind = smooth(t, 0, 0.74) - smooth(t, 0.74, 1.02);
      const follow = smooth(t, 0.81, 1.19) - smooth(t, 1.19, 2);
      const twist = -0.67 * wind + 0.64 * follow;
      const pitch = -0.105 * wind + 0.38 * follow;
      spine.quaternion.copy(rest[0]);
      spine.rotateY(twist).rotateX(pitch);
      neck.quaternion.copy(rest[1]);
      neck.rotateX(-pitch * 0.83).rotateY(-twist * 0.81);
      let i = 0;
      while (i < beats.length - 2 && t > beats[i + 1]) i++;
      const u = (i + (t - beats[i]) / (beats[i + 1] - beats[i])) / (beats.length - 1);
      throwArc.getPoint(u, clod.position);
      clod.visible = t > 0 && t < 1;
      clod.scale.setScalar(smooth(t, 0, 0.14));
      const weight = smooth(t, 0, 0.16) * (1 - smooth(t, 1.45, 2));
      right(clod.position, weight);
      left(balance.getPoint(u, target), weight);
    },
  };
}

export default function MudThrower({ phase }: { phase: MutableRefObject<number> }) {
  const { scene } = useGLTF("/world/models/peds/ch06.glb");
  const { animations } = useGLTF("/world/models/anim/idle-standard.glb");
  const rig = useMemo(() => makeRig(scene, animations[0]), [scene, animations]);
  const dirt = useRef<THREE.Mesh>(null);
  const last = useRef<number | null>(null);
  useFrame(() => {
    const t = THREE.MathUtils.clamp(phase.current, 0, 2);
    if (!dirt.current || last.current === t) return;
    rig.pose(t, dirt.current);
    last.current = t;
  });
  return (
    <group name="Market thrower">
      <primitive object={rig.body} />
      <mesh name="Held mud" ref={dirt} visible={false}>
        <icosahedronGeometry args={[0.21, 1]} />
        <meshStandardMaterial color="#88401f" roughness={0.8} flatShading />
      </mesh>
    </group>
  );
}
