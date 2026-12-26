// The keys the editor answers to, said once for its menus and its list.
export const MOD = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform ?? "") ? "⌘" : "Ctrl+";

export const SHORTCUTS = [
  ["What is selected", [["Copy", `${MOD}C`], ["Cut", `${MOD}X`], ["Paste", `${MOD}V`], ["Duplicate", `${MOD}D`], ["Delete", "Del"], ["Copy style", `${MOD}Shift+C`], ["Paste style", `${MOD}Shift+V`], ["Group", `${MOD}G`], ["Ungroup", `${MOD}Shift+G`], ["Move a little", "Arrows"], ["Move more", "Shift+Arrows"], ["Edit the text", "Enter"]]],
  ["The slide", [["Select all", `${MOD}A`], ["Next thing", "Tab"], ["Select nothing", "Esc"], ["Find", `${MOD}F`], ["Replace", `${MOD}H`], ["Undo", `${MOD}Z`], ["Redo", `${MOD}Shift+Z`], ["Keep the text", `${MOD}Enter`], ["Zoom in, out", "+  −"], ["Fit", "0"], ["Rulers and guides", "Shift+R"]]],
  ["Slides", [["Next, previous", "→  ←"], ["The same, whatever is selected", "PgDn  PgUp"], ["First, last", "Home  End"], ["Move a slide", "Alt+↑  Alt+↓"]]],
  ["Presenting", [["Next, previous", "→  ←"], ["Notes", "N"], ["Speaker view", "S"], ["Pointer", "L"], ["Pen, clear it", "P  E"], ["Black screen", "B"], ["Full screen", "F"], ["Stop", "Esc"]]],
];
