// Offline-Speicher der Auto-Mechanik-App.
// Bei jeder Änderung an den Dateien die Nummer in CACHE hochzählen, damit die App sich aktualisiert.
const CACHE = 'mechanik-v3';
const VIDEO_CACHE = 'mechanik-videos';   // wird nur über den Knopf auf der Startseite gefüllt
const FONT_CACHE = 'mechanik-fonts';
const PRECACHE = [
 "./",
 "./index.html",
 "./manifest.webmanifest",
 "./00_Lernpfad.html",
 "./01_Aufbau_des_Autos.html",
 "./02_Sicherheit.html",
 "./03_Werkzeug.html",
 "./04_Fluessigkeiten_pruefen.html",
 "./05_Reifen_und_Radwechsel.html",
 "./06_Oelwechsel.html",
 "./07_Batterie_und_Starthilfe.html",
 "./08_Lampen_und_Sicherungen.html",
 "./09_Wischer_und_Filter.html",
 "./10_Warnleuchten.html",
 "./11_Bremsen.html",
 "./12_Glossar.html",
 "./13_Videos_und_Links.html",
 "./14_Mitreden.html",
 "./15_Teile_mit_Fotos.html",
 "./16_Schrauberbuch.html",
 "./17_Gesamtwerk.html",
 "./icons/apple-touch-icon.png",
 "./icons/icon-192.png",
 "./icons/icon-512.png",
 "./icons/icon-maskable-192.png",
 "./icons/icon-maskable-512.png",
 "./Videos/Anleitungen/bremsbelaege.jpg",
 "./Videos/Anleitungen/gasfeder.jpg",
 "./Videos/Anleitungen/koppelstange.jpg",
 "./Videos/Anleitungen/lackstift.jpg",
 "./Videos/Anleitungen/obd.jpg",
 "./Videos/Anleitungen/schaltknauf.jpg",
 "./Videos/Anleitungen/spiegelglas.jpg",
 "./Videos/Anleitungen/zuendkerzen.jpg"
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(PRECACHE.map(u => new Request(u, {cache: 'reload'})))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(k => k.startsWith('mechanik-v') && k !== CACHE)
    .map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

// Video aus dem Speicher liefern, auch wenn der Player nur einen Teil (Range) anfragt
async function videoResponse(req) {
  const cached = await caches.open(VIDEO_CACHE).then(c => c.match(req.url, {ignoreSearch: true}));
  if (!cached) return fetch(req);
  const range = req.headers.get('range');
  if (!range) return cached;
  const blob = await cached.blob();
  const m = /bytes=(\d*)-(\d*)/.exec(range);
  const size = blob.size;
  let start = m && m[1] !== '' ? parseInt(m[1], 10) : 0;
  let end = m && m[2] !== '' ? parseInt(m[2], 10) : size - 1;
  if (m && m[1] === '' && m[2] !== '') { start = size - parseInt(m[2], 10); end = size - 1; }
  end = Math.min(end, size - 1);
  if (start >= size || start > end) return new Response(null, {status: 416, headers: {'Content-Range': `bytes */${size}`}});
  return new Response(blob.slice(start, end + 1), {status: 206, statusText: 'Partial Content', headers: {
    'Content-Type': 'video/mp4', 'Accept-Ranges': 'bytes',
    'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': String(end - start + 1)}});
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Schriften von Google: einmal laden, dann aus dem Speicher
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(caches.open(FONT_CACHE).then(c => c.match(req).then(hit => hit || fetch(req).then(r => { c.put(req, r.clone()); return r; }))));
    return;
  }
  if (url.origin !== location.origin) return;

  if (url.pathname.includes('/Videos/') && url.pathname.endsWith('.mp4')) {
    e.respondWith(videoResponse(req));
    return;
  }

  // Seiten: erst Internet (damit Updates ankommen), sonst Speicher.
  // Antwortet das Netz nicht innerhalb von 4 Sekunden, kommt die gespeicherte Fassung.
  e.respondWith((async () => {
    const net = fetch(req, {cache: 'no-cache'}).then(r => {
      if (r.ok && r.type === 'basic') { const copy = r.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return r;
    });
    const hit = await caches.match(req, {ignoreSearch: true});
    if (hit) {
      const slow = new Promise(res => setTimeout(() => res(hit), 4000));
      return Promise.race([net.catch(() => hit), slow]);
    }
    try { return await net; }
    catch (err) { return (req.mode === 'navigate' && await caches.match('./index.html')) || Response.error(); }
  })());
});
