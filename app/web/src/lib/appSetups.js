// What each app has to be told to work here, ready to paste.
const json = (value) => JSON.stringify(value, null, 2);

/** One entry for each app, with the key in it when there is one to show. */
export function appSetups({ address, program, key }) {
  const Authorization = `Bearer ${key ?? "YOUR_KEY"}`;
  return [
    { id: "claude-code", label: "Claude Code", how: "Run this once in a terminal.", text: `claude mcp add --transport http forge ${address} --header "Authorization: ${Authorization}"` },
    // It starts a program and does not call addresses on this computer, so the
    // small one that comes with Forge passes its messages on.
    ...(program ? [{ id: "claude-desktop", label: "Claude Desktop", how: "In Settings, Developer, Edit Config, add this and restart the app.", text: json({ mcpServers: { forge: { command: "node", args: [program], env: { FORGE_KEY: key ?? "YOUR_KEY", FORGE_URL: address.replace(/\/mcp$/, "") } } } }) }] : []),
    { id: "cursor", label: "Cursor", how: "Put this in ~/.cursor/mcp.json.", text: json({ mcpServers: { forge: { url: address, headers: { Authorization } } } }) },
    { id: "vscode", label: "VS Code", how: "Put this in .vscode/mcp.json in your folder.", text: json({ servers: { forge: { type: "http", url: address, headers: { Authorization } } } }) },
    { id: "gemini", label: "Gemini", how: "Run this once in a terminal.", text: `gemini mcp add --transport http --header "Authorization: ${Authorization}" forge ${address}` },
    { id: "other", label: "Other", how: "Any app that can use an MCP server over HTTP needs this address and this header.", text: `${address}\nAuthorization: ${Authorization}` },
  ];
}
