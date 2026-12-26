#!/usr/bin/env node
// For apps that start a program instead of calling an address: passes each
// message on to a running Forge and its answer back. It needs nothing
// installed beside Node, so it can be copied out of the repository.
//   FORGE_KEY=forge_... FORGE_URL=http://localhost:5174 node src/mcp/stdio.js
import { createInterface } from "node:readline";

const KEY = process.env.FORGE_KEY ?? "", URL_ = `${(process.env.FORGE_URL ?? "http://localhost:5174").replace(/\/+$/, "")}/mcp`;
const VERSION = "io.modelcontextprotocol/protocolVersion";
const reply = (message) => process.stdout.write(`${JSON.stringify(message)}\n`);
const cannot = (id, message) => ({ jsonrpc: "2.0", id, error: { code: -32000, message } });

createInterface({ input: process.stdin }).on("line", async (line) => {
  if (!line.trim()) return;
  let message;
  try { message = JSON.parse(line); } catch { return reply({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }); }
  const id = message?.id ?? null, version = message?.params?._meta?.[VERSION];
  try {
    const res = await fetch(URL_, {
      method: "POST", body: line, signal: AbortSignal.timeout(120_000),
      headers: {
        "content-type": "application/json", accept: "application/json, text/event-stream", authorization: `Bearer ${KEY}`,
        ...(version ? { "mcp-protocol-version": version, "mcp-method": message.method, ...(message.method === "tools/call" ? { "mcp-name": String(message.params?.name) } : {}) } : {}),
      },
    });
    if (id === null) return;
    reply({ ...(await res.json()), id });
  } catch (error) {
    if (id !== null) reply(cannot(id, error.name === "TimeoutError" ? "Presentation Forge took too long to answer." : `Presentation Forge is not running at ${URL_}. Start it, then try again.`));
  }
});
