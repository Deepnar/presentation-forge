export function randomBytes(n) {
  const bytes = crypto.getRandomValues(new Uint8Array(n));
  return Object.assign(bytes, { toString: () => [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("") });
}
