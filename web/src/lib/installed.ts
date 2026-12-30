/** Opened from the home screen (E-74), not in a browser tab. */
export function installed(): boolean {
  return matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
}

export type InstallWay = "iosSafari" | "iosOther" | "android";

/** Which way leads to the home screen in this browser (E-77); null on a computer. */
export function installWay(nav: Pick<Navigator, "userAgent" | "maxTouchPoints"> = navigator): InstallWay | null {
  const ua = nav.userAgent;
  if (/Android/.test(ua)) return "android";
  // An iPad calls itself a Macintosh, but no Mac has a touch screen.
  if (!/iPhone|iPad|iPod/.test(ua) && !(/Macintosh/.test(ua) && nav.maxTouchPoints > 1)) return null;
  // Chrome, Firefox, Edge, the Google app and others name themselves; Safari has "Version/".
  return /CriOS|FxiOS|EdgiOS|GSA|OPT\/|DuckDuckGo/.test(ua) || !/Version\//.test(ua) ? "iosOther" : "iosSafari";
}
