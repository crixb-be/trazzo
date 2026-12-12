import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const DISMISSED_KEY = "trazzo-update-dismissed";

function mockWorker(state: ServiceWorkerState) {
  return Object.assign(new EventTarget(), { state, postMessage: vi.fn() });
}

function mockBrowser({ controlled = true, serviceWorker = true, online = true } = {}) {
  const worker = Object.assign(new EventTarget(), {
    controller: controlled ? mockWorker("activated") : null,
    getRegistration: vi.fn(),
  });
  const registration = Object.assign(new EventTarget(), {
    waiting: null as ReturnType<typeof mockWorker> | null,
    installing: null as ReturnType<typeof mockWorker> | null,
    update: vi.fn().mockResolvedValue(undefined),
  });
  worker.getRegistration.mockResolvedValue(registration);

  const stored = new Map<string, string>();
  const browser = Object.assign(new EventTarget(), {
    sessionStorage: {
      getItem: vi.fn((key: string) => stored.get(key) ?? null),
      setItem: vi.fn((key: string, value: string) => stored.set(key, value)),
    },
    location: { reload: vi.fn() },
    setTimeout,
    clearTimeout,
    setInterval,
  });
  const browserDocument = Object.assign(new EventTarget(), { visibilityState: "visible" });
  const browserNavigator = { serviceWorker: serviceWorker ? worker : undefined, onLine: online };
  const request = vi.fn().mockImplementation(async () => Response.json({ buildId: "build-a" }));

  vi.stubGlobal("window", browser);
  vi.stubGlobal("document", browserDocument);
  vi.stubGlobal("navigator", browserNavigator);
  vi.stubGlobal("fetch", request);
  return { browser, browserDocument, browserNavigator, registration, request, worker };
}

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers();
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("NEXT_PUBLIC_BUILD_ID", "build-a");
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("update checks", () => {
  it("is safe to import and start on the server", async () => {
    const manager = await import("./update-manager");
    manager.startUpdateWatcher();
    expect(await manager.checkForUpdates()).toBe("idle");
    expect(manager.getSnapshot()).toBe(manager.getServerSnapshot());
  });

  it.each([
    ["development", "build-a"],
    ["production", "dev"],
  ])("does not watch in %s with ID %s", async (nodeEnv, buildId) => {
    vi.stubEnv("NODE_ENV", nodeEnv);
    vi.stubEnv("NEXT_PUBLIC_BUILD_ID", buildId);
    const { request, registration } = mockBrowser();
    const manager = await import("./update-manager");
    manager.startUpdateWatcher();
    expect(await manager.checkForUpdates()).toBe("idle");
    await vi.advanceTimersByTimeAsync(60 * 60_000);
    expect(request).not.toHaveBeenCalled();
    expect(registration.update).not.toHaveBeenCalled();
  });

  it("starts once, checks after ten seconds and repeats every thirty minutes", async () => {
    const { request, registration } = mockBrowser();
    const manager = await import("./update-manager");
    manager.startUpdateWatcher();
    manager.startUpdateWatcher();
    await vi.advanceTimersByTimeAsync(9_999);
    expect(request).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(request).toHaveBeenCalledTimes(1);
    expect(request).toHaveBeenCalledWith("/api/version", { cache: "no-store" });
    expect(registration.update).toHaveBeenCalledTimes(1);
    expect(manager.getSnapshot()).toMatchObject({
      status: "up-to-date",
      lastCheckedAt: Date.now(),
    });
    await vi.advanceTimersByTimeAsync(30 * 60_000 - 10_000);
    expect(request).toHaveBeenCalledTimes(2);
  });

  it("throttles visible-tab checks and checks immediately on reconnect", async () => {
    const { browser, browserDocument, browserNavigator, request } = mockBrowser({ online: false });
    const manager = await import("./update-manager");
    manager.startUpdateWatcher();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(request).not.toHaveBeenCalled();
    browserNavigator.onLine = true;
    browser.dispatchEvent(new Event("online"));
    await vi.advanceTimersByTimeAsync(0);
    expect(request).toHaveBeenCalledTimes(1);
    browserDocument.dispatchEvent(new Event("visibilitychange"));
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    expect(request).toHaveBeenCalledTimes(1);
    browserDocument.visibilityState = "hidden";
    browserDocument.dispatchEvent(new Event("visibilitychange"));
    await vi.advanceTimersByTimeAsync(0);
    expect(request).toHaveBeenCalledTimes(1);
    browserDocument.visibilityState = "visible";
    browserDocument.dispatchEvent(new Event("visibilitychange"));
    await vi.advanceTimersByTimeAsync(0);
    expect(request).toHaveBeenCalledTimes(2);
  });

  it("publishes a manual check and shares in-flight requests", async () => {
    const { registration, request } = mockBrowser();
    const manager = await import("./update-manager");
    const listener = vi.fn();
    const unsubscribe = manager.subscribe(listener);
    registration.update.mockRejectedValueOnce(new Error("Worker update failed"));
    const first = manager.checkForUpdates();
    const second = manager.checkForUpdates();
    expect(listener).toHaveBeenCalled();
    expect(manager.getSnapshot().status).toBe("checking");
    expect(await first).toBe("up-to-date");
    expect(await second).toBe("up-to-date");
    expect(request).toHaveBeenCalledTimes(1);
    expect(manager.getSnapshot().lastCheckedAt).toBe(Date.now());
    expect(manager.getServerSnapshot().status).toBe("idle");
    unsubscribe();
  });

  it("reports offline checks and endpoint failures", async () => {
    const { browserNavigator, request } = mockBrowser({ online: false });
    const manager = await import("./update-manager");
    expect(await manager.checkForUpdates()).toBe("offline");
    expect(manager.getSnapshot().lastCheckedAt).toBe(Date.now());
    expect(request).not.toHaveBeenCalled();
    browserNavigator.onLine = true;
    request.mockResolvedValueOnce(new Response(null, { status: 503 }));
    expect(await manager.checkForUpdates()).toBe("error");
    request.mockResolvedValueOnce(Response.json({ version: "1.2.0" }));
    expect(await manager.checkForUpdates()).toBe("error");
  });

  it("offers and reloads into a new build even without service worker support", async () => {
    const { browser, request } = mockBrowser({ serviceWorker: false });
    const manager = await import("./update-manager");
    request.mockResolvedValueOnce(Response.json({ buildId: "build-b" }));
    expect(await manager.checkForUpdates()).toBe("available");
    manager.applyUpdate();
    manager.applyUpdate();
    expect(browser.location.reload).toHaveBeenCalledTimes(1);
    expect(manager.getSnapshot().applying).toBe(true);
  });

  it("remembers a dismissal without removing the update, and shows a different build", async () => {
    const { browser, request } = mockBrowser();
    let manager = await import("./update-manager");
    request.mockImplementation(async () => Response.json({ buildId: "build-b" }));
    expect(await manager.checkForUpdates()).toBe("available");
    manager.dismiss();
    expect(manager.getSnapshot()).toMatchObject({ status: "available", dismissed: true });
    expect(browser.sessionStorage.setItem).toHaveBeenCalledWith(DISMISSED_KEY, "build-b");

    // A module reset simulates a fresh page in the same tab and session.
    vi.resetModules();
    manager = await import("./update-manager");
    expect(await manager.checkForUpdates()).toBe("available");
    expect(manager.getSnapshot().dismissed).toBe(true);
    request.mockResolvedValueOnce(Response.json({ buildId: "build-c" }));
    expect(await manager.checkForUpdates()).toBe("available");
    expect(manager.getSnapshot().dismissed).toBe(false);
  });
});

