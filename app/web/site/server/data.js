// What build.mjs prepared, read once each.
const read = new Map();
export function data(name) {
  if (!read.has(name)) {
    read.set(name, fetch(`./trial/${name}.json`).then((r) => {
      if (!r.ok) throw new Error(`the trial's ${name} could not be loaded`);
      return r.json();
    }).catch((err) => { read.delete(name); throw err; }));
  }
  return read.get(name);
}
