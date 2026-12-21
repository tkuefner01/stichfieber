import { useState } from "preact/hooks";
import { Button } from "../components/Button";
import { ApiError, checkRoom, createRoom } from "../net/api";
import type { Session } from "../net/session";
import { sessions } from "../state/useGame";
import { t } from "../texts/de";

interface StartProps {
  initialCode: string;
  error: string | null;
  resume: Session | null;
  onJoin(room: string, nickname?: string): void;
}

const CODE_PATTERN = /^[A-HJ-NP-Z2-9]{4}$/;

export function Wordmark() {
  return (
    <h1 class="wortmarke" aria-label={t.appName}>
      <span class="stich">STICH</span>
      <span class="fieber">FIEBER</span>
    </h1>
  );
}

export function Start({ initialCode, error, resume, onJoin }: StartProps) {
  const [nickname, setNickname] = useState(() => sessions.lastRoom()?.nickname ?? "");
  const [code, setCode] = useState(initialCode);
  const [message, setMessage] = useState<string | null>(error);
  const [busy, setBusy] = useState(false);
  const name = nickname.trim();
  const joining = initialCode !== "";

  async function create() {
    if (!name) return;
    setBusy(true);
    setMessage(null);
    try {
      const created = await createRoom(name);
      sessions.save({ room: created.raum, token: created.token, hostToken: created.gastgeber_token, nickname: name });
      history.replaceState(null, "", `?raum=${created.raum}`);
      onJoin(created.raum);
    } catch (err) {
      setMessage(err instanceof ApiError && err.message ? err.message : t.start.failed);
    } finally {
      setBusy(false);
    }
  }

  async function join() {
    const room = code.trim().toUpperCase();
    if (!name || !CODE_PATTERN.test(room)) return;
    setBusy(true);
    setMessage(null);
    try {
      const info = await checkRoom(room);
      if (!info) setMessage(t.start.unknownRoom);
      else if (!info.beitritt_moeglich) setMessage(info.phase === "lobby" ? t.start.roomFull : t.start.roomRunning);
      else {
        history.replaceState(null, "", `?raum=${room}`);
        onJoin(room, name);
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

      {resume && (
        <Button kind="primaer" onClick={() => onJoin(resume.room)} testId="zurueck">
          {t.start.resume(resume.room)}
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
            name="spitzname"
            value={nickname}
            maxLength={20}
            autoComplete="nickname"
            autoCapitalize="words"
            onInput={(e) => setNickname(e.currentTarget.value)}
            required
          />
          <small class="klein">{t.start.nicknameHint}</small>
        </label>

        {!joining && (
          <Button kind={code ? "normal" : "primaer"} onClick={create} disabled={!name || busy} testId="erstellen">
            {t.start.create}
          </Button>
        )}

        <div class="beitreten">
          <label>
            <span>{t.start.code}</span>
            <input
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
            disabled={!name || !CODE_PATTERN.test(code) || busy}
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
    </main>
  );
}
