import { DatabaseSync } from "node:sqlite";
import { randomBytes, createHmac } from "node:crypto";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { termsUrl } from "../src/model.js";
import { validContactEmail } from "../src/contact.js";

const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css",
  ".js": "text/javascript",
  ".webp": "image/webp",
  ".png": "image/png",
  ".woff2": "font/woff2",
  ".svg": "image/svg+xml",
  ".zip": "application/zip",
};
function fail(status, message) {
  throw Object.assign(new Error(message), { status });
}
function field(value, max, label) {
  if (typeof value !== "string" || !value.trim() || value.length > max)
    fail(400, "Enter a valid " + label + ".");
  return value.trim();
}
async function jsonBody(req) {
  if (!/^application\/json(?:;|$)/i.test(req.headers["content-type"] || ""))
    fail(415, "Send a JSON request.");
  let total = 0;
  const chunks = [];
  for await (const chunk of req) {
    total += chunk.length;
    if (total > 64000) fail(413, "Request is too long.");
    chunks.push(chunk);
  }
  try {
    const obj = JSON.parse(Buffer.concat(chunks).toString());
    if (obj && typeof obj === "object" && !Array.isArray(obj)) return obj;
  } catch {}
  fail(400, "Invalid request.");
}
export function makeServer({ database, root, publicOrigin }) {
  const db = new DatabaseSync(database);
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
    CREATE TABLE IF NOT EXISTS config(key TEXT PRIMARY KEY,value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS petitions(id TEXT PRIMARY KEY, change_key TEXT NOT NULL, data TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS changes ON petitions(change_key);
    CREATE TABLE IF NOT EXISTS signatures(petition TEXT REFERENCES petitions(id), email_key TEXT, PRIMARY KEY(petition,email_key));`);
  db.prepare("INSERT OR IGNORE INTO config VALUES (?,?)").run(
    "secret",
    randomBytes(32).toString("hex"),
  );
  const secret = db
    .prepare("SELECT value FROM config WHERE key=?")
    .get("secret").value;
  const query =
    "SELECT p.id, p.data, (SELECT COUNT(*) FROM signatures WHERE petition=p.id) AS count FROM petitions p";
  const unpack = (row) => ({
    ...JSON.parse(row.data),
    id: row.id,
    count: row.count,
  });
  const load = (id) => {
    const row = db.prepare(query + " WHERE p.id=?").get(id);
    if (!row) fail(404, "Petition could not be found.");
    return unpack(row);
  };
  const server = createServer(async (req, res) => {
    const send = (status, data) => {
      res.writeHead(status, {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      });
      res.end(JSON.stringify(data));
    };
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; frame-ancestors 'none'; base-uri 'self'",
    );
    try {
      const u = new URL(req.url, "http://localhost"),
        path = u.pathname;
      if (
        publicOrigin &&
        req.headers.host !== new URL(publicOrigin).host &&
        !["localhost", "127.0.0.1", "[::1]"].includes(
          new URL("http://" + req.headers.host).hostname,
        )
      )
        fail(403, "Unrecognized host.");
      if (req.method === "POST") {
        const origin = req.headers.origin;
        if (
          origin &&
          !origin.startsWith("chrome-extension://") &&
          origin !== publicOrigin &&
          new URL(origin).host !== req.headers.host
        )
          fail(403, "Cross-site request rejected.");
        const b = await jsonBody(req);
        if (path === "/api/petitions") {
          if (!/^[a-f0-9]{64}$/.test(b.key))
            fail(400, "Invalid agreement change.");
          if (
            typeof b.requestId !== "string" ||
            !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(b.requestId)
          )
            fail(400, "Invalid publication request.");
          let source;
          try {
            source = termsUrl(field(b.source, 2048, "source URL"));
          } catch {
            fail(400, "Enter a public HTTP or HTTPS source.");
          }
          const data = {
            key: b.key,
            scope: b.scope === "terms" ? "terms" : "change",
            ...(b.snapshotHash && /^[a-f0-9]{64}$/.test(b.snapshotHash)
              ? { snapshotHash: b.snapshotHash }
              : {}),
            ...(b.snapshotDate && Number.isFinite(Date.parse(b.snapshotDate))
              ? { snapshotDate: new Date(b.snapshotDate).toISOString() }
              : {}),
            title: field(b.title, 150, "petition title"),
            ask: field(b.ask, 2400, "requested action"),
            service: field(b.service, 100, "service name"),
            source,
            before:
              b.scope === "terms"
                ? ""
                : field(b.before, 2400, "previous excerpt"),
            after: field(b.after, 2400, "updated excerpt"),
            goal: Number(b.goal),
            date: new Date().toISOString(),
          };
          if (b.contactEmail) {
            if (!validContactEmail(b.contactEmail))
              fail(400, "Enter a single service contact email.");
            data.contactEmail = b.contactEmail;
          }
          if (
            !Number.isSafeInteger(data.goal) ||
            data.goal < 1 ||
            data.goal > 10000000
          )
            fail(400, "Choose a goal between 1 and 10,000,000.");
          const id = b.requestId;
          const existing = db
            .prepare("SELECT data FROM petitions WHERE id=?")
            .get(id);
          if (existing) {
            const saved = JSON.parse(existing.data);
            if (
              saved.contactEmail !== data.contactEmail ||
              Object.keys(data).some(
                (k) =>
                  k !== "date" &&
                  (k === "scope" ? saved.scope || "change" : saved[k]) !==
                    data[k],
              )
            )
              fail(409, "A different petition already uses this request ID.");
            return send(200, load(id));
          }
          db.prepare("INSERT INTO petitions VALUES(?,?,?)").run(
            id,
            b.key,
            JSON.stringify(data),
          );
          return send(201, load(id));
        }
        const sign = path.match(/^\/api\/petitions\/([a-f0-9-]+)\/sign$/);
        if (sign) {
          const p = load(sign[1]),
            email = field(b.email, 254, "email address").toLowerCase();
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
            fail(400, "Enter a valid email address.");
          const digest = createHmac("sha256", secret)
            .update(p.id + "\n" + email)
            .digest("hex");
          db.prepare("INSERT OR IGNORE INTO signatures VALUES(?,?)").run(
            p.id,
            digest,
          );
          return send(200, load(p.id));
        }
        fail(404, "Unknown action.");
      }
      if (req.method !== "GET" && req.method !== "HEAD")
        fail(405, "Method unavailable.");
      if (path === "/api/petitions") {
        const key = u.searchParams.get("change");
        if (!/^[a-f0-9]{64}$/.test(key || ""))
          fail(400, "Choose an agreement change.");
        return send(
          200,
          db
            .prepare(query + " WHERE p.change_key=? ORDER BY p.rowid DESC")
            .all(key)
            .map(unpack),
        );
      }
      const detail = path.match(/^\/api\/petitions\/([a-f0-9-]+)$/);
      if (detail) return send(200, load(detail[1]));
      const file =
        path === "/" || /^\/p\/[a-f0-9-]+$/.test(path) ? "/index.html" : path;
      if (
        !/^\/(?:index\.html|app\.(?:css|js)|fineprint\.zip|assets\/[\w.-]+)$/.test(
          file,
        )
      )
        fail(404, "Page unavailable.");
      const archive = file === "/fineprint.zip";
      const full = archive
        ? resolve(root, "../release/fineprint.zip")
        : resolve(root, "." + file);
      if (!archive && !full.startsWith(resolve(root) + sep))
        fail(404, "Page unavailable.");
      let bytes;
      try {
        bytes = await readFile(full);
      } catch {
        fail(404, "File unavailable. Run npm run build.");
      }
      res.writeHead(200, {
        "Content-Type": types[extname(file)] || "application/octet-stream",
        "Cache-Control": "no-cache",
      });
      res.end(req.method === "HEAD" ? undefined : bytes);
    } catch (e) {
      send(e.status || 500, {
        error: e.status ? e.message : "Could not complete the request.",
      });
    }
  });
  server.on("close", () => db.close());
  return server;
}
