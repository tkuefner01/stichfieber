// Landing page, imprint, privacy policy and contact form under /, /impressum, /datenschutz
// and /kontakt (E-52, E-57).
import { useEffect, useLayoutEffect, useState } from "preact/hooks";
import { Card } from "../components/Card";
import { Thermometer } from "../components/Thermometer";
import { Wordmark } from "../components/Wordmark";
import { IMPRESSUM, imprintEmail } from "../texts/impressum";
import { contactProblem, MESSAGE_MAX, originFrom, sendContact, type ContactCode, type ContactForm } from "./contact";
import { changeLanguage, type Language } from "../settings/language";
import { language, t } from "../texts";

const L = t.landing;
const R = t.rules;
const GAME = "/spiel/";
const FAN = ["H-A", "X-10", "P-D", "K-B", "H-7"];

export type Page = "start" | "impressum" | "datenschutz" | "kontakt";

export function pageFor(path: string): Page {
  const clean = path.replace(/\/+$/, "");
  if (clean === "/impressum") return "impressum";
  if (clean === "/datenschutz") return "datenschutz";
  if (clean === "/kontakt") return "kontakt";
  return "start";
}

export function LandingApp({ path }: { path: string }) {
  const page = pageFor(path);
  useLayoutEffect(() => {
    const titles = { impressum: t.imprint.title, datenschutz: t.privacy.title, kontakt: t.contact.title };
    document.title = page === "start" ? L.title : `${titles[page]} – ${t.appName}`;
  }, [page]);
  return (
    <div class="landing" data-seite={page}>
      <LanguageSwitch />
      {page === "start" ? <Home /> : page === "impressum" ? <Imprint /> : page === "datenschutz" ? <Privacy /> : <Contact />}
      <Footer page={page} />
    </div>
  );
}

/** DE | EN in the corner (E-60); loads the page again. */
function LanguageSwitch() {
  const names: [Language, string][] = [
    ["de", "Deutsch"],
    ["en", "English"],
  ];
  return (
    <div class="sprachwahl" role="group" aria-label={t.settings.language}>
      {names.map(([id, name]) => (
        <button key={id} type="button" lang={id} aria-label={name} aria-pressed={id === language} onClick={() => id !== language && changeLanguage(id)} data-testid={`sprache-${id}`}>
          {id.toUpperCase()}
        </button>
      ))}
    </div>
  );
}

/** Imprint and privacy policy stay German; in other languages a note says so (E-60). */
function LegalNote() {
  if (!t.legalNote) return null;
  return (
    <p class="rechtshinweis" lang={language} data-testid="rechtshinweis">
      {t.legalNote}
    </p>
  );
}

/** The fever tube falls once from 20 to 0, the one moment of motion (skipped with reduced motion). */
function useFalling(): number {
  const still = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const [points, setPoints] = useState(still ? 0 : 20);
  useEffect(() => {
    if (still) return;
    let value = 20;
    let timer = 0;
    const start = window.setTimeout(function tick() {
      value -= 1;
      setPoints(value);
      if (value > 0) timer = window.setTimeout(tick, 70 + (20 - value) * 6);
    }, 700);
    return () => {
      window.clearTimeout(start);
      window.clearTimeout(timer);
    };
  }, [still]);
  return points;
}

