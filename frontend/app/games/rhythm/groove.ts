// Unpitched accompaniment keeps the player's taps in charge of the tune.
// Positions are sixteenths within a bar of 4/4.
const accents: Record<string, number[]> = {
  lagos: [3, 6, 9, 14],
  turca: [3, 6, 10, 15],
  elise: [3, 7, 14],
  mountain: [2, 5, 10, 13, 15],
  ode: [3, 6, 11, 14],
};

export function concertBeat(
  ctx: AudioContext, nodes: AudioScheduledSourceNode[], time: number,
  index: number, song: string, gain: number, heat: number, fever: boolean,
) {
  if (gain <= 0) return;
  const step = index % 16;
  const bar = Math.floor(index / 16);
  const drum = (from: number, to: number, peak: number, length: number, delay = 0) => {
    const t = time + delay;
    const source = ctx.createOscillator();
    const envelope = ctx.createGain();
    source.frequency.setValueAtTime(from, t);
    source.frequency.exponentialRampToValueAtTime(to, t + length * 0.55);
    envelope.gain.setValueAtTime(0, t);
    envelope.gain.linearRampToValueAtTime(peak * gain, t + 0.004);
    envelope.gain.exponentialRampToValueAtTime(0.0001, t + length);
    source.connect(envelope).connect(ctx.destination);
    source.start(t);
    source.stop(t + length);
    nodes.push(source);
  };

  if (step % 8 === 0 || (heat >= 1 && step % 4 === 0)) {
    drum(162, 52, 0.12 + heat * 0.032, 0.22);
  }
  // A woody rim doublet on two and four.
  if (step === 4 || step === 12) {
    drum(910, 640, 0.045, 0.055);
    drum(480, 370, 0.052, 0.075, 0.011);
  }
  if ((accents[song] ?? accents.turca).includes(step)) {
    const high = step < 8 !== (bar % 2 === 0);
    drum(high ? 370 : 245, high ? 218 : 132, 0.074, 0.14, 0.009);
  }
  if (fever && (step === 7 || step === 13 || step === 15)) {
    drum(220, step === 15 ? 64 : 92, 0.16, 0.2);
  }
}
