/* Pagina do produto do Drop: feed limpo, detalhe aqui.
   So dado real do ofertas.json / Supabase. Nada inventado. */
(function () {
  "use strict";
  const CANAL = "https://whatsapp.com/channel/0029VbEeo31HFxP5Xkc46K26";
  const LOJAS = {
    mercadolivre: { nome: "Mercado Livre", classe: "mercadolivre", sigla: "ML" },
    amazon: { nome: "Amazon", classe: "amazon", sigla: "AM" },
    shopee: { nome: "Shopee", classe: "shopee", sigla: "SH" },
    magalu: { nome: "Magalu", classe: "magalu", sigla: "MG" },
    kabum: { nome: "KaBuM", classe: "kabum", sigla: "K!" },
    pichau: { nome: "Pichau", classe: "pichau", sigla: "PC" },
    terabyte: { nome: "TerabyteShop", classe: "terabyte", sigla: "TB" },
    temu: { nome: "Temu", classe: "temu", sigla: "TM" },
    shein: { nome: "SHEIN", classe: "shein", sigla: "SN" },
  };
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const moeda = (v) => window.dropMoeda ? window.dropMoeda(v) : "";
  const desconto = (o) => (!o.precoAntigo || !o.preco || o.precoAntigo <= o.preco) ? 0 : Math.round((1 - o.preco / o.precoAntigo) * 100);
  /* polimento49: mesma regra da home — preco antigo nao confiavel nao
     vira %OFF/economia; ganha selo "preço a conferir" em toda trilha. */
  const precoAConferir = (o) => !!(o.conferirPreco || o.revisao) || desconto(o) >= 65
    || (/organizador de cabos/i.test(o.titulo || "") && o.preco > 150);
  const descontoConfiavel = (o) => precoAConferir(o) ? 0 : desconto(o);
  const seloConferir = (o) => precoAConferir(o) ? `<span class="selo-dado selo-conferir">preço a conferir</span>` : "";
  const quandoConferido = (o) => {
    const dt = o.ultimaVerificacao ? new Date(o.ultimaVerificacao) : null;
    if (!dt || !Number.isFinite(dt.getTime())) return "";
    const tz = { timeZone: "America/Sao_Paulo" };
    return dt.toLocaleDateString("pt-BR", tz) + " às " + dt.toLocaleTimeString("pt-BR", { ...tz, hour: "2-digit", minute: "2-digit" });
  };
  const semAcento = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const lojaDe = (o) => {
    const chave = typeof o === "string" ? o : o.loja;
    const l = LOJAS[chave];
    return l ? { ...l, classe: l.classe || chave } : { nome: chave || "Loja", classe: chave || "", sigla: (chave || "L").slice(0, 2).toUpperCase() };
  };
  function badgeLoja(o) {
    const l = lojaDe(o);
    const logo = (window.DROP_LOGOS_LOJAS || {})[l.classe];
    const icone = logo ? `<img src="${logo}" alt="" loading="lazy" decoding="async" onload="this.classList.add('ok')" onerror="this.closest('.loja-badge').textContent='${esc(l.nome)}'">` : esc(l.sigla);
    if (logo) return `<span class="loja-badge loja-${esc(l.classe)}" title="${esc(l.nome)}"><i class="loja-logo" aria-hidden="true">${icone}</i><span class="sr-only">${esc(l.nome)}</span></span>`;
    return `<span class="loja-badge loja-${esc(l.classe)}"><i class="loja-logo" aria-hidden="true">${icone}</i>${esc(l.nome)}</span>`;
  }
  function limparTitulo(t) { return window.dropLimparTitulo ? window.dropLimparTitulo(t) : String(t || "Oferta"); }
  /* genero: "no/do Mercado Livre", "na/da Amazon" */
  const art = (nome, forma) => window.dropArtigoLoja ? window.dropArtigoLoja(nome, forma)
    : (forma === "do" ? (/mercado livre/i.test(nome) ? "do" : "da") : (/mercado livre/i.test(nome) ? "no" : "na"));
  const urlCurta = (x) => window.dropUrlProduto ? window.dropUrlProduto(x) : "produto.html?id=" + encodeURIComponent(x.id);
  function normalizarCupom(c) {
    if (!c) return null;
    if (typeof c === "string") return c.trim() ? { codigo: c.trim() } : null;
    return (c.codigo || c.descricao) ? c : null;
  }
  function normalizar(o) {
    const imagens = Array.isArray(o.imagens) ? o.imagens.filter((u) => /^https:\/\//.test(u || "")) : [];
    const imagem = o.imagem || imagens[0] || "";
    return {
      id: String(o.id || ""),
      titulo: window.dropLimparTitulo ? window.dropLimparTitulo(o.titulo) : o.titulo,
      categoria: window.dropClassificarCategoria ? window.dropClassificarCategoria(o.titulo, o.categoria) : (o.categoria || "Outros"),
      loja: String(o.loja || "mercadolivre").toLowerCase(),
      preco: o.preco ?? null,
      precoAntigo: o.precoAntigo ?? o.preco_antigo ?? null,
      imagem,
      imagens: imagens.length ? imagens : (imagem ? [imagem] : []),
      video: /^https:\/\/[^\s"']+\.(mp4|webm)(\?|$)/i.test(o.video || "") ? o.video : "",
      link: o.link || "#",
      obs: o.obs || "",
      marca: o.marca || (o.atributos && o.atributos.marca) || "",
      vendedor: o.vendedor || o.seller || (o.atributos && (o.atributos.vendedor || o.atributos.seller)) || "",
      atributos: o.atributos || {},
      tags: o.tags || [],
      freteGratis: !!(o.freteGratis ?? o.frete_gratis),
      avaliacao: o.avaliacao ?? null,
      avaliacoes: o.avaliacoes ?? null,
      parcelas: o.parcelas || "",
      status: o.status || "valida",
      grupo: o.grupo || o.modelo || "",
      cupom: normalizarCupom(o.cupom),
      validade: o.validade || o.expira_em || o.expiraEm || "",
      historicoPreco: o.historicoPreco || o.historico_preco || [],
      ultimaVerificacao: o.ultimaVerificacao || o.ultima_verificacao || o.verificadoEm || "",
      conferirPreco: !!(o.conferirPreco || o.revisao),
      data: o.data || "",
    };
  }
  function validadeMs(o) {
    if (!o.validade) return null;
    const t = new Date(o.validade).getTime();
    return Number.isFinite(t) ? t : null;
  }
  function encerrada(o) {
    const t = validadeMs(o);
    return o.status === "invalida" || o.status === "expirada" || (t !== null && t <= Date.now())
      || !(Number(o.preco) > 0 && Number(o.precoAntigo) > Number(o.preco)); /* polimento107: sem diferenca = encerrada */
  }
  function textoValidade(o) {
    const t = validadeMs(o);
    if (t === null) return "";
    const ms = t - Date.now();
    if (ms <= 0) return "Oferta encerrada";
    const min = Math.floor(ms / 60000);
    if (min < 60) return `Termina em ${Math.max(1, min)} min`;
    const h = Math.floor(min / 60);
    if (h < 48) return `Termina em ${h}h${min % 60 ? " " + String(min % 60).padStart(2, "0") + "min" : ""}`;
    const d = new Date(t);
    return "Válido até " + d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })
      + " às " + d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  }
  function chaveModelo(o) {
    if (o.grupo) return "g:" + String(o.grupo).toLowerCase().trim();
    const t = semAcento(o.titulo);
    const modelo = t.match(/\b[a-z]{1,4}\d{2,}[a-z0-9-]*\b/);
    if (!modelo) return "";
    return "m:" + ((o.marca || "").toLowerCase() || t.split(/\s+/)[0]) + ":" + modelo[0];
  }
  function termoComparar(o) {
    /* tipo real + marca + modelo; "Kit" sozinho nao identifica produto */
    const t = String(o.titulo || "").replace(/\s+/g, " ").trim();
    const genericas = /^(kit|com|para|sem|novo|nova|original|preto|branco|cinza|azul|verde|rosa|grande|pequeno|masculino|feminino|unissex)$/i;
    const palavras = t.split(" ").filter((p) => p.length > 2 && !genericas.test(p));
    const modelo = palavras.find((p) => /[a-z]{1,6}-?\d{2,}/i.test(p)) || "";
    const marca = o.marca && !genericas.test(o.marca) ? o.marca : "";
    const partes = [palavras[0] || "", marca, modelo || palavras[1] || ""];
    const termo = [...new Set(partes.filter(Boolean))].join(" ");
    return termo.length >= 8 ? termo : palavras.slice(0, 8).join(" ");
  }
  const favoritos = () => window.dropFavoritosIds ? window.dropFavoritosIds()
    : (() => { try { const f = JSON.parse(localStorage.getItem("drop:favoritos") || "[]"); return [...new Set((Array.isArray(f) ? f : []) .map(String).filter(Boolean))]; } catch { return []; } })();
  const origemProduto = (() => { try { const o = JSON.parse(sessionStorage.getItem("drop:origem-produto") || "null");
    return o && o.url && Date.now() - o.quando < 30 * 60000 ? o : null; } catch { return null; } })();

  async function carregarOfertas() {
    let ofertas = [];
    try {
      const dados = await (await fetch("ofertas.json?v=" + Date.now())).json();
      ofertas = (Array.isArray(dados) ? dados : dados.ofertas || []).map(normalizar);
      if (!Array.isArray(dados)) {
        for (const [k, v] of Object.entries(dados.lojas || {})) {
          if (v && v.nome) LOJAS[k] = { ...(LOJAS[k] || { classe: k, sigla: k.slice(0, 2).toUpperCase() }), nome: v.nome, classe: v.classe || (LOJAS[k] && LOJAS[k].classe) || k };
        }
      }
    } catch { ofertas = []; }
    try {
      const cfg = window.DROP_SUPABASE;
      if (cfg && cfg.url && cfg.publishableKey) {
        const headers = { apikey: cfg.publishableKey, Authorization: "Bearer " + cfg.publishableKey };
        const r = await fetch(cfg.url + "/rest/v1/ofertas_site?select=*&order=criado_em.desc&limit=500", { headers });
        if (r.ok) {
          const brutas = await r.json();
          const mortas = new Set(brutas.filter((o) => ["expirada","invalida","oculta"].includes(o.status)).map((o) => o.link));
          ofertas = ofertas.filter((o) => !mortas.has(o.link));
          const doBanco = brutas.filter((o) => !String(o.id || "").startsWith("__") && o.status !== "pendente" && o.status !== "erro" && o.status !== "expirada" && o.status !== "invalida" && o.status !== "oculta").map(normalizar);
          const porLink = new Map(ofertas.map((o) => [o.link, o]));
          for (const b of doBanco) { const e = porLink.get(b.link); if (e) { e.preco = b.preco; e.precoAntigo = b.precoAntigo ?? e.precoAntigo; e.status = b.status; if (b.ultimaVerificacao) e.ultimaVerificacao = b.ultimaVerificacao; if (!e.imagem && b.imagem) e.imagem = b.imagem; } else { ofertas.unshift(b); porLink.set(b.link, b); } }
          try {
            const mapa = await (await fetch("avaliacoes.json?t=" + Date.now())).json();
            for (const o of ofertas) { const a = mapa[o.link]; if (a && !o.avaliacao) { o.avaliacao = a.avaliacao; o.avaliacoes = a.avaliacoes; } }
          } catch {}
        }
        const ro = await fetch(cfg.url + "/rest/v1/ofertas_ocultas?select=link", { headers });
        if (ro.ok) {
          const ocultos = new Set((await ro.json()).map((o) => o.link));
          ofertas = ofertas.filter((o) => !ocultos.has(o.link));
        }
      }
    } catch { /* segue com o ofertas.json */ }
    return ofertas.filter((o) => o.loja !== "shopee"); /* Shopee desativada, reversivel */
  }

  function nomeAtributo(k) {
    return { polegadas: "Polegadas", marca: "Marca", resolucao: "Resolução", hz: "Taxa de atualização", armazenamento: "Armazenamento", memoria: "Memória", potencia: "Potência", voltagem: "Voltagem", capacidade: "Capacidade" }[k]
      || k.charAt(0).toUpperCase() + k.slice(1);
  }

  function semelhantes(o, ofertas) {
    /* polimento53: mesma categoria primeiro (semelhante de verdade),
       depois o resto por desconto; sem repetir item na trilha
       (dedupe por link/id/titulo) nem o proprio produto. */
    const genericas = new Set(["kit","com","para","sem","mais","novo","nova","original","preto","branco","cinza","azul","verde","rosa","grande","pequeno","masculino","feminino","unissex","casa","oferta"]);
    const palavras = new Set(semAcento(o.titulo).split(/[^a-z0-9]+/).filter((p) => p.length > 3 && !genericas.has(p)));
    const tipoProduto = semAcento(o.titulo).split(/[^a-z0-9]+/).find((p) => p.length > 3 && !genericas.has(p)) || "";
    const vistos = new Set([o.id, o.link, semAcento(o.titulo)]);
    const dedupe = (lista) => lista.filter((x) => {
      const chaves = [x.id, x.link, semAcento(x.titulo)];
      if (chaves.some((k) => k && vistos.has(k))) return false;
      chaves.forEach((k) => k && vistos.add(k)); return true;
    });
    const base = ofertas.filter((x) => x.id !== o.id && !encerrada(x) && x.preco !== null && x.imagem && Number(x.precoAntigo) > Number(x.preco)); /* polimento108: semelhante tambem so promocao */
    const pontuados = base.map((x) => {
        const palavrasX = new Set(semAcento(x.titulo).split(/[^a-z0-9]+/));
        const comuns = [...palavras].filter((p) => palavrasX.has(p)).length;
        let pontos = comuns * 15;
        if (tipoProduto && palavrasX.has(tipoProduto)) pontos += 40;
        if (x.categoria === o.categoria && o.categoria !== "Outros") pontos += 30;
        if (o.marca && x.marca && semAcento(x.marca) === semAcento(o.marca)) pontos += 10;
        return [pontos, x, comuns];
      })
      .filter(([p, x, comuns]) => p >= 45 && comuns >= 1 && o.categoria !== "Outros" && x.categoria === o.categoria)
      .sort((a, b) => b[0] - a[0] || descontoConfiavel(b[1]) - descontoConfiavel(a[1]))
      .map(([, x]) => x);
    const mesmaCat = base.filter((x) => x.categoria === o.categoria && o.categoria !== "Outros")
      .map((x) => { const px = new Set(semAcento(x.titulo).split(/[^a-z0-9]+/));
        const comuns = [...palavras].filter((p) => px.has(p)).length;
        return [ comuns + (tipoProduto && px.has(tipoProduto) ? 2 : 0), x, comuns, !!(tipoProduto && px.has(tipoProduto)) ]; })
      .filter(([n, x, comuns, mesmoTipo]) => mesmoTipo || comuns >= 2)
      .sort((a, b) => b[0] - a[0] || desconto(b[1]) - desconto(a[1])).map(([, x]) => x);
    const resto = [...base].sort((a, b) => descontoConfiavel(b) - descontoConfiavel(a));
    /* polimento107: linha 1 semelhantes de verdade, linha 2 ofertas
       legais (sem titulo explicando). Celular rola cada linha sozinha. */
    const linha1 = dedupe([...pontuados, ...mesmaCat]).slice(0, 8);
    const linha2 = dedupe(resto).slice(0, 8);
    return { linha1, linha2, lista: [...linha1, ...linha2] };
  }

  function cardSemelhante(x) {
    const d = descontoConfiavel(x);
    const favS = favoritos().includes(String(x.id));
    return `<a class="card-semelhante" href="${esc(urlCurta(x))}" data-oferta-id="${esc(x.id)}">
      <span class="fav-btn ${favS ? "ativo" : ""}" data-fav-sem="${esc(x.id)}" role="button" aria-label="${favS ? "Desfavoritar" : "Favoritar"}: ${esc(x.titulo)}">${icon(favS ? "heart-fill" : "heart")}</span>
      <span class="foto"><img src="${esc(x.imagem)}" alt="${esc(x.titulo)}" loading="lazy" decoding="async" onerror="const c=this.closest('.card-semelhante');c.remove();if(!document.querySelectorAll('.card-semelhante').length)document.querySelector('#semelhantes').hidden=true">${d ? `<span class="off off-ml">${d}% OFF</span>` : ""}</span>
      <span class="corpo">
        <h3>${esc(x.titulo)}</h3>
        <span class="slot-antigo">${x.precoAntigo && d ? `<span class="antigo"><s>${moeda(x.precoAntigo)}</s></span>` : ""}</span>
        <span class="preco">${moeda(x.preco)}</span>
        <span class="loja">${badgeLoja(x)} ${seloConferir(x)}</span>
      </span>
    </a>`;
  }

  function ligarFavSemelhantes(grade) {
    grade.querySelectorAll("[data-fav-sem]").forEach((b) => b.addEventListener("click", (e) => {
      e.preventDefault(); e.stopPropagation();
      let lista = favoritos(); const id = String(b.dataset.favSem);
      const ativo = lista.includes(id);
      lista = ativo ? lista.filter((x) => x !== id) : [...lista, id];
      try { localStorage.setItem("drop:favoritos", JSON.stringify(lista)); } catch {}
      b.classList.toggle("ativo", !ativo); b.innerHTML = icon(!ativo ? "heart-fill" : "heart");
      window.__atualizarFavCount?.();
    }));
  }
  async function copiar(texto, botao, rotulo) {
    let feito = false;
    try { await navigator.clipboard.writeText(texto); feito = true; }
    catch {
      const ta = document.createElement("textarea");
      ta.value = texto; document.body.appendChild(ta); ta.select();
      try { feito = document.execCommand("copy"); } catch {}
      ta.remove();
    }
    if (botao && feito) { const antes = botao.innerHTML; botao.textContent = rotulo; setTimeout(() => { botao.innerHTML = antes; }, 1800); }
    return feito;
  }


  /* polimento93: historico honesto — so conferencia real com data.
     Pontos do historicoPreco + conferencia atual (ultimaVerificacao);
     preco antigo do anuncio e desconto, nunca entra aqui. */
  function pontosHistorico(o) {
    const pts = (Array.isArray(o.historicoPreco) ? o.historicoPreco : [])
      .map((h) => ({ preco: Number(h?.preco ?? h?.valor), em: new Date(h?.em || h?.data || "") }))
      .filter((h) => h.preco > 0 && Number.isFinite(h.em.getTime()));
    const conf = o.ultimaVerificacao ? new Date(o.ultimaVerificacao) : null;
    if (o.preco !== null && Number(o.preco) > 0 && conf && Number.isFinite(conf.getTime()))
      pts.push({ preco: Number(o.preco), em: conf });
    pts.sort((a, b) => a.em - b.em);
    /* comprime repeticao seguida do mesmo preco (fica a 1a data) */
    return pts.filter((h, i) => i === 0 || h.preco !== pts[i - 1].preco || h.em - pts[i - 1].em > 86400000);
  }
  function historicoHtml(o) {
    const pts = pontosHistorico(o);
    if (!pts.length) return `<div class="historico-produto"><h2>Histórico de preço no Drop</h2><p>Ainda sem conferência registrada deste preço. Quando a gente conferir na loja, o ponto entra aqui com data.</p></div>`;
    const fmtData = (dt) => dt.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "2-digit" });
    if (pts.length === 1)
      return `<div class="historico-produto"><h2>Histórico de preço no Drop</h2>
        <p>Conferência registrada: <strong>${moeda(pts[0].preco)}</strong> em ${fmtData(pts[0].em)}. A gente registra cada conferência e mostra a evolução aqui, sem inventar ponto.</p></div>`;
    const menor = Math.min(...pts.map((h) => h.preco));
    const max = Math.max(...pts.map((h) => h.preco));
    const barras = pts.map((h) => {
      const alt = max === menor ? 60 : 22 + Math.round(((h.preco - menor) / (max - menor)) * 58);
      return `<span class="hist-ponto${h.preco === menor ? " menor" : ""}" title="${moeda(h.preco)} em ${fmtData(h.em)}"><i style="height:${alt}px"></i><b>${moeda(h.preco)}</b><small>${fmtData(h.em)}</small></span>`;
    }).join("");
    return `<div class="historico-produto"><h2>Histórico de preço no Drop</h2>
      
      <div class="hist-grafico" role="img" aria-label="Evolução do preço conferido: ${pts.map((h) => moeda(h.preco) + " em " + fmtData(h.em)).join(", ")}">${barras}</div></div>`;
  }
  function render(o, ofertas) {
    try { window.DropPerfil?.registrarOlhada(o); } catch {}
    const d = desconto(o);
    const fim = encerrada(o);
    const loja = lojaDe(o);
    const fotos = o.imagens.slice(0, 8);
    const fav = favoritos().includes(o.id);
    const urlProduto = location.origin + location.pathname + "?" + urlCurta(o).split("?")[1]; /* endereco curto legivel */
    const outras = (() => {
      const chave = chaveModelo(o);
      if (!chave) return [];
      return ofertas.filter((x) => x.id !== o.id && chaveModelo(x) === chave && !encerrada(x))
        .sort((a, b) => (a.preco ?? 1e12) - (b.preco ?? 1e12));
    })();
    const specs = [];
    if (o.marca) specs.push(["Marca", o.marca]);
    for (const [k, v] of Object.entries(o.atributos || {})) {
      if (v === "" || v == null || (k === "marca" && o.marca)) continue;
      specs.push([nomeAtributo(k), k === "polegadas" ? v + '"' : String(v)]);
    }
    /* polimento89: categoria/loja ja estao no topo */
    if (o.vendedor) specs.push(["Vendedor", o.vendedor]);
    if (o.freteGratis) specs.push(["Frete", "Frete grátis no anúncio"]);
    if (o.parcelas) specs.push(["Parcelas", o.parcelas]);
        if (o.cupom && o.cupom.codigo) specs.push(["Cupom", o.cupom.codigo]);
        if (precoAConferir(o)) specs.push(["Preço antigo", "A conferir no anúncio na loja — sem desconto afirmado aqui"]);

    document.title = o.titulo + " — Drop de Ofertas Kynos";
    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc) metaDesc.content = `${o.titulo} por ${moeda(o.preco)} ${art(loja.nome, "no")} ${loja.nome}. Veja a oferta no Drop de Ofertas Kynos. #publi`;
    const por = (sel, attr, val) => { const el = document.querySelector(sel); if (el && val) el.setAttribute(attr, val); };
    por('meta[property="og:title"]', "content", document.title);
    por('meta[property="og:description"]', "content", metaDesc ? metaDesc.content : "");
    por('meta[property="og:url"]', "content", urlProduto);
    por('link[rel="canonical"]', "href", urlProduto);
    por('meta[name="twitter:title"]', "content", document.title);
    por('meta[name="twitter:description"]', "content", metaDesc ? metaDesc.content : "");
    if (o.imagem) {
      por('meta[property="og:image"]', "content", o.imagem);
      por('meta[name="twitter:image"]', "content", o.imagem);
    }

    document.querySelector("#produto").innerHTML = `
    <div class="produto-grid">
      <section class="galeria-produto" aria-label="Fotos do produto">
        <div class="foto-principal" id="foto-principal">
          ${o.video
            ? `<video src="${esc(o.video)}" poster="${esc(fotos[0] || "")}" controls playsinline preload="metadata"></video>`
            : fotos.length
              ? `<img id="foto-grande" src="${esc(fotos[0])}" alt="${esc(o.titulo)}" decoding="async">`
              : `<div class="sem-foto">${icon(ICONE_CATEGORIA[o.categoria] || "bag")}</div>`}
          ${fotos.length > 1 && !o.video ? `
            <button class="gal-nav gal-ant" id="gal-ant" type="button" aria-label="Foto anterior">${icon("chevL")}</button>
            <button class="gal-nav gal-prox" id="gal-prox" type="button" aria-label="Próxima foto">${icon("chevR")}</button>
            <span class="gal-conta-produto" id="gal-conta">1/${fotos.length}</span>` : ""}
        </div>
        ${fotos.length > 1 ? `<div class="miniaturas">${fotos.map((u, i) => `
          <button class="miniatura ${i === 0 ? "ativa" : ""}" type="button" data-foto="${i}" aria-label="Foto ${i + 1}">
            <img src="${esc(u)}" alt="" loading="lazy" decoding="async" onerror="this.closest('.miniatura').remove()">
          </button>`).join("")}</div>` : ""}
      </section>

      <section class="info-produto">
        <div class="info-topo">${badgeLoja(o)}<nav class="trilha-produto" aria-label="Você está aqui"><a href="./">Início</a> <span aria-hidden="true">›</span> <a href="${origemProduto && origemProduto.categoria === o.categoria ? esc(origemProduto.url) : "./?cat=" + semAcento(o.categoria).replace(/[^a-z0-9]+/g, "-")}">${esc(o.categoria)}</a></nav><span class="luzes-produto" aria-hidden="true"></span>${(() => { const m = ["Roupas","Esporte"].includes(o.categoria) && String(o.titulo||"").trim().match(/\s(PP|P|M|G|GG|XG|3[4-9]|4[0-5])$/i); return m ? `<span class="selo-dado selo-tamanho">Tamanho ${esc(m[1].toUpperCase())}</span>` : ""; })()}${/expans[aã]o/i.test(o.titulo||"") && /jogo|tabuleiro|heroquest/i.test(o.titulo||"") ? `<span class="selo-dado selo-expansao">Expansão: precisa do jogo base</span>` : ""}${seloConferir(o)}</div>
        <h1>${esc(o.titulo)}</h1>
        ${o.avaliacao ? `<div class="avaliacao-produto">${icon("star")} ${String(o.avaliacao).replace(".", ",")} <span>${Number(o.avaliacoes) ? "(" + Number(o.avaliacoes).toLocaleString("pt-BR") + " " + (Number(o.avaliacoes) === 1 ? "avaliação" : "avaliações") + " " + art(loja.nome, "no") + " " + esc(loja.nome) + ")" : "avaliação " + art(loja.nome, "no") + " " + esc(loja.nome)}</span> <a class="ver-comentarios" href="${esc(o.link)}" target="_blank" rel="noopener sponsored">Ver comentários na loja</a></div>` : ""}
        ${o.precoAntigo && d ? `<div class="preco-antigo-produto"><s>${moeda(o.precoAntigo)}</s></div>` : ""}
        <div class="preco-linha-produto">
          <span class="preco-produto">${o.preco !== null ? moeda(o.preco) : "Ver preço na loja"}</span>
          ${d ? `<span class="off-produto">${d}% OFF</span>` : ""}
        </div>
        ${d && o.precoAntigo ? `<div class="economia">Você economiza ${moeda(o.precoAntigo - o.preco)}</div>` : ""}
        ${o.vendedor ? `<p class="detalhe-linha"><span>Vendedor: <strong>${esc(o.vendedor)}</strong></span></p>` : ""}
        ${o.parcelas ? `<p class="detalhe-linha">${icon("wallet")} <span>${esc(o.parcelas)}</span></p>` : ""}
        ${o.freteGratis ? `<p class="detalhe-linha">${icon("truck")} <strong>Frete grátis</strong> <span>no anúncio</span></p>`
          : `<p class="detalhe-linha">${icon("truck")} <span>Frete: <strong>a confirmar na loja</strong> (varia pelo seu CEP)</span></p>`}
        ${!o.parcelas && o.preco !== null ? `<p class="detalhe-linha">${icon("wallet")} <span>Parcelas e formas de pagamento: <strong>confira na loja</strong></span></p>` : ""}
        
        ${o.validade ? `<p class="detalhe-linha validade-produto">${icon("clock")} <span id="validade-texto">${esc(textoValidade(o))}</span></p>` : ""}
        ${fim && !o.validade ? `<p class="detalhe-linha validade-produto">${icon("clock")} <span>Esta oferta saiu do ar. Veja os semelhantes abaixo.</span></p>` : ""}
        ${o.obs && !/^\s*(pix|no pix|à vista|a vista)\s*$/i.test(o.obs) ? `<p class="detalhe-linha"><span>${esc(o.obs)}</span></p>` : ""}
        ${o.cupom ? `<div class="cupom-produto">${icon("ticket")}
          <span>${esc(o.cupom.descricao || "Cupom pra usar na loja")}${(() => { const c = o.cupom; const min = c.minimo || c.compraMinima || c.valorMinimo; const cond = c.condicoes || c.condicao || c.regras; const val = c.validade && Number.isFinite(new Date(c.validade).getTime()) ? "válido até " + new Date(c.validade).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }) : ""; const faltam = [!val && "validade", !min && "compra mínima", !cond && "condições"].filter(Boolean); return [val, min ? "compra mínima: " + min : "", cond || "", faltam.length ? "a loja não informou " + faltam.join(", ") + " aqui — confira antes de fechar" : ""].filter(Boolean).map((t) => " · " + esc(t)).join(""); })()}</span>
          ${o.cupom.codigo ? `<button class="cupom-codigo grande" id="copiar-cupom" type="button">${esc(o.cupom.codigo)} ${icon("copy")}</button>` : ""}
        </div>` : ""}

        ${fim
          ? `<span class="btn-loja encerrada">${icon("clock")} Oferta encerrada</span>`
          : `<a class="btn-loja" href="${esc(o.link)}" target="_blank" rel="noopener sponsored">${icon("cart")} Ver ${art(loja.nome, "no")} ${esc(loja.nome)}</a>
