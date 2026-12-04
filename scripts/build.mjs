import { build } from "esbuild";
import { repoName } from "../src/catalog.js";
import { cp, copyFile, mkdir, readFile } from "node:fs/promises";

const config = JSON.parse(await readFile("fineprint.config.json", "utf8"));
const defaultRepo = repoName(
  process.env.FINEPRINT_DEFAULT_REPOSITORY || config.defaultRepository,
);
await mkdir("dist", { recursive: true });
await cp("public", "dist", { recursive: true });
await copyFile(
  "node_modules/@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2",
  "dist/assets/dm-sans.woff2",
);
await copyFile(
  "node_modules/@fontsource-variable/dm-sans/LICENSE",
  "dist/assets/FONT-LICENSE",
);
await build({
  entryPoints: {
    app: "src/ui/app.jsx",
    popup: "src/ui/popup.jsx",
    background: "src/background.js",
    offscreen: "src/offscreen.js",
    capture: "src/capture.js",
  },
  bundle: true,
  outdir: "dist",
  format: "esm",
  target: "chrome116",
  minify: true,
  jsx: "automatic",
  define: {
    __FINEPRINT_DEFAULT_REPO__: JSON.stringify(defaultRepo),
    "process.env.NODE_ENV": '"production"',
  },
  logLevel: "info",
});

const { zipSync } = await import("fflate");
const { readdir, writeFile } = await import("node:fs/promises");
const files = {};
async function collect(folder = "") {
  for (const entry of await readdir("dist/" + folder, {
    withFileTypes: true,
  })) {
    const path = folder + entry.name;
    if (entry.isDirectory()) await collect(path + "/");
    else files[path] = new Uint8Array(await readFile("dist/" + path));
  }
}
await collect();
await mkdir("release", { recursive: true });
await writeFile("release/fineprint.zip", zipSync(files, { level: 6 }));
