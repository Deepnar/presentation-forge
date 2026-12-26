import { BrandLockup } from "./Brand.jsx";
import { GithubIcon } from "./icons.jsx";
import { READING } from "../lib/router.js";
export default function HeaderBar({ onOpenProfile, user, onAuthClick, view, authConfig }) {
  const isTour = view === "home" || view === "tour-themes" || READING.includes(view);
  const logoHref = isTour && !user ? "#/home" : "#/chat", trial = Boolean(authConfig?.trial);
  return (
    <header className="site-head">

      <a
        href={logoHref}
        title="Home"
        className="flex min-w-0 items-center gap-2.5 rounded-md transition hover:opacity-90"
      >
        <BrandLockup markClass="h-8 w-8" wordClass="h-[17px]" className="text-fg" />
      </a>

      <div className="ml-auto flex items-center gap-1">
        <a
          href="https://github.com/Deepnar/presentation-forge"
          target="_blank"
          rel="noreferrer"
          title="Source on GitHub"
          className="grid h-8 w-8 place-items-center rounded-md text-fg-faint transition hover:bg-hover hover:text-fg"
        >
          <GithubIcon className="h-4 w-4" />
        </a>

        {trial && <a href="#/install" className="inline-flex items-center whitespace-nowrap rounded-full border border-line bg-panel px-3 py-1.5 text-[13px] font-medium text-fg-muted transition hover:border-line-strong hover:text-fg">Get Forge</a>}
        {trial ? (
          <a href="#/chat" className="inline-flex items-center whitespace-nowrap rounded-full bg-accent px-3.5 py-1.5 text-[13px] font-medium text-on-accent transition hover:bg-accent-hi">{user ? "Back to the trial" : "Try it"}</a>
        ) : user ? (
          isTour ? (
            <button
              onClick={() => onOpenProfile?.()}
              className="flex items-center gap-1 press tap rounded-full py-1 pl-1 pr-2 transition-colors hover:bg-hover"
              title={user.name}
            >
              <span className="grid h-6 w-6 place-items-center rounded-full bg-accent/15 text-[11px] font-semibold uppercase text-accent">
                {user.name?.[0] ?? "?"}
              </span>
              <span className="max-w-[7rem] truncate px-1 text-[12px] text-fg-muted">{user.name}</span>
            </button>
          ) : null
        ) : (
          <>
            {(!authConfig?.localOwner || authConfig.ownerConfigured) && (
              <button
                onClick={() => onAuthClick?.("login")}
                title={authConfig?.localOwner ? "Open local workspace" : "Log in"}
                className="inline-flex items-center gap-1.5 rounded-full border border-line bg-panel px-3 py-1.5 text-[13px] font-medium text-fg-muted transition hover:border-line-strong hover:text-fg"
              >
                {authConfig?.localOwner ? "Open workspace" : "Log in"}
              </button>
            )}
            {!authConfig?.localOwner && (
            <button
              onClick={() => onAuthClick?.("register")}
              title="Sign up"
              className="inline-flex items-center gap-1.5 rounded-full bg-accent px-3.5 py-1.5 text-[13px] font-medium text-on-accent transition hover:bg-accent-hi"
            >
              Sign up
            </button>
            )}
            {authConfig?.localOwner && !authConfig.ownerConfigured && (
              <button
                onClick={() => onAuthClick?.("register")}
                title="Set up local workspace"
                className="inline-flex items-center gap-1.5 rounded-full bg-accent px-3.5 py-1.5 text-[13px] font-medium text-on-accent transition hover:bg-accent-hi"
              >
                Set up
              </button>
            )}
          </>
        )}
      </div>
    </header>
  );
}
