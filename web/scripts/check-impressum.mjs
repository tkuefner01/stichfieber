// E-52: refuse to deploy while the imprint still holds [placeholders] (run by scripts/deploy.sh).
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../src/texts/impressum.ts", import.meta.url), "utf8");
const open = source.split("\n").filter((line) => !line.trim().startsWith("//") && /"\[[^\]]*\]"/.test(line));
if (open.length > 0) {
  console.error("Impressum unvollständig, bitte in web/src/texts/impressum.ts eintragen:");
  for (const line of open) console.error("  " + line.trim());
  process.exit(1);
}
console.log("Impressum vollständig.");
