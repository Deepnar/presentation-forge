import { useEffect, useState } from "react";
import { api } from "../api.js";
import { Button, Spinner, inputCls } from "./ui.jsx";
import { BrandLockup } from "./Brand.jsx";
import { SceneSlide, useSpecimenScenes } from "./landing/slides.jsx";

export default function AuthModal({ mode: initialMode, onDone, onClose }) {
  const [mode, setMode] = useState(initialMode ?? "login"); // login | register | forgot
  const [regOpen, setRegOpen] = useState(true);
  const [mailOk, setMailOk] = useState(false);
  const [verifyRequired, setVerifyRequired] = useState(false);
  const [localOwner, setLocalOwner] = useState(false);
  const [ownerConfigured, setOwnerConfigured] = useState(false);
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
      setOwnerConfigured(c.ownerConfigured === true);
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

  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onClose?.(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  function routeError(message) {
    const m = String(message ?? "");
    const errors = {};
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
          : `Account created for ${user.name} — log in to start.`);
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

  const fieldCls = (field) =>
    `${inputCls} ${fieldErrors[field] ? "border-danger/70 focus:border-danger" : ""}`;

  const ErrorLine = ({ field }) =>
    fieldErrors[field] ? (
      <div role="alert" className="mt-1.5 flex items-start gap-1.5 text-[13px] leading-relaxed text-danger">
        <svg viewBox="0 0 24 24" className="mt-0.5 h-3.5 w-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <circle cx="12" cy="12" r="9" /><path d="M12 8h.01M11 12h1v4h1" />
        </svg>
        {fieldErrors[field]}
      </div>
    ) : null;

  function GoogleButton() {
    // An install without Google sign-in shows no Google button: a greyed-out
    // one with a setup note is a message to the operator, not the visitor.
    if (!googleId) return null;
    return (
      <div className="space-y-2">
        <button
          type="button"
          disabled={googleBusy}
          onClick={() => {
            if (!window.google?.accounts?.id) { setFormError("Google script not loaded — refresh and try again"); return; }
            window.google.accounts.id.initialize({
              client_id: googleId,
              callback: (resp) => googleCredential(resp.credential),
            });
            window.google.accounts.id.prompt((n) => {
              if (n.isNotDisplayed() || n.isSkippedMoment()) {
                window.google.accounts.id.prompt();
              }
            });
          }}
          className="press flex w-full items-center justify-center gap-2.5 rounded-pill border border-line-strong bg-white px-4 py-3 text-[15px] font-medium text-[#3c4043] transition hover:bg-gray-50 disabled:opacity-50"
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/></svg>
          {googleBusy ? "Signing in…" : "Continue with Google"}
        </button>
        <div id="g_id_onload" style={{ display: "none" }} />
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-[var(--color-overlay)] backdrop-blur-md" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose?.(); }}>
      <div role="dialog" aria-modal="true" aria-labelledby="auth-title" className="fade-in panel-surface mx-4 flex max-h-[92vh] w-full max-w-4xl overflow-hidden rounded-[1.5rem] border border-line bg-panel shadow-[var(--shadow-float)]">
        {/* The brand half: the lockup, the promise, and real slides. */}
        <div className="relative hidden w-[44%] shrink-0 flex-col overflow-hidden border-r border-line bg-sunken p-8 md:flex">
          <BrandLockup markClass="h-9 w-9" wordClass="h-[19px]" className="text-fg" />
          <h2 className="mt-10 text-fg">
            <span className="block font-display text-[2.6rem] uppercase leading-[0.92]">Bring the topic.</span>
            <span className="block font-voice text-[2.4rem] italic leading-[1] text-ember-ink">leave with the deck.</span>
          </h2>
          <p className="mt-4 max-w-xs text-[15px] leading-relaxed text-fg-muted">
            A researched, designed deck, its report and its speaker script, every slide yours to edit.
          </p>
          <div aria-hidden className="relative mt-auto h-40">
            {fan.map((t, i) => (
              <div key={t.name} className="absolute w-[62%]" style={{ left: `${[0, 19, 38][i]}%`, top: `${[22, 0, 22][i]}%`, rotate: `${[-7, 0, 7][i]}deg`, zIndex: i === 1 ? 2 : 1 }}>
                <SceneSlide scene={t.scenes[[0, 2, 1][i]]} />
              </div>
            ))}
          </div>
        </div>

        {/* The card half — clean sign-up / login. */}
        <div className="flex min-w-0 flex-1 flex-col overflow-y-auto p-7 sm:p-9">
          <div className="mb-6 flex items-start justify-between gap-4">
            <h2 id="auth-title" className="text-[26px] font-medium leading-tight tracking-tight text-fg">
              {localOwner
                ? (mode === "login" ? "Open your workspace" : "Set up your workspace")
                : (mode === "forgot" ? "Reset your password" : mode === "login" ? "Welcome back" : "Create your account")}
            </h2>
            <button
              onClick={onClose}
              aria-label="Close"
              className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-fg-muted transition hover:bg-hover hover:text-fg"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M18 6 6 18M6 6l12 12" /></svg>
            </button>
          </div>

          {mode === "forgot" ? (
            <button
              onClick={() => { setMode("login"); setForgotSent(false); setFormError(""); setFieldErrors({}); }}
              className="mb-5 flex items-center gap-1.5 self-start text-[14px] font-medium text-fg-muted transition hover:text-fg"
            >
              <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m15 18-6-6 6-6" /></svg>
              Back to log in
            </button>
          ) : !localOwner ? (
          <div className="mb-6 grid grid-cols-2 gap-1 rounded-pill bg-sunken p-1" role="tablist">
            <button
              onClick={() => { setMode("login"); setFieldErrors({}); setFormError(""); setSuccess(""); }}
              role="tab" aria-selected={mode === "login"}
              className={`rounded-pill py-2 text-[14px] font-medium transition ${mode === "login" ? "bg-panel text-fg shadow-[var(--shadow-card)]" : "text-fg-muted hover:text-fg"}`}
            >
              Log in
            </button>
            {regOpen && (
              <button
                onClick={() => { setMode("register"); setFieldErrors({}); setFormError(""); setSuccess(""); }}
                role="tab" aria-selected={mode === "register"}
              className={`rounded-pill py-2 text-[14px] font-medium transition ${mode === "register" ? "bg-panel text-fg shadow-[var(--shadow-card)]" : "text-fg-muted hover:text-fg"}`}
              >
                Sign up
              </button>
            )}
          </div>
          ) : null}

          {!regOpen && (
            <div className="mb-5 rounded-xl border border-line bg-sunken px-4 py-3 text-[14px] leading-relaxed text-fg-muted">
              {localOwner
                ? "This private workspace already has an owner. Log in with the local account created on first setup."
                : "This server belongs to one owner and accounts are closed — ask them to add you, or use the account they set up."}
            </div>
          )}

          {mode !== "forgot" && !localOwner && <GoogleButton />}
          {mode !== "forgot" && !localOwner && googleId && <div className="my-5 flex items-center gap-3"><div className="h-px flex-1 bg-line" /><span className="text-[13px] text-fg-muted">or with email</span><div className="h-px flex-1 bg-line" /></div>}

          {localOwner && mode === "register" && (
            <p className="mb-5 text-[15px] leading-relaxed text-fg-muted">
              Create the one owner for this private install. The account stays
              on this machine; no email is sent and setup signs you in directly.
            </p>
          )}

          {mode === "forgot" && !forgotSent && (
            <p className="mb-5 text-[15px] leading-relaxed text-fg-muted">
              Give the address on the account and a link to set a new password
              goes to it. The link works once and expires within the hour.
            </p>
          )}

          {mode === "forgot" && forgotSent ? (
            <div className="rounded-xl border border-line bg-sunken px-4 py-3.5 text-[15px] leading-relaxed text-fg">
              If <span className="font-medium">{email.trim()}</span> has an account with a
              password, a reset link is on its way. Check the spam folder before asking again.
              <div className="mt-1.5 text-fg-muted">
                An account that signs in with Google has no password to reset — use the
                Google button instead.
              </div>
            </div>
          ) : (
          <form onSubmit={submit} className="space-y-4" noValidate>
            {mode === "register" && (
              <label className="block">
                <div className="mb-1.5 text-[14px] font-medium text-fg-muted">Name</div>
                <input
                  value={name}
                  onChange={(e) => { setName(e.target.value); if (fieldErrors.name) setFieldErrors({}); }}
                  autoComplete="name"
                  className={fieldCls("name")}
                />
                <ErrorLine field="name" />
              </label>
            )}
            <label className="block">
              <div className="mb-1.5 text-[14px] font-medium text-fg-muted">
                {localOwner ? "Local account email" : "Email"}
              </div>
              <input
                type="email"
                value={email}
                onChange={(e) => { setEmail(e.target.value); if (fieldErrors.email) setFieldErrors({}); }}
                autoComplete="email"
                className={fieldCls("email")}
              />
              <ErrorLine field="email" />
              {localOwner && mode === "register" && !fieldErrors.email && (
                <div className="mt-1.5 text-[13px] text-fg-muted">Used only to identify this workspace; it is not verified or mailed.</div>
              )}
            </label>
            {mode !== "forgot" && (
            <label className="block">
              <div className="mb-1.5 flex items-baseline justify-between gap-3">
                <span className="text-[14px] font-medium text-fg-muted">Password</span>
                {/* Only offered where a message can actually be delivered — a
                    box with no SMTP would send the visitor to a dead end. */}
                {mode === "login" && mailOk && (
                  <button
                    type="button"
                    onClick={() => { setMode("forgot"); setFormError(""); setFieldErrors({}); setSuccess(""); }}
                    className="text-[14px] font-medium text-ember-ink underline-offset-2 transition hover:underline"
                  >
                    Forgot it?
                  </button>
                )}
              </div>
              <input
                type="password"
                value={password}
                onChange={(e) => { setPassword(e.target.value); if (fieldErrors.password) setFieldErrors({}); }}
                minLength={mode === "register" ? 8 : undefined}
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                className={fieldCls("password")}
              />
              {mode === "register" && !fieldErrors.password && (
                <div className="mt-1.5 text-[13px] text-fg-muted">At least 8 characters.</div>
              )}
              <ErrorLine field="password" />
            </label>
            )}

            {formError && (
              <div role="alert" className="flex items-start gap-2 rounded-xl border border-danger/30 bg-danger/10 px-4 py-3 text-[14px] leading-relaxed text-danger">
                <svg viewBox="0 0 24 24" className="mt-0.5 h-3.5 w-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                  <circle cx="12" cy="12" r="9" /><path d="M12 8h.01M11 12h1v4h1" />
                </svg>
                {formError}
              </div>
            )}

            {success && (
              <div role="status" className="rounded-xl border border-line bg-sunken px-4 py-3 text-[14px] leading-relaxed text-fg">
                {success}
              </div>
            )}

            <Button type="submit" variant="primary" className="w-full !rounded-pill !py-3 !text-[15px]" disabled={busy}>
              {busy && <Spinner />}
              {mode === "forgot" ? "Send the link" : mode === "login" ? (localOwner ? "Open workspace" : "Log in") : localOwner ? "Create local owner" : "Create account"}
            </Button>
          </form>
          )}

          {/* Nothing to say under a reset form — the panel above already says
              what happens next, and a line about Cloud keys does not. */}
          {mode !== "forgot" && (
            <p className="mt-5 text-center text-[13px] leading-relaxed text-fg-muted">
              {localOwner
                ? (ownerConfigured ? "A private workspace on this machine, with one owner." : "One owner, stored only on this machine.")
                : mode === "register" && verifyRequired
                ? "You'll confirm your email before you generate; everything else opens straight away."
                : <>Your presentations are private to your account. <a href="#/privacy" onClick={onClose} className="text-ember-ink underline underline-offset-2">Privacy</a></>}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
