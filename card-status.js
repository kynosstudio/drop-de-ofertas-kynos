/* polimento118: card de status/story 1080x1920 na pagina do produto.
   Desenho elevado, replicavel no bot (medidas no relatorio da leva):
   margens de seguranca de story (topo 150, base util 1600, laterais 72),
   cabecalho logo+marca, foto oficial sem cortar num cartao branco
   arredondado sobre fundo desfocado da propria foto, gradiente suave,
   nome curto -> antigo riscado -> preco gigante -> link abaixo com
   dominio real, #publi discreto, temas claro/escuro, preview editavel
   com Copiar link do link real da oferta. CORS: se bloquear, avisa
   honesto e nao gera foto falsa. Trava precoAConferir respeitada. */
(function () {
  "use strict";
  var W = 1080, H = 1920, DOMINIO = "ofertas.kynoslabs.com.br";
  var TEMAS = {
    escuro: { fundo: "#121317", fundo2: "#1d1a16", texto: "#f7f2e8", muted: "#b9b2a4", preco: "#ff9a3d", selo: "#ff7a1a", seloTexto: "#241100", linha: "#e8b64c", cartao: "#ffffff", sombra: "rgba(0,0,0,.55)" },
    claro: { fundo: "#faf6ee", fundo2: "#f3e9d7", texto: "#201a12", muted: "#6f6455", preco: "#e85d04", selo: "#ff7a1a", seloTexto: "#241100", linha: "#c9922e", cartao: "#ffffff", sombra: "rgba(90,60,20,.25)" }
  };
  var FONTE = "'Avenir Next','Segoe UI',system-ui,-apple-system,Roboto,Arial,sans-serif";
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
    /* fundo: gradiente suave do tema + foto desfocada no topo */
    var bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, t.fundo2); bg.addColorStop(.55, t.fundo); bg.addColorStop(1, t.fundo);
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    if (img) {
      ctx.save(); ctx.globalAlpha = dados.tema === "claro" ? .32 : .26;
      ctx.filter = "blur(70px) brightness(" + (dados.tema === "claro" ? "1.05" : ".5") + ")";
      var sb = Math.max(W / img.naturalWidth, 1560 / img.naturalHeight) * 1.25;
      ctx.drawImage(img, (W - img.naturalWidth * sb) / 2, -80, img.naturalWidth * sb, img.naturalHeight * sb);
      ctx.restore();
      var fade = ctx.createLinearGradient(0, 640, 0, 1480);
      fade.addColorStop(0, "rgba(0,0,0,0)"); fade.addColorStop(1, t.fundo);
      ctx.fillStyle = fade; ctx.fillRect(0, 640, W, H - 640);
    }
    /* cabecalho dentro da margem de seguranca (topo 150) */
    if (logo) {
      ctx.save(); ctx.beginPath(); ctx.arc(120, 198, 48, 0, Math.PI * 2); ctx.clip();
      ctx.drawImage(logo, 72, 150, 96, 96); ctx.restore();
      ctx.strokeStyle = t.linha; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(120, 198, 48, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.textAlign = "left"; ctx.fillStyle = t.texto;
    try { ctx.letterSpacing = "3px"; } catch (e) {}
    ctx.font = "800 43px " + FONTE;
    ctx.fillText("DROP DE OFERTAS", 192, 196);
    ctx.fillStyle = t.muted; ctx.font = "700 29px " + FONTE;
    ctx.fillText("KYNOS · PREÇO NA CARA", 194, 240);
    try { ctx.letterSpacing = "0px"; } catch (e) {}
    /* cartao da foto: x64 y292 952x772 raio 40, foto contain pad 34 */
    var cx = 64, cy = 292, cw = 952, ch = 772;
    ctx.save();
    ctx.shadowColor = t.sombra; ctx.shadowBlur = 60; ctx.shadowOffsetY = 24;
    ctx.fillStyle = t.cartao;
    ctx.beginPath(); ctx.roundRect(cx, cy, cw, ch, 40); ctx.fill();
    ctx.restore();
    if (img) {
      var sc = Math.min((cw - 68) / img.naturalWidth, (ch - 68) / img.naturalHeight);
      var dw = img.naturalWidth * sc, dh = img.naturalHeight * sc;
      ctx.drawImage(img, cx + (cw - dw) / 2, cy + (ch - dh) / 2, dw, dh);
    } else {
      ctx.fillStyle = "#a8a29e"; ctx.textAlign = "center";
      ctx.font = "600 44px " + FONTE;
      ctx.fillText("Foto do anúncio", W / 2, cy + ch / 2);
    }
    ctx.textAlign = "center";
    var d = dados.conferir ? 0 : desconto(dados.preco, dados.precoAntigo);
    if (d) {
      ctx.font = "900 52px " + FONTE;
      var rotulo = d + "% OFF", lw = ctx.measureText(rotulo).width + 72;
      ctx.save(); ctx.shadowColor = "rgba(0,0,0,.35)"; ctx.shadowBlur = 24; ctx.shadowOffsetY = 8;
      ctx.fillStyle = t.selo;
      ctx.beginPath(); ctx.roundRect(W - 64 - lw, cy + ch - 42, lw, 84, 42); ctx.fill();
      ctx.restore();
      ctx.fillStyle = t.seloTexto; ctx.fillText(rotulo, W - 64 - lw / 2, cy + ch + 16);
    }
    /* nome curto (ate 2 linhas) */
    var y = 1168;
    ctx.fillStyle = t.texto; ctx.font = "650 63px " + FONTE;
    quebrar(ctx, dados.nome, W - 168, 2).forEach(function (l) { ctx.fillText(l, W / 2, y); y += 74; });
    if (!dados.conferir && Number(dados.precoAntigo) > Number(dados.preco)) {
      y += 26; ctx.fillStyle = t.muted; ctx.font = "550 56px " + FONTE;
      var antigo = "de " + brl(dados.precoAntigo), aw = ctx.measureText(antigo).width;
      ctx.fillText(antigo, W / 2, y);
      ctx.strokeStyle = t.muted; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo((W - aw) / 2 - 6, y - 19); ctx.lineTo((W + aw) / 2 + 6, y - 19); ctx.stroke();
      y += 24;
    }
    /* preco gigante */
    y += 148; ctx.fillStyle = t.preco;
    var precoTxt = dados.conferir ? "Confira na loja" : brl(dados.preco);
    var tam = 158;
    ctx.font = "900 " + tam + "px " + FONTE;
    while (ctx.measureText(precoTxt).width > W - 144 && tam > 72) {
      tam -= 8; ctx.font = "900 " + tam + "px " + FONTE;
    }
    ctx.fillText(precoTxt, W / 2, y);
    /* linha dourada + link abaixo (tudo acima de y=1600) */
    ctx.strokeStyle = t.linha; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(W / 2 - 110, y + 44); ctx.lineTo(W / 2 + 110, y + 44); ctx.stroke();
    ctx.fillStyle = t.texto; ctx.font = "800 50px " + FONTE;
    ctx.fillText("Link abaixo", W / 2, y + 122);
    ctx.fillStyle = t.muted; ctx.font = "600 42px " + FONTE;
    ctx.fillText(DOMINIO, W / 2, y + 182);
    ctx.font = "500 34px " + FONTE;
    ctx.fillText("#publi", W / 2, H - 96);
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
        conferir: !!oferta.conferir, link: oferta.link || ""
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
        '<div class="card-status-acoes"><button type="button" class="cs-baixar">Baixar PNG</button>' +
        '<button type="button" class="cs-compartilhar">Compartilhar</button>' +
        '<button type="button" class="cs-copiar-link">Copiar link</button></div></div>';
      document.body.appendChild(fundo);
      var canvas = fundo.querySelector("canvas");
      var aviso = fundo.querySelector(".card-status-aviso");
      var img = null, logo = null, fotoOk = false;
      fundo.querySelector(".cs-nome").value = dados.nome;
      fundo.querySelector(".cs-preco").value = dados.preco != null ? dados.preco : "";
      fundo.querySelector(".cs-antigo").value = dados.precoAntigo != null ? dados.precoAntigo : "";
      fundo.querySelector('.cs-tema[data-tema="escuro"]').classList.add("ativa");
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
        b.onclick = function () { dados.tema = b.dataset.tema;
          fundo.querySelectorAll(".cs-tema").forEach(function (x) { x.classList.toggle("ativa", x === b); });
          redesenhar(); };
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
      fundo.querySelector(".cs-copiar-link").onclick = function (e) {
        var btn = e.currentTarget, antes = btn.textContent;
        if (!dados.link) {
          aviso.hidden = false;
          aviso.textContent = "Esta oferta não tem link cadastrado pra copiar.";
          return;
        }
        function ok() { btn.textContent = "Copiado"; setTimeout(function () { btn.textContent = antes; }, 2000); }
        function falhou() {
          aviso.hidden = false;
          aviso.textContent = "O navegador bloqueou a cópia automática. Copie manualmente: " + dados.link;
        }
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(dados.link).then(ok).catch(function () {
            var ta = document.createElement("textarea");
            ta.value = dados.link; document.body.appendChild(ta); ta.select();
            var feito = false;
            try { feito = document.execCommand("copy"); } catch (err) {}
            ta.remove(); feito ? ok() : falhou();
          });
        } else falhou();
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
