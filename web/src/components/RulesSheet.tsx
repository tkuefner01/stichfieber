// The rules in the game (E-56): one sheet, opened at the part that fits the moment.
// Texts come from t.rules, which the landing page shares; scoring of the running
// round comes from the server (punkte_regel), never from the client.

import { useEffect, useRef, useState } from "preact/hooks";
import { useDialog } from "../lib/dialog";
import { motionEnabled } from "../settings/settings";
import { SECTIONS, type RuleSection } from "../lib/help";
import type { View } from "../net/protocol";
import { t } from "../texts";
import { StatusIcon } from "./StatusIcon";

const R = t.rules;

function Lines({ items }: { items: string[] }) {
  return (
    <ul>
      {items.map((line) => (
        <li key={line}>{line}</li>
      ))}
    </ul>
  );
}

function Body({ section, rule }: { section: RuleSection; rule: View["punkte_regel"] }) {
  switch (section) {
    case "ziel":
      return (
        <>
          <p>{R.intro[0]!.text}</p>
          <Lines items={R.goalMore} />
        </>
      );
    case "karten":
      return <p>{R.intro[1]!.text}</p>;
    case "ablauf":
      return (
        <ol class="runde">
          {[R.dealing, ...R.round].map((line) => {
            const [head, ...rest] = line.split(": ");
            return (
              <li key={line}>
                <b>{head}:</b> {rest.join(": ")}
              </li>
            );
          })}
        </ol>
      );
    case "tauschen":
      return <Lines items={R.exchange} />;
    case "aussetzen":
      return <Lines items={[...R.sitOut, ...R.sitOutMore]} />;
    case "stiche":
      return <Lines items={R.tricks} />;
    case "wertung":
      return (
        <>
          {rule && (
            <p class="diese-runde" data-testid="regel-diese-runde">
              {R.currentRule(rule.stich, rule.ohne_stich)}
            </p>
          )}
          <table class="wertung">
            <thead>
              <tr>
                {/* The corner above the row headings has no text, so it is no heading. */}
                {R.scoreHead.map((h, i) => (h ? <th key={i} scope="col">{h}</th> : <td key={i} />))}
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
          <p class="klein">{R.scoreExample}</p>
        </>
      );
    case "wiedereinstieg":
      return <Lines items={R.comeBack} />;
    case "zeichen":
      return (
        <dl class="zeichen">
          <dt>
            <StatusIcon kind="computer" />
          </dt>
          <dd>{R.legend.computer}</dd>
          <dt>
            <StatusIcon kind="vertreten" />
          </dt>
          <dd>{R.legend.vertreten}</dd>
          <dt>
            <StatusIcon kind="ausgesetzt" />
          </dt>
          <dd>{R.legend.ausgesetzt}</dd>
          <dt>
            <StatusIcon kind="getrennt" />
          </dt>
          <dd>{R.legend.getrennt}</dd>
          <dt aria-hidden="true">❄</dt>
          <dd>{R.legend.thermo}</dd>
          <dt aria-hidden="true">♥</dt>
          <dd>{R.legend.trump}</dd>
        </dl>
      );
  }
}

export function RulesSheet({
  section,
  rule = null,
  onClose,
}: {
  section: RuleSection;
  rule?: View["punkte_regel"];
  onClose: () => void;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const [current, setCurrent] = useState(section);

  function jump(to: RuleSection, smooth: boolean) {
    const body = bodyRef.current;
    const target = body?.querySelector<HTMLElement>(`[data-abschnitt="${to}"]`);
    if (!target || !body) return;
    setCurrent(to);
    // Scroll the text only; title and jump marks stay, and the page behind does not move.
    body.scrollTo({ top: target.offsetTop, behavior: smooth && motionEnabled() ? "smooth" : "auto" });
  }

  const sheetRef = useRef<HTMLElement>(null);
  useDialog(sheetRef, closeRef, onClose);
  useEffect(() => jump(section, false), [section]);

  return (
    <div class="blatt-hintergrund" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <section ref={sheetRef} class="blatt regelblatt" role="dialog" aria-modal="true" aria-labelledby="regeln-titel" data-testid="regelblatt">
        <header>
          <h2 id="regeln-titel">{R.sheetTitle}</h2>
          <button ref={closeRef} type="button" class="sf-btn leise" onClick={onClose} data-testid="regeln-schliessen">
            {R.close}
          </button>
        </header>
        <nav class="sprungmarken" aria-label={R.jump}>
          {SECTIONS.map((id) => (
            <button key={id} type="button" class={id === current ? "an" : ""} aria-current={id === current ? "true" : undefined} onClick={() => jump(id, true)}>
              {R.sections[id]}
            </button>
          ))}
        </nav>
        <div ref={bodyRef} class="inhalt" tabIndex={0} role="region" aria-label={R.sheetTitle} data-testid="regeltext">
        {SECTIONS.map((id) => (
          <section key={id} class="abschnitt" data-abschnitt={id} data-aktiv={id === section ? "ja" : undefined} aria-labelledby={`regel-${id}`}>
            <h3 id={`regel-${id}`}>{R.sections[id]}</h3>
            <Body section={id} rule={rule} />
          </section>
        ))}
        </div>
      </section>
    </div>
  );
}
