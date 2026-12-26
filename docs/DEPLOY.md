# Deploying the hosted site

This is deliberately the **production** path: a domain, TLS, SMTP, an
operator-owned model key, secure cookies, an administrator and tenant controls.
It is not the first thing a person cloning the repo needs. For private
self-hosting on Linux, macOS or Windows, use the root
[`compose.yaml`](../compose.yaml): Ollama stays local, SearXNG is bundled, and
`docker compose up -d` needs no production secret, mail account or domain.

Both compose files download the image GitHub builds from a tested `main`, for
Intel/AMD and ARM (about 620 MB). `FORGE_VERSION=v1.0.0` (or a commit) pins one, and
`--build` builds your own instead.

The hosted product is **bring your own key**: each account connects its AI
provider. A shared model appears only if you set `FORGE_AUTO_API_KEY`. Ollama stays in the
repository for people who clone it and run their own models; it is not part of
this deployment and `FORGE_HOSTED=1` disables it entirely.

BYOK has the same safety contract here as in the private Docker install. The
key owner's provider bills the key owner's account; its prices, credits,
currency conversion, caching policy and invoice are outside the operator's
control. Forge requires an acknowledgement when a personal key is attached,
enforces the account's rolling token guard before every provider attempt, caps
BYOK output and retries, and estimates usage when the provider omits it. State
this in the deployed Terms and keep telling users to set a monetary cap at the
provider—the provider dashboard, not Forge, is the billing authority.

## Your own install: three tested setups

Every combination of install, model, storage, users and network runs the same
code ([PRODUCTION §0.3](PRODUCTION.md)); these three are the ones named and
tested. Anything else works the same way but is untested — say so if you hit
something.

| Setup | Compose file | What to set | State |
|---|---|---|---|
| **Solo laptop** — just you, your own models | root `compose.yaml` | nothing; Ollama on the host, or a BYOK key in Settings | run 2026-12-26 from the downloaded image, in an empty folder with no login: 80 seconds to a working page |
| **Lab server** — a small group on one network | root `compose.yaml` | `FORGE_BIND=0.0.0.0`, `FORGE_LOCAL_MULTI_USER=1`, `FORGE_SMTP_*`, `FORGE_PUBLIC_URL=http://<its address>:<port>`, `FORGE_ADMIN_EMAIL`; `FORGE_OLLAMA_HOST` for a LAN model server, or BYOK | run 2026-11-24: two accounts, confirmation and reset by mail with links to the configured address, the named owner promoted to admin |
| **Public self-host** — on the internet | `docker/docker-compose.app.yml` (this page) | everything below, with your own domain | started from nothing by `.github/workflows/install.yml` after every new image, with HTTPS on `localhost`, PostgreSQL, a shared model, backup and restart; no public site runs on it yet |

A lab server stays on plain HTTP inside a trusted network; anything reachable
from the internet uses the public setup, because session cookies are only
marked Secure over HTTPS (see the end of this page).

## What the workload actually needs

This is not a serverless application and no amount of rewriting makes it one.

| Requirement | Why |
|---|---|
| A long-running container | Generation is a multi-minute SSE stream: plan, then one model call per slide, then critic, coherence, render and rasterise. |
| ~2 GB RAM, 4 GB comfortable | LibreOffice and Chromium are the spikes. A 512 MB free tier cannot convert a deck. |
| A writable persistent disk | `decks/<slug>/` trees, a SQLite file and (hosted) PostgreSQL. A deck with previews is 5–15 MB. |
| Ability to run system binaries | `soffice`, `pdftoppm`, `chromium`. |

Anything that gives you those runs this. Anything that does not, cannot —
Vercel, Netlify, and Cloudflare Workers are all out, and porting the UI to
Next.js would not change a single line of the above.

## Where to host it free

**Oracle Cloud Always Free, ARM (Ampere A1).** The one genuinely free tier that
clears the bar. Since 15 June 2026 the allowance is **2 OCPU / 12 GB RAM**
(halved from 4/24, with no announcement), plus 200 GB of block storage — still
several times what this needs. The image builds for arm64.

Two things to know going in:

- ARM capacity is frequently exhausted in popular regions. "Out of capacity" on
  instance creation is normal; retry, or pick a less busy region at signup,
  because the home region cannot be changed afterwards.
- **An idle server can be taken back.** Oracle calls an Always Free server idle
  when, over seven days, processor (95th percentile), network and memory are
  all under 20 %. The app at rest uses about 0.2 GB, so a quiet site is idle by
  that rule, health check or not. Giving the server less helps (1 OCPU / 6 GB
  makes 20 % of memory 1.2 GB). Moving the account to Pay As You Go keeps the
  same allowance free, and people report that it stops this; Oracle's page
  does not say so, and such an account can be charged for anything above the
  allowance. Keep backups off the server either way (*Backups*, below).
- Sign-up asks for a phone number and a credit card. It is not charged unless
  the account is upgraded.

The rest can be free too:

