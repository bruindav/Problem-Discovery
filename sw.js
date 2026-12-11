// fix-30: service worker voor installeerbaarheid (PWA).
// Strategie: netwerk eerst, cache alleen als terugval. Zo krijg je na elke
// nieuwe fix direct de nieuwste versie (belangrijk voor het build-label) en
// blijft de app-schil beschikbaar als de verbinding even wegvalt.
// /api/* en alle externe domeinen (Firebase, CDN's) gaan nooit via de cache.
// fix-31: nieuwe cache-naam en de opgesplitste bestanden (css/, js/, config/) in de app-schil.
// fix-32: nieuwe bestanden voor de stappen.
// fix-33: testoverzicht.
// fix-34: AI-assistent als paneel.
// fix-35: mobiele weergave.
// fix-36: requirements.
// fix-37: antwoorden op ronde-1-vragen uit het AI-gesprek.
// fix-38: duidelijkere ronde-1-vraag.
// fix-39: RACI-uitleg en AI-voorstel.
// fix-40: geen dubbele stakeholdervoorstellen.
// fix-41: SMART, taalcheck, begrippenlijst (ba-smart.jsx).
// fix-44: stap Business rules (ba-rules.jsx).
// fix-43: requirements importeren uit CSV.
// fix-42: AI-account per gebruiker (ai-account.jsx); /api/relay gaat net als /api/claude buiten de cache.
const CACHE = "pd-shell-v15";
const SHELL = [
  "/",
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/favicon.svg",
  "/css/app.css",
  "/css/business-analyse.css",
  "/js/common.jsx",
  "/js/pd-data.jsx",
  "/js/ba-storage.jsx",
  "/js/ba-ai.jsx",
  "/js/ba-doel.jsx",
  "/js/ba-stakeholders.jsx",
  "/js/ai-account.jsx",
  "/js/ba-smart.jsx",
  "/js/ba-requirements.jsx",
  "/js/ba-rules.jsx",
  "/js/ba-app.jsx",
  "/js/testoverzicht.jsx",
  "/js/app.jsx",
  "/config/tests.json",
  "/config/pricing.json",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => Promise.all(SHELL.map((url) => cache.add(url).catch(() => {}))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;

  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.ok && res.type === "basic") {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() =>
        caches.match(req).then((hit) => hit || (req.mode === "navigate" ? caches.match("/") : Response.error()))
      )
  );
});
