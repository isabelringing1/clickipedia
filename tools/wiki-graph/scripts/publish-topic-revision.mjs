// Uploads a packaged topic revision, writing its mutable latest pointer last.

import { readdir, readFile } from "node:fs/promises";
import { join, relative, sep } from "node:path";
import { parseArgs } from "node:util";

import {
  UsageError,
  checkSnapshotId,
  dataDir,
  objectHeaders,
  runMain,
} from "./lib.mjs";
import { createWrangler } from "./wrangler.mjs";
import { topicRevisionVersion } from "../../../src/wikiGraph/versions.js";

async function filesUnder(root, dir = root, output = []) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) await filesUnder(root, path, output);
    else output.push(path);
  }
  return output;
}

async function main() {
  const { values } = parseArgs({
    options: {
      snapshot: { type: "string" },
      revision: { type: "string" },
      bucket: { type: "string", default: process.env.WIKI_GRAPH_R2_BUCKET },
      "data-dir": { type: "string" },
    },
  });
  if (!values.snapshot || !values.revision || !values.bucket) {
    throw new UsageError(
      "Pass --snapshot <base> --revision <id> and configure --bucket.",
    );
  }
  const snapshot = checkSnapshotId(values.snapshot);
  const revision = checkSnapshotId(values.revision);
  if (!topicRevisionVersion(snapshot, revision)) {
    throw new UsageError(
      `Topic revision ${snapshot}/${revision} has no version: add one to TOPIC_REVISION_VERSIONS in src/wikiGraph/versions.js first.`,
    );
  }
  const publicDir = join(dataDir(values["data-dir"]), "public");
  const revisionDir = join(
    publicDir,
    "topic-revisions",
    snapshot,
    revision,
  );
  const pointer = join(
    publicDir,
    "topic-revisions",
    snapshot,
    "latest.json",
  );
  const wrangler = createWrangler({ remote: true });
  const immutable = (await filesUnder(revisionDir)).sort((a, b) => {
    // The manifest marks completeness and is uploaded after its shards.
    return a.endsWith("manifest.json") - b.endsWith("manifest.json");
  });
  for (const file of immutable) {
    const key = relative(publicDir, file).split(sep).join("/");
    const existing = await wrangler.getObject(values.bucket, key);
    const local = await readFile(file);
    if (existing && !existing.equals(local)) {
      throw new UsageError(`Refusing to overwrite immutable revision object ${key}.`);
    }
    if (!existing) {
      await wrangler.putObject(values.bucket, key, file, objectHeaders(key));
    }
  }
  const pointerKey = `topic-revisions/${snapshot}/latest.json`;
  await wrangler.putObject(
    values.bucket,
    pointerKey,
    pointer,
    objectHeaders(pointerKey),
  );
  console.log(pointerKey);
}

runMain(main);
