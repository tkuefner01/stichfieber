import { useEffect, useState } from "preact/hooks";
import { useDesign } from "../settings/settings";
import { t } from "../texts";

export const URGENT_SECONDS = 10;

/** Countdown to an absolute deadline (ms, local clock); urgent in the last 10 s (R-15). Reduced designs show only those (E-61). */
export function Countdown({ deadline }: { deadline: number }) {
  const reduced = useDesign().reduced;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [deadline]);
  const left = Math.max(0, Math.ceil((deadline - now) / 1000));
  if (reduced && left > URGENT_SECONDS) return null;
  return (
    <span class={left <= URGENT_SECONDS ? "sf-countdown knapp" : "sf-countdown"} role="timer" aria-live="off">
      ⏱ {t.game.countdown(left)}
    </span>
  );
}
