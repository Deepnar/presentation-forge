// Builds packages/core/icons.generated.ts from a Lucide checkout or package:
//   npm pack lucide-static && tar xzf lucide-static-*.tgz
//   node tools/icons.mjs <folder>/package
// Only the icons named here are taken. Every outline becomes moves, straight
// lines and curves, which is all a PowerPoint shape can hold.
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";

// name | what it is called | emoji it stands for
const CHOSEN = {
  Marks: `check|Tick|✔✓☑ ; circle-check|Done|✅ ; x|Cross|✖✕ ; circle-x|Wrong|❌⛔🚫 ; triangle-alert|Warning|⚠🚧 ; circle-alert|Important|❗‼🚨 ; circle-question-mark|Question|❓❔ ; info|Information|ℹ ; star|Star|⭐🌟✨★ ; heart|Heart|❤💙💚💛🧡💜 ; flag|Flag|🏁🚩 ; pin|Pin|📌 ; bookmark|Bookmark|🔖 ; tag|Tag|🏷 ; award|Award|🏅🎖🥇 ; trophy|Trophy|🏆 ; crown|Crown|👑 ; thumbs-up|Good|👍 ; thumbs-down|Bad|👎 ; badge-check|Approved| ; circle-plus|Add|➕ ; circle-minus|Take away|➖ ; sparkles|Sparkles|🎉 ; gem|Quality|💎 ; circle-dot|Point|🔵🔴🟢🟡🟠🟣⚪⚫🔘`,
  Ideas: `lightbulb|Idea|💡 ; brain|Brain|🧠 ; target|Target|🎯 ; key|Key|🔑🗝 ; puzzle|Part of it|🧩 ; rocket|Launch|🚀 ; compass|Direction|🧭 ; map|Plan|🗺 ; route|Route| ; telescope|Outlook|🔭 ; eye|See|👁👀 ; search|Search|🔍🔎 ; list-checks|Checklist|📋 ; pencil|Write|✏📝✍🖊 ; palette|Design|🎨 ; scissors|Cut|✂ ; link|Link|🔗 ; unlink|Broken link|⛓ ; layers|Layers|🗂 ; box|Box|📦 ; boxes|Parts| ; workflow|Process| ; git-branch|Branch| ; network|Network|🕸🌐 ; share-2|Spread| ; refresh-cw|Cycle|🔄♻🔁 ; repeat|Repeat| ; shuffle|Mix|🔀 ; filter|Filter| ; scale|Balance|⚖ ; gavel|Law| ; landmark|Institution|🏛 ; swords|Conflict|⚔ ; shield|Protection|🛡 ; shield-check|Safe|🔰 ; lock|Locked|🔒🔐 ; lock-open|Open|🔓`,
  "Data and time": `chart-column|Column chart|📊 ; chart-line|Line chart| ; chart-pie|Pie chart| ; trending-up|Growth|📈 ; trending-down|Decline|📉 ; activity|Activity|💓 ; gauge|Gauge|🎛 ; percent|Percent| ; hash|Number|🔢#️ ; calculator|Calculator|🧮 ; sigma|Sum|➗ ; ruler|Measure|📏📐 ; table-2|Table| ; database|Database|🗄 ; clock|Clock|🕒🕐🕑🕓🕔🕕⏰⏱ ; timer|Timer|⏲ ; hourglass|Waiting|⏳⌛ ; calendar|Calendar|📅📆🗓 ; history|History|📜 ; zap|Fast|⚡ ; coins|Money|💰🪙 ; banknote|Cash|💵💸💴💶💷 ; indian-rupee|Rupee| ; dollar-sign|Dollar|💲 ; credit-card|Card|💳 ; piggy-bank|Savings|🐖 ; wallet|Wallet|👛 ; receipt|Bill|🧾 ; shopping-cart|Shopping|🛒🛍 ; briefcase|Business|💼`,
  Science: `microscope|Microscope|🔬 ; flask-conical|Chemistry|⚗ ; test-tube|Test tube|🧪 ; dna|DNA|🧬 ; atom|Atom|⚛ ; magnet|Magnet|🧲 ; orbit|Orbit|🪐 ; satellite|Satellite|🛰📡 ; thermometer|Temperature|🌡 ; droplet|Water|💧 ; droplets|Liquid|💦 ; waves|Waves|🌊 ; flame|Fire|🔥 ; snowflake|Cold|❄☃ ; sun|Sun|☀🌞 ; moon|Moon|🌙🌕 ; cloud|Cloud|☁ ; cloud-rain|Rain|🌧☔ ; cloud-lightning|Storm|⛈🌩 ; wind|Wind|💨🌬 ; tornado|Whirl|🌪 ; mountain|Mountain|⛰🏔🌋 ; leaf|Leaf|🍃🍀 ; sprout|Plant|🌱🌿 ; tree-pine|Tree|🌲 ; trees|Forest|🌳 ; wheat|Crop|🌾 ; flower|Flower|🌸🌼🌷 ; bug|Insect|🐛🐜🐞 ; bird|Bird|🐦 ; fish|Fish|🐟🐠 ; paw-print|Animal|🐾🐕🐈 ; bone|Bone|🦴 ; recycle|Recycle| ; sun-medium|Light|🔆 ; wind-arrow-down|Pressure|`,
  "Machines and power": `cog|Gear|⚙ ; settings|Settings| ; wrench|Tools|🔧🛠 ; hammer|Build|🔨⚒ ; factory|Factory|🏭 ; plug|Plug|🔌 ; plug-zap|Charging| ; battery-charging|Battery|🔋 ; battery-low|Low battery|🪫 ; fuel|Fuel|⛽🛢 ; fan|Fan| ; dam|Dam| ; solar-panel|Solar panel| ; utility-pole|Grid| ; radiation|Radiation|☢ ; biohazard|Biohazard|☣ ; cpu|Processor| ; circuit-board|Circuit| ; memory-stick|Memory| ; hard-drive|Storage|💾💽 ; server|Server| ; monitor|Computer|🖥💻 ; laptop|Laptop| ; smartphone|Phone|📱 ; keyboard|Keyboard|⌨ ; mouse|Mouse|🖱 ; printer|Printer|🖨 ; bot|Robot|🤖 ; code|Code|👨‍💻👩‍💻 ; terminal|Command line| ; wifi|Wireless|📶 ; bluetooth|Bluetooth| ; radio-tower|Signal| ; cloud-upload|Upload|📤 ; download|Download|📥⬇ ; scan|Scan| ; fingerprint|Identity| ; qr-code|Code to scan|`,
  "People and health": `user|Person|👤🙋🧑👨👩 ; users|People|👥👪 ; user-check|Member| ; user-plus|Join| ; handshake|Agreement|🤝 ; hand-helping|Help|🤲🆘 ; baby|Child|👶🧒 ; accessibility|Access|♿ ; smile|Happy|😀😊🙂 ; frown|Unhappy|😞😟🙁 ; message-circle|Talk|💬 ; messages-square|Discussion|🗨🗣 ; megaphone|Announce|📣📢 ; mic|Speak|🎤🎙 ; ear|Listen|👂 ; hand|Stop|✋🖐 ; footprints|Steps|👣 ; heart-pulse|Heartbeat| ; stethoscope|Doctor|🩺👨‍⚕️👩‍⚕️ ; hospital|Hospital|🏥 ; pill|Medicine|💊 ; syringe|Injection|💉 ; bandage|Injury|🩹 ; ambulance|Ambulance|🚑 ; dumbbell|Exercise|🏋💪 ; bed|Rest|🛏😴 ; apple|Healthy food|🍎 ; utensils|Food|🍽🍴 ; coffee|Break|☕ ; vote|Vote|🗳`,
  "Learning and places": `graduation-cap|Graduate|🎓 ; school|School|🏫 ; university|University| ; book-open|Open book|📖 ; book|Book|📕📗📘📙📔 ; library|Books|📚 ; notebook-pen|Notes|📓📒 ; file-text|Document|📄📃📑 ; folder|Folder|📁📂 ; newspaper|News|📰🗞 ; quote|Quote| ; languages|Languages|🈯 ; presentation|Presentation| ; house|Home|🏠🏡 ; building-2|Office|🏢🏬 ; store|Shop|🏪 ; hotel|Hotel|🏨 ; tent|Camp|⛺ ; globe|World|🌏 ; earth|Earth|🌍🌎 ; map-pin|Place|📍 ; signpost|Signpost|🪧 ; car|Car|🚗🚙 ; bus|Bus|🚌 ; train-front|Train|🚆🚄🚂🚇 ; bike|Bicycle|🚲🚴 ; truck|Delivery|🚚🚛 ; ship|Ship|🚢⛴ ; plane|Plane|✈🛫 ; anchor|Anchor|⚓ ; traffic-cone|Works| ; camera|Camera|📷📸 ; image|Picture|🖼 ; film|Film|🎬🎞🎥 ; music|Music|🎵🎶 ; play|Play|▶ ; gamepad-2|Game|🎮 ; gift|Gift|🎁 ; mail|Mail|✉📧📩 ; phone|Call|📞☎ ; bell|Reminder|🔔 ; umbrella|Cover|☂`,
  Arrows: `arrow-right|Right|➡→ ; arrow-left|Left|⬅ ; arrow-up|Up|⬆🔼 ; arrow-down|Down|🔽 ; arrow-left-right|Both ways|↔ ; arrow-up-right|Outward|↗ ; corner-down-right|Leads to|↪ ; move|All ways| ; maximize-2|Larger| ; minimize-2|Smaller| ; circle-arrow-right|Go on| ; log-in|Enter| ; log-out|Leave| ; undo-2|Back|↩🔙`,
};

