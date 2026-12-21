import { useMemo } from "preact/hooks";
import { qrMatrix, qrPath } from "../lib/qr";

const QUIET = 4; // quiet zone in modules, as the standard asks

/** QR code as SVG in ink on card white, readable in every theme (E-30, E-34). */
export function QrCode({ text, label, size }: { text: string; label: string; size?: string }) {
  const matrix = useMemo(() => qrMatrix(text), [text]);
  const n = matrix.length + 2 * QUIET;
  return (
    <svg
      class="sf-qr"
      viewBox={`${-QUIET} ${-QUIET} ${n} ${n}`}
      role="img"
      aria-label={label}
      data-link={text}
      data-testid="qr"
      style={size ? { width: size, height: size } : undefined}
      shape-rendering="crispEdges"
    >
      <rect x={-QUIET} y={-QUIET} width={n} height={n} fill="var(--card-face)" />
      <path d={qrPath(matrix)} fill="var(--card-ink)" />
    </svg>
  );
}
