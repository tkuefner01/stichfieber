import type { ComponentChildren } from "preact";

interface ButtonProps {
  children: ComponentChildren;
  onClick?: () => void;
  kind?: "primaer" | "normal" | "leise";
  disabled?: boolean;
  type?: "button" | "submit";
  testId?: string;
}

export function Button({ children, onClick, kind = "normal", disabled, type = "button", testId }: ButtonProps) {
  return (
    <button
      type={type}
      class={kind === "normal" ? "sf-btn" : `sf-btn ${kind}`}
      onClick={onClick}
      disabled={disabled}
      data-testid={testId}
    >
      {children}
    </button>
  );
}
