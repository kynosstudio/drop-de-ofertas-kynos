/* Monte a sua casa — planta clicável, só ofertas reais do ofertas.json. */
(function () {
  "use strict";
  var TIPOS = {
    sala: { nome: "Sala de Estar", icone: "sofa", classe: "mc-sala", medida: "4,0 × 3,5 m", itens: [
      { nome: "Sofá", palavras: ["sofa"], bloqueio: ["capa de sofa", "manta"] },
      { nome: "Mesa de Jantar", palavras: ["mesa de jantar", "conjunto de jantar", "mesa com cadeiras"], bloqueio: ["aparelho de jantar", "jogo de jantar", "prato", "talher"] },
      { nome: "Painel de TV", palavras: ["painel para tv", "painel de tv", "rack para tv", "rack de tv"], bloqueio: [] },
      { nome: "Smart TV", palavras: ["smart tv", "televisao"], bloqueio: ["suporte", "controle"] },
      { nome: "Poltrona", palavras: ["poltrona"], bloqueio: [] }
    ]},
    quarto: { nome: "Quarto Casal", icone: "bed", classe: "mc-quarto", medida: "3,5 × 3,0 m", itens: [
      { nome: "Cama Casal", palavras: ["cama box", "cama casal", "colchao casal", "colchao queen", "colchao king"], bloqueio: ["manta", "edredom", "lencol", "roupa de cama", "cobertor", "protetor"] },
      { nome: "Roupa de Cama", palavras: ["manta", "edredom", "jogo de cama", "lencol", "cobertor"], bloqueio: [] },
      { nome: "Guarda-roupa", palavras: ["guarda-roupa", "guarda roupa", "roupeiro"], bloqueio: ["organizador"] },
      { nome: "Ventilador / Ar", palavras: ["ventilador", "ar condicionado", "ar-condicionado", "climatizador"], bloqueio: [] }
    ]},
    cozinha: { nome: "Cozinha", icone: "utensils", classe: "mc-cozinha", medida: "3,0 × 2,5 m", itens: [
      { nome: "Geladeira", palavras: ["geladeira", "refrigerador"], bloqueio: ["organizador", "adesivo"] },
      { nome: "Air Fryer", palavras: ["air fryer", "fritadeira sem oleo"], bloqueio: [] },
      { nome: "Jogo de Jantar", palavras: ["aparelho de jantar", "jogo de jantar"], bloqueio: ["mesa"] },
      { nome: "Panelas / Facas", palavras: ["jogo de panelas", "panelas", "jogo de facas", "jogo facas", "facas tramontina"], bloqueio: ["cafeteira", "capsula", "cafe"] },
      { nome: "Cafeteira", palavras: ["cafeteira"], bloqueio: ["capsula"] }
    ]},
    banheiro: { nome: "Banheiro", icone: "shower", classe: "mc-banheiro", medida: "2,0 × 1,5 m", itens: [
      { nome: "Balança", palavras: ["balanca"], bloqueio: ["cozinha"] },
      { nome: "Secador / Escova", palavras: ["escova secadora", "secador de cabelo", "chapinha"], bloqueio: [] },
      { nome: "Chuveiro / Espelho", palavras: ["chuveiro", "ducha", "espelho"], bloqueio: [] }
    ]},
    varanda: { nome: "Varanda / Lavanderia", icone: "washing", classe: "mc-varanda", medida: "2,5 × 1,8 m", itens: [
      { nome: "Lavanderia", palavras: ["maquina de lavar", "lavadora de roupas", "lava e seca"], bloqueio: [] },
      { nome: "Churrasqueira", palavras: ["churrasqueira"], bloqueio: [] },
      { nome: "Aspirador", palavras: ["aspirador"], bloqueio: [] }
    ]}
  };
  var CHAVE = "drop:monte-casa-v3";
  var ofertas = [], porId = {}, seq = 100;
  function novoComodo(tipo) {
    var t = TIPOS[tipo], id = tipo + "-" + (++seq);
    return { id: id, tipo: tipo, nome: t.nome, icone: t.icone, classe: t.classe, medida: t.medida,
      itens: t.itens.map(function (it, i) { return { id: id + "-i" + i, nome: it.nome, palavras: it.palavras, bloqueio: it.bloqueio }; }) };
  }
  var estado = { comodos: [], escolhas: {}, desejos: {}, comodo: null, slot: null, passo: 2, medidas: false, editar: false, busca: "", painel: "item", ordem: "desconto" };
  ["sala", "quarto", "cozinha", "banheiro", "varanda"].forEach(function (t) { estado.comodos.push(novoComodo(t)); });
  estado.comodo = estado.comodos[0].id;
  try {
    var s = JSON.parse(localStorage.getItem(CHAVE) || "null");
    if (s && s.comodos && s.comodos.length) { estado.comodos = s.comodos; estado.escolhas = s.escolhas || {}; estado.desejos = s.desejos || {}; estado.comodo = s.comodos[0].id; }
  } catch (e) {}
  (function () { var vistos = {}, max = 100;
    estado.comodos.forEach(function (c) {
      var m = /-(\d+)$/.exec(c.id || ""); if (m) max = Math.max(max, Number(m[1]));
      if (!c.id || vistos[c.id]) c.id = c.tipo + "-" + (++max);
      vistos[c.id] = 1;
      (c.itens || []).forEach(function (it) { if (!it.id || vistos[it.id]) it.id = c.id + "-i" + (++max); vistos[it.id] = 1; });
    });
    seq = max;
  })();
  var app = document.getElementById("monte-app");
  function esc(t) { return String(t == null ? "" : t).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function norm(t) { return String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, ""); }
  function moeda(v) { return "R$ " + Number(v || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function lojaNome(l) { return { mercadolivre: "Mercado Livre", shopee: "Shopee", amazon: "Amazon", magalu: "Magalu", kabum: "KaBuM", pichau: "Pichau", terabyte: "Terabyte" }[l] || l || "Loja"; }
  function valida(o) {
    if (!o || !o.preco || o.status === "expirada" || o.revisao) return false;
    if (o.precoAntigo && o.preco >= o.precoAntigo) return false;
    if (o.validade && new Date(o.validade) < new Date()) return false;
    return true;
  }
  function combina(o, item) {
    var t = norm(o.titulo);
    if ((item.bloqueio || []).some(function (p) { return t.indexOf(norm(p)) >= 0; })) return false;
    if (!item.palavras || !item.palavras.length) return /casa|cozinha|quarto|sala|banheiro|moveis|eletro/.test(norm(o.categoria));
    return item.palavras.some(function (p) { return t.indexOf(norm(p)) >= 0; });
  }
  function candidatos(item) {
    return ofertas.filter(function (o) { return combina(o, item); })
      .sort(function (a, b) { return estado.ordem === "preco" ? a.preco - b.preco : (b.desconto || 0) - (a.desconto || 0); });
  }
  function salvar() { try { localStorage.setItem(CHAVE, JSON.stringify({ comodos: estado.comodos, escolhas: estado.escolhas, desejos: estado.desejos })); } catch (e) {} }
  function prefill() {
    var usados = {};
    Object.keys(estado.escolhas).forEach(function (k) { if (porId[estado.escolhas[k]]) usados[estado.escolhas[k]] = 1; else delete estado.escolhas[k]; });
    estado.comodos.forEach(function (c) { c.itens.forEach(function (it) {
      if (estado.escolhas[it.id]) return;
      var cand = candidatos(it).filter(function (o) { return !usados[o.id]; })[0];
      if (cand) { estado.escolhas[it.id] = cand.id; usados[cand.id] = 1; }
    }); });
    salvar();
  }
  function totaisComodo(c) {
    var total = 0, antigo = 0, n = 0;
    c.itens.forEach(function (it) { var o = porId[estado.escolhas[it.id]]; if (!o) return; total += o.preco; antigo += (o.precoAntigo || o.preco); n++; });
    return { total: total, economia: Math.max(0, antigo - total), n: n };
  }
  function totais() {
    var t = { total: 0, economia: 0, n: 0 };
    estado.comodos.forEach(function (c) { var x = totaisComodo(c); t.total += x.total; t.economia += x.economia; t.n += x.n; });
    return t;
  }
  function acharComodo(id) { return estado.comodos.filter(function (c) { return c.id === id; })[0]; }
  function slotAtual() {
    if (!estado.slot) return null;
    var c = acharComodo(estado.slot.comodo);
    var it = c && c.itens.filter(function (x) { return x.id === estado.slot.item; })[0];
    return c && it ? { comodo: c, item: it } : null;
  }
  function cardOferta(o, atual) {
    return '<div class="mc-oferta' + (atual === o.id ? " escolhida" : "") + '"><img src="' + esc(o.imagem) + '" alt="" loading="lazy" decoding="async">'
      + "<strong>" + esc(o.titulo) + "</strong>"
      + (o.precoAntigo ? '<span class="mc-antigo">' + moeda(o.precoAntigo) + "</span>" : "")
      + '<span class="mc-preco">' + moeda(o.preco) + (o.desconto ? ' <span class="mc-off">' + o.desconto + "% OFF</span>" : "") + "</span>"
      + '<span class="mc-loja">' + esc(lojaNome(o.loja)) + "</span>"
      + '<button class="mc-add" data-acao="escolher" data-id="' + esc(o.id) + '">' + (atual === o.id ? "Na planta" : "Adicionar à Planta") + "</button></div>";
  }
  function painelHtml() {
    var t = totais(), sel = slotAtual();
    if (estado.passo === 3) {
      var linhas = "";
      estado.comodos.forEach(function (c) { c.itens.forEach(function (it) {
        var o = porId[estado.escolhas[it.id]]; if (!o) return;
        linhas += '<div class="mc-linha"><img src="' + esc(o.imagem) + '" alt=""><div><strong>' + esc(it.nome) + " · " + esc(c.nome) + "</strong><small>" + esc(o.titulo) + "</small></div><b>" + moeda(o.preco) + '</b><a href="' + esc(o.link) + '" target="_blank" rel="noopener sponsored">Ver</a></div>';
      }); });
      return '<aside class="mc-card mc-painel"><h2>Seu orçamento</h2><p class="sub">' + t.n + " itens na planta</p>"
        + (linhas || '<p class="mc-vazio">Nenhum item escolhido ainda.</p>')
        + '<div class="mc-resumo"><p class="total">Total: <strong>' + moeda(t.total) + "</strong></p><p>Economia de " + moeda(t.economia) + "</p></div>"
        + '<button class="mc-cta" data-acao="compartilhar">Compartilhar lista</button>'
        + '<button class="mc-ghost" data-acao="passo" data-passo="2">Voltar a mobiliar</button></aside>';
    }
    if (estado.painel === "novo-comodo") {
      return '<aside class="mc-card mc-painel"><div class="mc-painel-topo"><h2>Novo cômodo</h2><button class="mc-fechar" data-acao="fechar" aria-label="Fechar"><span data-icon="x"></span></button></div>'
        + '<p class="sub">Escolha o tipo. Ele entra na planta com os espaços dele.</p>'
        + Object.keys(TIPOS).map(function (k) { return '<button class="mc-tipo" data-acao="criar-comodo" data-tipo="' + k + '">' + TIPOS[k].nome + "</button>"; }).join("")
        + "</aside>";
    }
    if (!sel) {
      var c = acharComodo(estado.comodo);
      return '<aside class="mc-card mc-painel"><h2>' + esc(c ? c.nome : "Mobiliar") + '</h2><p class="sub">Clique num espaço da planta pra escolher o item em promoção.</p>'
        + '<div class="mc-resumo"><p class="total">Total: <strong>' + moeda(t.total) + "</strong></p><p>" + t.n + " itens · economia de " + moeda(t.economia) + "</p></div>"
        + '<button class="mc-cta" data-acao="passo" data-passo="3">Finalizar &amp; Ver Ofertas</button></aside>';
    }
    var cand = candidatos(sel.item);
    var q = norm(estado.busca);
    var lista = q ? ofertas.filter(function (o) { return norm(o.titulo).indexOf(q) >= 0; }) : cand;
    var atual = estado.escolhas[sel.item.id];
    var corpo;
    if (lista.length) corpo = lista.map(function (o) { return cardOferta(o, atual); }).join("");
    else corpo = '<p class="mc-vazio">Sem oferta no momento pra ' + esc(sel.item.nome) + ". Assim que entrar uma, ela aparece aqui.</p>"
      + '<button class="mc-ghost" data-acao="similar">Buscar similar</button>'
      + '<button class="mc-ghost" data-acao="desejo">' + (estado.desejos[sel.item.id] ? "Salvo na lista de desejo" : "Salvar na lista de desejo") + "</button>"
      + '<a class="mc-ghost" style="display:block;text-align:center;text-decoration:none" href="index.html">Ver ofertas do site</a>';
    var atualOferta = porId[atual];
    var preview = atualOferta ? '<div class="mc-preview"><img src="' + esc(atualOferta.imagem) + '" alt=""><div><strong>' + esc(atualOferta.titulo) + '</strong><span>' + moeda(atualOferta.preco) + '</span></div></div>' : "";
    var ordem = '<div class="mc-ordem"><button data-acao="ordem" data-ordem="preco" class="' + (estado.ordem === "preco" ? "ativo" : "") + '">Menor preço</button><button data-acao="ordem" data-ordem="desconto" class="' + (estado.ordem === "desconto" ? "ativo" : "") + '">Maior desconto</button></div>';
    return '<aside class="mc-card mc-painel"><div class="mc-painel-topo"><div><h2>Escolha seu ' + esc(sel.item.nome) + '</h2><p class="sub">(' + cand.length + " ofertas encontradas · " + esc(sel.comodo.nome) + ')</p></div>'
      + '<button class="mc-fechar" data-acao="fechar" aria-label="Fechar"><span data-icon="x"></span></button></div>'
      + preview + ordem
      + '<input class="mc-busca" id="mc-busca" type="search" placeholder="Buscar sofá, cama, geladeira..." value="' + esc(estado.busca) + '" aria-label="Buscar modelos">'
      + corpo
      + (atual ? '<button class="mc-ghost perigo" data-acao="remover">Retirar da planta</button>' : "")
      + '<button class="mc-ghost perigo" data-acao="remover-espaco">Remover este espaço</button>'
      + '<button class="mc-ghost" data-acao="limpar-comodo">Limpar ' + esc(sel.comodo.nome) + '</button></aside>';
  }

  /* Planta arquitetônica em SVG: paredes, porta com arco, janela e louças/mobiliário fixo por cômodo. */
  function plantaSvg(tipo) {
    var p = 'stroke="#aab3c5" stroke-width="2.4" fill="none" stroke-linecap="round"';
    var f = 'stroke="#8b93a7" stroke-width="1.6" fill="rgba(255,255,255,.03)"';
    var porta = '<path d="M8 196 L8 150 A46 46 0 0 1 54 196" ' + p + ' stroke-dasharray="0"/><line x1="8" y1="196" x2="8" y2="150" ' + p + '/>';
    var janela = '<g ' + p + '><line x1="150" y1="3" x2="250" y2="3"/><line x1="150" y1="9" x2="250" y2="9"/><line x1="200" y1="3" x2="200" y2="9"/></g>';
    var fixo = "";
    if (tipo === "banheiro") fixo = '<g ' + f + '><rect x="300" y="14" width="86" height="86"/><circle cx="343" cy="57" r="17"/><line x1="322" y1="36" x2="364" y2="78"/><line x1="364" y1="36" x2="322" y2="78"/></g>'
      + '<g ' + f + '><rect x="300" y="118" width="40" height="16"/><ellipse cx="320" cy="152" rx="17" ry="21"/></g>'
      + '<g ' + f + '><rect x="238" y="14" width="48" height="34"/><ellipse cx="262" cy="31" rx="14" ry="9"/></g>';
    else if (tipo === "cozinha") fixo = '<g ' + f + '><rect x="8" y="10" width="384" height="34"/><rect x="356" y="10" width="36" height="120"/></g>'
      + '<g ' + f + '><rect x="150" y="15" width="64" height="24"/><ellipse cx="182" cy="27" rx="20" ry="8"/></g>'
      + '<g ' + f + '><rect x="258" y="12" width="58" height="30"/><circle cx="272" cy="22" r="6"/><circle cx="292" cy="22" r="6"/><circle cx="272" cy="34" r="5"/><circle cx="292" cy="34" r="5"/></g>';
    else if (tipo === "quarto") fixo = '<g ' + f + '><rect x="118" y="8" width="164" height="104"/><rect x="126" y="14" width="68" height="30"/><rect x="206" y="14" width="68" height="30"/><line x1="118" y1="92" x2="282" y2="92"/></g>'
      + '<g ' + f + '><rect x="330" y="8" width="62" height="150"/><line x1="361" y1="8" x2="361" y2="158"/></g>';
    else if (tipo === "sala") fixo = '<g ' + f + '><rect x="86" y="52" width="228" height="118" stroke-dasharray="5 5"/></g>'
      + '<g ' + f + '><rect x="130" y="10" width="140" height="14"/><line x1="150" y1="17" x2="250" y2="17"/></g>'
      + '<g ' + f + '><rect x="330" y="120" width="58" height="72"/><line x1="330" y1="138" x2="388" y2="138"/><line x1="330" y1="156" x2="388" y2="156"/><line x1="330" y1="174" x2="388" y2="174"/></g>';
    else fixo = '<g ' + f + '><rect x="320" y="10" width="66" height="66"/><circle cx="353" cy="43" r="22"/></g>'
      + '<g ' + p + '>' + [0,1,2,3,4,5,6,7].map(function (i) { return '<line x1="' + (40 + i * 44) + '" y1="190" x2="' + (40 + i * 44) + '" y2="198"/>'; }).join("") + '<line x1="20" y1="194" x2="390" y2="194"/></g>';
    return '<svg class="mc-svg" viewBox="0 0 400 200" preserveAspectRatio="none" aria-hidden="true">'
      + '<rect x="3" y="3" width="394" height="194" fill="none" stroke="#aab3c5" stroke-width="5"/>'
      + janela + fixo + porta + '</svg>';
  }
  function render() {
    var t = totais(), sel = slotAtual();
    document.getElementById("mc-passos").innerHTML = ["1. Planta da Casa", "2. Mobiliar", "3. Finalizar & Orçar"].map(function (p, i) {
      return (i ? "<span>›</span>" : "") + '<button class="mc-passo' + (estado.passo === i + 1 ? " ativo" : "") + '" data-acao="passo" data-passo="' + (i + 1) + '">' + p + "</button>";
    }).join("");
    var esquerda = '<aside class="mc-card"><div class="mc-add-comodo"><span data-icon="plus"></span> Adicionar Cômodo</div>'
      + '<button class="mc-novo" data-acao="novo-comodo">+ Novo Cômodo<small>(Sala, Quarto, Varanda...)</small></button>'
      + '<div class="mc-lista-comodos">' + estado.comodos.map(function (c) {
          var x = totaisComodo(c);
          return '<button class="mc-comodo' + (estado.comodo === c.id ? " ativo" : "") + '" data-acao="comodo" data-comodo="' + c.id + '"><span class="ok"><span data-icon="check"></span></span><b>' + esc(c.nome) + "<small>" + x.n + (x.n === 1 ? " item" : " itens") + "</small></b><span>›</span></button>";
        }).join("") + "</div>"
      + '<div class="mc-resumo"><h2>Resumo do Orçamento</h2><p class="total">Total: <strong>' + moeda(t.total) + "</strong></p><p>" + t.n + " itens · Economia: " + moeda(t.economia) + "</p>"
      + '<div class="mc-break">' + estado.comodos.map(function (c) { var x = totaisComodo(c); return "<div><span>" + esc(c.nome) + "</span><b>" + moeda(x.total) + "</b></div>"; }).join("") + "</div>"
      + '<button class="mc-cta" data-acao="passo" data-passo="3">Finalizar &amp; Ver Ofertas</button></div></aside>';
    var planta = estado.comodos.map(function (c) {
      var slots = c.itens.map(function (it) {
        var o = porId[estado.escolhas[it.id]];
        var ativo = sel && sel.item.id === it.id;
        return '<button class="mc-slot ' + (o ? "cheio" : "vazio") + (ativo ? " sel" : "") + '" data-acao="slot" data-comodo="' + c.id + '" data-item="' + it.id + '" aria-label="' + esc(it.nome) + '">'
          + (o ? '<img src="' + esc(o.imagem) + '" alt="" loading="lazy" decoding="async"><b>' + esc(it.nome) + '</b><span class="preco">' + moeda(o.preco) + "</span>"
               : '<span class="mc-mais">+</span><b>' + esc(it.nome) + "</b><small>Clique para escolher</small>")
          + "</button>";
      }).join("");
      return '<section class="mc-comodo-planta ' + c.classe + (estado.comodo === c.id ? " ativo" : "") + '">' + plantaSvg(c.tipo) + '<h3>' + esc(c.nome) + "</h3>"
        + (estado.medidas ? '<span class="mc-medida">' + esc(c.medida) + "</span>" : "")
        + '<div class="mc-slots">' + slots
        + '<button class="mc-slot-add" data-acao="add-espaco" data-comodo="' + c.id + '">+<br>Adicionar espaço para produto</button></div>'
        + (estado.editar && estado.comodos.length > 1 ? '<button class="mc-ghost perigo" data-acao="remover-comodo" data-comodo="' + c.id + '">Remover cômodo</button>' : "")
        + "</section>";
    }).join("");
    var centro = '<section><div class="mc-ferramentas">'
      + '<button class="mc-ferr' + (estado.editar ? " ativo" : "") + '" data-acao="editar"><span data-icon="filter"></span> Editar Paredes</button>'
      + '<button class="mc-ferr" data-acao="add-espaco" data-comodo="' + estado.comodo + '"><span data-icon="plus"></span> Adicionar Espaço</button>'
      + '<button class="mc-ferr' + (estado.medidas ? " ativo" : "") + '" data-acao="medidas"><span data-icon="scale"></span> Ver Medidas</button>'
      + '<button class="mc-ferr" data-acao="limpar"><span data-icon="trash"></span> Limpar Planta</button></div>'
      + '<div class="mc-planta-wrap"><span class="mc-cota mc-cota-topo"><span>0</span><span>3,0 m</span><span>6,0 m</span><span>9,0 m</span></span><span class="mc-cota mc-cota-lado"><span>0</span><span>3,0 m</span><span>6,0 m</span></span><div class="mc-planta" role="group" aria-label="Planta da casa">' + planta + "</div></div></section>";
    app.innerHTML = '<div class="mc-corpo">' + esquerda + centro + painelHtml() + "</div>";
    if (window.dropIcones) window.dropIcones(document.body);
    var busca = document.getElementById("mc-busca");
    if (busca) busca.addEventListener("input", function () {
      estado.busca = busca.value;
      var pos = busca.selectionStart;
      render();
      var b2 = document.getElementById("mc-busca");
      if (b2) { b2.focus(); b2.setSelectionRange(pos, pos); }
    });
  }
  document.body.addEventListener("click", function (ev) {
    var b = ev.target.closest("[data-acao]"); if (!b) return;
    var acao = b.dataset.acao;
    if (acao === "comodo") { estado.comodo = b.dataset.comodo; estado.slot = null; estado.painel = "item"; estado.passo = 2; }
    else if (acao === "slot") { estado.comodo = b.dataset.comodo; estado.slot = { comodo: b.dataset.comodo, item: b.dataset.item }; estado.painel = "item"; estado.busca = ""; estado.passo = 2; }
    else if (acao === "fechar") { estado.slot = null; estado.painel = "item"; }
    else if (acao === "passo") estado.passo = Number(b.dataset.passo);
    else if (acao === "novo-comodo") { estado.painel = "novo-comodo"; estado.passo = 2; }
    else if (acao === "criar-comodo") {
      var c = novoComodo(b.dataset.tipo);
      var iguais = estado.comodos.filter(function (x) { return x.tipo === c.tipo; }).length;
      if (iguais) c.nome += " " + (iguais + 1);
      estado.comodos.push(c); estado.comodo = c.id; estado.slot = null; estado.painel = "item"; prefill();
    }
    else if (acao === "add-espaco") {
      var c2 = acharComodo(b.dataset.comodo); if (!c2) return;
      var it = { id: c2.id + "-x" + (++seq), nome: "Novo espaço", palavras: [], bloqueio: [] };
      c2.itens.push(it); estado.comodo = c2.id; estado.slot = { comodo: c2.id, item: it.id }; estado.painel = "item"; salvar();
    }
    else if (acao === "remover-espaco" && estado.slot) {
      var c3 = acharComodo(estado.slot.comodo);
      c3.itens = c3.itens.filter(function (x) { return x.id !== estado.slot.item; });
      delete estado.escolhas[estado.slot.item]; estado.slot = null; salvar();
    }
    else if (acao === "remover-comodo") {
      var c4 = acharComodo(b.dataset.comodo);
      c4.itens.forEach(function (x) { delete estado.escolhas[x.id]; });
      estado.comodos = estado.comodos.filter(function (x) { return x.id !== c4.id; });
      estado.comodo = estado.comodos[0].id; estado.slot = null; salvar();
    }
    else if (acao === "ordem") estado.ordem = b.dataset.ordem;
    else if (acao === "limpar-comodo" && estado.slot) {
      var c5 = acharComodo(estado.slot.comodo);
      if (c5) c5.itens.forEach(function (x) { delete estado.escolhas[x.id]; });
      salvar();
    }
    else if (acao === "editar") estado.editar = !estado.editar;
    else if (acao === "medidas") estado.medidas = !estado.medidas;
    else if (acao === "limpar") { estado.escolhas = {}; estado.slot = null; salvar(); }
    else if (acao === "escolher" && estado.slot) { estado.escolhas[estado.slot.item] = b.dataset.id; salvar(); }
    else if (acao === "remover" && estado.slot) { delete estado.escolhas[estado.slot.item]; salvar(); }
    else if (acao === "similar" && estado.slot) {
      var sel = slotAtual();
      estado.busca = sel ? sel.item.nome.split(" ")[0] : "";
    }
    else if (acao === "desejo" && estado.slot) { estado.desejos[estado.slot.item] = 1; salvar(); }
    else if (acao === "compartilhar") {
      var t = totais(), txt = "Montei minha casa no Drop de Ofertas Kynos: " + t.n + " itens por " + moeda(t.total) + " (economia de " + moeda(t.economia) + ") https://ofertas.kynoslabs.com.br/monte.html #publi";
      if (navigator.share) navigator.share({ text: txt }).catch(function () {});
      else if (navigator.clipboard) navigator.clipboard.writeText(txt);
      return;
    } else return;
    render();
  });
  fetch("ofertas.json", { cache: "no-store" }).then(function (r) { return r.json(); }).then(function (d) {
    ofertas = (Array.isArray(d) ? d : d.ofertas || []).filter(valida);
    ofertas.forEach(function (o) { porId[o.id] = o; });
    prefill(); render();
  }).catch(function () { app.innerHTML = '<p class="mc-erro">Não deu pra carregar as ofertas. Recarrega a página.</p>'; });
})();
