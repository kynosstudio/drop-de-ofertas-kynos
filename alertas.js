/* Alertas do Drop (polimento110): palavra/categoria/loja/preco/desconto.
   Salvo NESTE aparelho (localStorage). Confere ofertas.json ao abrir e a
   cada 5 min com o site/PWA aberto; avisa no sino e, com permissao, por
   notificacao do aparelho. Push com o site FECHADO exige servidor de
   envio (VAPID) ainda nao ativado: nada aqui finge isso. O service
   worker ja trata evento push quando o servidor existir. */
(function () {
  const box = document.querySelector("#alertas-box") || window.__contaAlertasSlot?.querySelector("#alertas-box");
  if (!box) return;
  const K_ALERTAS = "drop:alertas", K_BATIDAS = "drop:alertas-batidas", K_ULTIMO_AVISO = "drop:alertas-ultimo-aviso";
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const moeda = (v) => "R$ " + Number(v).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const ler = (k, padrao) => { try { return JSON.parse(localStorage.getItem(k)) ?? padrao; } catch (e) { return padrao; } };
  const gravar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  let alertas = ler(K_ALERTAS, []), ofertas = [], editando = null;
  /* polimento127: notificacao recebida fica 24h ou ate apagar */
  let batidas = ler(K_BATIDAS, []).filter((b) => b && Date.now() - new Date(b.quando || b.criadoEm || b.recebidaEm || 0).getTime() < 86400000);
  const SINONIMOS = [
    [/placa de video|gpu/, ["placa de video", "gpu", "rtx", "radeon", "geforce", "gtx", "rx "]],
    [/^ssd$|ssd/, ["ssd", "nvme", "m.2"]],
    [/pecas pc|pecas de computador|pc gamer/, ["placa de video", "ssd", "processador", "memoria ram", "placa-mae", "fonte", "gabinete", "cooler", "monitor", "teclado", "mouse"]],
    [/air fryer|fritadeira/, ["air fryer", "fritadeira"]],
  ];
  const desconto = (o) => (o.precoAntigo > o.preco ? Math.round(100 * (1 - o.preco / o.precoAntigo)) : 0);
  function bate(alerta, o) {
    if (alerta.pausado || ler("drop:alertas-config", {}).pausarTudo) return false;
    if (!(o.preco > 0 && o.precoAntigo > o.preco)) return false; /* so promocao de verdade */
    if (o.status === "invalida" || o.status === "expirada") return false;
    if (o.validade && Date.parse(o.validade) < Date.now()) return false;
    if (alerta.categoria && norm(o.categoria) !== norm(alerta.categoria)) return false;
    if (alerta.loja && norm(o.loja) !== norm(alerta.loja)) return false;
    if (alerta.precoMax && o.preco > alerta.precoMax) return false;
    if (alerta.descontoMin && desconto(o) < alerta.descontoMin) return false;
    const termo = norm(alerta.termo).trim();
    if (!termo) return true;
    const alvo = norm(o.titulo + " " + (o.categoria || ""));
    for (const [re, lista] of SINONIMOS) if (re.test(termo)) { if (/notebook|laptop/.test(alvo) && !termo.includes("notebook")) return false; return lista.some((s) => alvo.includes(norm(s))); }
    return termo.split(/\s+/).every((t) => alvo.includes(t));
  }
  function atualizarBadge() {
    window.__dropAlertasNaoVistos = batidas.filter((b) => !b.visto).length;
    if (window.__dropAtualizarBadge) window.__dropAtualizarBadge();
  }
  async function avisar(novas) {
    if (!novas.length || !("Notification" in window) || Notification.permission !== "granted") return;
    const ultimo = Number(localStorage.getItem(K_ULTIMO_AVISO) || 0);
    const cfgA = ler("drop:alertas-config", {}); if (cfgA.pausarTudo) return;
    if (Date.now() - ultimo < (Number(cfgA.frequenciaMin) || 30) * 60 * 1000) return; /* anti-spam configuravel */
    try { localStorage.setItem(K_ULTIMO_AVISO, String(Date.now())); } catch (e) {}
    const n = novas[0];
    const titulo = novas.length === 1 ? "Bateu teu alerta no Drop" : novas.length + " ofertas bateram teus alertas";
    const corpo = novas.length === 1
      ? n.titulo + " — " + moeda(n.preco) + " (" + n.desconto + "% OFF) no " + n.loja
      : "Abre o sino pra ver preço e desconto de cada uma.";
    try {
      const reg = await navigator.serviceWorker.ready;
      await reg.showNotification(titulo, { body: corpo, icon: "logo.jpg", badge: "logo.jpg", tag: "drop-alertas", data: { url: n.url } });
    } catch (e) { try { new Notification(titulo, { body: corpo, icon: "logo.jpg" }); } catch (e2) {} }
  }
  function conferir(notificar) {
    const novas = [];
    for (const a of alertas) for (const o of ofertas) {
      if (!bate(a, o)) continue;
      if (batidas.some((b) => b.alertaId === a.id && b.ofertaId === o.id)) continue; /* uma vez por oferta/alerta */
      const b = { alertaId: a.id, ofertaId: o.id, titulo: o.titulo, preco: o.preco, desconto: desconto(o), loja: o.lojaNome || o.loja, url: "produto.html?id=" + encodeURIComponent(o.id), visto: false, em: Date.now() };
      batidas.unshift(b); novas.push(b);
    }
    batidas = batidas.slice(0, 100); gravar(K_BATIDAS, batidas); atualizarBadge(); render();
    if (notificar) avisar(novas);
    return novas;
  }
  async function carregar(notificar) {
    try {
      const dados = await (await fetch("ofertas.json?t=" + Date.now(), { cache: "no-store" })).json();
      ofertas = (dados.ofertas || []).map((o) => ({ ...o, preco: Number(o.preco), precoAntigo: Number(o.precoAntigo ?? o.preco_antigo) }));
    } catch (e) { ofertas = []; }
    conferir(notificar);
  }
  function render() {
    const cats = [...new Set(ofertas.map((o) => o.categoria).filter(Boolean))].sort();
    const lojas = [...new Set(ofertas.map((o) => o.loja).filter(Boolean))].sort();
    box.innerHTML = `
      <p class="mini">Cria um alerta e o sino avisa quando bater oferta em promoção. Com conta, sincroniza entre aparelhos. Sem conta, fica neste aparelho.</p>
      <div class="alerta-exemplos">${["placa de vídeo", "SSD", "peças PC", "air fryer"].map((e) => `<button type="button" class="chip" data-exemplo="${esc(e)}">${esc(e)}</button>`).join("")}</div>
      <form id="alerta-form">
        <label>Produto ou palavra<input name="termo" placeholder="Ex.: placa de vídeo" autocomplete="off"></label>
        <div class="alerta-grade">
          <label>Categoria<select name="categoria"><option value="">Qualquer</option>${cats.map((c) => `<option>${esc(c)}</option>`).join("")}</select></label>
          <label>Loja<select name="loja"><option value="">Qualquer</option>${lojas.map((l) => `<option value="${esc(l)}">${esc(l)}</option>`).join("")}</select></label>
          <label>Preço máximo (R$)<input name="precoMax" type="number" min="1" step="any" inputmode="decimal" placeholder="Sem limite"></label>
          <label>Desconto mínimo (%)<input name="descontoMin" type="number" min="1" max="95" inputmode="numeric" placeholder="Qualquer"></label>
        </div>
        <button type="submit" class="btn btn-oferta" style="width:100%">${editando ? "Salvar alerta" : "Criar alerta"}</button>
        ${editando ? `<button type="button" class="btn btn-sec" id="alerta-cancelar" style="width:100%;margin-top:6px">Cancelar edição</button>` : ""}
      </form>
      <div class="alerta-lista">${alertas.length ? alertas.map((a) => `
        <div class="alerta-item${a.pausado ? " pausado" : ""}">
          <strong>${esc(a.termo || a.categoria || "Ofertas em promoção")}</strong>
          <small>${[a.categoria, a.loja, a.precoMax ? "até " + moeda(a.precoMax) : "", a.descontoMin ? a.descontoMin + "% OFF ou mais" : ""].filter(Boolean).join(" · ") || "qualquer loja"}</small>
          <span class="alerta-acoes">
            <button type="button" data-acao="pausar" data-id="${a.id}">${a.pausado ? "Retomar" : "Pausar"}</button>
            <button type="button" data-acao="editar" data-id="${a.id}">Editar</button>
            <button type="button" data-acao="apagar" data-id="${a.id}">Apagar</button>
          </span>
        </div>`).join("") : `<p class="mini">Nenhum alerta ainda.</p>`}</div>
      <p class="mini">Alertas recebidos aparecem no sino. Com permissão, aviso neste aparelho com o Drop aberto ou instalado. Push com o site fechado ainda depende de ativar o servidor de envio.</p>`;
    const recebidos = document.querySelector("#alertas-recebidos");
    if (recebidos) recebidos.innerHTML = batidas.length
      ? `<h3 class="novidades-ultimas-titulo">Alertas recebidos</h3>` + batidas.slice(0, 10).map((b) => `
        <a class="novidade-item" href="${esc(b.url)}"><span><strong>${esc(b.titulo)}</strong><small>${moeda(b.preco)} · ${b.desconto}% OFF · ${esc(b.loja)}</small></span></a>`).join("")
      : ``;
    box.querySelectorAll("[data-exemplo]").forEach((b) => b.addEventListener("click", () => { box.querySelector("[name=termo]").value = b.dataset.exemplo; box.querySelector("[name=termo]").focus(); }));
    box.querySelector("#alerta-cancelar")?.addEventListener("click", () => { editando = null; render(); });
    box.querySelector("#alerta-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const f = new FormData(e.target);
      const dados = { termo: String(f.get("termo") || "").trim(), categoria: String(f.get("categoria") || ""), loja: String(f.get("loja") || ""), precoMax: Number(f.get("precoMax")) || null, descontoMin: Number(f.get("descontoMin")) || null };
      if (!dados.termo && !dados.categoria) { box.querySelector("[name=termo]").focus(); return; }
      if (editando) { alertas = alertas.map((a) => a.id === editando ? { ...a, ...dados } : a); editando = null; }
      else alertas.unshift({ id: "a" + Date.now().toString(36), pausado: false, criadoEm: Date.now(), ...dados });
      gravar(K_ALERTAS, alertas); conferir(true);
    });
    box.querySelectorAll("[data-acao]").forEach((b) => b.addEventListener("click", () => {
      const a = alertas.find((x) => x.id === b.dataset.id); if (!a) return;
      if (b.dataset.acao === "pausar") a.pausado = !a.pausado;
      if (b.dataset.acao === "apagar") { alertas = alertas.filter((x) => x.id !== a.id); batidas = batidas.filter((x) => x.alertaId !== a.id); gravar(K_BATIDAS, batidas); }
      if (b.dataset.acao === "editar") {
        editando = a.id; render();
        const form = box.querySelector("#alerta-form");
        form.termo.value = a.termo || ""; form.categoria.value = a.categoria || ""; form.loja.value = a.loja || "";
        form.precoMax.value = a.precoMax || ""; form.descontoMin.value = a.descontoMin || ""; form.termo.focus(); return;
      }
      gravar(K_ALERTAS, alertas); atualizarBadge(); render();
    }));
  }
  /* abrir o sino marca batidas como vistas (badge zera, lista fica) */
  document.querySelector("#btn-novidades")?.addEventListener("click", () => {
    setTimeout(() => { batidas.forEach((b) => b.visto = true); gravar(K_BATIDAS, batidas); atualizarBadge(); }, 400);
  });
  render(); atualizarBadge(); carregar(false);
  setInterval(() => { if (!document.hidden) carregar(true); }, 5 * 60 * 1000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) carregar(true); });
  document.addEventListener("drop:conta-sync", () => { alertas = ler(K_ALERTAS, []); batidas = ler(K_BATIDAS, []); atualizarBadge(); render(); });
  window.__dropAlertas = { conferir, carregar, get alertas() { return alertas; }, get batidas() { return batidas; } };
})();
