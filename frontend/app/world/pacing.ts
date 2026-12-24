// Carry fractional refresh intervals forward. Reset after missed frames so a
// suspended tab can't accumulate a backlog of catch-up renders.
export function nextFrame(deadline: number, now: number, rate: number) {
  const interval = 1000 / rate;
  return (deadline === 0 || now - deadline >= interval ? now : deadline) + interval;
}

// Auto budgets the actual drawing buffer. A compact high-density phone can
// spend spare frame time on detail while a large tablet avoids a 3 MP start.
// Fixed settings always keep the player's requested ceiling.
export function autoCeiling(width: number, height: number, mobile: boolean) {
  const budget = mobile ? 1_200_000 : 4_000_000;
  const ratio = Math.sqrt(budget / Math.max(1, width * height));
  return Math.max(1, Math.min(2, Math.floor(ratio * 8) / 8));
}

// One sample per two-second window, after the initial loading grace period.
// Probe 60 Hz before spending headroom on sharpness. A dropped probe backs
// off after a single window without disabling the scene's lighting and FX.
export function resolutionGovernor(
  fps: number, initial: number, minimum: number, ceiling: number,
  screen: number, mobile: boolean, auto: boolean,
) {
  const normal = mobile ? 1.5 : 1.75;
  const top = Math.min(screen, auto ? ceiling : initial);
  const start = Math.min(top, initial, auto && fps < 60 ? normal : Infinity);
  const floor = Math.min(minimum, start);
  let slow = 0, quick = 0, rejected = Infinity, tried60 = false;
  return {
    rate: fps,
    dpr: start,
    sample(measured: number, tick: number) {
      const extra = auto && this.dpr > normal;
      const overloaded = measured < this.rate * (extra ? .9 : .72);
      slow = overloaded ? slow + 1 : 0;
      quick = measured > this.rate * .93 ? quick + 1 : 0;
      if (slow >= (extra ? 1 : 2)) {
        quick = slow = 0;
        if (this.dpr > floor) {
          rejected = this.dpr;
          this.dpr = Math.max(floor, extra ? normal : this.dpr - .25);
          return !extra;
        }
        if (this.rate > 30) {
          this.rate = 30;
          tried60 = true;
          return true;
        }
      }
      if (quick >= 3) {
        quick = 0;
        if (auto && this.rate < 60 && !tried60 && tick > 0 && tick < 19) {
          this.rate = 60;
          tried60 = true;
        } else {
          const next = Math.min(this.dpr + .25, top, this.rate < 60 ? normal : Infinity);
          if (next > this.dpr && next < rejected) this.dpr = next;
        }
      }
      return false;
    },
  };
}
