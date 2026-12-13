// ===== ランダムダイス リリース版：サービスワーカー（オフラインで起動できるように） =====
// 版：0.19.14（make_release.py が書き換える。中身が1文字でも変わると、端末が新しい sw.js に入れ替える）
//
// 方針：
//   - 同じサイトのファイル（index.html・manifest・アイコン・ai/ など）は「ネット優先、つながらなければ保存した分」。
//     つながっていれば毎回いちばん新しい版を開く（更新がすぐ届く）。オフラインなら最後に開いた版で起動する。
//   - ネットが遅いとき（TIMEOUT_MS を過ぎたとき）は保存した分ですぐ起動する（裏で取りに行った新しい版は次回に使う）。
//   - ほかのサイトへの通信（オンライン対戦の仲介サーバー 0.peerjs.com など）には触らない。WebSocket・WebRTC はもともと通らない。
//   - 音源（bgm/・se/ の mp3・m4a。0.19.1〜）は「保存した分を優先」。最初に鳴らしたときに取りに行って保存し、次からはネットを使わない
//     （オフラインでも鳴る。最初に全部は読み込まない＝PRECACHE に入れない）。曲を差し替えるときはファイル名を変える。
//   - 進行状況のセーブ（localStorage の rdr_save）には触らない。キャッシュを消してもセーブは消えない。
'use strict';
const VERSION = '0.19.14';
const CACHE = 'rdr-app';            // 版ごとに分けない（版が変わってもオフライン用の分を残し、上書きしていく）
const TIMEOUT_MS = 4000;
const PRECACHE = [
  './',
  './index.html',
  './manifest.json',
  './icons/apple-touch-icon.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
];

self.addEventListener('install', (ev) => {
  ev.waitUntil((async () => {
    const c = await caches.open(CACHE);
    // 1つずつ入れる（どれかが無くても、ほかは入る）。cache:'reload' で HTTP のキャッシュを通さず最新を取る
    await Promise.all(PRECACHE.map(async (u) => {
      try { const r = await fetch(new Request(u, { cache: 'reload' })); if (r.ok) await c.put(u, r); } catch (e) {}
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (ev) => {
  ev.waitUntil((async () => {
    // 古い名前のキャッシュ（rdr-app 以外の rdr-）だけ消す
    for (const k of await caches.keys()) if (k.startsWith('rdr-') && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

// ?v=… などの付いた読み込み（ai/index.js?v=時刻 など）は、? より前が同じなら同じものとして保存する
function keyOf(req) {
  const u = new URL(req.url); u.search = ''; u.hash = '';
  return req.mode === 'navigate' ? new URL('./', self.registration.scope).href : u.href;
}

async function fromCache(key) {
  const c = await caches.open(CACHE);
  return (await c.match(key)) || (await c.match(key, { ignoreSearch: true }));
}

async function netFirst(ev) {
  const req = ev.request, key = keyOf(req);
  const net = fetch(req).then(async (r) => {
    // 正常に取れたものだけ保存（404・ほかのサイトの中身の見えない応答は保存しない）
    if (r && r.ok && r.type === 'basic') { const c = await caches.open(CACHE); await c.put(key, r.clone()); }
    return r;
  });
  ev.waitUntil(net.catch(() => {}));  // 遅くて保存した分を返したときも、取りに行った新しい版は保存する
  const timer = new Promise((res) => setTimeout(res, TIMEOUT_MS, 'timeout'));
  try {
    const r = await Promise.race([net, timer]);
    if (r !== 'timeout') return r;
    const cached = await fromCache(key);
    return cached || await net;       // 保存した分が無ければ、遅くても待つ
  } catch (e) {
    const cached = await fromCache(key);
    if (cached) return cached;
    if (req.mode === 'navigate') return new Response(
      '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width">' +
      '<body style="background:#12141a;color:#e8eaf0;font-family:sans-serif;padding:24px">' +
      '<p>オフラインです。一度ネットにつないだ状態で開くと、次からはオフラインでも起動できます。</p>',
      { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
    return Response.error();
  }
}

// 音源：保存した分があればそれ、なければ取りに行って保存（正常に全部取れたものだけ。途中までの 206 は保存しない）
async function cacheFirst(ev) {
  const req = ev.request, key = keyOf(req);
  const hit = await fromCache(key);
  if (hit) return hit;
  const r = await fetch(req);
  if (r && r.ok && r.status === 200 && r.type === 'basic') { const c = await caches.open(CACHE); ev.waitUntil(c.put(key, r.clone()).catch(() => {})); }
  return r;
}
const AUDIO = /\/(bgm|se)\/[^/]+\.(mp3|m4a)$/i;

self.addEventListener('fetch', (ev) => {
  const req = ev.request;
  if (req.method !== 'GET') return;
  const u = new URL(req.url);
  if (u.origin !== self.location.origin) return;   // ほかのサイト（オンライン対戦の仲介など）は通常どおり
  if (u.pathname.endsWith('/sw.js')) return;
  if (AUDIO.test(u.pathname) && !req.headers.has('range')) { ev.respondWith(cacheFirst(ev).catch(() => Response.error())); return; }
  ev.respondWith(netFirst(ev));
});

// 画面から版を聞けるように（設定の画面に出すときなど）
self.addEventListener('message', (ev) => {
  if (ev.data === 'version' && ev.ports && ev.ports[0]) ev.ports[0].postMessage(VERSION);
});
