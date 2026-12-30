// Usage numbers for the operator (E-68): log in with one password, today and the last 7 days,
// a bar chart per day or week and all counters as a table.
import { useEffect, useState } from "preact/hooks";
import { Release } from "../components/Release";
import { LanguageSwitch } from "../landing/LanguageSwitch";
import { t } from "../texts";
import { Bars } from "./Bars";
import { columnName, locale, number } from "./format";
import { isDetail, loadNumbers, METRICS, series, total, type Metric, type NumbersData, type Period, type Problem } from "./data";

const N = t.numbers;
const KEY = "stichfieber.zahlen";
function remembered(): string {
  try {
    return localStorage.getItem(KEY) ?? "";
  } catch {
    return ""; // storage blocked
  }
}

function remember(password: string | null): void {
  try {
    if (password) localStorage.setItem(KEY, password);
    else localStorage.removeItem(KEY);
  } catch {
    // storage blocked: the password has to be typed again next time
  }
}

export function Numbers() {
  const [password, setPassword] = useState(remembered);
  const [data, setData] = useState<Partial<Record<Period, NumbersData>>>({});
  const [loadedAt, setLoadedAt] = useState<Date | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [busy, setBusy] = useState(false);
  const [metric, setMetric] = useState<Metric>("partien");
  const [period, setPeriod] = useState<Period>("tage");

  useEffect(() => {
    document.title = `${N.title} – ${t.appName}`;
    if (password) void load(password, ["tage"]);
  }, []);

  async function load(secret: string, periods: Period[]): Promise<boolean> {
    setBusy(true);
    setProblem(null);
    const results = await Promise.all(periods.map((p) => loadNumbers(secret, p)));
    setBusy(false);
    const next: Partial<Record<Period, NumbersData>> = {};
    for (const [i, result] of results.entries()) {
      if (!result.ok) {
        setProblem(result.code);
        if (result.code === "falsch") logout(result.code); // changed meanwhile
        return false;
      }
      next[periods[i]!] = result.data;
    }
    setData((old) => ({ ...old, ...next }));
    setLoadedAt(new Date());
    return true;
  }

  function logout(why: Problem | null = null): void {
    remember(null);
    setPassword("");
    setData({});
    setPeriod("tage");
    setProblem(why);
  }

  async function login(secret: string, keep: boolean): Promise<void> {
    if (await load(secret, ["tage"])) {
      setPassword(secret);
      if (keep) remember(secret);
    }
  }

  async function choosePeriod(next: Period): Promise<void> {
    if (data[next] || (await load(password, [next]))) setPeriod(next);
  }

  const days = data.tage;
  const shown = data[period];
  return (
    <div class="landing zahlen" data-seite="zahlen">
      <LanguageSwitch />
      <main>
        <header class="zahlen-kopf">
          <h1>{N.title}</h1>
          {days && (
            <div class="zahlen-knoepfe">
              <button type="button" onClick={() => void load(password, data.wochen ? ["tage", "wochen"] : ["tage"])} disabled={busy} data-testid="aktualisieren">
                {N.reload}
              </button>
              <button type="button" onClick={() => logout()} data-testid="abmelden">
                {N.logout}
              </button>
            </div>
          )}
        </header>
        {problem && (
          <p class="kontakt-fehler" role="alert" data-testid="zahlen-fehler">
            {N.errors[problem]}
          </p>
        )}
        {!days || !shown ? (
          <Login busy={busy} saved={password} onLogin={login} />
        ) : (
          <div class="zahlen-inhalt" data-laedt={busy}>
            <Tiles data={days} />
            <div class="zahlen-wahl">
              <Choice label={N.metric} value={metric} options={METRICS.map((m) => [m, N.metrics[m]])} onChange={setMetric} />
              <Choice
                label={N.period}
                value={period}
                options={[
                  ["tage", N.days],
                  ["wochen", N.weeks],
                ]}
                onChange={(p) => void choosePeriod(p)}
              />
            </div>
            <section class="zahlen-karte" aria-labelledby="verlauf">
              <h2 id="verlauf">{N.chart(N.metrics[metric], period === "wochen")}</h2>
              <Bars key={`${metric}-${period}`} columns={shown.spalten} values={series(shown, metric)} metric={N.metrics[metric]} />
            </section>
            <Nicknames list={days.spitznamen ?? []} />
            <CounterTable data={shown} />
            <p class="leise">
              {loadedAt && N.asOf(loadedAt.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" }))}. {N.note}
            </p>
          </div>
        )}
      </main>
      <footer class="fuss">
        <nav>
          <a href="/">{t.landing.home}</a>
        </nav>
        <Release />
      </footer>
    </div>
  );
}

function Login({ busy, saved, onLogin }: { busy: boolean; saved: string; onLogin: (password: string, keep: boolean) => Promise<void> }) {
  const [password, setPassword] = useState(saved);
  const [keep, setKeep] = useState(saved !== "");
  return (
    <form
      class="kontakt-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (password.trim() && !busy) void onLogin(password.trim(), keep);
      }}
    >
      <label>
        {N.password}
        <input type="password" autocomplete="current-password" value={password} onInput={(e) => setPassword(e.currentTarget.value)} data-testid="passwort" />
      </label>
      <label class="merken">
        <input type="checkbox" checked={keep} onChange={(e) => setKeep(e.currentTarget.checked)} data-testid="merken" />
        {N.remember}
      </label>
      <button type="submit" class="sf-btn primaer" disabled={busy || !password.trim()} data-testid="anzeigen">
        {busy ? N.opening : N.open}
      </button>
    </form>
  );
}

