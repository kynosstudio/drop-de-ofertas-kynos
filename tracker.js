function limparTitulo(t){return window.dropLimparTitulo?window.dropLimparTitulo(t):String(t||"Oferta");}
const CANAL = "https://whatsapp.com/channel/0029VbEeo31HFxP5Xkc46K26";
const CFG = window.DROP_SUPABASE || {};
const app = document.querySelector("#app");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const moeda = (v) => window.dropMoeda ? window.dropMoeda(v || 0) : "R$ " + Number(v||0).toFixed(2).replace(".",",");
let sessao = null;
try { sessao = JSON.parse(localStorage.getItem("drop:sessao") || "null"); } catch { sessao = null; }
let perfil = null;
let ofertas = [];
let postagens = [];
let modoCadastro = false;
const filtros = { busca: "", categoria: "todas", loja: "todas", responsavel: "todos", periodo: "tudo", ordem: "fila", agrupar: true };
const LOTE = 20;
let limiteFila = LOTE, limiteEnviadas = LOTE, limiteSite = LOTE;
let postagensOk = true;
let filtrosAbertos = false;
let secaoAtual = "fila";
let modoFoco = false, focoIdx = 0, densidade = localStorage.getItem("drop:tracker-densidade") || "cards";
let navRecolhida = localStorage.getItem("drop:tracker-nav") === "recolhida";
const ordemManual = () => { try { return JSON.parse(localStorage.getItem("drop:tracker-ordem") || "[]"); } catch { return []; } };
const scoreNata = (o) => { const idadeH = o.criadoEm ? (Date.now() - new Date(o.criadoEm)) / 3600e3 : 72;
  return Math.round(desconto(o) + Math.max(0, 30 - idadeH / 2)); };
const gruposFechados = new Set();
/* secoes do tracker recolhiveis: fila abre, enviados/mensagens comecam
   fechados pra pagina nao ficar gigante; escolha salva no aparelho */
let secoesFechadas;
try { secoesFechadas = new Set(JSON.parse(localStorage.getItem("drop:tracker-secoes") || '["enviados","mensagens"]')); }
catch { secoesFechadas = new Set(["enviados", "mensagens"]); }
const LOJAS_NOME = { mercadolivre: "Mercado Livre", amazon: "Amazon", kabum: "KaBuM", pichau: "Pichau", terabyte: "TerabyteShop", shopee: "Shopee", magalu: "Magalu", temu: "Temu", shein: "SHEIN" };

function toast(msg) {
  const t = document.querySelector("#toast");
  t.textContent = msg; t.hidden = false;
  requestAnimationFrame(() => t.classList.add("mostra"));
  setTimeout(() => { t.classList.remove("mostra"); setTimeout(() => t.hidden = true, 300); }, 3400);
}

