import { describe, expect, it } from "vitest";
import { APP_VERSION, CHANGELOG } from "./changelog";
import { ONBOARDING_KEY, WELCOME_GUIDE_SEEN_KEY } from "./onboarding/onboarding";
import {
  decideWhatsNew,
  isReturningUser,
  LAST_SEEN_VERSION_KEY,
  markVersionSeen,
  readLastSeenVersion,
} from "./whats-new";

function memoryStorage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
  };
}

describe("decideWhatsNew", () => {
  it("shows each missed release to a user with a stored version", () => {
    expect(
      decideWhatsNew({ lastSeen: "0.1.0", current: APP_VERSION, returningUser: false }),
    ).toEqual({ action: "show", releases: CHANGELOG.slice(0, 2) });
  });

  it.each([null, "invalid"])(
    "shows only the current release to a returning user with %s",
    (lastSeen) => {
      expect(decideWhatsNew({ lastSeen, current: APP_VERSION, returningUser: true })).toEqual({
        action: "show",
        releases: [CHANGELOG[0]],
      });
    },
  );

  it.each([null, "invalid"])("silently sets the version on first install with %s", (lastSeen) => {
    expect(decideWhatsNew({ lastSeen, current: APP_VERSION, returningUser: false })).toEqual({
      action: "store-silently",
    });
  });

  it.each([APP_VERSION, "v" + APP_VERSION])("does nothing when %s is already seen", (lastSeen) => {
    expect(decideWhatsNew({ lastSeen, current: APP_VERSION, returningUser: true })).toEqual({
      action: "none",
    });
  });

  it("silently records a rollback", () => {
    expect(
      decideWhatsNew({ lastSeen: APP_VERSION, current: "1.1.0", returningUser: true }),
    ).toEqual({ action: "store-silently" });
  });

  it("silently records a newer version with no new notes", () => {
    expect(
      decideWhatsNew({ lastSeen: APP_VERSION, current: "1.2.1", returningUser: true }),
    ).toEqual({ action: "store-silently" });
  });

  it("silently records an unknown current release for a returning user", () => {
    expect(decideWhatsNew({ lastSeen: null, current: "1.2.1", returningUser: true })).toEqual({
      action: "store-silently",
    });
  });
});

describe("last seen storage", () => {
  it("persists the seen version and reads it back", () => {
    const storage = memoryStorage();
    expect(readLastSeenVersion(storage)).toBeNull();
    markVersionSeen(storage, APP_VERSION);
    expect(storage.getItem(LAST_SEEN_VERSION_KEY)).toBe(APP_VERSION);
    expect(readLastSeenVersion(storage)).toBe(APP_VERSION);
  });

  it("recognizes both paths through onboarding", () => {
    const storage = memoryStorage();
    expect(isReturningUser(storage)).toBe(false);
    storage.setItem(ONBOARDING_KEY, "invalid");
    expect(isReturningUser(storage)).toBe(false);
    storage.setItem(WELCOME_GUIDE_SEEN_KEY, "1");
    expect(isReturningUser(storage)).toBe(true);
    storage.setItem(WELCOME_GUIDE_SEEN_KEY, "0");
    storage.setItem(ONBOARDING_KEY, JSON.stringify({ done: true }));
    expect(isReturningUser(storage)).toBe(true);
  });

  it("works when storage throws", () => {
    const fail = () => {
      throw new Error("Storage blocked");
    };
    const storage = { getItem: fail, setItem: fail };
    expect(readLastSeenVersion(storage)).toBeNull();
    expect(isReturningUser(storage)).toBe(false);
    expect(() => markVersionSeen(storage, APP_VERSION)).not.toThrow();
  });
});