function Home() {
  const points = useFalling();
  return (
    <main>
      <section class="held">
        <div class="held-text">
          <Wordmark />
          <p class="tagline">{L.tagline}</p>
          <p class="idee">{L.idea}</p>
          <a class="sf-btn primaer" href={GAME} data-testid="jetzt-spielen">
            {L.play}
          </a>
          <p class="leise">{L.noInstall}</p>
        </div>
        <div class="held-bild" aria-hidden="true">
          <div class="faecher">
            {FAN.map((code, i) => (
              <div class="faecher-karte" style={{ "--i": i - (FAN.length - 1) / 2 }} key={code}>
                <Card code={code} />
              </div>
            ))}
          </div>
          <div class="held-fieber">
            <Thermometer points={points} />
          </div>
        </div>
      </section>

      <section class="abschnitt" aria-labelledby="so-gehts">
        <h2 id="so-gehts">{L.howTitle}</h2>
        <ol class="schritte">
          {L.how.map((step) => (
            <li key={step.title}>
              <h3>{step.title}</h3>
              <p>{step.text}</p>
            </li>
          ))}
        </ol>
        <p class="zusatz">{L.howExtra}</p>
      </section>

      <section class="abschnitt regeln" aria-labelledby="regeln">
        <h2 id="regeln">{L.rulesTitle}</h2>
        {R.intro.map((rule) => (
          <div class="regel" key={rule.title}>
            <h3>{rule.title}</h3>
            <p>{rule.text}</p>
          </div>
        ))}
        <div class="regel">
          <h3>{R.roundTitle}</h3>
          <ol class="runde">
            {R.round.map((line) => {
              const [head, ...rest] = line.split(": ");
              return (
                <li key={line}>
                  <b>{head}:</b> {rest.join(": ")}
                </li>
              );
            })}
          </ol>
        </div>
        <div class="regel">
          <h3>{R.scoreTitle}</h3>
          <table class="wertung" data-testid="wertung">
            <thead>
              <tr>
                {R.scoreHead.map((h, i) => (
                  <th key={i} scope="col">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {R.score.map(([label, normal, heart]) => (
                <tr key={label}>
                  <th scope="row">{label}</th>
                  <td>{normal}</td>
                  <td>{heart}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div class="regel">
          <h3>{R.sitOutTitle}</h3>
          <ul>
            {R.sitOut.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
        <a class="sf-btn primaer" href={GAME}>
          {L.play}
        </a>
      </section>
    </main>
  );
}

function Imprint() {
  return (
    <main class="text-seite" lang="de">
      <LegalNote />
      <h1>{t.imprint.title}</h1>
      <h2>{t.imprint.provider}</h2>
      <p data-testid="anbieter">
        {IMPRESSUM.name}
        <br />
        {IMPRESSUM.street}
        <br />
        {IMPRESSUM.city}
      </p>
      <h2>{t.imprint.contact}</h2>
      <p>
        {t.imprint.email}: <MailLink />
      </p>
      <p>
        <a href="/kontakt" data-testid="link-kontakt">
          {t.imprint.contactForm}
        </a>
      </p>
      <p class="leise">{t.imprint.note}</p>
    </main>
  );
}

/** E-57: the address is joined in the browser only (see impressum.ts). */
function MailLink() {
  const email = imprintEmail();
  return (
    <a href={`mailto:${email}`} data-testid="email">
      {email}
    </a>
  );
}

const EMPTY: ContactForm = { name: "", email: "", nachricht: "", webseite: "", von: "landing" };

function Contact() {
  const C = t.contact;
  const [form, setForm] = useState<ContactForm>(() => ({ ...EMPTY, von: originFrom(location.search) }));
  const [state, setState] = useState<"offen" | "sendet" | "gesendet">("offen");
  const [problem, setProblem] = useState<ContactCode | null>(null);
  const set = (field: keyof ContactForm) => (e: { currentTarget: { value: string } }) => {
    setForm({ ...form, [field]: e.currentTarget.value });
    setProblem(null);
  };
  const fromGame = form.von === "spiel";

  const submit = async (e: Event) => {
    e.preventDefault();
    const found = contactProblem(form);
    if (found) return setProblem(found);
    setState("sendet");
    const result = await sendContact(form);
    if (result.ok) {
      setState("gesendet");
    } else {
      setState("offen");
      setProblem(result.code);
    }
  };

  if (state === "gesendet") {
    return (
      <main class="text-seite kontakt" data-testid="kontakt-danke">
        <h1>{C.thanksTitle}</h1>
        <p role="status">{C.thanks}</p>
        {form.email.trim() && <p>{C.thanksReply}</p>}
        <p>
          <a class="sf-btn primaer" href={fromGame ? "/spiel/" : "/"}>
            {fromGame ? C.backToGame : C.back}
          </a>
        </p>
      </main>
    );
  }

  const length = form.nachricht.trim().length;
  return (
    <main class="text-seite kontakt">
      <h1>{C.title}</h1>
      <p>{C.intro}</p>
      <form class="kontakt-form" onSubmit={(e) => void submit(e)} noValidate data-testid="kontakt-form">
        <label>
          <span>
            {C.name} <small>({C.optional})</small>
          </span>
          <input name="name" value={form.name} maxLength={80} autoComplete="name" onInput={set("name")} />
        </label>
        <label>
          <span>
            {C.email} <small>({C.optional})</small>
          </span>
          <input name="email" type="email" value={form.email} maxLength={120} autoComplete="email" inputMode="email" onInput={set("email")} aria-describedby="email-hinweis" />
          <small id="email-hinweis">{C.emailHint}</small>
        </label>
        {/* Honeypot (E-57): people never see or reach it; bots that fill every field give themselves away. */}
        <label class="honigtopf" aria-hidden="true">
          <span>{C.honeypot}</span>
          <input name="webseite" value={form.webseite} tabIndex={-1} autoComplete="off" onInput={set("webseite")} />
        </label>
        <label>
          <span>{C.message}</span>
          <textarea name="nachricht" value={form.nachricht} rows={7} maxLength={MESSAGE_MAX} onInput={set("nachricht")} required aria-describedby="zeichen" />
          <small id="zeichen" class={length > MESSAGE_MAX ? "zaehler zu-lang" : "zaehler"}>
            {C.count(length, MESSAGE_MAX)}
          </small>
        </label>
        {problem && (
          <p class="kontakt-fehler" role="alert" data-testid="kontakt-fehler">
            {C.errors[problem]}
            {problem === "kontakt_nicht_moeglich" && (
              <>
                {" "}
                <MailLink />.
              </>
            )}
          </p>
        )}
        <button type="submit" class="sf-btn primaer" disabled={state === "sendet"} data-testid="kontakt-senden">
          {state === "sendet" ? C.sending : C.send}
        </button>
        <p class="leise">
          <a href="/datenschutz">{C.privacy}</a>
        </p>
      </form>
    </main>
  );
}

function Privacy() {
  return (
    <main class="text-seite" lang="de">
      <LegalNote />
      <h1>{t.privacy.title}</h1>
      <p>{t.privacy.intro}</p>
      {t.privacy.sections.map((section) => (
        <section key={section.title}>
          <h2>{section.title}</h2>
          {section.text.map((p) => (
            <p key={p}>{p}</p>
          ))}
        </section>
      ))}
      <p class="leise">{t.privacy.updated}</p>
    </main>
  );
}

function Footer({ page }: { page: Page }) {
  return (
    <footer class="fuss">
      <nav>
        {page !== "start" && <a href="/">{L.home}</a>}
        <a href="/impressum" aria-current={page === "impressum" ? "page" : undefined} data-testid="link-impressum">
          {L.imprint}
        </a>
        <a href="/datenschutz" aria-current={page === "datenschutz" ? "page" : undefined} data-testid="link-datenschutz">
          {L.privacy}
        </a>
      </nav>
      <p>{L.footerNote}</p>
    </footer>
  );
}