async function auth(path, body) {
  const r = await fetch(CFG.url + "/auth/v1/" + path, {
    method: "POST",
    headers: { apikey: CFG.publishableKey, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const dados = await r.json().catch(() => ({}));
  if (!r.ok) {
    const bruto = dados.msg || dados.message || dados.error_description || "";
    if (/invalid login/i.test(bruto)) throw new Error("E-mail ou senha incorretos. Se ainda não tem conta, cria uma aqui embaixo.");
    if (/already registered/i.test(bruto)) throw new Error("Esse e-mail já tem conta. Volta pra entrar.");
    if (/password should/i.test(bruto)) throw new Error("Senha muito curta: pelo menos 6 caracteres.");
    throw new Error(bruto || "Não foi possível entrar.");
  }
  return dados;
}

/* Sessão Supabase: o access_token expira (~1h) e nada renovava, então
   registrar envio depois de um tempo aberto dava "JWT expired".
   Aqui: renova antes de expirar e, se a chamada falhar por token
   expirado/401, renova uma vez e repete a operação. */
let renovandoSessao = null;
function sessaoExpirando() {
  if (!sessao?.access_token) return false;
  const expiraEm = sessao.expires_at ? sessao.expires_at * 1000 : null;
  return !expiraEm || expiraEm - Date.now() < 60_000;
}
async function renovarSessao() {
  if (!sessao?.refresh_token) return false;
  if (!renovandoSessao) {
    renovandoSessao = (async () => {
      try {
        const nova = await auth("token?grant_type=refresh_token", { refresh_token: sessao.refresh_token });
        if (!nova?.access_token) return false;
        sessao = { ...sessao, ...nova, user: nova.user || sessao.user };
        localStorage.setItem("drop:sessao", JSON.stringify(sessao));
        return true;
      } catch { return false; }
      finally { renovandoSessao = null; }
    })();
  }
  return renovandoSessao;
}
const erroDeSessao = (status, msg) =>
  status === 401 || /jwt|token.*(expired|invalid)|expired.*token/i.test(msg || "");

async function api(path, opcoes = {}, jaRenovou = false) {
  if (sessao?.access_token && sessaoExpirando()) await renovarSessao();
  const r = await fetch(CFG.url + "/rest/v1/" + path, {
    ...opcoes,
    headers: {
      apikey: CFG.publishableKey,
      Authorization: "Bearer " + (sessao?.access_token || CFG.publishableKey),
      "Content-Type": "application/json",
      Prefer: "return=representation",
      ...(opcoes.headers || {}),
    },
  });
  const dados = await r.json().catch(() => null);
  if (!r.ok) {
    const msg = dados?.message || dados?.msg || "";
    if (!jaRenovou && sessao?.refresh_token && erroDeSessao(r.status, msg)) {
      if (await renovarSessao()) return api(path, opcoes, true);
    }
    if (sessao?.access_token && erroDeSessao(r.status, msg)) {
      throw new Error("Sessão expirada. Sai e entra de novo pra continuar.");
    }
    throw new Error(msg || "Erro (" + r.status + ")");
  }
  return dados;
}

function telaLogin(erro = "") {
  app.innerHTML = `<div class="login-wrap"><div class="login-card">
    <img src="logo.jpg" alt="Drop de Ofertas">
    <h1>${modoCadastro ? "Entrar pra equipe" : "Tracker Drop de Ofertas"}</h1>
    <p>${modoCadastro ? "Cria tua conta e o Cristian libera tua missão no dashboard." : "Entra pra ver tua fila e copiar as ofertas com foto."}</p>
    ${modoCadastro ? '<div class="field"><label>Teu nome</label><input id="nome" autocomplete="name" placeholder="Ex.: Carioca"></div>' : ""}
    <div class="field"><label>E-mail</label><input id="email" type="email" autocomplete="email"></div>
    <div class="field"><label>Senha</label><div style="display:flex;gap:6px"><input id="senha" type="password" autocomplete="${modoCadastro ? "new-password" : "current-password"}" style="flex:1"><button class="link-btn" id="olho" type="button" aria-label="Mostrar senha">Mostrar</button></div></div>
    <p class="erro">${esc(erro)}</p>
    <button class="btn-main" id="entrar" type="button">${modoCadastro ? "Criar conta" : "Entrar"}</button>
    <br><button class="link-btn" id="alternar" type="button">${modoCadastro ? "Já tenho conta" : "Primeira vez? Criar conta"}</button>
    ${modoCadastro ? "" : '<br><button class="link-btn" id="esqueci" type="button">Esqueci minha senha</button>'}
    <br><a class="link-btn" href="index.html">‹ Voltar para as ofertas</a>
  </div></div>`;
  document.querySelector("#alternar").onclick = () => { modoCadastro = !modoCadastro; telaLogin(); };
  const olho = document.querySelector("#olho");
  if (olho) olho.onclick = () => { const i = document.querySelector("#senha"); i.type = i.type === "password" ? "text" : "password"; olho.textContent = i.type === "password" ? "Mostrar" : "Ocultar"; };
  const esqueci = document.querySelector("#esqueci");
  if (esqueci) esqueci.onclick = async () => {
    const email = document.querySelector("#email").value.trim();
    if (!email) return telaLogin("Coloca teu e-mail aqui em cima e clica em Esqueci minha senha de novo.");
    try { await auth("recover", { email }); telaLogin("Se esse e-mail tiver conta, o link de redefinir senha foi enviado pra ele."); }
    catch (e) { telaLogin(e.message); }
  };
  document.querySelector("#entrar").onclick = async () => {
    const email = document.querySelector("#email").value.trim();
    const senha = document.querySelector("#senha").value;
    try {
      if (modoCadastro) {
        const nome = document.querySelector("#nome").value.trim();
        if (!nome) throw new Error("Coloca teu nome.");
        sessao = await auth("signup", { email, password: senha, data: { nome } });
        if (!sessao.access_token) { modoCadastro = false; return telaLogin("Conta criada! Agora entra com e-mail e senha."); }
      } else {
        sessao = await auth("token?grant_type=password", { email, password: senha });
      }
      localStorage.setItem("drop:sessao", JSON.stringify(sessao));
      iniciar();
    } catch (e) { telaLogin(e.message); }
  };
}

function sair(erro = "") {
  sessao = null; perfil = null;
  localStorage.removeItem("drop:sessao");
  telaLogin(erro);
}

async function iniciar() {
  if (!sessao?.access_token) return telaLogin();
  app.innerHTML = `<div class="tracker-loading" role="status"><span class="tracker-spinner"></span>Carregando tua fila…</div>`;
  try {
    const perfis = await api("perfis?select=*&user_id=eq." + sessao.user.id);
    perfil = perfis[0];
    if (!perfil) throw new Error("Perfil não encontrado.");
    if (!perfil.aprovado) {
      app.innerHTML = `<div class="login-wrap"><div class="login-card">
        <img src="logo.jpg" alt=""><h1>Aguardando liberação</h1>
        <p>Oi, ${esc(perfil.nome)}. Tua conta existe, mas o Cristian ainda precisa liberar tua missão no dashboard.</p>
        <button class="btn-main" id="sair" type="button">Sair</button></div></div>`;
      document.querySelector("#sair").onclick = sair;
  document.querySelectorAll("[data-secao]").forEach((b) => b.onclick = () => {
    secaoAtual=b.dataset.secao; secoesFechadas.has(b.dataset.secao) ? secoesFechadas.delete(b.dataset.secao) : secoesFechadas.add(b.dataset.secao);
    try { localStorage.setItem("drop:tracker-secoes", JSON.stringify([...secoesFechadas])); } catch {}
    render();
  });
  document.querySelectorAll("[data-ir]").forEach((b) => b.onclick = () => {
    secaoAtual=b.dataset.ir; if (b.dataset.ir !== "fila") modoFoco = false; secoesFechadas.delete(b.dataset.ir);
    try { localStorage.setItem("drop:tracker-secoes", JSON.stringify([...secoesFechadas])); } catch {}
    render();
    document.querySelector("#sec-" + b.dataset.ir)?.scrollIntoView({ behavior: "smooth", block: "start" });
  });
      return;
    }
    await carregar();
    render();
  } catch (e) {
    if (/JWT|token|sessão expirada/i.test(e.message)) return sair("Sessão expirada. Entra de novo pra continuar.");
    telaLogin(e.message);
  }
}


/* Classificacao unica (supabase-config.js), igual a home. */
const corrigirCategoria = (o) => window.dropClassificarCategoria
  ? window.dropClassificarCategoria(o.titulo, o.categoria) : (o.categoria || "Outros");
const pendenciasDado = (o) => [
  !o.imagem ? "sem foto" : "",
  !(o.preco > 0) ? "sem preço" : "",
  !o.link || o.link === "#" ? "sem link" : "",
  !(o.precoAntigo > o.preco) ? "sem preço antigo" : "",
  !o.avaliacao ? "sem avaliação" : "",
  o.categoria === "Outros" ? "categoria Outros" : "",
  (o.precoAntigo && o.preco && Math.round((1 - o.preco / o.precoAntigo) * 100) >= 65) ? "desconto 65%+ a conferir" : "",
].filter(Boolean);

let TODAS_CATEGORIAS = [];
async function carregar() {
  TODAS_CATEGORIAS = window.dropCarregarCategorias ? await window.dropCarregarCategorias() : [];
  await carregarMensagensProntas();
  await carregarGanchos();
document.addEventListener("keydown", (e) => {
  if (!modoFoco || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || "")) return;
  const filaAtual = listaFiltrada().filter((o) => !postadaPor(o.id));
  const o = filaAtual[Math.min(focoIdx, filaAtual.length - 1)]; if (!o) return;
  const k = e.key.toLowerCase();
  if (k === "f") copiarFoto(o); else if (k === "l") copiarTexto(o);
  else if (k === "c") confirmarEnviado(o);
  else if (k === "n") { focoIdx = Math.min(filaAtual.length - 1, focoIdx + 1); render(); }
});
  const [dados, posts] = await Promise.all([
    fetch("ofertas.json?t=" + Date.now()).then((r) => r.json()),
    api("postagens?select=*&order=quando.desc&limit=1000").catch(() => { postagensOk = false; return []; }),
  ]);
  ofertas = (Array.isArray(dados) ? dados : dados.ofertas || [])
    .map((o) => ({ ...o, titulo: limparTitulo(o.titulo), origem: "ofertas.json" }));
  try {
    const doBanco = await api("ofertas_site?select=*&order=criado_em.desc&limit=500");
    const links = new Set(ofertas.map((o) => o.link));
    ofertas = [...doBanco.filter((o) => !String(o.id || "").startsWith("__") && o.status !== "pendente" && o.status !== "erro" && !links.has(o.link)).map((o) => ({
      ...o, titulo: limparTitulo(o.titulo), precoAntigo: o.preco_antigo, freteGratis: o.frete_gratis, criadoEm: o.criado_em, origem: "site (banco)",
    })), ...ofertas];
  } catch { /* sem banco, segue só com o ofertas.json */ }
  try {
    const ocultas = await api("ofertas_ocultas?select=link");
    const ocultos = new Set(ocultas.map((o) => o.link));
    ofertas = ofertas.filter((o) => !ocultos.has(o.link));
  } catch { /* sem lista de ocultas, segue */ }
  ofertas = ofertas.map((o) => ({ ...o, categoria: corrigirCategoria(o) }));
  ofertas = ofertas.filter((o) => o.status !== "invalida" && o.status !== "expirada");
  postagens = posts;
}

const minhasCategorias = () => perfil?.categorias || [];
const postadaPor = (id) => postagens.find((p) => p.oferta_id === id && p.acao === "postou");

function listaFiltrada(ignorarMissao = false) {
  const cats = minhasCategorias();
  const agora = Date.now();
  const limite = { "3h": 3, "5h": 5, "1d": 24, "1s": 24 * 7 }[filtros.periodo];
  let lista = ofertas.filter((o) => {
    if (!ignorarMissao && cats.length && !cats.includes(o.categoria)) return false;
    if (filtros.categoria !== "todas" && o.categoria !== filtros.categoria) return false;
    if (filtros.loja !== "todas" && (o.loja || "") !== filtros.loja) return false;
    if (filtros.responsavel !== "todos" && (o.responsavel || "") !== filtros.responsavel) return false;
    if (filtros.busca && !(o.titulo + " " + o.categoria + " " + (LOJAS_NOME[o.loja] || o.loja || "")).toLowerCase().includes(filtros.busca.toLowerCase())) return false;
    if (limite && o.criadoEm && agora - new Date(o.criadoEm).getTime() > limite * 3600e3) return false;
    return true;
  });
  if (filtros.ordem === "menor") lista.sort((a, b) => (a.preco ?? 1e12) - (b.preco ?? 1e12));
  else if (filtros.ordem === "maior") lista.sort((a, b) => (b.preco ?? 0) - (a.preco ?? 0));
  else if (filtros.ordem === "desconto") lista.sort((a, b) => desconto(b) - desconto(a));
  else if (filtros.ordem === "nata") lista.sort((a, b) => scoreNata(b) - scoreNata(a));
  else lista.sort((a, b) => new Date(a.criadoEm || 0) - new Date(b.criadoEm || 0));
  const manual = ordemManual();
  if (manual.length) lista.sort((a, b) => { const ia = manual.indexOf(a.id), ib = manual.indexOf(b.id);
    return (ia < 0 ? 1e9 : ia) - (ib < 0 ? 1e9 : ib); });
  return lista;
}

const desconto = (o) => o.precoAntigo && o.preco && o.precoAntigo > o.preco
  ? Math.round((1 - o.preco / o.precoAntigo) * 100) : 0;

let GANCHOS = { ...(window.DROP_GANCHOS_PADRAO || {}) };
async function carregarGanchos(){ try{ const g = window.dropCarregarConfig ? await window.dropCarregarConfig("__ganchos__") : null; if(g && typeof g==="object") GANCHOS={...GANCHOS,...g}; }catch{} }
function ganchoDe(o){
  try{ const custom = JSON.parse(localStorage.getItem("drop:ganchos-oferta")||"{}")[o.id]; if(custom) return custom; }catch{}
  const txt=(o.titulo||"").toLowerCase();
  for(const [k,v] of Object.entries(GANCHOS)) if(v && txt.includes(k.toLowerCase())) return v;
  return GANCHOS[o.categoria] || "";
}
function textoWhats(o) {
  /* Template restaurado a pedido do Cristian (formato do print do canal):
     gancho / titulo / preco com antigo riscado / cupom em bloco proprio /
     link / #publi. Sem negrito, sem link do canal. */
  const d = desconto(o);
  const titulo = limparTitulo(o.titulo);
  const gancho = (ganchoDe(o) || "🔥 Oferta boa não espera — garante a tua pagando menos.").replace(/\*/g, "");
  const linhas = [gancho, "", "🔥 " + titulo, ""];
  if (o.preco != null) {
    linhas.push("💵 " + moeda(o.preco)
      + (o.precoAntigo && o.precoAntigo > o.preco ? " ~" + moeda(o.precoAntigo) + "~" : "")
      + (d ? " (" + d + "% OFF)" : ""));
  }
  if (o.cupom?.codigo) {
    linhas.push("", "🎟️ Cupom: " + o.cupom.codigo
      + (o.cupom.descricao ? " — " + o.cupom.descricao : "")
      + (o.cupom.validade ? " (válido até " + o.cupom.validade + ")" : ""));
  } else if (o.cupom?.descricao) {
    linhas.push("", "🎟️ " + o.cupom.descricao);
  }
  linhas.push("", "✨ Link do produto:", o.link, "", "#publi");
  return linhas.join("\n");
}

async function registrar(o, acao) {
  // Garante que o nome existe na equipe (a tabela postagens referencia equipe).
  // Se não tiver permissão, segue: o insert abaixo é quem decide.
  try {
    await api("equipe", {
      method: "POST",
      headers: { Prefer: "resolution=ignore-duplicates,return=minimal" },
      body: JSON.stringify({ nome: perfil.nome, categorias: perfil.categorias || [] }),
    });
  } catch { /* já existe ou sem permissão */ }
  const novo = await api("postagens", {
    method: "POST",
    headers: { Prefer: "resolution=ignore-duplicates,return=representation" },
    body: JSON.stringify({ oferta_id: o.id, quem: perfil.nome, canal: "whatsapp", acao }),
  });
  if (novo?.length) postagens.unshift(novo[0]);
  else if (!postadaPor(o.id) && acao === "postou") postagens.unshift({ oferta_id: o.id, quem: perfil.nome, acao, quando: new Date().toISOString() });
}

function textoInsta(o) {
  const d = desconto(o);
  const titulo = limparTitulo(o.titulo);
  const ganchoI = ganchoDe(o).replace(/\*/g,""); const linhas = [...(ganchoI ? [ganchoI, ""] : []), "🔥 " + titulo, ""];
  if (o.preco != null) {
    linhas.push("💵 " + moeda(o.preco)
      + (o.precoAntigo ? " (de " + moeda(o.precoAntigo) + ")" : "")
      + (d ? " — " + d + "% OFF" : ""));
  }
  if (o.freteGratis) linhas.push("🚚 Frete grátis");
  if (o.cupom?.codigo) {
    linhas.push("", "🎟️ CUPOM: " + o.cupom.codigo);
    linhas.push("👉 Usa o cupom " + o.cupom.codigo + " na hora de pagar pra garantir o desconto"
      + (o.cupom.descricao ? " (" + o.cupom.descricao + ")" : "")
      + (o.cupom.validade ? " — válido até " + o.cupom.validade : "") + ".");
  } else if (o.cupom?.descricao) linhas.push("🎟️ " + o.cupom.descricao);
  linhas.push("", "👉 Link na bio ou direto aqui:", o.link, "",
    "#promocao #ofertas #desconto #achadinhos #dropdeofertas #publi");
  return linhas.join("\n");
}

async function copiarLegendaInsta(o) {
  const texto = textoInsta(o);
  try { await navigator.clipboard.writeText(texto); }
  catch {
    const ta = document.createElement("textarea");
    ta.value = texto; document.body.appendChild(ta); ta.select();
    document.execCommand("copy"); ta.remove();
  }
  toast("Legenda do Instagram copiada! Cola no post (a foto tu copia no botão Copiar foto).");
}

async function copiarTexto(o) {
  const texto = textoWhats(o);
  try { await navigator.clipboard.writeText(texto); }
  catch {
    const ta = document.createElement("textarea");
    ta.value = texto; document.body.appendChild(ta); ta.select();
    document.execCommand("copy"); ta.remove();
  }
  toast("Legenda copiada! Cola no campo de legenda da foto (Ctrl+V).");
}

function fotoGrande(url) {
  // mlstatic: -P.webp é miniatura borrada; -F.jpg é a foto grande
  return url.replace(/-[A-Z]\.(webp|jpg|jpeg|png)(\?.*)?$/i, "-F.jpg");
}
async function baixarFotoBlob(o) {
  const grande = fotoGrande(o.imagem);
  try { return await (await fetch(grande)).blob(); }
  catch {
    try { return await (await fetch(o.imagem)).blob(); }
    catch { return await (await fetch("https://wsrv.nl/?url=" + encodeURIComponent(grande) + "&output=jpg")).blob(); }
  }
}

async function copiarFoto(o) {
  if (!o.imagem) { toast("Essa oferta não tem foto."); return; }
  try {
    const blob = await baixarFotoBlob(o);
    if (!blob.type.startsWith("image/")) throw new Error("foto inválida");
    const bmp = await createImageBitmap(blob);
    const canvas = document.createElement("canvas");
    canvas.width = bmp.width; canvas.height = bmp.height;
    canvas.getContext("2d").drawImage(bmp, 0, 0);
    const png = await new Promise((res) => canvas.toBlob(res, "image/png"));
    await navigator.clipboard.write([new ClipboardItem({ "image/png": png })]);
    toast("Foto copiada! Cola no canal (Ctrl+V), depois volta e copia a legenda.");
  } catch (e) {
    console.warn(e);
    toast("Não consegui copiar a foto. Tenta de novo ou recarrega a página (Ctrl+F5).");
  }
}


/* Mensagens prontas de divulgação pro canal (copiar legenda / imagem) */
let MENSAGENS_PRONTAS = (window.DROP_MENSAGENS_PADRAO || []).map((m) => ({ ...m }));
async function carregarMensagensProntas() {
  try {
    const salvas = window.dropCarregarConfig ? await window.dropCarregarConfig("__mensagens__") : null;
    if (Array.isArray(salvas)) {
      const base = MENSAGENS_PRONTAS.map((padrao) => {
        const editada = salvas.find((x) => x && x.id === padrao.id);
        return editada ? { ...padrao, titulo: editada.titulo || padrao.titulo, texto: editada.texto || padrao.texto,
          imagem: editada.imagem === null ? null : (editada.imagem || padrao.imagem) } : padrao;
      });
      const extras = salvas.filter((x) => x && x.id && x.titulo && x.texto && !base.some((m) => m.id === x.id))
        .map((x) => ({ id: x.id, titulo: x.titulo, texto: x.texto, imagem: x.imagem || null }));
      MENSAGENS_PRONTAS = [...base, ...extras];
    }
  } catch { /* fica o padrão */ }
}
function textoMensagemPronta(m) {
  /* A mensagem "oferta" e o template do canal: preenche com uma oferta
     real (a cafeteira Dolce Gusto se estiver na base) em vez de copiar
     os placeholders crus. */
  if (m.id !== "oferta") return m.texto;
  const exemplo = ofertas.find((o) => /dolce gusto/i.test(o.titulo || ""))
    || ofertas.find((o) => o.preco != null && o.link && o.link !== "#");
  return exemplo ? textoWhats(exemplo) : m.texto;
}
async function copiarMensagem(m) {
  try { await navigator.clipboard.writeText(textoMensagemPronta(m)); toast("Legenda copiada! Cola no canal."); }
  catch { toast("Não consegui copiar. Tenta de novo."); }
}
async function copiarImagemPromo(m) {
  try {
    const canvas = document.createElement("canvas");
    canvas.width = 1080; canvas.height = 1080;
    const ctx = canvas.getContext("2d");
    const grad = ctx.createLinearGradient(0, 0, 1080, 1080);
    grad.addColorStop(0, "#1a120b"); grad.addColorStop(1, "#3a1c05");
    ctx.fillStyle = grad; ctx.fillRect(0, 0, 1080, 1080);
    ctx.strokeStyle = "#f97316"; ctx.lineWidth = 10; ctx.strokeRect(36, 36, 1008, 1008);
    try {
      const logo = await createImageBitmap(await (await fetch("logo.jpg")).blob());
      ctx.save(); ctx.beginPath(); ctx.arc(540, 330, 170, 0, Math.PI * 2); ctx.clip();
      ctx.drawImage(logo, 370, 160, 340, 340); ctx.restore();
    } catch { /* sem logo, segue só texto */ }
    ctx.textAlign = "center";
    ctx.fillStyle = "#ffb020"; ctx.font = "900 84px Arial, sans-serif";
    ctx.fillText(m.imagem[0], 540, 640, 960);
    ctx.fillStyle = "#ffffff"; ctx.font = "700 52px Arial, sans-serif";
    ctx.fillText(m.imagem[1], 540, 730, 960);
    ctx.fillStyle = "#fdba74"; ctx.font = "700 44px Arial, sans-serif";
    ctx.fillText(m.imagem[2], 540, 810, 960);
    ctx.fillStyle = "#9ca3af"; ctx.font = "400 36px Arial, sans-serif";
    ctx.fillText("ofertas.kynoslabs.com.br", 540, 950, 960);
    const png = await new Promise((res) => canvas.toBlob(res, "image/png"));
    await navigator.clipboard.write([new ClipboardItem({ "image/png": png })]);
    toast("Imagem copiada! Cola no canal (Ctrl+V), depois volta e copia a legenda.");
  } catch { toast("Não consegui copiar a imagem. Tenta de novo."); }
}

async function desfazerEnvio(o) {
  const p = postadaPor(o.id); if (!p) return;
  try { if (p.id) await api("postagens?id=eq." + p.id, { method: "DELETE" }); } catch {}
  postagens = postagens.filter((x) => x !== p);
  toast("Envio desfeito: voltou pra fila."); render();
}
async function confirmarEnviado(o) {
  try {
    await registrar(o, "postou");
    toast("Confirmado! O produto foi pra seção de já enviados.");
    render();
  } catch (e) {
    console.warn(e);
    toast(/sessão expirada/i.test(e.message)
      ? "Sessão expirada: sai e entra de novo, depois confirma o envio outra vez."
      : "Não consegui registrar o envio: " + e.message);
  }
}


function render() {
  const cats = minhasCategorias();
  const categoriasVisiveis = [...new Set([...TODAS_CATEGORIAS, ...ofertas.map((o) => o.categoria)])]
    .filter((c) => c !== "Outros" && (!cats.length || cats.includes(c)));
  const minhaFila = ofertas.filter((o) => !cats.length || cats.includes(o.categoria));
  const feitas = minhaFila.filter((o) => postadaPor(o.id)).length;
  const lista = listaFiltrada();
  const fila = lista.filter((o) => !postadaPor(o.id));
  const siteSemCanal = listaFiltrada(true).filter((o) => !postadaPor(o.id));
  const enviadas = lista.filter((o) => postadaPor(o.id))
    .sort((a, b) => new Date(postadaPor(b.id).quando || 0) - new Date(postadaPor(a.id).quando || 0));
  const lojasVisiveis = [...new Set(minhaFila.map((o) => o.loja).filter(Boolean))];
  const responsaveisVisiveis = [...new Set(minhaFila.map((o) => o.responsavel).filter(Boolean))];
  const agrupar = filtros.agrupar && filtros.categoria === "todas";
  function secaoCards(itens, limite, modo, chaveLimite) {
    if (!itens.length) return "";
    const visiveis = itens.slice(0, limite);
    let html;
    if (agrupar) {
      const grupos = {};
      visiveis.forEach((o) => { (grupos[o.categoria || "Outros"] ||= []).push(o); });
      html = Object.entries(grupos).map(([cat, doGrupo]) => {
        const totalGrupo = itens.filter((o) => (o.categoria || "Outros") === cat).length;
        const fechado = gruposFechados.has(modo + ":" + cat);
        return `<div class="tracker-grupo">
          <button class="tracker-grupo-topo" data-grupo="${modo}:${esc(cat)}" type="button" aria-expanded="${!fechado}">
            <span>${fechado ? "▸" : "▾"} ${esc(cat)}</span><span class="secao-count">${totalGrupo}</span></button>
          ${fechado ? "" : `<div class="grid">${doGrupo.map((o) => card(o, itens.indexOf(o), modo)).join("")}</div>`}
        </div>`;
      }).join("");
    } else {
      html = `<div class="grid">${visiveis.map((o, i) => card(o, i, modo)).join("")}</div>`;
    }
    if (itens.length > limite) {
      html += `<div style="text-align:center;margin:18px 0">
        <button class="btn btn-laranja" data-mais="${chaveLimite}" type="button" style="padding:14px 28px">
          Mostrar mais ${Math.min(LOTE, itens.length - limite)} (faltam ${itens.length - limite})</button></div>`;
    }
    return html;
  }

  const card = (o, i, modo) => {
    const enviada = modo === "enviado";
    const feita = postadaPor(o.id);
    const d = desconto(o);
    const idadeH = o.criadoEm ? (Date.now() - new Date(o.criadoEm)) / 3600e3 : 0;
    const duplicada = ofertas.filter((x) => x.id !== o.id && (x.link === o.link || x.titulo === o.titulo)).length > 0;
    const alertas = [...(idadeH > 48 ? ["preço velho (" + Math.floor(idadeH / 24) + "d)"] : []),
      ...(duplicada ? ["possível duplicada"] : []), ...pendenciasDado(o)];
    return `<article class="card ${enviada ? "postada" : ""}" draggable="${modo === "fila"}" data-arrastar="${esc(o.id)}" style="animation-delay:${Math.min(i, 8) * 0.05}s">
      ${enviada ? `<span class="postada-badge">Enviada por ${esc(feita.quem)}</span>` : `<span class="ordem-badge" title="Ordem na fila">nº ${i + 1}</span>`}
      ${d ? `<span class="badge-off">-${d}%</span>` : ""}
      <div class="card-img">${o.imagem ? `<img src="${esc(o.imagem)}" alt="" loading="lazy">` : ""}</div>
      <div class="card-body">
        <span class="loja-badge tracker-chip">${esc(o.categoria)}</span>
        <span class="tracker-meta">${o.loja ? esc(LOJAS_NOME[o.loja] || o.loja) : ""}${o.responsavel ? " · " + esc(o.responsavel) : ""}${modo === "site" && o.origem ? " · " + esc(o.origem) : ""}</span>
        <span class="tracker-chip-linha"><span class="tracker-score" title="Score nata: desconto + frescor">nata ${scoreNata(o)}</span>${modo === "site" ? '<span class="tracker-aviso">No site · conferir no canal</span>' : ""}${alertas.length ? `<span class="tracker-alerta">${esc(alertas.join(" · "))}</span>` : ""}</span>
        ${enviada && feita ? `<span class="tracker-historico">${esc(feita.quem || "")} · ${esc(feita.canal || "whatsapp")} · ${feita.quando ? new Date(feita.quando).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : ""}</span>` : ""}
        <h3 title="${esc(limparTitulo(o.titulo))}">${esc(limparTitulo(o.titulo))}</h3>
        <div class="preco-antigo tracker-slot-antigo">${o.precoAntigo > o.preco ? `De: <s>${moeda(o.precoAntigo)}</s>` : ""}</div>
        <div class="preco tracker-slot-preco">${o.preco != null ? `<small>R$</small> ${moeda(o.preco).replace("R$", "").trim()}` : "Preço a conferir"}</div>
        <div class="tracker-slot-cupom">${o.cupom?.codigo ? `<span class="cupom-card">${icon("ticket")} Cupom ${esc(o.cupom.codigo)}</span>` : ""}</div>
        <label class="gancho-campo">Gancho da mensagem<textarea data-gancho="${esc(o.id)}" rows="2" title="Gancho inteiro, editável">${esc((() => { try { return JSON.parse(localStorage.getItem("drop:ganchos-oferta")||"{}")[o.id] || ganchoDe(o) || ""; } catch { return ganchoDe(o) || ""; } })())}</textarea></label>
        <div class="card-acoes">
          <button class="btn btn-laranja" data-foto="${esc(o.id)}" type="button">${icon("copy")} Copiar foto</button>
          <button class="btn-sec" data-legenda="${esc(o.id)}" type="button">${icon("copy")} Copiar legenda</button>
          <button class="btn-sec" data-insta="${esc(o.id)}" type="button">${icon("copy")} Legenda Insta</button>
          ${enviada ? `<button class="btn-sec" data-desfazer="${esc(o.id)}" type="button">Desfazer envio</button>` : `<button class="btn btn-whats" data-confirmar="${esc(o.id)}" type="button">${icon("check")} Confirmado, já enviei</button>`}
          <a class="btn-sec" href="${esc(o.link)}" target="_blank" rel="noopener sponsored">Ver na loja</a>
        </div>
        <details class="tracker-preview"><summary>Preview da mensagem</summary>
          <strong>WhatsApp/Telegram</strong><pre>${esc(textoWhats(o))}</pre>
          <strong>Instagram</strong><pre>${esc(textoInsta(o))}</pre></details>
      </div>
    </article>`;
  };

  const secaoTracker = (id, icone, titulo, conta, conteudo, descricao = "") => {
    const fechada = secoesFechadas.has(id);
    return `<section class="tracker-secao" id="sec-${id}">
      <button class="tracker-secao-topo" data-secao="${id}" type="button" aria-expanded="${!fechada}">
        <span>${icon(icone)} ${titulo}</span>
        <span class="tracker-secao-meta">${conta !== null ? `<span class="secao-count">${conta}</span>` : ""}<span aria-hidden="true">${fechada ? "▸" : "▾"}</span></span>
      </button>
      ${fechada ? "" : `<div class="tracker-secao-corpo">${descricao ? `<p class="tracker-secao-desc">${descricao}</p>` : ""}${conteudo}</div>`}
    </section>`;
  };

  const titulosSecao = { fila: "Fila", site: "No site, sem canal", enviados: "Enviados", mensagens: "Mensagens" };
  const porCategoria = {}; minhaFila.forEach((o) => { const c = o.categoria || "Outros";
    porCategoria[c] = porCategoria[c] || { total: 0, feitas: 0 }; porCategoria[c].total++;
    if (postadaPor(o.id)) porCategoria[c].feitas++; });
  const porPessoa = {}; postagens.filter((p) => p.acao === "postou").forEach((p) => { porPessoa[p.quem] = (porPessoa[p.quem] || 0) + 1; });
  const itemNav = (id, icone, nome, conta) => `<button type="button" data-ir="${id}" class="tracker-side-item ${secaoAtual === id ? "ativa" : ""}" aria-current="${secaoAtual === id}">${icon(icone)}<span>${nome}</span>${conta !== null ? `<b>${conta}</b>` : ""}</button>`;
  app.innerHTML = `
    <header class="topbar"><div class="wrap topbar-in">
      <a class="brand" href="index.html"><img src="logo.jpg?v=20261224-polimento36" alt="" width="52" height="52">
        <span class="brand-txt"><strong>Drop de Ofertas</strong><small>TRACKER DA EQUIPE</small></span></a>
      <div style="flex:1"></div>
      <span style="font-weight:800">${esc(perfil.nome)}</span>
      <button class="chip-filtro" id="sair" type="button">Sair</button>
    </div></header>

    <div class="tracker-shell ${navRecolhida ? "nav-recolhida" : ""} densidade-${densidade}">
    <aside class="tracker-side" aria-label="Área da equipe">
      <button type="button" class="tracker-side-item tracker-side-toggle" id="nav-toggle" aria-label="Recolher ou abrir menu">${icon("menu")}<span>Menu</span></button>
      ${itemNav("fila", "flame", "Fila", fila.length)}
      ${itemNav("site", "tag", "No site sem canal", siteSemCanal.length)}
      ${itemNav("enviados", "check", "Enviados", enviadas.length)}
      ${itemNav("mensagens", "chat", "Mensagens", MENSAGENS_PRONTAS.length)}
      <button type="button" class="tracker-side-item" id="nav-cadastro">${icon("sparkles")}<span>Colar oferta nova</span></button>
      <button type="button" class="tracker-side-item" id="nav-missao">${icon("star")}<span>Categorias / missão</span><b>${cats.length || "todas"}</b></button>
      <button type="button" class="tracker-side-item" id="nav-busca">${icon("search")}<span>Busca / filtros</span></button>
      <div class="tracker-side-config">
        <button type="button" class="chip-filtro" id="toggle-foco">${modoFoco ? "Sair do foco" : "Modo postagem focado"}</button>
        <button type="button" class="chip-filtro" id="toggle-densidade">${densidade === "cards" ? "Ver em lista" : "Ver em cards"}</button>
        <p class="tracker-atalhos">Atalhos no foco: F foto · L legenda · C confirmar · N próximo</p>
        <p class="tracker-progresso-mini">${Object.entries(porCategoria).map(([c, v]) => esc(c) + " " + v.feitas + "/" + v.total).join(" · ")}</p>
        <p class="tracker-progresso-mini">${Object.entries(porPessoa).map(([n, v]) => esc(n) + ": " + v + " envios").join(" · ")}</p>
      </div>
    </aside>
    <main class="tracker-main">
      <section class="missao missao-compacta">
        <div style="flex:1;min-width:220px">
          <h2>Tua missão: ${cats.length ? esc(cats.join(" · ")) : "todas as categorias"}</h2>
          <div class="progresso"><div style="width:${minhaFila.length ? Math.round(feitas / minhaFila.length * 100) : 0}%"></div></div>
          <p>${feitas} de ${minhaFila.length} enviadas · ${fila.length} na fila</p>
        </div>
      </section>
      <nav class="tracker-nav" aria-label="Seções do tracker">
        <button type="button" data-ir="fila" class="${secaoAtual==="fila"?"ativa":""}" aria-current="${secaoAtual==="fila"}">Fila <b>${fila.length}</b></button>
        <button type="button" data-ir="site" class="${secaoAtual==="site"?"ativa":""}" aria-current="${secaoAtual==="site"}">No site, sem canal <b>${siteSemCanal.length}</b></button>
        <button type="button" data-ir="enviados" class="${secaoAtual==="enviados"?"ativa":""}" aria-current="${secaoAtual==="enviados"}">Enviados <b>${enviadas.length}</b></button>
        <button type="button" data-ir="mensagens" class="${secaoAtual==="mensagens"?"ativa":""}" aria-current="${secaoAtual==="mensagens"}">Mensagens <b>${MENSAGENS_PRONTAS.length}</b></button>
      </nav>

      <section class="toolbar" style="margin-top:16px">
        <div class="filtros" style="width:100%">
          <input class="busca-tracker" id="busca" placeholder="Buscar oferta..." value="${esc(filtros.busca)}">
          <button class="chip-filtro" id="toggle-filtros" type="button" aria-expanded="${filtrosAbertos}">${icon("filter")} Filtros</button>
          <span class="filtros-extra" ${filtrosAbertos ? "" : "hidden"}>
          <button class="chip-filtro ${filtros.categoria === "todas" ? "ativo" : ""}" data-cat="todas" type="button">Todas</button>
          ${categoriasVisiveis.map((c) => `<button class="chip-filtro ${filtros.categoria === c ? "ativo" : ""}" data-cat="${esc(c)}" type="button">${esc(c)}</button>`).join("")}
          <select id="periodo">
            ${[["tudo","Qualquer época"],["3h","Últimas 3h"],["5h","Últimas 5h"],["1d","Último dia"],["1s","Última semana"]]
              .map(([v, r]) => `<option value="${v}" ${filtros.periodo === v ? "selected" : ""}>${r}</option>`).join("")}
          </select>
          <select id="loja" aria-label="Loja">
            <option value="todas" ${filtros.loja === "todas" ? "selected" : ""}>Todas as lojas</option>
            ${lojasVisiveis.map((l) => `<option value="${esc(l)}" ${filtros.loja === l ? "selected" : ""}>${esc(LOJAS_NOME[l] || l)}</option>`).join("")}
          </select>
          <select id="responsavel" aria-label="Responsável">
            <option value="todos" ${filtros.responsavel === "todos" ? "selected" : ""}>Toda a equipe</option>
            ${responsaveisVisiveis.map((r) => `<option value="${esc(r)}" ${filtros.responsavel === r ? "selected" : ""}>${esc(r)}</option>`).join("")}
          </select>
          <button class="chip-filtro ${filtros.agrupar ? "ativo" : ""}" id="agrupar" type="button">Agrupar por categoria</button>
          <select id="ordem">
            ${[["fila","Ordem da fila"],["nata","Prioridade nata"],["menor","Menor preço"],["maior","Maior preço"],["desconto","Maior desconto"]]
              .map(([v, r]) => `<option value="${v}" ${filtros.ordem === v ? "selected" : ""}>${r}</option>`).join("")}
          </select>
          </span>
        </div>
      </section>

      <h1 class="tracker-titulo-secao">${titulosSecao[secaoAtual] || "Tracker"}</h1>
      ${modoFoco && fila.length ? (() => { const o = fila[Math.min(focoIdx, fila.length - 1)];
        return `<section class="tracker-foco"><p class="tracker-foco-pos">Item ${Math.min(focoIdx, fila.length - 1) + 1} de ${fila.length} · nata ${scoreNata(o)}</p>
          <div class="grid grid-foco">${card(o, Math.min(focoIdx, fila.length - 1), "fila")}</div>
          <div class="tracker-foco-nav"><button class="chip-filtro" id="foco-ant" type="button">Anterior</button>
          <button class="chip-filtro" id="foco-prox" type="button">Próximo</button></div></section>`; })()
      : secaoAtual === "fila" ? secaoTracker("fila", "flame", "Na fila pra enviar", fila.length,
        fila.length ? secaoCards(fila, limiteFila, "fila", "fila")
          : `<div class="vazio vazio-compacto"><strong>Fila zerada</strong><br>Nada esperando envio nessa missão. Boa!</div>`,
        "Ordem da fila (arrasta o card pra reordenar) ou score nata pelo filtro de ordem.")
      : secaoAtual === "site" ? secaoTracker("site", "tag", "No site, ainda não no canal", siteSemCanal.length,
        siteSemCanal.length ? secaoCards(siteSemCanal, limiteSite, "site", "site")
          : `<div class="vazio vazio-compacto"><strong>Tudo que está no site já tem envio registrado</strong></div>`,
        postagensOk ? "Controle geral: confere no canal antes de postar pra não repetir."
          : "Não consegui ler os registros de envio agora: lista a conferir.")
      : secaoAtual === "enviados" ? secaoTracker("enviados", "check", "Já enviados", enviadas.length,
        enviadas.length ? secaoCards(enviadas, limiteEnviadas, "enviado", "enviadas")
          : `<div class="vazio vazio-compacto"><strong>Nada enviado ainda</strong></div>`,
        "Histórico: quem enviou, canal e quando. Dá pra desfazer.")
      : secaoTracker("mensagens", "chat", "Mensagens prontas pro canal", MENSAGENS_PRONTAS.length, `
        <div class="grid">
          ${MENSAGENS_PRONTAS.map((m) => `<article class="card msg-card"><div class="card-body">
            <strong>${esc(m.titulo)}</strong>
            <pre class="msg-texto">${esc(textoMensagemPronta(m))}</pre>
            <div class="msg-acoes">
              ${m.imagem ? `<button class="chip-filtro" data-msg-foto="${m.id}" type="button">Copiar imagem</button>` : ""}
              <button class="chip-filtro" data-msg-texto="${m.id}" type="button">Copiar legenda</button>
            </div></div></article>`).join("")}
        </div>`)}
    </main></div>`;

  document.querySelector("#sair").onclick = sair;
  document.querySelectorAll("[data-secao]").forEach((b) => b.onclick = () => {
    secaoAtual=b.dataset.secao; secoesFechadas.has(b.dataset.secao) ? secoesFechadas.delete(b.dataset.secao) : secoesFechadas.add(b.dataset.secao);
    try { localStorage.setItem("drop:tracker-secoes", JSON.stringify([...secoesFechadas])); } catch {}
    render();
  });
  document.querySelectorAll("[data-ir]").forEach((b) => b.onclick = () => {
    secaoAtual=b.dataset.ir; if (b.dataset.ir !== "fila") modoFoco = false; secoesFechadas.delete(b.dataset.ir);
    try { localStorage.setItem("drop:tracker-secoes", JSON.stringify([...secoesFechadas])); } catch {}
    render();
    document.querySelector("#sec-" + b.dataset.ir)?.scrollIntoView({ behavior: "smooth", block: "start" });
  });
  const resetarLotes = () => { limiteFila = LOTE; limiteEnviadas = LOTE; limiteSite = LOTE; };
  document.querySelector("#busca").oninput = (e) => {
    filtros.busca = e.target.value; resetarLotes(); render();
    const b = document.querySelector("#busca"); b.focus();
    b.setSelectionRange(b.value.length, b.value.length);
  };
  document.querySelectorAll("[data-cat]").forEach((b) => b.onclick = () => { filtros.categoria = b.dataset.cat; resetarLotes(); render(); });
  document.querySelector("#periodo").onchange = (e) => { filtros.periodo = e.target.value; resetarLotes(); render(); };
  document.querySelector("#ordem").onchange = (e) => { filtros.ordem = e.target.value; resetarLotes(); render(); };
  document.querySelector("#loja").onchange = (e) => { filtros.loja = e.target.value; resetarLotes(); render(); };
  document.querySelector("#responsavel").onchange = (e) => { filtros.responsavel = e.target.value; resetarLotes(); render(); };
  document.querySelector("#toggle-filtros").onclick = () => { filtrosAbertos = !filtrosAbertos; render(); };
  document.querySelector("#agrupar").onclick = () => { filtros.agrupar = !filtros.agrupar; render(); };
  document.querySelectorAll("[data-grupo]").forEach((b) => b.onclick = () => {
    gruposFechados.has(b.dataset.grupo) ? gruposFechados.delete(b.dataset.grupo) : gruposFechados.add(b.dataset.grupo);
    render();
  });
  document.querySelectorAll("[data-mais]").forEach((b) => b.onclick = () => {
    if (b.dataset.mais === "fila") limiteFila += LOTE; else if (b.dataset.mais === "site") limiteSite += LOTE; else limiteEnviadas += LOTE;
    render();
  });
  document.querySelectorAll("[data-msg-texto]").forEach((b) => b.onclick = () => copiarMensagem(MENSAGENS_PRONTAS.find((m) => m.id === b.dataset.msgTexto)));
  document.querySelectorAll("[data-msg-foto]").forEach((b) => b.onclick = () => copiarImagemPromo(MENSAGENS_PRONTAS.find((m) => m.id === b.dataset.msgFoto)));
  document.querySelectorAll("[data-foto]").forEach((b) => b.onclick = () => copiarFoto(ofertas.find((o) => o.id === b.dataset.foto)));
  document.querySelectorAll("[data-legenda]").forEach((b) => b.onclick = () => copiarTexto(ofertas.find((o) => o.id === b.dataset.legenda)));
  document.querySelectorAll("[data-insta]").forEach((b) => b.onclick = () => copiarLegendaInsta(ofertas.find((o) => o.id === b.dataset.insta)));
  document.querySelectorAll("[data-confirmar]").forEach((b) => b.onclick = () => confirmarEnviado(ofertas.find((o) => o.id === b.dataset.confirmar)));
  document.querySelectorAll("[data-desfazer]").forEach((b) => b.onclick = () => desfazerEnvio(ofertas.find((o) => o.id === b.dataset.desfazer)));
  const navToggle = document.querySelector("#nav-toggle");
  if (navToggle) navToggle.onclick = () => { navRecolhida = !navRecolhida;
    localStorage.setItem("drop:tracker-nav", navRecolhida ? "recolhida" : "aberta"); render(); };
  const irCadastro = document.querySelector("#nav-cadastro");
  if (irCadastro) irCadastro.onclick = () => document.querySelector("#quick-add")?.scrollIntoView({ behavior: "smooth" });
  const irMissao = document.querySelector("#nav-missao");
  if (irMissao) irMissao.onclick = () => document.querySelector(".missao")?.scrollIntoView({ behavior: "smooth" });
  const irBusca = document.querySelector("#nav-busca");
  if (irBusca) irBusca.onclick = () => { filtrosAbertos = true; render();
    document.querySelector("#busca")?.focus(); };
  const tFoco = document.querySelector("#toggle-foco");
  if (tFoco) tFoco.onclick = () => { modoFoco = !modoFoco; focoIdx = 0; secaoAtual = "fila"; render(); };
  const tDens = document.querySelector("#toggle-densidade");
  if (tDens) tDens.onclick = () => { densidade = densidade === "cards" ? "lista" : "cards";
    localStorage.setItem("drop:tracker-densidade", densidade); render(); };
  const fAnt = document.querySelector("#foco-ant"), fProx = document.querySelector("#foco-prox");
  if (fAnt) fAnt.onclick = () => { focoIdx = Math.max(0, focoIdx - 1); render(); };
  if (fProx) fProx.onclick = () => { focoIdx = Math.min(fila.length - 1, focoIdx + 1); render(); };
  document.querySelectorAll("[data-arrastar]").forEach((el) => {
    el.addEventListener("dragstart", (e) => e.dataTransfer.setData("text/plain", el.dataset.arrastar));
    el.addEventListener("dragover", (e) => e.preventDefault());
    el.addEventListener("drop", (e) => { e.preventDefault();
      const arrastado = e.dataTransfer.getData("text/plain"), alvo = el.dataset.arrastar;
      if (!arrastado || arrastado === alvo) return;
      const ids = fila.map((o) => String(o.id));
      ids.splice(ids.indexOf(String(arrastado)), 1);
      ids.splice(ids.indexOf(String(alvo)), 0, String(arrastado));
      localStorage.setItem("drop:tracker-ordem", JSON.stringify(ids)); render(); });
  });
}

iniciar();

document.addEventListener("input", (e) => {
  const inp = e.target.closest?.("[data-gancho]"); if (!inp) return;
  try { const m = JSON.parse(localStorage.getItem("drop:ganchos-oferta") || "{}");
    if (inp.value.trim()) m[inp.dataset.gancho] = inp.value.trim(); else delete m[inp.dataset.gancho];
    localStorage.setItem("drop:ganchos-oferta", JSON.stringify(m)); } catch {}
});
carregarGanchos();
