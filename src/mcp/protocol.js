// The Model Context Protocol, as much of it as a server of tools needs, for
// both kinds of client: those of 2026-07-28, where every request says its own
// version, and the older ones that open with `initialize`. Written out rather
// than taken from the SDK, which brings a second web framework with it.
// https://modelcontextprotocol.io/specification/2026-07-28

export const MODERN = ["2026-07-28"];
export const LEGACY = ["2025-11-25", "2025-06-18", "2025-03-26"];
const META = "io.modelcontextprotocol/";
const DAY = 24 * 60 * 60 * 1000;

const CODES = { parse: -32700, request: -32600, method: -32601, params: -32602, internal: -32603, headers: -32020, version: -32022 };
const refusal = (id, code, message, data) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message, ...(data ? { data } : {}) } });

/** The HTTP status an answer goes out with. */
export function statusOf(answer) {
  const code = answer?.error?.code;
  if (code === CODES.method) return 404;
  return [CODES.headers, CODES.version, CODES.parse, CODES.request].includes(code) ? 400 : 200;
}

/**
 * One message answered, or null for one that wants no answer.
 * `server`: { info, instructions, tools: [...], call(name, args) -> result }.
 * `headers`: a lower-case reader of the request's HTTP headers, absent on stdio.
 */
export async function answer(message, server, { headers = null } = {}) {
  if (!message || typeof message !== "object" || Array.isArray(message) || message.jsonrpc !== "2.0" || typeof message.method !== "string") {
    return refusal(message?.id, CODES.request, "a request must be one JSON-RPC 2.0 object");
  }
  const { id, method, params = {} } = message;
  if (id === undefined || id === null) return null;

  const said = params?._meta?.[`${META}protocolVersion`];
  const modern = said !== undefined || method === "server/discover";
  if (modern && !MODERN.includes(said)) {
    return refusal(id, CODES.version, "Unsupported protocol version", { supported: [...MODERN, ...LEGACY], requested: said ?? null });
  }
  if (modern && headers) {
    const wants = { "mcp-protocol-version": said, "mcp-method": method, ...(method === "tools/call" ? { "mcp-name": params.name } : {}) };
    for (const [name, value] of Object.entries(wants)) {
      if (headers(name) !== value) return refusal(id, CODES.headers, `Header mismatch: ${name} does not say what the body says`);
    }
  }
  const done = (result) => ({ jsonrpc: "2.0", id, result: modern ? { resultType: "complete", ...result, _meta: { [`${META}serverInfo`]: server.info } } : result });
  const kept = modern ? { ttlMs: DAY, cacheScope: "private" } : {};

  switch (method) {
    case "server/discover":
      return done({ supportedVersions: [...MODERN, ...LEGACY], capabilities: { tools: {} }, instructions: server.instructions, ...kept });
    case "initialize":
      return done({ protocolVersion: LEGACY.includes(params.protocolVersion) ? params.protocolVersion : LEGACY[0], capabilities: { tools: {} }, serverInfo: server.info, instructions: server.instructions });
    case "ping":
      return done({});
    case "tools/list":
      return done({ tools: server.tools, ...kept });
    case "tools/call": {
      if (!server.tools.some((t) => t.name === params.name)) return refusal(id, CODES.params, `Unknown tool: ${params.name}`);
      try {
        return done(await server.call(params.name, params.arguments ?? {}));
      } catch (error) {
        // What went wrong is for the model to read and put right.
        if (!error?.code) console.error(`mcp ${params.name}:`, error);
        return done({ content: [{ type: "text", text: error?.code ? error.message : "Something went wrong in Presentation Forge. The presentation was not changed." }], isError: true });
      }
    }
    default:
      return refusal(id, CODES.method, `Method not found: ${method}`);
  }
}
