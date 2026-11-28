/**
 * Tiny colour helpers for the isometric renderer. SVG attributes cannot use
 * `color-mix()` reliably across browsers, so faces are pre-mixed in TS.
 */
function parseHex(hex: string): [number, number, number] {
  const normalized = hex.replace('#', '');
  const value =
    normalized.length === 3
      ? normalized
          .split('')
          .map((char) => char + char)
          .join('')
      : normalized;
  return [
    Number.parseInt(value.slice(0, 2), 16),
    Number.parseInt(value.slice(2, 4), 16),
    Number.parseInt(value.slice(4, 6), 16),
  ];
}

function channel(value: number): string {
  return Math.max(0, Math.min(255, Math.round(value)))
    .toString(16)
    .padStart(2, '0');
}

/** Mix `tint` into `base` by `amount` (0 = base, 1 = tint). */
export function mixHex(base: string, tint: string, amount: number): string {
  const [br, bg, bb] = parseHex(base);
  const [tr, tg, tb] = parseHex(tint);
  const t = Math.max(0, Math.min(1, amount));
  return `#${channel(br + (tr - br) * t)}${channel(bg + (tg - bg) * t)}${channel(
    bb + (tb - bb) * t,
  )}`;
}