| Needed | Free choice | Its limit |
|---|---|---|
| Address | a DuckDNS subdomain, as `FORGE_DOMAIN` | the name ends in `duckdns.org` |
| HTTPS | Caddy, in the compose file | none |
| Mail (confirm, reset) | Brevo, or Resend | 300 and 100 mails a day |
| AI | each person's own key, or a free model on OpenRouter | 50 calls a day per account, 1,000 after a one-time $10; a deck takes about 50 |

Checked 2026-12-26 and too small, or not free: Render, Koyeb and Railway (0.5 GB
of memory), Fly (about $13 a month for 2 GB), Hugging Face (a Docker Space
needs a paid plan).

If ARM is unavailable and you do not want to wait, the honest fallback is a
small paid VPS with 4 GB of memory (about €6 a month at Hetzner in late 2026). Everything below applies
unchanged.

## Setup

### 1. The instance

Create an **Ampere A1 Compute** instance, Ubuntu 24.04, 2 OCPU / 12 GB, with a
50 GB+ boot volume. Add your SSH key.

Open 80 and 443 in **both** places — Oracle has two layers and forgetting the
second is the usual reason a fresh instance is unreachable:

```bash
# 1. VCN security list: add ingress rules for TCP 80 and 443 from 0.0.0.0/0
#    (Networking -> Virtual Cloud Networks -> your VCN -> Security Lists)
# 2. The instance's own firewall:
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80 -j ACCEPT
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 443 -j ACCEPT
sudo netfilter-persistent save
```

### 2. Docker

```bash
sudo apt-get update && sudo apt-get install -y docker.io docker-compose-v2 git
sudo usermod -aG docker $USER && newgrp docker
```

### 3. The app

```bash
git clone https://github.com/Deepnar/presentation-forge.git
cd presentation-forge/docker
cp ../.env.example .env
```

Fill in `.env`. The three that are not optional:

```bash
openssl rand -base64 48   # -> FORGE_KEY_PEPPER
openssl rand -hex 32      # -> SEARXNG_SECRET
openssl rand -hex 24      # -> FORGE_POSTGRES_PASSWORD (hex: it goes into a URL)
                          # -> FORGE_DOMAIN, your hostname
```

For a site that others use, also set `BRAVE_SEARCH_API_KEY` or
`TAVILY_API_KEY`. The bundled SearXNG asks the public engines as a browser
would, and they refuse an address that asks for many people. The service with
the key is asked first and SearXNG stands behind it; Admin → Settings says
which are in use.

Projects live in the compose file's PostgreSQL service (`db`); accounts,
sessions and keys stay in SQLite on the `/data` volume. The app waits for the
database to be healthy, and answers 503 on project routes rather than fall
back to a file if it ever cannot reach it.

`FORGE_KEY_PEPPER` is enforced: hosted mode refuses to start without it rather
than fall back to the development constant, which is published in this
repository and would make per-user key encryption decorative.

Point your domain's A record at the instance's public IP, then:

```bash
docker compose -f docker-compose.app.yml --profile tls up -d
```

With `--build` instead, the first build takes a while — it downloads 21 font families and installs
LibreOffice and Chromium. Caddy gets a Let's Encrypt certificate on first
request.

**A model for everybody ("Auto").** Any server that speaks the OpenAI format can
be shared: vLLM, Ollama, LM Studio, a paid service. Its key goes in `.env` as
`FORGE_AUTO_API_KEY`, and its address in the volume's own `models.yaml`, under
`providers:`

```yaml
  auto:
    type: openai-compatible
    baseURL: http://192.168.1.20:8000/v1   # not localhost: that is the container
    apiKey: env:FORGE_AUTO_API_KEY
    label: Shared model
    models: [the-name-that-server-uses]
```

```bash
docker cp forge_app:/data/config/models.yaml models.yaml   # edit it, then
docker cp models.yaml forge_app:/data/config/models.yaml
docker compose -f docker-compose.app.yml restart forge
```

### 4. First boot

Sign in with `FORGE_ADMIN_EMAIL`. If that address had no account, one is seeded
from `FORGE_ADMIN_PASSWORD`; if it already existed, it is promoted to admin.

Then, in the app:

- **Settings → Deployment mode** should read HOSTED.
- **Admin → System** confirms the gateway, SearXNG and outbound email are
  reachable, and leads with the report template's state.
- Upload the institutional `.docx` template, from that same panel. Reports
  render by injecting content into a donor document. Until one is uploaded they
  are drawn on a plain one that ships with the app and names nobody.

  This one is the install's default. An account serving a different institution
  uploads its own under **Settings → Identity → Report template**, and its
  reports are drawn on that instead; everyone else falls through to the default
  and never has to think about it. Set the default to whichever institution the
  box mostly serves.
- **Fill in the default identity.** `config/identity.yaml` is gitignored, so a
  fresh box has none and any deck whose owner never opened Settings goes out
  under the shipped example's institution. Nothing fails when this is wrong —
  the deck renders, it just names the wrong college — so the boot log and
  `Admin → System` both report it until it is set.

**A fresh box has no accounts, and that is structural rather than remembered.**
Two separate things keep the development machine's account store off a
production one, because a note in this file would not have:

