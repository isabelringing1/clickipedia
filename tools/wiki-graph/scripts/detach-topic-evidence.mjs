// Moves the large diagnostic evidence stream out of a browser snapshot.
// Safe only before manifest.json has been published; intended to repair builds
// made before evidence was treated as an offline-only artifact.

import { createHash } from "node:crypto";
import {
  createReadStream,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { parseArgs } from "node:util";

import { UsageError, checkSnapshotId, dataDir, runMain } from "./lib.mjs";

const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");

async function hashFile(path) {
  const digest = createHash("sha256");
  for await (const chunk of createReadStream(path)) digest.update(chunk);
  return digest.digest("hex");
}

async function main() {
  const { values } = parseArgs({
    options: {
      snapshot: { type: "string" },
      bucket: { type: "string", default: process.env.WIKI_GRAPH_R2_BUCKET },
      "data-dir": { type: "string" },
    },
  });
  if (!values.snapshot) throw new UsageError("Pass --snapshot <id>.");
  const snapshot = checkSnapshotId(values.snapshot);
  const data = dataDir(values["data-dir"]);
  const root = join(data, "public", "snapshots", snapshot);
  const manifestPath = join(root, "manifest.json");
  const oldManifestBytes = readFileSync(manifestPath);
  const oldManifestSha256 = hash(oldManifestBytes);
  const manifest = JSON.parse(oldManifestBytes);
  const evidence = manifest.reports?.topicEvidence;
  if (!evidence) {
    console.log("Snapshot already has no published topic evidence.");
    return;
  }
  let journal;
  let journalPath;
  if (values.bucket) {
    journalPath = join(data, "publish", values.bucket, `${snapshot}.json`);
    if (existsSync(journalPath)) {
      journal = JSON.parse(readFileSync(journalPath, "utf8"));
      if (journal.manifestSha256 !== oldManifestSha256) {
        throw new UsageError("Upload journal belongs to a different snapshot manifest.");
      }
    }
  }
  const source = join(root, evidence.path);
  if (
    statSync(source).size !== evidence.bytes ||
    (await hashFile(source)) !== evidence.sha256
  ) {
    throw new UsageError("Topic evidence does not match its manifest reference.");
  }
  const destination = join(data, "reports", snapshot, "topic-evidence.jsonl");
  mkdirSync(dirname(destination), { recursive: true });
  if (existsSync(destination)) {
    throw new UsageError(`Offline evidence destination already exists: ${destination}`);
  }
  renameSync(source, destination);
  delete manifest.reports.topicEvidence;
  const newManifestBytes = Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`);
  const newManifestSha256 = hash(newManifestBytes);
  writeFileSync(manifestPath, newManifestBytes);

  if (journal) {
    journal.manifestSha256 = newManifestSha256;
    journal.uploaded = journal.uploaded.filter(
      (key) => key !== `snapshots/${snapshot}/${evidence.path}`,
    );
    writeFileSync(journalPath, JSON.stringify(journal));
  }
  console.log(`Moved evidence to ${destination}`);
  console.log(`Updated manifest: ${oldManifestSha256} -> ${newManifestSha256}`);
}

runMain(main);
