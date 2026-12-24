// The line over an empty chat. Each new chat gets another one.
const LINES = [
  (n) => `What are you presenting${n}?`,
  (n) => `What’s the talk about${n}?`,
  (n) => `What’s next on stage${n}?`,
  (n) => `Which topic is it today${n}?`,
  (n) => `What do they need to know${n}?`,
  (n) => `Got something due${n}?`,
  (n) => `What’s the story this time${n}?`,
  (n) => `Ready when you are${n}.`,
];
const hello = (hour) => (hour < 5 ? "Still up" : hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening");

/** One line, never the one shown last. `after` is that one's number. */
export function opener(name, { after = -1, pick = Math.random(), hour = new Date().getHours() } = {}) {
  const all = LINES.length + 1, at = (after + 1 + Math.floor(pick * (all - 1))) % all, n = name ? `, ${name}` : "";
  return { at, text: at === LINES.length ? `${hello(hour)}${n}${hour < 5 ? "? What’s it about?" : ". What’s the topic?"}` : LINES[at](n) };
}
