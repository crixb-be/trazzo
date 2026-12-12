import { isNewBuild, type UpdateStatus } from "./update-state";

const LOCAL_BUILD_ID = process.env.NEXT_PUBLIC_BUILD_ID;
const DISMISSED_KEY = "trazzo-update-dismissed";
const WORKER_MARKER = "worker:" + (LOCAL_BUILD_ID ?? "unknown");
const INITIAL_DELAY = 10_000;
const PERIODIC_DELAY = 30 * 60_000;
const VISIBLE_THROTTLE = 5 * 60_000;
const RELOAD_TIMEOUT = 4_000;

interface UpdateSnapshot {
  status: UpdateStatus;
  lastCheckedAt: number | null;
  dismissed: boolean;
  applying: boolean;
}

const IDLE: UpdateSnapshot = {
  status: "idle",
  lastCheckedAt: null,
  dismissed: false,
  applying: false,
};

let snapshot = IDLE;
const listeners = new Set<() => void>();
let started = false;
let workerContainer: ServiceWorkerContainer | undefined;
let registration: ServiceWorkerRegistration | undefined;
let hadController = false;
let controllerChanged = false;
let lastCheckStartedAt: number | null = null;
let checkInFlight: Promise<UpdateStatus> | undefined;
let availableMarker: string | null = null;
let dismissedMarker: string | null = null;
let reloadTimer: number | undefined;
let reloaded = false;

export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getSnapshot(): UpdateSnapshot {
  return snapshot;
}

export function getServerSnapshot(): UpdateSnapshot {
  return IDLE;
}

function publish(changes: Partial<UpdateSnapshot>): void {
  snapshot = { ...snapshot, ...changes };
  for (const listener of listeners) listener();
}

function rememberDismissal(marker: string): void {
  dismissedMarker = marker;
  try {
    window.sessionStorage.setItem(DISMISSED_KEY, marker);
  } catch {
    // Keep the notice dismissed in this tab while it remains open.
  }
}

function offerUpdate(buildId?: string, lastCheckedAt = snapshot.lastCheckedAt): "available" {
  const marker = buildId ?? availableMarker ?? WORKER_MARKER;

  // Carry a dismissal forward when the check identifies a waiting worker's build.
  if (
    buildId &&
    dismissedMarker === WORKER_MARKER &&
    (!availableMarker || availableMarker === WORKER_MARKER)
  ) {
    rememberDismissal(buildId);
  }
  availableMarker = marker;
  const awaitingBuildId =
    marker === WORKER_MARKER &&
    dismissedMarker !== null &&
    !dismissedMarker.startsWith("worker:") &&
    dismissedMarker !== LOCAL_BUILD_ID;
  publish({
    status: "available",
    lastCheckedAt,
    dismissed: dismissedMarker === marker || awaitingBuildId,
  });
  return "available";
}

function onInstallingStateChange(event: Event): void {
  const worker = event.currentTarget as ServiceWorker;
  if (worker.state === "installed" && workerContainer?.controller) offerUpdate();
  if (worker.state === "installed" || worker.state === "redundant") {
    worker.removeEventListener("statechange", onInstallingStateChange);
  }
}

function watchInstallingWorker(): void {
  registration?.installing?.addEventListener("statechange", onInstallingStateChange);
}

async function findRegistration(): Promise<ServiceWorkerRegistration | undefined> {
  if (!workerContainer) return;
  try {
    const current = await workerContainer.getRegistration();
    if (registration !== current) {
      registration?.removeEventListener("updatefound", watchInstallingWorker);
      registration = current;
      registration?.addEventListener("updatefound", watchInstallingWorker);
      watchInstallingWorker();
    }
  } catch {
    // The build endpoint can still check for updates if worker access fails.
  }
  return registration;
}

function reloadOnce(): void {
  if (reloaded) return;
  reloaded = true;
  window.clearTimeout(reloadTimer);
  window.location.reload();
}

function onControllerChange(): void {
  const previousController = hadController;
  hadController = Boolean(workerContainer?.controller);
  if (!hadController) return;
  if (snapshot.applying) {
    reloadOnce();
  } else if (previousController) {
    controllerChanged = true;
    offerUpdate();
  }
}

