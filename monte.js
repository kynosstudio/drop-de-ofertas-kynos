/* Monte a sua casa — planta clicável, só ofertas reais do ofertas.json. */
(function () {
  "use strict";
  var COMODOS = [
    { id: "sala", nome: "Sala de Estar", icone: "sofa", itens: [
      { id: "sofa", nome: "Sofá", palavras: ["sofa", "poltrona"], x: 4, y: 16, w: 24, h: 34 },
      { id: "mesa-jantar", nome: "Mesa de Jantar", palavras: ["mesa de jantar", "aparelho de jantar", "jogo de jantar"], x: 33, y: 14, w: 20, h: 30 },
      { id: "rack", nome: "Rack de TV", palavras: ["rack", "painel para tv", "smart tv", "televisao"], x: 4, y: 58, w: 22, h: 26 },
      { id: "poltrona", nome: "Poltrona", palavras: ["poltrona", "cadeira gamer", "cadeira de escritorio"], x: 33, y: 56, w: 18, h: 26 }
    ]},
    { id: "quarto", nome: "Quarto", icone: "bed", itens: [
      { id: "cama", nome: "Cama", palavras: ["cama box", "colchao", "cama casal", "manta", "edredom"], x: 60, y: 10, w: 34, h: 30 },
      { id: "guarda-roupa", nome: "Guarda-roupa", palavras: ["guarda-roupa", "guarda roupa", "roupeiro", "comoda", "organizador"], x: 60, y: 44, w: 16, h: 22 },
      { id: "clima", nome: "Ventilador / Ar", palavras: ["ventilador", "ar condicionado", "ar-condicionado", "climatizador"], x: 80, y: 44, w: 15, h: 22 }
    ]},
    { id: "cozinha", nome: "Cozinha", icone: "utensils", itens: [
      { id: "geladeira", nome: "Geladeira", palavras: ["geladeira", "refrigerador"], x: 57, y: 72, w: 15, h: 24 },
      { id: "airfryer", nome: "Air Fryer", palavras: ["air fryer", "fritadeira"], x: 75, y: 72, w: 14, h: 24 },
      { id: "panelas", nome: "Panelas / Facas", palavras: ["jogo de panelas", "panela", "jogo facas", "jogo de facas", "facas tramontina", "cafeteira"], x: 4, y: 88, w: 20, h: 10 }
    ]},
    { id: "banheiro", nome: "Banheiro", icone: "shower", itens: [
      { id: "balanca", nome: "Balança", palavras: ["balanca"], x: 84, y: 70, w: 13, h: 12 },
      { id: "cabelo", nome: "Secador / Escova", palavras: ["escova secadora", "secador de cabelo", "chapinha", "chuveiro", "ducha", "espelho", "toalha"], x: 84, y: 84, w: 13, h: 12 }
    ]},
    { id: "varanda", nome: "Varanda / Lavanderia", icone: "washing", itens: [
      { id: "lavar", nome: "Lavanderia", palavras: ["maquina de lavar", "lavadora", "lava e seca", "aspirador", "churrasqueira"], x: 28, y: 88, w: 22, h: 10 }
    ]}
  ];
  var CHAVE = "drop:monte-casa-v2";
  var ofertas = [], porId = {};
  var estado = { escolhas: {}, comodo: "sala", slot: null, passo: 2 };
  try { var s = JSON.parse(localStorage.getItem(CHAVE) || "null"); if (s && s.escolhas) estado.escolhas = s.escolhas; } catch (e) {}
  var app = document.getElementById("monte-app");
  function esc(t) { return String(t == null ? "" : t).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function norm(t) { return String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""); }
  function moeda(v) { return "R$ " + Number(v || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function lojaNome(l) { return { mercadolivre: "Mercado Livre", shopee: "Shopee", amazon: "Amazon", magalu: "Magalu", kabum: "KaBuM", pichau: "Pichau", terabyte: "Terabyte" }[l] || l || "Loja"; }
  function valida(o) {
    if (!o || !o.preco || o.status === "expirada" || o.revisao) return false;
    if (o.precoAntigo && o.preco >= o.precoAntigo) return false;
    if (o.validade && new Date(o.validade) < new Date()) return false;
    return true;
  }
  function candidatos(item) {
    return ofertas.filter(function (o) {
      var t = norm(o.titulo);
      return item.palavras.some(function (p) { return t.indexOf(norm(p)) >= 0; });
    }).sort(function (a, b) { return (b.desconto || 0) - (a.desconto || 0); });
  }
  function chave(comodo, item) { return comodo + ":" + item; }
  function salvar() { try { localStorage.setItem(CHAVE, JSON.stringify({ escolhas: estado.escolhas })); } catch (e) {} }
  function prefill() {
    var usados = {};
    Object.keys(estado.escolhas).forEach(function (k) { usados[estado.escolhas[k]] = 1; });
    COMODOS.forEach(function (c) { c.itens.forEach(function (it) {
      var k = chave(c.id, it.id);
      if (estado.escolhas[k] && porId[estado.escolhas[k]]) return;
      delete estado.escolhas[k];
      var cand = candidatos(it).filter(function (o) { return !usados[o.id]; })[0];
      if (cand) { estado.escolhas[k] = cand.id; usados[cand.id] = 1; }
    }); });
    salvar();
  }
  function totais() {
    var total = 0, antigo = 0, n = 0;
    Object.keys(estado.escolhas).forEach(function (k) {
      var o = porId[estado.escolhas[k]]; if (!o) return;
      total += o.preco; antigo += (o.precoAntigo || o.preco); n++;
    });
    return { total: total, economia: Math.max(0, antigo - total), n: n };
  }
  function slotAtual() {
    if (!estado.slot) return null;
    var c = COMODOS.filter(function (x) { return x.id === estado.slot.comodo; })[0];
    var it = c && c.itens.filter(function (x) { return x.id === estado.slot.item; })[0];
    return c && it ? { comodo: c, item: it } : null;
  }
  function render() {
    var t = totais(), sel = slotAtual();
    var passos = ["1. Planta Baixa", "2. Mobiliar", "3. Finalizar & Orçar"].map(function (p, i) {
      return '<button class="mc-passo' + (estado.passo === i + 1 ? " ativo" : "") + '" data-acao="passo" data-passo="' + (i + 1) + '">' + p + "</button>";
    }).join("");
    var menu = COMODOS.map(function (c) {
      return '<button class="mc-menu-item' + (estado.comodo === c.id ? " ativo" : "") + '" data-acao="comodo" data-comodo="' + c.id + '"><span data-icon="' + c.icone + '"></span>' + c.nome + "</button>";
    }).join("");
    var slots = "";
    COMODOS.forEach(function (c) { c.itens.forEach(function (it) {
      var o = porId[estado.escolhas[chave(c.id, it.id)]];
      var ativo = sel && sel.comodo.id === c.id && sel.item.id === it.id;
      slots += '<button class="mc-slot ' + (o ? "cheio" : "vazio") + (ativo ? " ativo" : "") + (estado.comodo === c.id ? "" : " apagado") + '" style="left:' + it.x + "%;top:" + it.y + "%;width:" + it.w + "%;height:" + it.h + '%" data-acao="slot" data-comodo="' + c.id + '" data-item="' + it.id + '" aria-label="' + esc(it.nome) + '">'
        + (o ? '<img src="' + esc(o.imagem) + '" alt="" loading="lazy" decoding="async"><span class="mc-slot-nome">' + esc(it.nome) + '</span><span class="mc-slot-preco">' + moeda(o.preco) + "</span>"
             : '<span class="mc-mais">+</span><span class="mc-slot-nome">' + esc(it.nome) + '</span><span class="mc-slot-sub">Clique para escolher</span>')
        + "</button>";
    }); });
    var painel = "";
    if (estado.passo === 3) {
      var linhas = "";
      COMODOS.forEach(function (c) { c.itens.forEach(function (it) {
        var o = porId[estado.escolhas[chave(c.id, it.id)]]; if (!o) return;
        linhas += '<div class="mc-linha"><img src="' + esc(o.imagem) + '" alt=""><div><strong>' + esc(it.nome) + '</strong><small>' + esc(o.titulo) + '</small></div><b>' + moeda(o.preco) + '</b><a href="' + esc(o.link) + '" target="_blank" rel="noopener sponsored">Ver</a></div>';
      }); });
      painel = '<aside class="mc-painel"><h2>Seu orçamento</h2>' + (linhas || '<p class="mc-vazio">Nenhum item escolhido ainda.</p>')
        + '<div class="mc-total"><span>Total (' + t.n + ' itens)</span><strong>' + moeda(t.total) + '</strong><small>Você economiza ' + moeda(t.economia) + '</small></div>'
        + '<button class="mc-cta" data-acao="compartilhar">Compartilhar lista</button><button class="mc-ghost" data-acao="recomecar">Recomeçar</button></aside>';
    } else if (sel) {
      var cand = candidatos(sel.item);
      var atual = estado.escolhas[chave(sel.comodo.id, sel.item.id)];
      painel = '<aside class="mc-painel"><div class="mc-painel-topo"><h2>Escolha seu ' + esc(sel.item.nome) + '</h2><button class="mc-fechar" data-acao="fechar" aria-label="Fechar">×</button></div>'
        + (cand.length ? cand.map(function (o) {
            return '<div class="mc-oferta' + (atual === o.id ? " escolhida" : "") + '"><img src="' + esc(o.imagem) + '" alt="" loading="lazy" decoding="async"><div class="mc-oferta-info"><strong>' + esc(o.titulo) + '</strong>'
              + (o.precoAntigo ? '<small class="mc-antigo">' + moeda(o.precoAntigo) + "</small>" : "")
              + '<span class="mc-preco">' + moeda(o.preco) + (o.desconto ? ' <em>' + o.desconto + '% OFF</em>' : "") + '</span>'
              + '<span class="mc-loja ' + esc(o.loja) + '">' + esc(lojaNome(o.loja)) + "</span></div>"
              + '<button class="mc-add" data-acao="escolher" data-id="' + esc(o.id) + '">' + (atual === o.id ? "No ambiente" : "Adicionar ao ambiente") + "</button></div>";
          }).join("")
          : '<p class="mc-vazio">Sem oferta no momento pra ' + esc(sel.item.nome) + ". Assim que entrar uma, ela aparece aqui.</p>")
        + (atual ? '<button class="mc-ghost perigo" data-acao="remover">Retirar do ambiente</button>' : "")
        + "</aside>";
    } else {
      painel = '<aside class="mc-painel"><h2>Mobiliar</h2><p class="mc-vazio">Clique num espaço da planta pra escolher o móvel em promoção.</p>'
        + '<div class="mc-total"><span>Total até agora</span><strong>' + moeda(t.total) + '</strong><small>Economia de ' + moeda(t.economia) + '</small></div>'
        + '<button class="mc-cta" data-acao="passo" data-passo="3">Finalizar &amp; Orçar</button></aside>';
    }
    app.innerHTML = '<div class="mc-topo"><h1><span data-icon="home"></span> Monte a sua casa <small>pagando menos</small></h1><nav class="mc-passos">' + passos + '</nav></div>'
      + '<div class="mc-corpo"><nav class="mc-menu">' + menu + '<div class="mc-menu-total"><span>Total</span><strong>' + moeda(t.total) + '</strong><small>' + t.n + ' itens · economia ' + moeda(t.economia) + '</small></div></nav>'
      + '<section class="mc-planta-wrap"><div class="mc-planta" role="group" aria-label="Planta baixa da casa">'
      + '<span class="mc-rotulo" style="left:4%;top:3%">Sala</span><span class="mc-rotulo" style="left:60%;top:3%">Quarto</span>'
      + '<span class="mc-rotulo" style="left:57%;top:67%">Cozinha</span><span class="mc-rotulo" style="left:84%;top:67%">Banho</span>'
      + '<span class="mc-parede v" style="left:55%;top:0;height:68%"></span><span class="mc-parede h" style="left:55%;top:68%;width:45%"></span>'
      + '<span class="mc-parede h" style="left:0;top:86%;width:55%"></span>'
      + slots + "</div></section>" + painel + "</div>";
    if (window.dropIcones) window.dropIcones(app);
  }
  app.addEventListener("click", function (ev) {
    var b = ev.target.closest("[data-acao]"); if (!b) return;
    var acao = b.dataset.acao;
    if (acao === "comodo") { estado.comodo = b.dataset.comodo; estado.passo = 2; }
    else if (acao === "slot") { estado.comodo = b.dataset.comodo; estado.slot = { comodo: b.dataset.comodo, item: b.dataset.item }; estado.passo = 2; }
    else if (acao === "fechar") estado.slot = null;
    else if (acao === "passo") estado.passo = Number(b.dataset.passo);
    else if (acao === "escolher" && estado.slot) { estado.escolhas[chave(estado.slot.comodo, estado.slot.item)] = b.dataset.id; salvar(); }
    else if (acao === "remover" && estado.slot) { delete estado.escolhas[chave(estado.slot.comodo, estado.slot.item)]; salvar(); }
    else if (acao === "recomecar") { estado.escolhas = {}; estado.slot = null; prefill(); }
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
