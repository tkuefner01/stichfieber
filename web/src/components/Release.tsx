import { release } from "../lib/release";
import { t } from "../texts";

/** E-75: which release this page belongs to, the same name as the git tag. */
export function Release() {
  return (
    <p class="klein fassung" data-testid="fassung">
      {t.version(release)}
    </p>
  );
}