function updatesEnabled(): boolean {
  return (
    typeof window !== "undefined" &&
    process.env.NODE_ENV !== "development" &&
    LOCAL_BUILD_ID !== "dev"
  );
}

async function check(): Promise<UpdateStatus> {
  lastCheckStartedAt = Date.now();
  let status: UpdateStatus = "offline";
  let buildId: string | undefined;

  if (navigator.onLine !== false) {
    const current = await findRegistration();
    try {
      await current?.update();
    } catch {
      // Installation may still be in progress. Check the build endpoint anyway.
    }
    try {
      const response = await fetch("/api/version", { cache: "no-store" });
      if (!response.ok) throw new Error("Version request failed");
      const remote: { buildId?: unknown } = await response.json();
      if (typeof remote.buildId !== "string" || !remote.buildId) {
        throw new Error("Missing build ID");
      }
      if (isNewBuild(LOCAL_BUILD_ID, remote.buildId)) buildId = remote.buildId;
      status = "up-to-date";
    } catch {
      status = navigator.onLine ? "error" : "offline";
    }
  }

  const lastCheckedAt = Date.now();
  if (snapshot.applying) return snapshot.status;
  if (buildId || controllerChanged || (registration?.waiting && workerContainer?.controller)) {
    return offerUpdate(buildId, lastCheckedAt);
  }
  if ((status === "error" || status === "offline") && snapshot.status === "available") {
    return offerUpdate(undefined, lastCheckedAt);
  }
  if (status === "up-to-date") availableMarker = null;
  publish({ status, lastCheckedAt, dismissed: false });
  return status;
}

function runCheck(): Promise<UpdateStatus> {
  checkInFlight ??= check().finally(() => {
    checkInFlight = undefined;
  });
  return checkInFlight;
}

function checkSilently(): void {
  if (navigator.onLine !== false && !snapshot.applying) void runCheck();
}

export function startUpdateWatcher(): void {
  if (started || !updatesEnabled()) return;
  started = true;
  try {
    dismissedMarker = window.sessionStorage.getItem(DISMISSED_KEY);
  } catch {
    // Session storage is optional.
  }

  workerContainer = navigator.serviceWorker;
  if (workerContainer) {
    hadController = Boolean(workerContainer.controller);
    workerContainer.addEventListener("controllerchange", onControllerChange);
    void findRegistration().then((current) => {
      if (current?.waiting && workerContainer?.controller && snapshot.status !== "checking") {
        offerUpdate();
      }
    });
  }

  window.setTimeout(() => {
    if (lastCheckStartedAt === null) checkSilently();
  }, INITIAL_DELAY);
  window.setInterval(checkSilently, PERIODIC_DELAY);
  document.addEventListener("visibilitychange", () => {
    if (
      document.visibilityState === "visible" &&
      (lastCheckStartedAt === null || Date.now() - lastCheckStartedAt >= VISIBLE_THROTTLE)
    ) {
      checkSilently();
    }
  });
  window.addEventListener("online", checkSilently);
}

export async function checkForUpdates(): Promise<UpdateStatus> {
  if (!updatesEnabled() || snapshot.applying) return snapshot.status;
  startUpdateWatcher();
  if (navigator.onLine !== false) publish({ status: "checking" });
  return runCheck();
}

export function applyUpdate(): void {
  if (!updatesEnabled() || snapshot.status !== "available" || snapshot.applying) return;
  publish({ applying: true });
  const waiting = controllerChanged ? null : registration?.waiting;
  if (!waiting) {
    reloadOnce();
    return;
  }

  reloadTimer = window.setTimeout(reloadOnce, RELOAD_TIMEOUT);
  try {
    waiting.postMessage({ type: "SKIP_WAITING" });
  } catch {
    reloadOnce();
  }
}

export function dismiss(): void {
  if (snapshot.status !== "available" || !availableMarker) return;
  rememberDismissal(availableMarker);
  publish({ dismissed: true });
}
