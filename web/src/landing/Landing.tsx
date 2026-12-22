// Landing page, imprint and privacy policy under /, /impressum and /datenschutz (E-52).
import { useEffect, useState } from "preact/hooks";
import { Card } from "../components/Card";
import { Thermometer } from "../components/Thermometer";
import { Wordmark } from "../components/Wordmark";
import { IMPRESSUM } from "../texts/impressum";
import { t } from "../texts/de";

const L = t.landing;
const R = t.rules;
const GAME = "/spiel/";
const FAN = ["H-A", "X-10", "P-D", "K-B", "H-7"];

export type Page = "start" | "impressum" | "datenschutz";

export function pageFor(path: string): Page {
  const clean = path.replace(/\/+$/, "");
  if (clean === "/impressum") return "impressum";
  if (clean === "/datenschutz") return "datenschutz";
  return "start";
}

export function LandingApp({ path }: { path: string }) {
  const page = pageFor(path);
  useEffect(() => {
    document.title = page === "start" ? L.title : `${page === "impressum" ? t.imprint.title : t.privacy.title} – ${t.appName}`;
  }, [page]);
  return (
    <div class="landing" data-seite={page}>
      {page === "start" ? <Home /> : page === "impressum" ? <Imprint /> : <Privacy />}
      <Footer page={page} />
    </div>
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
    <main class="text-seite">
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
        {t.imprint.email}: <a href={`mailto:${IMPRESSUM.email}`}>{IMPRESSUM.email}</a>
      </p>
      <p class="leise">{t.imprint.note}</p>
    </main>
  );
}

function Privacy() {
  return (
    <main class="text-seite">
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
