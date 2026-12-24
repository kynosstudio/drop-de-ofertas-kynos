/* Monte o seu — Monte sua casa.
   Sugere itens por cômodo usando só ofertas reais do ofertas.json.
   Regra de ouro: item só entra se o título casar com as palavras-chave
   daquele item do cômodo (geladeira nunca aparece no quarto). */
(function () {
  "use strict";

  var COMODOS = {
    quarto: {
      nome: "Quarto", icone: "bed",
      itens: [
        { id: "cama", nome: "Cama / colchão", palavras: ["cama box", "colchao", "cama casal", "cama solteiro", "box casal"] },
        { id: "roupa-cama", nome: "Manta / edredom", palavras: ["manta", "edredom", "lencol", "cobertor", "jogo de cama"] },
        { id: "guarda-roupa", nome: "Guarda-roupa", palavras: ["guarda-roupa", "guarda roupa", "roupeiro", "comoda"] },
        { id: "luminaria", nome: "Luminária", palavras: ["luminaria", "abajur"] },
        { id: "clima", nome: "Ventilador / ar-condicionado", palavras: ["ventilador", "ar condicionado", "ar-condicionado", "climatizador"] },
        { id: "escrivaninha", nome: "Escrivaninha / cadeira", palavras: ["escrivaninha", "mesa de estudo", "cadeira de escritorio", "cadeira gamer"] }
      ]
    },
    sala: {
      nome: "Sala", icone: "sofa",
      itens: [
        { id: "sofa", nome: "Sofá", palavras: ["sofa", "poltrona"] },
        { id: "tv", nome: "TV", palavras: ["smart tv", "televisao", "tv 4k", "tv led"] },
        { id: "rack", nome: "Rack / painel", palavras: ["rack", "painel para tv", "estante"] },
        { id: "clima", nome: "Ventilador / ar-condicionado", palavras: ["ventilador", "ar condicionado", "ar-condicionado", "climatizador"] },
        { id: "luminaria", nome: "Luminária", palavras: ["luminaria", "abajur"] },
        { id: "organizador", nome: "Organizador", palavras: ["organizador"] }
      ]
    },
    cozinha: {
      nome: "Cozinha", icone: "utensils",
      itens: [
        { id: "geladeira", nome: "Geladeira", palavras: ["geladeira", "refrigerador"] },
        { id: "fogao", nome: "Fogão / cooktop", palavras: ["fogao", "cooktop", "forno eletrico"] },
        { id: "airfryer", nome: "Air fryer", palavras: ["air fryer", "fritadeira"] },
        { id: "cafeteira", nome: "Cafeteira", palavras: ["cafeteira", "cafe expresso", "dolce gusto"] },
        { id: "utensilios", nome: "Panelas / facas", palavras: ["jogo de panelas", "panela", "jogo facas", "jogo de facas", "facas tramontina"] },
        { id: "mesa", nome: "Aparelho de jantar / copos", palavras: ["aparelho de jantar", "jogo de jantar", "copo termico", "jogo de copos", "garrafa termica"] }
      ]
    },
    banheiro: {
      nome: "Banheiro", icone: "shower",
      itens: [
        { id: "balanca", nome: "Balança", palavras: ["balanca"] },
        { id: "cabelo", nome: "Secador / escova", palavras: ["escova secadora", "secador de cabelo", "chapinha"] },
        { id: "chuveiro", nome: "Chuveiro", palavras: ["chuveiro", "ducha"] },
        { id: "espelho", nome: "Espelho", palavras: ["espelho"] },
        { id: "toalha", nome: "Toalhas", palavras: ["toalha de banho", "jogo de toalhas", "toalha"] },
        { id: "cuidados", nome: "Cuidados / perfume", palavras: ["perfume", "kit primeira rotina", "skincare", "desodorante colonia"] }
      ]
    },
    area: {
      nome: "Área externa", icone: "sun",
      itens: [
        { id: "churrasqueira", nome: "Churrasqueira", palavras: ["churrasqueira"] },
        { id: "ventilador", nome: "Ventilador", palavras: ["ventilador", "climatizador"] },
        { id: "copo", nome: "Copo / garrafa térmica", palavras: ["copo termico", "garrafa termica", "garrafa inox"] },
        { id: "iluminacao", nome: "Iluminação externa", palavras: ["refletor", "luminaria solar", "luminaria externa"] },
        { id: "piscina", nome: "Piscina / lazer", palavras: ["piscina", "guarda-sol", "guarda sol", "espreguicadeira"] },
        { id: "ferramentas", nome: "Ferramentas", palavras: ["jogo de chave", "caixa de ferramentas", "furadeira", "parafusadeira"] }
      ]
    },
    lavanderia: {
      nome: "Lavanderia", icone: "washing",
      itens: [
        { id: "maquina", nome: "Máquina de lavar", palavras: ["maquina de lavar", "lava e seca", "lavadora"] },
        { id: "tanque", nome: "Tanque", palavras: ["tanque de lavar", "tanque"] },
        { id: "varal", nome: "Varal", palavras: ["varal"] },
        { id: "ferro", nome: "Ferro de passar", palavras: ["ferro de passar", "vaporizador de roupas"] },
        { id: "aspirador", nome: "Aspirador / limpeza", palavras: ["aspirador", "robo aspirador", "vassoura eletrica"] },
        { id: "cesto", nome: "Cesto / organizador", palavras: ["cesto de roupa", "cesto organizador", "organizador de lavanderia"] }
      ]
    }
  };

  function normalizar(s) {
    return String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  }
  function desconto(o) {
    return o.precoAntigo && o.preco && o.precoAntigo > o.preco
      ? Math.round((1 - o.preco / o.precoAntigo) * 100) : 0;
  }
  function valida(o) {
    if (!o || o.preco == null || !o.link || !o.titulo) return false;
    if (o.status && o.status !== "valida") return false;
    var v = o.validade || o.expiraEm || o.expira_em;
    if (v && new Date(v).getTime() < Date.now()) return false;
    return true;
  }
  /* Casa título x item do cômodo. Só palavra-chave do item, nada de
     "categoria parecida" — é isso que impede geladeira no quarto. */
  function corresponde(oferta, item) {
    var t = normalizar(oferta.titulo);
    return item.palavras.some(function (p) { return t.indexOf(normalizar(p)) !== -1; });
  }
  function alternativas(ofertas, item) {
    return ofertas.filter(function (o) { return valida(o) && corresponde(o, item); })
      .sort(function (a, b) { return desconto(b) - desconto(a) || a.preco - b.preco; });
  }
  /* Preenche um cômodo: melhor oferta de cada item, sem repetir oferta
     já usada em outro cômodo da montagem. */
  function sugerir(ofertas, tipo, usados) {
    usados = usados || {};
    var itens = {};
    COMODOS[tipo].itens.forEach(function (item) {
      var alt = alternativas(ofertas, item).filter(function (o) { return !usados[o.id]; });
      itens[item.id] = alt.length ? alt[0].id : null;
      if (itens[item.id]) usados[itens[item.id]] = true;
    });
    return itens;
  }

  var api = { COMODOS: COMODOS, corresponde: corresponde, alternativas: alternativas, sugerir: sugerir, valida: valida, desconto: desconto };
  if (typeof module !== "undefined" && module.exports) { module.exports = api; return; }
  window.__monte = api;

  /* ---------- interface ---------- */
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
  var moeda = function (v) { return Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }); };
  var LOJAS = { mercadolivre: "Mercado Livre", amazon: "Amazon", shopee: "Shopee", magalu: "Magalu", kabum: "KaBuM", pichau: "Pichau", terabyte: "TerabyteShop" };
  var CHAVE = "drop:monte-v1";
  var icone = function (nome) { return window.icon ? window.icon(nome) : ""; };
  function seloLoja(o) {
    return '<span class="monte-loja ' + esc(o.loja || "") + '">' + icone("store") + esc(LOJAS[o.loja] || o.loja || "Loja") + "</span>";
  }
  var painel = { uid: null, item: null, busca: "", loja: "" };
  var ofertas = [], porId = {};
  var estado = null;

  function novoComodo(tipo, usados) {
    return { uid: tipo + "-" + Math.random().toString(36).slice(2, 8), tipo: tipo, itens: sugerir(ofertas, tipo, usados), extras: [] };
  }
  function usadosAtuais(excetoUid) {
    var u = {};
    (estado ? estado.comodos : []).forEach(function (c) {
      if (c.uid === excetoUid) return;
      Object.keys(c.itens).forEach(function (k) { if (c.itens[k]) u[c.itens[k]] = true; });
      c.extras.forEach(function (id) { u[id] = true; });
    });
    return u;
  }
  function salvar() { try { localStorage.setItem(CHAVE, JSON.stringify(estado)); } catch (e) {} }
  function carregar() {
    try {
      var e = JSON.parse(localStorage.getItem(CHAVE) || "null");
      if (e && Array.isArray(e.comodos) && e.comodos.length) {
        e.comodos = e.comodos.filter(function (c) { return COMODOS[c.tipo]; });
        e.comodos.forEach(function (c) {
          c.extras = (c.extras || []).filter(function (id) { return porId[id]; });
          COMODOS[c.tipo].itens.forEach(function (item) {
            if (c.itens[item.id] && !porId[c.itens[item.id]]) c.itens[item.id] = null;
          });
        });
        if (e.comodos.length) return e;
      }
    } catch (err) {}
    var usados = {};
    return { comodos: [novoComodo("quarto", usados), novoComodo("sala", usados), novoComodo("cozinha", usados)] };
  }
  function itensDoComodo(c) {
    var lista = [];
    COMODOS[c.tipo].itens.forEach(function (item) {
      if (c.itens[item.id] && porId[c.itens[item.id]]) lista.push(porId[c.itens[item.id]]);
    });
    c.extras.forEach(function (id) { if (porId[id]) lista.push(porId[id]); });
    return lista;
  }
  function totais() {
    var total = 0, antigo = 0, n = 0;
    estado.comodos.forEach(function (c) {
      itensDoComodo(c).forEach(function (o) {
        total += o.preco; antigo += (o.precoAntigo && o.precoAntigo > o.preco) ? o.precoAntigo : o.preco; n++;
      });
    });
    return { total: total, antigo: antigo, economia: antigo - total, n: n };
  }
  function tituloCurto(o) {
    return String(o.titulo || "Oferta").replace(/\s*[-–—|·:]\s*R\$\s*[\d.]+(?:,\d{1,2})?\b/gi, "").trim();
  }
  function cardItem(c, item) {
    var id = c.itens[item.id];
    var alt = alternativas(ofertas, item);
    if (!id || !porId[id]) {
      return '<div class="monte-item vazio"><div class="monte-item-nome">' + esc(item.nome) + '</div>' +
        '<p>Sem oferta no momento</p>' +
        '<button type="button" class="monte-add-item" data-acao="abrir-painel" data-uid="' + c.uid + '" data-item="' + item.id + '">' + icone("plus") + " Adicionar</button>" +
        "</div>";
    }
    var o = porId[id], d = desconto(o);
    var opcoes = alt.map(function (a) {
      return '<option value="' + esc(a.id) + '"' + (a.id === id ? " selected" : "") + ">" + esc(tituloCurto(a).slice(0, 36)) + " · " + moeda(a.preco) + " · " + esc(LOJAS[a.loja] || a.loja || "") + "</option>";
    }).join("");
    return '<div class="monte-item">' +
      '<div class="monte-item-nome">' + esc(item.nome) + "</div>" +
      '<a class="monte-prod" href="' + esc(o.link) + '" target="_blank" rel="noopener sponsored">' +
      (o.imagem ? '<img src="' + esc(o.imagem) + '" alt="" loading="lazy" decoding="async">' : "") +
      (d ? '<span class="monte-off">-' + d + "%</span>" : "") +
      "<strong>" + esc(tituloCurto(o)) + "</strong>" +
      (o.precoAntigo && o.precoAntigo > o.preco ? '<s>' + moeda(o.precoAntigo) + "</s>" : "") +
      '<span class="monte-preco">' + moeda(o.preco) + "</span>" +
      "</a>" + seloLoja(o) +
      (alt.length > 1 ? '<label class="monte-trocar">Trocar (todas as lojas)<select data-acao="trocar" data-uid="' + c.uid + '" data-item="' + item.id + '">' + opcoes + "</select></label>" : "") +
      '<div class="monte-acao-item"><button type="button" class="monte-retirar" data-acao="remover-item" data-uid="' + c.uid + '" data-item="' + item.id + '">' + icone("trash") + " Retirar</button></div>" +
      "</div>";
  }
  function cardExtra(c, id) {
    var o = porId[id]; if (!o) return "";
    var d = desconto(o);
    return '<div class="monte-item"><div class="monte-item-nome">Extra</div>' +
      '<a class="monte-prod" href="' + esc(o.link) + '" target="_blank" rel="noopener sponsored">' +
      (o.imagem ? '<img src="' + esc(o.imagem) + '" alt="" loading="lazy" decoding="async">' : "") +
      (d ? '<span class="monte-off">-' + d + "%</span>" : "") +
      "<strong>" + esc(tituloCurto(o)) + "</strong>" +
      '<span class="monte-preco">' + moeda(o.preco) + "</span>" +
      "</a>" + seloLoja(o) +
      '<div class="monte-acao-item"><button type="button" class="monte-retirar" data-acao="remover-extra" data-uid="' + c.uid + '" data-id="' + esc(id) + '">' + icone("trash") + " Retirar</button></div></div>";
  }
  function poolExtras(c) {
    var dentro = {};
    itensDoComodo(c).forEach(function (o) { dentro[o.id] = true; });
    var pool = [];
    COMODOS[c.tipo].itens.forEach(function (item) {
      alternativas(ofertas, item).forEach(function (o) {
        if (!dentro[o.id] && pool.indexOf(o) === -1) pool.push(o);
      });
    });
    return pool.sort(function (a, b) { return desconto(b) - desconto(a); }).slice(0, 6);
  }

  function resultadosPainel(c) {
    var dentro = {};
    itensDoComodo(c).forEach(function (o) { dentro[o.id] = true; });
    var termo = normalizar(painel.busca);
    var base;
    if (termo) {
      base = ofertas.filter(function (o) { return normalizar(o.titulo).indexOf(termo) !== -1 || normalizar(o.categoria).indexOf(termo) !== -1; });
    } else if (painel.item) {
      var item = COMODOS[c.tipo].itens.filter(function (i) { return i.id === painel.item; })[0];
      base = item ? alternativas(ofertas, item) : [];
      var resto = poolExtras(c).filter(function (o) { return base.indexOf(o) === -1; });
      base = base.concat(resto);
    } else {
      base = poolExtras(c);
      var outros = ofertas.filter(function (o) { return base.indexOf(o) === -1; })
        .sort(function (a, b) { return desconto(b) - desconto(a); });
      base = base.concat(outros);
    }
    return base.filter(function (o) {
      return !dentro[o.id] && (!painel.loja || o.loja === painel.loja);
    }).slice(0, 30);
  }
  function resultadosHTML(c) {
    var lista = resultadosPainel(c);
    if (!lista.length) return '<p class="monte-sem-resultado">Nada aqui. Tenta outro nome ou outra loja.</p>';
    return lista.map(function (o) {
      var d = desconto(o);
      return '<div class="monte-resultado">' +
        (o.imagem ? '<img src="' + esc(o.imagem) + '" alt="" loading="lazy" decoding="async">' : "") +
        '<div class="monte-resultado-info"><strong>' + esc(tituloCurto(o)) + "</strong>" +
        '<span class="monte-resultado-preco">' + moeda(o.preco) + "</span>" + (d ? " <s>" + moeda(o.precoAntigo) + "</s> -" + d + "%" : "") +
        "<br>" + seloLoja(o) + "</div>" +
        '<button type="button" class="monte-add-item" data-acao="add-painel" data-uid="' + c.uid + '" data-id="' + esc(o.id) + '">' + icone("plus") + " Adicionar</button></div>";
    }).join("");
  }
  function painelHTML(c) {
    var lojas = ["", "mercadolivre", "shopee", "amazon", "magalu", "kabum", "pichau", "terabyte"]
      .filter(function (l) { return !l || ofertas.some(function (o) { return o.loja === l; }); });
    return '<div class="monte-painel"><h3>' + icone("plus") + " Adicionar ao " + esc(COMODOS[c.tipo].nome.toLowerCase()) + " — todas as lojas</h3>" +
      '<input class="monte-busca" type="search" placeholder="Buscar qualquer oferta do site..." value="' + esc(painel.busca) + '" data-busca-painel="' + c.uid + '" aria-label="Buscar oferta pra adicionar">' +
      '<div class="monte-lojas-filtro">' + lojas.map(function (l) {
        return '<button type="button" class="monte-loja-chip' + (painel.loja === l ? " ativo" : "") + '" data-acao="loja-painel" data-uid="' + c.uid + '" data-loja="' + l + '">' + (l ? esc(LOJAS[l]) : "Todas as lojas") + "</button>";
      }).join("") + "</div>" +
      '<div class="monte-resultados" data-resultados="' + c.uid + '">' + resultadosHTML(c) + "</div></div>";
  }

  function plantaHTML(c) {
    var slots = COMODOS[c.tipo].itens.map(function (item) {
      var id = c.itens[item.id], o = id && porId[id];
      if (o) return '<button type="button" class="planta-slot cheio" data-acao="abrir-painel" data-uid="' + c.uid + '" data-item="' + item.id + '" title="Trocar ' + esc(item.nome) + '">' +
        (o.imagem ? '<img src="' + esc(o.imagem) + '" alt="" loading="lazy" decoding="async">' : "") +
        '<span class="planta-nome">' + esc(item.nome) + '</span><span class="planta-preco">' + moeda(o.preco) + "</span></button>";
      return '<button type="button" class="planta-slot vazio" data-acao="abrir-painel" data-uid="' + c.uid + '" data-item="' + item.id + '">' +
        '<span class="planta-icone">' + icone("plus") + '</span><span class="planta-nome">' + esc(item.nome) + "</span></button>";
    }).join("");
    return '<div class="planta" aria-label="Planta do ' + esc(COMODOS[c.tipo].nome.toLowerCase()) + '">' +
      '<span class="planta-rotulo">' + icone(COMODOS[c.tipo].icone) + " " + esc(COMODOS[c.tipo].nome) + "</span>" + slots + "</div>";
  }
  function render() {
    var raiz = document.getElementById("monte-app");
    if (!raiz) return;
    var t = totais();
    var html = '<div class="monte-add"><span>Adicionar cômodo:</span>' +
      Object.keys(COMODOS).map(function (tipo) {
        return '<button type="button" class="monte-chip" data-acao="add-comodo" data-tipo="' + tipo + '">' + icone("plus") + " " + icone(COMODOS[tipo].icone) + " " + COMODOS[tipo].nome + "</button>";
      }).join("") + "</div>";
    estado.comodos.forEach(function (c) {
      var lista = itensDoComodo(c);
      var sub = lista.reduce(function (s, o) { return s + o.preco; }, 0);
      html += '<section class="monte-comodo"><header><h2>' + icone(COMODOS[c.tipo].icone) + " " + COMODOS[c.tipo].nome + "</h2>" +
        '<span class="monte-sub">' + (lista.length ? moeda(sub) : "sem itens") + "</span>" +
        '<button type="button" class="monte-remover" data-acao="remover-comodo" data-uid="' + c.uid + '">' + icone("trash") + " Remover cômodo</button></header>" +
        plantaHTML(c) + '<div class="monte-grade">' +
        COMODOS[c.tipo].itens.map(function (item) { return cardItem(c, item); }).join("") +
        c.extras.map(function (id) { return cardExtra(c, id); }).join("") +
        "</div>";
      html += '<div class="monte-extras"><button type="button" class="monte-add-item" style="width:auto;padding:14px 22px" data-acao="abrir-painel" data-uid="' + c.uid + '">' +
        icone("plus") + " Adicionar item (todas as lojas)</button></div>";
      if (painel.uid === c.uid) html += painelHTML(c);
      html += "</section>";
    });
    html += '<section class="monte-total"><div><span>Total estimado (' + t.n + (t.n === 1 ? " item" : " itens") + ')</span><strong>' + moeda(t.total) + "</strong>" +
      (t.economia > 0 ? '<small>Economia: ' + moeda(t.economia) + " vs preço antigo</small>" : "") + "</div>" +
      '<div class="monte-acoes"><button type="button" class="monte-btn grande" data-acao="compartilhar">Compartilhar lista</button>' +
      '<button type="button" class="monte-btn grande sec" data-acao="copiar">Copiar lista</button>' +
      '<button type="button" class="monte-remover" data-acao="recomecar">Recomeçar</button></div>' +
      '<p class="monte-nota">Preço pode mudar na loja. Links de afiliado. #publi</p></section>';
    raiz.innerHTML = html;
    salvar();
  }
  function textoLista() {
    var t = totais();
    var linhas = ["Minha casa no Drop de Ofertas Kynos", ""];
    estado.comodos.forEach(function (c) {
      var lista = itensDoComodo(c);
      if (!lista.length) return;
      linhas.push(COMODOS[c.tipo].nome + ":");
      lista.forEach(function (o) { linhas.push("• " + tituloCurto(o) + " — " + moeda(o.preco) + "\n  " + o.link); });
      linhas.push("");
    });
    linhas.push("Total estimado: " + moeda(t.total) + (t.economia > 0 ? " (economia de " + moeda(t.economia) + ")" : ""));
    linhas.push("Monte a sua: https://ofertas.kynoslabs.com.br/monte.html");
    return linhas.join("\n");
  }
  function toast(msg) {
    var el = document.getElementById("toast");
    if (el) { el.textContent = msg; el.classList.add("on"); setTimeout(function () { el.classList.remove("on"); }, 2600); }
  }
  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-acao]"); if (!b || !estado) return;
    var acao = b.dataset.acao;
    var comodo = estado.comodos.filter(function (c) { return c.uid === b.dataset.uid; })[0];
    if (acao === "add-comodo") estado.comodos.push(novoComodo(b.dataset.tipo, usadosAtuais()));
    else if (acao === "remover-comodo") estado.comodos = estado.comodos.filter(function (c) { return c.uid !== b.dataset.uid; });
    else if (acao === "remover-item" && comodo) comodo.itens[b.dataset.item] = null;
    else if (acao === "preencher" && comodo) {
      var item = COMODOS[comodo.tipo].itens.filter(function (i) { return i.id === b.dataset.item; })[0];
      var usados = usadosAtuais(comodo.uid);
      var alt = alternativas(ofertas, item).filter(function (o) { return !usados[o.id]; });
      comodo.itens[item.id] = alt.length ? alt[0].id : null;
    }
    else if (acao === "abrir-painel" && comodo) {
      if (painel.uid === comodo.uid && painel.item === (b.dataset.item || null)) { painel.uid = null; painel.item = null; }
      else { painel.uid = comodo.uid; painel.item = b.dataset.item || null; painel.busca = ""; painel.loja = ""; }
    }
    else if (acao === "loja-painel" && comodo) { painel.loja = b.dataset.loja || ""; }
    else if (acao === "add-painel" && comodo) {
      if (painel.item && COMODOS[comodo.tipo].itens.some(function (i) { return i.id === painel.item; })) comodo.itens[painel.item] = b.dataset.id;
      else if (comodo.extras.indexOf(b.dataset.id) === -1) comodo.extras.push(b.dataset.id);
      toast("Item adicionado!");
    }
    else if (acao === "add-extra" && comodo) comodo.extras.push(b.dataset.id);
    else if (acao === "remover-extra" && comodo) comodo.extras = comodo.extras.filter(function (id) { return id !== b.dataset.id; });
    else if (acao === "recomecar") { try { localStorage.removeItem(CHAVE); } catch (err) {} estado = carregar(); }
    else if (acao === "copiar") {
      var txt = textoLista();
      if (navigator.clipboard) navigator.clipboard.writeText(txt).then(function () { toast("Lista copiada!"); });
      return;
    } else if (acao === "compartilhar") {
      var texto = textoLista();
      if (navigator.share) navigator.share({ title: "Minha casa — Drop de Ofertas Kynos", text: texto }).catch(function () {});
      else if (navigator.clipboard) navigator.clipboard.writeText(texto).then(function () { toast("Lista copiada!"); });
      return;
    } else return;
    if (!estado.comodos.length) { var u = {}; estado.comodos = [novoComodo("quarto", u)]; }
    render();
  });
  document.addEventListener("input", function (e) {
    var inp = e.target.closest("[data-busca-painel]"); if (!inp || !estado) return;
    painel.busca = inp.value;
    var comodo = estado.comodos.filter(function (c) { return c.uid === inp.dataset.buscaPainel; })[0];
    var caixa = document.querySelector('[data-resultados="' + inp.dataset.buscaPainel + '"]');
    if (comodo && caixa) caixa.innerHTML = resultadosHTML(comodo);
  });
  document.addEventListener("change", function (e) {
    var s = e.target.closest('select[data-acao="trocar"]'); if (!s || !estado) return;
    var comodo = estado.comodos.filter(function (c) { return c.uid === s.dataset.uid; })[0];
    if (comodo) { comodo.itens[s.dataset.item] = s.value; render(); }
  });

  fetch("ofertas.json", { cache: "no-store" })
    .then(function (r) { return r.json(); })
    .then(function (dados) {
      ofertas = (dados.ofertas || []).filter(valida);
      ofertas.forEach(function (o) { porId[o.id] = o; });
      estado = carregar();
      render();
    })
    .catch(function () {
      var raiz = document.getElementById("monte-app");
      if (raiz) raiz.innerHTML = '<p class="monte-erro">Não consegui carregar as ofertas agora. Recarrega a página pra tentar de novo.</p>';
    });
})();