describe("service worker updates", () => {
  it("offers a waiting update and reloads once when it takes control", async () => {
    const { browser, worker, registration } = mockBrowser();
    registration.waiting = mockWorker("installed");
    const manager = await import("./update-manager");
    manager.startUpdateWatcher();
    await vi.advanceTimersByTimeAsync(0);
    expect(manager.getSnapshot().status).toBe("available");
    manager.applyUpdate();
    expect(registration.waiting.postMessage).toHaveBeenCalledWith({ type: "SKIP_WAITING" });
    expect(browser.location.reload).not.toHaveBeenCalled();
    worker.dispatchEvent(new Event("controllerchange"));
    worker.dispatchEvent(new Event("controllerchange"));
    await vi.advanceTimersByTimeAsync(4_000);
    expect(browser.location.reload).toHaveBeenCalledTimes(1);
  });

  it("carries a waiting worker's dismissal over to its confirmed build ID", async () => {
    const { browser, registration, request } = mockBrowser();
    registration.waiting = mockWorker("installed");
    const manager = await import("./update-manager");
    manager.startUpdateWatcher();
    await vi.advanceTimersByTimeAsync(0);
    manager.dismiss();
    expect(browser.sessionStorage.setItem).toHaveBeenCalledWith(DISMISSED_KEY, "worker:build-a");
    request.mockResolvedValueOnce(Response.json({ buildId: "build-b" }));
    expect(await manager.checkForUpdates()).toBe("available");
    expect(manager.getSnapshot().dismissed).toBe(true);
    expect(browser.sessionStorage.setItem).toHaveBeenLastCalledWith(DISMISSED_KEY, "build-b");
  });

  it("rediscovers a waiting worker's actual build after reloading a dismissed tab", async () => {
    const { browser, registration, request } = mockBrowser();
    registration.waiting = mockWorker("installed");
    browser.sessionStorage.setItem(DISMISSED_KEY, "build-b");
    const manager = await import("./update-manager");
    manager.startUpdateWatcher();
    await vi.advanceTimersByTimeAsync(0);
    expect(manager.getSnapshot()).toMatchObject({ status: "available", dismissed: true });
    request.mockResolvedValueOnce(Response.json({ buildId: "build-c" }));
    await manager.checkForUpdates();
    expect(manager.getSnapshot().dismissed).toBe(false);
  });

  it("reloads after four seconds when activation does not take control", async () => {
    const { browser, registration } = mockBrowser();
    registration.waiting = mockWorker("installed");
    const manager = await import("./update-manager");
    manager.startUpdateWatcher();
    await vi.advanceTimersByTimeAsync(0);
    manager.applyUpdate();
    await vi.advanceTimersByTimeAsync(3_999);
    expect(browser.location.reload).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(browser.location.reload).toHaveBeenCalledTimes(1);
  });

  it("detects a worker that finishes installing after updatefound", async () => {
    const { registration } = mockBrowser();
    const manager = await import("./update-manager");
    manager.startUpdateWatcher();
    await vi.advanceTimersByTimeAsync(0);
    const installing = mockWorker("installing");
    registration.installing = installing;
    registration.dispatchEvent(new Event("updatefound"));
    expect(manager.getSnapshot().status).toBe("idle");
    installing.state = "installed";
    registration.waiting = installing;
    installing.dispatchEvent(new Event("statechange"));
    expect(manager.getSnapshot().status).toBe("available");
  });

  it("ignores first control and offers a reload when another tab activates an update", async () => {
    const { browser, worker, registration } = mockBrowser({ controlled: false });
    registration.installing = mockWorker("installing");
    const manager = await import("./update-manager");
    manager.startUpdateWatcher();
    await vi.advanceTimersByTimeAsync(0);
    registration.installing.state = "installed";
    registration.installing.dispatchEvent(new Event("statechange"));
    expect(manager.getSnapshot().status).toBe("idle");
    worker.controller = mockWorker("activated");
    worker.dispatchEvent(new Event("controllerchange"));
    expect(manager.getSnapshot().status).toBe("idle");
    worker.controller = mockWorker("activated");
    worker.dispatchEvent(new Event("controllerchange"));
    expect(manager.getSnapshot().status).toBe("available");
    expect(browser.location.reload).not.toHaveBeenCalled();
    manager.applyUpdate();
    expect(browser.location.reload).toHaveBeenCalledTimes(1);
  });
});
