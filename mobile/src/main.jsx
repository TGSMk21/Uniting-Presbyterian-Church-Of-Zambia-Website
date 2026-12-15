import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/newsreader/opsz.css";
import "@fontsource-variable/newsreader/opsz-italic.css";
import "@fontsource-variable/libre-franklin/wght.css";
import "./design/tokens.css";
import "./design/base.css";
import "./design/app.css";
import App from "./App.jsx";
import CrashScreen from "./components/CrashScreen.jsx";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <CrashScreen>
      <App />
    </CrashScreen>
  </StrictMode>,
);
