import { render } from "preact";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/components.css";
import "./styles/screens.css";
import { App } from "./app";

const root = document.getElementById("app");
if (root) render(<App />, root);
