/// <reference lib="webworker" />
import { precacheAndRoute, createHandlerBoundToURL } from "workbox-precaching";
import { NavigationRoute, registerRoute } from "workbox-routing";
import { handleShareTarget } from "./share-target";

declare const self: ServiceWorkerGlobalScope;

precacheAndRoute(self.__WB_MANIFEST);
registerRoute(new NavigationRoute(createHandlerBoundToURL("index.html")));

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method === "POST" && new URL(request.url).pathname.endsWith("/share-target")) {
    event.respondWith(handleShareTarget(request, self.caches));
  }
});

// `registerType: "autoUpdate"` suppose que le nouveau worker s'active sans attendre : sinon il
// reste « en attente » tant que l'ancien sert une fenêtre, et une PWA Android gardée en mémoire
// ne se met jamais à jour. Le rechargement qui suit est sans perte : la séance en cours est en
// base et reprend (`useSessionPlayer().resume`).
self.addEventListener("install", () => void self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));
