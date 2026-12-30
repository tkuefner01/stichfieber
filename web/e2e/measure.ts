// Measuring helper for the views: what sticks out of the screen, small touch targets, small type, axe.
import type { Page } from "@playwright/test";
import axe from "axe-core";

/** Elements a player needs that are not fully inside the window, with the missing pixels. */
export async function outside(page: Page, selectors: string[]): Promise<string[]> {
  return page.evaluate((list) => {
    const found: string[] = [];
    for (const selector of list)
      for (const el of document.querySelectorAll<HTMLElement>(selector)) {
        const box = el.getBoundingClientRect();
        if (box.width === 0) continue;
        const missing = Math.round(Math.max(box.bottom - innerHeight, box.right - innerWidth, -box.top, -box.left));
        if (missing > 0) found.push(`${selector}: ${missing} px`);
      }
    return [...new Set(found)];
  }, selectors);
}

/** Buttons and links whose touch area (with an enlarging ::after) is below `min` px. */
export async function smallTargets(page: Page, min: number): Promise<string[]> {
  return page.evaluate((limit) => {
    const found = new Set<string>();
    for (const el of document.querySelectorAll<HTMLElement>("button, a[href], input, select")) {
      const box = el.getBoundingClientRect();
      if (box.width === 0 || getComputedStyle(el).visibility === "hidden") continue;
      const after = getComputedStyle(el, "::after");
      const grow = (side: string) => (after.content !== "none" && after.position === "absolute" ? Math.max(0, -parseFloat(side) || 0) : 0);
      const width = box.width + grow(after.left) + grow(after.right);
      const height = box.height + grow(after.top) + grow(after.bottom);
      if (width < limit - 0.5 || height < limit - 0.5) found.add(`${el.dataset.testid ?? (el.className || el.tagName)} ${Math.round(width)}x${Math.round(height)}`);
    }
    return [...found];
  }, min);
}

/** Text below `min` px; the print on the cards is a picture and does not count. */
export async function smallText(page: Page, min: number): Promise<string[]> {
  return page.evaluate((limit) => {
    const found = new Set<string>();
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const el = walker.currentNode.parentElement;
      if (!el || !walker.currentNode.textContent?.trim() || el.closest(".sf-card, .sf-thermo, [aria-hidden=true]") || el.getBoundingClientRect().width === 0) continue;
      const size = parseFloat(getComputedStyle(el).fontSize);
      if (size < limit) found.add(`${el.closest("[data-testid]")?.getAttribute("data-testid") ?? ""} ${el.className || el.tagName} ${size}px`);
    }
    return [...found];
  }, min);
}

/** Violations found by axe, WCAG 2.2 A and AA plus its best practices on structure. */
export async function violations(page: Page): Promise<string[]> {
  await page.evaluate(axe.source);
  return page.evaluate(async () => {
    const run = (window as unknown as { axe: typeof axe }).axe;
    const result = await run.run(document, {
      // The label of a card names it in words, its print is a symbol: not a mismatch.
      rules: { "label-content-name-mismatch": { enabled: false } },
      resultTypes: ["violations"],
    });
    return result.violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(" ")} ${/contrast of ([\d.]+)/.exec(n.any[0]?.message ?? "")?.[1] ?? ""}`.trim()));
  });
}
