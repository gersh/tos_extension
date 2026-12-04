import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { makeServer } from "./service.mjs";
const port = Number(process.env.PORT || 4173),
  host = process.env.HOST || "127.0.0.1";
const dir = resolve(process.env.DATA_DIR || "data");
await mkdir(dir, { recursive: true });
const publicOrigin = new URL(
  process.env.PUBLIC_ORIGIN || "http://127.0.0.1:" + port,
).origin;
makeServer({
  database: resolve(dir, "fineprint.sqlite"),
  root: resolve("dist"),
  publicOrigin,
}).listen(port, host, () =>
  console.log("Fineprint is ready at " + publicOrigin),
);
