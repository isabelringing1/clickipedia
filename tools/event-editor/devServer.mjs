// Dev-only endpoint for the Geneses event text editor (see
// src/GenesisEventEditor.jsx): it saves the editor's text to
// src/genesisEventText.json. The plugin applies to `vite` (serve) only, so
// the endpoint does not exist in a production build.
import { rename, writeFile } from "node:fs/promises";
import path from "node:path";

const DATA_FILE = "src/genesisEventText.json";
const ROUTE = /\/__event-text\/save$/;
const MAX_BODY = 5 * 1024 * 1024;
// How long after a save a change to the file is taken as the save's own,
// and so not sent to pages as a hot update: the save itself is sent to them
// (see TEXT_EVENT), and a hot update could reload the game.
const OWN_WRITE_MS = 2000;
// The message each save sends to open pages, with the saved text: an open
// game puts it in place (see genesisEvents.js).
export const TEXT_EVENT = "event-text:update";

export function validateEventText(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return "The event text must be an object.";
  }
  for (const key of ["reconstructions", "catastrophes", "eraGifts"]) {
    const part = data[key];
    if (!part || typeof part !== "object" || Array.isArray(part)) {
      return `"${key}" must be an object.`;
    }
  }
  for (const [id, text] of Object.entries(data.catastrophes)) {
    for (const list of ["byEra", "variants"]) {
      if (text[list] !== undefined && !Array.isArray(text[list])) {
        return `The catastrophe "${id}" has a ${list} that is not a list.`;
      }
    }
  }
  return null;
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
  res.end(JSON.stringify(body));
}

export function eventEditorPlugin() {
  let root = process.cwd();
  let lastWrite = 0;
  return {
    name: "clickipedia-event-editor",
    apply: "serve",
    configResolved(config) {
      root = config.root;
    },
    handleHotUpdate({ file }) {
      if (
        path.resolve(file) === path.join(root, DATA_FILE) &&
        Date.now() - lastWrite < OWN_WRITE_MS
      ) {
        return [];
      }
      return undefined;
    },
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!ROUTE.test((req.url ?? "").split("?")[0])) {
          next();
          return;
        }
        if (req.method !== "POST") {
          send(res, 405, { error: "Method not allowed." });
          return;
        }
        try {
          const data = JSON.parse(await readBody(req));
          const problem = validateEventText(data);
          if (problem) {
            send(res, 400, { error: problem });
            return;
          }
          const dataPath = path.join(root, DATA_FILE);
          const temp = `${dataPath}.tmp`;
          lastWrite = Date.now();
          await writeFile(temp, `${JSON.stringify(data, null, 2)}\n`);
          await rename(temp, dataPath);
          lastWrite = Date.now();
          server.ws.send({ type: "custom", event: TEXT_EVENT, data });
          send(res, 200, { ok: true });
        } catch (error) {
          send(res, 500, { error: error.message });
        }
      });
    },
  };
}
