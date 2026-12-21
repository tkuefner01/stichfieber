export interface ToastItem {
  id: number;
  text: string;
  kind: "info" | "fehler";
}

export function Toasts({ items }: { items: ToastItem[] }) {
  return (
    <div class="sf-toasts" aria-live="polite">
      {items.map((item) => (
        <div key={item.id} class={item.kind === "fehler" ? "sf-toast fehler" : "sf-toast"} role="status">
          {item.text}
        </div>
      ))}
    </div>
  );
}