// Words the set itself leaves out.
const MORE = {
  waves: "water sea ocean tide river", history: "past before old", music: "song note sound audio", filter: "sieve sort funnel", "triangle-alert": "warning danger caution hazard risk", "circle-alert": "important warning notice",
  unlink: "broken apart separate", hash: "number count", dam: "hydro barrage tidal river sea", server: "computer data hosting", moon: "sleep space", "cloud-rain": "climate monsoon", "sun-medium": "light day", recycle: "reuse waste circular",
  fingerprint: "identity security unique biometric", accessibility: "disabled wheelchair inclusive", smile: "happy face good glad", frown: "sad face bad unhappy", quote: "said words", "building-2": "office company tower city", bike: "cycle ride transport",
  plane: "flight travel fly transport", anchor: "sea harbour base", image: "picture gallery", "gamepad-2": "game play", phone: "call mobile telephone", move: "drag direction", bluetooth: "signal short range", folder: "files", laptop: "code work", repeat: "again cycle",
  wind: "energy turbine", turbine: "wind", fan: "wind turbine blades cooling", "utility-pole": "power electricity line", droplet: "rain liquid", users: "team group class audience", user: "someone student", "graduation-cap": "student degree college", zap: "electricity power energy lightning quick",
};

const num = (n) => String(Math.round(n * 100) / 100).replace(/^(-?)0\./, "$1.");

