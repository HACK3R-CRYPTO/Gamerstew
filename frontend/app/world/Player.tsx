"use client";
import { FLINCH, mudAim, traction } from "./mud";
import { clearBoom, normalAt, restrictToStreet, separateCabinets } from "./district";
import { HIT_SECONDS, impactClip } from "./impact";
import { workerLight } from "./workLight";
import { playStep } from "./audio";
import { stride, type Gait, streetHeight } from "./stride";
import { Suspense } from "react";
import Linepack from "./Linepack";
import { contactMap } from "./surfaces";

// ─── Controllable animated HUMAN character + third-person follow camera ──────
// The Mixamo player retains the baked run, idle and reaction clips.
// fieldPose layers breaker and appliance interaction over the current stride.
//
// CONTROLLER: WASD / arrows + the on-screen joystick feed worldControls.input.
// "Forward" is relative to WHERE THE CAMERA LOOKS, and the character turns
// (damped) to face the way it walks. Ground-clamped, kept inside the street.
//
// CAMERA: YOU control the angle. OrbitControls (in Scene.tsx) owns rotation/zoom
// via drag; this file only keeps the orbit TARGET glued to the character and
// translates the camera by the same delta each frame, so your chosen angle is
// preserved while the camera follows you. The camera never rotates on its own.

import { quality } from "./quality";
import { useEffect, useMemo, useRef } from "react";
import { addAfterEffect, useFrame, useThree } from "@react-three/fiber";
import { useGLTF, useAnimations } from "@react-three/drei";
import * as THREE from "three";
import { DEVICES, hands, live, STATION } from "./game";
import { timing, POWER_POINTS, ENTRY_X, ENTRY_Z, crossingClock, restoreRound } from "./restore";
import { fieldPose, flipDuration } from "./fieldPose";
import { useAppStore } from "./appStore";
import { worldControls, cameraMode } from "./controls";
import { resolveObstacles } from "./obstacles";

const CHAR_URL = "/world/models/player.glb"; // Mixamo realistic character (ch12)
const IDLE_URL = "/world/models/anim/idle.glb";
const WALK_URL = "/world/models/anim/walk.glb";
const RUN_URL = "/world/models/anim/run.glb";
const HIT_URL = "/world/models/anim/hit.glb"; // knocked by a car
const SHOCK_URL = "/world/models/anim/shock.glb"; // electrocuted on a bad flip
const SHOCK_SECONDS = .75;
const PLAYER_SCALE = 1.0; // Mixamo character is ~1.8 m, origin at the feet
// The Mixamo rig faces local +Z; the controller rotates local +Z to travel
// direction (rot.y = atan2(move.x, move.z) + offset), so offset 0 faces travel.
const MODEL_FACE_OFFSET = 0;
const MOVE_SPEED = 3.5; // m/s — a controlled jog
// Movement weight: ease velocity in/out instead of snapping to top speed so
// starts, stops and turns feel grounded (not "swishy"). Higher = snappier.
const ACCEL = 11; // how fast you reach top speed
const DECEL = 14; // how fast you coast to a stop when you let go
const LEAN_MAX = 0.17; // radians of forward body lean at full speed
const HALF_LENGTH = 54; // keep the player on the modelled stretch of street
// Keep the player on the road + curb (where the devices/transformers sit). This
// stops short of the sidewalk clutter (generators ±6, signboards ±6.7, peds ±6.4),
// so that clutter needs no colliders — only the vehicles on the road do.
const HALF_WIDTH = 5.6;
const PLAYER_RADIUS = 0.42; // body half-width for obstacle resolution

const TARGET_Y = 1.1; // orbit target height (roughly the character's chest)
const UP = new THREE.Vector3(0, 1, 0);

