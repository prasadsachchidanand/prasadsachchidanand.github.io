/*
 * The past papers without internet. This service worker keeps a copy of every page of the past papers
 * (and what they load) that is opened on this device, or saved with "Save for use without internet" on
 * the list of papers (offline.js).
 *   The site's own files come from the network when there is one, so they are always the latest, and the
 *   copy is renewed; the copy is used when there is no network, or when it is slow (TIMEOUT).
 *   MathJax and the icons (from their CDNs) come from the copy, which is renewed in the background.
 * Comments and the visitor counter need the network, and are left alone. To clear every copy, change
 * CACHE: the old one is deleted when the new service worker starts.
 */
const CACHE = 'exam-papers-1';
const TIMEOUT = 3000;   // ms to wait for the network before using the copy
const CDN = ['https://cdn.jsdelivr.net/npm/mathjax@', 'https://cdn.jsdelivr.net/npm/@mathjax/', 'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/'];

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('exam-papers-') && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

// a page is kept without its ?query (practice/?paper=… is the same page)
const keyOf = req => {
  if (req.mode !== 'navigate') return req;
  const u = new URL(req.url);
  return new Request(u.origin + u.pathname);
};

// keep a copy; a file with a version (?v=…) replaces its older versions
async function keep(req, res) {
  const c = await caches.open(CACHE), u = new URL(req.url);
  if (u.searchParams.has('v')) {
    for (const k of await c.keys()) {
      const ku = new URL(k.url);
      if (ku.origin === u.origin && ku.pathname === u.pathname && ku.search !== u.search) await c.delete(k);
    }
  }
  await c.put(req, res);
}

const OFFLINE = `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>No internet</title><style>body{font:16px/1.6 system-ui,sans-serif;max-width:36rem;margin:4rem auto;padding:0 1.25rem;color:#334155}
a{color:#4f46e5}</style></head><body><h1 style="font-size:1.4rem;color:#0f172a">No internet</h1>
<p>This page is not saved on this device yet. It will be once you open it with internet, or after
<b>Save for use without internet</b> on the <a href="/miscellaneous/exam-papers/">list of papers</a>.</p></body></html>`;

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === self.location.origin) fresh(e);
  else if (CDN.some(c => req.url.startsWith(c))) stored(e);
});

// the site's own files: the network first; the copy when offline or slow
function fresh(e) {
  const req = e.request, key = keyOf(req);
  let saving = null;
  const net = fetch(req).then(res => {
    if (res.ok && !res.redirected && res.type === 'basic') saving = keep(key, res.clone());
    return res;
  });
  e.waitUntil(net.then(() => saving, () => null).catch(() => null));
  e.respondWith((async () => {
    const hit = await caches.match(key, { ignoreVary: true });
    if (!hit) {
      try { return await net; } catch (err) {
        if (req.mode === 'navigate') return new Response(OFFLINE, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
        // an older version of a file with ?v=…, better than none
        const old = await caches.match(req, { ignoreSearch: true, ignoreVary: true });
        if (old) return old;
        throw err;
      }
    }
    const slow = new Promise(ok => { setTimeout(ok, TIMEOUT, hit); });
    return Promise.race([net.then(res => (res.ok ? res : hit), () => hit), slow]);
  })());
}

// MathJax and the icons: the copy, renewed in the background
function stored(e) {
  const req = e.request;
  let saving = null;
  const net = fetch(req).then(res => {
    if (res.ok || res.type === 'opaque') saving = keep(req, res.clone());
    return res;
  });
  e.waitUntil(net.then(() => saving, () => null).catch(() => null));
  e.respondWith(caches.match(req, { ignoreVary: true }).then(hit => hit || net));
}
