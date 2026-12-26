import { describe, expect, it } from "vitest";

import {
  SNAPSHOT_VERSIONS,
  TOPIC_REVISION_VERSIONS,
  VERSION_PATTERN,
  graphVersion,
} from "./versions.js";

const allVersions = () => [
  ...Object.values(SNAPSHOT_VERSIONS),
  ...Object.values(TOPIC_REVISION_VERSIONS).flatMap(Object.values),
];

describe("graph versions", () => {
  it("are all X.Y.Z and never reused", () => {
    const versions = allVersions();
    for (const version of versions) expect(version).toMatch(VERSION_PATTERN);
    expect(new Set(versions).size).toBe(versions.length);
  });

  it("give a topic revision its base's MAJOR.MINOR and a higher PATCH", () => {
    for (const [base, revisions] of Object.entries(TOPIC_REVISION_VERSIONS)) {
      const [major, minor, patch] = SNAPSHOT_VERSIONS[base].split(".");
      for (const version of Object.values(revisions)) {
        const [rMajor, rMinor, rPatch] = version.split(".");
        expect([rMajor, rMinor]).toEqual([major, minor]);
        expect(Number(rPatch)).toBeGreaterThan(Number(patch));
      }
    }
  });

  it("prefers the applied topic revision's version", () => {
    expect(graphVersion("20261001-topics-v2")).toBe("1.2.0");
    expect(graphVersion("20261001-topics-v1")).toBe("1.1.0");
    expect(graphVersion("20261001-topics-v1", "topics-v2")).toBe("1.1.1");
    expect(graphVersion("20261001-topics-v1", "unknown")).toBe("1.1.0");
    expect(graphVersion("19990101")).toBeNull();
    expect(graphVersion("toString")).toBeNull();
  });
});
