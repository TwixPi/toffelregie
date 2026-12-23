// Notbetrieb: OBS merkt sich unsere Einblendung. Ist der Server kurz nicht erreichbar, steht sie trotzdem.
const C = 'regie-2',
  netz = (q, ms) =>
    new Promise((g, f) => {
      const t = setTimeout(() => f(Error('zu langsam')), ms);
      fetch(q).then(
        (r) => {
          clearTimeout(t);
          g(r);
        },
        (e) => {
          clearTimeout(t);
          f(e);
        },
      );
    });
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) =>
  e.waitUntil(
    (async () => {
      for (const k of await caches.keys()) if (k !== C) await caches.delete(k);
      await self.clients.claim();
    })(),
  ),
);
// Alte Fassungen derselben Datei fliegen raus
async function merke(schl, r) {
  if (r.status !== 200 || (/no-store/.test(r.headers.get('cache-control') || '') && !/\/o\//.test(schl))) return;
  const c = await caches.open(C),
    p = new URL(schl).pathname;
  for (const k of await c.keys()) if (new URL(k.url).pathname === p && k.url !== schl) await c.delete(k);
  await c.put(schl, r);
}
self.addEventListener('fetch', (e) => {
  const q = e.request,
    u = new URL(q.url);
  if (q.method !== 'GET' || u.origin !== location.origin || q.headers.has('range') || /\/(strom|melden)$/.test(u.pathname) || q.headers.has('authorization'))
    return;
  const seite = u.pathname.startsWith('/o/'),
    fest = u.pathname.startsWith('/a/') && !!u.search;
  if (!seite && !fest && !/^\/(a|kulisse)\//.test(u.pathname)) return;
  u.searchParams.delete('seit');
  u.hash = '';
  const schl = u.href;
  e.respondWith(
    (async () => {
      const alt = await caches.match(schl);
      if (seite) {
        try {
          const r = await netz(q, 5000);
          if (r.status >= 500) throw 0;
          e.waitUntil(merke(schl, r.clone()));
          return r;
        } catch (x) {
          if (alt) return alt;
          throw x;
        }
      }
      if (alt && fest) return alt;
      const neu = netz(q, alt ? 8000 : 30000).then((r) => {
        if (r.status === 200) e.waitUntil(merke(schl, r.clone()));
        return r;
      });
      if (alt) {
        e.waitUntil(neu.catch(() => {}));
        return alt;
      }
      return neu;
    })(),
  );
});
