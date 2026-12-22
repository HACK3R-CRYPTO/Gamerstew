/** Extract an optional custom button label encoded as `#cta=...` from a notification URL. */
export function parseNewsUrl(raw: string | null | undefined): { href: string | null; cta: string | null } {
  if (!raw) return { href: null, cta: null };
  const idx = raw.indexOf("#cta=");
  if (idx < 0) return { href: raw, cta: null };
  const href = raw.slice(0, idx) || null;
  let cta: string | null = null;
  try {
    cta = decodeURIComponent(raw.slice(idx + 5)).trim() || null;
  } catch {
    cta = null;
  }
  return { href, cta };
}
