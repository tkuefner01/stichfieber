import { render } from "preact";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/components.css";
import "./styles/screens.css";
import "./styles/designs/fieberglas.css";
import "./styles/designs/nachtrunde.css";
import { App } from "./app";
import { applySettings } from "./settings/settings";

applySettings(); // theme before the first paint, no flash of the default theme

const root = document.getElementById("app");
if (root) render(<App />, root);
