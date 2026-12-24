// The built interface, as small as the browser can take it and kept by it for
// as long as its name stands: a file in assets/ carries a hash of what is in
// it, so a new version is a new name. The page itself is asked for every time.
import { readdir } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { brotliCompress, constants, gzip } from "node:zlib";
import express from "express";

const KINDS = [["br", ".br"], ["gzip", ".gz"]];
const YEAR = "public, max-age=31536000, immutable";

/** Serves `directory`; a file written beside its `.br` or `.gz` goes out as that. */
export async function builtUi(directory) {
  const there = new Set((await readdir(directory, { recursive: true })).map((f) => `/${f.split(path.sep).join("/")}`));
  const plain = express.static(directory, { index: false, setHeaders: (res, file) => {
    res.setHeader("Cache-Control", file.startsWith(path.join(directory, "assets") + path.sep) ? YEAR : "no-cache");
  } });
  return (req, res, next) => {
    if (req.method !== "GET" && req.method !== "HEAD") return next();
    const name = req.path === "/" ? "/index.html" : req.path;
    const kinds = KINDS.filter(([, end]) => there.has(name + end));
    if (!kinds.length) return plain(req, res, next);
    res.vary("Accept-Encoding");
    // Our order, not the browser's: it names gzip first and means nothing by it.
    const kind = kinds.find(([k]) => req.acceptsEncodings(k));
    if (kind) {
      res.type(path.extname(name));
      res.setHeader("Content-Encoding", kind[0]);
    }
    return res.sendFile(name + (kind?.[1] ?? ""), { root: directory, cacheControl: false, headers: { "Cache-Control": name.startsWith("/assets/") ? YEAR : "no-cache" } }, (err) => {
      if (!err || res.headersSent) return;
      // The interface is being built again under a running server.
      res.removeHeader("Content-Encoding");
      if (err.code === "ENOENT") plain(req, res, next); else next(err);
    });
  };
}

const br = promisify(brotliCompress), gz = promisify(gzip);
const WORTH_IT = 2048;
const here = (ip) => ip === "127.0.0.1" || ip === "::1" || ip === "::ffff:127.0.0.1";

/** Answers in JSON squeezed on the way out: a long deck is megabytes of it.
 *  Not to this same machine, where it would only cost time, and not behind a
 *  proxy, which does it itself. */
export function smallerJson(req, res, next) {
  const kind = here(req.socket.remoteAddress) || req.headers["x-forwarded-for"] ? false : ["br", "gzip"].find((k) => req.acceptsEncodings(k));
  if (!kind) return next();
  const send = res.send.bind(res);
  res.send = (body) => {
    if (typeof body !== "string" || body.length < WORTH_IT || res.getHeader("Content-Encoding") || !/json/.test(String(res.getHeader("Content-Type") ?? ""))) return send(body);
    const work = kind === "br" ? br(body, { params: { [constants.BROTLI_PARAM_QUALITY]: 4 } }) : gz(body, { level: 5 });
    work.then((small) => {
      if (res.destroyed || res.headersSent) return;
      res.vary("Accept-Encoding");
      res.setHeader("Content-Encoding", kind);
      send(small);
    }, () => { if (!res.headersSent) send(body); });
    return res;
  };
  next();
}
