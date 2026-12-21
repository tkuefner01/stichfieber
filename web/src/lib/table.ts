// Geometry of the round table (E-32): seats on an ellipse, first seat at the bottom,
// then clockwise as the game goes (docs/spielregeln.md: "im Uhrzeigersinn").

export interface Point {
  x: number; // percent of the width
  y: number; // percent of the height
}

/** Angle of a seat in screen coordinates (y down): 90° is the bottom, increasing is clockwise. */
export function seatAngle(index: number, count: number): number {
  return 90 + (index * 360) / count;
}

function onEllipse(angle: number, rx: number, ry: number): Point {
  const rad = (angle * Math.PI) / 180;
  const round = (v: number) => Math.round(v * 100) / 100;
  return { x: round(50 + rx * Math.cos(rad)), y: round(50 + ry * Math.sin(rad)) };
}

/** Centre of a seat in the table area. */
export function seatPosition(index: number, count: number): Point {
  return onEllipse(seatAngle(index, count), 39, 39);
}

/** Centre of the card a seat plays, inside the oval: towards that seat. */
export function trickOffset(index: number, count: number): Point {
  return onEllipse(seatAngle(index, count), 30, 27);
}