function shortestAngle(from: number, to: number) {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

// Hold the final frame of the mixer action until recovery takes over.
function configureReaction(action: THREE.AnimationAction) {
  action.setLoop(THREE.LoopOnce, 1);
  action.clampWhenFinished = true;
}

export default function Player() {
  const reducedMotion = useMemo(() => window.matchMedia("(prefers-reduced-motion: reduce)"), []);
  const group = useRef<THREE.Group>(null);
  const heading = useRef(0); // character facing (radians)
  const wasDriving = useRef(false); // true on the frame we hop out of a vehicle
  const feet = useRef({ half: 0, x: 0, z: 0 });
  const gait = useRef<Gait>("Idle");
  const enteredRound = useRef(-1);
  const didInitCam = useRef(false);
  const wasMobileRig = useRef(false);
  const chase = useRef(new THREE.Vector3());

  const camForward = useRef(new THREE.Vector3()); // the direction the stick's "up" means
  const camLive = useRef(new THREE.Vector3());    // where the camera is looking this frame
  const held = useRef({ on: false, ang: 0 });      // the stick push the directions were fixed for
  const camRight = useRef(new THREE.Vector3());
  const move = useRef(new THREE.Vector3());
  const vel = useRef(new THREE.Vector3()); // smoothed world velocity (weight)
  const desiredVel = useRef(new THREE.Vector3());
  const smoothTarget = useRef(new THREE.Vector3(0, TARGET_Y, 0));
  const leanRef = useRef<THREE.Group>(null); // inner group: body lean + shock roll
  const leanX = useRef(0);

  const { scene } = useGLTF(CHAR_URL);
  const idleG = useGLTF(IDLE_URL);
  const walkG = useGLTF(WALK_URL);
  const runG = useGLTF(RUN_URL);
  const hitG = useGLTF(HIT_URL);
  const shockG = useGLTF(SHOCK_URL);
  // Mixamo clips come in separate "Without Skin" glbs (one "mixamo.com" clip
  // each). The character's bones carry a different prefix than the clips
  // (e.g. "mixamorig4:" vs "mixamorig:"), so rewrite each track to the
  // character's prefix before binding, then rename Idle/Walk/Run.
  const clips = useMemo(() => {
    let charPrefix = "";
    scene.traverse((o) => {
      if (!charPrefix && o.name.includes(":Hips")) charPrefix = o.name.split(":")[0];
    });
    // Flatten the Hips root: zero its X/Z translation (the sideways/forward
    // drift our code or the loop fights with → vibration + skip) but KEEP the
    // Y bob so the body still breathes/bounces, not a frozen mannequin.
    const build = (g: { animations: THREE.AnimationClip[] }, name: string) => {
      if (!g.animations[0]) return new THREE.AnimationClip(name, 0.1, []);
      const c = g.animations[0].clone();
      for (const tr of c.tracks) {
        const colon = tr.name.indexOf(":");
        if (charPrefix && colon >= 0) tr.name = charPrefix + tr.name.slice(colon);
        if (/Hips\.position$/i.test(tr.name)) {
          const v = tr.values as unknown as Float32Array | number[];
          for (let i = 0; i + 2 < v.length; i += 3) {
            v[i] = 0; // x
            v[i + 2] = 0; // z
          }
        }
      }
      c.name = name;
      return c;
    };
    // Hit/Shock are one-shot full-body REACTIONS; same flatten (stay on the
    // spot, keep the Y so the stagger/fall reads) so they don't slide the hero
    // off his ground ring.
    const idle = build(idleG, "Idle");
    return [
      idle,
      build(walkG, "Walk"),
      build(runG, "Run"),
      impactClip(build(hitG, "Hit"), idle),
      build(shockG, "Shock"),
    ];
  }, [scene, idleG, walkG, runG, hitG, shockG]);
  const { actions } = useAnimations(clips, group);
  const camera = useThree((s) => s.camera);
  // ── A phone is tall, not wide ──────────────────────────────────────────
  // The field of view is measured top to bottom. On a tall screen the same
  // number leaves a narrow slice from side to side: at 55 the street was a
  // 30 degree keyhole. A tall screen gets a wider lens, so the player sees the
  // road and both kerbs, and the camera sits closer and lower behind them.
  const size = useThree((s) => s.size);
  const tall = size.width / Math.max(1, size.height) < 0.8;
  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera;
    if (!cam.isPerspectiveCamera) return;
    cam.fov = tall ? 70 : 55; cam.updateProjectionMatrix();
  }, [camera, tall]);
  const tallRef = useRef(tall); tallRef.current = tall;
  const touch = useMemo(() => typeof window !== "undefined" && (("ontouchstart" in window) || (navigator.maxTouchPoints ?? 0) > 0), []);
  const controls = useThree((s) => s.controls) as unknown as
    | { target: THREE.Vector3; update: () => void }
    | null;

  // Only shorten the rendered boom. Return the requested camera position
  // before OrbitControls handles the next wheel, drag or damping update.
  const requestedPosition = useRef(new THREE.Vector3());
  const clipped = useRef(false);
  useEffect(() => addAfterEffect(() => {
    if (clipped.current) camera.position.copy(requestedPosition.current);
    clipped.current = false;
  }), [camera]);

  // Resolve the idle/run clip keys once (FBX prefixes them "Human Armature|…").
  const idleKey = useRef<string | undefined>(undefined);
  const runKey = useRef<string | undefined>(undefined);
  const gesturing = useRef(false);
  const pose = useMemo(() => fieldPose(scene), [scene]);
  const flipTime = useRef(flipDuration);
  const reach = useRef(0);
  const target = useRef({ x: 0, z: 0 });
  const load = useRef({ index: -1, lift: 0, release: 0, docking: false });
  useFrame(() => pose?.restore(), -1);
  useEffect(() => () => pose?.restore(), [pose]);
  // One-shot hit/shock reaction clips (car knock-down, electrocution).
  const hitKey = useRef<string | undefined>(undefined);
  const shockKey = useRef<string | undefined>(undefined);
  const reacting = useRef(false);
  const reactKind = useRef<"hit" | "shock">("hit");
  const reactTime = useRef(0);
  const slide = useRef({ fromX:0, fromZ:0, toX:0, toZ:0, fromYaw:0, turn:0 });
  const shadow = useRef<THREE.Mesh>(null);
  // Electric-shock reaction on a mistimed tap.
  const mats = useRef<THREE.MeshStandardMaterial[]>([]);
  const zapT = useRef(0);
  const invulnGlow = useRef(false); // cyan shield glow is currently applied

  // Keep the Mixamo character's own textures; just enable shadows, stop wrong
  // frustum-culling of the skinned mesh, and add a warm rim so the hero pops.
  useEffect(() => {
    mats.current = [];
    scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh && !(mesh as unknown as THREE.SkinnedMesh).isSkinnedMesh) return;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false; // animated bounds can cull a skinned mesh wrongly
      const std = mesh.material as THREE.MeshStandardMaterial;
      if (std && std.isMaterial) {
        mats.current.push(std);
        // Warm fresnel rim on the standard shader (guarded; a no-op if the
        // material isn't the standard type, so the textures stay intact).
        workerLight(std);
      }
    });
  }, [scene]);

  useEffect(() => {
    const keys = Object.keys(actions);
    idleKey.current = keys.find((k) => /idle/i.test(k));
    // Prefer Run for the hustle; fall back to Walk if a model lacks it.
    runKey.current = keys.find((k) => /run/i.test(k)) ?? keys.find((k) => /walk/i.test(k));
    // Reaction clips play once and hold the last frame until we fade them out.
    hitKey.current = keys.find((k) => /^hit$/i.test(k)) ?? keys.find((k) => /hit/i.test(k));
    shockKey.current = keys.find((k) => /shock/i.test(k));
    for (const k of [hitKey.current, shockKey.current]) {
      const a = k ? actions[k] : undefined;
      if (a) configureReaction(a);
    }
    const idle = idleKey.current ? actions[idleKey.current] : undefined;
    idle?.reset().play();
    return () => {
      Object.values(actions).forEach((a) => a?.stop());
    };
  }, [actions]);

  useFrame((state, rawDt) => {
    if (reducedMotion.matches) worldControls.shake = 0;
    const dt = Math.min(rawDt, 0.1);
    const g = group.current;
    if (!g) return;

    if (useAppStore.getState().mode === "restore" && enteredRound.current !== restoreRound) {
      enteredRound.current = restoreRound;
      g.position.set(ENTRY_X, 0, ENTRY_Z);
      vel.current.set(0, 0, 0);
      heading.current = g.rotation.y = -Math.PI / 2;
      didInitCam.current = false;
      reacting.current = gesturing.current = false;
      reach.current = zapT.current = 0;
      flipTime.current = flipDuration;
      gait.current = "Idle";
      for (const action of Object.values(actions)) action?.stop();
      actions.Idle?.reset().play();
    }
    const applyMobileRig = (dist: number) => {
      // Seamless handoff when entering mobileRig (e.g. leaving lobby) so camera never snaps
      if (!wasMobileRig.current && didInitCam.current) {
        const dx = camera.position.x - smoothTarget.current.x;
        const dy = camera.position.y - smoothTarget.current.y;
        const dz = camera.position.z - smoothTarget.current.z;
        const r = Math.hypot(dx, dy, dz);
        if (r > 0.5) {
          const y0 = Math.atan2(dx, dz);
          const p0 = THREE.MathUtils.clamp(Math.asin(THREE.MathUtils.clamp(dy / r, -0.98, 0.98)), 0.16, 1.12);
          worldControls.camYaw = y0;
          worldControls.camTargetYaw = y0;
          worldControls.camPitch = p0;
          worldControls.camTargetPitch = p0;
        }
      }
      wasMobileRig.current = true;
      if (worldControls.camRecenter) {
        worldControls.camRecenter = false;
        const behind = worldControls.playerYaw + Math.PI;
        worldControls.camTargetYaw = worldControls.camYaw + shortestAngle(worldControls.camYaw, behind);
        worldControls.camTargetPitch = 0.42;
      }
      const damp = 1 - Math.exp(-18 * dt);
      worldControls.camYaw += (worldControls.camTargetYaw - worldControls.camYaw) * damp;
      worldControls.camPitch += (worldControls.camTargetPitch - worldControls.camPitch) * damp;
      const cosP = Math.cos(worldControls.camPitch);
      const dirX = Math.sin(worldControls.camYaw) * cosP;
      const dirY = Math.sin(worldControls.camPitch);
      const dirZ = Math.cos(worldControls.camYaw) * cosP;
      const d=clearBoom(smoothTarget.current.x,smoothTarget.current.z,dirX,dirZ,dist);
      camera.position.set(
        smoothTarget.current.x + dirX * d,
        smoothTarget.current.y + dirY * d,
        smoothTarget.current.z + dirZ * d,
      );
      camera.lookAt(smoothTarget.current);
    };
    if (!worldControls.mobileRig) wasMobileRig.current = false;

    // Driving a vehicle: hide + freeze the character (the DriveableKeke owns the
    // camera focus). On the frame we hop out, pop back in at the vehicle-side
    // spot the keke wrote to playerPos.
    if (worldControls.driving) {
      if (g.visible) g.visible = false;
      wasDriving.current = true;
      // Keep the camera following the keke (it writes its position to playerPos),
      // preserving the user's orbit angle + zoom — same follow as on foot.
      const tx = worldControls.playerPos.x;
      const tz = worldControls.playerPos.z;
      const prevX = smoothTarget.current.x;
      const prevZ = smoothTarget.current.z;
      const k = 1 - Math.exp(-10 * dt);
      smoothTarget.current.x += (tx - smoothTarget.current.x) * k;
      smoothTarget.current.z += (tz - smoothTarget.current.z) * k;
      smoothTarget.current.y = TARGET_Y;
      if (worldControls.mobileRig) {
        applyMobileRig(tallRef.current ? 8.2 : 9.4);
      } else {
        camera.position.x += smoothTarget.current.x - prevX;
        camera.position.z += smoothTarget.current.z - prevZ;
        if (controls) {
          controls.target.copy(smoothTarget.current);
          controls.update();
        }
      }
      if (worldControls.shake > 0.002) {
        const s = worldControls.shake;
        camera.position.x += (Math.random() - 0.5) * 2 * s;
        camera.position.y += (Math.random() - 0.5) * 2 * s;
        camera.position.z += (Math.random() - 0.5) * 2 * s;
        worldControls.shake *= Math.exp(-9 * dt);
        if (worldControls.shake < 0.002) worldControls.shake = 0;
      }
      return;
    }
    if (wasDriving.current) {
      wasDriving.current = false;
      g.visible = true;
      g.position.set(worldControls.playerPos.x, 0, worldControls.playerPos.z);
      vel.current.set(0, 0, 0);
    }

    // CAMERA-RELATIVE movement: forward (W / stick up) is away from the camera,
    // using the live camera azimuth, so it always matches whatever angle you orbit to.
    camera.getWorldDirection(camLive.current);
    camLive.current.y = 0;
    camLive.current.normalize();
    if (!worldControls.mobileRig) worldControls.camYaw = Math.atan2(-camLive.current.x, -camLive.current.z);
    // ── One thumb is enough ───────────────────────────────────────────────────
    // On a phone the camera comes round behind the player by itself (see the
    // follow, further down), so no second hand is needed to look around. For that
    // to work the stick must not be read against a camera that is turning: push
    // "down" to run back, the camera swings behind you, and "down" would then mean
    // the opposite way and send you back again, for ever. So on a phone the
    // stick's directions are FIXED from the moment it is pushed: they are taken
    // from where the camera was then, and stay until the thumb lets go, changes
    // direction clearly, or the player turns the view by hand.
    const sx0 = worldControls.input.x, sz0 = worldControls.input.z;
    const pushed = sx0 * sx0 + sz0 * sz0 > 0.0025;
    const byHand = performance.now() - worldControls.lookedAt < 500;
    const ang = Math.atan2(sx0, -sz0);
    let turned = ang - held.current.ang; if (turned > Math.PI) turned -= 2 * Math.PI; if (turned < -Math.PI) turned += 2 * Math.PI;
    // (with the camera left to the player, there is nothing turning by itself: the stick is read against the live view)
    const follow = touch && cameraMode() === "follow";
    if (!follow || !pushed || byHand || !held.current.on || Math.abs(turned) > 0.6) {
      camForward.current.copy(camLive.current);
      held.current.on = pushed; held.current.ang = ang;
    }
    camRight.current.crossVectors(camForward.current, UP).normalize();

    // Traffic-hit stun: frozen for a beat (no input) after a vehicle clips you.
    if (worldControls.stun > 0) worldControls.stun = Math.max(0, worldControls.stun - dt);
    const stunned = worldControls.stun > 0;

    const { x, z } = worldControls.input;
    move.current.set(0, 0, 0);
    move.current.addScaledVector(camForward.current, -z); // stick up / W => forward
    move.current.addScaledVector(camRight.current, x);
    if (stunned) move.current.set(0, 0, 0);

    const hasInput = move.current.lengthSq() > 0.0004;
    move.current.clampLength(0, 1);

    // Ease the velocity toward the target (accelerate under input, coast to a
    // stop with friction when you let go) so motion has weight, then move.
    const grip=hasInput && useAppStore.getState().mode==="restore"
      ? traction(g.position.x,g.position.z,worldControls.invuln) : 1;
    desiredVel.current.copy(move.current).multiplyScalar(hasInput ? MOVE_SPEED * worldControls.speedMul * grip : 0);
    vel.current.lerp(desiredVel.current, 1 - Math.exp(-(hasInput ? ACCEL : DECEL) * dt));
    // The arms work independently of locomotion. Only reactions lock input.
    if (reacting.current || worldControls.react) vel.current.set(0, 0, 0);
    // local development only: a test can place the player (window.__warp = [x, z, yaw])
    if (process.env.NODE_ENV === "development") { const w = (window as unknown as { __warp?: number[] | null }).__warp; if (w) { g.position.x = w[0]; g.position.z = w[1]; heading.current = w[2] ?? 0; g.rotation.y = heading.current; vel.current.set(0, 0, 0); } }
    const speed = vel.current.length();
    worldControls.playerSpeed = speed;
    worldControls.playerYaw = g.rotation.y;
    if (speed < 0.03) vel.current.set(0, 0, 0);

    if (speed > 0.001) {
      const previousX=g.position.x;
      g.position.addScaledVector(vel.current, dt);
      if (useAppStore.getState().mode === "restore") {
        restrictToStreet(g.position,previousX);
        separateCabinets(g.position,previousX,POWER_POINTS);
      } else {
        const [rx,rz]=resolveObstacles(g.position.x,g.position.z,PLAYER_RADIUS);
        g.position.x=THREE.MathUtils.clamp(rx,-HALF_WIDTH,HALF_WIDTH);
        g.position.z=THREE.MathUtils.clamp(rz,-HALF_LENGTH,HALF_LENGTH);
      }
      // Face the way you're actually moving (keeps facing through the coast-out).
      if (speed > 0.25) {
        const targetHeading = Math.atan2(vel.current.x, vel.current.z) + MODEL_FACE_OFFSET;
        heading.current += shortestAngle(heading.current, targetHeading) * Math.min(1, dt * 14);
        g.rotation.y = heading.current;
      }
    }
    g.position.y = streetHeight(g.position.x, g.position.z);
    worldControls.playerPos.copy(g.position); // share with the gameplay director



    // Forward body lean proportional to speed — gives the run weight.
    const targetLean = Math.min(1, speed / MOVE_SPEED) * LEAN_MAX;
    leanX.current += (targetLean - leanX.current) * Math.min(1, dt * 9);
    const recoil=(crossingClock.seconds-mudAim.hitAt)/FLINCH;
    const splattered=useAppStore.getState().mode==="restore" && recoil>=0 && recoil<1;
    if (leanRef.current) leanRef.current.rotation.x = leanX.current -
      (splattered && !reducedMotion.matches ? .23*Math.sin(Math.PI*Math.sqrt(recoil)) : 0);

    const idle = idleKey.current ? actions[idleKey.current] : undefined;
    const run = runKey.current ? actions[runKey.current] : undefined;
    const hit = hitKey.current ? actions[hitKey.current] : undefined;
    const shock = shockKey.current ? actions[shockKey.current] : undefined;
    // ── Hit/Shock reaction: knocked by a car, or electrocuted on a bad flip.
    //    Plays solo over locomotion (and over any gesture), holds you in place
    //    for its window, then crossfades back to idle/run. ───────────────────
    if (reacting.current) reactTime.current += dt;
    if (worldControls.react) {
      const kind = worldControls.react;
      worldControls.react = "";
      const act = kind === "hit" ? hit : shock;
      if (act) {
        reacting.current = true;
        reactKind.current = kind;
        reactTime.current = 0;
        worldControls.stun = Math.max(worldControls.stun, kind === "hit" ? HIT_SECONDS : SHOCK_SECONDS);
        if (kind === "hit") {
          const end = worldControls.respawn ?? g.position;
          const drift = slide.current;
          drift.fromX = g.position.x;
          drift.fromZ = g.position.z;
          drift.toX = end.x;
          drift.toZ = end.z;
          drift.fromYaw = heading.current;
          // The baked fall is to local -X. Turn side-on so the torso lands
          // lengthwise along the pavement, away from the passing wheels.
          drift.turn = shortestAngle(drift.fromYaw, Math.sign(end.x) * Math.PI / 2);
          worldControls.respawn = null;
        }
        gesturing.current = false;
        idle?.fadeOut(0.06);
        run?.fadeOut(0.06);
        actions.Walk?.fadeOut(0.06);
        reach.current = 0;
        worldControls.gesture = false;
        (kind === "hit" ? shock : hit)?.fadeOut(0.06);
        act.reset();
        act.setEffectiveWeight(1).setEffectiveTimeScale(kind === "hit" ? 1 : 1.2).fadeIn(0.05).play();
      }
    }
    const falling = reacting.current && reactKind.current === "hit";
    if (falling) {
      const t = reactTime.current;
      const drift = slide.current;
      const lateral = 1 - Math.pow(1 - Math.min(1, t/.46), 2);
      const forward = THREE.MathUtils.smoothstep(t,.02,.54);
      g.position.x = THREE.MathUtils.lerp(drift.fromX, drift.toX, lateral);
      g.position.z = THREE.MathUtils.lerp(drift.fromZ, drift.toZ, forward);
      g.position.y = streetHeight(g.position.x, g.position.z);
      heading.current = drift.fromYaw + drift.turn * THREE.MathUtils.smoothstep(t,0,.27);
      g.rotation.y = heading.current;
      worldControls.playerPos.copy(g.position);
      worldControls.playerYaw = heading.current;
    }
    if (shadow.current) {
      const down = falling ? THREE.MathUtils.smoothstep(reactTime.current,.12,.48)
        * (1-THREE.MathUtils.smoothstep(reactTime.current,1.02,1.52)) : 0;
      shadow.current.scale.x = 1 + down * .86;
    }
    if (reacting.current && reactTime.current >= (falling ? HIT_SECONDS : SHOCK_SECONDS)) {
      reacting.current = false;
      (reactKind.current === "hit" ? hit : shock)?.fadeOut(0.25);
      idle?.reset().setEffectiveWeight(1).fadeIn(0.2).play();
      gait.current = "Idle";
    }

    // Face the box as the timing meter arms. Keep a fast player's stride
    // under the gesture so a success never costs time in the speedrun.
    const mode = useAppStore.getState().mode;
    if (mode !== "restore" || reacting.current) {
      worldControls.gesture = false;
      reach.current = 0;
      gesturing.current = false;
      flipTime.current = flipDuration;
    } else {
      if (worldControls.gesture) {
        worldControls.gesture = false;
        flipTime.current = 0;
        target.current.x = worldControls.gestureFace.x;
        target.current.z = worldControls.gestureFace.z;
      } else flipTime.current = Math.min(flipDuration, flipTime.current + dt);
      gesturing.current = flipTime.current < flipDuration;
      const idx = timing.activeIdx;
      const preparing = !gesturing.current && idx !== null && speed < 1;
      if (preparing && idx !== null) {
        target.current.x = POWER_POINTS[idx][0];
        target.current.z = POWER_POINTS[idx][1];
      }
      if (preparing || gesturing.current) {
        const {nx,nz}=normalAt(target.current.x,target.current.z);
        const dx = target.current.x + nx*.55 - g.position.x;
        const dz = target.current.z + nz*.55 - g.position.z;
        if (dx*dx + dz*dz > .01) {
          heading.current += shortestAngle(heading.current, Math.atan2(dx, dz)) * (1 - Math.exp(-dt*25));
          g.rotation.y = heading.current;
        }
      }
      reach.current = gesturing.current
        ? Math.min(1, reach.current + dt*10, 1 - THREE.MathUtils.smoothstep(flipTime.current, .36, flipDuration))
        : THREE.MathUtils.damp(reach.current, preparing ? .82 : 0, 17, dt);
      if (reach.current > .005) pose?.flip(g, target.current.x, target.current.z, flipTime.current === flipDuration ? 0 : flipTime.current, reach.current);
    }

    // Charge Rush has separate pickup, supported carry and socket release beats.
    const cargo = load.current;
    if (mode !== "charge" || reacting.current) cargo.index = -1;
    else {
      if (hands.idx >= 0 && (cargo.index !== hands.idx || cargo.release > 0)) {
        cargo.index = hands.idx;
        cargo.lift = cargo.release = 0;
        cargo.docking = false;
      }
      if (cargo.index >= 0) {
        if (hands.idx >= 0) cargo.lift = Math.min(1, cargo.lift + dt/.25);
        else {
          if (!cargo.release) cargo.docking = live[cargo.index].where === "socket";
          cargo.release = Math.min(1, cargo.release + dt/.36);
          if (cargo.docking && speed < 1) {
            heading.current += shortestAngle(heading.current, Math.atan2(STATION[0] - g.position.x, STATION[1] - g.position.z)) * (1 - Math.exp(-dt*16));
            g.rotation.y = heading.current;
          }
        }
        const weight = THREE.MathUtils.smoothstep(cargo.lift, 0, .35) * (1 - THREE.MathUtils.smoothstep(cargo.release, .45, 1));
        const step = Math.sin(state.clock.elapsedTime*11) * .025 * Math.min(1, speed/2);
        pose?.carry(g, DEVICES[cargo.index].id, weight, THREE.MathUtils.smoothstep(cargo.lift, .12, 1), THREE.MathUtils.smoothstep(cargo.release, 0, .72), step);
        if (cargo.release === 1) cargo.index = -1;
      }
    }
    worldControls.playerYaw = g.rotation.y;

    if (!reacting.current) gait.current = stride(speed, gait.current, feet.current, g.position, playStep, idle, actions.Walk, run);

    // ── Electric SHOCK on a mistimed tap: a recoil roll + blue flicker glow ──
    if (worldControls.zap) {
      worldControls.zap = false;
      zapT.current = 0.34; // sharp, quick flinch (not a long freeze)
    }
    const lean = leanRef.current;
    if (zapT.current > 0 && lean) {
      zapT.current = Math.max(0, zapT.current - dt);
      const k = zapT.current / 0.34; // 1 → 0
      const flick = reducedMotion.matches ? .4 : .55 + .35 * Math.sin(k * 14);
      for (const m of mats.current) {
        m.emissive.setRGB(0.25 * k, 0.55 * k, 1.0 * k);
        m.emissiveIntensity = 2.0 * k * flick;
      }
      lean.rotation.z = reducedMotion.matches ? 0 : Math.sin(k*13) * .12 * k;
    } else if (lean && lean.rotation.z !== 0) {
      lean.rotation.z += (0 - lean.rotation.z) * Math.min(1, dt * 14);
      if (Math.abs(lean.rotation.z) < 0.002) {
        lean.rotation.z = 0;
        for (const m of mats.current) {
          m.emissive.setRGB(0, 0, 0);
          m.emissiveIntensity = 1;
        }
      }
    }

    // During recovery keep the silhouette solid. A gentle cyan rim fades
    // with the traffic grace period, without hiding the fall or the get-up.
    const inv = worldControls.invuln;
    if (inv > 0 && zapT.current <= 0) {
      const pulse = reducedMotion.matches ? 0 : .04*Math.sin(inv*6);
      for (const m of mats.current) {
        m.emissive.setRGB(0.1, 0.7, 1.0); // cyan shield
        m.emissiveIntensity = (.16 + pulse) * THREE.MathUtils.smoothstep(inv,0,.5);
      }
      invulnGlow.current = true;
    } else if (invulnGlow.current && zapT.current <= 0) {
      for (const m of mats.current) {
        m.emissive.setRGB(0, 0, 0);
        m.emissiveIntensity = 1;
      }
      invulnGlow.current = false;
    }

    // ── Dev cinematic camera: when a trailer-capture script sets __cineActive,
    // it drives the camera itself — skip the follow so it isn't overridden. ──
    const cineActive =
      process.env.NODE_ENV !== "production" &&
      (window as unknown as { __cineActive?: boolean }).__cineActive === true;
    if (cineActive) return;

    // ── Follow: keep the orbit target on the player, preserving your angle ──
    const tx = g.position.x;
    const tz = g.position.z;
    if (!didInitCam.current) {
      smoothTarget.current.set(tx, TARGET_Y, tz);
      worldControls.camYaw = 0;
      worldControls.camTargetYaw = 0;
      worldControls.camPitch = 0.44;
      worldControls.camTargetPitch = 0.44;
      // behind and above the player, looking up the street; closer on a tall phone so the character is not a speck
      if (tallRef.current) camera.position.set(tx, TARGET_Y + 3.4, tz + 6.6); else camera.position.set(tx, TARGET_Y + 5.5, tz + 10);
      if (controls) controls.target.copy(smoothTarget.current);
      didInitCam.current = true;
    }
    const prevX = smoothTarget.current.x;
    const prevZ = smoothTarget.current.z;
    const k = 1 - Math.exp(-12 * dt);
    smoothTarget.current.x += (tx - smoothTarget.current.x) * k;
    smoothTarget.current.z += (tz - smoothTarget.current.z) * k;
    smoothTarget.current.y = TARGET_Y;
    const handling = reach.current > .005 || (cargo.docking && cargo.index >= 0);
    const canFollow = !handling && follow && hasInput && !worldControls.orbiting && !gesturing.current && !reacting.current && performance.now() - worldControls.lookedAt > 4500;
    if (worldControls.mobileRig) {
      // Optional auto-follow (only if player opted into "follow" mode in Settings)
      if (canFollow) {
        const behind = heading.current + Math.PI;
        const off = shortestAngle(worldControls.camTargetYaw, behind);
        if (Math.abs(off) > 0.08) {
          const step = Math.sign(off) * Math.min(Math.abs(off), (0.5 + 1.1 * Math.min(1, Math.abs(off) / 1.8)) * dt);
          worldControls.camTargetYaw += step;
        }
      }
      applyMobileRig(tallRef.current ? 6.45 : 8.5);
    } else {
      // Shift the camera by the same delta the target moved, so the user's orbit
      // offset (angle + zoom) is kept while the view follows the character.
      camera.position.x += smoothTarget.current.x - prevX;
      camera.position.z += smoothTarget.current.z - prevZ;
      // ── Optional auto-follow (only when player opted into "follow" mode) ─────
      // Never runs while the player is actively dragging OrbitControls (`orbiting`),
      // and waits 4.5s after they finish rotating so the camera never snaps back
      // or fights their thumb/mouse.
      if (canFollow) {
        const off = Math.atan2(camLive.current.z * move.current.x - camLive.current.x * move.current.z, camLive.current.x * move.current.x + camLive.current.z * move.current.z);
        if (Math.abs(off) > 0.08) {
          const step = Math.sign(off) * Math.min(Math.abs(off), (0.5 + 1.1 * Math.min(1, Math.abs(off) / 1.8)) * dt);
          chase.current.set(camera.position.x - smoothTarget.current.x, 0, camera.position.z - smoothTarget.current.z).applyAxisAngle(UP, step);
          camera.position.x = smoothTarget.current.x + chase.current.x;
          camera.position.z = smoothTarget.current.z + chase.current.z;
        }
      }
      if (controls) {
        controls.target.copy(smoothTarget.current);
        controls.update();
      }
    }

    if (!worldControls.mobileRig && controls) {
      const focus = controls.target;
      const radius = camera.position.distanceTo(focus);
      if (radius > .85) {
        const dx = (camera.position.x-focus.x)/radius;
        const dz = (camera.position.z-focus.z)/radius;
        const safe = clearBoom(focus.x,focus.z,dx,dz,radius);
        if (safe < radius) {
          requestedPosition.current.copy(camera.position);
          clipped.current = true;
          camera.position.lerp(focus,1-safe/radius);
        }
      }
    }

    // Camera punch: a quick jitter on big hits / the blackout, decayed each frame.
    // Applied AFTER controls.update() so it rides on top and self-clears next frame.
    if (worldControls.shake > 0.002) {
      const s = worldControls.shake;
      camera.position.x += (Math.random() - 0.5) * 2 * s;
      camera.position.y += (Math.random() - 0.5) * 2 * s;
      camera.position.z += (Math.random() - 0.5) * 2 * s;
      worldControls.shake *= Math.exp(-9 * dt);
      if (worldControls.shake < 0.002) worldControls.shake = 0;
    }
  });


  return (
    <group ref={group} scale={PLAYER_SCALE} position={[0, 0, 0]}>
      {/* Inner group leans the body (forward lean while running, roll on a shock)
          pivoting at the feet, while the outer group owns heading + the ground ring. */}
      <group ref={leanRef}>
        <primitive object={scene} />
        <Suspense fallback={null}><Linepack rig={scene} /></Suspense>
      </group>
      {/* Hero light: desktop only (mobile relies on hemisphere/ambient + ground ring
          so street meshes don't run extra per-fragment point-light shading). */}
      {quality().propLights && <pointLight position={[0, 1.9, 0.5]} color="#ffe0a8" intensity={6} distance={6.5} decay={2} />}
      {quality().propLights && <pointLight position={[0.3, 1.2, -0.6]} color="#bcd0ff" intensity={2} distance={4} decay={2} />}
      {/* Soft contact shadow also works on phones without a shadow pass. */}
      <mesh ref={shadow} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.045, 0]}>
        <planeGeometry args={[1.36, 1.1]} />
        <meshBasicMaterial map={contactMap()} transparent depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  );
}

useGLTF.preload(CHAR_URL);
useGLTF.preload(IDLE_URL);
useGLTF.preload(WALK_URL);
useGLTF.preload(RUN_URL);
useGLTF.preload(HIT_URL);
useGLTF.preload(SHOCK_URL);
