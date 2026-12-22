import { useEffect, useRef, useState } from "preact/hooks";
import { t } from "../texts/de";
import { updateSettings, useSettings, type MotionSetting, type ThemeSetting } from "./settings";
import { THEMES, type ThemeId } from "./themes";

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
  if (asking) {
    return (
      <div class="nachfrage" role="alertdialog" data-testid="spiel-nachfrage">
        <p>{asking.confirm}</p>
        <div class="reihe">
          <button type="button" class="sf-btn" onClick={() => setAsking(null)}>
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
    <div class="spiel-aktionen">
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
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div class="blatt-hintergrund" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <section class="blatt" role="dialog" aria-modal="true" aria-labelledby="einstellungen-titel" data-testid="einstellungen-blatt">
        <header>
          <h2 id="einstellungen-titel">{t.settings.title}</h2>
          <button ref={closeRef} type="button" class="sf-btn leise" onClick={onClose}>
            {t.settings.close}
          </button>
        </header>

        {actions.length > 0 && (
          <>
            <h3>{t.settings.game}</h3>
            <GameActions actions={actions} onDone={onClose} />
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

        <h3>{t.settings.motion}</h3>
        <Choice<MotionSetting>
          name={t.settings.motion}
          value={settings.motion}
          options={[
            ["system", t.settings.motionSystem],
            ["an", t.settings.motionOn],
            ["aus", t.settings.motionOff],
          ]}
          onChange={(motion) => updateSettings({ motion })}
        />

        <h3>{t.settings.theme}</h3>
        <div class="themes" role="radiogroup" aria-label={t.settings.theme}>
          {(Object.keys(THEMES) as ThemeId[]).map((id) => {
            const tk = THEMES[id].tokens;
            return (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={settings.theme === id}
                class={settings.theme === id ? "theme an" : "theme"}
                style={{ background: tk.bg, color: tk.ink }}
                onClick={() => updateSettings({ theme: id as ThemeSetting })}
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
        <p class="klein">{t.settings.note}</p>
      </section>
    </div>
  );
}
