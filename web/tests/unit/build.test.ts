import { describe, expect, it } from "vitest";
import { shouldReload } from "../../src/lib/build";
import { MemoryStorage } from "../../src/net/session";

describe("pages opened before a deployment (E-67)", () => {
  it("reload in the lobby only, once per version", () => {
    const store = new MemoryStorage();
    for (const phase of ["trumpf", "stiche", "wertung", "ende"]) expect(shouldReload("a.js", "b.js", phase, store)).toBe(false);
    expect(shouldReload("a.js", "a.js", "lobby", store)).toBe(false);
    expect(shouldReload(null, "b.js", "lobby", store)).toBe(false);
    expect(shouldReload("a.js", null, "lobby", store)).toBe(false);
    expect(shouldReload("a.js", "b.js", "lobby", store)).toBe(true);
    expect(shouldReload("a.js", "b.js", "lobby", store)).toBe(false);
    expect(shouldReload("a.js", "c.js", "lobby", store)).toBe(true);
  });
});
