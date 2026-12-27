/* Service worker do Drop (polimento48): rede primeiro, cache so de reserva.
   P0 home vazia: shell velho em cache nao pode segurar a vitrine. */
const CACHE = "drop-shell-20261227-polimento121";
const SHELL = ["./manifest.webmanifest", "./logo.jpg", "./icon-192.png", "./icon-512.png"];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;
  const navegacao = e.request.mode === "navigate";
  e.respondWith(fetch(e.request, { cache: (navegacao || /\.(html|json)$/.test(url.pathname)) ? "no-store" : "no-cache" }).then((r) => {
    /* HTML e dados nunca entram no cache: sempre frescos da rede */
    if (r.ok && !navegacao && !/\.(html|json)$/.test(url.pathname)) {
      const copia = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copia));
    }
    return r;
  }).catch(async () => {
    const hit = await caches.match(e.request);
    if (hit) return hit;
    if (navegacao) return new Response("<!doctype html><html lang=pt-BR><meta charset=utf-8><title>Drop de Ofertas</title><body style='font-family:sans-serif;background:#17181c;color:#f5f1e8;text-align:center;padding:48px 16px'><h1>Sem conexão agora</h1><p>Não consegui carregar a vitrine. Confira a internet e tente de novo.</p><p><a href='./index.html?v=20261227-polimento121' style='color:#ffb81c;font-weight:800'>Tentar de novo</a></p>", { headers: { "Content-Type": "text/html; charset=utf-8" } });
    return Response.error();
  }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(clients.matchAll({ type: "window", includeUncontrolled: true }).then((cs) => {
    const alvo = e.notification.data && e.notification.data.url; if (cs.length && !alvo) return cs[0].focus(); if (cs.length && alvo) { cs[0].navigate(alvo).catch(() => {}); return cs[0].focus(); }
    return clients.openWindow("./index.html?v=20261227-polimento121");
  }));
});

self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { d = { body: e.data ? e.data.text() : "" }; }
  e.waitUntil(self.registration.showNotification(d.title || "Drop de Ofertas", {
    body: d.body || "Oferta nova batendo teu alerta.", icon: "logo.jpg", badge: "logo.jpg",
    tag: d.tag || "drop-alertas", data: { url: d.url || "./index.html" },
  }));
});
