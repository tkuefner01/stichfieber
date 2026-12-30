import type { RefObject } from "preact";
import { useEffect, useRef } from "preact/hooks";

const FOCUSABLE = "button:not([disabled]), a[href], input:not([disabled]), select, textarea, [tabindex='0']";

/**
 * What every sheet needs for the keyboard and for screen readers: the focus moves in, stays inside
 * while it is open and goes back to where it was; Escape closes. A new view from the server renders
 * the sheet again and must not move the focus, so this runs only when the sheet opens and closes.
 */
export function useDialog(sheet: RefObject<HTMLElement | null>, first: RefObject<HTMLElement | null>, onClose: () => void): void {
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    first.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return close.current();
      if (e.key !== "Tab" || !sheet.current) return;
      const all = [...sheet.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null);
      const start = all[0];
      const end = all[all.length - 1];
      if (!start || !end) return;
      const inside = sheet.current.contains(document.activeElement);
      if (!inside || document.activeElement === (e.shiftKey ? start : end)) {
        e.preventDefault();
        (e.shiftKey && inside ? end : start).focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      if (before?.isConnected) before.focus();
    };
  }, []);
}

/** The button just used is often gone in the next view: the focus then goes to the screen, not to the start of the page. */
export function useKeepFocus(): void {
  const last = useRef<Element | null>(null);
  useEffect(() => {
    const onFocus = (e: FocusEvent) => void (last.current = e.target as Element);
    document.addEventListener("focusin", onFocus);
    return () => document.removeEventListener("focusin", onFocus);
  }, []);
  useEffect(() => {
    if (!last.current || last.current.isConnected || document.activeElement !== document.body) return;
    last.current = null;
    const screen = document.querySelector<HTMLElement>("main.screen");
    if (!screen) return;
    screen.tabIndex = -1;
    screen.focus({ preventScroll: true });
  });
}
