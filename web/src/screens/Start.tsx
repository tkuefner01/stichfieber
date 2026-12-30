import { useEffect, useRef, useState } from "preact/hooks";
import { Button } from "../components/Button";
import { Release } from "../components/Release";
import { ApiError, checkRoom, createRoom } from "../net/api";
import type { Session } from "../net/session";
import { sessions, type JoinOptions } from "../state/useGame";
import { Wordmark } from "../components/Wordmark";
import { DEFAULT_DESIGN } from "../designs";
import { updateSettings, useDesign } from "../settings/settings";
import { installed } from "../lib/installed";
import { errorText, t } from "../texts";

interface StartProps {
  initialCode: string;
  error: string | null;
  resume: Session | null;
  onJoin(room: string, options?: JoinOptions): void;
}

const CODE_PATTERN = /^[A-HJ-NP-Z2-9]{4}$/;

export function Start({ initialCode, error, resume, onJoin }: StartProps) {
  const [nickname, setNickname] = useState(() => sessions.lastRoom()?.nickname ?? "");
  const [code, setCode] = useState(initialCode);
  const [message, setMessage] = useState<string | null>(error);
  const [busy, setBusy] = useState(false);
  const name = nickname.trim();
  const reduced = useDesign().reduced;
  const joining = initialCode !== "";
  const [tableMode, setTableMode] = useState(false);

  /** E-76: a round alone against two computers; an unfinished one goes on. */
  async function practise() {
    if (resume?.practice) {
      history.replaceState(null, "", `?raum=${resume.room}`);
      return onJoin(resume.room);
    }
    setBusy(true);
    setMessage(null);
    try {
      const created = await createRoom(t.practice.me, true);
      const last = sessions.lastRoom();
      sessions.save({
        room: created.raum,
        token: created.token,
        hostToken: created.gastgeber_token,
        nickname: last?.nickname ?? null,
        role: "spieler",
        practice: true,
        before: last?.room,
      });
      history.replaceState(null, "", `?raum=${created.raum}`);
      onJoin(created.raum, { role: "spieler" });
    } catch (err) {
      setMessage(err instanceof ApiError ? errorText(err.code, err.message) : t.start.failed);
    } finally {
      setBusy(false);
    }
  }

  // The link on the landing page starts right away, but not again after a reload.
  useEffect(() => {
    if (!new URLSearchParams(location.search).has("ueben")) return;
    history.replaceState(null, "", location.pathname);
    void practise();
  }, []);

  if (tableMode) return <TableStart onJoin={onJoin} onBack={() => setTableMode(false)} />;

  const nameField = useRef<HTMLInputElement>(null);
  const codeField = useRef<HTMLInputElement>(null);

  /** Says what is missing and goes there, instead of a grey button that does nothing. */
  function ask(field: { current: HTMLInputElement | null }, text: string) {
    setMessage(text);
    field.current?.focus();
  }

  async function create() {
    if (!name) return ask(nameField, t.start.needName);
    setBusy(true);
    setMessage(null);
    try {
      const created = await createRoom(name);
      sessions.save({
        room: created.raum,
        token: created.token,
        hostToken: created.gastgeber_token,
        nickname: name,
        role: "spieler",
      });
      history.replaceState(null, "", `?raum=${created.raum}`);
      onJoin(created.raum, { role: "spieler" });
    } catch (err) {
      setMessage(err instanceof ApiError ? errorText(err.code, err.message) : t.start.failed);
    } finally {
      setBusy(false);
    }
  }

  async function join() {
    const room = code.trim().toUpperCase();
    if (!CODE_PATTERN.test(room)) return ask(codeField, t.start.needCode);
    if (sessions.load(room)?.token) {
      // This device has a seat there (E-69): back to it, also while a game is running.
      history.replaceState(null, "", `?raum=${room}`);
      onJoin(room, { role: "spieler" });
      return;
    }
    if (!name) return ask(nameField, t.start.needName);
    setBusy(true);
    setMessage(null);
    try {
      const info = await checkRoom(room);
      if (!info) setMessage(t.start.unknownRoom);
      else if (!info.beitritt_moeglich) setMessage(info.phase === "lobby" ? t.start.roomFull : t.start.roomRunning);
      else {
        history.replaceState(null, "", `?raum=${room}`);
        onJoin(room, { nickname: name, role: "spieler" });
      }
    } catch {
      setMessage(t.start.failed);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main class="screen start">
      <header>
        <Wordmark />
        <p class="tagline">{t.start.tagline}</p>
      </header>

      {/* E-61: the way into the large view, before anything small has to be read or typed */}
      {!reduced && (
        <Button onClick={() => updateSettings({ design: "klar" })} testId="ansicht">
          {t.start.clearView}
        </Button>
      )}

      {resume && (
        <Button kind="primaer" onClick={() => {
            // The address leads back here after a reload (E-69).
            history.replaceState(null, "", `?${resume.role === "tisch" ? "tisch" : "raum"}=${resume.room}`);
            onJoin(resume.room);
          }} testId="zurueck">
          {resume.practice ? t.practice.resume : t.start.resume(resume.room)}
        </Button>
      )}

      <form
        class="karte-form"
        onSubmit={(e) => {
          e.preventDefault();
          void (joining || code ? join() : create());
        }}
      >
        <label>
          <span>{t.start.nickname}</span>
          <input
            ref={nameField}
            name="spitzname"
            value={nickname}
            maxLength={20}
            autoComplete="nickname"
            autoCapitalize="words"
            onInput={(e) => setNickname(e.currentTarget.value)}
          />
          <small class="klein">{t.start.nicknameHint}</small>
        </label>

        {!joining && (
          <Button kind={code ? "normal" : "primaer"} onClick={create} disabled={busy} testId="erstellen">
            {t.start.create}
          </Button>
        )}

        <div class="beitreten">
          <label>
            <span>{t.start.code}</span>
            <input
              ref={codeField}
              name="raum"
              value={code}
              maxLength={4}
              inputMode="text"
              autoCapitalize="characters"
              autoComplete="off"
              spellcheck={false}
              class="code"
              onInput={(e) => setCode(e.currentTarget.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
            />
          </label>
          <Button
            kind={joining || code ? "primaer" : "normal"}
            onClick={join}
            disabled={busy}
            testId="beitreten"
          >
            {t.start.join}
          </Button>
        </div>
      </form>

      {message && (
        <p class="meldung" role="alert">
          {message}
        </p>
      )}

      {!joining && !resume?.practice && (
        <Button onClick={() => void practise()} disabled={busy} testId="ueben">
          {t.practice.start}
        </Button>
      )}
      {!joining && (
        <Button kind="leise" onClick={() => setTableMode(true)} testId="als-tisch">
          {t.table.open}
        </Button>
      )}
      {reduced && (
        <Button kind="leise" onClick={() => updateSettings({ design: DEFAULT_DESIGN })} testId="ansicht">
          {t.start.normalView}
        </Button>
      )}
      {/* E-74: only here, never during a game: the installed app does not know the seats of the browser */}
      {!joining && !resume && <p class="klein app-hinweis">{installed() ? t.start.appSeparate : t.start.appHint}</p>}
      <Release />
    </main>
  );
}

/** E-33: the tablet creates a room (and is host) or joins one by code (display only). */
function TableStart({ onJoin, onBack }: { onJoin: StartProps["onJoin"]; onBack(): void }) {
  const [code, setCode] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function create() {
    setBusy(true);
    setMessage(null);
    try {
      const created = await createRoom(null);
      sessions.save({ room: created.raum, token: null, hostToken: created.gastgeber_token, nickname: null, role: "tisch" });
      history.replaceState(null, "", `?tisch=${created.raum}`);
      onJoin(created.raum, { role: "tisch" });
    } catch (err) {
      setMessage(err instanceof ApiError ? errorText(err.code, err.message) : t.start.failed);
    } finally {
      setBusy(false);
    }
  }

  async function join() {
    const room = code.trim().toUpperCase();
    if (!CODE_PATTERN.test(room)) return setMessage(t.start.needCode);
    setBusy(true);
    setMessage(null);
    try {
      if (!(await checkRoom(room))) setMessage(t.start.unknownRoom);
      else {
        history.replaceState(null, "", `?tisch=${room}`);
        onJoin(room, { role: "tisch" });
      }
    } catch {
      setMessage(t.start.failed);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main class="screen start">
      <header>
        <Wordmark />
        <p class="tagline">{t.table.intro}</p>
      </header>
      <div class="karte-form">
        <Button kind="primaer" onClick={create} disabled={busy} testId="tisch-erstellen">
          {t.table.create}
        </Button>
        <form
          class="beitreten"
          onSubmit={(e) => {
            e.preventDefault();
            void join();
          }}
        >
          <label>
            <span>{t.start.code}</span>
            <input
              name="tisch-raum"
              value={code}
              maxLength={4}
              autoCapitalize="characters"
              autoComplete="off"
              spellcheck={false}
              class="code"
              onInput={(e) => setCode(e.currentTarget.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
            />
          </label>
          <Button onClick={join} disabled={busy} testId="tisch-beitreten">
            {t.table.join}
          </Button>
        </form>
      </div>
      {message && (
        <p class="meldung" role="alert">
          {message}
        </p>
      )}
      <Button kind="leise" onClick={onBack}>
        {t.table.back}
      </Button>
      <Release />
    </main>
  );
}
