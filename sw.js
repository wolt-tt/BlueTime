const CACHE = "bluetime-2";
const FICHIERS = ["./", "index.html", "calendrier.html", "jour.html", "recap.html", "reglages.html", "style.css", "script.js", "manifest.json", "icone-192.png", "icone-512.png"];
self.addEventListener("install", (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FICHIERS))));
// Internet d'abord (pour les mises à jour), sinon la copie gardée
self.addEventListener("fetch", (e) => e.respondWith(
  fetch(e.request).then((r) => {
    const copie = r.clone();
    caches.open(CACHE).then((c) => c.put(e.request, copie));
    return r;
  }).catch(() => caches.match(e.request))
));
