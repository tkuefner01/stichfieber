import { installed, installWay } from "../lib/installed";
import { t } from "../texts";

/** Apple's share symbol: a box with an arrow pointing up. */
function ShareIcon() {
  return (
    <svg class="teilen-symbol" viewBox="0 0 24 24" width="22" height="22" role="img" aria-label={t.install.shareIcon}>
      <path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M12 15V3m-4 4 4-4 4 4M8 10H6v11h12V10h-2" />
    </svg>
  );
}

/** How to put the game on the home screen, step by step for this browser (E-74, E-77). */
export function InstallHint() {
  if (installed()) return <p class="klein app-hinweis">{t.install.separate}</p>;
  const way = installWay();
  if (!way) return null;
  return (
    <details class="app-hinweis" data-testid="als-app">
      <summary>{t.install.title}</summary>
      <p>{t.install.why}</p>
      <ol data-weg={way}>
        {t.install.steps[way].map((step, i) => (
          <li key={step}>
            {step}
            {i === 0 && way !== "android" && (
              <>
                {" "}
                <ShareIcon />
              </>
            )}
          </li>
        ))}
      </ol>
      <p>{t.install.before}</p>
    </details>
  );
}
