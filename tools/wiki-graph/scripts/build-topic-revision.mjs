// Packages the topic shards from one same-dump build as a revision compatible
// with an older immutable snapshot.

import { createHash } from "node:crypto";
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parseArgs } from "node:util";

import { UsageError, checkSnapshotId, dataDir, runMain } from "./lib.mjs";

const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const pretty = (value) => `${JSON.stringify(value, null, 2)}\n`;

async function json(path) {
  return JSON.parse(await readFile(path, "utf8"));
}

async function main() {
  const { values } = parseArgs({
    options: {
      from: { type: "string" },
      base: { type: "string" },
      revision: { type: "string" },
      "data-dir": { type: "string" },
      force: { type: "boolean", default: false },
    },
  });
  if (!values.from || !values.base || !values.revision) {
    throw new UsageError(
      "Pass --from <classification snapshot> --base <compatible snapshot> --revision <id>.",
    );
  }
  const sourceId = checkSnapshotId(values.from);
  const baseId = checkSnapshotId(values.base);
  const revisionId = checkSnapshotId(values.revision);
  const publicDir = join(dataDir(values["data-dir"]), "public");
  const sourceDir = join(publicDir, "snapshots", sourceId);
  const baseDir = join(publicDir, "snapshots", baseId);
  const [sourceManifest, baseManifest, baseBytes] = await Promise.all([
    json(join(sourceDir, "manifest.json")),
    json(join(baseDir, "manifest.json")),
    readFile(join(baseDir, "manifest.json")),
  ]);
  if (
    sourceManifest.dumpDate !== baseManifest.dumpDate ||
    sourceManifest.counts.articles !== baseManifest.counts.articles ||
    sourceManifest.metadata.index.sha256 !== baseManifest.metadata.index.sha256 ||
    sourceManifest.topics.source.catalogSha256 !==
      baseManifest.topics.source.catalogSha256
  ) {
    throw new Error(
      "The source and base do not have identical article ordinals; a topic revision would be unsafe.",
    );
  }

  const root = join(publicDir, "topic-revisions", baseId);
  const out = join(root, revisionId);
  await mkdir(root, { recursive: true });
  if (values.force) await rm(out, { recursive: true, force: true });
  await mkdir(out, { recursive: false });
  await cp(join(sourceDir, sourceManifest.topics.dir), join(out, sourceManifest.topics.dir), {
    recursive: true,
  });
  const revision = {
    schemaVersion: 1,
    snapshotId: baseId,
    revisionId,
    baseManifestSha256: sha256(baseBytes),
    articleCount: baseManifest.counts.articles,
    topics: sourceManifest.topics,
  };
  const revisionBytes = Buffer.from(pretty(revision));
  await writeFile(join(out, "manifest.json"), revisionBytes);
  await writeFile(
    join(root, "latest.json"),
    pretty({
      schemaVersion: 1,
      snapshotId: baseId,
      revisionId,
      manifestPath: `topic-revisions/${baseId}/${revisionId}/manifest.json`,
      manifestSha256: sha256(revisionBytes),
    }),
  );
  console.log(join(root, "latest.json"));
}

runMain(main);
