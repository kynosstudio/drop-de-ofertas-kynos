/* polimento103: AdSense 4 formatos. Script principal fica 1x no head de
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
    sec.hidden = true; sec.style.display = "none";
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
        sec.hidden = false; sec.style.display = "";
        sec.classList.add("preenchido");
        var slide = sec.closest(".hero-anuncio");
        if (slide && slide.hidden) { slide.hidden = false; dispatchEvent(new Event("drop:hero-anuncio")); }
      }
    };
    new MutationObserver(mostrar).observe(ins, { attributes: true, childList: true, subtree: true });
    setTimeout(mostrar, 1500);
    setTimeout(function(){ mostrar(); if (!sec.classList.contains("preenchido")) { sec.hidden = true; sec.style.display = "none"; sec.style.display = "none"; sec.style.margin = "0"; sec.style.padding = "0"; } }, 6000);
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
    if (!feed || feed.querySelector(".anuncio-infeed")) return;
    var grade = feed.querySelector(".grid-resultados") || feed.querySelector(".bloco-grade") || feed.querySelector(".fileira");
    if (!grade) return;
    var cards = grade.querySelectorAll(":scope > .card");
    if (cards.length < 4) return;
    if ((tentativas.infeed = (tentativas.infeed || 0) + 1) > 3) return;
    var sec = criarUnidade("infeed");
    sec.classList.add("anuncio-no-card");
    var pos = Math.min(4, cards.length - 1);
    cards[pos].after(sec);
    ativar(sec);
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
