import { render } from "preact";
import "../styles/tokens.css";
import "../styles/base.css";
import "../styles/components.css";
import "../styles/designs/fieberglas.css";
import "../styles/landing.css";
import { forceDesign } from "../settings/settings";
import { LandingApp } from "./Landing";

forceDesign("fieberglas"); // E-52: the landing page always shows "Fieberglas"; the theme follows the system

const root = document.getElementById("landing");
if (root) render(<LandingApp path={location.pathname} />, root);
