// Only the public web, checked on the address that is really connected to: a
// name that answers with a public one first and a private one after gains
// nothing.
import { lookup } from "node:dns";
import { isInside } from "./connection.js";

export const NOT_PUBLIC = "it is not an address on the public web";

/** A `lookup` for http.get and https.get that finds nothing inside. */
export const publicOnly = (host, options, done) => lookup(host, { ...options, all: true }, (err, found) => {
  if (err) return done(err);
  if (found.some((a) => isInside(a.address))) return done(Object.assign(new Error(NOT_PUBLIC), { why: NOT_PUBLIC }));
  return options.all ? done(null, found) : done(null, found[0].address, found[0].family);
});
