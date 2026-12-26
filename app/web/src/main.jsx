import React from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/inter";
import "@fontsource-variable/geist";
import "@fontsource/instrument-serif/400.css";
import "@fontsource/instrument-serif/400-italic.css";
import "@fontsource/anton/400.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import App from "./App.jsx";
import { startAppearance } from "./lib/appearance.js";
import "./styles.css";

startAppearance();

// A tab left open across an update asks for files the new version no longer
// has. The page is loaded again, once: a server that is really down must not
// send it round in circles.
window.addEventListener("vite:preloadError", (event) => {
  const last = Number(sessionStorage.getItem("forge-reloaded") ?? 0);
  if (Date.now() - last < 60_000) return;
  sessionStorage.setItem("forge-reloaded", String(Date.now()));
  event.preventDefault();
  window.location.reload();
});

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
