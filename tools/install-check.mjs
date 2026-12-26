#!/usr/bin/env node
// Is a fresh install whole? `make` signs up on it, makes a chart slide and
// downloads it as PowerPoint and PDF; `again`, after the containers were
// removed and started anew, expects the account and the slide to be there.
// For an empty install only: it takes the owner's place.
const base = process.env.FORGE_CHECK_URL ?? "http://localhost:8090", step = process.argv[2];
const who = { name: "Install check", email: "check@install.example", password: "a-long-enough-password-1" };

async function call(path, { token, body, method = body ? "POST" : "GET" } = {}) {
  const res = await fetch(base + path, { method, body: body && JSON.stringify(body), signal: AbortSignal.timeout(120_000), headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) } });
  if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${(await res.text()).slice(0, 300)}`);
  return res;
}
const json = async (...args) => (await call(...args)).json();

if (step === "make") {
  // A hosted site makes the account and leaves the signing in to the person.
  const token = (await json("/api/auth/register", { body: who })).token ?? (await json("/api/auth/login", { body: who })).token;
  const made = await json("/api/v2/projects/from-slide-type", { token, body: { title: "Install check", type: "chart", theme: "warm-humanist" } });
  const id = made.project?.id ?? made.id;
  for (const [format, start] of [["pptx", "PK"], ["pdf", "%PDF"]]) {
    const bytes = Buffer.from(await (await call(`/api/v2/projects/${id}/download/${format}`, { token })).arrayBuffer());
    if (!bytes.subarray(0, 4).toString("latin1").startsWith(start)) throw new Error(`the ${format} is not one`);
    console.log(`  ${format}: ${bytes.length} bytes`);
  }
} else if (step === "again") {
  const { token } = await json("/api/auth/login", { body: who });
  const { projects } = await json("/api/v2/projects", { token });
  if (projects.length !== 1 || projects[0].title !== "Install check") throw new Error(`expected the one presentation, found ${projects.length}`);
  console.log("  the account and the presentation are still there");
} else throw new Error("make or again?");
