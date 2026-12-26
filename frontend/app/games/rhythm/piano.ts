// A felt hammer excites paired strings and shorter-lived, slightly stretched
// overtones. Each row gives frequency ratio, relative level and decay time.
const strings = [
  [1, 0.52, 0.55],
  [1.002, 0.29, 0.49],
  [2.001, 0.38, 0.33],
  [3.004, 0.19, 0.19],
  [4.012, 0.12, 0.12],
  [6.043, 0.08, 0.045],
  [8.09, 0.04, 0.022],
];

export function strikeKey(ctx: BaseAudioContext, pitch: number, level: number, held: boolean) {
  if (level <= 0) return null;
  const now = ctx.currentTime;
  const duration = held ? 3 : 1.15;
  // A separate damper leaves the string envelopes intact on early release.
  const damper = ctx.createGain();
  damper.connect(ctx.destination);
  const voices = strings.map(([ratio, amplitude, decay]) => {
    const string = ctx.createOscillator();
    const env = ctx.createGain();
    string.frequency.value = pitch * ratio;
    env.gain.setValueAtTime(0, now);
    env.gain.linearRampToValueAtTime(amplitude * level, now + 0.004);
    env.gain.setTargetAtTime(0, now + 0.004, decay);
    string.connect(env).connect(damper);
    string.start(now);
    string.stop(now + duration);
    return string;
  });
  let released = false;
  function release(time: number) {
    if (released) return;
    released = true;
    damper.gain.setTargetAtTime(0, time, held ? 0.035 : 0.055);
    for (const voice of voices) voice.stop(time + 0.26);
  }
  if (!held) release(now + 0.65);
  return { stop: () => release(ctx.currentTime) };
}