`} 
        <div class="acoes-produto">
          <button class="acao-produto ${fav ? "ativo" : ""}" id="btn-fav" data-acao-fav type="button">${icon(fav ? "heart-fill" : "heart")} <span>${fav ? "Favoritado" : "Favoritar"}</span></button>
          <button class="acao-produto" id="btn-compartilhar" data-acao-share type="button">${icon("share")} <span>Compartilhar</span></button>
          <a class="acao-produto" href="comparar.html?q=${encodeURIComponent(termoComparar(o))}">${icon("scale")} <span>Comparar</span></a>
          <button class="acao-produto" id="btn-card-status" type="button">${icon("share")} <span>Criar card status</span></button>
          <button class="acao-produto" id="btn-copiar-link" type="button">${icon("copy")} <span>Copiar link</span></button>
        </div>
        ${historicoHtml(o)}
        <p class="aviso-loja">#publi · ${quandoConferido(o) ? "conferido " + quandoConferido(o) : "confira na loja"}</p>

        ${outras.length ? `<div class="outras-lojas"><h2>Mesmo produto em outra loja</h2>
          ${outras.map((x) => `<div class="outra-loja">${badgeLoja(x)}<strong>${x.preco !== null ? moeda(x.preco) : "ver na loja"}</strong> ${seloConferir(x)}<a href="${esc(x.link)}" target="_blank" rel="noopener sponsored">Ir pra loja</a></div>`).join("")}
        </div>` : ""}

        ${specs.length ? `<div class="specs-produto"><h2>Detalhes</h2>
          <dl>${specs.map(([k, v]) => `<div class="spec-linha"><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>
        </div>` : ""}
      </section>
    </div>`;

    /* galeria: delegacao no container (P0 setas mortas) + zoom */
    let atual = 0;
    const grande = document.querySelector("#foto-grande");
    fotos.forEach((u) => { const im = new Image(); im.src = u; });
    const mostrar = (i) => {
      if (!grande || !fotos.length) return;
      atual = (i + fotos.length) % fotos.length;
      grande.src = fotos[atual];
      const conta = document.querySelector("#gal-conta");
      if (conta) conta.textContent = (atual + 1) + "/" + fotos.length;
      document.querySelectorAll("[data-foto]").forEach((b) => b.classList.toggle("ativa", Number(b.dataset.foto) === atual));
    };
    const palco = document.querySelector("#foto-principal");
    palco?.addEventListener("click", (e) => {
      if (e.target.closest("#gal-ant")) { e.preventDefault(); mostrar(atual - 1); return; }
      if (e.target.closest("#gal-prox")) { e.preventDefault(); mostrar(atual + 1); return; }
      if (e.target === grande) abrirZoom();
    });
    document.querySelectorAll("[data-foto]").forEach((b) => b.addEventListener("click", () => mostrar(Number(b.dataset.foto))));
    document.addEventListener("keydown", (e) => {
      if (e.key === "ArrowLeft") mostrar(atual - 1);
      if (e.key === "ArrowRight") mostrar(atual + 1);
      if (e.key === "Escape") fecharZoom();
    });
    let toqueX = null;
    palco?.addEventListener("touchstart", (e) => { toqueX = e.touches[0].clientX; }, { passive: true });
    palco?.addEventListener("touchend", (e) => {
      if (toqueX === null || fotos.length < 2) return;
      const dx = e.changedTouches[0].clientX - toqueX;
      if (Math.abs(dx) > 40) mostrar(atual + (dx < 0 ? 1 : -1));
      toqueX = null;
    }, { passive: true });
    let soltarFocoZoom = () => {}, quemAbriuZoom = null;
    function fecharZoom() {
      const z = document.querySelector(".zoom-foto"); if (!z) return;
      soltarFocoZoom(); soltarFocoZoom = () => {};
      z.remove(); document.body.classList.remove("zoom-aberto");
      if (quemAbriuZoom && quemAbriuZoom.focus) quemAbriuZoom.focus();
      quemAbriuZoom = null;
    }
    function abrirZoom() {
      if (!fotos.length) return;
      fecharZoom();
      const z = document.createElement("div");
      quemAbriuZoom = document.activeElement && document.activeElement !== document.body ? document.activeElement : grande;
      z.className = "zoom-foto"; z.setAttribute("role", "dialog"); z.setAttribute("aria-modal", "true"); z.setAttribute("aria-label", "Foto ampliada do produto");
      z.innerHTML = `<button type="button" class="zoom-fechar" aria-label="Fechar foto ampliada">×</button>
        ${fotos.length > 1 ? `<button type="button" class="zoom-nav zoom-ant" aria-label="Foto anterior">‹</button><button type="button" class="zoom-nav zoom-prox" aria-label="Próxima foto">›</button>` : ""}
        <img src="${esc(fotos[atual])}" alt="${esc(o.titulo)}">
        <span class="zoom-legenda">${esc(o.titulo)}${o.preco !== null ? " · " + moeda(o.preco) : ""}</span><span class="zoom-conta">${atual + 1}/${fotos.length} · toque pra fechar</span>`;
      const imgZ = z.querySelector("img");
      const sincronizar = () => { imgZ.src = fotos[atual]; z.querySelector(".zoom-conta").textContent = (atual + 1) + "/" + fotos.length + " · toque pra fechar"; };
      z.addEventListener("click", (e) => {
        if (e.target.closest(".zoom-ant")) { mostrar(atual - 1); sincronizar(); return; }
        if (e.target.closest(".zoom-prox")) { mostrar(atual + 1); sincronizar(); return; }
        fecharZoom();
      });
      let zx = null;
      z.addEventListener("touchstart", (e) => { zx = e.touches[0].clientX; }, { passive: true });
      z.addEventListener("touchend", (e) => {
        if (zx === null) return;
        const dx = e.changedTouches[0].clientX - zx;
        if (Math.abs(dx) > 40) { mostrar(atual + (dx < 0 ? 1 : -1)); sincronizar(); }
        zx = null;
      }, { passive: true });
      document.body.appendChild(z);
      document.body.classList.add("zoom-aberto");
      soltarFocoZoom = window.dropPrenderFoco ? window.dropPrenderFoco(z, fecharZoom) : () => {};
      z.querySelector(".zoom-fechar")?.focus?.();
    }
    if (grande) { grande.title = "Clique pra ampliar"; grande.style.cursor = "zoom-in";
      grande.tabIndex = 0; grande.setAttribute("role", "button");
      grande.setAttribute("aria-label", "Ampliar foto do produto");
      grande.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); abrirZoom(); } }); }

    /* validade ao vivo */
    if (o.validade) {
      setInterval(() => {
        const el = document.querySelector("#validade-texto");
        if (el) el.textContent = textoValidade(o);
      }, 30000);
    }

    /* cupom */
    document.querySelector("#copiar-cupom")?.addEventListener("click", (e) => copiar(o.cupom.codigo, e.currentTarget, "Copiado!"));

    /* favorito: mesmo cofre da home, remover com Desfazer */
    document.querySelectorAll("[data-acao-fav]").forEach((btnFav) => btnFav.addEventListener("click", (e) => {
      const btn = e.currentTarget;
      let lista = favoritos();
      const indice = lista.indexOf(String(o.id));
      const tinha = indice >= 0;
      const precosAntes = (() => { try { return JSON.parse(localStorage.getItem("drop:fav-precos") || "{}"); } catch { return {}; } })();
      lista = tinha ? lista.filter((x) => x !== String(o.id)) : [...lista, String(o.id)];
      localStorage.setItem("drop:favoritos", JSON.stringify(lista));
      try {
        const precos = { ...precosAntes };
        if (tinha) delete precos[o.id]; else if (o.preco !== null) precos[o.id] = o.preco;
        localStorage.setItem("drop:fav-precos", JSON.stringify(precos));
      } catch {}
      const pintar = (fav) => {
        document.querySelectorAll("[data-acao-fav]").forEach((b) => {
          b.classList.toggle("ativo", fav);
          b.innerHTML = `${icon(fav ? "heart-fill" : "heart")} <span>${fav ? "Favoritado" : "Favoritar"}</span>`;
        });
        if (window.__atualizarFavCount) window.__atualizarFavCount(); };
      pintar(!tinha);
      /* polimento131: sem barra/toast ao favoritar ou desfavoritar */
    }));

    /* compartilhar a pagina do produto */
    document.querySelectorAll("[data-acao-share]").forEach((btnShare) => btnShare.addEventListener("click", async (e) => {
      const texto = o.titulo + (o.preco !== null ? " por " + moeda(o.preco) + (d ? ` (${d}% OFF)` : precoAConferir(o) ? " (preço a conferir na loja)" : "") : "")
        + " no Drop de Ofertas Kynos #publi";
      if (navigator.share) {
        try { await navigator.share({ title: o.titulo, text: texto, url: urlProduto }); return; } catch {}
      }
      await copiar(urlProduto, e.currentTarget, "Link copiado!"); /* sem navigator.share: botao ja nasce "Copiar link" */
    }));

    /* polimento115: card de status 1080x1920 (mesmo desenho do bot) */
    document.querySelector("#btn-card-status")?.addEventListener("click", () => {
      if (window.DropCardStatus) window.DropCardStatus.abrir({
        titulo: o.titulo, preco: o.preco, precoAntigo: o.precoAntigo,
        imagem: fotos[0] || o.imagem, conferir: precoAConferir(o), link: o.link
      });
    });

    /* polimento131: copiar o link real da oferta (afiliado), sempre visivel */
    document.querySelector("#btn-copiar-link")?.addEventListener("click", async (e) => {
      if (!o.link) return;
      const feito = await copiar(o.link, e.currentTarget, "Copiado");
      if (!feito) window.prompt("O navegador bloqueou a cópia automática. Copie o link da oferta:", o.link);
    });

    /* barra de compra no celular */
    const barra = document.querySelector("#barra-compra");
    barra.hidden = false;
    barra.innerHTML = `<span class="valor">${o.preco !== null ? moeda(o.preco) : ""}${d ? `<small>${d}% OFF ${art(loja.nome, "no")} ${esc(loja.nome)} · link de afiliado</small>` : precoAConferir(o) ? `<small>preço a conferir ${art(loja.nome, "no")} ${esc(loja.nome)} · link de afiliado</small>` : `<small>${esc(loja.nome)} · link de afiliado</small>`}</span>`
      + (fim ? `<a class="encerrada" href="#semelhantes">Ver semelhantes</a>`
             : `<a href="${esc(o.link)}" target="_blank" rel="noopener sponsored">Ver ${art(loja.nome, "no")} ${esc(loja.nome)}</a>`);

    /* semelhantes: mesma categoria primeiro, sem repetir (semelhantes()) */
    const sem = semelhantes(o, ofertas);
    if (sem.lista.length) {
      document.querySelector("#semelhantes").hidden = false;
      document.querySelector("#semelhantes h2").textContent =
        sem.linha1.length >= 2 ? "Produtos semelhantes" : "Mais ofertas pra você";
      const g1 = document.querySelector("#grade-semelhantes");
      const g2 = document.querySelector("#grade-semelhantes-2");
      g1.dataset.qtd = sem.linha1.length;
      g1.innerHTML = sem.linha1.map(cardSemelhante).join("");
      if (g2) { g2.dataset.qtd = sem.linha2.length; g2.innerHTML = sem.linha2.map(cardSemelhante).join(""); g2.hidden = !sem.linha2.length; }
      ligarFavSemelhantes(document.querySelector("#semelhantes"));
    }
  }

  async function init() {
    if (origemProduto) {
      const voltar = document.querySelector(".voltar");
      if (voltar) {
        voltar.href = origemProduto.url;
        voltar.innerHTML = `${icon("chevL")} ${origemProduto.categoria ? "Voltar pra " + esc(origemProduto.categoria) : "Voltar pras ofertas"}`;
      }
    }
    const id = new URLSearchParams(location.search).get("id") || "";
    const ofertas = await carregarOfertas();
    /* link compartilhado antigo (id longo) e endereco curto novo
       abrem o mesmo produto; o endereco exibido vira o curto. */
    const o = ofertas.find((x) => x.id === id)
      || (window.dropSlugProduto ? ofertas.find((x) => window.dropSlugProduto(x) === id) : null)
      || (window.dropSlugProduto ? ofertas.find((x) => {
        const slug = window.dropSlugProduto(x);
        return slug.replace(/-[a-z0-9]{6}$/, "") === id.replace(/-[a-z0-9]{6}$/, "");
      }) : null);
    if (o && window.dropSlugProduto && id !== window.dropSlugProduto(o)) {
      try { history.replaceState(null, "", location.pathname + "?id=" + encodeURIComponent(window.dropSlugProduto(o))); } catch {}
    }
    if (!o) {
      document.querySelector("#produto").innerHTML = `<div class="estado-produto">
        <h1>Produto não encontrado</h1>
        <p>Essa oferta pode ter saído do ar. Tem oferta boa rolando na vitrine.</p>
        <p><a class="btn btn-oferta" href="index.html">Ver ofertas</a>
        <a class="btn-sec" href="${CANAL}" target="_blank" rel="noopener">Entrar no canal</a></p>
      </div>`;
      const vistosRec = new Set();
      const recentes = ofertas.filter((x) => !encerrada(x) && x.preco !== null && x.imagem)
        .sort((a, b) => descontoConfiavel(b) - descontoConfiavel(a))
        .filter((x) => { const ks = [x.link, x.id, semAcento(x.titulo).replace(/[^a-z0-9]+/g, " ").trim() + "|" + x.loja];
          if (ks.some((k) => k && vistosRec.has(k))) return false; ks.forEach((k) => k && vistosRec.add(k)); return true; })
        .slice(0, 12);
      if (recentes.length) {
        document.querySelector("#semelhantes").hidden = false;
        document.querySelector("#semelhantes h2").textContent = "Mais ofertas pra você";
        const gradeRec = document.querySelector("#grade-semelhantes"); gradeRec.dataset.qtd = recentes.length; gradeRec.innerHTML = recentes.map(cardSemelhante).join(""); ligarFavSemelhantes(gradeRec);
      }
      return;
    }
    render(o, ofertas);
  }
  init();
})();