function Tiles({ data }: { data: NumbersData }) {
  return (
    <ul class="kacheln">
      {METRICS.map((metric) => {
        const values = series(data, metric);
        return (
          <li key={metric} data-testid={`kachel-${metric}`}>
            <h2>{N.metrics[metric]}</h2>
            <dl>
              <div>
                <dt>{N.today}</dt>
                <dd>{number(values.at(-1) ?? 0)}</dd>
              </div>
              <div>
                <dt>{N.lastWeek}</dt>
                <dd>{number(total(values.slice(-7)))}</dd>
              </div>
            </dl>
          </li>
        );
      })}
    </ul>
  );
}

function Choice<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (value: T) => void }) {
  return (
    <div class="auswahl" role="group" aria-label={label}>
      {options.map(([id, name]) => (
        <button key={id} type="button" aria-pressed={id === value} onClick={() => onChange(id)} data-testid={`wahl-${id}`}>
          {name}
        </button>
      ))}
    </div>
  );
}

/** Games per nickname (E-73): people only, always the last 30 days. */
function Nicknames({ list }: { list: [string, number][] }) {
  return (
    <section class="zahlen-karte" aria-labelledby="spitznamen">
      <h2 id="spitznamen">{N.nicknames}</h2>
      {list.length === 0 ? (
        <p>{N.nicknamesNone}</p>
      ) : (
        <ul class="spitznamen" data-testid="spitznamen">
          {list.map(([name, games]) => (
            <li key={name}>
              <span>{name}</span> <b>{number(games)}</b>
            </li>
          ))}
        </ul>
      )}
      <p class="leise">{N.nicknamesNote}</p>
    </section>
  );
}

/** Newest column first, so today is in sight on a phone without scrolling sideways. */
function CounterTable({ data }: { data: NumbersData }) {
  const order = data.spalten.map((_, i) => i).reverse();
  return (
    <section aria-labelledby="alle-zaehler">
      <h2 id="alle-zaehler">{N.table}</h2>
      <div class="zahlen-tabelle" tabIndex={0} role="region" aria-labelledby="alle-zaehler">
        <table data-testid="tabelle">
          <thead>
            <tr>
              <th scope="col">{N.counter}</th>
              <th scope="col">{N.sum}</th>
              {order.map((i) => (
                <th scope="col" key={i}>
                  {columnName(data.spalten[i]!)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Object.entries(data.werte).map(([name, values]) => (
              <tr key={name} data-zaehler={name}>
                <th scope="row" class={isDetail(name) ? "teil" : undefined}>
                  {N.counters[name] ?? name}
                </th>
                <td class="summe">{number(total(values))}</td>
                {order.map((i) => (
                  <td key={i} class={values[i] ? undefined : "null"}>
                    {number(values[i] ?? 0)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
