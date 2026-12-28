/* Conta do Drop (polimento111): Supabase Auth (e-mail/senha).
   Visitante usa normal. Ao criar conta/entrar 1a vez neste aparelho,
   favoritos/alertas/Monte locais migram (uniao) pra conta e depois
   sincronizam entre aparelhos via metadados do usuario no Supabase
   (user_metadata.drop) — sem tabela nova e sem segredo no cliente.
   Senha nunca e guardada aqui: quem guarda e o Supabase Auth (hash).
   Google: botao so aparece se o provedor estiver ligado no Supabase.
   Push com site fechado continua dependendo de servidor VAPID. */
(function () {
  const CFG = window.DROP_SUPABASE || { url: "https://iuraqddrkjqoifdzikqu.supabase.co", publishableKey: "sb_publishable_orMCeK0F1yHCGT5nAB2prg_vaib_iHV" };
  const K_SESSAO = "drop:conta-sessao", K_PROJETOS = "drop:projetos", K_ATUAL = "drop:projeto-atual", K_CONFIG = "drop:alertas-config";
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const ler = (k, p) => { try { return JSON.parse(localStorage.getItem(k)) ?? p; } catch { return p; } };
  const gravar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  let sessao = ler(K_SESSAO, null), modo = "entrar", aba = "perfil", googleLigado = false, sincronizando = false, ultimoSnapshot = "";

  /* ---------- drawer + botao no header ---------- */
  const bg = document.createElement("div"); bg.className = "drawer-bg conta-bg"; bg.hidden = true;
  const painel = document.createElement("aside"); painel.className = "drawer conta-painel"; painel.hidden = true;
  painel.setAttribute("aria-label", "Minha conta"); painel.setAttribute("role", "dialog"); painel.setAttribute("aria-modal", "true");
  const ehPagina = /conta\.html/.test(location.pathname);
  const destinoPagina = document.querySelector("#conta-pagina");
  if (ehPagina && destinoPagina) { painel.className = "conta-painel conta-pagina-painel"; painel.removeAttribute("role"); painel.removeAttribute("aria-modal"); destinoPagina.appendChild(painel); }
  else document.body.append(bg, painel);
  const btnConta = document.createElement("a");
  btnConta.className = "top-btn conta-btn"; btnConta.id = "btn-conta"; btnConta.href = "conta.html";
  const slotConta = document.querySelector("#conta-slot");
  if (slotConta) slotConta.replaceWith(btnConta); else document.querySelector(".top-actions")?.prepend(btnConta);
  const EMOJIS_AVATAR = ["🔥","😎","🦊","🐺","🦁","🐼","🚀","🎮","🎧","💻","🛒","💰","⚡","🌙","⭐","🍕","🏍️","🎸","📚","🌿","❄️","☀️","🎁","👑"];
  const avatarEmoji = () => sessao?.user?.user_metadata?.emoji || ler("drop:avatar-emoji", "") || "";
  function rotuloBotao() {
    const nome = sessao?.user?.user_metadata?.nome || sessao?.user?.email || "";
    const emoji = avatarEmoji();
    btnConta.innerHTML = sessao ? `<span class="conta-avatar${emoji ? " emoji" : ""}">${esc(emoji || nome.trim().charAt(0).toUpperCase() || "D")}</span><span class="conta-btn-txt">Conta</span>`
      : `<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 5-6 8-6s6.5 2 8 6"/></svg><span class="conta-btn-txt">Entrar</span>`;
    btnConta.title = sessao ? "Minha conta: " + nome : "Entrar ou criar conta";
    if (window.dropIcones) window.dropIcones(btnConta);
  }
  let quemAbriu = null;
  function abrir(qual) {
    const alvo = qual === "conta" ? "perfil" : (qual || "perfil");
    if (!ehPagina) { location.href = "conta.html#" + alvo; return; }
    aba = alvo; painel.hidden = false; render();
    history.replaceState(null, "", "#" + aba);
  }
  function fechar() { if (ehPagina) { location.href = "./"; return; } painel.hidden = true; bg.hidden = true; document.body.classList.remove("gaveta-aberta"); quemAbriu?.focus?.(); }
  bg.addEventListener("click", fechar);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !painel.hidden) fechar(); });

  /* sino = so recebidos: configuracao de alertas mora na conta */
  const sinoPainel = document.querySelector(".novidades-painel");
  if (sinoPainel) {
    const titulo = sinoPainel.querySelector(".drawer-head h2"); if (titulo) titulo.textContent = "Notificações";
    const box = sinoPainel.querySelector("#alertas-box");
    if (box) {
      const recebidos = document.createElement("div"); recebidos.id = "alertas-recebidos";
      box.replaceWith(recebidos);
      const slot = document.createElement("div"); slot.id = "conta-alertas-slot"; slot.appendChild(box);
      painel.dataset.alertasSlot = "1"; window.__contaAlertasSlot = slot; slot.hidden = true; painel.appendChild(slot);
    }
    const btnSino = document.querySelector("#btn-novidades");
    if (btnSino) { btnSino.title = "Notificações e alertas recebidos"; btnSino.setAttribute("aria-label", "Notificações"); }
  }

  /* ---------- auth REST ---------- */
  async function authReq(path, { method = "POST", body, token } = {}) {
    const r = await fetch(CFG.url + "/auth/v1/" + path, {
      method, headers: { apikey: CFG.publishableKey, "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const dados = await r.json().catch(() => ({}));
    if (!r.ok) {
      const bruto = dados.msg || dados.message || dados.error_description || dados.error || "";
      if (/invalid login/i.test(bruto)) throw new Error("E-mail ou senha incorretos.");
      if (/already registered|already exists/i.test(bruto)) throw new Error("Esse e-mail já tem conta. Entra com ele.");
      if (/password should|at least/i.test(bruto)) throw new Error("Senha curta: usa pelo menos 8 caracteres.");
      if (/rate limit|too many/i.test(bruto)) throw new Error("Muitas tentativas. Espera um pouco e tenta de novo.");
      throw new Error(bruto || "Não deu agora. Tenta de novo.");
    }
    return dados;
  }
  async function renovar() {
    if (!sessao?.refresh_token) return false;
    try {
      const nova = await authReq("token?grant_type=refresh_token", { body: { refresh_token: sessao.refresh_token } });
      if (!nova.access_token) return false;
      sessao = { ...sessao, ...nova, user: nova.user || sessao.user }; gravar(K_SESSAO, sessao); return true;
    } catch { return false; }
  }
  async function comToken(fn) {
    if (sessao?.expires_at && sessao.expires_at * 1000 - Date.now() < 60000) await renovar();
    try { return await fn(sessao.access_token); }
    catch (e) { if (/jwt|token|401/i.test(e.message) && await renovar()) return fn(sessao.access_token); throw e; }
  }
  fetch(CFG.url + "/auth/v1/settings", { headers: { apikey: CFG.publishableKey } })
    .then((r) => r.json()).then((s) => { googleLigado = !!(s.external && s.external.google); if (!painel.hidden) render(); }).catch(() => {});

  /* ---------- dados locais <-> conta ---------- */
  const projetosLocais = () => { const p = ler(K_PROJETOS, []); return Array.isArray(p) ? p : []; };
  const monteLocal = () => ler("monte-unity-v2", null);
  function itensProjeto(p) {
    try { return (p.estado?.rooms || []).reduce((n, r) => n + (r.slots || []).filter((s) => s.ofertaId).length, 0); } catch { return 0; }
  }
  function snapshotLocal() {
    return {
      favoritos: window.dropFavoritosIds ? window.dropFavoritosIds() : ler("drop:favoritos", []),
      favColecoes: window.DropPerfil ? DropPerfil.colecoes() : ler("drop:fav-colecoes", { colecoes: [], mapa: {} }),
      alertas: ler("drop:alertas", []), batidas: ler("drop:alertas-batidas", []).slice(0, 30),
      projetos: projetosLocais(), projetoAtual: localStorage.getItem(K_ATUAL) || null,
      config: ler(K_CONFIG, { pausarTudo: false, frequenciaMin: 30, push: false }),
    };
  }
  function aplicarLocal(d) {
    if (!d) return;
    gravar("drop:favoritos", [...new Set((d.favoritos || []).map(String))]);
    if (d.favColecoes) gravar("drop:fav-colecoes", d.favColecoes);
    gravar("drop:alertas", d.alertas || []); gravar("drop:alertas-batidas", d.batidas || []);
    gravar(K_PROJETOS, d.projetos || []); gravar(K_CONFIG, d.config || { pausarTudo: false, frequenciaMin: 30, push: false });
    if (d.projetoAtual) localStorage.setItem(K_ATUAL, d.projetoAtual);
    const atual = (d.projetos || []).find((p) => p.id === d.projetoAtual);
    if (atual?.estado) gravar("monte-unity-v2", atual.estado);
    window.__atualizarFavCount?.();
    document.dispatchEvent(new CustomEvent("drop:conta-sync"));
    ultimoSnapshot = JSON.stringify(snapshotLocal());
  }
  function mesclar(local, remoto) {
    const fav = [...new Set([...(remoto?.favoritos || []), ...(local.favoritos || [])].map(String))];
    const porId = (a, b) => { const m = new Map(); [...(a || []), ...(b || [])].forEach((x) => { if (x && x.id) m.set(x.id, x); }); return [...m.values()]; };
    let projetos = porId(remoto?.projetos, local.projetos);
    const monte = monteLocal();
    if (monte?.rooms?.length && !projetos.some((p) => JSON.stringify(p.estado) === JSON.stringify(monte))) {
      projetos.unshift({ id: "p" + Date.now().toString(36), nome: "Minha casa", atualizadoEm: Date.now(), estado: monte });
    }
    const colLocal = local.favColecoes || { colecoes: [], mapa: {} }, colRemoto = remoto?.favColecoes || { colecoes: [], mapa: {} };
    const colecoesMescladas = [...colRemoto.colecoes, ...colLocal.colecoes]
      .filter((c, i, a) => c && c.id && a.findIndex((x) => x.id === c.id) === i);
    return { favoritos: fav, favColecoes: { colecoes: colecoesMescladas, mapa: { ...colRemoto.mapa, ...colLocal.mapa } }, alertas: porId(remoto?.alertas, local.alertas), batidas: local.batidas?.length ? local.batidas : (remoto?.batidas || []),
      projetos: projetos.slice(0, 10), projetoAtual: local.projetoAtual || projetos[0]?.id || null,
      config: { ...(remoto?.config || {}), ...(local.config || {}) } };
  }
  async function enviarConta() {
    if (!sessao?.user || sincronizando) return;
    sincronizando = true;
    try {
      const dados = snapshotLocal();
      const user = await comToken((t) => authReq("user", { method: "PUT", token: t, body: { data: { ...(sessao.user.user_metadata || {}), drop: { v: 1, atualizadoEm: Date.now(), ...dados } } } }));
      sessao.user = user; gravar(K_SESSAO, sessao); ultimoSnapshot = JSON.stringify(dados);
    } catch (e) { console.warn("conta: sincronizar falhou", e.message); }
    finally { sincronizando = false; }
  }
  let timerSync = null;
  function agendarSync() { if (!sessao) return; clearTimeout(timerSync); timerSync = setTimeout(enviarConta, 1200); }
  async function aoEntrar() {
    const remoto = sessao.user?.user_metadata?.drop || null;
    const chaveMig = "drop:conta-migrado-" + sessao.user.id;
    if (!localStorage.getItem(chaveMig)) {
      aplicarLocal(mesclar(snapshotLocal(), remoto));
      localStorage.setItem(chaveMig, "1");
      await enviarConta();
    } else if (remoto) aplicarLocal(remoto);
    rotuloBotao();
  }
  /* observa mudancas locais (favorito/alerta/Monte) e sincroniza */
  setInterval(() => {
    if (!sessao || document.hidden) return;
    const atual = JSON.stringify(snapshotLocal());
    if (ultimoSnapshot && atual !== ultimoSnapshot) { ultimoSnapshot = atual; agendarSync(); }
    else if (!ultimoSnapshot) ultimoSnapshot = atual;
  }, 2500);
  document.addEventListener("visibilitychange", () => { if (document.hidden && sessao) enviarConta(); });

  /* link de recuperar senha: #access_token=...&type=recovery */
  const hash = new URLSearchParams(location.hash.replace(/^#/, ""));
  if (hash.get("type") === "recovery" && hash.get("access_token")) {
    sessao = { access_token: hash.get("access_token"), refresh_token: hash.get("refresh_token") || "", user: null };
    history.replaceState(null, "", location.pathname + location.search);
    comToken((t) => authReq("user", { method: "GET", token: t })).then((u) => {
      sessao.user = u; gravar(K_SESSAO, sessao); modo = "nova-senha"; abrir("perfil");
    }).catch(() => { sessao = null; });
  } else if (hash.get("access_token") && hash.get("type") !== "recovery") {
    /* retorno OAuth (Google, quando ligado) */
    sessao = { access_token: hash.get("access_token"), refresh_token: hash.get("refresh_token") || "", expires_at: Math.floor(Date.now() / 1000) + Number(hash.get("expires_in") || 3600), user: null };
    history.replaceState(null, "", location.pathname + location.search);
    comToken((t) => authReq("user", { method: "GET", token: t })).then(async (u) => { sessao.user = u; gravar(K_SESSAO, sessao); await aoEntrar(); }).catch(() => { sessao = null; rotuloBotao(); });
  }

  /* ---------- render ---------- */
  function msg(texto, erro) { const el = painel.querySelector("#conta-msg"); if (el) { el.textContent = texto; el.className = "conta-msg" + (erro ? " erro" : " ok"); } }
  function abaConta() {
    if (modo === "nova-senha") return `<h3>Nova senha</h3>
      <form id="conta-form"><label>Nova senha<input name="senha" type="password" autocomplete="new-password" minlength="8" required></label>
      <button class="btn btn-oferta conta-full">Salvar nova senha</button></form>`;
    if (!sessao?.user) return `
      <p class="mini">Conta guarda favoritos, alertas e projetos do Monte em todos os aparelhos. Sem conta, tudo continua neste aparelho.</p>
      <form id="conta-form">
        ${modo === "cadastrar" ? `<label>Teu nome<input name="nome" autocomplete="name" required placeholder="Como te chamamos"></label>` : ""}
        <label>E-mail<input name="email" type="email" autocomplete="email" required></label>
        ${modo !== "recuperar" ? `<label>Senha<input name="senha" type="password" autocomplete="${modo === "cadastrar" ? "new-password" : "current-password"}" minlength="8" required></label>` : ""}
        <button class="btn btn-oferta conta-full">${modo === "cadastrar" ? "Criar conta e migrar meus dados" : modo === "recuperar" ? "Enviar link de recuperação" : "Entrar"}</button>
      </form>
      ${googleLigado ? `<button type="button" class="btn btn-sec conta-full" id="conta-google">Continuar com Google</button>` : `<p class="mini">Entrar com Google ainda não está ativado aqui — usa e-mail e senha.</p>`}
      <div class="conta-links">
        ${modo !== "cadastrar" ? `<button type="button" data-modo="cadastrar">Criar conta</button>` : `<button type="button" data-modo="entrar">Já tenho conta</button>`}
        ${modo !== "recuperar" ? `<button type="button" data-modo="recuperar">Esqueci minha senha</button>` : `<button type="button" data-modo="entrar">Voltar pra entrar</button>`}
      </div>`;
    const u = sessao.user, nome = u.user_metadata?.nome || "";
    const emoji = avatarEmoji();
    return `<div class="conta-perfil"><span class="conta-avatar grande${emoji ? " emoji" : ""}">${esc(emoji || (nome || u.email || "D").charAt(0).toUpperCase())}</span>
      <span><strong>${esc(nome || "Minha conta")}</strong><small>${esc(u.email || "")}</small></span></div>
      <h3>Foto de perfil</h3>
      <p class="mini">Escolhe um emoji pra ser tua foto no Drop.</p>
      <div class="conta-emojis" role="group" aria-label="Escolher emoji de perfil">
        ${EMOJIS_AVATAR.map((e) => `<button type="button" class="conta-emoji${emoji === e ? " ativo" : ""}" data-avatar-emoji="${e}" aria-label="Usar ${e} como foto" aria-pressed="${emoji === e}">${e}</button>`).join("")}
        ${emoji ? `<button type="button" class="conta-emoji limpar" data-avatar-emoji="" aria-label="Voltar pra letra do nome">Letra</button>` : ""}
      </div>
      <p class="mini">Favoritos, alertas e projetos sincronizados nesta conta.</p>
      <form id="conta-perfil-form"><label>Nome<input name="nome" value="${esc(nome)}" autocomplete="name"></label>
      <button class="btn btn-sec conta-full">Salvar nome</button></form>
      <form id="conta-senha-form"><label>Trocar senha<input name="senha" type="password" autocomplete="new-password" minlength="8" placeholder="Nova senha (8+)"></label>
      <button class="btn btn-sec conta-full">Trocar senha</button></form>`;
  }
  function abaAlertas() {
    const c = ler(K_CONFIG, { pausarTudo: false, frequenciaMin: 30, push: false });
    return `<div id="conta-alertas-aqui"></div>
      <h3>Como avisar</h3>
      <label class="conta-check"><input type="checkbox" id="cfg-pausar" ${c.pausarTudo ? "checked" : ""}> Pausar todos os alertas</label>
      <label>Frequência máxima<select id="cfg-freq">
        <option value="30" ${c.frequenciaMin == 30 ? "selected" : ""}>1 aviso a cada 30 min</option>
        <option value="120" ${c.frequenciaMin == 120 ? "selected" : ""}>1 aviso a cada 2 horas</option>
        <option value="1440" ${c.frequenciaMin == 1440 ? "selected" : ""}>1 aviso por dia</option></select></label>
      <button type="button" class="btn btn-sec conta-full" id="cfg-push">${"Notification" in window && Notification.permission === "granted" ? "Notificações ativadas neste aparelho" : "Ativar notificações neste aparelho"}</button>
      <button type="button" class="btn btn-sec conta-full" id="cfg-som">Som das notificações: ${window.__dropSom?.ligado() ? "ligado" : "desligado"}</button>
      <button type="button" class="btn btn-sec conta-full" id="cfg-teste">Testar notificação neste aparelho</button>
      <p class="mini">Aviso neste aparelho com o Drop aberto/instalado (Android Chrome; iPhone com o app na tela de início). Push com o site fechado ainda depende de ativar o servidor de envio — sem spam e sem WhatsApp automático.</p>`;
  }
  function abaProjetos() {
    const projetos = projetosLocais(), atual = localStorage.getItem(K_ATUAL);
    return `<p class="mini">${sessao ? "Projetos salvos na tua conta, em todos os aparelhos." : "Sem conta, projetos ficam neste aparelho. Cria conta pra sincronizar."}</p>
      <form id="projeto-novo"><label>Salvar Monte atual como<input name="nome" placeholder="Ex.: Casa da praia" required maxlength="60"></label>
      <button class="btn btn-oferta conta-full">Salvar projeto</button></form>
      <div class="conta-lista">${projetos.length ? projetos.map((p) => `
        <div class="conta-item${p.id === atual ? " atual" : ""}"><span><strong>${esc(p.nome)}</strong>
        <small>${itensProjeto(p)} itens${p.id === atual ? " · aberto agora" : ""}</small></span>
        <span class="conta-acoes">
          <button type="button" data-proj="abrir" data-id="${p.id}">Abrir</button>
          <button type="button" data-proj="renomear" data-id="${p.id}">Renomear</button>
          <button type="button" data-proj="duplicar" data-id="${p.id}">Duplicar</button>
          <button type="button" data-proj="apagar" data-id="${p.id}">Apagar</button>
        </span></div>`).join("") : `<p class="mini">Nenhum projeto salvo ainda.</p>`}</div>`;
  }
  function abaFavoritos() {
    const favs = ler("drop:favoritos", []);
    const n = Array.isArray(favs) ? new Set(favs.map(String)).size : 0;
    return `<p class="mini">${n ? n + (n === 1 ? " oferta favoritada" : " ofertas favoritadas") + (sessao ? ", sincronizadas na conta." : " neste aparelho.") : "Nenhum favorito ainda. Toca no coração de uma oferta."}</p>
      <div class="conta-lista" id="conta-favoritos-lista">${n ? `<p class="mini">Carregando favoritos...</p>` : ""}</div>
      <a class="btn btn-sec conta-full" href="./#favoritos">Abrir favoritos na vitrine</a>`;
  }
  function abaNotificacoes() {
    return `<p class="mini">Alertas recebidos e ofertas novas desde tua última visita ficam no sino, no topo. Aqui tu configura como quer ser avisado.</p>
      <button type="button" class="btn btn-oferta conta-full" id="conta-abrir-sino">Ver notificações</button>
      <button type="button" class="btn btn-sec conta-full" data-ir-aba="alertas">Configurar alertas</button>`;
  }
  function abaRedes() {
    const redes = window.DROP_REDES || [];
    return `<p class="mini">Oferta boa cai primeiro nos canais. Entra nos teus favoritos:</p>
      <div class="conta-redes">${redes.map(([icone, nome, desc, url]) =>
        `<a class="rede-item" href="${url}" target="_blank" rel="noopener"><span class="rede-icone" data-icon="${icone}"></span><span><strong>${nome}</strong><small>${desc}</small></span></a>`).join("")}</div>`;
  }
  function render() {
    painel.innerHTML = `<div class="drawer-head"><h2>${sessao?.user ? "Minha conta" : "Entrar no Drop"}</h2>
      <button type="button" class="drawer-fechar" id="conta-fechar" aria-label="Fechar conta">×</button></div>
      <nav class="conta-menu" aria-label="Seções da conta">
        ${[["notificacoes", "Notificações"], ["perfil", "Conta e senha"], ["alertas", "Alertas"], ["favoritos", "Favoritos"], ["projetos", "Projetos Monte"], ["redes", "Redes do Drop"]].map(([id, t]) =>
          `<button type="button" aria-current="${aba === id ? "page" : "false"}" class="${aba === id ? "ativa" : ""}" data-aba="${id}">${t}${id === "favoritos" ? ` <b>${new Set((ler("drop:favoritos", []) || []).map(String)).size}</b>` : ""}</button>`).join("")}
        ${sessao?.user ? `<button type="button" id="conta-sair">Sair</button>` : ""}
      </nav>
      <p id="conta-msg" class="conta-msg" role="status"></p>
      <div class="conta-corpo">${aba === "alertas" ? abaAlertas() : aba === "projetos" ? abaProjetos() : aba === "favoritos" ? abaFavoritos() : aba === "notificacoes" ? abaNotificacoes() : aba === "redes" ? abaRedes() : abaConta()}
      ${sessao?.user ? `<div class="conta-zona-menor"><button type="button" class="conta-apagar" id="conta-apagar">Apagar minha conta e dados</button></div>` : ""}</div>`;
    painel.querySelector("#conta-fechar").onclick = fechar;
    painel.querySelectorAll("[data-aba]").forEach((b) => b.onclick = () => { aba = b.dataset.aba; if (ehPagina) history.replaceState(null, "", "#" + aba); render(); }); if (window.dropIcones) window.dropIcones(painel);
    if (aba === "favoritos") carregarFavoritosConta();
    if (aba === "alertas" && window.__contaAlertasSlot) { const slot = window.__contaAlertasSlot; slot.hidden = false; painel.querySelector("#conta-alertas-aqui")?.appendChild(slot); }
    ligar();
  }
  async function carregarFavoritosConta() {
    const caixa = painel.querySelector("#conta-favoritos-lista"); if (!caixa) return;
    const ids = [...new Set((ler("drop:favoritos", []) || []).map(String))];
    if (!ids.length) { caixa.innerHTML = `<div class="vazio-conta"><strong>Nenhum favorito ainda</strong><p>Toca no coração de uma oferta pra guardar aqui.</p><a class="btn btn-oferta" href="./">Explorar ofertas</a></div>`; return; }
    try {
      const dados = await (await fetch("ofertas.json?t=" + Date.now())).json();
      const mapa = new Map((dados.ofertas || []).map((o) => [String(o.id), o]));
      const { colecoes, mapa: mapaCol } = window.DropPerfil ? DropPerfil.colecoes() : { colecoes: [], mapa: {} };
      const lista = ids.map((id) => ({ id, oferta: mapa.get(id) || null }));
      const grupos = colecoes.map((c) => ({ titulo: c.nome, colecao: c, itens: lista.filter(({ id }) => mapaCol[id] === c.id) }));
      const semColecao = lista.filter(({ id }) => !mapaCol[id] || !colecoes.some((c) => c.id === mapaCol[id]));
      const porCategoria = {};
      for (const item of semColecao) {
        const cat = item.oferta?.categoria || "Sem categoria";
        (porCategoria[cat] = porCategoria[cat] || []).push(item);
      }
      for (const cat of Object.keys(porCategoria).sort((a, b) => a.localeCompare(b, "pt-BR")))
        grupos.push({ titulo: cat, colecao: null, itens: porCategoria[cat] });
      const card = ({ id, oferta: o }) => {
        const atual = mapaCol[id] || "";
        const seletor = colecoes.length ? `<label class="fav-colecao">Coleção
          <select data-fav-colecao="${esc(id)}" aria-label="Coleção deste favorito">
            <option value="" ${!atual ? "selected" : ""}>Sem coleção</option>
            ${colecoes.map((c) => `<option value="${esc(c.id)}" ${atual === c.id ? "selected" : ""}>${esc(c.nome)}</option>`).join("")}
          </select></label>` : "";
        if (!o) return `<div class="conta-fav-card"><span><strong>Oferta saiu do ar</strong></span>${seletor}</div>`;
        const preco = Number(o.preco || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
        return `<div class="conta-fav-card">
          ${o.imagem ? `<img src="${esc(o.imagem)}" alt="" loading="lazy" decoding="async">` : ""}
          <span><strong>${esc(o.titulo)}</strong><small>${esc(o.categoria || "")} · ${preco}</small></span>
          ${seletor}
          <a class="btn btn-sec" href="produto.html?id=${encodeURIComponent(o.id)}">Ver produto</a>
        </div>`;
      };
      caixa.innerHTML = `
        <form class="fav-nova-colecao" id="conta-nova-colecao">
          <label>Criar coleção<input name="nome" maxlength="40" placeholder="Ex.: Meu setup, Minha casa" required></label>
          <button class="btn btn-oferta" type="submit">Criar</button>
        </form>
        ${grupos.map((g) => `<section class="fav-grupo" aria-label="Favoritos: ${esc(g.titulo)}">
          <div class="fav-grupo-head"><h3>${esc(g.titulo)}</h3><span>${g.itens.length}</span>
          ${g.colecao ? `<span class="fav-grupo-acoes">
            <button type="button" data-col-renomear="${esc(g.colecao.id)}">Renomear</button>
            <button type="button" data-col-apagar="${esc(g.colecao.id)}">Apagar coleção</button></span>` : ""}</div>
          ${g.itens.length ? `<div class="conta-fav-grade">${g.itens.map(card).join("")}</div>`
            : `<p class="mini">Coleção vazia — escolhe ela no seletor de um favorito.</p>`}
        </section>`).join("")}`;
      caixa.querySelector("#conta-nova-colecao")?.addEventListener("submit", (e) => {
        e.preventDefault();
        const nome = String(new FormData(e.target).get("nome") || "").trim();
        if (window.DropPerfil?.criarColecao(nome)) { agendarSync(); render(); }
        else msg("Já tem uma coleção com esse nome.", true);
      });
      caixa.querySelectorAll("[data-fav-colecao]").forEach((sel) => sel.addEventListener("change", () => {
        window.DropPerfil?.atribuirColecao(sel.dataset.favColecao, sel.value);
        agendarSync(); render();
      }));
      caixa.querySelectorAll("[data-col-renomear]").forEach((b) => b.addEventListener("click", () => {
        const atual = colecoes.find((c) => c.id === b.dataset.colRenomear);
        const nome = prompt("Nome da coleção:", atual?.nome || "");
        if (nome?.trim() && !window.DropPerfil?.renomearColecao(b.dataset.colRenomear, nome)) msg("Já tem uma coleção com esse nome.", true);
        agendarSync(); render();
      }));
      caixa.querySelectorAll("[data-col-apagar]").forEach((b) => b.addEventListener("click", () => {
        const atual = colecoes.find((c) => c.id === b.dataset.colApagar);
        if (!confirm(`Apagar a coleção "${atual?.nome || ""}"? Os favoritos continuam salvos, só saem da coleção.`)) return;
        window.DropPerfil?.apagarColecao(b.dataset.colApagar);
        agendarSync(); render();
      }));
    } catch { caixa.innerHTML = `<p class="mini">Não deu pra carregar agora. Abre a vitrine de favoritos.</p>`; }
  }
  function ligar() {
    painel.querySelectorAll("[data-modo]").forEach((b) => b.onclick = () => { modo = b.dataset.modo; render(); });
    painel.querySelector("#conta-google")?.addEventListener("click", () => {
      location.href = CFG.url + "/auth/v1/authorize?provider=google&redirect_to=" + encodeURIComponent(location.origin + location.pathname);
    });
    painel.querySelector("#conta-form")?.addEventListener("submit", async (e) => {
      e.preventDefault(); const f = new FormData(e.target);
      const email = String(f.get("email") || "").trim(), senha = String(f.get("senha") || "");
      try {
        if (modo === "recuperar") {
          await authReq("recover", { body: { email, redirect_to: location.origin + "/" } });
          msg("Se esse e-mail tiver conta, o link de redefinir senha foi enviado."); return;
        }
        if (modo === "nova-senha") {
          await comToken((t) => authReq("user", { method: "PUT", token: t, body: { password: senha } }));
          modo = "entrar"; msg("Senha trocada. Já tá dentro da conta."); await aoEntrar(); render(); return;
        }
        if (modo === "cadastrar") {
          const nome = String(f.get("nome") || "").trim();
          const r = await authReq("signup", { body: { email, password: senha, data: { nome } } });
          if (!r.access_token) { modo = "entrar"; render(); msg("Conta criada! Confirma o e-mail e entra."); return; }
          sessao = r;
        } else sessao = await authReq("token?grant_type=password", { body: { email, password: senha } });
        gravar(K_SESSAO, sessao); await aoEntrar(); render();
        msg("Dentro! Favoritos, alertas e projetos sincronizados.");
      } catch (err) { msg(err.message, true); }
    });
    painel.querySelector("#conta-perfil-form")?.addEventListener("submit", async (e) => {
      e.preventDefault(); const nome = String(new FormData(e.target).get("nome") || "").trim();
      try {
        sessao.user = await comToken((t) => authReq("user", { method: "PUT", token: t, body: { data: { ...(sessao.user.user_metadata || {}), nome } } }));
        gravar(K_SESSAO, sessao); rotuloBotao(); render(); msg("Nome salvo.");
      } catch (err) { msg(err.message, true); }
    });
    painel.querySelectorAll("[data-avatar-emoji]").forEach((b) => b.addEventListener("click", async () => {
      const emoji = b.dataset.avatarEmoji || "";
      gravar("drop:avatar-emoji", emoji);
      try {
        sessao.user = await comToken((t) => authReq("user", { method: "PUT", token: t,
          body: { data: { ...(sessao.user.user_metadata || {}), emoji } } }));
        gravar(K_SESSAO, sessao);
      } catch { /* sem rede: fica neste aparelho e sincroniza depois */ }
      rotuloBotao(); render(); msg(emoji ? "Foto de perfil trocada." : "Foto voltou pra letra do nome.");
    }));
    painel.querySelector("#conta-senha-form")?.addEventListener("submit", async (e) => {
      e.preventDefault(); const senha = String(new FormData(e.target).get("senha") || "");
      if (senha.length < 8) return msg("Senha curta: pelo menos 8 caracteres.", true);
      try { await comToken((t) => authReq("user", { method: "PUT", token: t, body: { password: senha } })); e.target.reset(); msg("Senha trocada."); }
      catch (err) { msg(err.message, true); }
    });
    painel.querySelector("#conta-sair")?.addEventListener("click", async () => {
      try { await comToken((t) => authReq("logout", { token: t })); } catch {}
      modo = "entrar"; sessao = null; localStorage.removeItem(K_SESSAO); rotuloBotao(); render();
      msg("Saiu. Teus dados locais continuam neste aparelho.");
    });
    painel.querySelector("#conta-apagar")?.addEventListener("click", async () => {
      if (!confirm("Apagar tua conta e todos os dados dela (favoritos, alertas e projetos sincronizados)? Isso não volta.")) return;
      try {
        /* apaga os dados sincronizados e tenta apagar o usuario via RPC
           (supabase/schema-contas.sql). Sem a RPC aplicada, o login em si
           precisa ser removido pelo admin — avisamos sem fingir. */
        await comToken((t) => authReq("user", { method: "PUT", token: t, body: { data: { nome: "", drop: null } } }));
        let apagouLogin = false;
        try {
          const r = await fetch(CFG.url + "/rest/v1/rpc/apagar_minha_conta", { method: "POST",
            headers: { apikey: CFG.publishableKey, Authorization: "Bearer " + sessao.access_token, "Content-Type": "application/json" }, body: "{}" });
          apagouLogin = r.ok;
        } catch {}
        ["drop:favoritos", "drop:alertas", "drop:alertas-batidas", K_PROJETOS, K_ATUAL, K_CONFIG].forEach((k) => localStorage.removeItem(k));
        localStorage.removeItem("drop:conta-migrado-" + sessao.user.id);
        sessao = null; localStorage.removeItem(K_SESSAO); rotuloBotao(); window.__atualizarFavCount?.();
        document.dispatchEvent(new CustomEvent("drop:conta-sync")); render();
        msg(apagouLogin ? "Conta e dados apagados." : "Teus dados foram apagados. O login em si ainda precisa ser removido pelo suporte — chama a gente que apaga na hora.");
      } catch (err) { msg(err.message, true); }
    });
    painel.querySelector("#cfg-som")?.addEventListener("click", () => {
      const ligado = window.__dropSom ? window.__dropSom.alternar() : false;
      render(); msg(ligado ? "Som ligado — tocou o teste." : "Som desligado.");
    });
    painel.querySelector("#cfg-teste")?.addEventListener("click", async () => {
      window.__dropSom?.testar();
      if ("Notification" in window && Notification.permission === "granted") {
        try { const reg = await navigator.serviceWorker.ready;
          await reg.showNotification("Teste do Drop", { body: "Notificação funcionando neste aparelho.", icon: "logo.jpg", tag: "drop-teste" });
        } catch { try { new Notification("Teste do Drop", { body: "Notificação funcionando neste aparelho.", icon: "logo.jpg" }); } catch {} }
        msg("Teste enviado neste aparelho.");
      } else msg("Som testado. Pra notificação na tela, ativa o aparelho aqui em Alertas.", true);
    });
    painel.querySelector("#conta-ver-favoritos")?.addEventListener("click", () => {
      document.querySelector("#btn-favoritos")?.click();
    });
    painel.querySelector("#conta-abrir-sino")?.addEventListener("click", () => document.querySelector("#btn-novidades")?.click());
    painel.querySelectorAll("[data-ir-aba]").forEach((b) => b.onclick = () => { aba = b.dataset.irAba; render(); });
    painel.querySelector("#projeto-novo")?.addEventListener("submit", (e) => {
      e.preventDefault(); const nome = String(new FormData(e.target).get("nome") || "").trim(); if (!nome) return;
      const estado = monteLocal();
      if (!estado?.rooms) return msg("Abre o Monte sua casa e monta algo primeiro.", true);
      const projetos = projetosLocais();
      if (projetos.length >= 10) return msg("Limite de 10 projetos. Apaga um pra salvar outro.", true);
      const p = { id: "p" + Date.now().toString(36), nome, atualizadoEm: Date.now(), estado };
      projetos.unshift(p); gravar(K_PROJETOS, projetos); localStorage.setItem(K_ATUAL, p.id);
      agendarSync(); render(); msg("Projeto salvo" + (sessao ? " na conta." : " neste aparelho."));
    });
    painel.querySelectorAll("[data-proj]").forEach((b) => b.addEventListener("click", () => {
      let projetos = projetosLocais(); const p = projetos.find((x) => x.id === b.dataset.id); if (!p) return;
      if (b.dataset.proj === "abrir") {
        gravar("monte-unity-v2", p.estado); localStorage.setItem(K_ATUAL, p.id); agendarSync();
        if (/monte\.html/.test(location.pathname)) location.reload(); else location.href = "monte.html";
        return;
      }
      if (b.dataset.proj === "renomear") { const nome = prompt("Nome do projeto:", p.nome); if (nome?.trim()) p.nome = nome.trim().slice(0, 60); }
      if (b.dataset.proj === "duplicar") {
        if (projetos.length >= 10) return msg("Limite de 10 projetos.", true);
        projetos.unshift({ ...JSON.parse(JSON.stringify(p)), id: "p" + Date.now().toString(36), nome: p.nome + " (cópia)", atualizadoEm: Date.now() });
      }
      if (b.dataset.proj === "apagar") {
        if (!confirm("Apagar o projeto " + p.nome + "?")) return;
        projetos = projetos.filter((x) => x.id !== p.id);
        if (localStorage.getItem(K_ATUAL) === p.id) localStorage.removeItem(K_ATUAL);
      }
      p.atualizadoEm = Date.now(); gravar(K_PROJETOS, projetos); agendarSync(); render();
    }));
  }

  /* Monte: botao de projetos + salvar alteracoes no projeto aberto */
  if (/monte\.html/.test(location.pathname)) {
    const bar = document.createElement("button");
    bar.type = "button"; bar.className = "conta-projetos-monte"; bar.textContent = "Meus projetos";
    bar.addEventListener("click", () => abrir("projetos"));
    document.body.appendChild(bar);
    setInterval(() => {
      const atualId = localStorage.getItem(K_ATUAL); if (!atualId) return;
      const estado = monteLocal(); if (!estado) return;
      const projetos = projetosLocais(); const p = projetos.find((x) => x.id === atualId);
      if (p && JSON.stringify(p.estado) !== JSON.stringify(estado)) {
        p.estado = estado; p.atualizadoEm = Date.now(); gravar(K_PROJETOS, projetos);
      }
    }, 3000);
  }

  rotuloBotao();
  if (ehPagina) { const h = location.hash.replace("#", ""); if (["perfil","alertas","favoritos","projetos","notificacoes","redes"].includes(h)) aba = h; painel.hidden = false; render(); }
  if (sessao?.access_token && !sessao.user) {
    comToken((t) => authReq("user", { method: "GET", token: t }))
      .then(async (u) => { sessao.user = u; gravar(K_SESSAO, sessao); await aoEntrar(); })
      .catch(() => { sessao = null; localStorage.removeItem(K_SESSAO); rotuloBotao(); });
  } else if (sessao?.user) { ultimoSnapshot = JSON.stringify(snapshotLocal()); }
  window.__dropConta = { abrir, get sessao() { return sessao; }, sincronizar: enviarConta };
})();