function arc(x1, y1, rx, ry, turn, large, sweep, x2, y2) {
  if (!rx || !ry) return [[x1, y1, x2, y2, x2, y2]];
  const phi = (turn * Math.PI) / 180, c = Math.cos(phi), s = Math.sin(phi);
  const dx = (x1 - x2) / 2, dy = (y1 - y2) / 2, x = c * dx + s * dy, y = -s * dx + c * dy;
  rx = Math.abs(rx); ry = Math.abs(ry);
  const grow = (x * x) / (rx * rx) + (y * y) / (ry * ry);
  if (grow > 1) { rx *= Math.sqrt(grow); ry *= Math.sqrt(grow); }
  const under = rx * rx * y * y + ry * ry * x * x, k = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, (rx * rx * ry * ry - under) / under));
  const cx1 = (k * rx * y) / ry, cy1 = (-k * ry * x) / rx, cx = c * cx1 - s * cy1 + (x1 + x2) / 2, cy = s * cx1 + c * cy1 + (y1 + y2) / 2;
  const from = Math.atan2((y - cy1) / ry, (x - cx1) / rx);
  let by = Math.atan2((-y - cy1) / ry, (-x - cx1) / rx) - from;
  if (!sweep && by > 0) by -= 2 * Math.PI; else if (sweep && by < 0) by += 2 * Math.PI;
  const parts = Math.max(1, Math.ceil(Math.abs(by) / (Math.PI / 2) - 1e-6)), step = by / parts, h = (4 / 3) * Math.tan(step / 4);
  const at = (px, py) => [c * rx * px - s * ry * py + cx, s * rx * px + c * ry * py + cy];
  return Array.from({ length: parts }, (_, i) => {
    const a = from + i * step, b = a + step;
    return [...at(Math.cos(a) - h * Math.sin(a), Math.sin(a) + h * Math.cos(a)), ...at(Math.cos(b) + h * Math.sin(b), Math.sin(b) - h * Math.cos(b)), ...at(Math.cos(b), Math.sin(b))];
  });
}

