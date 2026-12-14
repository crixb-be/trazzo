import { describe, expect, it } from "vitest";
import packageInfo from "../../package.json";
import {
  APP_VERSION,
  CHANGELOG,
  compareVersions,
  formatReleaseDate,
  formatVersion,
  getRelease,
  parseVersion,
  releasesSince,
} from "./changelog";

describe("release notes", () => {
  it("has notes for the package version", () => {
    expect(APP_VERSION).toBe(packageInfo.version);
    expect(CHANGELOG[0].version).toBe(packageInfo.version);
  });

  it("has strictly descending versions, valid dates in order and enough notes", () => {
    for (const [index, entry] of CHANGELOG.entries()) {
      const previous = CHANGELOG[index - 1];
      expect(parseVersion(entry.version)).not.toBeNull();
      expect(entry.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(new Date(entry.date).toISOString().slice(0, 10)).toBe(entry.date);
      expect(entry.highlights.length).toBeGreaterThanOrEqual(3);
      expect(entry.highlights.length).toBeLessThanOrEqual(5);
      expect(entry.changes.length).toBeGreaterThanOrEqual(1);
      if (previous) {
        expect(compareVersions(previous.version, entry.version)).toBe(1);
        expect(previous.date >= entry.date).toBe(true);
      }
    }
  });

  it("finds a version with or without its prefix", () => {
    expect(getRelease("v1.2.1")).toBe(CHANGELOG[0]);
    expect(getRelease("v1.2.0")).toBe(CHANGELOG[1]);
    expect(getRelease("1.1.0")).toBe(CHANGELOG[2]);
    expect(getRelease("9.9.9")).toBeUndefined();
    expect(getRelease("invalid")).toBeUndefined();
  });

  it("returns missed releases within the current build's range", () => {
    expect(releasesSince("0.1.0")).toEqual(CHANGELOG.slice(0, 3));
    expect(releasesSince("0.1.0", "v1.1.0")).toEqual([CHANGELOG[2]]);
    expect(releasesSince("1.0.0", "1.1.0")).toEqual([CHANGELOG[2]]);
    expect(releasesSince("1.2.0", "1.1.0")).toEqual([]);
    expect(releasesSince("1.1.0", "1.1.0")).toEqual([]);
    expect(releasesSince(null)).toEqual(CHANGELOG);
    expect(releasesSince(null, "1.1.0")).toEqual(CHANGELOG.slice(2));
  });

  it("formats the version and calendar date in Spanish", () => {
    expect(formatVersion("1.2.0")).toBe("v1.2.0");
    expect(formatVersion("v1.2.0")).toBe("v1.2.0");
    expect(formatReleaseDate("2026-12-11")).toBe("11 de diciembre de 2026");
  });
});

describe("version numbers", () => {
  it("parses the three numeric parts", () => {
    expect(parseVersion("v1.2.0")).toEqual([1, 2, 0]);
    expect(parseVersion("0.1.0")).toEqual([0, 1, 0]);
  });

  it.each([
    "",
    "latest",
    "1.2",
    "1.2.0-rc.1",
    "1.2.0\n",
    "1.02.0",
    "-1.2.0",
    "9007199254740993.0.0",
  ])("rejects %j as an invalid version", (version) => expect(parseVersion(version)).toBeNull());

  it("compares numeric parts and sorts invalid versions first", () => {
    expect(compareVersions("1.10.0", "1.9.9")).toBe(1);
    expect(compareVersions("1.2.3", "1.2.4")).toBe(-1);
    expect(compareVersions("1.9.9", "2.0.0")).toBe(-1);
    expect(compareVersions("v1.2.0", "1.2.0")).toBe(0);
    expect(compareVersions("invalid", "1.2.0")).toBe(-1);
    expect(compareVersions("1.2.0", "invalid")).toBe(1);
    expect(compareVersions("invalid", "")).toBe(0);
  });
});
