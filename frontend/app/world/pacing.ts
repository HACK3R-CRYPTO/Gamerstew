// Carry fractional refresh intervals forward. Reset after missed frames so a
// suspended tab can't accumulate a backlog of catch-up renders.
export function nextFrame(deadline: number, now: number, rate: number) {
  const interval = 1000 / rate;
  return (deadline === 0 || now - deadline >= interval ? now : deadline) + interval;
}
