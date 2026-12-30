import { openRules, type RuleSection } from "../lib/help";
import { t } from "../texts";

export interface ToastItem {
  id: number;
  text: string;
  kind: "info" | "fehler";
  /** E-56: the part of the rules that explains this hint. */
  rule?: RuleSection;
}

export function Toasts({ items }: { items: ToastItem[] }) {
  return (
    <div class="sf-toasts" aria-live="polite">
      {items.map((item) => (
        <div key={item.id} class={item.kind === "fehler" ? "sf-toast fehler" : "sf-toast"} role={item.kind === "fehler" ? "alert" : undefined} data-testid="hinweis">
          {item.text}
          {item.rule && (
            <button type="button" class="regel-link" onClick={() => openRules(item.rule!)} data-testid="hinweis-regel">
              {t.help.seeRule}
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
