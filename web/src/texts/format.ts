/** Signed number with a real minus sign: "−2", "+5", "0". */
export function signed(n: number): string {
  if (n < 0) return `\u2212${-n}`;
  return n > 0 ? `+${n}` : "0";
}

/** Points with a real minus sign: "−1", "0", "17". */
export function points(n: number): string {
  return n < 0 ? `\u2212${-n}` : String(n);
}
