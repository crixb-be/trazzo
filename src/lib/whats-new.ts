import {
  compareVersions,
  getRelease,
  parseVersion,
  releasesSince,
  type ChangelogEntry,
} from "./changelog";
import { ONBOARDING_KEY, parseOnboarding, WELCOME_GUIDE_SEEN_KEY } from "./onboarding/onboarding";

export const LAST_SEEN_VERSION_KEY = "trazzo-last-seen-version";

type VersionStorage = Pick<Storage, "getItem" | "setItem">;
type WhatsNewDecision =
  | { action: "show"; releases: readonly ChangelogEntry[] }
  | { action: "store-silently" }
  | { action: "none" };

export function decideWhatsNew({
  lastSeen,
  current,
  returningUser,
}: {
  lastSeen: string | null;
  current: string;
  returningUser: boolean;
}): WhatsNewDecision {
  if (lastSeen === current) return { action: "none" };

  if (lastSeen !== null && parseVersion(lastSeen)) {
    const comparison = compareVersions(current, lastSeen);
    if (comparison === 0) return { action: "none" };
    if (comparison > 0) {
      const releases = releasesSince(lastSeen, current);
      if (releases.length) return { action: "show", releases };
    }
  } else if (returningUser) {
    const release = getRelease(current);
    if (release) return { action: "show", releases: [release] };
  }

  return { action: "store-silently" };
}

export function readLastSeenVersion(storage: VersionStorage): string | null {
  try {
    return storage.getItem(LAST_SEEN_VERSION_KEY);
  } catch {
    return null;
  }
}

export function markVersionSeen(storage: VersionStorage, version: string): void {
  try {
    storage.setItem(LAST_SEEN_VERSION_KEY, version);
  } catch {
    // The dialog can still close for this visit.
  }
}

export function isReturningUser(storage: VersionStorage): boolean {
  try {
    return (
      storage.getItem(WELCOME_GUIDE_SEEN_KEY) === "1" ||
      parseOnboarding(storage.getItem(ONBOARDING_KEY)).done
    );
  } catch {
    return false;
  }
}
