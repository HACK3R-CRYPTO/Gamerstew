// ─── Seasonal brand logo ─────────────────────────────────────────────────────
// Shows the festive Santa-cap logo throughout December (month === 11) and
// automatically reverts to the regular GameArena logo on January 1.

export function isDecemberSeason(date: Date = new Date()): boolean {
  return date.getMonth() === 11;
}

export function getBrandLogoSrc(date: Date = new Date()): string {
  return isDecemberSeason(date) ? "/logo-full-december.png" : "/logo-full.png";
}

