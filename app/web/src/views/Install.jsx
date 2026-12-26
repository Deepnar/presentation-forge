import InstallSteps from "../components/InstallSteps.jsx";
import { FullShell, link, Part, REPO } from "./Legal.jsx";

export function Install() {
  return (
    <FullShell eyebrow="Open source" title="Install Forge" here="#/install" subtitle="Forge runs on your own computer, on Windows, Mac or Linux. It is free, and your work stays with you.">
      <div className="space-y-10">
        <Part title="Three steps"><div className="pt-3"><InstallSteps /></div></Part>
        <Part title="What it needs">
          <ul className="list-disc space-y-2 pl-5">
            <li><strong>About 4 GB of memory to spare</strong> and 3 GB of disk. No graphics card, unless you want to run the AI model yourself.</li>
            <li><strong>An AI model</strong>, by a provider's key or on your own computer. Forge comes with everything else: the slide maker, web search, fonts and the Word and PDF export.</li>
          </ul>
        </Part>
        <Part title="Every day">
          <ul className="list-disc space-y-2 pl-5">
            <li><strong>Starting:</strong> it comes back by itself when Docker starts.</li>
            <li><strong>Updating:</strong> in the same folder, <code>docker compose pull</code>, then <code>docker compose up -d --wait</code>.</li>
            <li><strong>Stopping:</strong> <code>docker compose down</code>. Your presentations stay. Adding <code>-v</code> would delete them.</li>
          </ul>
        </Part>
        <Part title="For a class, a lab or a team">
          <p>One computer can serve everybody on the same network, and a server can put it on the web with accounts and your own domain. <a className={link} href={`${REPO}/blob/main/docs/DEPLOY.md`} target="_blank" rel="noreferrer">The hosting guide</a> covers both.</p>
        </Part>
      </div>
    </FullShell>
  );
}
