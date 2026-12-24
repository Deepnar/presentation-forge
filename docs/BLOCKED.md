# What is blocked, and who can unblock it

Read before deciding something is stuck. What there is to do is in
[ROADMAP.md](ROADMAP.md); this file only says why something cannot move. The
long version, with everything that has been unblocked since, is in
[history](history/BLOCKED-until-2026-12.md).

## 1. Needs the owner

**A server.** Nothing is hosted yet. It needs 2 GB of memory (4 is
comfortable), a disk that stays, and Docker. [DEPLOY.md](DEPLOY.md) names a free
one and a cheap one, and has every command.

**A domain.** Needed for HTTPS, and HTTPS is needed for sign-in on a public
address. A free subdomain is enough to try it.

**A mail account (SMTP).** Password reset and address confirmation send mail.
Without it every new account counts as confirmed, and a forgotten password
cannot be reset. Free plans are ample: Brevo, Resend, Amazon SES. Five values
in `.env`, `FORGE_SMTP_*`.

**Whether and how decks are shared.** Links, viewers or editors: the owner
decides before it is built (roadmap, *Front end*, item 5, step 11).

**A place for donations.** GitHub Sponsors is not switched on for the account,
and no other address was given, so there is no funding button.

**Money, if it is ever charged.** Credits or a subscription, and in whose name
([PRODUCTION.md](PRODUCTION.md), [ECONOMICS.md](ECONOMICS.md)). Nothing waits
for this today: people bring their own key or their own model.

## 2. Needs somebody else's computer or files

**An export opened in real Microsoft PowerPoint and Google Slides.** Only
LibreOffice has opened one.

**A report template from a second college.** Only one was ever tried.

## 3. Needs the machine

**Runs on this machine's own GPU** wait until the owner says it is free. This
blocks little: the same Nemotron model runs free on OpenRouter, 1,000 calls a
day, shared with other projects. Free hosts may keep what they are sent, so
nothing private goes there.

## 4. Not blocked, though it looks like it

- **The old TCET gateway.** Gone for good. There is no hosted model.
- **Quality.** It is judged on local models and free ones, and can be worked on
  at any time.
