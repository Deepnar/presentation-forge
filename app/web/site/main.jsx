// The app as it is, with the server's answers given in the page and a bar
// that says so.
import { createRoot } from "react-dom/client";
import { answerInPage } from "./server/index.js";
import TrialBar from "./TrialBar.jsx";
import "./trial.css";

// The trial keeps nothing, so a chat from last time would lead nowhere.
for (const key of Object.keys(localStorage)) if (key.startsWith("forge.chats")) localStorage.removeItem(key);
answerInPage();
createRoot(document.body.appendChild(document.createElement("div"))).render(<TrialBar />);
await import("../src/main.jsx");
