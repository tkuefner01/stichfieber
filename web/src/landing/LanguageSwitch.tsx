import { changeLanguage, type Language } from "../settings/language";
import { language, t } from "../texts";

/** DE | EN in the corner (E-60); loads the page again. */
export function LanguageSwitch() {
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
