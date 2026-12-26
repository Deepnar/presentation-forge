// The only files the shared code still opens are schemas next to it, by address.
export async function readFile(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`could not read ${url}`);
  return res.text();
}
const none = () => { throw new Error("there is no disk here"); };
export { none as writeFile, none as rm };
