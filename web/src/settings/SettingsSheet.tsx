import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { Release } from "../components/Release";
import { useDialog } from "../lib/dialog";
import { t } from "../texts";
import { designIds, getDesign, type DesignId } from "../designs";
import { fullscreenSupported, toggleFullscreen, useFullscreen } from "./fullscreen";
import { updateSettings, useSettings, type MotionSetting } from "./settings";
import { changeLanguage, languageSetting, type LanguageSetting } from "./language";
import type { Theme } from "./themes";

/** E-51: tablet only; back to the start page, the room and the session stay. */
export function HomeButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" class="einstellungen-knopf home-knopf" onClick={onClick} aria-label={t.settings.home} data-testid="startseite">
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
        <path fill="currentColor" d="M12 3.2 2.6 11.3l1.3 1.5 1.6-1.4V20a1 1 0 0 0 1 1h4.5v-6h2v6h4.5a1 1 0 0 0 1-1v-8.6l1.6 1.4 1.3-1.5z" />
      </svg>
    </button>
  );
}

/** Opens the rules (E-56); sits left of the gear. */
export function HelpButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" class="einstellungen-knopf hilfe-knopf" onClick={onClick} aria-label={t.rules.open} data-testid="hilfe">
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
        <path
          fill="none"
          stroke="currentColor"
          stroke-width="2.4"
          stroke-linecap="round"
          stroke-linejoin="round"
          d="M9.1 9.2a3 3 0 0 1 5.8 1c0 2-3 2.6-3 4.4"
        />
        <circle cx="11.9" cy="18.4" r="1.5" fill="currentColor" />
      </svg>
    </button>
  );
}

export function GearButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" class="einstellungen-knopf" onClick={onClick} aria-label={t.settings.open} data-testid="einstellungen">
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
        <path
          fill="currentColor"
          d="M19.4 13a7.6 7.6 0 0 0 0-2l2.1-1.6-2-3.5-2.5 1a7.4 7.4 0 0 0-1.7-1L15 3.3h-4l-.4 2.6a7.4 7.4 0 0 0-1.7 1l-2.5-1-2 3.5L6.6 11a7.6 7.6 0 0 0 0 2l-2.1 1.6 2 3.5 2.5-1a7.4 7.4 0 0 0 1.7 1l.3 2.6h4l.4-2.6a7.4 7.4 0 0 0 1.7-1l2.5 1 2-3.5zM12 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7z"
        />
      </svg>
    </button>
  );
}

function Choice<T extends string>({ name, value, options, onChange }: { name: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div class="wahl" role="radiogroup" aria-label={name}>
      {options.map(([v, label]) => (
        <button key={v} type="button" role="radio" aria-checked={value === v} class={value === v ? "an" : ""} onClick={() => onChange(v)} data-wert={v}>
          {label}
        </button>
      ))}
    </div>
  );
}

/** A game action in the sheet (E-44, E-45); each one asks once before it runs. */
export interface GameAction {
  label: string;
  confirm: string;
  run: () => void;
  testId: string;
  danger?: boolean;
}

function GameActions({ actions, onDone }: { actions: GameAction[]; onDone: () => void }) {
  const [asking, setAsking] = useState<GameAction | null>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const answered = useRef(false);
  // The question takes the place of the buttons, and the buttons that of the question: the focus follows.
  useLayoutEffect(() => {
    if (asking) {
      answered.current = true;
      cancelRef.current?.focus();
      cancelRef.current?.scrollIntoView({ block: "nearest" });
    } else if (answered.current) boxRef.current?.querySelector("button")?.focus();
  }, [asking]);
  if (asking) {
    return (
      <div class="nachfrage" role="alertdialog" aria-labelledby="spiel-frage" data-testid="spiel-nachfrage">
        <p id="spiel-frage">{asking.confirm}</p>
        <div class="reihe">
          <button ref={cancelRef} type="button" class="sf-btn" onClick={() => setAsking(null)}>
            {t.settings.cancel}
          </button>
          <button
            type="button"
            class="sf-btn primaer"
            data-testid="spiel-bestaetigen"
            onClick={() => {
              asking.run();
              setAsking(null);
              onDone();
            }}
          >
            {t.settings.confirm}
          </button>
        </div>
      </div>
    );
  }
  return (
    <div class="spiel-aktionen" ref={boxRef}>
      {actions.map((a) => (
        <button key={a.testId + a.label} type="button" class={a.danger ? "sf-btn gefahr" : "sf-btn"} data-testid={a.testId} onClick={() => setAsking(a)}>
          {a.label}
        </button>
      ))}
    </div>
  );
}

