/** Opened from the home screen (E-74), not in a browser tab. */
export function installed(): boolean {
  return matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
}
