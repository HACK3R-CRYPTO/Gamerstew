import type { AnimationAction } from "three";

export type Gait = "Idle" | "Walk" | "Run";
export function gaitAt(speed: number, previous: Gait): Gait {
  if (speed < .12) return "Idle";
  // A little hysteresis prevents thumb jitter from repeatedly restarting a clip.
  return speed > (previous === "Run" ? 1.95 : 2.25) ? "Run" : "Walk";
}

export type Feet = { half: number; x: number; z: number };
export function stride(speed: number, previous: Gait, feet: Feet, position: {x:number;z:number},
  onStep: (running:boolean, right:boolean)=>void, idle?: AnimationAction | null,
  walk?: AnimationAction | null, run?: AnimationAction | null): Gait {
  const next = gaitAt(speed, previous);
  const active = next === "Idle" ? idle : next === "Walk" ? walk : run;
  if (next !== previous) {
    const old = previous === "Idle" ? idle : previous === "Walk" ? walk : run;
    old?.fadeOut(.13);
    active?.reset().setEffectiveWeight(1).fadeIn(.13).play();
  }
  if (active && next !== "Idle") active.timeScale = Math.max(.24, Math.min(1.6, speed / (next === "Walk" ? 1.55 : 4.46)));
  if (active && next !== "Idle") {
    const half = Math.floor(2 * active.time / active.getClip().duration);
    // Follow the clip rather than a timer. Suppress footfalls when pushing into a wall.
    if (next === previous && feet.half !== half && Math.hypot(feet.x-position.x,feet.z-position.z) > .09)
      onStep(next === "Run", half === 1);
    if (next !== previous || feet.half !== half) {
      feet.half = half;
      feet.x = position.x;
      feet.z = position.z;
    }
  }
  if (next === "Idle") {
    if (walk?.isRunning() && walk.getEffectiveWeight() < .02) walk.stop();
    if (run?.isRunning() && run.getEffectiveWeight() < .02) run.stop();
  }
  return next;
}

// Ease up over the leading foot's stride. The intersection has no raised pavement.
export function streetHeight(x: number, z: number) {
  const t = Math.max(0, Math.min(1, (Math.min(Math.abs(x), Math.abs(z)) - 4.17) / .48));
  return .16 * t * t * (3 - 2 * t);
}