/** E-29: sound, motion and theme for this device; game actions on top when there are any. */
export function SettingsSheet({
  onClose,
  onSoundTest,
  actions = [],
}: {
  onClose: () => void;
  onSoundTest?: () => void;
  actions?: GameAction[];
}) {
  const settings = useSettings();
  const fullscreen = useFullscreen();
  const closeRef = useRef<HTMLButtonElement>(null);
  const sheetRef = useRef<HTMLElement>(null);
  useDialog(sheetRef, closeRef, onClose);
  // Closing the room cannot be taken back, so it stands at the very end.
  const closing = actions.filter((a) => a.danger);
  const usual = actions.filter((a) => !a.danger);

  return (
    <div class="blatt-hintergrund" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <section ref={sheetRef} class="blatt" role="dialog" aria-modal="true" aria-labelledby="einstellungen-titel" data-testid="einstellungen-blatt">
        <header>
          <h2 id="einstellungen-titel">{t.settings.title}</h2>
          <button ref={closeRef} type="button" class="sf-btn leise" onClick={onClose} data-testid="einstellungen-schliessen">
            {t.settings.close}
          </button>
        </header>

        {usual.length > 0 && (
          <>
            <h3>{t.settings.game}</h3>
            <GameActions actions={usual} onDone={onClose} />
          </>
        )}

        {fullscreenSupported() && (
          <>
            <h3>{t.settings.fullscreen}</h3>
            <button type="button" class="sf-btn" data-testid="vollbild" aria-pressed={fullscreen} onClick={() => void toggleFullscreen()}>
              {fullscreen ? t.settings.fullscreenOff : t.settings.fullscreenOn}
            </button>
          </>
        )}

        <h3>{t.settings.sound}</h3>
        <div class="reihe-mit">
          <Choice<"an" | "aus">
            name={t.settings.sound}
            value={settings.sound ? "an" : "aus"}
            options={[
              ["an", t.settings.soundOn],
              ["aus", t.settings.soundOff],
            ]}
            onChange={(v) => updateSettings({ sound: v === "an" })}
          />
          {onSoundTest && settings.sound && (
            <button type="button" class="sf-btn klein-knopf" onClick={onSoundTest}>
              {t.settings.soundTest}
            </button>
          )}
        </div>

        <h3>{t.settings.language}</h3>
        {/* E-60: loads the page again, the seat in the room stays */}
        <Choice<LanguageSetting>
          name={t.settings.language}
          value={languageSetting()}
          options={[
            ["system", t.settings.languageSystem],
            ["de", "Deutsch"],
            ["en", "English"],
          ]}
          onChange={changeLanguage}
        />

        {/* E-61: nothing moves in a reduced design, so there is nothing to choose */}
        {!getDesign(settings.design).reduced && <h3>{t.settings.motion}</h3>}
        {!getDesign(settings.design).reduced && <Choice<MotionSetting>
          name={t.settings.motion}
          value={settings.motion}
          options={[
            ["system", t.settings.motionSystem],
            ["an", t.settings.motionOn],
            ["aus", t.settings.motionOff],
          ]}
          onChange={(motion) => updateSettings({ motion })}
        />}

        {designIds().length > 1 && (
          <>
            <h3>{t.settings.design}</h3>
            <Choice<DesignId>
              name={t.settings.design}
              value={settings.design}
              options={designIds().map((id) => [id, t.settings.designs[id]])}
              onChange={(design) => updateSettings({ design })}
            />
          </>
        )}

        <h3>{t.settings.theme}</h3>
        <div class="themes" role="radiogroup" aria-label={t.settings.theme}>
          {(Object.values(getDesign(settings.design).themes) as Theme[]).map(({ id, tokens: tk }) => {
            return (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={settings.theme === id}
                class={settings.theme === id ? "theme an" : "theme"}
                style={{ background: tk.bg, color: tk.ink }}
                onClick={() => updateSettings({ theme: id })}
                data-theme-wahl={id}
              >
                <span class="vorschau" style={{ background: tk.surface, borderColor: tk.line }}>
                  <span class="mini-karte sf-herz">A♥</span>
                </span>
                <span>{t.settings.themes[id]}</span>
              </button>
            );
          })}
        </div>
        <button
          type="button"
          role="radio"
          aria-checked={settings.theme === "system"}
          class={settings.theme === "system" ? "theme-system an" : "theme-system"}
          onClick={() => updateSettings({ theme: "system" })}
          data-theme-wahl="system"
        >
          {t.settings.themeSystem}
        </button>
        <h3>{t.settings.feedback}</h3>
        {/* E-57: a new tab, so the game keeps running */}
        <a class="sf-btn rueckmeldung" href="/kontakt?von=spiel" target="_blank" rel="noopener" data-testid="rueckmeldung">
          {t.settings.feedbackLink}
        </a>
        <p class="klein">{t.settings.feedbackHint}</p>
        <p class="klein">{t.settings.note}</p>
        {closing.length > 0 && (
          <>
            <h3>{t.settings.room}</h3>
            <GameActions actions={closing} onDone={onClose} />
          </>
        )}
        <Release />
      </section>
    </div>
  );
}
