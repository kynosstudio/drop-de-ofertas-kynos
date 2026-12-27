// Rota /r/<slug> do Drop de Ofertas Kynos — resolve o link rastreável e
// redireciona rápido pro destino (link de afiliado), registrando o clique.
// Mapa slug->destino vive no Supabase (tabela links_rastreaveis, leitura
// pública; escrita só admin via bot). Publishable key é pública por design.
// Slug desconhecido: página honesta com volta pra home, sem fingir.
(function (global) {
  'use strict';
  var SUPABASE_URL = 'https://iuraqddrkjqoifdzikqu.supabase.co';
  var SUPABASE_KEY = 'sb_publishable_orMCeK0F1yHCGT5nAB2prg_vaib_iHV';

  // Aceita /r/<slug>, /r/?s=<slug> e /r/<slug>/ — slug é [a-z0-9-].
  function extrairSlug(pathname, search) {
    var m = /^\/r\/([a-z0-9][a-z0-9-]{0,120})\/?$/i.exec(String(pathname || ''));
    if (m) return m[1].toLowerCase();
    var q = /[?&]s=([a-z0-9][a-z0-9-]{0,120})/i.exec(String(search || ''));
    return q ? q[1].toLowerCase() : null;
  }

  function destinoValido(url) {
    try {
      var u = new URL(String(url || ''));
      return u.protocol === 'https:' ? u.href : null;
    } catch (e) { return null; }
  }

  async function resolverSlug(slug, fetchFn) {
    var f = fetchFn || global.fetch;
    var r = await f(SUPABASE_URL + '/rest/v1/links_rastreaveis?select=slug,destino&slug=eq.'
      + encodeURIComponent(slug) + '&limit=1', {
      headers: { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + SUPABASE_KEY },
    });
    if (!r.ok) return null;
    var linhas = await r.json();
    if (!Array.isArray(linhas) || !linhas.length) return null;
    return destinoValido(linhas[0].destino);
  }

  // Clique anônimo via RPC (security definer): incrementa sem expor escrita
  // na tabela. Fire-and-forget com keepalive — nunca atrasa o redirect.
  function registrarClique(slug, fetchFn) {
    var f = fetchFn || global.fetch;
    try {
      return f(SUPABASE_URL + '/rest/v1/rpc/registrar_clique_link', {
        method: 'POST',
        headers: {
          apikey: SUPABASE_KEY, Authorization: 'Bearer ' + SUPABASE_KEY,
          'content-type': 'application/json',
        },
        body: JSON.stringify({ p_slug: slug }),
        keepalive: true,
      }).catch(function () { /* clique perdido não quebra o redirect */ });
    } catch (e) { return Promise.resolve(); }
  }

  async function executar(win) {
    var slug = extrairSlug(win.location.pathname, win.location.search);
    var status = win.document.getElementById('status');
    if (!slug) {
      if (status) status.textContent = 'Link incompleto.';
      return { ok: false, motivo: 'sem-slug' };
    }
    var destino = null;
    try { destino = await resolverSlug(slug, win.fetch.bind(win)); } catch (e) { destino = null; }
    if (!destino) {
      if (status) {
        status.innerHTML = 'Esse link não existe mais ou foi digitado errado. '
          + '<a href="/">Volta pra página de ofertas</a> e acha o produto por lá.';
      }
      return { ok: false, motivo: 'slug-desconhecido', slug: slug };
    }
    registrarClique(slug, win.fetch.bind(win));
    win.location.replace(destino);
    return { ok: true, slug: slug, destino: destino };
  }

  var api = {
    SUPABASE_URL: SUPABASE_URL, extrairSlug: extrairSlug,
    destinoValido: destinoValido, resolverSlug: resolverSlug,
    registrarClique: registrarClique, executar: executar,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.DropRotaR = api;
})(typeof window !== 'undefined' ? window : globalThis);
