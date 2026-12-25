import { render } from "preact";
import "../styles/tokens.css";
import "../styles/base.css";
import "../styles/components.css";
import "../styles/designs/fieberglas.css";
import "../styles/landing.css";
import "../styles/zahlen.css";
import { forceDesign } from "../settings/settings";
import { Numbers } from "./Numbers";

forceDesign("fieberglas"); // looks like the landing page (E-52)

const root = document.getElementById("landing");
if (root) render(<Numbers />, root);