/** Any path as absolute M, L, C and Z. */
function plain(d) {
  const out = [], words = d.match(/[a-zA-Z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/g);
  let i = 0, cmd = "", x = 0, y = 0, sx = 0, sy = 0, cx = null, cy = null, qx = null, qy = null;
  // The two flags of an arc may be written with nothing between them and what follows.
  const n = () => Number(words[i++]);
  const flag = () => { const w = words[i]; if (w.length > 1) { words[i] = w.slice(1); return Number(w[0]); } i++; return Number(w); };
  const curve = (a, b, c, e, X, Y) => { out.push(`C${[a, b, c, e, X, Y].map(num).join(" ")}`); x = X; y = Y; };
  while (i < words.length) {
    if (/[a-zA-Z]/.test(words[i])) cmd = words[i++];
    const rel = cmd === cmd.toLowerCase(), ox = rel ? x : 0, oy = rel ? y : 0, C = cmd.toUpperCase();
    const keepC = C === "C" || C === "S", keepQ = C === "Q" || C === "T";
    if (C === "M") { x = ox + n(); y = oy + n(); sx = x; sy = y; out.push(`M${num(x)} ${num(y)}`); cmd = rel ? "l" : "L"; }
    else if (C === "L") { x = ox + n(); y = oy + n(); out.push(`L${num(x)} ${num(y)}`); }
    else if (C === "H") { x = ox + n(); out.push(`L${num(x)} ${num(y)}`); }
    else if (C === "V") { y = oy + n(); out.push(`L${num(x)} ${num(y)}`); }
    else if (C === "C") { const p = [n(), n(), n(), n(), n(), n()].map((v, k) => v + (k % 2 ? oy : ox)); cx = p[2]; cy = p[3]; curve(...p); }
    else if (C === "S") { const p = [n(), n(), n(), n()].map((v, k) => v + (k % 2 ? oy : ox)), a = cx === null ? x : 2 * x - cx, b = cy === null ? y : 2 * y - cy; cx = p[0]; cy = p[1]; curve(a, b, ...p); }
    else if (keepQ) {
      const a = C === "Q" ? ox + n() : qx === null ? x : 2 * x - qx, b = C === "Q" ? oy + n() : qy === null ? y : 2 * y - qy, X = ox + n(), Y = oy + n();
      qx = a; qy = b; curve(x + (2 / 3) * (a - x), y + (2 / 3) * (b - y), X + (2 / 3) * (a - X), Y + (2 / 3) * (b - Y), X, Y);
    } else if (C === "A") { const rx = n(), ry = n(), turn = n(), large = flag(), sweep = flag(), X = ox + n(), Y = oy + n(); for (const p of arc(x, y, rx, ry, turn, large, sweep, X, Y)) curve(...p); x = X; y = Y; }
    else if (C === "Z") { out.push("Z"); x = sx; y = sy; }
    else throw new Error(`a path command nobody handles: ${cmd}`);
    if (!keepC) { cx = null; cy = null; } if (!keepQ) { qx = null; qy = null; }
  }
  return out.join("");
}

const attrs = (tag) => Object.fromEntries([...tag.matchAll(/([\w-]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));
const oval = (cx, cy, rx, ry) => `M${cx - rx} ${cy}A${rx} ${ry} 0 1 1 ${cx + rx} ${cy}A${rx} ${ry} 0 1 1 ${cx - rx} ${cy}Z`;
function outline(svg) {
  const body = svg.replace(/<!--[\s\S]*?-->/g, "").replace(/^[\s\S]*?<svg[^>]*>/, "");
  return [...body.matchAll(/<(\w+)([^>]*?)\/?>/g)].map(([, name, rest]) => {
    const a = attrs(rest), v = (k) => Number(a[k] ?? 0);
    if (name === "path") return a.d;
    if (name === "circle") return oval(v("cx"), v("cy"), v("r"), v("r"));
    if (name === "ellipse") return oval(v("cx"), v("cy"), v("rx"), v("ry"));
    if (name === "line") return `M${a.x1} ${a.y1}L${a.x2} ${a.y2}`;
    if (name === "polyline" || name === "polygon") return `M${a.points.trim().replace(/\s+/g, " ")}${name === "polygon" ? "Z" : ""}`;
    if (name === "rect") {
      const x = v("x"), y = v("y"), w = v("width"), h = v("height"), r = Math.min(v("rx") || v("ry"), w / 2, h / 2);
      return r ? `M${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}V${y + h - r}A${r} ${r} 0 0 1 ${x + w - r} ${y + h}H${x + r}A${r} ${r} 0 0 1 ${x} ${y + h - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z` : `M${x} ${y}H${x + w}V${y + h}H${x}Z`;
    }
    throw new Error(`an element nobody handles: ${name}`);
  }).map(plain).join("");
}

const from = process.argv[2];
if (!from) { console.error("node tools/icons.mjs <lucide-static folder>"); process.exit(1); }
const tags = JSON.parse(await readFile(path.join(from, "tags.json"), "utf8")), { version } = JSON.parse(await readFile(path.join(from, "package.json"), "utf8"));
const rows = [], missing = [], seen = new Map();
for (const [group, list] of Object.entries(CHOSEN)) for (const entry of list.split(" ; ")) {
  const [name, label, emoji = ""] = entry.split("|").map((s) => s.trim());
  const svg = await readFile(path.join(from, "icons", `${name}.svg`), "utf8").catch(() => null);
  if (!svg) { missing.push(name); continue; }
  const stands = [...new Intl.Segmenter("en", { granularity: "grapheme" }).segment(emoji)].map((s) => s.segment.replace(/\uFE0F/g, "")).filter(Boolean);
  for (const e of stands) { if (seen.has(e)) throw new Error(`${e} stands for both ${seen.get(e)} and ${name}`); seen.set(e, name); }
  const words = [...new Set([...(MORE[name] ?? "").split(" "), ...name.split("-"), ...(tags[name] ?? []).flatMap((t) => t.toLowerCase().split(/[^a-z]+/))])].filter((w) => w.length > 2 && w !== label.toLowerCase()).slice(0, 20).join(" ");
  rows.push(`  ${JSON.stringify(name)}: ${JSON.stringify({ label, group, words, ...(stands.length ? { emoji: stands.join(" ") } : {}), d: outline(svg) })},`);
}
if (missing.length) { console.error(`not in this Lucide: ${missing.join(", ")}`); process.exit(1); }
await writeFile(new URL("../packages/core/icons.generated.ts", import.meta.url), `// Generated by tools/icons.mjs from Lucide ${version}. Do not edit.
// Lucide is under the ISC licence, Copyright (c) Lucide Icons and Contributors;
// some of its icons come from Feather, MIT, Copyright (c) Cole Bemis.
// Each outline is strokes on a 24 by 24 square, as absolute M, L, C and Z.
export interface IconData { label: string; group: string; words: string; emoji?: string; d: string }
export const ICON_DATA: Record<string, IconData> = {
${rows.join("\n")}
};
`);
console.log(`${rows.length} icons, standing for ${seen.size} emoji`);
