// What Forge's own code asks of Node's Buffer, given to it by swap-plugin.js.
// Never a global: JSZip takes one for Node and changes how it works.
class Bytes extends Uint8Array {
  toString(how) {
    if (how !== "base64") return new TextDecoder().decode(this);
    let out = "";
    for (let i = 0; i < this.length; i += 0x8000) out += String.fromCharCode(...this.subarray(i, i + 0x8000));
    return btoa(out);
  }
}
export const Buffer = {
  byteLength: (text) => new TextEncoder().encode(text).length,
  from: (value, how) => (typeof value === "string"
    ? how === "base64" ? Bytes.from(atob(value), (c) => c.charCodeAt(0)) : Bytes.from(new TextEncoder().encode(value))
    : Bytes.from(value)),
};
