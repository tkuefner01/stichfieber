// E-57: print the imprint's e-mail address (kept in two parts in impressum.ts) for scripts/deploy.sh.
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../src/texts/impressum.ts", import.meta.url), "utf8");
const part = (name) => source.match(new RegExp(`${name}:\\s*"([^"]+)"`))?.[1];
const user = part("emailUser");
const domain = part("emailDomain");
if (!user || !domain) {
  console.error("emailUser oder emailDomain fehlt in web/src/texts/impressum.ts");
  process.exit(1);
}
console.log(`${user}@${domain}`);
