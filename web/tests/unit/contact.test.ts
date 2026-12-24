import { describe, expect, it, vi } from "vitest";
import { contactProblem, originFrom, sendContact, type ContactForm } from "../../src/landing/contact";
import { imprintEmail, IMPRESSUM } from "../../src/texts/impressum";
import { t } from "../../src/texts/de";

const form = (over: Partial<ContactForm> = {}): ContactForm => ({
  name: "Anna",
  email: "anna@example.org",
  nachricht: "Tolles Spiel, danke!",
  webseite: "",
  von: "landing",
  ...over,
});

function answer(status: number, body: unknown): typeof fetch {
  return vi.fn(async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;
}

describe("contact form (E-57)", () => {
  it("accepts a message, name and e-mail being optional", () => {
    expect(contactProblem(form())).toBeNull();
    expect(contactProblem(form({ name: "", email: "" }))).toBeNull();
  });

  it("finds the same problems as the server", () => {
    expect(contactProblem(form({ nachricht: "zu kurz" }))).toBe("kontakt_nachricht");
    expect(contactProblem(form({ nachricht: "x".repeat(3001) }))).toBe("kontakt_nachricht");
    expect(contactProblem(form({ name: "A".repeat(81) }))).toBe("kontakt_name");
    expect(contactProblem(form({ email: "keine-adresse" }))).toBe("kontakt_email");
  });

  it("knows whether it was opened from the game", () => {
    expect(originFrom("?von=spiel")).toBe("spiel");
    expect(originFrom("")).toBe("landing");
  });

  it("reports the server's answer", async () => {
    expect(await sendContact(form(), answer(202, { ok: true }))).toEqual({ ok: true });
    expect(await sendContact(form(), answer(429, { code: "kontakt_zu_viele" }))).toEqual({ ok: false, code: "kontakt_zu_viele" });
    expect(await sendContact(form(), answer(502, "Bad Gateway"))).toEqual({ ok: false, code: "kontakt_nicht_moeglich" });
    const offline = vi.fn(async () => Promise.reject(new TypeError("offline"))) as unknown as typeof fetch;
    expect(await sendContact(form(), offline)).toEqual({ ok: false, code: "kontakt_nicht_moeglich" });
  });

  it("has a text for every error", () => {
    for (const code of ["kontakt_nachricht", "kontakt_name", "kontakt_email", "kontakt_zu_viele", "kontakt_nicht_moeglich", "ungueltig"] as const) {
      expect(t.contact.errors[code].length).toBeGreaterThan(10);
    }
  });

  it("joins the imprint address only when asked", () => {
    expect(imprintEmail()).toBe(`${IMPRESSUM.emailUser}@${IMPRESSUM.emailDomain}`);
    expect(JSON.stringify(IMPRESSUM)).not.toContain("@");
  });
});
