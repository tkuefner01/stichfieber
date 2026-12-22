import type { ComponentChildren } from "preact";

interface ButtonProps {
  children: ComponentChildren;
  onClick?: () => void;
  kind?: "primaer" | "normal" | "leise";
  disabled?: boolean;
  /** Looks and reads as disabled but still answers a tap, e.g. with the reason (E-56). */
  blocked?: boolean;
  type?: "button" | "submit";
  testId?: string;
}

export function Button({ children, onClick, kind = "normal", disabled, blocked, type = "button", testId }: ButtonProps) {
  return (
    <button
      type={type}
      class={kind === "normal" ? "sf-btn" : `sf-btn ${kind}`}
      onClick={onClick}
      disabled={disabled}
      aria-disabled={blocked ? "true" : undefined}
      data-testid={testId}
    >
      {children}
    </button>
  );
}
