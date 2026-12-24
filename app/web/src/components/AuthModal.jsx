import { useEffect, useId, useState } from "react";
import { api } from "../api.js";
import { BackIcon } from "./icons.jsx";
import { Button, Dialog, Segmented, inputCls } from "./ui.jsx";
import { BrandLockup } from "./Brand.jsx";
import { SceneSlide, useSpecimenScenes } from "./landing/slides.jsx";

export default function AuthModal({ mode: initialMode, onDone, onClose }) {
  const [mode, setMode] = useState(initialMode ?? "login"); // login | register | forgot
  const [regOpen, setRegOpen] = useState(true);
  const [mailOk, setMailOk] = useState(false);
  const [verifyRequired, setVerifyRequired] = useState(false);
  const [localOwner, setLocalOwner] = useState(false);
  const [forgotSent, setForgotSent] = useState(false);
  const [googleId, setGoogleId] = useState(null);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({}); // field → message
  const [formError, setFormError] = useState("");
  const [success, setSuccess] = useState("");
  // A theme, not a topic: the neutral specimen in three contrasting themes.
  const specimen = useSpecimenScenes();
  const fan = ["swiss-international", "linear-dark", "bauhaus"].map((n) => specimen?.find((t) => t.name === n)).filter(Boolean);

  useEffect(() => {
    api.authConfig().then((c) => {
      setRegOpen(c.open === true);
      setMailOk(c.mail === true);
      setVerifyRequired(c.verifyRequired === true);
      setLocalOwner(c.localOwner === true);
      if (c.localOwner) setMode(c.ownerConfigured ? "login" : "register");
    }).catch(() => setRegOpen(true));
    fetch("/api/auth/google/config").then((r) => r.json()).then((j) => setGoogleId(j.clientId ?? j.googleClientId ?? null)).catch(() => {});
  }, []);

  useEffect(() => {
    if (!googleId) return;
    if (document.getElementById("google-gsi")) return;
    const s = document.createElement("script");
    s.id = "google-gsi";
    s.src = "https://accounts.google.com/gsi/client";
    s.async = true;
    document.head.appendChild(s);
  }, [googleId]);

  useEffect(() => {
    if (!regOpen && mode === "register") setMode("login");
  }, [regOpen, mode]);

  function routeError(message) {
    const m = String(message ?? "");
    const errors = {};
    if (/invalid email or password/i.test(m)) { setFieldErrors({}); setFormError("That email and password do not match."); return; }
    if (/name/i.test(m)) errors.name = m;
    else if (/email/i.test(m)) errors.email = m;
    else if (/password/i.test(m)) errors.password = m;
    if (Object.keys(errors).length) { setFieldErrors(errors); setFormError(""); }
    else { setFieldErrors({}); setFormError(m); }
  }

  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setFieldErrors({});
    setFormError("");
    try {
      if (mode === "forgot") {
        await api.forgotPassword(email.trim());
        setForgotSent(true);
      } else if (mode === "login") {
        const user = await api.login({ email: email.trim(), password });
        onDone?.(user);
      } else {
        const user = await api.register({ name: name.trim(), email: email.trim(), password });
        if (user.localOwner) {
          onDone?.(user);
          return;
        }
        setMode("login");
        setPassword("");
        setSuccess(user.verifySent
          ? `Account created for ${user.name}. Check ${email.trim()} for the confirmation link, then log in.`
          : `Account created for ${user.name}. Log in to start.`);
      }
    } catch (err) {
      routeError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function googleCredential(credential) {
    setGoogleBusy(true);
    setFormError("");
    try {
      const user = await api.googleLogin(credential);
      onDone?.(user);
    } catch (err) {
      setFormError(err.message);
    } finally { setGoogleBusy(false); }
  }

  const go = (next) => { setMode(next); setFieldErrors({}); setFormError(""); setSuccess(""); setForgotSent(false); };
  const line = (field, set) => ({ error: fieldErrors[field], onChange: (value) => { set(value); if (fieldErrors[field]) setFieldErrors({}); } });

  function askGoogle() {
    if (!window.google?.accounts?.id) { setFormError("Google did not load. Refresh the page and try again."); return; }
    window.google.accounts.id.initialize({ client_id: googleId, callback: (resp) => googleCredential(resp.credential) });
    window.google.accounts.id.prompt((n) => { if (n.isNotDisplayed() || n.isSkippedMoment()) window.google.accounts.id.prompt(); });
  }

  const title = localOwner ? (mode === "login" ? "Open your workspace" : "Set up your workspace")
    : { forgot: "Reset your password", login: "Welcome back", register: "Create your account" }[mode];
  const act = mode === "forgot" ? "Send the link" : mode === "login" ? (localOwner ? "Open" : "Log in") : "Create account";
  const closed = !regOpen && (localOwner ? null : "This site is not taking new accounts.");

  return (
    <Dialog title={title} onClose={onClose} width="54rem" bare data-auth>
      <div className="auth-side">
        <BrandLockup markClass="h-9 w-9" wordClass="h-[19px]" className="text-fg" />
        <p className="mt-10">
          <span className="block font-display text-heading uppercase leading-[0.92] text-fg">Bring the topic.</span>
          <span className="block font-voice text-heading italic leading-[1] text-ember-ink">leave with the deck.</span>
        </p>
        <div aria-hidden className="relative mt-auto h-40">
          {fan.map((t, i) => (
            <div key={t.name} className="settle absolute w-[62%]" style={{ left: `${[0, 19, 38][i]}%`, top: `${[22, 0, 22][i]}%`, rotate: `${[-7, 0, 7][i]}deg`, zIndex: i === 1 ? 2 : 1, animationDelay: `${i * 70}ms` }}>
              <SceneSlide scene={t.scenes[[0, 2, 1][i]]} />
            </div>
          ))}
        </div>
      </div>

      <div className="auth-form">
        {!localOwner && regOpen && mode !== "forgot" && (
          <Segmented label="Log in or sign up" value={mode} onChange={go} className="w-full" options={[{ value: "login", label: "Log in" }, { value: "register", label: "Sign up" }]} />
        )}
        {closed && mode !== "forgot" && <p className="text-sm text-fg-muted">{closed}</p>}
        {/* An install without Google sign-in shows no Google button: a greyed-out
            one with a setup note is a message to the operator, not the visitor. */}
        {mode !== "forgot" && !localOwner && googleId && (
          <>
            <button type="button" disabled={googleBusy} onClick={askGoogle} className="press flex h-11 w-full items-center justify-center gap-2.5 rounded-md border border-line-strong bg-white px-4 text-sm font-medium text-[#3c4043] transition-colors hover:bg-gray-50 disabled:opacity-50">
              <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/></svg>
              {googleBusy ? "Signing in…" : "Continue with Google"}
            </button>
            <div className="flex items-center gap-3 text-ui text-fg-muted"><span className="h-px flex-1 bg-line" />or<span className="h-px flex-1 bg-line" /></div>
          </>
        )}

        {mode === "forgot" && forgotSent ? (
          <div role="status" className="arrive space-y-2 text-body leading-relaxed text-fg">
            <p>If <span className="font-medium">{email.trim()}</span> has an account with a password, a link is on its way. It works once, for an hour.</p>
            <p className="text-sm text-fg-muted">Nothing there? Look in spam. An account made with Google has no password to reset.</p>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4" noValidate>
            {mode === "register" && <Line label="Name" value={name} autoComplete="name" {...line("name", setName)} />}
            <Line label="Email" type="email" value={email} autoComplete="email" hint={localOwner && mode === "register" ? "Stays on this computer. Nothing is sent to it." : null} {...line("email", setEmail)} />
            {mode !== "forgot" && (
              <Line label="Password" type="password" value={password} minLength={mode === "register" ? 8 : undefined} autoComplete={mode === "login" ? "current-password" : "new-password"}
                hint={mode === "register" ? "At least 8 characters." : null} {...line("password", setPassword)}
                // Only where a message can be delivered: a box with no mail would send the visitor to a dead end.
                aside={mode === "login" && mailOk && <button type="button" onClick={() => go("forgot")} className="text-ui font-medium text-fg-muted underline-offset-4 hover:text-fg hover:underline">Forgot it?</button>} />
            )}
            {formError && <p role="alert" className="arrive rounded-md bg-danger/10 px-4 py-3 text-sm leading-relaxed text-fg">{formError}</p>}
            {success && <p role="status" className="arrive rounded-md bg-sunken px-4 py-3 text-sm leading-relaxed text-fg">{success}</p>}
            <Button type="submit" variant="primary" size="lg" className="w-full" loading={busy}>{act}</Button>
          </form>
        )}
        {mode === "forgot"
          ? <Button className="self-center" onClick={() => go("login")}><BackIcon className="h-4 w-4" />Back to log in</Button>
          : <p className="text-center text-ui leading-relaxed text-fg-muted">
              {localOwner ? "One owner, kept on this computer." : mode === "register" && verifyRequired ? "You confirm your email before the first deck."
                : <>Only you see your work. <a href="#/privacy" onClick={onClose} className="underline underline-offset-4 hover:text-fg">Privacy</a></>}
            </p>}
      </div>
    </Dialog>
  );
}

function Line({ label, value, onChange, error = null, hint = null, aside = null, ...props }) {
  const id = useId(), said = error || hint;
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-3"><label htmlFor={id} className="text-ui font-medium text-fg-muted">{label}</label>{aside}</div>
      <input id={id} value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={error ? true : undefined} aria-describedby={said ? `${id}-said` : undefined} className={`${inputCls} ${error ? "border-danger!" : ""}`} {...props} />
      {said && <p id={`${id}-said`} role={error ? "alert" : undefined} className={`mt-1.5 text-ui leading-relaxed ${error ? "text-danger" : "text-fg-faint"}`}>{said}</p>}
    </div>
  );
}
