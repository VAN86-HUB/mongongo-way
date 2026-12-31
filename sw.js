// Service worker MongongoWay : l'app s'ouvre même avec une connexion faible.
const VERSION = 'mongongo-v222';
const COQUILLE = [
  './', './index.html', './style.css', './app.js', './manifest.json', './fonts/lora.woff',
  './icon-192.png', './icon-512.png', './badge-96.png', './fond.jpg', './chants.json'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(COQUILLE)));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((cles) =>
      Promise.all(cles.filter((k) => k !== VERSION && k !== 'mongongo-hors-ligne').map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

// Fichiers de l'app : réseau d'abord, sinon la copie en cache.
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  // Toujours vérifier auprès du serveur s'il y a une nouvelle version (sans attendre le cache du navigateur)
  const frais = e.request.mode === 'navigate'
    ? fetch(e.request.url, { cache: 'no-cache', credentials: 'same-origin' })
    : fetch(new Request(e.request, { cache: 'no-cache' }));
  const isoler = /\/(convertir\.html|convertir\.js|ffmpeg\.core\.(js|wasm|worker\.js))$/.test(url.pathname);
  e.respondWith(
    frais
      .then((rep) => {
        const copie = rep.clone();
        caches.open(VERSION).then((c) => c.put(e.request, copie));
        return isoler ? avecIsolation(rep) : rep;
      })
      .catch(() => caches.match(e.request).then((r) => (r && isoler ? avecIsolation(r) : r) || caches.match('./index.html')))
  );
});

// La page de conversion audio (FFmpeg) a besoin d'être « isolée » pour utiliser plusieurs cœurs du processeur.
// GitHub Pages ne permet pas d'ajouter ces en-têtes : le service worker les ajoute lui-même, pour ces fichiers seulement.
function avecIsolation(rep) {
  if (!rep || rep.status === 0 || rep.type === 'opaque') return rep;
  const h = new Headers(rep.headers);
  h.set('Cross-Origin-Opener-Policy', 'same-origin');
  h.set('Cross-Origin-Embedder-Policy', 'require-corp');
  h.set('Cross-Origin-Resource-Policy', 'same-origin');
  return new Response(rep.body, { status: rep.status, statusText: rep.statusText, headers: h });
}

// Notifications de l'administrateur (nouvelles demandes à valider)
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) { d = { corps: e.data && e.data.text() }; }
  // Appel manqué : on retire d'abord la notification de sonnerie restée affichée
  const avant = d.tag === 'appel-manque'
    ? self.registration.getNotifications({ tag: 'appel' }).then((l) => l.forEach((n) => n.close())).catch(() => {})
    : Promise.resolve();
  e.waitUntil(avant.then(() => self.registration.showNotification(d.titre || 'MongongoWay', {
    body: d.corps || 'Une demande attend votre validation.',
    icon: 'icon-192.png', badge: 'badge-96.png', tag: d.tag || 'mongongo', renotify: true,
    vibrate: d.tag === 'appel' ? [600, 300, 600, 300, 600, 300, 600] : [200, 100, 200], requireInteraction: d.tag === 'demandes-admin' || d.tag === 'direct' || d.tag === 'appel', data: { lien: d.lien || '#/admin' }
  })));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const cible = new URL('./' + (e.notification.data && e.notification.data.lien || '#/admin'), self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((fen) => {
    const f = fen.find((c) => c.url.startsWith(self.registration.scope));
    // Application déjà ouverte : on lui demande d'aller directement à la bonne page (offre, message…)
    if (f) {
      try { f.postMessage({ type: 'aller', lien: (e.notification.data && e.notification.data.lien) || '#/notifications' }); } catch (_) {}
      return f.focus().catch(() => (f.navigate ? f.navigate(cible) : self.clients.openWindow(cible)));
    }
    return self.clients.openWindow(cible);
  }));
});
