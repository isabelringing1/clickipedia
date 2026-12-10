// Bundles the journey model (it imports the game's modules, JSON included)
// and either runs the command line (`node tools/journey/build.mjs run …`) or
// writes the visual tool as one self-contained HTML file
// (`node tools/journey/build.mjs page`, to tools/journey/out/journey.html,
// from the dev page at the repo root, journey.html).

import { build } from "esbuild";
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const here = (path) => fileURLToPath(new URL(path, import.meta.url));
const out = here("./out/");
mkdirSync(out, { recursive: true });
const [what = "run", ...args] = process.argv.slice(2);

if (what === "run") {
  await build({
    entryPoints: [here("./cli.js")],
    bundle: true,
    platform: "node",
    format: "esm",
    outfile: `${out}cli.mjs`,
    logLevel: "warning",
  });
  const outArg = args.some((a) => a.startsWith("--out=")) ? [] : [`--out=${out}`];
  const result = spawnSync(process.execPath, [`${out}cli.mjs`, ...outArg, ...args], { stdio: "inherit" });
  process.exit(result.status ?? 1);
} else if (what === "page") {
  const bundled = await build({
    entryPoints: [here("./page/app.js")],
    bundle: true,
    format: "iife",
    minify: true,
    write: false,
    logLevel: "warning",
  });
  const script = bundled.outputFiles[0].text.replaceAll("</script", "<\\/script");
  // The dev page loads the script as a module; the copy carries it inline.
  const tag = '<script type="module" src="/tools/journey/page/app.js"></script>';
  const page = readFileSync(here("../../journey.html"), "utf8");
  if (!page.includes(tag)) throw new Error(`journey build: journey.html no longer loads ${tag}`);
  const html = page.replace(tag, () => `<script>${script}</script>`);
  writeFileSync(`${out}journey.html`, html);
  process.stdout.write(`journey: ${out}journey.html (${Math.round(html.length / 1024)} KB)\n`);
} else {
  throw new Error(`journey build: ${what} → run or page`);
}
