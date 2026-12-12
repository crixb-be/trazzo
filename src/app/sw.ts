import { defaultCache } from "@serwist/next/worker";
import {
  ExpirationPlugin,
  NetworkFirst,
  NetworkOnly,
  PrecacheRoute,
  Serwist,
  type RouteHandlerCallbackOptions,
} from "serwist";

declare const self: {
  __SW_MANIFEST: Array<{ revision: string | null; url: string }>;
};

const OFFLINE_URL = "/~offline";
const precacheEntries = self.__SW_MANIFEST;
const pageRevision = precacheEntries.find(({ url }) => url === "/")?.revision;

// Page loads with a query string (e.g. /calculadoras?tab=rampas) are not exact
// precache hits. Try the network, then the last cached copy, then the precached
// page for the same path, and only then the offline screen.
const pages = new NetworkFirst({
  cacheName: "pages",
  networkTimeoutSeconds: 4,
  plugins: [
    {
      // A page cached by the previous worker may reference assets removed at activation.
      cacheKeyWillBeUsed: ({ request }) => {
        if (!pageRevision) return request;
        const key = new URL(request.url);
        key.searchParams.set("__trazzo_build", pageRevision);
        return key.href;
      },
    },
    new ExpirationPlugin({ maxEntries: 100 }),
  ],
});

async function handleNavigation(options: RouteHandlerCallbackOptions): Promise<Response> {
  try {
    const response = await pages.handle(options);
    if (response) return response;
  } catch {
    // Offline and never cached: fall through to the precached copies.
  }
  const url = new URL(options.request.url);
  const { pathname } = url;
  if (pathname === "/medidas") {
    const destination = new URL("/normativa?tab=medidas", url);
    const query = url.searchParams.get("q");
    if (query) destination.searchParams.set("q", query);
    return Response.redirect(destination);
  }
  const page = await serwist.matchPrecache(pathname);
  if (page) return page;
  return (await serwist.matchPrecache(OFFLINE_URL)) ?? Response.error();
}

// Every route is listed in next.config.mjs (additionalPrecacheEntries), so the
// whole app is stored on install and opens with no signal even if a screen was
// never visited.
const serwist: Serwist = new Serwist({
  precacheEntries,
  runtimeCaching: [
    // Each check must read the deployed build, even if an older response was cached.
    {
      matcher: ({ url, sameOrigin }) => sameOrigin && url.pathname === "/api/version",
      handler: new NetworkOnly(),
    },
    // Supabase responses can contain private data. Dexie is the offline copy.
    {
      matcher: ({ url }) => /^\/(rest|auth|storage)\/v1(?:\/|$)/.test(url.pathname),
      handler: new NetworkOnly(),
    },
    {
      matcher: ({ request, sameOrigin }) => sameOrigin && request.mode === "navigate",
      handler: handleNavigation,
    },
    ...defaultCache,
  ],
  skipWaiting: false,
  clientsClaim: true,
  fallbacks: {
    entries: [{ url: OFFLINE_URL, matcher: ({ request }) => request.destination === "document" }],
  },
});

// Serwist registers precaching first. Documents use network-first navigation,
// which can still fall back to the precached page when there is no signal.
const precacheRoute = serwist.routes.get("GET")?.find((route) => route instanceof PrecacheRoute);
if (precacheRoute) {
  const matchPrecache = precacheRoute.match;
  precacheRoute.match = (options) => options.request.mode !== "navigate" && matchPrecache(options);
}

serwist.addEventListeners();
