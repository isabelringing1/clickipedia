// Dev-only endpoints for the sequence editor (sequence-editor.html). The
// plugin applies to `vite` (serve) only, so neither the endpoints nor the
// editor page exist in a production build.
import { access, mkdir, readdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";

const DATA_FILE = "src/vitalArticleSequences.json";
const IMAGE_DIR = "public/vital-sequences";
const IMAGE_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".gif", ".webp", ".svg"]);
const ROUTE = /\/__sequence-editor\/(data|save|images|fetch-image)$/;
const MAX_BODY = 5 * 1024 * 1024;
const MAX_IMAGE = 25 * 1024 * 1024;

// Where a Wikimedia image the article panel picked is saved, or an error.
// Only files on upload.wikimedia.org, into public/vital-sequences/<dir>/.
export function imageTarget({ url, dir, name } = {}) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return { error: "Not an image address." };
  }
  if (parsed.protocol !== "https:" || parsed.hostname !== "upload.wikimedia.org") {
    return { error: "Only images on upload.wikimedia.org can be fetched." };
  }
  if (typeof dir !== "string" || !/^[a-z0-9][a-z0-9-]*$/.test(dir)) {
    return { error: `Bad folder name "${dir}".` };
  }
  if (typeof name !== "string" || !/^[a-z0-9][a-z0-9._-]*\.(jpg|jpeg|png|gif|webp|svg)$/.test(name)) {
    return { error: `Bad file name "${name}".` };
  }
  return { url: parsed.toString(), relative: `vital-sequences/${dir}/${name}` };
}

export function validateSequences(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return "The sequence data must be an object keyed by article name.";
  }
  for (const [label, items] of Object.entries(data)) {
    if (!label.trim()) {
      return "A sequence has an empty name.";
    }
    if (!Array.isArray(items)) {
      return `"${label}" must be a list of items.`;
    }
    const ids = new Set();
    for (const [index, item] of items.entries()) {
      const where = `"${label}" item ${index + 1}`;
      if (!item || typeof item !== "object") {
        return `${where} is not an object.`;
      }
      if (item.type !== "quote" && item.type !== "image") {
        return `${where} has type "${item.type}"; expected quote or image.`;
      }
      if (typeof item.id !== "string" || !item.id.trim()) {
        return `${where} has no id.`;
      }
      if (ids.has(item.id)) {
        return `"${label}" has two items with the id "${item.id}".`;
      }
      ids.add(item.id);
      if (!item.layout || typeof item.layout !== "object") {
        return `${where} has no layout.`;
      }
    }
  }
  return null;
}

async function listImages(root) {
  const base = path.join(root, "public");
  const found = [];
  async function walk(dir) {
    let entries;
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        await walk(full);
      } else if (IMAGE_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) {
        found.push(path.relative(base, full).split(path.sep).join("/"));
      }
    }
  }
  await walk(path.join(root, IMAGE_DIR));
  return found.sort();
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY) {
        reject(new Error("Request body is too large."));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

function send(res, status, body) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Cache-Control", "no-store");
  res.end(typeof body === "string" ? body : JSON.stringify(body));
}

export function sequenceEditorPlugin() {
  let root = process.cwd();
  return {
    name: "clickipedia-sequence-editor",
    apply: "serve",
    configResolved(config) {
      root = config.root;
    },
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const match = ROUTE.exec((req.url ?? "").split("?")[0]);
        if (!match) {
          next();
          return;
        }
        const dataPath = path.join(root, DATA_FILE);
        try {
          if (match[1] === "data" && req.method === "GET") {
            send(res, 200, await readFile(dataPath, "utf8"));
          } else if (match[1] === "images" && req.method === "GET") {
            send(res, 200, await listImages(root));
          } else if (match[1] === "fetch-image" && req.method === "POST") {
            const target = imageTarget(JSON.parse(await readBody(req)));
            if (target.error) {
              send(res, 400, { error: target.error });
              return;
            }
            const file = path.join(root, "public", ...target.relative.split("/"));
            const exists = await access(file).then(() => true, () => false);
            if (!exists) {
              // Wikimedia refuses requests that do not say who is asking.
              const response = await fetch(target.url, {
                headers: { "User-Agent": "Clickipedia-sequence-editor/1.0 (local dev tool)" },
              });
              if (!response.ok) {
                send(res, 502, { error: `Wikimedia answered ${response.status}.` });
                return;
              }
              const bytes = Buffer.from(await response.arrayBuffer());
              if (bytes.length > MAX_IMAGE) {
                send(res, 413, { error: "The image is too large." });
                return;
              }
              await mkdir(path.dirname(file), { recursive: true });
              // Vite serves a new public file only once its watcher has seen
              // it, so answer after that (or a short wait).
              const seen = new Promise((resolve) => {
                const done = () => {
                  clearTimeout(timer);
                  server.watcher.off("add", onAdd);
                  resolve();
                };
                const onAdd = (added) => path.resolve(added) === file && done();
                const timer = setTimeout(done, 2000);
                server.watcher.on("add", onAdd);
              });
              await writeFile(file, bytes);
              await seen;
            }
            send(res, 200, { path: target.relative, existed: exists });
          } else if (match[1] === "save" && req.method === "POST") {
            const data = JSON.parse(await readBody(req));
            const problem = validateSequences(data);
            if (problem) {
              send(res, 400, { error: problem });
              return;
            }
            const temp = `${dataPath}.tmp`;
            await writeFile(temp, `${JSON.stringify(data, null, 2)}\n`);
            await rename(temp, dataPath);
            send(res, 200, { ok: true });
          } else {
            send(res, 405, { error: "Method not allowed." });
          }
        } catch (error) {
          send(res, 500, { error: error.message });
        }
      });
    },
  };
}
