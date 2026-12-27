/* polimento115: card de status 1080x1920 na pagina do produto.
   Mesmo desenho do bot v0.16: foto oficial sem cortar (contain, fundo
   desfocado da propria foto), gradiente suave, nome curto sem reticencia,
   preco gigante, antigo riscado, selo % OFF, logo discreta, link abaixo
   so com dominio real, #publi discreto, tema claro/escuro, preview
   editavel. CORS: tenta crossOrigin; se bloquear, avisa honesto e nao
   gera foto falsa. Trava precoAConferir: sem desconto afirmado. */
(function () {
  "use strict";
  var W = 1080, H = 1920, DOMINIO = "ofertas.kynoslabs.com.br";
  var TEMAS = {
    escuro: { fundo: "#14161b", texto: "#f2f0ea", muted: "#b9bdc8", preco: "#ff9a3d", selo: "#ff7a1a", seloTexto: "#1c1005", linha: "#e8b64c" },
    claro: { fundo: "#faf7f1", texto: "#1d1a15", muted: "#6b6455", preco: "#e85d04", selo: "#ff7a1a", seloTexto: "#1c1005", linha: "#c9922e" }
  };
  function brl(v) { return Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }); }
  function nomeCurto(t) {
    t = String(t || "").replace(/\[[^\]]*\]/g, " ").replace(/\s+/g, " ").trim().split(/\s+\|\s+/)[0];
    if (t.length <= 58) return t.replace(/[\s,;:\-–—]+$/, "");
    var saida = "";
    t.split(" ").forEach(function (p) { var c = saida ? saida + " " + p : p; if (c.length <= 58) saida = c; });
    var con = ["de","da","do","das","dos","com","para","pra","e","em","no","na","a","o"];
    var partes = (saida || t.split(" ")[0]).split(" ");
    while (partes.length > 2 && con.indexOf(partes[partes.length - 1].toLowerCase()) >= 0) partes.pop();
    return partes.join(" ").replace(/[\s,;:\-–—]+$/, "");
  }
  function desconto(p, a) { p = Number(p); a = Number(a); return p > 0 && a > p ? Math.round((1 - p / a) * 100) : 0; }
  function quebrar(ctx, texto, maxW, maxLinhas) {
    var linhas = [], atual = "";
    String(texto).split(/\s+/).forEach(function (p) {
      var c = atual ? atual + " " + p : p;
      if (ctx.measureText(c).width > maxW && atual) { linhas.push(atual); atual = p; } else atual = c;
    });
    if (atual) linhas.push(atual);
    return linhas.slice(0, maxLinhas);
  }
  function desenhar(canvas, dados, img, logo) {
    var t = TEMAS[dados.tema] || TEMAS.escuro;
    var ctx = canvas.getContext("2d");
    canvas.width = W; canvas.height = H;
    ctx.fillStyle = t.fundo; ctx.fillRect(0, 0, W, H);
    var fotoH = 960;
    if (img) {
      /* fundo desfocado da propria foto + foto inteira contain, sem cortar */
      ctx.save(); ctx.filter = "blur(60px) brightness(.75)";
      var s = Math.max(W / img.naturalWidth, fotoH / img.naturalHeight) * 1.2;
      ctx.drawImage(img, (W - img.naturalWidth * s) / 2, (fotoH - img.naturalHeight * s) / 2, img.naturalWidth * s, img.naturalHeight * s);
      ctx.restore();
      var sc = Math.min((W - 96) / img.naturalWidth, (fotoH - 96) / img.naturalHeight);
      var dw = img.naturalWidth * sc, dh = img.naturalHeight * sc;
      ctx.drawImage(img, (W - dw) / 2, (fotoH - dh) / 2, dw, dh);
    }
    var g = ctx.createLinearGradient(0, fotoH - 260, 0, fotoH + 180);
    g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, t.fundo);
    ctx.fillStyle = g; ctx.fillRect(0, fotoH - 260, W, 440);
    ctx.textAlign = "center";
    var d = dados.conferir ? 0 : desconto(dados.preco, dados.precoAntigo);
    var y = fotoH + 130;
    if (d) {
      ctx.font = "900 54px Georgia, 'Times New Roman', serif";
      var rotulo = d + "% OFF", lw = ctx.measureText(rotulo).width + 64;
      ctx.fillStyle = t.selo;
      ctx.beginPath(); ctx.roundRect((W - lw) / 2, y - 64, lw, 84, 42); ctx.fill();
      ctx.fillStyle = t.seloTexto; ctx.fillText(rotulo, W / 2, y);
      y += 70;
    }
    ctx.fillStyle = t.texto;
    ctx.font = "600 62px Georgia, 'Times New Roman', serif";
    quebrar(ctx, dados.nome, W - 160, 2).forEach(function (l) { y += 76; ctx.fillText(l, W / 2, y); });
    if (!dados.conferir && Number(dados.precoAntigo) > Number(dados.preco)) {
      y += 92; ctx.fillStyle = t.muted; ctx.font = "500 58px Georgia, serif";
      var antigo = brl(dados.precoAntigo), aw = ctx.measureText(antigo).width;
      ctx.fillText(antigo, W / 2, y);
      ctx.strokeStyle = t.muted; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo((W - aw) / 2 - 8, y - 20); ctx.lineTo((W + aw) / 2 + 8, y - 20); ctx.stroke();
    }
    y += 175; ctx.fillStyle = t.preco;
    ctx.font = "900 150px Georgia, 'Times New Roman', serif";
    var precoTxt = dados.conferir ? "Confira na loja" : brl(dados.preco);
    while (ctx.measureText(precoTxt).width > W - 120) {
      var tam = parseInt(ctx.font.match(/(\d+)px/)[1], 10) - 10;
      ctx.font = "900 " + tam + "px Georgia, 'Times New Roman', serif";
    }
    ctx.fillText(precoTxt, W / 2, y);
    ctx.strokeStyle = t.linha; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(W / 2 - 120, y + 56); ctx.lineTo(W / 2 + 120, y + 56); ctx.stroke();
    ctx.fillStyle = t.texto; ctx.font = "700 52px Georgia, serif";
    ctx.fillText("Link abaixo", W / 2, H - 210);
    ctx.fillStyle = t.muted; ctx.font = "500 44px Georgia, serif";
    ctx.fillText(DOMINIO, W / 2, H - 140);
    ctx.font = "500 36px Georgia, serif";
    ctx.fillText("#publi", W / 2, H - 70);
    if (logo) {
      ctx.save(); ctx.beginPath(); ctx.arc(96, 96, 58, 0, Math.PI * 2); ctx.clip();
      ctx.drawImage(logo, 38, 38, 116, 116); ctx.restore();
    }
    return canvas;
  }
  function carregarImg(src, cors) {
    return new Promise(function (res, rej) {
      var i = new Image();
      if (cors) i.crossOrigin = "anonymous";
      i.onload = function () { res(i); };
      i.onerror = rej;
      i.src = src;
    });
  }
  window.DropCardStatus = {
    abrir: function (oferta) {
      var dados = {
        nome: nomeCurto(oferta.titulo), preco: oferta.preco,
        precoAntigo: oferta.precoAntigo, tema: "escuro",
        conferir: !!oferta.conferir
      };
      var fundo = document.createElement("div");
      fundo.className = "card-status-fundo";
      fundo.innerHTML =
        '<div class="card-status-caixa" role="dialog" aria-modal="true" aria-label="Criar card de status">' +
        '<div class="card-status-topo"><strong>Card de status</strong>' +
        '<button type="button" class="card-status-fechar" aria-label="Fechar">×</button></div>' +
        '<canvas class="card-status-preview" width="1080" height="1920"></canvas>' +
        '<p class="card-status-aviso" hidden></p>' +
        '<label>Nome<input class="cs-nome" type="text" maxlength="90"></label>' +
        '<div class="card-status-linha"><label>Preço (R$)<input class="cs-preco" type="number" step="0.01" min="0"></label>' +
        '<label>Preço antigo (R$)<input class="cs-antigo" type="number" step="0.01" min="0"></label></div>' +
        '<div class="card-status-linha"><button type="button" class="cs-tema" data-tema="escuro">Tema escuro</button>' +
        '<button type="button" class="cs-tema" data-tema="claro">Tema claro</button></div>' +
        '<div class="card-status-linha"><button type="button" class="cs-baixar">Baixar PNG</button>' +
        '<button type="button" class="cs-compartilhar">Compartilhar</button></div></div>';
      document.body.appendChild(fundo);
      var canvas = fundo.querySelector("canvas");
      var aviso = fundo.querySelector(".card-status-aviso");
      var img = null, logo = null, fotoOk = false;
      fundo.querySelector(".cs-nome").value = dados.nome;
      fundo.querySelector(".cs-preco").value = dados.preco != null ? dados.preco : "";
      fundo.querySelector(".cs-antigo").value = dados.precoAntigo != null ? dados.precoAntigo : "";
      function redesenhar() { desenhar(canvas, dados, fotoOk ? img : null, logo); }
      function fechar() { fundo.remove(); document.removeEventListener("keydown", esc); }
      function esc(e) { if (e.key === "Escape") fechar(); }
      document.addEventListener("keydown", esc);
      fundo.addEventListener("click", function (e) { if (e.target === fundo) fechar(); });
      fundo.querySelector(".card-status-fechar").onclick = fechar;
      fundo.querySelector(".cs-nome").oninput = function (e) { dados.nome = e.target.value; redesenhar(); };
      fundo.querySelector(".cs-preco").oninput = function (e) { dados.preco = parseFloat(e.target.value) || 0; redesenhar(); };
      fundo.querySelector(".cs-antigo").oninput = function (e) { dados.precoAntigo = parseFloat(e.target.value) || 0; redesenhar(); };
      fundo.querySelectorAll(".cs-tema").forEach(function (b) {
        b.onclick = function () { dados.tema = b.dataset.tema; redesenhar(); };
      });
      function blob() {
        return new Promise(function (res, rej) {
          try { canvas.toBlob(function (b) { b ? res(b) : rej(new Error("canvas")); }, "image/png"); }
          catch (e) { rej(e); }
        });
      }
      fundo.querySelector(".cs-baixar").onclick = function () {
        blob().then(function (b) {
          var a = document.createElement("a");
          a.href = URL.createObjectURL(b); a.download = "drop-card-status.png"; a.click();
          setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
        }).catch(function () {
          aviso.hidden = false;
          aviso.textContent = "A loja bloqueou o uso da foto neste card. Baixe a foto do anúncio e monte o status pelo app — sem foto falsa aqui.";
        });
      };
      fundo.querySelector(".cs-compartilhar").onclick = function () {
        blob().then(function (b) {
          var arq = new File([b], "drop-card-status.png", { type: "image/png" });
          if (navigator.canShare && navigator.canShare({ files: [arq] })) {
            return navigator.share({ files: [arq], title: dados.nome });
          }
          fundo.querySelector(".cs-baixar").click();
        }).catch(function () { /* cancelado ou bloqueado: baixar continua disponivel */ });
      };
      redesenhar();
      carregarImg("logo.jpg", false).then(function (l) { logo = l; redesenhar(); }).catch(function () {});
      if (oferta.imagem) {
        carregarImg(oferta.imagem, true).then(function (i) {
          img = i; fotoOk = true; redesenhar();
          /* prova o canvas nao-contaminado antes de prometer o download */
          try { canvas.toDataURL("image/png"); }
          catch (e) { fotoOk = false; redesenhar(); throw e; }
        }).catch(function () {
          fotoOk = false; redesenhar();
          aviso.hidden = false;
          aviso.textContent = "A foto da loja não liberou pra montar o card aqui (bloqueio da loja). O card sai sem foto, ou baixe a foto do anúncio e poste pelo app.";
        });
      }
    },
    _teste: { nomeCurto: nomeCurto, desconto: desconto, desenhar: desenhar, W: W, H: H }
  };
})();
