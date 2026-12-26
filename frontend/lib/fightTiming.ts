// Elapsed milliseconds from the start of the reveal to the physical contact.
// A sheet needs extra time to curl over the rock before it lands.
export function contactMs(player: number, opponent: number, outcome: "win" | "loss" | "tie") {
  if (outcome === "tie") return 300;
  const move = outcome === "win" ? player : opponent;
  return move === 1 ? 840 : move === 2 ? 520 : 500;
}
