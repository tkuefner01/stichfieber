import { t } from "../texts/de";

export function Wordmark() {
  return (
    <h1 class="wortmarke" aria-label={t.appName}>
      <span class="stich">STICH</span>
      <span class="fieber">FIEBER</span>
    </h1>
  );
}
