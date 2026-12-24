// Contact form (E-57): the checks mirror server/contact.py, so most mistakes show at once;
// the server checks again and has the last word.

export const MESSAGE_MIN = 10;
export const MESSAGE_MAX = 3000;
export const NAME_MAX = 80;
export const EMAIL_MAX = 120;

const EMAIL = /^[^@\s,<>"]+@[^@\s,<>"]+\.[^@\s,<>"]+$/;

export type Origin = "landing" | "spiel";

export interface ContactForm {
  name: string;
  email: string;
  nachricht: string;
  webseite: string; // honeypot, hidden from people
  von: Origin;
}

export type ContactCode =
  | "kontakt_nachricht"
  | "kontakt_name"
  | "kontakt_email"
  | "kontakt_zu_viele"
  | "kontakt_nicht_moeglich"
  | "ungueltig";

/** The first problem with the form, or null if it may be sent. */
export function contactProblem(form: ContactForm): ContactCode | null {
  const message = form.nachricht.trim();
  if (message.length < MESSAGE_MIN || message.length > MESSAGE_MAX) return "kontakt_nachricht";
  const name = form.name.trim();
  if (name.length > NAME_MAX || /[\r\n]/.test(name)) return "kontakt_name";
  const email = form.email.trim();
  if (email && (email.length > EMAIL_MAX || !EMAIL.test(email))) return "kontakt_email";
  return null;
}

export function originFrom(search: string): Origin {
  return new URLSearchParams(search).get("von") === "spiel" ? "spiel" : "landing";
}

export type SendResult = { ok: true } | { ok: false; code: ContactCode };

const KNOWN: ContactCode[] = ["kontakt_nachricht", "kontakt_name", "kontakt_email", "kontakt_zu_viele", "kontakt_nicht_moeglich"];

export async function sendContact(form: ContactForm, post: typeof fetch = fetch): Promise<SendResult> {
  let response: Response;
  try {
    response = await post("/api/kontakt", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
  } catch {
    return { ok: false, code: "kontakt_nicht_moeglich" }; // offline or server unreachable
  }
  if (response.ok) return { ok: true };
  const data = (await response.json().catch(() => ({}))) as { code?: string };
  const code = KNOWN.find((known) => known === data.code);
  return { ok: false, code: code ?? (response.status >= 500 ? "kontakt_nicht_moeglich" : "ungueltig") };
}
