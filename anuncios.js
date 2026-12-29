/* polimento136: 4 blocos nas posicoes certas (in-feed repetido no feed,
   hero display com divulgacao ate preencher, conta/dashboard fora).
   polimento106: AdSense 4 formatos. Script principal fica 1x no head de
   cada pagina; aqui so criamos as unidades nos lugares marcados com
   data-anuncio e no feed. Unidade que nao preencher fica colapsada
   (hidden), sem buraco. Ninguem clica no proprio anuncio. */
(function () {
  "use strict";
  var CLIENT = "ca-pub-4039651654349639";
  var FORMATOS = {
    display: { slot: "7515929171", attrs: { "data-ad-format": "auto", "data-full-width-responsive": "true" } },
    infeed: { slot: "3430867019", attrs: { "data-ad-format": "fluid", "data-ad-layout-key": "-6n+dd-37-67+qm" } },
    inarticle: { slot: "3353322888", attrs: { "data-ad-layout": "in-article", "data-ad-format": "fluid" }, style: "display:block;text-align:center" },
    multiplex: { slot: "9727159540", attrs: { "data-ad-format": "autorelaxed" } }
  };
  var tentativas = {};
  function criarUnidade(tipo) {
    var f = FORMATOS[tipo];
    if (!f) return null;
    var sec = document.createElement("section");
    sec.className = "anuncio-unidade anuncio-" + tipo;
    sec.setAttribute("aria-label", "Publicidade");
    sec.classList.add("aguardando"); /* altura 0, mas mensuravel: display:none impediria o Google de preencher */
    var rotulo = document.createElement("span");
    rotulo.className = "anuncio-rotulo";
    rotulo.textContent = "Publicidade";
    var ins = document.createElement("ins");
    ins.className = "adsbygoogle";
    ins.style.cssText = f.style || "display:block";
    ins.setAttribute("data-ad-client", CLIENT);
    ins.setAttribute("data-ad-slot", f.slot);
    Object.keys(f.attrs).forEach(function (k) { ins.setAttribute(k, f.attrs[k]); });
    sec.appendChild(rotulo);
    sec.appendChild(ins);
    return sec;
  }
  function ativar(sec) {
    if (!sec || sec.dataset.anuncioAtivo) return;
    sec.dataset.anuncioAtivo = "1";
    var ins = sec.querySelector("ins.adsbygoogle");
    if (!ins) return;
    try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (e) { /* sem anuncio: fica colapsado */ }
    var mostrar = function () {
      var iframe = ins.querySelector("iframe");
      if (ins.getAttribute("data-ad-status") === "filled" && iframe && iframe.offsetHeight > 10) {
        sec.classList.remove("aguardando");
        sec.classList.add("preenchido");
        var slide = sec.closest(".hero-anuncio");
        if (slide && slide.hidden) { slide.hidden = false; dispatchEvent(new Event("drop:hero-anuncio")); }
      }
    };
    new MutationObserver(mostrar).observe(ins, { attributes: true, childList: true, subtree: true });
    setTimeout(mostrar, 1500);
    setTimeout(mostrar, 6000); /* vazio continua colapsado (altura 0), sem buraco */
  }
  function preencherMarcadores(raiz) {
    (raiz || document).querySelectorAll("[data-anuncio]:not([data-anuncio-pronto])").forEach(function (el) {
      var tipo = el.getAttribute("data-anuncio");
      el.setAttribute("data-anuncio-pronto", "1");
      var sec = criarUnidade(tipo);
      if (!sec) return;
      if (el.classList.contains("anuncio-no-card")) sec.classList.add("anuncio-no-card");
      el.replaceWith(sec);
      ativar(sec);
    });
  }
  /* In-feed: entra como card no feed de ofertas (grade de resultados ou
     bloco de destaques), depois de alguns cards, no ritmo da grade.
     Se o feed re-renderizar e apagar, tenta de novo no maximo 3 vezes. */
  function inFeed() {
    var feed = document.getElementById("feed");
    if (!feed) return;
    /* Misturado com os produtos: 1 in-feed depois do 4o card e depois a
       cada 12 cards (respiro), no maximo 4, atravessando as secoes do feed. */
    var cards = feed.querySelectorAll(".grid-resultados > .card, .bloco-grade > .card, .fileira > .card");
    var quer = Math.min(4, Math.floor((cards.length - 4) / 12) + (cards.length >= 8 ? 1 : 0));
    var tem = feed.querySelectorAll(".anuncio-infeed").length;
    if (quer <= tem) return;
    if ((tentativas.infeed = (tentativas.infeed || 0) + 1) > 12) return;
    for (var n = tem; n < quer; n++) {
      var pos = Math.min(4 + n * 12, cards.length - 1);
      var sec = criarUnidade("infeed");
      sec.classList.add("anuncio-no-card");
      cards[pos].after(sec);
      ativar(sec);
    }
  }
  function iniciar() {
    preencherMarcadores(document);
    inFeed();
    var feed = document.getElementById("feed");
    if (feed) new MutationObserver(function () { inFeed(); }).observe(feed, { childList: true });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciar);
  else iniciar();
  window.DropAnuncios = { preencher: preencherMarcadores, inFeed: inFeed };
})();
