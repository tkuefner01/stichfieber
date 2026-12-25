// Registry of the design systems (E-49). A new design: add its file here, its CSS under
// src/styles/designs/ (rules only below [data-design=…]) and its name in texts/de.ts and en.ts.

import { FIEBERGLAS } from "./fieberglas";
import { KLAR } from "./klar";
import { NACHTRUNDE } from "./nachtrunde";
import { STICHFIEBER } from "./stichfieber";
import type { Design, DesignId } from "./types";

export type { Design, DesignId, TablePlace } from "./types";

export const DESIGNS: Partial<Record<DesignId, Design>> & { stichfieber: Design } = {
  stichfieber: STICHFIEBER,
  fieberglas: FIEBERGLAS,
  nachtrunde: NACHTRUNDE,
  klar: KLAR,
};

export const DEFAULT_DESIGN: DesignId = "stichfieber";

export function getDesign(id: DesignId): Design {
  return DESIGNS[id] ?? DESIGNS.stichfieber;
}

export function designIds(): DesignId[] {
  return Object.keys(DESIGNS) as DesignId[];
}