- `config/` is excluded from the Docker build context by default, with only
  `models.yaml` and `identity.example.yaml` re-included by name
  (`.dockerignore`). The account database lives at `config/forge.db` and carries
  password hashes, sessions, the encrypted BYOK vault and Auto usage; before
  this was inverted it was named nowhere and `COPY config ./config` put all of
  it in the image. `test/buildcontext.test.js` holds the property, so a
  stateful file invented later is excluded without anyone editing the rule.
- The runtime reads `/data/config` (`FORGE_CONFIG_DIR`), and `/data` is the
  named volume `forge_data`. A fresh deploy starts empty; the entrypoint seeds
  only the committed `*.yaml` templates into it.

So there is no reset step, and there should not be one. The two ways a dev
account store can still reach production are both deliberate acts: restoring a
backup taken from a development box, or bind-mounting a local directory over
`/data`. If you do either, `Admin → Users` is where you check who exists.

**Configure SMTP before you invite anybody.** It is optional to the code and not
optional to a real user:

- Without it **there is no password reset**. Someone who forgets their password
  and did not sign in with Google is locked out permanently — nothing in the app
  can help them, and the only fix is an admin editing the database.
- Without it **addresses are never confirmed**. New accounts are marked verified
  the moment they are created, because a gate whose only key is an email nobody
  can send is a locked door with no handle. With SMTP set, an unconfirmed
  account can sign in, browse and hold its own Cloud key, but cannot create or
  generate anything.
- Set `FORGE_PUBLIC_URL` alongside it. The links inside those messages are built
  from it, and a reset link pointing at `localhost` is useless in an inbox.

Accounts that already exist when this ships are grandfathered as confirmed, so
upgrading a running box does not lock out the people on it.

## Operating it

**Registration is open by default.** That is what you want for a public site,
but it means anyone can consume CPU and disk. The controls:

- `FORGE_AUTO_*` caps what one account may spend on the shared gateway.
- `FORGE_SWEEP_DAYS=30` deletes decks after a month of inactivity. On a free
  tier this is not optional — at 5–15 MB per deck, without it the disk fills.
- `FORGE_OPEN_REGISTRATION=0` closes signup entirely if it gets abused.

**All three are also settable from Admin → System → Operating controls**, and
take effect on the next request with no restart. Read the precedence before you
rely on either:

- A value set in the panel is written to `config/runtime.json` on the volume and
  **overrides the environment variable** until you reset it. That is what makes
  it changeable on a running box, and it is also the trap: editing your compose
  file and redeploying will not change a setting the panel has ever set. The
  panel marks any value that is shadowing an env var, and **Reset** hands the
  setting back to the environment.
- **Secrets are the other way round.** `FORGE_AUTO_API_KEY` in the environment
  always beats a key stored through the panel, so rotating the key in your
  deployment works without anyone remembering to clear a stored row.

**The gateway key can be stored from Admin → System** instead of being baked
into the environment — useful when the key is not yours to put in a compose
file. It is encrypted at rest, the panel never reads it back (only the last four
characters, to tell two keys apart), and **this requires `FORGE_KEY_PEPPER`**:
without it the encryption key is a constant published in this repository, and
hosted mode refuses to store anything rather than pretend.

**Storage is the constraint that will bite first**, not CPU. Watch it:

```bash
docker exec forge_app du -sh /data/decks /data/plate-cache
```

**Projects outlive their decks.** Once a generation has become a project, its
pictures, structure and sources are in the database, so the sweep deleting a
deck's directory (and its 5–15 MB of previews) leaves the project opening,
restyling and exporting as before (`test/v2-project-outlives-deck.test.js`).

**Backups.** Two things: the `/data` volume (accounts, keys, decks, brand
marks, the donor) and the project database.

```bash
docker run --rm -v docker_forge_data:/data -v "$PWD:/backup" \
  alpine tar czf /backup/forge-$(date +%F).tar.gz -C /data .
docker exec forge_pg pg_dump -U forge -Fc forge > forge-projects-$(date +%F).dump
```

**Moving an existing install's projects to PostgreSQL** (one that ran on
SQLite before the hosted default changed): with the new database up, from the
app container,

```bash
docker exec forge_app npm run projects:to-postgres            # dry run: what would move
docker exec forge_app npm run projects:to-postgres -- --apply # one transaction
```

It copies every V2 table, refuses a database that already holds projects, and
leaves the SQLite file in place — accounts stay there.

**Updating.**

```bash
git pull && docker compose -f docker-compose.app.yml --profile tls pull
docker compose -f docker-compose.app.yml --profile tls up -d
```

The volume is untouched by an update, so decks, accounts, brand marks and the
donor template all survive.

## Why TLS is not optional here

The session cookie that authenticates deck rasters and downloads is only marked
`Secure` on an HTTPS request. Deck previews and `.pptx` downloads load in `<img>`
and `<a download>` tags, which cannot carry an `Authorization` header, so the
cookie is their only credential. Serving over plain HTTP means that credential
travels in the clear on every image request.
