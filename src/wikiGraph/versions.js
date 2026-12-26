// The version players see for the link graph their game plays on, shown in
// the ? menu as "vX.Y.Z". Published snapshots are immutable (their manifests
// are pinned by hash), so versions are recorded here, not in the snapshot.
//
//   MAJOR  a new Wikipedia dump (article numbers change; saves can't move).
//   MINOR  a new build of the same dump under a new snapshot ID.
//   PATCH  a topic-only revision laid over a snapshot (see loadTopicRevision).
//
// graph:promote and graph:publish-topic-revision refuse a snapshot or
// revision that has no version here, so add one before publishing.

// By snapshot ID.
export const SNAPSHOT_VERSIONS = {
  // The ten-article test graph served by `graph:serve --fixture`.
  20260101: "0.1.0",
  20261001: "1.0.0",
  "20261001-topics-v1": "1.1.0",
  "20261001-topics-v2": "1.2.0",
};

// By base snapshot ID, then revision ID. A revision keeps its base's MAJOR
// and MINOR and raises PATCH.
export const TOPIC_REVISION_VERSIONS = {
  "20261001-topics-v1": {
    "topics-v2": "1.1.1",
  },
};

export const VERSION_PATTERN = /^\d+\.\d+\.\d+$/;

export function snapshotVersion(snapshotId) {
  return Object.hasOwn(SNAPSHOT_VERSIONS, snapshotId)
    ? SNAPSHOT_VERSIONS[snapshotId]
    : null;
}

export function topicRevisionVersion(snapshotId, revisionId) {
  const revisions = Object.hasOwn(TOPIC_REVISION_VERSIONS, snapshotId)
    ? TOPIC_REVISION_VERSIONS[snapshotId]
    : null;
  return revisions && Object.hasOwn(revisions, revisionId)
    ? revisions[revisionId]
    : null;
}

// The version of a game on `snapshotId` with the topic revision
// `revisionId` (or none) applied; null when it has none recorded.
export function graphVersion(snapshotId, revisionId = null) {
  return (
    (revisionId && topicRevisionVersion(snapshotId, revisionId)) ||
    snapshotVersion(snapshotId)
  );
}
