/* Smart Caddie: keeps a copy of the page so it opens with no signal. Build 35acf4b14b
   Only the page itself is handled here. Course files are saved by the page (src/js/store.js); weather, fonts and
   everything else always go to the network. The page is fetched fresh whenever there is a signal, so a new version
   shows at once; the saved copy is used only if the network fails or takes over 3 seconds.
   The live page (scope .../) and the test page (scope .../test/) each have their own worker and their own saved copy:
   this worker answers for its own folder's index page and nothing below it. */
const SCOPE = new URL(self.registration.scope),
  KIND = /\/test\/$/.test(SCOPE.pathname) ? "test" : "live",
  PREFIX = `smartcaddie-shell-${KIND}-`,
  SHELL = PREFIX + "v1",
  PAGE = SCOPE.href,
  WAIT_MS = 3000;
const isPage = (url) =>
  url.origin === SCOPE.origin && (url.pathname === SCOPE.pathname || url.pathname === SCOPE.pathname + "index.html");
const fresh = () => fetch(PAGE, { cache: "no-store" });
const keep = async (res) => {
  if (res && res.ok) await (await caches.open(SHELL)).put(PAGE, res.clone());
  return res;
};
self.addEventListener("install", (e) => {
  self.skipWaiting(); // a new worker takes over straight away, so an old one can never hold the page back
  e.waitUntil(
    fresh()
      .then(keep)
      .catch(() => {}),
  );
});
self.addEventListener("activate", (e) => {
  e.waitUntil(
    (async () => {
      for (const k of await caches.keys()) if (k.startsWith(PREFIX) && k !== SHELL) await caches.delete(k);
      await self.clients.claim();
    })(),
  );
});
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || !isPage(new URL(e.request.url))) return;
  e.respondWith(
    (async () => {
      const saved = await (await caches.open(SHELL)).match(PAGE),
        net = fresh().then(keep);
      if (!saved) return net;
      e.waitUntil(net.catch(() => {})); // a slow answer still refreshes the saved copy for next time
      const res = await Promise.race([net.catch(() => null), new Promise((done) => setTimeout(done, WAIT_MS, null))]);
      return res && res.ok ? res : saved;
    })(),
  );
});
