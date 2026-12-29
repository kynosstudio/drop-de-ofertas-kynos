/* polimento134: personalizacao e colecoes de favoritos, 100% neste
   aparelho (localStorage). Nada aqui vai pra servidor: o site le o
   que a pessoa pesquisa/olha/favorita NESTE navegador e ordena o
   "Em destaque pra voce" com isso. Sem dado, nao finge: quem chama
   recebe personalizado=false e usa o fallback honesto.
   Tambem guarda as colecoes proprias dos favoritos ("Meu setup"...).
   A conta (conta.js) sincroniza colecoes/avatar quando logado. */
(function (raiz) {
  "use strict";
  const K_USO = "drop:perfil-uso", K_COL = "drop:fav-colecoes";
  const DIA = 86400000, VALIDADE = 90 * DIA, MAX_ENTRADAS = 60;
  const semAcento = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const palavras = (t) => semAcento(t).split(/[^a-z0-9]+/).filter((p) => p.length > 2);
  const faixaDe = (d) => { const h = d.getHours(); return h < 6 ? "madrugada" : h < 12 ? "manha" : h < 18 ? "tarde" : "noite"; };

  function storagePadrao() { try { return raiz.localStorage; } catch { return null; } }
  function ler(st, k, padrao) { try { const v = JSON.parse((st || storagePadrao())?.getItem(k) || "null"); return v ?? padrao; } catch { return padrao; } }
  function gravar(st, k, v) { try { (st || storagePadrao())?.setItem(k, JSON.stringify(v)); } catch {} }

  function perfilVazio() { return { v: 1, buscas: {}, categorias: {}, lojas: {}, termos: {}, rotina: {}, vistos: {} }; }
  function podarMapa(mapa, agora) {
    const entradas = Object.entries(mapa || {})
      .filter(([, v]) => v && Number.isFinite(v.t) && agora - v.t < VALIDADE && v.n > 0)
      .sort((a, b) => (b[1].n - a[1].n) || (b[1].t - a[1].t)).slice(0, MAX_ENTRADAS);
    return Object.fromEntries(entradas);
  }
  function podar(p, agora) {
    p.buscas = podarMapa(p.buscas, agora); p.categorias = podarMapa(p.categorias, agora);
    p.lojas = podarMapa(p.lojas, agora); p.termos = podarMapa(p.termos, agora);
    for (const faixa of Object.keys(p.rotina || {})) {
      p.rotina[faixa] = podarMapa(p.rotina[faixa], agora);
      if (!Object.keys(p.rotina[faixa]).length) delete p.rotina[faixa];
    }
    p.vistos = Object.fromEntries(Object.entries(p.vistos || {})
      .filter(([, t]) => Number.isFinite(t) && agora - t < VALIDADE).slice(-120));
    return p;
  }
  function perfil(opcoes = {}) {
    const agora = opcoes.agora ?? Date.now();
    let p = ler(opcoes.storage, K_USO, null);
    if (!p || typeof p !== "object") {
      p = perfilVazio();
      /* migra o interesse antigo (drop:interesses) sem inventar data:
         entra como sinal fraco de hoje, uma vez so. */
      const antigo = ler(opcoes.storage, "drop:interesses", null);
      if (antigo) {
        for (const [t, n] of Object.entries(antigo.termos || {})) p.buscas[semAcento(t)] = { n: Math.min(5, Number(n) || 1), t: agora };
        for (const [c, n] of Object.entries(antigo.categorias || {})) p.categorias[c] = { n: Math.min(5, Number(n) || 1), t: agora };
      }
    }
    p = { ...perfilVazio(), ...p };
    return podar(p, agora);
  }
  function salvarPerfil(p, opcoes = {}) { gravar(opcoes.storage, K_USO, podar(p, opcoes.agora ?? Date.now())); }
  function bump(mapa, chave, peso, agora) {
    chave = String(chave || "").trim(); if (chave.length < 2) return;
    const atual = mapa[chave] || { n: 0, t: agora };
    atual.n = Math.min(30, atual.n + peso); atual.t = agora; mapa[chave] = atual;
  }
  function registrarRotina(p, categoria, agora) {
    const faixa = faixaDe(new Date(agora));
    p.rotina[faixa] = p.rotina[faixa] || {};
    if (categoria) bump(p.rotina[faixa], categoria, 1, agora);
    else bump(p.rotina[faixa], "__visita", 1, agora);
  }
  function registrarBusca(termo, opcoes = {}) {
    const agora = opcoes.agora ?? Date.now(); const p = perfil({ ...opcoes, agora });
    for (const t of palavras(termo)) bump(p.buscas, t, 1, agora);
    registrarRotina(p, opcoes.categoria || "", agora);
    salvarPerfil(p, { ...opcoes, agora }); return p;
  }
  function registrarCategoria(categoria, opcoes = {}) {
    const agora = opcoes.agora ?? Date.now(); const p = perfil({ ...opcoes, agora });
    bump(p.categorias, categoria, opcoes.peso || 1, agora);
    registrarRotina(p, categoria, agora);
    salvarPerfil(p, { ...opcoes, agora }); return p;
  }
  /* olhou/abriu/favoritou um produto: categoria, loja e palavras do
     titulo viram sinal; o id entra em vistos (nao repetir o mesmo). */
  function registrarOlhada(oferta, opcoes = {}) {
    if (!oferta) return perfil(opcoes);
    const agora = opcoes.agora ?? Date.now(); const p = perfil({ ...opcoes, agora });
    const peso = opcoes.peso || 1;
    bump(p.categorias, oferta.categoria, peso, agora);
    bump(p.lojas, oferta.loja, peso, agora);
    for (const t of palavras(oferta.titulo).slice(0, 8)) bump(p.termos, t, peso * 0.5, agora);
    if (oferta.id) p.vistos[String(oferta.id)] = agora;
    registrarRotina(p, oferta.categoria, agora);
    salvarPerfil(p, { ...opcoes, agora }); return p;
  }
  function totalSinais(p) {
    const soma = (m) => Object.values(m || {}).reduce((n, v) => n + (v.n || 0), 0);
    return soma(p.buscas) + soma(p.categorias) + soma(p.lojas) + soma(p.termos);
  }
  function temDados(p, favoritos = []) { return totalSinais(p) >= 2 || favoritos.length > 0; }

  /* Pontua afinidade. base = forca da oferta (desconto confiavel,
     quem chama passa). Favorito parecido pesa; o proprio favorito e
     o ja visto nao sao empurrados de novo no destaque. */
  function pontuar(oferta, ctx = {}) {
    const p = ctx.perfil || perfil(ctx);
    const agora = ctx.agora ?? Date.now();
    const favoritos = ctx.favoritos || [];
    const favIds = new Set(favoritos.map((f) => String(f.id ?? f)));
    if (favIds.has(String(oferta.id))) return -Infinity;
    const txt = semAcento([oferta.titulo, oferta.categoria, oferta.marca, ...(oferta.tags || [])].join(" "));
    let pontos = (ctx.base ? ctx.base(oferta) : 0) * 0.3;
    for (const [termo, v] of Object.entries(p.buscas || {})) if (txt.includes(termo)) pontos += v.n * 6;
    for (const [termo, v] of Object.entries(p.termos || {})) if (txt.includes(termo)) pontos += v.n * 3;
    if (p.categorias?.[oferta.categoria]) pontos += p.categorias[oferta.categoria].n * 4;
    if (p.lojas?.[oferta.loja]) pontos += p.lojas[oferta.loja].n;
    const faixa = faixaDe(new Date(agora));
    if (p.rotina?.[faixa]?.[oferta.categoria]) pontos += p.rotina[faixa][oferta.categoria].n * 1.5;
    const palavrasFav = new Set();
    for (const f of favoritos) {
      if (!f || typeof f !== "object") continue;
      if (f.categoria && f.categoria === oferta.categoria) pontos += 15;
      if (f.loja && f.loja === oferta.loja) pontos += 5;
      palavras(f.titulo).forEach((t) => palavrasFav.add(t));
    }
    for (const t of palavras(oferta.titulo)) if (palavrasFav.has(t)) pontos += 2;
    if (p.vistos?.[String(oferta.id)]) pontos -= 4; /* ja olhou: nao repete no topo */
    return pontos;
  }
  function selecionarDestaque(ofertas, ctx = {}) {
    const limite = ctx.limite || 4;
    const p = ctx.perfil || perfil(ctx);
    const favoritos = ctx.favoritos || [];
    const personalizado = temDados(p, favoritos);
    const excluir = ctx.excluir || new Set();
    const favIds = new Set(favoritos.map((f) => String(f.id ?? f)));
    const candidatas = (ofertas || []).filter((o) => !excluir.has(o.id) && !favIds.has(String(o.id)));
    const ordenadas = candidatas
      .map((o) => ({ o, pontos: personalizado ? pontuar(o, { ...ctx, perfil: p }) : (ctx.base ? ctx.base(o) : 0) }))
      .sort((a, b) => (b.pontos - a.pontos) || ((ctx.base ? ctx.base(b.o) : 0) - (ctx.base ? ctx.base(a.o) : 0)));
    const escolhidas = [], porCat = {};
    for (const { o } of ordenadas) {
      if (escolhidas.length >= limite) break;
      if ((porCat[o.categoria] || 0) >= 2) continue;
      porCat[o.categoria] = (porCat[o.categoria] || 0) + 1; escolhidas.push(o);
    }
    for (const { o } of ordenadas) {
      if (escolhidas.length >= limite) break;
      if (!escolhidas.includes(o)) escolhidas.push(o);
    }
    return { ofertas: escolhidas, personalizado };
  }

  /* Ofertas do dia (polimento135): saiu HOJE (criadoEm = data de
     publicacao/garimpo; criado_em no Supabase), dia no fuso de quem
     visita — e so as MELHORES 4, nao tudo que saiu. Ranking:
     desconto maior pesa mais (1 ponto por % confiavel), menor preco
     ajuda (bonus em escala log: barato pontua, caro nao zera o
     desconto) e a preferencia da pessoa neste aparelho (buscas/
     favoritos/categorias, o mesmo perfil do destaque) impulsiona
     com teto, pra melhor pro usuario subir sem um desconto fraco
     passar na frente de um desconto forte so por afinidade.
     Menos de 4 hoje = mostra as que tem; nada de ontem disfarcado.
     O retorno traz totalHoje pra tela dizer "4 melhores de N". */
  function diaLocal(data, timeZone) {
    try { return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(data); }
    catch { return data.toISOString().slice(0, 10); }
  }
  function descontoDe(o, ctx) {
    if (ctx.base) return Math.max(0, Number(ctx.base(o)) || 0);
    if (Number.isFinite(o.desconto)) return Math.max(0, o.desconto);
    const p = Number(o.preco), a = Number(o.precoAntigo);
    return p > 0 && a > p ? Math.round((1 - p / a) * 100) : 0;
  }
  function pontosDoDia(o, ctx, p) {
    const desconto = descontoDe(o, ctx);
    const preco = Number(o.preco);
    const bonusPreco = preco > 0 ? Math.max(0, Math.min(12, 12 - Math.log10(preco) * 4)) : 0;
    /* favorito dela mesma nao exclui aqui: afinidade sem o proprio */
    const favoritos = (ctx.favoritos || []).filter((f) => String(f?.id ?? f) !== String(o.id));
    const afinidade = temDados(p, ctx.favoritos || [])
      ? Math.max(0, Math.min(30, pontuar(o, { ...ctx, perfil: p, favoritos, base: null }) * 0.5))
      : 0;
    return desconto + bonusPreco + afinidade;
  }
  function ofertasDoDia(ofertas, ctx = {}) {
    const agora = new Date(ctx.agora ?? Date.now());
    const hoje = diaLocal(agora, ctx.timeZone);
    const limite = ctx.limite ?? 4;
    const p = ctx.perfil || perfil(ctx);
    const deHoje = (ofertas || [])
      .map((o) => ({ o, t: new Date(o.criadoEm || o.criado_em || "").getTime() }))
      .filter(({ t }) => Number.isFinite(t) && diaLocal(new Date(t), ctx.timeZone) === hoje)
      .map(({ o, t }) => ({ o, t, pontos: pontosDoDia(o, ctx, p), desconto: descontoDe(o, ctx) }))
      .sort((a, b) => (b.pontos - a.pontos) || (b.desconto - a.desconto)
        || ((Number(a.o.preco) || Infinity) - (Number(b.o.preco) || Infinity)) || (b.t - a.t));
    const melhores = deHoje.slice(0, limite).map(({ o }) => o);
    melhores.totalHoje = deHoje.length;
    return melhores;
  }

  /* ---------- colecoes dos favoritos ---------- */
  function colecoes(opcoes = {}) {
    const c = ler(opcoes.storage, K_COL, null);
    if (!c || typeof c !== "object") return { colecoes: [], mapa: {} };
    return { colecoes: Array.isArray(c.colecoes) ? c.colecoes.filter((x) => x && x.id && x.nome) : [],
             mapa: (c.mapa && typeof c.mapa === "object") ? c.mapa : {} };
  }
  function salvarColecoes(c, opcoes = {}) { gravar(opcoes.storage, K_COL, c); return c; }
  function criarColecao(nome, opcoes = {}) {
    nome = String(nome || "").trim().slice(0, 40); if (!nome) return null;
    const c = colecoes(opcoes);
    if (c.colecoes.some((x) => semAcento(x.nome) === semAcento(nome))) return null;
    const nova = { id: "c" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), nome };
    c.colecoes.push(nova); salvarColecoes(c, opcoes); return nova;
  }
  function renomearColecao(id, nome, opcoes = {}) {
    nome = String(nome || "").trim().slice(0, 40); if (!nome) return false;
    const c = colecoes(opcoes); const alvo = c.colecoes.find((x) => x.id === id);
    if (!alvo || c.colecoes.some((x) => x.id !== id && semAcento(x.nome) === semAcento(nome))) return false;
    alvo.nome = nome; salvarColecoes(c, opcoes); return true;
  }
  function apagarColecao(id, opcoes = {}) {
    const c = colecoes(opcoes);
    c.colecoes = c.colecoes.filter((x) => x.id !== id);
    for (const fav of Object.keys(c.mapa)) if (c.mapa[fav] === id) delete c.mapa[fav];
    salvarColecoes(c, opcoes); return c;
  }
  function atribuirColecao(favId, colecaoId, opcoes = {}) {
    const c = colecoes(opcoes);
    if (colecaoId && c.colecoes.some((x) => x.id === colecaoId)) c.mapa[String(favId)] = colecaoId;
    else delete c.mapa[String(favId)];
    salvarColecoes(c, opcoes); return c;
  }
  const colecaoDe = (favId, opcoes = {}) => colecoes(opcoes).mapa[String(favId)] || "";

  const api = { perfil, registrarBusca, registrarCategoria, registrarOlhada, temDados, pontuar,
    selecionarDestaque, ofertasDoDia, colecoes, salvarColecoes, criarColecao, renomearColecao,
    apagarColecao, atribuirColecao, colecaoDe, faixaDe, K_USO, K_COL };
  raiz.DropPerfil = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
