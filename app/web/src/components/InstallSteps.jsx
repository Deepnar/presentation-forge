// How to run Forge on a computer of one's own, one system at a time.
import { useState } from "react";
import CopyButton from "./CopyButton.jsx";
import { Segmented } from "./ui.jsx";
import { LINES } from "../lib/installLines.js";
import { link, REPO } from "../views/Legal.jsx";

const SYSTEMS = {
  windows: {
    label: "Windows", docker: <><a className={link} href="https://docs.docker.com/desktop/setup/install/windows-install/" target="_blank" rel="noreferrer">Docker Desktop for Windows</a>. If it asks for WSL 2, let it set that up, then open Docker Desktop once and leave it running.</>,
    terminal: "Open PowerShell and paste these lines.", lines: LINES.windows,
  },
  mac: {
    label: "Mac", docker: <><a className={link} href="https://docs.docker.com/desktop/setup/install/mac-install/" target="_blank" rel="noreferrer">Docker Desktop for Mac</a>, the Apple silicon or the Intel one. Open it once and leave it running.</>,
    terminal: "Open Terminal and paste these lines.", lines: LINES.mac,
  },
  linux: {
    label: "Linux", docker: <><a className={link} href="https://docs.docker.com/engine/install/" target="_blank" rel="noreferrer">Docker Engine</a> with its Compose plugin, 2.23.1 or newer. Put sudo before docker if your account is not in the docker group.</>,
    terminal: "In a terminal, paste these lines.", lines: LINES.linux,
  },
};
const thisSystem = () => { const on = `${navigator.userAgentData?.platform ?? ""} ${navigator.userAgent}`; return /Win/i.test(on) ? "windows" : /Mac|iPhone|iPad/i.test(on) ? "mac" : "linux"; };

export default function InstallSteps() {
  const [on, setOn] = useState(thisSystem), system = SYSTEMS[on], steps = [
    ["Get Docker", <>Install {system.docker}</>],
    ["Start Forge", <>{system.terminal} The first start downloads about 700 MB; later ones take seconds.
      <span className="mt-4 flex items-start gap-1 rounded-2xl border border-line bg-sunken p-2 pl-4">
        <code tabIndex={0} aria-label="Commands" className="min-w-0 flex-1 overflow-x-auto whitespace-pre py-2 font-mono text-[13px] leading-6 text-fg">{system.lines.join("\n")}</code>
        <CopyButton text={system.lines.join("\n")} what="the commands" />
      </span></>],
    ["Open it and connect an AI", <>Go to <strong>localhost:8090</strong> in your browser and make your account, which stays on your computer. In Settings, AI connection, paste a key from OpenAI, Anthropic, Gemini, Groq or OpenRouter, which has free models, or use a model on your own computer through <a className={link} href="https://ollama.com" target="_blank" rel="noreferrer">Ollama</a>.</>],
  ];
  return (
    <div data-install={on}>
      <Segmented label="Your computer" value={on} onChange={setOn} options={Object.entries(SYSTEMS).map(([value, { label }]) => ({ value, label }))} />
      <ol className="mt-8 space-y-8">
        {steps.map(([title, body], i) => (
          <li key={title} className="flex gap-4 sm:gap-6">
            <span aria-hidden="true" className="w-8 flex-none font-display text-[2rem] leading-none text-ember-ink">{i + 1}</span>
            <div className="min-w-0 flex-1 text-[16px] leading-relaxed text-fg-muted [&_strong]:font-medium [&_strong]:text-fg"><h3 className="text-[19px] font-medium text-fg">{title}</h3><div className="mt-1.5">{body}</div></div>
          </li>
        ))}
      </ol>
      <p className="mt-8 text-[15px] text-fg-muted">Something not working? <a className={link} href={`${REPO}/blob/main/LOCAL_SETUP.md`} target="_blank" rel="noreferrer">The setup guide</a> has the answers.</p>
    </div>
  );
}
