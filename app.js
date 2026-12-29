/* Drop de Ofertas — motor da vitrine
   Pra adicionar uma loja nova: registre em LOJAS (ou em "lojas" no ofertas.json)
   e cadastre ofertas com "loja": "chave-da-loja". Nada mais precisa mudar:
   filtros, badges e botões se adaptam sozinhos. */

const CANAL = "https://whatsapp.com/channel/0029VbEeo31HFxP5Xkc46K26";
/* Hero de Natal = carrossel da home (restaurado 24/12 a pedido do
   Cristian: estetica natalina de volta). Com ele ligado, a faixa
   compacta de aviso fica escondida pra nao duplicar. */
const MOSTRAR_CARROSSEL = true;
const FAIXA_AVISO = {
  icone: "home", texto: "Novidade: Monte sua casa cômodo por cômodo",
  href: "monte.html",
};
const VERSAO = window.DROP_VERSAO || "20261225-polimento91";
const urlV = window.dropUrl || ((href) => href);
/* Feed limpo: card abre a pagina do produto; loja so la dentro */
const urlProduto = (o) => window.dropUrlProduto ? window.dropUrlProduto(o) : "produto.html?id=" + encodeURIComponent(o.id); /* polimento53: endereco curto legivel */

const LOJAS_PADRAO = {
  mercadolivre: { nome: "Mercado Livre", classe: "mercadolivre", sigla: "ML" },
  amazon: { nome: "Amazon", classe: "amazon", sigla: "AM" },
  shopee: { nome: "Shopee", classe: "shopee", sigla: "SH" },
  magalu: { nome: "Magalu", classe: "magalu", sigla: "MG" },
  kabum: { nome: "KaBuM", classe: "kabum", sigla: "K!" },
  pichau: { nome: "Pichau", classe: "pichau", sigla: "PC" },
  terabyte: { nome: "TerabyteShop", classe: "terabyte", sigla: "TB" },
  temu: { nome: "Temu", classe: "temu", sigla: "TM" },
  shein: { nome: "SHEIN", classe: "shein", sigla: "SN" },
};

let CATEGORIAS_BASE = [...(window.DROP_CATEGORIAS_BASE || ["Monitores", "Periféricos", "Áudio", "PC Gamer", "Informática", "Celulares", "Games", "Casa Tech", "Casa", "Ferramentas", "Roupas", "Beleza", "Esporte", "Mobilidade", "Brinquedos", "Outros"])];
/* Classificacao unica em supabase-config.js (dropClassificarCategoria):
   regra forte do titulo vence categoria gravada errada. */
function inferirCategoria(titulo, atual) {
  return window.dropClassificarCategoria ? window.dropClassificarCategoria(titulo, atual) : (atual || "Outros");
}
/* P0 polimento48: nao redeclarar ICONE_CATEGORIA (ja existe em icons.js;
   a redeclaracao era SyntaxError e matava a home inteira) */
const ICONE_CATEGORIA_HOME = { "Monitores": "monitor", "Periféricos": "keyboard", "Áudio": "headphones", "PC Gamer": "bolt", "Informática": "monitor", "Celulares": "phone", "Games": "gamepad", "Casa Tech": "sparkles", "Casa": "sofa", "Ferramentas": "tag", "Roupas": "shirt", "Beleza": "sparkles", "Esporte": "dumbbell", "Mobilidade": "bike", "Brinquedos": "blocks", "Outros": "bag" };

const FAIXAS_PRECO = [
  { rotulo: "Até R$ 100", min: null, max: 100 },
  { rotulo: "R$ 100 a R$ 300", min: 100, max: 300 },
  { rotulo: "R$ 300 a R$ 700", min: 300, max: 700 },
  { rotulo: "R$ 700 a R$ 1.500", min: 700, max: 1500 },
  { rotulo: "Acima de R$ 1.500", min: 1500, max: null },
];

/* estado dos filtros (combináveis: E entre grupos, OU dentro do grupo) */
const estado = {
  busca: "",
  categorias: new Set(),
  lojas: new Set(),
  atributos: {},          // { polegadas: Set(["24","27"]), marca: Set(["LG"]) }
  precoMin: null,
  precoMax: null,
  descontoMin: 0,
  freteGratis: false,
  comCupom: false,
  soFavoritos: false,
  soPendentes: false,
  periodoHoras: null,
  validadeFiltro: "",
  mostrarInvalidas: false,
  ordenar: "relevancia",
  modoBusca: false,
  categoriaInvalida: "",
};

let LOJAS = { ...LOJAS_PADRAO };
let ofertas = [];
let cupons = [];
/* polimento50: fluxo/historico. ofertasCarregadas separa "carregando"
   de "vazio" (favoritos sem flash); historicoPronto so depois da
   primeira renderizacao (antes disso replace, nunca push). */
let ofertasCarregadas = false;
let dadosFalharam = false;
let historicoPronto = false;
let aplicandoHistorico = false;
let avisoPrecoFaixa = "";

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const lerLS = (k) => { try { return JSON.parse(localStorage.getItem(k) || "[]"); } catch { return []; } };
/* Fonte unica dos favoritos: ids unicos, mesma conta do selo em
   todas as paginas (header-footer expoe a mesma regra). */
const favoritos = () => [...new Set((Array.isArray(lerLS("drop:favoritos")) ? lerLS("drop:favoritos") : []).map(String).filter(Boolean))];
const postadas = () => lerLS("drop:postadas");

function moeda(v) {
  if (v === null || v === undefined || v === "") return "";
  return window.dropMoeda ? window.dropMoeda(v) : "R$ " + Number(v).toFixed(2).replace(".",",");
}
function desconto(o) {
  if (!o.precoAntigo || !o.preco || o.precoAntigo <= o.preco) return 0;
  return Math.round((1 - o.preco / o.precoAntigo) * 100);
}
/* Credibilidade do desconto (polimento39): desconto de 65%+ costuma
   ser preco de lista inflado do vendedor. Nao apaga nem inventa preco:
   sai dos destaques (dia/Natal/ate R$50/achadinhos) e ganha selo
   "preco a conferir" ate a equipe conferir na loja. Preco suspeito
   sem desconto (organizador de cabos caro) segue a mesma regra. */
const TETO_DESCONTO_DESTAQUE = 65;
function precoAConferir(o) {
  if (o.conferirPreco || o.revisao) return true;
  if (desconto(o) >= TETO_DESCONTO_DESTAQUE) return true;
  if (/organizador de cabos/i.test(o.titulo || "") && o.preco > 150) return true;
  return false;
}
/* polimento49: desconto afirmado (card, ordem, filtro, texto) so do
   preco antigo confiavel. A conferir: sem %OFF/economia, com selo. */
const descontoConfiavel = (o) => precoAConferir(o) ? 0 : desconto(o);
const destaqueCredivel = (o) => descontoConfiavel(o) > 0;
const seloConferirHTML = (o) => precoAConferir(o) ? `<span class="selo-dado selo-conferir" title="Preço antigo não confirmado: confira o preço na loja">preço a conferir</span>` : "";
function seloTamanho(o) {
  if (!["Roupas", "Esporte"].includes(o.categoria)) return "";
  const m = String(o.titulo || "").trim().match(/\s(PP|P|M|G|GG|XG|3[4-9]|4[0-5])$/i);
  return m ? m[1].toUpperCase() : "";
}
const ehExpansao = (o) => /expans[aã]o/i.test(o.titulo || "") && /jogo|tabuleiro|heroquest/i.test(o.titulo || "");
function selosDadosHTML(o) {
  const tam = seloTamanho(o);
  return [
    tam ? `<span class="selo-dado selo-tamanho">Tamanho ${esc(tam)}</span>` : "",
    ehExpansao(o) ? `<span class="selo-dado selo-expansao">Expansão: precisa do jogo base</span>` : "",
    seloConferirHTML(o),
  ].join("");
}

/* Cupom aplicavel de verdade: cupom colado na oferta OU cupom ativo
   da mesma loja (fonte unica cuponsAtivos). Selo e filtro leem daqui. */
function cupomAplicavel(o){
  /* polimento114: so sugere cupom que o item realmente pode usar:
     validade viva, compra minima alcancada pelo preco e categoria
     elegivel quando a loja informou. Sem dado, nao inventa. */
  const numero=(v)=>{const n=Number(String(v??"").replace(/[^\d,.-]/g,"").replace(".","").replace(",","."));return Number.isFinite(n)&&n>0?n:null};
  const valido=(c)=>{
    if(!c||!(c.codigo||c.link||c.linkAtivar)||c.status==="expirado"||c.ativo===false)return false;
    if(!c.validade||!(new Date(c.validade)>=new Date()))return false; /* 116: sem validade real nao chama de aplicavel */
    const minimo=numero(c.minimo||c.compraMinima||c.valorMinimo);
    if(minimo&&!(o.preco>=minimo))return false;
    const cat=String(c.categoria||c.categorias||"").trim();
    if(cat&&!/todas|geral|qualquer/i.test(cat)&&o.categoria&&
       cat.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"")!==String(o.categoria).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,""))return false;
    return true;
  };
  if(valido(o.cupom))return o.cupom;
  try{return cuponsAtivosTodos().find(c=>c.loja===o.loja&&valido(c))||null}catch{return null}
}
function seloCupomHTML(o){return o.cupom?.codigo?`<span class="selo-cupom-loja" title="Copie o código na seção de cupons">Cupom disponível</span>`:""}
/* polimento133: selo "Baixou de preço" — regra em queda-preco.js,
   só queda real conhecida; sem histórico/colunas, nada aparece. */
function seloQuedaHTML(o) {
  const q = window.DropQueda?.quedaDePreco(o);
  if (!q) return "";
  return `<div class="selo-queda">${icon("trending-down")}<span><strong>Baixou de preço</strong> · caiu de ${moeda(q.de)} pra ${moeda(q.para)} · ${esc(window.DropQueda.quandoTexto(q))}</span></div>`;
}
function pillQuedaHTML(o) {
  return window.DropQueda?.quedaDePreco(o)
    ? `<span class="pill-queda">${icon("trending-down")} Baixou de preço</span>` : "";
}
/* Numeracao do dia: ordem estavel por maior desconto (ofertas do dia = 1..4).
   Busca aceita "12", "nº 12" ou "#12". */
function numerarOfertas() {
  [...ofertas].filter((o) => ofertaAtiva(o) && o.preco !== null)
    .sort((a, b) => descontoConfiavel(b) - descontoConfiavel(a) || (a.preco ?? 1e12) - (b.preco ?? 1e12) || String(a.id).localeCompare(String(b.id)))
    .forEach((o, i) => { o.numero = i + 1; });
}
function numeroBuscado() {
  const m = semAcento(estado.busca).trim().match(/^(?:n[oº°.]?\s*|#\s*)?(\d{1,3})$/);
  return m ? Number(m[1]) : null;
}
function conferidoHoje(o) {
  if (!o.ultimaVerificacao) return false;
  const d = new Date(o.ultimaVerificacao); if (!Number.isFinite(d.getTime())) return false;
  const hoje = new Date();
  return d.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }) === hoje.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
}
function menorPrecoJaVisto(o) {
  const pts = (o.historicoPreco || []).map((h) => Number(h?.preco ?? h?.valor)).filter((v) => v > 0);
  if (pts.length < 2 || o.preco == null) return null;
  const min = Math.min(...pts);
  return o.preco <= min ? min : null;
}

/* ---------- validade / urgencia ----------
   Campo no ofertas.json: "validade": "2026-12-24T23:59:00-03:00" (ISO).
   Tambem aceita expiraEm/expira_em. Sem o campo = sem prazo, nada muda.
   Expirada some da vitrine/categorias sozinha; contagem atualiza ao vivo. */
function validadeMs(o) {
  if (!o?.validade) return null;
  const t = new Date(o.validade).getTime();
  return Number.isFinite(t) ? t : null;
}
function expiradaPorValidade(o, agora = Date.now()) {
  const t = validadeMs(o);
  return t !== null && t <= agora;
}
function ofertaAtiva(o) {
  if (o.status === "invalida" || o.status === "expirada" || expiradaPorValidade(o)) return false;
  /* promocao de verdade: se o preco subiu e alcancou/passou o preco antigo,
     acabou o desconto e a oferta sai do site (revalidacao atualiza o preco) */
  if (o.preco != null && o.precoAntigo && Number(o.preco) >= Number(o.precoAntigo)) return false;
  /* polimento107: site so com promocao de verdade (diferenca de preco
     real). Sem preco antigo maior, nao e promocao e nao entra na
     vitrine; a revalidacao automatica (6h) marca expirada quando o
     preco conferido alcanca o antigo. Dado nao e apagado. */
  if (!(Number(o.preco) > 0 && Number(o.precoAntigo) > Number(o.preco))) return false;
  return true;
}
function textoContagem(o, agora = Date.now()) {
  const t = validadeMs(o);
  if (t === null) return "";
  const ms = t - agora;
  if (ms <= 0) return "oferta encerrada";
  const minTotal = Math.floor(ms / 60000);
  if (minTotal < 1) return "termina em menos de 1 min";
  if (minTotal < 60) return `termina em ${minTotal} min`;
  const h = Math.floor(minTotal / 60), min = minTotal % 60;
  if (h < 48) return `termina em ${h}h${min ? " " + String(min).padStart(2, "0") + "min" : ""}`;
  const d = new Date(t);
  return "válido até " + d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })
    + " às " + d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}
function classeUrgencia(o, agora = Date.now()) {
  const t = validadeMs(o);
  if (t === null) return "";
  const h = (t - agora) / 3600000;
  if (h <= 0) return " encerrada";
  if (h < 12) return " urgente";
  if (h < 24) return " acaba-hoje";
  return "";
}
function seloValidadeHTML(o, classeBase = "validade-card") {
  if (validadeMs(o) === null) return "";
  return `<div class="${classeBase}${classeUrgencia(o)}" data-validade="${esc(o.validade)}">${icon("clock")} <span data-contagem>${esc(textoContagem(o))}</span></div>`;
}
/* atualiza as contagens na tela a cada 30s; se algo expirar, re-renderiza
   pra oferta sumir dos blocos/categorias sem precisar recarregar */
let timerContagem = null;
function ligarContagens() {
  if (timerContagem) return;
  timerContagem = setInterval(() => {
    const selos = document.querySelectorAll("[data-validade]");
    if (!selos.length) return;
    let expirou = false;
    selos.forEach((el) => {
      const falsa = { validade: el.dataset.validade };
      if (expiradaPorValidade(falsa)) expirou = true;
      const alvo = el.querySelector("[data-contagem]"); if (alvo) alvo.textContent = textoContagem(falsa);
      el.className = el.className.replace(/\s*(urgente|acaba-hoje|encerrada)\b/g, "") + classeUrgencia(falsa);
    });
    if (expirou && !estado.mostrarInvalidas) render(false);
  }, 30000);
}
function lojaDe(o) {
  const chave = typeof o === "string" ? o : o.loja;
  return LOJAS[chave] || { nome: chave || "Loja", classe: chave || "", sigla: (chave || "L").slice(0, 2).toUpperCase() };
}
/* Tag da loja com logozinha desenhada (sigla + cor da marca, sem hotlink) */
function badgeLoja(o) {
  const l = lojaDe(o);
  const logo = (window.DROP_LOGOS_LOJAS || {})[l.classe];
  const sigla = esc(l.sigla || l.nome.slice(0, 2).toUpperCase());
  /* polimento114: chip sem duplicar — logo (wordmark) OU sigla+nome */
  if (logo) return `<span class="loja-badge loja-${esc(l.classe)}" title="${esc(l.nome)}"><i class="loja-logo" aria-hidden="true"><img src="${logo}" alt="" loading="lazy" decoding="async" onload="this.classList.add('ok')" onerror="this.closest('.loja-badge').textContent='${esc(l.nome)}'"></i><span class="sr-only">${esc(l.nome)}</span></span>`;
  return `<span class="loja-badge loja-${esc(l.classe)}"><i class="loja-logo" aria-hidden="true">${sigla}</i>${esc(l.nome)}</span>`;
}
function limparTitulo(t){return window.dropLimparTitulo ? window.dropLimparTitulo(t) : String(t||"Oferta").trim()||"Oferta";}
function normalizar(o) {
  return {
    id: String(o.id || Math.random().toString(36).slice(2)),
    titulo: limparTitulo(o.titulo),
    categoria: inferirCategoria(o.titulo, o.categoria),
    loja: (o.loja || "mercadolivre").toLowerCase(),
    preco: o.preco ?? null,
    precoAntigo: o.precoAntigo ?? o.preco_antigo ?? null,
    imagem: o.imagem || (Array.isArray(o.imagens) ? o.imagens[0] : "") || "",
    imagens: Array.isArray(o.imagens) ? o.imagens.filter((u) => /^https:\/\//.test(u || "")) : (o.imagem ? [o.imagem] : []),
    video: /^https:\/\/[^\s"']+\.(mp4|webm)(\?|$)/i.test(o.video || "") ? o.video : "",
    link: o.link || "#",
    obs: o.obs || "",
    marca: o.marca || (o.atributos && o.atributos.marca) || "",
    atributos: o.atributos || {},
    tags: o.tags || [],
    freteGratis: !!(o.freteGratis ?? o.frete_gratis),
    avaliacao: o.avaliacao ?? null,
    avaliacoes: o.avaliacoes ?? null,
    parcelas: o.parcelas || "",
    destaque: !!o.destaque,
    status: o.status || "valida",
    responsavel: o.responsavel || "",
    data: o.data || "",
    criadoEm: o.criadoEm || o.criado_em || "",
    grupo: o.grupo || o.modelo || "",
    cupom: o.cupom || null,
    validade: o.validade || o.expira_em || o.expiraEm || "",
    historicoPreco: o.historicoPreco || o.historico_preco || [],
    precoAnteriorConhecido: o.precoAnteriorConhecido ?? o.preco_anterior_conhecido ?? null,
    precoBaixouEm: o.precoBaixouEm ?? o.preco_baixou_em ?? null,
    ultimaVerificacao: o.ultimaVerificacao || o.ultima_verificacao || o.verificadoEm || "",
    conferirPreco: !!(o.conferirPreco || o.revisao),
    numero: null,
  };
}
function atributosDaOferta(o) {
  const attrs = { ...o.atributos };
  if (o.marca && !attrs.marca) attrs.marca = o.marca;
  return attrs;
}
function rotuloAtributo(chave, valor) {
  if (chave === "polegadas") return valor + '"';
  if (chave === "potencia") return /w$/i.test(String(valor)) ? String(valor) : valor + "W";
  if (chave === "voltagem") return /v$/i.test(String(valor)) ? String(valor) : valor + "V";
  return String(valor);
}
function nomeAtributo(chave) {
  return { polegadas: "Polegadas", marca: "Marca", resolucao: "Resolução", hz: "Taxa de atualização", armazenamento: "Armazenamento", memoria: "Memória", potencia: "Potência", voltagem: "Voltagem", capacidade: "Capacidade" }[chave]
    || chave.charAt(0).toUpperCase() + chave.slice(1);
}

/* ---------- filtragem combinada ---------- */
const semAcento = (t) => String(t||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"");
/* polimento52: endereco unico e legivel — home em "/", categoria em
   "/?cat=perifericos". Link antigo (index.html?cat=Periféricos) continua
   abrindo: lerURL aceita nome com acento/maiuscula e normaliza. */
const slugCategoria = (c) => semAcento(c).trim().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
const categoriaDoParam = (v) => {
  const alvo = slugCategoria(v);
  const conhecidas = [...CATEGORIAS_BASE, ...ofertas.map((o) => o.categoria)];
  return conhecidas.find((c) => slugCategoria(c) === alvo) || String(v || "").trim();
};
const caminhoHome = () => location.pathname.replace(/index\.html$/i, "");
/* polimento53: busca que entende gente.
   - plural: "tenis/celulares/fones" casa singular e vice-versa
     (raiz sem -oes/-es/-s, comparada por prefixo).
   - sinonimo: celular=smartphone, fone=headphone, tv=televisao,
     relogio=smartwatch, geladeira=refrigerador, pc=computador...
   - frase longa: palavra de enchimento ("quero um X barato em
     promocao pra...") nao zera; vale o termo que importa.
   - resultado parcial: frase com varias palavras devolve quem casa
     a maior parte (>= metade, min. 1 forte), marcado parecido (1);
     quem casa tudo vem primeiro (2). */
const BUSCA_ENCHIMENTO = new Set(["quero","queria","procuro","busco","achar","ache","um","uma","uns","umas","o","a","os","as","de","da","do","das","dos","em","no","na","nos","nas","pra","para","por","com","sem","que","seja","barato","barata","baratos","promocao","oferta","ofertas","desconto","melhor","melhores","bom","boa","novo","nova","original","comprar","preco","loja","site","drop","kynos","meu","minha","favor"]);
const BUSCA_SINONIMOS = {
  celular:["smartphone","iphone","galaxy"], smartphone:["celular","iphone","galaxy"],
  fone:["headphone","headset","earbud","airpods"], headphone:["fone"], headset:["fone"],
  tv:["televisao"], televisao:["tv"],
  relogio:["smartwatch","watch"], smartwatch:["relogio","watch"],
  geladeira:["refrigerador"], refrigerador:["geladeira"],
  pc:["computador","notebook"], computador:["pc","notebook"], notebook:["laptop","computador"], laptop:["notebook"],
  sofa:["estofado"], fritadeira:["fryer"], fryer:["fritadeira"],
  perfume:["fragrancia","colonia","parfum"], tenis:["calcado","corrida"], calcado:["tenis"],
  ar:["condicionado"], condicionado:["ar"], tela:["monitor","tv"], monitor:["tela"],
  jogo:["game","games"], game:["jogo","games"], roupa:["roupas","vestido","camisa","calca"],
  casa:["casa"], cozinha:["panela","cafeteira","fritadeira","fryer","jantar","facas"],
};
/* plural ambiguo (fone+s x celular+es): gera as duas raizes */
const raizesBusca = (w) => {
  const r = String(w || ""), out = new Set([r]);
  if (r.length > 4 && r.endsWith("oes")) out.add(r.slice(0, -3) + "ao");
  if (r.length > 4 && r.endsWith("es")) out.add(r.slice(0, -2));
  if (r.length > 2 && r.endsWith("s")) out.add(r.slice(0, -1));
  return [...out];
};
const raizBusca = (w) => raizesBusca(w).sort((a, b) => a.length - b.length)[0];
function termosBusca() {
  const brutos = semAcento(estado.busca).split(/[^a-z0-9]+/).filter(Boolean);
  const uteis = brutos.filter((w) => !BUSCA_ENCHIMENTO.has(w));
  return (uteis.length ? uteis : brutos).slice(0, 8);
}
function termoCasaTexto(termo, texto) {
  const palavras = texto.split(/[^a-z0-9]+/).filter(Boolean);
  const variantes = [termo, ...(BUSCA_SINONIMOS[termo] || []), ...(BUSCA_SINONIMOS[raizBusca(termo)] || [])];
  return variantes.some((v) => {
    const rvs = raizesBusca(v);
    return palavras.some((p) => p === v || raizesBusca(p).some((rp) => rvs.includes(rp))
      || rvs.some((rv) => rv.length >= 4 && p.startsWith(rv)));
  });
}
/* 2 = casa todos os termos uteis; 1 = parcial/parecido; 0 = nada */
function pontuacaoBusca(o) {
  const termos = termosBusca(); if (!termos.length) return 0;
  const alvo = semAcento(o.titulo) + " " + semAcento(o.categoria) + " " + semAcento(o.marca)
    + " " + semAcento(lojaDe(o).nome) + " " + semAcento((o.tags || []).join(" "));
  return termos.filter((t) => termoCasaTexto(t, alvo)).length;
}
function relevanciaBusca(o) {
  const nb = numeroBuscado();
  if (nb !== null) return o.numero === nb ? 2 : 0;
  const termos = termosBusca();
  if (!termos.length) return 2;
  const alvo = semAcento(o.titulo) + " " + semAcento(o.categoria) + " " + semAcento(o.marca)
    + " " + semAcento(lojaDe(o).nome) + " " + semAcento((o.tags || []).join(" "));
  const casados = termos.filter((t) => termoCasaTexto(t, alvo)).length;
  if (casados === termos.length) {
    const titulo = semAcento(o.titulo);
    /* polimento89: termo no titulo = exato (cueca no titulo nao e parecido) */
    const forte = termos.every((t) => termoCasaTexto(t, titulo)) || termos.some((t) => semAcento(o.categoria) === t);
    return forte || termos.length > 1 ? 2 : 1;
  }
  if (!casados) return 0;
  /* parcial em frase longa: boa parte dos termos, ou o termo
     principal (o produto) casando sozinho */
  if (termos.length < 3) return 0;
  if (casados >= 2 && casados / termos.length >= 0.4) return 1;
  return termoCasaTexto(termos[0], alvo) ? 1 : 0;
}
function passa(o) {
  const e = estado;
  if (e.busca && relevanciaBusca(o) === 0) return false;
  if (e.categorias.size && !e.categorias.has(o.categoria)) return false;
  if (e.lojas.size && !e.lojas.has(o.loja)) return false;
  const attrs = atributosDaOferta(o);
  for (const [chave, valores] of Object.entries(e.atributos)) {
    if (valores.size && !valores.has(String(attrs[chave] ?? ""))) return false;
  }
  if (e.precoMin !== null && (o.preco === null || o.preco < e.precoMin)) return false;
  if (e.precoMax !== null && (o.preco === null || o.preco > e.precoMax)) return false;
  if (e.descontoMin && desconto(o) < e.descontoMin) return false;
  if (e.freteGratis && !o.freteGratis) return false;
  if (e.comCupom && !cupomAplicavel(o)) return false;
  if (e.soFavoritos && !favoritos().includes(o.id)) return false;
  if (!e.mostrarInvalidas && !ofertaAtiva(o)) return false;
  if (e.validadeFiltro === "24h" && !(validadeMs(o) !== null && validadeMs(o) - Date.now() < 24 * 3600000)) return false;
  if (e.validadeFiltro === "com" && validadeMs(o) === null) return false;
  if (e.periodoHoras && o.criadoEm && (Date.now() - new Date(o.criadoEm)) > e.periodoHoras * 3600000) return false;
  return true;
}
function ordenarLista(lista) {
  const l = [...lista];
  switch (estado.ordenar) {
    case "menor-preco": return l.sort((a, b) => (a.preco ?? 1e12) - (b.preco ?? 1e12)); /* polimento132: menor preco e menor preco */
    case "maior-preco": return l.sort((a, b) => (b.preco ?? -1) - (a.preco ?? -1));
    case "maior-desconto": return l.sort((a, b) => desconto(b) - desconto(a) || (a.preco ?? 1e12) - (b.preco ?? 1e12));
    case "recentes": return l.sort((a, b) => (b.criadoEm || "").localeCompare(a.criadoEm || ""));
    default: return l.sort((a, b) => (estado.busca ? (relevanciaBusca(b) - relevanciaBusca(a)) || (pontuacaoBusca(b) - pontuacaoBusca(a)) : 0) || (b.destaque - a.destaque) || descontoConfiavel(b) - descontoConfiavel(a));
  }
}
function filtrando() {
  const e = estado;
  return !!(e.modoBusca || e.busca || e.categorias.size || e.lojas.size || e.precoMin !== null || e.precoMax !== null
    || e.descontoMin || e.freteGratis || e.comCupom || e.soFavoritos || e.soPendentes || e.periodoHoras || e.validadeFiltro || e.mostrarInvalidas
    || Object.values(e.atributos).some((s) => s.size));
}

/* ---------- comparação entre lojas / histórico / queda ---------- */
function chaveModelo(o) {
  if (o.grupo) return "g:" + String(o.grupo).toLowerCase().trim();
  const t = o.titulo.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const modelo = t.match(/\b[a-z]{1,4}\d{2,}[a-z0-9-]*\b/);
  const marca = (o.marca || "").toLowerCase();
  if (!modelo) return "";
  return "m:" + (marca || t.split(/\s+/)[0]) + ":" + modelo[0];
}
function mesmoProduto(o) {
  const chave = chaveModelo(o);
  if (!chave) return [o];
  const grupo = ofertas.filter((x) => chaveModelo(x) === chave && ofertaAtiva(x));
  return grupo.length ? grupo : [o];
}
function menorPreco30d(o) {
  const hist = (o.historicoPreco || []).filter((h) => h && (h.preco ?? h.valor) != null);
  const limite = Date.now() - 30 * 86400e3;
  const recentes = hist.filter((h) => {
    const quando = h.data || h.quando || h.em;
    return !quando || new Date(quando).getTime() >= limite;
  });
  if (!recentes.length) return null;
  return Math.min(...recentes.map((h) => Number(h.preco ?? h.valor)));
}
const precosFavoritos = () => { try { return JSON.parse(localStorage.getItem("drop:fav-precos") || "{}"); } catch { return {}; } };
function quedaFavorito(o) {
  const salvo = precosFavoritos()[o.id];
  if (salvo == null || o.preco == null || o.preco >= salvo) return 0;
  return salvo - o.preco;
}
function abrirComparacao(id) {
  const o = ofertas.find((x) => x.id === id);
  if (!o) return;
  const lista = [...mesmoProduto(o)].sort((a, b) => (a.preco ?? 1e12) - (b.preco ?? 1e12));
  let modal = document.querySelector("#modal-comparar");
  if (!modal) {
    modal = document.createElement("div");
    modal.id = "modal-comparar";
    document.body.appendChild(modal);
  }
  modal.innerHTML = `<div class="comparar-bg" data-fechar-comparar></div>
    <div class="comparar-card" role="dialog" aria-label="Comparar preços">
      <button class="link-btn comparar-fechar" data-fechar-comparar type="button">${icon("x")} Fechar</button>
      <h2>Comparar preços</h2><p class="comparar-titulo">${esc(o.titulo)}</p>
      ${lista.map((x, i) => `<div class="comparar-linha ${i === 0 ? "menor" : ""}">
        ${badgeLoja(x)}
        <span class="comparar-preco">${x.preco !== null ? moeda(x.preco) : "ver na loja"}${i === 0 && lista.length > 1 ? ' <b class="selo-menor">menor preço</b>' : ""}</span>
        <span class="comparar-extra">${x.freteGratis ? "Frete grátis" : ""}${x.parcelas ? " · " + esc(x.parcelas) : ""} ${seloConferirHTML(x)}</span>
        ${seloQuedaHTML(x)}
        <a class="btn btn-oferta" href="${esc(x.link)}" target="_blank" rel="noopener sponsored">Ir pra loja</a>
      </div>`).join("")}
      <p class="mini">Preço pode mudar na loja. #publi</p>
    </div>`;
  modal.hidden = false;
  modal.querySelectorAll("[data-fechar-comparar]").forEach((b) => b.onclick = () => { modal.hidden = true; });
}

/* ---------- cards ---------- */
function estrelas(o) {
  /* polimento53: nota so aparece com a contagem de avaliacoes;
     nota sem contagem nao afirma nada e fica escondida. */
  if (!o.avaliacao || !Number(o.avaliacoes)) return "";
  const cheias = Math.round(o.avaliacao);
  return `<div class="avaliacao">${icon("star").repeat(cheias)} <span>${String(o.avaliacao).replace(".", ",")} (${Number(o.avaliacoes).toLocaleString("pt-BR")} ${Number(o.avaliacoes) === 1 ? "avaliação" : "avaliações"})</span></div>`;
}
function precoHTML(v) {
  /* polimento52: formato unico em todo o site — "R$ 1.234,56",
     sempre com espaco e centavos (mesmo moeda() dos mini-cards). */
  if (v === null || v === undefined) return "";
  return `<span class="preco-ml">${moeda(v)}</span>`;
}
function miniGrafico(o) {
  const pts = (o.historicoPreco || []).map((h) => Number(h.preco ?? h.valor)).filter((v) => v > 0);
  if (new Set(pts).size < 2) return "";
  const min = Math.min(...pts), max = Math.max(...pts), faixa = (max - min) || 1;
  const coords = pts.map((v, i) => `${(i / (pts.length - 1)) * 96 + 2},${26 - ((v - min) / faixa) * 22}`).join(" ");
  return `<div class="mini-grafico"><svg viewBox="0 0 100 30" aria-hidden="true"><polyline points="${coords}" fill="none" stroke="#3ddc84" stroke-width="2.5" stroke-linejoin="round"/></svg><span>menor ${moeda(min)} · maior ${moeda(max)}</span></div>`;
}
/* Galeria do produto: fotos originais da loja deslizando no card (dots +
   contador), vídeo direto quando existe. 1 foto = card normal de sempre. */
function galeriaHTML(o) {
  const fotos = (o.imagens && o.imagens.length ? o.imagens : (o.imagem ? [o.imagem] : [])).slice(0, 8);
  if (!fotos.length && !o.video) return `<a class="card-img" href="${esc(urlProduto(o))}"><div class="sem-img">${icon(ICONE_CATEGORIA_HOME[o.categoria] || "bag")}</div></a>`;
  const slides = [
    ...(o.video ? [`<span class="gal-slide"><video src="${esc(o.video)}" poster="${esc(fotos[0] || "")}" muted loop playsinline preload="none"></video></span>`] : []),
    ...fotos.map((u, i) => `<span class="gal-slide"><img src="${esc(u)}" alt="${esc(o.titulo)}" loading="lazy" decoding="async" onerror="this.closest('.gal-slide').remove()"></span>`),
  ];
  const total = slides.length;
  return `<a class="card-img card-galeria" href="${esc(urlProduto(o))}" data-galeria>
    <span class="gal-trilho">${slides.join("")}</span>
    ${total > 1 ? `<span class="gal-seta gal-prev" data-gal-nav="-1" role="button" aria-label="Foto anterior">${icon("chevL")}</span><span class="gal-seta gal-next" data-gal-nav="1" role="button" aria-label="Próxima foto">${icon("chevR")}</span><span class="gal-dots">${slides.map((_, i) => `<i class="${i === 0 ? "ativo" : ""}"></i>`).join("")}</span><span class="gal-conta">1/${total}</span>` : ""}
  </a>`;
}
function termoComparar(o){
  const t=String(o.titulo||"").replace(/\s*-\s*R\$.*$/,"");
  const modelo=t.match(/\b[A-Za-z]{1,6}-?\d{2,}[A-Za-z0-9-]*\b/);
  const genericas=/^(kit|com|para|sem|novo|nova|original|preto|branco|cinza|azul|verde|rosa|grande|pequeno|masculino|feminino|unissex)$/i;
  const palavras=t.split(/\s+/).filter(p=>p.length>2&&!genericas.test(p));
  const marca=o.marca&&!genericas.test(o.marca)?o.marca:"";
  return [...new Set([palavras[0],marca,modelo?modelo[0]:palavras[1]].filter(Boolean))].join(" ");
}
function cardHTML(o, posicao) {
  const d = desconto(o); /* polimento107: diferenca real sempre na cara */
  const fav = favoritos().includes(o.id);
  /* Feed limpo: foto, titulo, preco, loja. Detalhe (cupom, parcelas,
     frete, historico, compartilhar, comparar) mora na pagina do produto. */
  return `<article class="card" data-categoria="${esc(o.categoria)}" data-oferta-id="${esc(o.id)}">
    <button class="fav-btn ${fav ? "ativo" : ""}" data-fav="${esc(o.id)}" type="button" aria-label="${fav ? "Desfavoritar" : "Favoritar"}: ${esc(o.titulo)}" title="${fav ? "Desfavoritar" : "Favoritar"}">${icon(fav ? "heart-fill" : "heart")}</button>
    ${posicao ? `<span class="selo-numero" title="Posição nesta lista">nº ${posicao}</span>` : ""}
    ${pillQuedaHTML(o)}
    ${galeriaHTML(o)}
    <div class="card-body">
      <a class="card-titulo" href="${esc(urlProduto(o))}"><h3>${esc(o.titulo)}</h3></a>
      <div class="slot-avaliacao">${estrelas(o)}</div>
      <div class="slot-antigo">${o.precoAntigo && d ? `<div class="preco-antigo"><s>${moeda(o.precoAntigo)}</s></div>` : ""}</div>
      ${o.preco !== null ? `<div class="preco-linha">${precoHTML(o.preco)}${d ? `<span class="off-ml">${d}% OFF</span>` : ""}</div>` : ""}
      ${seloQuedaHTML(o)}
      <div class="slot-validade">${seloValidadeHTML(o)}</div>
      <div class="card-rodape">
        ${badgeLoja(o)}
        ${o.status === "invalida" || o.status === "expirada" ? `<span class="loja-badge" style="background:#fee2e2;color:#991b1b">${o.status}</span>` : ""}
      </div>
      <div class="card-acoes">
        <a class="btn btn-oferta" href="${esc(urlProduto(o))}">Ver produto</a>
      </div>
    </div>
  </article>`;
}
function ligarGalerias(raiz) {
  raiz.querySelectorAll("[data-galeria]").forEach((g) => {
    if (g.dataset.ligada) return;
    g.dataset.ligada = "1";
    const trilho = g.querySelector(".gal-trilho");
    const dots = [...g.querySelectorAll(".gal-dots i")];
    const conta = g.querySelector(".gal-conta");
    let inicioX = null, moveu = false;
    g.querySelectorAll(".gal-slide img").forEach((im,i)=>{if(i>0){const p=new Image();p.src=im.src}});
    g.addEventListener("pointerdown", (e) => { inicioX = e.clientX; moveu = false; });
    g.addEventListener("pointermove", (e) => { if (inicioX !== null && Math.abs(e.clientX - inicioX) > 8) moveu = true; });
    g.addEventListener("click", (e) => {
      const seta = e.target.closest("[data-gal-nav]");
      if (seta) { e.preventDefault(); e.stopPropagation(); trilho?.scrollBy({ left: Number(seta.dataset.galNav) * trilho.clientWidth, behavior: "auto" }); return; }
      if (moveu) { e.preventDefault(); moveu = false; }
    });
    trilho?.addEventListener("scroll", () => {
      const i = Math.round(trilho.scrollLeft / Math.max(1, trilho.clientWidth));
      dots.forEach((d, j) => d.classList.toggle("ativo", j === i));
      if (conta) conta.textContent = (i + 1) + "/" + dots.length;
    }, { passive: true });
    const video = g.querySelector("video");
    if (video && "IntersectionObserver" in window) {
      new IntersectionObserver((es) => es.forEach((en) => {
        if (en.isIntersecting) video.play().catch(() => {}); else video.pause();
      }), { threshold: 0.5 }).observe(video);
    }
  });
}
/* Copiar codigo (S2): clipboard API falha sem foco/permissao e o
   catch antigo engolia o erro mostrando "copiado" igual. Agora:
   clipboard -> fallback textarea/execCommand -> manual selecionavel,
   com feedback visual persistente no botao (4s) nas duas superficies. */
async function copiarTextoSeguro(texto) {
  try { await navigator.clipboard.writeText(texto); return true; } catch {}
  try {
    const ta = document.createElement("textarea");
    ta.value = texto; ta.setAttribute("readonly", "");
    ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.appendChild(ta); ta.focus(); ta.select();
    const ok = document.execCommand("copy"); ta.remove();
    return !!ok;
  } catch { return false; }
}
let copiarCupomLigado = false;
function ligarCopiarCupom() {
  if (copiarCupomLigado) return; copiarCupomLigado = true;
  document.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-cupom],[data-cupom-banner]");
    if (!b) return;
    const codigo = b.dataset.cupom || b.dataset.cupomBanner;
    if (!b.dataset.rotuloOriginal) b.dataset.rotuloOriginal = b.innerHTML;
    clearTimeout(b._timerCopiar);
    const ok = await copiarTextoSeguro(codigo);
    b.classList.toggle("copiado", ok);
    b.classList.toggle("copiar-manual", !ok);
    b.innerHTML = ok
      ? icon("check") + " Código copiado: <strong>" + esc(codigo) + "</strong>"
      : "Copie manualmente: <strong>" + esc(codigo) + "</strong>";
    b.setAttribute("aria-live", "polite");
    toast(ok ? "Cupom " + codigo + " copiado! Cola na loja na hora de pagar."
             : "Não consegui copiar sozinho — código na tela: " + codigo);
    b._timerCopiar = setTimeout(() => {
      b.innerHTML = b.dataset.rotuloOriginal;
      b.classList.remove("copiado", "copiar-manual");
    }, 4000);
  });
}
function ligarCards(raiz) {
  ligarCopiarCupom();
  ligarGalerias(raiz);
  raiz.querySelectorAll("[data-fav]").forEach((b) => b.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); alternarFavorito(b.dataset.fav, b); }));
  raiz.querySelectorAll("[data-comparar]").forEach((b) => b.addEventListener("click", () => abrirComparacao(b.dataset.comparar)));
  raiz.querySelectorAll("[data-compartilhar]").forEach((b) => b.addEventListener("click", async () => {
    const o = ofertas.find((x) => x.id === b.dataset.compartilhar); if (!o) return;
    const d = descontoConfiavel(o);
    const texto = (o.numero ? "Oferta nº " + o.numero + " — " : "") + o.titulo
      + (o.precoAntigo && d ? " de " + moeda(o.precoAntigo) : "")
      + (o.preco != null ? " por " + moeda(o.preco) + (d ? " (" + d + "% OFF)" : "") : "")
      + (o.cupom?.codigo ? " com cupom " + o.cupom.codigo : "")
      + (precoAConferir(o) ? " (preço a conferir na loja)" : "")
      + " no Drop de Ofertas Kynos #publi";
    if (navigator.share) { try { await navigator.share({ title: o.titulo, text: texto, url: o.link }); return; } catch {} }
    const escolha = prompt("Compartilhar: digite 1 WhatsApp, 2 Telegram, 3 copiar link", "1");
    if (escolha === "1") window.open("https://wa.me/?text=" + encodeURIComponent(texto + "\n" + o.link), "_blank");
    else if (escolha === "2") window.open("https://t.me/share/url?url=" + encodeURIComponent(o.link) + "&text=" + encodeURIComponent(texto), "_blank");
    else if (escolha === "3") { try { await navigator.clipboard.writeText(o.link); toast("Link copiado!"); } catch {} }
  }));
  /* copiar cupom: delegacao global em ligarCopiarCupom() */
}

/* ---------- feed ---------- */
/* Troca de categoria (e Todas) sempre comeca do topo da pagina. */
function irTopoCategoria() { window.scrollTo({ top: 0, behavior: "auto" }); }
function irProsResultados() {
  const alvo = document.querySelector(".layout");
  if (!alvo) return;
  const topo = alvo.getBoundingClientRect().top + window.scrollY - (document.querySelector(".topbar")?.offsetHeight || 0) - 8;
  window.scrollTo({ top: Math.max(0, topo), behavior: "smooth" });
}

/* Fileiras de produtos arrastáveis: swipe nativo no mobile (overflow-x +
   snap) e arrastar com mouse no PC, sem vazar clique nos cards. */
function ativarArrastoFileiras(raiz) {
  raiz.querySelectorAll(".fileira").forEach((f) => {
    if (f.dataset.arrasto) return;
    f.dataset.arrasto = "1";
    /* indica que da pra arrastar quando ha mais produtos fora da tela */
    const cabeca = f.closest(".secao")?.querySelector(".secao-head");
    let dica = null;
    if (cabeca && !cabeca.querySelector(".fileira-dica")) {
      dica = document.createElement("span");
      dica.className = "fileira-dica";
      dica.textContent = "arrasta pro lado \u203a";
      cabeca.appendChild(dica);
    } else dica = cabeca?.querySelector(".fileira-dica");
    const atualizarDica = () => {
      const transborda = f.scrollWidth > f.clientWidth + 4;
      const noFim = f.scrollLeft >= f.scrollWidth - f.clientWidth - 4;
      f.classList.toggle("tem-mais", transborda && !noFim);
      if (dica) dica.hidden = !(transborda && !noFim);
    };
    f.addEventListener("scroll", atualizarDica, { passive: true });
    window.addEventListener("resize", atualizarDica);
    requestAnimationFrame(atualizarDica);
    let down = false, startX = 0, startScroll = 0, moveu = false;
    f.addEventListener("pointerdown", (e) => {
      if (e.pointerType !== "mouse" || e.button !== 0) return;
      down = true; moveu = false; startX = e.clientX; startScroll = f.scrollLeft;
    });
    f.addEventListener("pointermove", (e) => {
      if (!down) return;
      const dx = e.clientX - startX;
      if (!moveu && Math.abs(dx) > 6) { moveu = true; f.classList.add("arrastando-fileira"); try { f.setPointerCapture(e.pointerId); } catch {} }
      if (moveu) f.scrollLeft = startScroll - dx;
    });
    const soltar = () => { down = false; f.classList.remove("arrastando-fileira"); };
    f.addEventListener("pointerup", soltar);
    f.addEventListener("pointercancel", soltar);
    f.addEventListener("click", (e) => {
      if (moveu) { e.preventDefault(); e.stopPropagation(); moveu = false; }
    }, true);
    f.addEventListener("dragstart", (e) => e.preventDefault());
  });
}


/* Relatorios: registro leve e anonimo (sem dado pessoal) de busca,
   categoria vista e clique em produto -> tabela eventos_site. */
const _eventosRecentes = new Map();
function registrarEvento(tipo, dados = {}) {
  if (tipo === "busca" && dados.termo && dados.termo.trim()) { try { const termo = dados.termo.trim();
    const chave = semAcento(termo);
    const h = JSON.parse(localStorage.getItem("drop:buscas") || "[]");
    /* sem duplicata por acento/caixa: "audio" e "Áudio" sao uma busca so */
    localStorage.setItem("drop:buscas", JSON.stringify([termo, ...(Array.isArray(h) ? h : []).filter((x) => semAcento(String(x).trim()) !== chave)].slice(0, 6))); } catch {} }
  registrarInteresse(tipo,dados);
  try {
    const cfg = window.DROP_SUPABASE; if (!cfg?.url) return;
    const termo = String(dados.termo || "").trim().slice(0, 120);
    const chave = tipo + "|" + termo + "|" + (dados.categoria || "") + "|" + (dados.produto || "");
    if (Date.now() - (_eventosRecentes.get(chave) || 0) < 30000) return;
    _eventosRecentes.set(chave, Date.now());
    fetch(cfg.url + "/rest/v1/eventos_site", { method: "POST", keepalive: true,
      headers: { apikey: cfg.publishableKey, Authorization: "Bearer " + cfg.publishableKey, "Content-Type": "application/json", Prefer: "return=minimal" },
      body: JSON.stringify({ tipo, termo: termo || null, categoria: dados.categoria || null, produto: String(dados.produto || "").slice(0,200) || null }) }).catch(() => {});
  } catch {}
}
document.addEventListener("click", (e) => {
  const a = e.target.closest?.("a.btn-oferta, a.card-img, a.card-galeria, a.card-titulo, a.bloco-card");
  if (!a) return;
  const card = a.closest(".card, .bloco-card");
  const ofertaClicada = ofertas.find((o) => o.id === card?.dataset?.ofertaId);
  registrarEvento("clique_produto", { produto: card?.querySelector(".card-titulo,h3")?.textContent?.trim(), categoria: card?.dataset?.categoria, oferta: ofertaClicada });
}, true);

/* Personalizacao local (so neste aparelho, sem dado pessoal):
   termos/categorias pesquisados e vistos pesam na secao relacionada. */
function interessesLocais(){ try{return JSON.parse(localStorage.getItem("drop:interesses")||'{"termos":{},"categorias":{}}')}catch{return{termos:{},categorias:{}}} }
function registrarInteresse(tipo,dados={}){
  try{
    if(!window.DropPerfil) return;
    if(tipo==="busca" && dados.termo) DropPerfil.registrarBusca(dados.termo);
    else if(tipo==="clique_produto" && dados.oferta) DropPerfil.registrarOlhada(dados.oferta);
    else if(dados.categoria) DropPerfil.registrarCategoria(dados.categoria);
  }catch{}
}
let _relacionadaIds = new Set();
function secaoRelacionada(excluir){
  _relacionadaIds = new Set();
  const it=interessesLocais();
  const termos=Object.entries(it.termos||{}).sort((a,b)=>b[1]-a[1]);
  if(!termos.length) return "";
  const total=termos.reduce((n,[,v])=>n+v,0);
  if(total<2) return "";
  /* polimento53: trilha de busca recente so mostra relacionado ao
     termo pesquisado (mesma regra plural/sinonimo da busca), sem
     repetir item dentro da fileira nem os ja excluidos. */
  const [termoTopo] = termos[0];
  const pontuar=(o)=>{const txt=semAcento(o.titulo+" "+o.categoria+" "+(o.marca||""));
    let n=0; termos.forEach(([t,v])=>{if(termoCasaTexto(t,txt))n+=v*2});
    return termoCasaTexto(termoTopo,txt) ? n : 0};
  const vistos=new Set();
  const lista=ofertas.filter(o=>!excluir.has(o.id)&&ofertaAtiva(o))
    .map(o=>[pontuar(o),o]).filter(([n])=>n>0)
    .sort((a,b)=>b[0]-a[0]||descontoConfiavel(b[1])-descontoConfiavel(a[1]))
    .map(([,o])=>o)
    .filter(o=>{const k=o.link&&o.link!=="#"?"l:"+o.link:"i:"+o.id;
      if(vistos.has(k))return false; vistos.add(k); return true;})
    .slice(0,8);
  if(lista.length<2) return "";
  _relacionadaIds = new Set(lista.map(o=>o.id));
  return `<section class="secao secao-relacionada"><div class="secao-head"><h2>Você pesquisou por ${esc(termoTopo)}</h2><span class="secao-sub">relacionado à tua busca neste aparelho · ${lista.length} ofertas</span></div><div class="fileira${lista.length <= 4 ? " poucos poucos-" + lista.length : ""}">${lista.map((o,i)=>cardHTML(o,i+1)).join("")}</div></section>`;
}

/* Blocos grandes estilo vitrine (Natal / Ofertas do dia): card inteiro
   clicavel, imagem grande, selo %OFF e preco na cara. So dado real. */
function blocoCardHTML(o) {
  const d = desconto(o);
  const favB = favoritos().includes(o.id);
  return `<a class="bloco-card" data-categoria="${esc(o.categoria)}" data-oferta-id="${esc(o.id)}" href="${esc(urlProduto(o))}" aria-label="${esc(o.titulo)}">
    <span class="fav-btn bloco-fav ${favB ? "ativo" : ""}" data-fav="${esc(o.id)}" role="button" aria-label="${favB ? "Desfavoritar" : "Favoritar"}: ${esc(o.titulo)}">${icon(favB ? "heart-fill" : "heart")}</span>
    ${o.numero ? `<span class="selo-numero bloco-numero">nº ${o.numero}</span>` : ""}
    <span class="bloco-img"><img src="${esc(o.imagem)}" alt="${esc(o.titulo)}" loading="lazy" decoding="async" onerror="this.closest('.bloco-card').remove()">${d ? `<span class="bloco-off off-ml">${d}% OFF</span>` : ""}</span>
    <span class="bloco-titulo">${esc(o.titulo)}</span>
    <span class="bloco-avaliacao">${estrelas(o)}</span>
    <span class="bloco-antigo">${o.precoAntigo && d ? `<s>${moeda(o.precoAntigo)}</s>` : ""}</span>
    <span class="bloco-preco">${moeda(o.preco)}</span>
    <span class="slot-validade bloco-slot-validade">${seloValidadeHTML(o, "bloco-validade")}</span>
    <span class="bloco-loja">${esc(lojaDe(o).nome)}</span>
  </a>`;
}
function frescorBloco(itens) {
  /* polimento108: "conferido" so com verificacao real; criadoEm e
     garimpo, nao conferencia de preco. Nada de frescor inventado. */
  const tz = { timeZone: "America/Sao_Paulo" };
  const conf = itens.map((o) => new Date(o.ultimaVerificacao || "").getTime()).filter(Number.isFinite);
  if (conf.length) {
    const d = new Date(Math.max(...conf));
    const hoje = new Date().toLocaleDateString("pt-BR", tz) === d.toLocaleDateString("pt-BR", tz);
    return hoje ? "Preço conferido hoje · confira na loja" : "Preço conferido em " + d.toLocaleDateString("pt-BR", { ...tz, day: "2-digit", month: "2-digit" }) + " · confira na loja";
  }
  const gar = itens.map((o) => new Date(o.criadoEm || "").getTime()).filter(Number.isFinite);
  if (!gar.length) return "Confira na loja · preço pode mudar";
  const d = new Date(Math.max(...gar));
  return "Garimpo de " + d.toLocaleDateString("pt-BR", { ...tz, day: "2-digit", month: "2-digit" }) + " · confira na loja";
}
function blocosDestaqueHTML(destaque, dia, personalizado, totalDia) {
  return `<div class="blocos-destaque">
    ${destaque.length ? `<section class="bloco bloco-destaque" aria-label="Em destaque pra você">
      <div class="bloco-head"><h2>${icon("sparkles")} Em destaque <span>pra você</span></h2>
      ${personalizado ? `<span class="secao-sub">baseado no que tu procura e favorita neste aparelho</span>` : ""}</div>
      <div class="bloco-grade">${destaque.map((o,i)=>cardHTML(o,i+1)).join("")}</div>
    </section>` : ""}
    <section class="bloco bloco-dia" aria-label="Ofertas do dia">
      <div class="bloco-head"><h2>${icon("flame")} Ofertas do dia</h2>
      <span class="secao-sub">${dia.length ? (dia.length === 1 ? "a melhor de hoje" : "as " + dia.length + " melhores de hoje") + (totalDia > dia.length ? " · de " + totalDia + " novas hoje" : "") : ""}</span></div>
      ${dia.length ? `<div class="bloco-grade">${dia.map((o,i)=>cardHTML(o,i+1)).join("")}</div>
      <button class="bloco-mais mostrar-todas" data-ver-tudo type="button">Mostrar todas as ofertas ›</button>`
      : `<p class="bloco-vazio">Nenhuma oferta nova hoje ainda — o garimpo de hoje cai aqui assim que sair.</p>`}
    </section>
  </div>`;
}


/* "voce quis dizer": termo real mais proximo (categoria/marca/palavra de titulo) */
function sugestaoTermo(q) {
  const alvo = semAcento(q || "").trim(); if (alvo.length < 3) return "";
  const candidatos = new Set();
  for (const o of ofertas) { candidatos.add(o.categoria); if (o.marca) candidatos.add(o.marca);
    for (const p of semAcento(o.titulo).split(/[^a-z0-9]+/)) if (p.length >= 4) candidatos.add(p); }
  const dist = (a, b) => { const m = Array.from({length: b.length + 1}, (_, i) => i);
    for (let i = 1; i <= a.length; i++) { let prev = m[0]; m[0] = i;
      for (let j = 1; j <= b.length; j++) { const t = m[j];
        m[j] = Math.min(m[j] + 1, m[j - 1] + 1, prev + (a[i-1] === b[j-1] ? 0 : 1)); prev = t; } }
    return m[b.length]; };
  let melhor = "", md = 3;
  for (const c of candidatos) { const d = dist(alvo, semAcento(c)); if (d < md) { md = d; melhor = c; } }
  return md <= 2 && semAcento(melhor) !== alvo ? melhor : "";
}
/* Vazio diz qual filtro zerou: relaxa um grupo por vez e conta.
   Sem culpado unico, a combinacao e a culpada (lista os ativos). */
function filtroQueZerou() {
  const e = estado;
  const salvo = { busca: e.busca, categorias: e.categorias, lojas: e.lojas, atributos: e.atributos,
    precoMin: e.precoMin, precoMax: e.precoMax, descontoMin: e.descontoMin, freteGratis: e.freteGratis,
    comCupom: e.comCupom, soFavoritos: e.soFavoritos, periodoHoras: e.periodoHoras, mostrarInvalidas: e.mostrarInvalidas };
  const testes = [];
  if (e.busca) testes.push({ rotulo: `a busca “${e.busca}”`, tirar: () => { e.busca = ""; const i = $("#busca"); if (i) i.value = ""; } });
  if (e.categorias.size) testes.push({ rotulo: `a categoria ${[...e.categorias].join(" + ")}`, tirar: () => { e.categorias = new Set(); } });
  if (e.lojas.size) testes.push({ rotulo: `a loja ${[...e.lojas].map((l) => (LOJAS[l] || {}).nome || l).join(" + ")}`, tirar: () => { e.lojas = new Set(); } });
  if (e.precoMin !== null || e.precoMax !== null) testes.push({ rotulo: `a faixa de preço ${e.precoMin !== null ? moeda(e.precoMin) : "…"} – ${e.precoMax !== null ? moeda(e.precoMax) : "…"}`, tirar: () => { e.precoMin = e.precoMax = null; avisoPrecoFaixa = ""; } });
  if (e.descontoMin) testes.push({ rotulo: `o desconto mínimo de ${e.descontoMin}%`, tirar: () => { e.descontoMin = 0; } });
  if (e.freteGratis) testes.push({ rotulo: "o filtro Frete grátis", tirar: () => { e.freteGratis = false; } });
  if (e.comCupom) testes.push({ rotulo: "o filtro Com cupom", tirar: () => { e.comCupom = false; } });
  if (e.soFavoritos) testes.push({ rotulo: "o filtro Só favoritos", tirar: () => { e.soFavoritos = false; } });
  if (e.periodoHoras) testes.push({ rotulo: "o filtro de período", tirar: () => { e.periodoHoras = null; } });
  Object.entries(e.atributos).forEach(([chave, valores]) => {
    if (valores.size) testes.push({ rotulo: `o filtro ${nomeAtributo(chave)}: ${[...valores].map((v) => rotuloAtributo(chave, v)).join(", ")}`,
      tirar: () => { e.atributos = { ...e.atributos, [chave]: new Set() }; } });
  });
  const restaurar = () => Object.assign(e, salvo);
  const culpados = [];
  for (const teste of testes) {
    restaurar(); teste.tirar();
    const n = ofertasDistintas().filter(passa).length;
    if (n > 0) culpados.push({ ...teste, n });
  }
  restaurar();
  if (false) {
    const n = ofertasDistintas().filter(passa).length;
    restaurar();
    if (n > 0) culpados.push({ rotulo: "a validade (só tem oferta expirada/inválida aqui)", n, tirar: () => { e.mostrarInvalidas = true; } });
  }
  return { culpados, ativos: testes.map((x) => x.rotulo) };
}
function renderFeed() {
  document.body.classList.toggle("filtrando", filtrando());
  const ach = $("#achadinhos-lojas"); if (ach && ach.innerHTML) ach.hidden = filtrando(); const alta=$("#em-alta"); if(alta){renderEmAlta();alta.hidden=false;} /* polimento48: ordenar ligava modoBusca->filtrando e escondia a faixa; classe nunca re-renderizava */
  requestAnimationFrame(() => window.__reveal?.());
  const feed = $("#feed");
  /* fonte unica: mesma dedupe (link/id) dos chips/tiles/secoes */
  const lista = ordenarLista(ofertasDistintas().filter(passa));

  const nomesLojas = [...estado.lojas].map((l) => (LOJAS[l] || {}).nome || l);
  const partesOnde = [
    nomesLojas.length ? nomesLojas.join(" + ") : "",
    estado.busca ? `Busca: “${estado.busca}”` : "",
    estado.soFavoritos ? "Meus favoritos" : "",
  ].filter(Boolean);
  /* polimento89: titulo sempre diz a ordenacao ativa */
  const rotuloOrdem = estado.ordenar === "menor-preco" ? "Menor preço primeiro"
    : estado.ordenar === "maior-desconto" ? "Maior desconto primeiro"
    : estado.ordenar === "maior-preco" ? "Maior preço primeiro"
    : estado.ordenar === "recentes" ? "Mais recentes primeiro" : "";
  const ondeEstou = partesOnde.length ? partesOnde.join(" · ") + (rotuloOrdem ? " · " + rotuloOrdem : "")
    : estado.categorias.size ? rotuloOrdem : estado.modoBusca ? (rotuloOrdem || "Todas as ofertas") : "Ofertas filtradas";
  /* titulo acompanha o filtro: loja filtrada entra no nome da aba */
  document.title = estado.busca ? `“${estado.busca}”${nomesLojas.length ? " na " + nomesLojas.join(" + ") : ""} — Drop de Ofertas Kynos`
    : estado.categorias.size && nomesLojas.length ? `${[...estado.categorias].join(" + ")} na ${nomesLojas.join(" + ")} — Drop de Ofertas Kynos`
    : nomesLojas.length ? `${nomesLojas.join(" + ")} — Drop de Ofertas Kynos`
    : estado.categorias.size ? `${[...estado.categorias].join(" + ")} — Drop de Ofertas Kynos`
    : estado.modoBusca ? "Todas as ofertas — Drop de Ofertas Kynos"
    : "Drop de Ofertas Kynos — preço na cara";
  /* previa social acompanha categoria/busca (HTML inicial ja traz a home) */
  (() => {
    const cats = [...estado.categorias];
    const desc = cats.length
      ? `Ofertas de ${cats.join(" + ")} garimpadas no Drop de Ofertas Kynos, com link direto pra loja.`
      : estado.busca
        ? `Resultados pra "${estado.busca}" no Drop de Ofertas Kynos, com link direto pra loja.`
        : "Drop de Ofertas: promoções de tech, casa e muito mais, com busca, filtros e link direto pra loja. Entre no canal do WhatsApp e receba primeiro.";
    const canon = "https://ofertas.kynoslabs.com.br/" + (cats.length ? "?cat=" + cats.map(slugCategoria).join(",") : "");
    const por = (sel, attr, val) => { const el = document.querySelector(sel); if (el) el.setAttribute(attr, val); };
    por('meta[name="description"]', "content", desc);
    por('meta[property="og:title"]', "content", document.title);
    por('meta[property="og:description"]', "content", desc);
    por('meta[property="og:url"]', "content", canon);
    por('meta[name="twitter:title"]', "content", document.title);
    por('meta[name="twitter:description"]', "content", desc);
    por('link[rel="canonical"]', "href", canon);
  })();
  $("#resultado-info").innerHTML = filtrando()
    ? `${ondeEstou ? `Você está em: <strong>${esc(ondeEstou)}</strong> · ` : ""}${lista.length} ${lista.length === 1 ? "oferta encontrada" : "ofertas encontradas"}`
    : ofertas.length ? `${ofertasValidasDistintas().length} ofertas no drop` : "";

  if (!ofertas.length) {
    feed.innerHTML = `
      <div class="vazio"><strong>Os primeiros drops estão chegando</strong>
        Entra no canal pra ser avisado.<br><br>
        <a class="btn btn-whats" href="${CANAL}" target="_blank" rel="noopener">Entrar no canal</a></div>
      <section class="secao"><div class="secao-head"><h2>Comprar por categoria</h2></div>
        <div class="cat-tiles">${tilesCategorias()}</div>
      </section>`;
    ligarTiles(feed);
    return;
  }

  if (filtrando()) {
    const soParecidos = estado.busca && lista.length && lista.every((o) => relevanciaBusca(o) === 1);
    const { culpados, ativos } = lista.length ? { culpados: [], ativos: [] } : filtroQueZerou();
    const culpado = culpados[0] || null;
    const tituloCat = estado.categorias.size === 1 && !estado.busca
      ? `<div class="categoria-cabeca"><h2>${esc([...estado.categorias][0])}</h2><span>${lista.length} ${lista.length === 1 ? "oferta" : "ofertas"}</span></div>` : "";
    feed.innerHTML = lista.length
      ? tituloCat + `${rotuloOrdem ? `<div class="secao-head titulo-ordenacao"><h2>${rotuloOrdem}</h2></div>` : ""}${soParecidos ? `<p class="parecido-aviso">Não achei <strong>“${esc(estado.busca)}”</strong> exato — isto aqui é <strong>resultado parecido</strong>. <a href="${urlV("comparar.html?q=" + encodeURIComponent(estado.busca))}">Comparar nas lojas ›</a></p>` : ""}<div class="grid grid-resultados">${[...lista].sort((a,b)=>(relevanciaBusca(b)-relevanciaBusca(a))||(pontuacaoBusca(b)-pontuacaoBusca(a))).map((o,i)=>cardHTML(o,i+1)).join("")}</div>`
      : `<div class="vazio" role="status"><strong>Não achei ${estado.busca ? `“${esc(estado.busca)}”` : "oferta"} com esses filtros</strong>
        ${culpado ? `<span class="vazio-culpado">Quem zerou foi ${esc(culpado.rotulo)} — sem esse filtro aparecem ${culpado.n} ${culpado.n === 1 ? "oferta" : "ofertas"}.</span>`
          : ativos.length ? `<span class="vazio-culpado">A combinação de ${esc(ativos.join(" + "))} zerou a lista.</span>` : ""}
        ${sugestaoTermo(estado.busca) ? `<span>Você quis dizer <button type="button" class="link-termo" id="quis-dizer">${esc(sugestaoTermo(estado.busca))}</button>?</span>` : ""}
        <span class="vazio-acoes">
        ${culpado ? `<button class="btn btn-oferta" id="vazio-tirar-culpado" type="button">Tirar esse filtro</button>` : ""}
        ${estado.busca ? `<a class="btn btn-laranja" href="${urlV("comparar.html?q=" + encodeURIComponent(estado.busca))}">Comparar nas lojas</a> <button class="btn btn-whats" id="pedir-canal" type="button">Pedir no canal</button>` : ""}
        <button class="btn btn-sec" id="vazio-limpar" type="button">Limpar filtros</button></span></div>`;
    if (estado.busca && !lista.length) registrarEvento("busca_sem_resultado", { termo: estado.busca });
    $("#pedir-canal")?.addEventListener("click", async () => {
      registrarEvento("pedido", { termo: estado.busca });
      try { await navigator.clipboard.writeText("Andy, garimpa pra mim: " + estado.busca); toast("Pedido copiado! Cola no canal."); } catch {}
      window.open(CANAL, "_blank");
    });
    $("#quis-dizer")?.addEventListener("click", (e) => { estado.busca = e.target.textContent.trim(); $("#busca").value = estado.busca; render(); irProsResultados(); });
    $("#vazio-tirar-culpado")?.addEventListener("click", () => { const y = window.scrollY; culpado.tirar(); render(); requestAnimationFrame(() => window.scrollTo({ top: y, behavior: "auto" })); });
    const lc = $("#vazio-limpar");
    if (lc) lc.addEventListener("click", () => limparFiltros({
      manterBusca: !!estado.busca && culpado?.rotulo !== `a busca “${estado.busca}”`,
      manterCategoria: !culpado?.rotulo.startsWith("a categoria"),
    }));
    ligarCards(feed);
    return;
  }

  /* polimento53: categoria invalida no endereco = estado claro com
     saida, e o endereco e corrigido (sem o cat invalido) na hora. */
  if (estado.categoriaInvalida && !filtrando()) {
    const invalida = estado.categoriaInvalida;
    feed.innerHTML = `<div class="vazio" role="status"><strong>Essa categoria não existe aqui: “${esc(invalida)}”</strong>
      <span>O link pode estar errado ou a categoria mudou de nome. Escolhe uma das categorias do Drop:</span>
      <span class="vazio-acoes"><button class="btn btn-oferta" id="cat-invalida-todas" type="button">Ver todas as ofertas</button></span></div>
      <section class="secao"><div class="secao-head"><h2>Categorias</h2></div>
        <div class="cat-tiles">${tilesCategorias()}</div></section>`;
    $("#cat-invalida-todas")?.addEventListener("click", () => { estado.categoriaInvalida = ""; estado.modoBusca = true; render(); irTopoCategoria(); });
    ligarTiles(feed);
    return;
  }

  /* vitrine: blocos Natal + Ofertas do dia -> Categorias -> Cupons ->
     seções por categoria com TODAS as ofertas validas da categoria */
  let html = "";
  const vistos = new Set();
  const distintos = ordenarLista(ofertas).filter((o) => {
    const chaves = [o.link && o.link !== "#" ? "l:" + o.link : "", "i:" + o.id,
      "t:" + semAcento(o.titulo).replace(/[^a-z0-9]+/g, " ").trim() + "|" + o.loja];
    if (chaves.some((k) => k && vistos.has(k))) return false;
    chaves.forEach((k) => k && vistos.add(k)); return true;
  });
  const validas = distintos.filter((o) => ofertaAtiva(o));
  const comFoto = validas.filter((o) => o.imagem && o.preco !== null && o.link && o.link !== "#");
  const terminaLogo = validas
    .filter((o) => { const t = validadeMs(o); return t !== null && t - Date.now() < 24 * 3600000; })
    .sort((a, b) => validadeMs(a) - validadeMs(b)).slice(0, 8);
  /* polimento107: cada oferta UMA vez na home, na secao mais forte */
  const mostradas = new Set(terminaLogo.map((o) => o.id));
  /* polimento135: Ofertas do dia = so as 4 melhores que sairam hoje
     (desconto maior + menor preco + preferencia neste aparelho,
     ranking em perfil-local.js); sem nada hoje, vazio honesto.
     Quem nao entra nas 4 continua aparecendo nas outras secoes.
     Em destaque pra voce = afinidade local (perfil-local.js). */
  const favOfertas = favoritos().map((id) => ofertas.find((o) => o.id === id)).filter(Boolean);
  const ofertasDoDia = window.DropPerfil
    ? DropPerfil.ofertasDoDia(comFoto.filter((o) => !mostradas.has(o.id)),
        { favoritos: favOfertas, base: descontoConfiavel, limite: 4 })
    : [];
  ofertasDoDia.forEach((o) => mostradas.add(o.id));
  const destaqueSel = window.DropPerfil
    ? DropPerfil.selecionarDestaque(comFoto.filter((o) => !precoAConferir(o)),
        { excluir: mostradas, favoritos: favOfertas, base: descontoConfiavel, limite: 4 })
    : { ofertas: [], personalizado: false };
  const ofertasDestaque = destaqueSel.ofertas;
  ofertasDestaque.forEach((o) => mostradas.add(o.id));
  if (terminaLogo.length) {
    html += `<section class="secao secao-termina" aria-label="Ofertas que terminam logo">
      <div class="secao-head"><h2>${icon("bolt")} Termina logo</h2><span class="secao-sub">menos de 24h</span></div>
      <div class="fileira${terminaLogo.length <= 4 ? " poucos poucos-" + terminaLogo.length : ""}">${terminaLogo.map((o,i)=>cardHTML(o,i+1)).join("")}</div></section>`;
  }
  html += blocosDestaqueHTML(ofertasDestaque, ofertasDoDia, destaqueSel.personalizado, ofertasDoDia.totalHoje || ofertasDoDia.length);
  const jaDestaque = mostradas;
  const ate50 = validas.filter((o) => !jaDestaque.has(o.id) && !precoAConferir(o) && o.preco !== null && o.preco <= 50)
    .sort((a, b) => descontoConfiavel(b) - descontoConfiavel(a) || a.preco - b.preco).slice(0, 12);
  if (ate50.length >= 2) {
    html += `<section class="secao" aria-label="Achados por até 50 reais">
      <div class="secao-head"><h2>${icon("wallet")} Achados por até R$ 50</h2><span class="secao-sub">${ate50.length} de ${validas.filter((o) => !precoAConferir(o) && o.preco !== null && o.preco <= 50).length} até R$ 50</span></div>
      <div class="fileira${ate50.length <= 4 ? " poucos poucos-" + ate50.length : ""}">${ate50.map((o,i)=>cardHTML(o,i+1)).join("")}</div></section>`;
  }
  if (ate50.length >= 2) ate50.forEach((o) => mostradas.add(o.id));
  const relacionadaHTML = secaoRelacionada(new Set(mostradas));
  html += relacionadaHTML;
  /* registra ids da relacionada pra categoria nao repetir */
  [...relacionadaHTML.matchAll(/data-oferta-id="([^"]+)"/g)].forEach((m) => mostradas.add(m[1]));
  html += `<section class="secao"><div class="secao-head"><h2>Categorias</h2></div>
    <div class="cat-tiles">${tilesCategorias()}</div></section>`;
  const cuponsAtivos = cuponsAtivosTodos();
  if (cuponsAtivos.length) {
    html += `<section class="secao"><div class="secao-head"><h2>${icon("ticket")} Cupons ativos</h2><span class="secao-sub">${cuponsAtivos.length} ${cuponsAtivos.length === 1 ? "cupom" : "cupons"}</span></div>
      <div class="cupons">${cuponsAtivos.map((c) => `<div class="cupom-box">
        <strong class="cupom-valor">${esc(String(c.desconto || c.valor || "Cupom").replace(/R\$\s*(\d)/g, "R$ $1").replace(/(\d)%\s*OFF/gi, "$1% OFF").replace(/(\d)\s*OFF/gi, "$1 OFF"))}</strong>
        ${c.loja ? badgeLoja(c.loja) : ""}
        ${c.descricao ? `<p>${esc(c.descricao)}</p>` : ""}
        ${cupomContextoHTML(c)}
        ${c.codigo ? `<button type="button" class="cupom-codigo grande" data-cupom="${esc(c.codigo)}" aria-label="Copiar código do cupom">${icon('copy')} ${esc(c.codigo)} · copiar</button>` : ""}
        ${(c.linkAtivar || c.link) ? `<a class="cupom-ativar" href="${esc(c.linkAtivar || c.link)}" target="_blank" rel="noopener sponsored">Ativar na loja ›</a>` : ""}
        ${c.loja ? `<p class="cupom-loja-info">${validas.filter((o) => o.loja === c.loja).length} ofertas do ${esc(lojaDe(c.loja).nome)} no Drop agora${validas.some((o) => o.loja === c.loja && destaqueCredivel(o)) ? ", até " + Math.max(...validas.filter((o) => o.loja === c.loja && destaqueCredivel(o)).map(descontoConfiavel)) + "% OFF conferido" : ""}. <button type="button" class="link-btn" data-loja-circ="${esc(c.loja)}">Ver ofertas da loja</button></p>` : ""}
      </div>`).join("")}</div></section>`;
  }
  /* categoria mostra TODAS as ofertas validas dela (mesmo as que ja
     apareceram nos destaques): contagem do chip/tile = cards da secao */
  const catsPresentes = [...new Set(validas.map((o) => o.categoria))];
  const cats = [...CATEGORIAS_BASE.filter((c) => catsPresentes.includes(c)),
    ...catsPresentes.filter((c) => !CATEGORIAS_BASE.includes(c)).sort((a, b) => a.localeCompare(b, "pt-BR"))];
  /* polimento91: secao mostra TODAS da categoria (mesmo as dos
     destaques) — contador = cards na fileira, rolagem indicada
     do mesmo jeito em todas (dica + card cortado + Ver tudo). */
  for (const cat of cats) {
    const daCat = ordenarLista(validas.filter((o) => o.categoria === cat && !mostradas.has(o.id)));
    const totalCat = daCat.length;
    if (daCat.length < 3) continue; /* poucos itens: sem secao propria, tile/busca alcancam */
    daCat.forEach((o) => mostradas.add(o.id));
    html += `<section class="secao"><div class="secao-head"><h2>${esc(cat)}</h2>
      <span class="secao-sub">${daCat.length} de ${validas.filter((o) => o.categoria === cat).length} ofertas · arrasta pro lado ›</span>
      <button class="link-btn" data-ver-cat="${esc(cat)}" type="button">Ver tudo</button></div>
      <div class="fileira${daCat.length <= 4 ? " poucos poucos-" + daCat.length : ""}">${daCat.map((o,i)=>cardHTML(o,i+1)).join("")}</div></section>`;
  }
  feed.innerHTML = html;
  window.__atualizarFavCount?.();
  ativarArrastoFileiras(feed);
  feed.querySelector("[data-ver-tudo]")?.addEventListener("click", () => {
    estado.modoBusca = true;
    render();
    irTopoCategoria();
  });
  feed.querySelectorAll("[data-ver-cat]").forEach((b) => b.addEventListener("click", () => {
    estado.categoriaInvalida = ""; estado.categorias = new Set([b.dataset.verCat]);
    render();
    irTopoCategoria();
  }));
  feed.querySelectorAll("[data-loja-circ]").forEach((b) => b.addEventListener("click", () => {
    estado.lojas = new Set([b.dataset.lojaCirc]); estado.modoBusca = true; render(); irProsResultados();
  }));
  ligarTiles(feed);
  ligarCards(feed);
}
/* Uma fonte so pra contagem e secao: ofertas distintas (dedupe por
   link/id) e ativas. Chip, tile e secao contam o mesmo conjunto. */
function ofertasDistintas() {
  const vistos = new Set();
  return ofertas.filter((o) => {
    const chaves = [o.link && o.link !== "#" ? "l:" + o.link : "", "i:" + o.id,
      "t:" + semAcento(o.titulo).replace(/[^a-z0-9]+/g, " ").trim() + "|" + o.loja];
    if (chaves.some((k) => k && vistos.has(k))) return false;
    chaves.forEach((k) => k && vistos.add(k)); return true;
  });
}
function ofertasValidasDistintas() {
  return ofertasDistintas().filter((o) => ofertaAtiva(o));
}
function tilesCategorias() {
  const extras = [...new Set(ofertas.map((o) => o.categoria))].filter((c) => c && !CATEGORIAS_BASE.includes(c));
  const validasTiles = ofertasValidasDistintas();
  const com = [...CATEGORIAS_BASE, ...extras].map((c) => [c, validasTiles.filter((o) => o.categoria === c).length]);
  return com.filter(([, n]) => n > 0).map(([c, n]) =>
    `<button class="cat-tile" data-cat-tile="${esc(c)}" type="button"><span>${icon(ICONE_CATEGORIA_HOME[c] || "bag")}</span>${esc(c)}<small>${n + (n === 1 ? " oferta" : " ofertas")}</small></button>`).join("");
}
function ligarTiles(raiz) {
  raiz.querySelectorAll("[data-cat-tile]").forEach((b) => b.addEventListener("click", () => {
    estado.categoriaInvalida = ""; estado.categorias = new Set([b.dataset.catTile]); registrarEvento("categoria", { categoria: b.dataset.catTile });
    render();
    irTopoCategoria();
  }));
}

/* ---------- filtros (facetas geradas dos dados) ---------- */
function contagem(fn, ignorar) {
  const salvo = { categorias: estado.categorias, lojas: estado.lojas, attr: ignorar && ignorar.startsWith("attr:") ? estado.atributos[ignorar.slice(5)] : undefined };
  if (ignorar === "categoria") estado.categorias = new Set();
  if (ignorar === "loja") estado.lojas = new Set();
  if (ignorar && ignorar.startsWith("attr:")) estado.atributos[ignorar.slice(5)] = new Set();
  const n = ofertasDistintas().filter((o) => passa(o) && fn(o)).length;
  estado.categorias = salvo.categorias; estado.lojas = salvo.lojas;
  if (ignorar && ignorar.startsWith("attr:")) { if (salvo.attr) estado.atributos[ignorar.slice(5)] = salvo.attr; else delete estado.atributos[ignorar.slice(5)]; }
  return n;
}
function grupoCheck(titulo, itens, selecionados, aoMudar) {
  if (!itens.length) return "";
  return `<div class="filtro-grupo"><h3>${esc(titulo)}</h3>${itens.map((i) => `
    <label><input type="checkbox" data-grupo="${esc(titulo)}" value="${esc(i.valor)}" ${selecionados.has(i.valor) ? "checked" : ""}>
    ${i.html || esc(i.rotulo)} <span class="qtd">${i.qtd}</span></label>`).join("")}</div>`;
}
function renderFiltros() {
  const cats = [...new Set([...CATEGORIAS_BASE, ...ofertas.map((o) => o.categoria)])]
    .map((c) => ({ valor: c, rotulo: c, qtd: contagem((o) => o.categoria === c, "categoria") })).filter((i) => i.qtd > 0 || estado.categorias.has(i.valor));
  const lojas = [...new Set(ofertas.map((o) => o.loja))]
    .map((l) => ({ valor: l, rotulo: (LOJAS[l] || {}).nome || l, html: badgeLoja(l), qtd: contagem((o) => o.loja === l, "loja") })).filter((i) => i.qtd > 0 || estado.lojas.has(i.valor));

  const chavesAttr = [...new Set(ofertas.flatMap((o) => Object.keys(atributosDaOferta(o))))];
  const gruposAttr = chavesAttr.map((chave) => {
    const valores = [...new Set(ofertas.map((o) => atributosDaOferta(o)[chave]).filter((v) => v !== undefined && v !== ""))]
      .sort((a, b) => (isNaN(a) || isNaN(b)) ? String(a).localeCompare(String(b)) : a - b)
      .map((v) => ({ valor: String(v), rotulo: rotuloAtributo(chave, v), qtd: contagem((o) => String(atributosDaOferta(o)[chave] ?? "") === String(v), "attr:" + chave) })).filter((i) => i.qtd > 0);
    return { chave, html: grupoCheck(nomeAtributo(chave), valores, estado.atributos[chave] || new Set()) };
  });

  $("#filtros").innerHTML = `
    ${grupoCheck("Categoria", cats, estado.categorias)}
    <div class="filtro-grupo"><h3>Preço</h3>
      <div class="faixas">${FAIXAS_PRECO.map((f, i) => `<button type="button" data-faixa="${i}">${f.rotulo}</button>`).join("")}</div>
      <div class="preco-inputs" style="margin-top:8px">
        <label class="preco-campo">Mín. R$<input id="preco-min" type="number" min="0" inputmode="numeric" placeholder="0" value="${estado.precoMin ?? ""}"></label>
        <span>até</span>
        <label class="preco-campo">Máx. R$<input id="preco-max" type="number" min="0" inputmode="numeric" placeholder="livre" value="${estado.precoMax ?? ""}"></label>
      </div>
      <p class="preco-aviso" id="preco-aviso" role="status" ${avisoPrecoFaixa ? "" : "hidden"}>${esc(avisoPrecoFaixa)}</p>
    </div>
    ${grupoCheck("Loja", lojas, estado.lojas)}
    <div class="filtro-grupo"><h3>Desconto mínimo</h3>
      ${[0, 10, 30, 50].map((d) => `<label><input type="radio" name="desconto" value="${d}" ${estado.descontoMin === d ? "checked" : ""}> ${d === 0 ? "Qualquer desconto" : d + "% OFF ou mais"}</label>`).join("")}
    </div>
    ${ofertas.some((o) => o.freteGratis) ? `<div class="filtro-grupo filtro-frete"><label><input type="checkbox" id="f-frete" ${estado.freteGratis ? "checked" : ""}> Frete grátis</label></div>` : ""}
    <details class="mais-filtros"><summary>Mais filtros</summary>
    ${gruposAttr.map((g) => g.html).join("")}
    <div class="filtro-grupo"><h3>Período</h3>
      ${[[null,"Qualquer época"],[3,"Últimas 3 horas"],[5,"Últimas 5 horas"],[24,"Último dia"],[168,"Última semana"]].map(([h,r]) => `<label><input type="radio" name="periodo" value="${h ?? ""}" ${estado.periodoHoras === h ? "checked" : ""}> ${r}</label>`).join("")}
    </div>
    <div class="filtro-grupo"><h3>Validade</h3>
      ${[["","Qualquer validade"],["24h","Termina em 24h"],["com","Com validade na loja"]].map(([v,r]) => `<label><input type="radio" name="validade" value="${v}" ${estado.validadeFiltro === v ? "checked" : ""}> ${r}</label>`).join("")}
    </div>
    <div class="filtro-grupo"><h3>Extras</h3>
      <label><input type="checkbox" checked disabled> Só promoção <small class="filtro-nota">sempre ligado: só entra oferta com preço antigo maior que o atual</small></label>
      <label><input type="checkbox" id="f-cupom" ${estado.comCupom ? "checked" : ""}> Com cupom <span class="qtd">${contagem((o) => !!cupomAplicavel(o))}</span></label>
      <label><input type="checkbox" id="f-favoritos" ${estado.soFavoritos ? "checked" : ""}> Só favoritos</label>
    </div></details>`;

  const mapaGrupos = { "Categoria": estado.categorias, "Loja": estado.lojas };
  gruposAttr.forEach((g) => { mapaGrupos[nomeAtributo(g.chave)] = estado.atributos[g.chave] = estado.atributos[g.chave] || new Set(); });
  $("#filtros").querySelectorAll("input[type=checkbox][data-grupo]").forEach((cb) =>
    cb.addEventListener("change", () => {
      const set = mapaGrupos[cb.dataset.grupo];
      cb.checked ? set.add(cb.value) : set.delete(cb.value);
      render();
    }));
  $("#filtros").querySelectorAll("[data-faixa]").forEach((b) => b.addEventListener("click", () => {
    const f = FAIXAS_PRECO[Number(b.dataset.faixa)];
    estado.precoMin = f.min; estado.precoMax = f.max; avisoPrecoFaixa = "";
    render();
  }));
  const pm = $("#preco-min"), pM = $("#preco-max");
  const aplicarPreco = () => {
    const ler = (v) => { const n = Number(String(v).replace(",", ".")); return v === "" || !Number.isFinite(n) ? null : Math.max(0, n); };
    let min = ler(pm.value), max = ler(pM.value);
    avisoPrecoFaixa = "";
    if (min !== null && max !== null && min > max) {
      /* faixa invertida: valida, troca e avisa (nunca zera em silencio) */
      [min, max] = [max, min];
      avisoPrecoFaixa = `Faixa invertida: troquei pra ${moeda(min)} – ${moeda(max)}.`;
      toast(avisoPrecoFaixa);
    }
    estado.precoMin = min; estado.precoMax = max;
    pm.value = min ?? ""; pM.value = max ?? "";
    const aviso = $("#preco-aviso");
    if (aviso) { aviso.textContent = avisoPrecoFaixa; aviso.hidden = !avisoPrecoFaixa; }
    render(false);
  };
  pm.addEventListener("change", aplicarPreco);
  pM.addEventListener("change", aplicarPreco);
  /* polimento91: rolar o mouse sobre o campo focado nao muda o
     valor — solta o foco e a coluna de filtros rola normal. */
  [pm, pM].forEach((el) => el.addEventListener("wheel", () => { if (document.activeElement === el) el.blur(); }, { passive: true }));
  $("#filtros").querySelectorAll("input[name=desconto]").forEach((r) =>
    r.addEventListener("change", () => { estado.descontoMin = Number(r.value); render(); }));
  $("#filtros").querySelectorAll("input[name=periodo]").forEach((r) =>
    r.addEventListener("change", () => { estado.periodoHoras = r.value === "" ? null : Number(r.value); render(); }));
  $("#f-frete")?.addEventListener("change", (e) => { estado.freteGratis = e.target.checked; render(); });
  $("#f-favoritos").addEventListener("change", (e) => { estado.soFavoritos = e.target.checked; render(); });
  $("#f-cupom")?.addEventListener("change", (e) => { estado.comCupom = e.target.checked; render(); });
  $("#filtros").querySelectorAll("input[name=validade]").forEach((r) =>
    r.addEventListener("change", () => { estado.validadeFiltro = r.value; render(); }));
}

/* ---------- chips de filtros ativos + URL ---------- */
function renderChips() {
  const chips = [];
  if (estado.busca) chips.push({ rotulo: `“${estado.busca}”`, limpar: () => { estado.busca = ""; $("#busca").value = ""; } });
  estado.categorias.forEach((c) => chips.push({ rotulo: c, limpar: () => estado.categorias.delete(c) }));
  estado.lojas.forEach((l) => chips.push({ rotulo: (LOJAS[l] || {}).nome || l, limpar: () => estado.lojas.delete(l) }));
  Object.entries(estado.atributos).forEach(([chave, valores]) =>
    valores.forEach((v) => chips.push({ rotulo: `${nomeAtributo(chave)}: ${rotuloAtributo(chave, v)}`, limpar: () => valores.delete(v) })));
  if (estado.precoMin !== null || estado.precoMax !== null)
    chips.push({ rotulo: `Preço: ${estado.precoMin !== null ? moeda(estado.precoMin) : "…"} – ${estado.precoMax !== null ? moeda(estado.precoMax) : "…"}`, limpar: () => { estado.precoMin = estado.precoMax = null; avisoPrecoFaixa = ""; } });
  if (estado.descontoMin) chips.push({ rotulo: `${estado.descontoMin}% OFF+`, limpar: () => { estado.descontoMin = 0; } });
  if (estado.freteGratis) chips.push({ rotulo: "Frete grátis", limpar: () => { estado.freteGratis = false; } });
  if (estado.comCupom) chips.push({ rotulo: "Com cupom", limpar: () => { estado.comCupom = false; } });
  if (estado.validadeFiltro) chips.push({ rotulo: estado.validadeFiltro === "24h" ? "Termina em 24h" : "Com validade", limpar: () => { estado.validadeFiltro = ""; } });
  if (estado.soFavoritos) chips.push({ rotulo: "Favoritos", limpar: () => { estado.soFavoritos = false; } });

  $("#chips-ativos").innerHTML = chips.map((c, i) =>
    `<span class="chip-ativo"><span class="chip-rotulo" title="${esc(c.rotulo)}">${esc(c.rotulo)}</span><button type="button" data-chip="${i}" aria-label="Remover filtro ${esc(c.rotulo)}">${icon("x")}</button></span>`).join("");
  $("#chips-ativos").querySelectorAll("[data-chip]").forEach((b) =>
    b.addEventListener("click", () => { const y = window.scrollY; chips[Number(b.dataset.chip)].limpar(); render(); requestAnimationFrame(() => window.scrollTo({ top: y, behavior: "auto" })); }));

  sincronizarURL();
}
/* Historico de verdade: cada passo do usuario (categoria, filtro,
   ordenacao, busca, limpar) vira uma entrada nova (pushState), sem
   substituir a anterior. Render repetido com a mesma URL nao empilha.
   A posicao de rolagem mora no state da entrada e e atualizada ao
   rolar, entao Voltar restaura categoria/filtro/ordenacao/posicao. */
function paramsDoEstado() {
  const params = new URLSearchParams();
  if (estado.busca) params.set("q", estado.busca);
  if (estado.categorias.size) params.set("cat", [...estado.categorias].map(slugCategoria).join(","));
  if (estado.lojas.size) params.set("loja", [...estado.lojas].join(","));
  Object.entries(estado.atributos).forEach(([k, v]) => { if (v.size) params.set("attr_" + k, [...v].join(",")); });
  if (estado.precoMin !== null) params.set("min", estado.precoMin);
  if (estado.precoMax !== null) params.set("max", estado.precoMax);
  if (estado.descontoMin) params.set("off", estado.descontoMin);
  if (estado.freteGratis) params.set("frete", "1");
  if (estado.comCupom) params.set("cupom", "1");
  if (estado.soFavoritos) params.set("fav", "1");
  if (estado.periodoHoras) params.set("periodo", estado.periodoHoras);
  if (estado.validadeFiltro) params.set("validade", estado.validadeFiltro);
  if (estado.mostrarInvalidas) params.set("invalidas", "1");
  if (estado.modoBusca && !estado.busca && !estado.categorias.size) params.set("todas", "1");
  if (estado.ordenar !== "relevancia") params.set("ordem", estado.ordenar);
  return params;
}
function urlDoEstado() {
  const params = paramsDoEstado();
  const gaveta = document.querySelector("#drawer-favoritos");
  const hash = gaveta && !gaveta.hidden ? "#favoritos" : "";
  return caminhoHome() + (params.toString() ? "?" + params : "") + hash;
}
function sincronizarURL() {
  const url = urlDoEstado();
  const atual = location.pathname + location.search + location.hash;
  const atualNormalizado = caminhoHome() + location.search + location.hash;
  try {
    if (!historicoPronto || aplicandoHistorico || url === atual || url === atualNormalizado) {
      const scrollAnterior = history.state && typeof history.state.scroll === "number" ? history.state.scroll : window.scrollY;
      history.replaceState({ drop50: true, scroll: aplicandoHistorico ? scrollAnterior : window.scrollY }, "", url);
      return;
    }
    /* guarda a posicao da entrada que estamos deixando */
    history.replaceState({ drop50: true, scroll: window.scrollY }, "", atual);
    history.pushState({ drop50: true, scroll: window.scrollY }, "", url);
  } catch {}
}
let _scrollTimer = null;
addEventListener("scroll", () => {
  if (!historicoPronto || aplicandoHistorico) return;
  clearTimeout(_scrollTimer);
  _scrollTimer = setTimeout(() => {
    try { history.replaceState({ drop50: true, scroll: window.scrollY }, "", location.pathname + location.search + location.hash); } catch {}
  }, 160);
}, { passive: true });
function lerURL() {
  const p = new URLSearchParams(location.search);
  estado.busca = (p.get("q") || "").trim();
  const input = $("#busca"); if (input) input.value = estado.busca;
  const catsParam = p.get("cat") ? p.get("cat").split(",").filter(Boolean) : [];
  const conhecidasCat = new Set([...CATEGORIAS_BASE, ...ofertas.map((o) => o.categoria)].map(slugCategoria));
  estado.categoriaInvalida = catsParam.find((c) => !conhecidasCat.has(slugCategoria(c))) || "";
  estado.categorias = new Set(catsParam.filter((c) => conhecidasCat.has(slugCategoria(c))).map(categoriaDoParam).filter(Boolean));
  estado.lojas = new Set(p.get("loja") ? p.get("loja").split(",").filter(Boolean) : []);
  estado.atributos = {};
  p.forEach((v, k) => { if (k.startsWith("attr_")) estado.atributos[k.slice(5)] = new Set(v.split(",").filter(Boolean)); });
  const num = (k) => { const n = Number(p.get(k)); return p.get(k) !== null && p.get(k) !== "" && Number.isFinite(n) ? Math.max(0, n) : null; };
  estado.precoMin = num("min"); estado.precoMax = num("max");
  avisoPrecoFaixa = "";
  if (estado.precoMin !== null && estado.precoMax !== null && estado.precoMin > estado.precoMax) {
    [estado.precoMin, estado.precoMax] = [estado.precoMax, estado.precoMin];
    avisoPrecoFaixa = `Faixa invertida no link: troquei pra ${moeda(estado.precoMin)} – ${moeda(estado.precoMax)}.`;
  }
  estado.descontoMin = num("off") || 0;
  estado.freteGratis = p.get("frete") === "1";
  estado.comCupom = p.get("cupom") === "1";
  estado.soFavoritos = p.get("fav") === "1";
  estado.periodoHoras = num("periodo");
  estado.validadeFiltro = ["24h", "com"].includes(p.get("validade")) ? p.get("validade") : "";
  estado.mostrarInvalidas = p.get("invalidas") === "1";
  estado.modoBusca = p.get("todas") === "1";
  estado.ordenar = ["menor-preco", "maior-preco", "maior-desconto", "recentes"].includes(p.get("ordem")) ? p.get("ordem") : "relevancia";
  const sel = $("#ordenar"); if (sel) sel.value = estado.ordenar;
}
function limparFiltros(opcoes = {}) {
  const o = typeof opcoes === "boolean" ? { manterBusca: opcoes } : opcoes;
  const y = window.scrollY;
  const catMantida = o.manterCategoria && estado.categorias.size ? [...estado.categorias].join(" + ") : "";
  if (!o.manterBusca) { estado.busca = ""; const i = $("#busca"); if (i) i.value = ""; }
  if (!o.manterCategoria) { estado.categorias.clear(); estado.categoriaInvalida = ""; }
  estado.lojas.clear();
  Object.values(estado.atributos).forEach((s) => s.clear());
  estado.precoMin = estado.precoMax = null; avisoPrecoFaixa = "";
  estado.descontoMin = 0;
  estado.freteGratis = estado.comCupom = estado.soFavoritos = estado.soPendentes = false;
  estado.validadeFiltro = "";
  estado.ordenar = "relevancia"; const selOrd = $("#ordenar"); if (selOrd) selOrd.value = "relevancia";
  estado.periodoHoras = null; estado.mostrarInvalidas = false;
  if (!o.manterCategoria && !o.manterBusca) estado.modoBusca = false;
  render();
  /* limpar permanece no contexto: mesma posicao, mesma categoria.
     So vai pro topo quem pediu explicitamente (marca/Inicio). */
  if (o.topo) window.scrollTo({ top: 0, behavior: o.suave ? "smooth" : "auto" });
  else requestAnimationFrame(() => window.scrollTo({ top: y, behavior: "auto" }));
  if (catMantida) toast(`Filtros limpos. Você continua em ${catMantida}.`);
}

/* ---------- favoritos ---------- */
function coracoesAoFavoritar(origem) {
  if (!origem || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const r = origem.getBoundingClientRect();
  for (let i = 0; i < 10; i++) {
    const c = document.createElement("span");
    c.className = "coracao-voa"; c.setAttribute("aria-hidden", "true");
    c.innerHTML = icon("heart-fill");
    c.style.left = (r.left + r.width / 2) + "px";
    c.style.top = (r.top + r.height / 2) + "px";
    c.style.setProperty("--dx", (Math.random() * 130 - 65) + "px");
    c.style.setProperty("--dy", (-70 - Math.random() * 70) + "px");
    c.style.setProperty("--giro", (Math.random() * 50 - 25) + "deg");
    c.style.animationDelay = (i * 55) + "ms"; c.style.width = c.style.height = (20 + Math.random() * 14) + "px";
    document.body.appendChild(c);
    setTimeout(() => c.remove(), 1600);
  }
}
function alternarFavorito(id, origem) {
  id = String(id);
  let lista = favoritos();
  const indice = lista.indexOf(id);
  const tinha = indice >= 0;
  const precosAntes = precosFavoritos();
  lista = tinha ? lista.filter((x) => x !== id) : [...lista, id];
  localStorage.setItem("drop:favoritos", JSON.stringify(lista));
  const precos = precosFavoritos();
  const oferta = ofertas.find((o) => o.id === id);
  if (tinha) delete precos[id];
  else if (oferta && oferta.preco !== null) precos[id] = oferta.preco;
  localStorage.setItem("drop:fav-precos", JSON.stringify(precos));
  /* polimento132: favoritar/desfavoritar sem toast/barra na tela;
     o coração e o contador já mostram o que aconteceu. */
  if (!tinha) { coracoesAoFavoritar(origem); try { window.DropPerfil?.registrarOlhada(oferta, { peso: 2 }); } catch {} }
  /* polimento82: sem re-render que pisca/desloca a grade; so o
     botao muda no lugar. Com filtro So favoritos, render mantendo
     a posicao de rolagem. */
  atualizarBotoesFav(id, !tinha);
  if (estado.soFavoritos) { const y = scrollY; render(); scrollTo(0, y); }
  renderFavoritos();
}
function atualizarBotoesFav(id, ativo) {
  document.querySelectorAll(`[data-fav="${CSS.escape(String(id))}"]`).forEach((b) => {
    b.classList.toggle("ativo", ativo);
    b.innerHTML = icon(ativo ? "heart-fill" : "heart");
    const rot = ativo ? "Desfavoritar" : "Favoritar";
    if (b.getAttribute("aria-label")) b.setAttribute("aria-label", b.getAttribute("aria-label").replace(/^(Desfavoritar|Favoritar)/, rot));
    if (b.title) b.title = rot;
  });
}
function favItemHTML(id, o, colecoes) {
  const atual = window.DropPerfil?.colecaoDe(id) || "";
  const seletor = colecoes.length ? `<label class="fav-colecao">Coleção
      <select data-fav-colecao="${esc(id)}" aria-label="Coleção deste favorito">
        <option value="" ${!atual ? "selected" : ""}>Sem coleção</option>
        ${colecoes.map((c) => `<option value="${esc(c.id)}" ${atual === c.id ? "selected" : ""}>${esc(c.nome)}</option>`).join("")}
      </select></label>` : "";
  if (!o) return `
    <div class="fav-item fav-saiu">
      <div class="fav-sem">${icon("heart")}</div>
      <div>
        <h3>${dadosFalharam ? "Não consegui carregar esta oferta agora" : "Esta oferta saiu do ar"}</h3>
        <p class="mini">${dadosFalharam ? "Confira a conexão e recarregue." : "Ela continua contada nos favoritos até você remover."}</p>
        ${seletor}
        <div class="fav-acoes"><button class="btn-sec" data-desfav="${esc(id)}" type="button">Remover</button></div>
      </div>
    </div>`;
  return `
    <div class="fav-item">
      ${o.imagem ? `<img src="${esc(o.imagem)}" alt="${esc(o.titulo)}" loading="lazy" decoding="async">` : `<div class="fav-sem">${icon(ICONE_CATEGORIA_HOME[o.categoria] || "bag")}</div>`}
      <div>
        <h3>${esc(o.titulo)}</h3>
        ${badgeLoja(o)} ${seloConferirHTML(o)}
        ${o.preco !== null ? `<div class="preco">${moeda(o.preco)}</div>` : ""}
        ${quedaFavorito(o) > 0 ? `<div class="queda-fav">Baixou ${moeda(quedaFavorito(o))} desde que tu salvou</div>` : ""}
        ${seletor}
        <div class="fav-acoes">
          <a class="btn btn-oferta" href="${esc(urlProduto(o))}">Ver produto ›</a>
          <button class="btn-sec" data-desfav="${esc(o.id)}" type="button">Remover</button>
        </div>
      </div>
    </div>`;
}
function renderFavoritos() {
  const ids = favoritos();
  const selo = $("#fav-count"); if (selo) selo.textContent = ids.length;
  const caixa = $("#lista-favoritos"); if (!caixa) return;
  if (!ofertasCarregadas) {
    caixa.innerHTML = `<div class="fav-carregando" role="status" aria-live="polite"><span class="fav-spinner" aria-hidden="true"></span><strong>Carregando favoritos…</strong><span>Buscando suas ofertas salvas.</span></div>`;
    return;
  }
  const { colecoes, mapa } = window.DropPerfil ? DropPerfil.colecoes() : { colecoes: [], mapa: {} };
  const lista = ids.map((id) => ({ id, oferta: ofertas.find((o) => o.id === id) || null }));
  if (!lista.length) {
    caixa.innerHTML = `<div class="vazio" style="box-shadow:none"><strong>Nenhum favorito ainda</strong>
        Use o coração de uma oferta pra salvar ela aqui e acompanhar se o preço baixa.
        <span class="vazio-acoes"><button type="button" class="btn btn-oferta" id="fav-voltar-ofertas">Voltar pras ofertas</button>
        <a class="btn-sec" href="cupons.html">Ver cupons</a></span></div>`;
  } else {
    /* polimento134: agrupado — colecoes proprias primeiro, depois
       por categoria do produto; sem colecao nunca some. */
    const grupos = [];
    for (const c of colecoes) {
      const itens = lista.filter(({ id }) => mapa[id] === c.id);
      grupos.push({ titulo: c.nome, colecao: c, itens });
    }
    const semColecao = lista.filter(({ id }) => !mapa[id] || !colecoes.some((c) => c.id === mapa[id]));
    const porCategoria = {};
    for (const item of semColecao) {
      const cat = item.oferta?.categoria || "Sem categoria";
      (porCategoria[cat] = porCategoria[cat] || []).push(item);
    }
    for (const cat of Object.keys(porCategoria).sort((a, b) => a.localeCompare(b, "pt-BR")))
      grupos.push({ titulo: cat, colecao: null, itens: porCategoria[cat] });
    caixa.innerHTML = `
      <form class="fav-nova-colecao" id="fav-nova-colecao">
        <label>Criar coleção<input name="nome" maxlength="40" placeholder="Ex.: Meu setup, Minha casa" required></label>
        <button class="btn btn-oferta" type="submit">Criar</button>
      </form>
      ${grupos.map((g) => `<section class="fav-grupo" aria-label="Favoritos: ${esc(g.titulo)}">
        <div class="fav-grupo-head"><h3>${esc(g.titulo)}</h3><span>${g.itens.length}</span>
        ${g.colecao ? `<span class="fav-grupo-acoes">
          <button type="button" data-col-renomear="${esc(g.colecao.id)}">Renomear</button>
          <button type="button" data-col-apagar="${esc(g.colecao.id)}">Apagar coleção</button></span>` : ""}</div>
        ${g.itens.length ? g.itens.map(({ id, oferta }) => favItemHTML(id, oferta, colecoes)).join("")
          : `<p class="mini">Coleção vazia — escolhe ela no seletor de um favorito.</p>`}
      </section>`).join("")}`;
  }
  $("#fav-voltar-ofertas")?.addEventListener("click", () => {
    abrirFavoritos(false);
    document.querySelector("#feed")?.scrollIntoView({ behavior: "smooth", block: "start" });
  });
  caixa.querySelector("#fav-nova-colecao")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const nome = String(new FormData(e.target).get("nome") || "").trim();
    if (window.DropPerfil?.criarColecao(nome)) renderFavoritos();
    else toast("Já tem uma coleção com esse nome.");
  });
  caixa.querySelectorAll("[data-fav-colecao]").forEach((sel) => sel.addEventListener("change", () => {
    window.DropPerfil?.atribuirColecao(sel.dataset.favColecao, sel.value);
    renderFavoritos();
  }));
  caixa.querySelectorAll("[data-col-renomear]").forEach((b) => b.addEventListener("click", () => {
    const atual = colecoes.find((c) => c.id === b.dataset.colRenomear);
    const nome = prompt("Nome da coleção:", atual?.nome || "");
    if (nome?.trim() && !window.DropPerfil?.renomearColecao(b.dataset.colRenomear, nome)) toast("Já tem uma coleção com esse nome.");
    renderFavoritos();
  }));
  caixa.querySelectorAll("[data-col-apagar]").forEach((b) => b.addEventListener("click", () => {
    const atual = colecoes.find((c) => c.id === b.dataset.colApagar);
    if (!confirm(`Apagar a coleção "${atual?.nome || ""}"? Os favoritos continuam salvos, só saem da coleção.`)) return;
    window.DropPerfil?.apagarColecao(b.dataset.colApagar);
    renderFavoritos();
  }));
  caixa.querySelectorAll("[data-desfav]").forEach((b) =>
    b.addEventListener("click", () => alternarFavorito(b.dataset.desfav)));
}
function abrirFavoritos(abrir, opcoes = {}) {
  const gaveta = $("#drawer-favoritos"), fundo = $("#drawer-bg");
  if (!gaveta || !fundo) return;
  gaveta.hidden = !abrir;
  fundo.hidden = !abrir;
  document.body.classList.toggle("gaveta-aberta", abrir);
  if (abrir) renderFavoritos();
  if (opcoes.push && historicoPronto && !aplicandoHistorico) sincronizarURL();
  else if (!abrir && location.hash === "#favoritos" && !aplicandoHistorico) {
    try { history.replaceState({ drop50: true, scroll: window.scrollY }, "", location.pathname + location.search); } catch {}
  }
}

/* ---------- WhatsApp / utilidades ---------- */
function textoWhats(o) {
  const d = descontoConfiavel(o);
  const linhas = ["🔥 " + o.titulo, ""];
  if (o.precoAntigo && d) linhas.push("De: " + moeda(o.precoAntigo));
  if (precoAConferir(o)) linhas.push("Preço a conferir na loja.");
  if (o.preco !== null) linhas.push("Por: *" + moeda(o.preco) + "*" + (d ? " (" + d + "% OFF)" : ""));
  if (o.freteGratis) linhas.push("🚚 Frete grátis");
  if (o.cupom?.codigo) {
    linhas.push("", "🎟️ *CUPOM: " + o.cupom.codigo + "*");
    linhas.push("👉 Usa o cupom *" + o.cupom.codigo + "* na hora de pagar pra garantir o desconto"
      + (o.cupom.descricao ? " (" + o.cupom.descricao + ")" : "")
      + (o.cupom.validade ? " — válido até " + o.cupom.validade : "") + ".");
  } else if (o.cupom?.descricao) linhas.push("🎟️ " + o.cupom.descricao);
  if (o.obs) linhas.push("", o.obs);
  linhas.push("", "🛒 " + o.link, "", "📲 Mais drops no canal: " + CANAL);
  return linhas.join("\n");
}
async function copiar(texto) {
  try { await navigator.clipboard.writeText(texto); }
  catch {
    const ta = document.createElement("textarea");
    ta.value = texto; document.body.appendChild(ta); ta.select();
    document.execCommand("copy"); ta.remove();
  }
  toast("Post copiado! Cola lá no canal.");
}
let toastTimer;
function toast(msg, rotuloAcao, acao) {
  const t = $("#toast");
  t.innerHTML = "";
  const span = document.createElement("span"); span.textContent = msg; t.appendChild(span);
  if (rotuloAcao && acao) {
    const b = document.createElement("button");
    b.type = "button"; b.className = "toast-acao"; b.textContent = rotuloAcao;
    b.addEventListener("click", () => { t.classList.remove("mostra"); clearTimeout(toastTimer); acao(); });
    t.appendChild(b);
  }
  t.classList.add("mostra");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("mostra"), rotuloAcao ? 6500 : 2600);
}

/* ---------- carrossel: transição suave, bolinhas clicáveis, arrastar ---------- */
function aplicarCarrosselOuFaixa() {
  const hero = document.querySelector(".hero-carrossel");
  const faixa = $("#faixa-aviso");
  if (hero) hero.hidden = !MOSTRAR_CARROSSEL;
  if (faixa) {
    faixa.hidden = MOSTRAR_CARROSSEL;
    if (!MOSTRAR_CARROSSEL) {
      faixa.href = urlV(FAIXA_AVISO.href);
      faixa.innerHTML = `<span>${icon(FAIXA_AVISO.icone || "tag")} ${esc(FAIXA_AVISO.texto)}</span><strong aria-hidden="true">→</strong>`;
    }
  }
}
function ligarCarrossel() {
  if (!MOSTRAR_CARROSSEL) return;
  const trilho = $("#slides");
  if (!trilho) return;
  let slidesVisiveis = () => [...trilho.children].filter((sl) => !sl.hidden);
  let total = slidesVisiveis().length;
  let atual = 0, timer = null, arrastando = false, inicioX = 0, deltaX = 0, suprimirCliqueAte = 0;
  let dots = [];
  const montarDots = () => { total = slidesVisiveis().length; $("#car-dots").innerHTML = Array.from({ length: total }, (_, i) =>
    `<button type="button" data-dot="${i}" class="${i === atual ? "ativo" : ""}" aria-label="Ir pro slide ${i + 1}"></button>`).join("");
    dots = [...$("#car-dots").querySelectorAll("[data-dot]")];
    dots.forEach((d) => d.addEventListener("click", () => { ir(Number(d.dataset.dot)); d.blur(); })); };
  montarDots();
  addEventListener("drop:hero-anuncio", () => { montarDots(); pintar(); });
  const pintar = () => {
    trilho.style.transform = `translateX(calc(${-atual * 100}% + ${arrastando ? deltaX : 0}px))`;
    dots.forEach((d, j) => { d.classList.toggle("ativo", atual === j); if (atual === j) d.setAttribute("aria-current", "true"); else d.removeAttribute("aria-current"); });
    slidesVisiveis().forEach((sl, j) => { const ativo = atual === j; sl.classList.toggle("slide-ativo", ativo);
      sl.setAttribute("aria-hidden", String(!ativo)); if ("inert" in sl) sl.inert = !ativo; });
  };
  const ir = (i) => { atual = (i + total) % total; pintar(); reiniciar(); };
  const reiniciar = () => { clearInterval(timer); timer = setInterval(() => { const h=trilho.closest(".hero-carrossel"); if (!document.hidden && !arrastando && !h?.matches(":hover")) ir(atual + 1); }, 5000); };
  document.querySelectorAll("[data-hero-nav]").forEach((b) => b.addEventListener("click", () => { ir(atual + Number(b.dataset.heroNav)); b.blur(); }));
  trilho.addEventListener("pointerdown", (e) => {
    arrastando = true; inicioX = e.clientX; deltaX = 0;
  });
  trilho.addEventListener("pointermove", (e) => { if (!arrastando) return; deltaX = e.clientX - inicioX;
    if (Math.abs(deltaX) > 8 && !trilho.classList.contains("arrastando")) { trilho.classList.add("arrastando"); try { trilho.setPointerCapture(e.pointerId); } catch {} }
    if (trilho.classList.contains("arrastando")) pintar(); });
  const soltar = () => {
    if (!arrastando) return;
    arrastando = false; trilho.classList.remove("arrastando");
    if (Math.abs(deltaX) > 8) suprimirCliqueAte = Date.now() + 350; else deltaX = 0;
    if (Math.abs(deltaX) > Math.min(90, trilho.clientWidth * .14)) atual = (atual + (deltaX < 0 ? 1 : -1) + total) % total;
    deltaX = 0; pintar(); reiniciar();
  };
  trilho.addEventListener("pointerup", soltar);
  trilho.addEventListener("pointercancel", soltar);
  trilho.addEventListener("dragstart", (e) => e.preventDefault());
  /* soltar o arrasto não vira clique (nem favorita/abre sem querer) */
  trilho.addEventListener("click", (e) => {
    if (Date.now() < suprimirCliqueAte) { e.preventDefault(); e.stopPropagation(); suprimirCliqueAte = 0; }
  }, true);
  const heroEl = trilho.closest(".hero-carrossel");
  let pausaAte = 0;
  const pausar = (ms = 1500) => { clearInterval(timer); pausaAte = Date.now() + ms;
    const tentar = () => { if (Date.now() < pausaAte) return;
      if (heroEl?.matches(":hover")) { setTimeout(tentar, 800); return; } reiniciar(); };
    setTimeout(tentar, ms + 50); };
  heroEl?.addEventListener("mouseenter", () => { clearInterval(timer); pintar(); });
  heroEl?.addEventListener("mouseleave", () => { pintar(); reiniciar(); });
  window.addEventListener("resize", pintar);
  heroEl?.addEventListener("focusin", () => clearInterval(timer));
  heroEl?.addEventListener("focusout", () => pausar(1500));
  heroEl?.addEventListener("pointerdown", () => pausar(1500), { passive: true });
  heroEl?.addEventListener("touchstart", () => pausar(1500), { passive: true });
  pintar(); reiniciar();
}

/* ---------- render geral ---------- */
function render(reconstruirFiltros = true) {
  if (reconstruirFiltros) renderFiltros();
  renderCatnav();
  renderChips();
  renderFeed();
  const selo = $("#fav-count"); if (selo) selo.textContent = favoritos().length;
  /* estado ativo unico: Inicio so na vitrine sem filtro/categoria;
     com categoria, so a categoria; em Todas, so Todas. */
  const inicio = document.querySelector('.mainnav-link[data-nav-inicio]');
  if (inicio) {
    const ativo = !filtrando() && estado.ordenar === "relevancia";
    inicio.classList.toggle("ativa", ativo);
    if (ativo) inicio.setAttribute("aria-current", "page"); else inicio.removeAttribute("aria-current");
  }
}
function renderCatnav() {
  const validasNav = ofertasValidasDistintas();
  const qtdCat = (c) => validasNav.filter((o) => o.categoria === c).length;
  const cats = ["Todas", ...new Set([...CATEGORIAS_BASE, ...ofertas.map((o) => o.categoria)])]
    .filter((c) => c === "Todas" || qtdCat(c) > 0 || estado.categorias.has(c));
  const ICONE_CAT = ICONE_CATEGORIA_HOME;
  const todasAtiva = !estado.categorias.size && estado.modoBusca && !estado.busca && !estado.lojas.size;
  $("#catnav").innerHTML = cats.map((c) =>
    `<button type="button" data-navcat="${esc(c)}" aria-pressed="${c === "Todas" ? todasAtiva : estado.categorias.has(c)}" class="${c === "Todas" ? "cat-todas " : ""}${(c === "Todas" && todasAtiva) || estado.categorias.has(c) ? "ativa" : ""}"><span class="cat-icone">${icon(c === "Todas" ? "menu" : (ICONE_CAT[c] || "tag"))}</span>${esc(c)}${c === "Todas" ? "" : ` <small>${qtdCat(c)}</small>`}</button>`).join("");
  const nav = $("#catnav");
  /* polimento132: sem seta nas categorias, arrasta/rola */
  const ativa = nav.querySelector("button.ativa");
  if (ativa) { /* chip ativo inteiro visivel, sem cortar o primeiro (justify center + overflow cortava) */
    const ini = ativa.offsetLeft, fim = ini + ativa.clientWidth, visIni = nav.scrollLeft + 28, visFim = nav.scrollLeft + nav.clientWidth - 28;
    if (ini < visIni) nav.scrollTo({ left: Math.max(0, ini - 28), behavior: "smooth" });
    else if (fim > visFim) nav.scrollTo({ left: fim - nav.clientWidth + 28, behavior: "smooth" });
  }
  $("#catnav").querySelectorAll("[data-navcat]").forEach((b) => b.addEventListener("click", () => {
    if (b.dataset.navcat === "Todas") { estado.categorias = new Set(); estado.modoBusca = true; }
    else { estado.categoriaInvalida = ""; estado.categorias = new Set([b.dataset.navcat]); estado.busca = ""; const inp = $("#busca"); if (inp) inp.value = ""; registrarEvento("categoria", { categoria: b.dataset.navcat }); }
    render();
    irTopoCategoria();
  }));
}

async function carregarAnuncios() {
  const cfg = window.DROP_SUPABASE;
  if (!cfg?.url || !cfg?.publishableKey) return;
  try {
    const r = await fetch(cfg.url + "/rest/v1/anuncios?select=*&order=prioridade.desc,criado_em.desc&limit=4", {
      headers: { apikey: cfg.publishableKey, Authorization: "Bearer " + cfg.publishableKey },
    });
    if (!r.ok) return;
    const anuncios = await r.json();
    const topo = anuncios.find((a) => a.posicao === "topo") || anuncios[0];
    if (!topo) return;
    const el = $("#anuncio-topo");
    el.innerHTML = `<a class="anuncio-card" href="${esc(topo.link)}" target="_blank" rel="noopener sponsored" data-anuncio="${topo.id}">
      ${topo.imagem_url ? `<img src="${esc(topo.imagem_url)}" alt="${esc(topo.titulo||"Oferta")}" loading="lazy" decoding="async">` : icon("tag")}
      <span><span class="anuncio-tag">Publicidade</span><h3>${esc(topo.titulo)}</h3><p>${esc(topo.descricao || "")}</p></span>
    </a>`;
    el.hidden = false;
    el.querySelector("[data-anuncio]").addEventListener("click", () => {
      fetch(cfg.url + "/rest/v1/anuncio_cliques", {
        method: "POST", keepalive: true,
        headers: { apikey: cfg.publishableKey, Authorization: "Bearer " + cfg.publishableKey, "Content-Type": "application/json" },
        body: JSON.stringify({ anuncio_id: topo.id }),
      }).catch(() => {});
    });
  } catch { /* sem anúncio, sem problema */ }
}

function ligarReveal() {
  window.__reveal = ligarRevealInterno;
  ligarRevealInterno();
}
function ligarRevealInterno() {
  const io = new IntersectionObserver((entradas) => {
    entradas.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("visivel"); io.unobserve(e.target); } });
  }, { threshold: 0, rootMargin: "240px 0px" });
  setTimeout(() => document.querySelectorAll(".reveal:not(.visivel)").forEach((el) => {
    const r = el.getBoundingClientRect(); if (r.top < innerHeight + 400) el.classList.add("visivel"); }), 900);
  document.querySelectorAll(".secao,.cat-tile,.cupom-box,.anuncio-card").forEach((el) => {
    el.classList.add("reveal"); io.observe(el);
  });
}

/* ---------- faixa de diferencial, cupom no topo e datas fortes ---------- */
function cuponsAtivosTodos() {
  /* MESMA regra de cupons.html: vale cupom com codigo OU link de ativacao,
     dedupe por codigo/link + loja. Badge, faixa e secao contam daqui. */
  const mapa = new Map();
  const valido = (c) => c && (c.codigo || c.link || c.linkAtivar) && c.status !== "expirado" && c.ativo !== false
    && (!c.validade || new Date(c.validade) >= new Date());
  const chave = (c) => (c.codigo || c.link || c.linkAtivar) + "|" + (c.loja || "");
  /* Fonte unica com cupons.html: __cupons__ primeiro (ja vem na frente de
     `cupons`), depois ofertas.json, depois cupom colado em oferta.
     Dedupe: o primeiro vence. Ordenacao identica nas duas paginas. */
  for (const c of cupons) if (valido(c) && !mapa.has(chave(c))) mapa.set(chave(c), c);
  for (const o of ofertas) if (valido(o.cupom) && !mapa.has(chave({ ...o.cupom, loja: o.loja }))) mapa.set(chave({ ...o.cupom, loja: o.loja }), { ...o.cupom, loja: o.loja });
  const valor = (c) => parseFloat(String(c.desconto || c.valor || "").replace(/[^0-9,]/g, "").replace(",", ".")) || 0;
  return [...mapa.values()].sort((a, b) => valor(b) - valor(a)
    || String(a.validade || "9999").localeCompare(String(b.validade || "9999")));
}
function cupomContextoHTML(c) {
  const minimo = c.minimo || c.compraMinima || c.valorMinimo;
  const condicoes = c.condicoes || c.condicao || c.regras || c.categoria;
  const validadeOk = c.validade && Number.isFinite(new Date(c.validade).getTime());
  const validade = validadeOk
    ? "Válido até " + new Date(c.validade).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })
      + " às " + new Date(c.validade).toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" }) : "";
  const faltam = [!validadeOk && "validade", !minimo && "compra mínima", !condicoes && "condições"].filter(Boolean);
  const ausencia = faltam.length
    ? "A loja não informou " + faltam.join(", ") + " aqui — confira antes de fechar." : "";
  const comoUsar = c.codigo ? "Copie o código e cole na loja na hora de pagar."
    : (c.linkAtivar || c.link) ? "Ative na loja antes de fechar a compra." : "";
  return [minimo ? "Compra mínima: " + minimo : "", condicoes, validade, ausencia, comoUsar]
    .filter(Boolean).map((t) => `<p class="cupom-ctx">${esc(t)}</p>`).join("");
}
function proximaDataForte(hoje = new Date()) {
  const domingo = (ano, mes, n) => { const d = new Date(ano, mes, 1); d.setDate(1 + ((7 - d.getDay()) % 7) + (n - 1) * 7); return d; };
  const blackFriday = (ano) => { const d = new Date(ano, 10, 30); d.setDate(30 - ((d.getDay() + 2) % 7)); return d; };
  const eventos = (ano) => [
    ["Volta às aulas", new Date(ano, 0, 10)],
    ["Dia do Consumidor", new Date(ano, 2, 15)],
    ["Dia das Mães", domingo(ano, 4, 2)],
    ["Dia dos Namorados", new Date(ano, 5, 12)],
    ["Volta às aulas", new Date(ano, 6, 10)],
    ["Dia dos Pais", domingo(ano, 7, 2)],
    ["Dia das Crianças", new Date(ano, 9, 12)],
    ["Black Friday", blackFriday(ano)],
    ["Natal", new Date(ano, 11, 25)],
  ];
  const inicio = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
  const todos = [...eventos(hoje.getFullYear()), ...eventos(hoje.getFullYear() + 1)]
    .filter(([, d]) => d >= inicio).sort((a, b) => a[1] - b[1]);
  const [nome, data] = todos[0];
  return { nome, data, dias: Math.round((data - inicio) / 86400e3) };
}
function renderHeroOferta() {
  const slide = document.querySelector(".hero-oferta"); if (!slide) return;
  const virada = /churrasqueira|air fryer|fritadeira|caixa de som|som|cooler|geladeira|fogão|forno|panela|taça|copo|festa|ilumina|led|ventilador|ar-condicionado/i;
  const faxina = /esfreg|mop|aspirador|limpeza|vassoura/i;
  const top = ofertas.filter((o) => ofertaAtiva(o) && o.imagem && desconto(o) > 0 && o.loja !== "shopee"
      && !faxina.test(o.titulo || "") && virada.test(o.titulo || ""))
    .sort((a, b) => desconto(b) - desconto(a) || a.preco - b.preco)[0];
  if (!top) return;
  const linkAtual = slide.querySelector(".hero-produto")?.getAttribute("href") || "";
  if (linkAtual && urlProduto(top).includes(linkAtual.replace("https://", ""))) return;
  const titulo = $("#hero-oferta-titulo"), preco = slide.querySelector(".hero-preco");
  const nome = (window.dropLimparTitulo ? window.dropLimparTitulo(top.titulo) : top.titulo).split(/\s[-–,]\s/)[0].split(/\s+(?:Sem|Com|Para|Pra)\s+/i)[0].split(/\s+/).slice(0, 3).join(" ");
  if (titulo) titulo.innerHTML = esc(nome) + "<br><span>" + desconto(top) + "% OFF</span>";
  if (preco) preco.innerHTML = (top.precoAntigo ? "<s>" + moeda(top.precoAntigo) + "</s> " : "") + "<strong>" + moeda(top.preco) + "</strong>";
  slide.querySelectorAll("a[href]").forEach((a) => { a.href = urlProduto(top); });
  const img = slide.querySelector(".hero-produto img");
  if (img) { img.src = top.imagem; img.alt = top.titulo; }
  const visual = slide.querySelector(".hero-produto");
  if (visual) visual.setAttribute("aria-label", "Ver oferta de " + top.titulo);
  const off = slide.querySelector(".hero-off"); if (off) off.textContent = "-" + desconto(top) + "%";
}
function renderFrescor() { const el = $("#frescor"); if (el) { el.hidden = true; el.textContent = ""; } }
function renderDiferencial() {
  const ativos = cuponsAtivosTodos();
  const badge = $("#nav-cupons-count");
  if (badge) { badge.textContent = ativos.length; badge.hidden = !ativos.length; }
}
function renderCupomBanner() {
  const el = $("#cupom-banner");
  const ativos = cuponsAtivosTodos();
  if (!el) return;
  if (!ativos.length) { el.hidden = true; return; }
  const c = ativos[0];
  const lojaCupom = (LOJAS[c.loja] || {}).nome || c.loja || "";
  const valorCupom = c.desconto || c.valor || "";
  el.innerHTML = `<div class="cupom-banner-in">${icon("ticket")}
    <span><strong>${ativos.length} ${ativos.length === 1 ? "cupom cadastrado" : "cupons cadastrados"}:</strong> ${esc([valorCupom, lojaCupom, c.descricao].filter(Boolean).join(" — ") || "desconto na loja")}<small class="cupom-banner-ctx">${esc([c.validade && Number.isFinite(new Date(c.validade).getTime()) ? "válido até " + new Date(c.validade).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }) : "", (c.minimo || c.compraMinima || c.valorMinimo) ? "compra mínima: " + (c.minimo || c.compraMinima || c.valorMinimo) : "", (c.condicoes || c.condicao || c.regras) || ""].filter(Boolean).join(" · ") || "validade, mínimo e condições a conferir na loja")}</small></span>
    ${c.codigo ? `<button type="button" class="cupom-codigo grande" data-cupom-banner="${esc(c.codigo)}" aria-label="Copiar código do cupom">${icon('copy')} ${esc(c.codigo)} · copiar</button>`
      : (c.linkAtivar || c.link) ? `<a class="cupom-ativar" href="${esc(c.linkAtivar || c.link)}" target="_blank" rel="noopener sponsored">Ativar na loja ›</a>` : ""}
    <a class="cupom-ver-todos" href="${urlV("cupons.html")}">Ver todos os cupons ›</a></div>`;
  el.hidden = false;
  ligarCopiarCupom();
}

/* Busca com sugestões (inspirado no Buscapé): produto, foto e preço enquanto digita */
function ligarSugestoes() {
  const input = $("#busca"), form = $("#search-form");
  if (!input || !form) return;
  /* Dropdown fora do header/form (body + fixed): nenhum overflow/stacking
     de ancestral esconde a sugestão. Digitar SÓ mostra o dropdown —
     sem filtrar, sem mudar URL, sem rolar. Enter/clique filtra e rola. */
  document.querySelectorAll(".sugestoes").forEach((e) => e.remove());
  const caixa = document.createElement("div");
  caixa.className = "sugestoes"; caixa.hidden = true;
  caixa.setAttribute("role", "listbox"); caixa.id = "sugestoes-busca";
  input.setAttribute("aria-expanded", "false");
  input.setAttribute("aria-controls", "sugestoes-busca");
  document.body.appendChild(caixa);
  let indiceAtivo = -1;
  let suprimir = false; /* Escape fechou: so reabre digitando/seta/foco novo */
  const itens = () => [...caixa.querySelectorAll("[data-sug]")];
  const pintarAtivo = () => {
    itens().forEach((b, i) => {
      b.classList.toggle("ativa", i === indiceAtivo);
      b.setAttribute("aria-selected", String(i === indiceAtivo));
    });
    const ativo = itens()[indiceAtivo];
    if (ativo) { input.setAttribute("aria-activedescendant", ativo.id); ativo.scrollIntoView({ block: "nearest" }); }
    else input.removeAttribute("aria-activedescendant");
  };
  const fechar = () => { caixa.hidden = true; indiceAtivo = -1; pintarAtivo(); input.setAttribute("aria-expanded", "false"); };
  window.__fecharSugestoes = fechar;
  const posicionar = () => {
    const r = form.getBoundingClientRect();
    const largura = Math.min(Math.max(r.width, 560), innerWidth - 16);
    caixa.style.width = largura + "px";
    caixa.style.left = Math.min(Math.max(8, r.left), Math.max(8, innerWidth - largura - 8)) + "px";
    caixa.style.top = (r.bottom + 8) + "px";
  };
  const lerRecentes = () => {
    let hist = []; try { hist = JSON.parse(localStorage.getItem("drop:buscas") || "[]"); } catch {}
    const vistos = new Set(); const limpos = [];
    for (const h of Array.isArray(hist) ? hist : []) {
      const termo = String(h || "").trim(); const chave = semAcento(termo);
      if (!termo || vistos.has(chave)) continue;
      vistos.add(chave); limpos.push(termo);
    }
    return limpos.slice(0, 6);
  };
  const escolher = (termo) => {
    input.value = termo; estado.busca = String(termo).trim();
    if (estado.busca) registrarEvento("busca", { termo: estado.busca });
    fechar(); render(); irProsResultados();
  };
  const mostrar = () => {
    if (suprimir) return;
    const q = semAcento(input.value.trim());
    indiceAtivo = -1;
    if (!q) { /* foco vazio: recentes removiveis + categorias em alta */
      const hist = lerRecentes();
      const populares = [...new Set(ofertas.filter(ofertaAtiva).map((o) => o.categoria))]
        .filter((c) => !hist.some((h) => semAcento(h) === semAcento(c))).slice(0, 5);
      if (!hist.length && !populares.length) return fechar();
      caixa.innerHTML =
        (hist.length ? `<div class="sug-cabeca-linha"><p class="sug-cabeca">Buscas recentes</p><button type="button" class="sug-limpar" data-limpar-recentes>Limpar tudo</button></div>` +
          hist.map((termo) => `<div class="sug-recente"><button type="button" class="sugestao sugestao-termo" role="option" aria-selected="false" data-sug="${esc(termo)}"><span class="sug-txt">${esc(termo)}</span></button><button type="button" class="sug-remover" data-remover-recente="${esc(termo)}" aria-label="Remover busca recente ${esc(termo)}" title="Remover">${icon("x")}</button></div>`).join("") : "") +
        (populares.length ? `<p class="sug-cabeca">Categorias em alta</p>` +
          populares.map((c) => `<button type="button" class="sugestao sugestao-termo" role="option" aria-selected="false" data-sug="${esc(c)}"><span class="sug-txt">${esc(c)}</span></button>`).join("") : "");
      posicionar(); caixa.hidden = false; input.setAttribute("aria-expanded", "true"); ligarCliques(); return;
    }
    if (q.length < 2) return fechar();
    const achadas = ofertasDistintas().filter((o) => ofertaAtiva(o) &&
      semAcento(o.titulo + " " + o.categoria + " " + (o.marca || "")).includes(q)).slice(0, 6);
    if (!achadas.length) return fechar();
    caixa.innerHTML = achadas.map((o) => `<button type="button" class="sugestao" role="option" aria-selected="false" data-sug="${esc(o.titulo)}">
      <span class="sug-thumb">${o.imagem ? `<img src="${esc(o.imagem)}" alt="" loading="eager" decoding="async" referrerpolicy="no-referrer" onerror="this.remove();this.parentNode.classList.add('sem-foto')">` : ""}<span class="sug-thumb-icone" aria-hidden="true">${icon(ICONE_CATEGORIA_HOME[o.categoria] || "bag")}</span></span>
      <span class="sug-txt">${esc(o.titulo)}<small>${esc(lojaDe(o).nome)} · ${esc(o.categoria)}${precoAConferir(o) ? " · preço a conferir" : ""}</small></span>
      ${o.preco !== null ? `<strong>${moeda(o.preco)}</strong>` : ""}</button>`).join("");
    posicionar(); caixa.hidden = false; input.setAttribute("aria-expanded", "true");
    ligarCliques();
  };
  const ligarCliques = () => {
    itens().forEach((b, i) => {
      b.id = "sug-" + i;
      b.addEventListener("mousedown", (e) => { e.preventDefault(); escolher(b.dataset.sug); });
      b.addEventListener("mouseenter", () => { indiceAtivo = i; pintarAtivo(); });
    });
    caixa.querySelectorAll("[data-remover-recente]").forEach((b) => b.addEventListener("mousedown", (e) => {
      e.preventDefault(); e.stopPropagation();
      const chave = semAcento(b.dataset.removerRecente);
      try { localStorage.setItem("drop:buscas", JSON.stringify(lerRecentes().filter((h) => semAcento(h) !== chave))); } catch {}
      mostrar(); input.focus();
    }));
    caixa.querySelector("[data-limpar-recentes]")?.addEventListener("mousedown", (e) => {
      e.preventDefault(); e.stopPropagation();
      try { localStorage.removeItem("drop:buscas"); } catch {}
      mostrar(); input.focus();
    });
  };
  input.addEventListener("input", () => {
    suprimir = false;
    if (!input.value.trim() && estado.busca) { estado.busca = ""; render(); }
    mostrar();
  });
  input.addEventListener("focus", () => { suprimir = false; mostrar(); });
  /* sair do campo (Tab/clique fora) fecha; foco dentro do painel, nao */
  form.addEventListener("focusout", (e) => {
    if (!form.contains(e.relatedTarget) && !caixa.contains(e.relatedTarget)) fechar();
  });
  input.addEventListener("blur", () => setTimeout(() => {
    if (!form.contains(document.activeElement) && !caixa.contains(document.activeElement)) fechar();
  }, 0));
  input.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      /* Escape fecha preservando o texto digitado */
      e.preventDefault(); e.stopPropagation(); suprimir = true; fechar(); return;
    }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (caixa.hidden) { suprimir = false; mostrar(); }
      const lista = itens(); if (!lista.length) return;
      indiceAtivo = e.key === "ArrowDown"
        ? (indiceAtivo + 1) % lista.length
        : (indiceAtivo - 1 + lista.length) % lista.length;
      pintarAtivo(); return;
    }
    if (e.key === "Enter" && !caixa.hidden && indiceAtivo >= 0 && itens()[indiceAtivo]) {
      e.preventDefault(); escolher(itens()[indiceAtivo].dataset.sug);
    }
  });
  form.addEventListener("submit", fechar);
  document.addEventListener("click", (e) => { if (!form.contains(e.target) && !caixa.contains(e.target)) fechar(); });
  addEventListener("resize", () => { if (!caixa.hidden) posicionar(); });
  addEventListener("scroll", () => { if (!caixa.hidden) posicionar(); }, { passive: true });
}
/* Buscas em alta: categorias com oferta + maiores descontos, um clique */
function renderAchadinhos() {
  const el = $("#achadinhos-lojas"); if (!el) return;
  const porLoja = [...new Set(ofertas.map((o) => o.loja))].map((loja) => {
    const daLoja = ofertasValidasDistintas().filter((o) => o.loja === loja);
    return { loja, nome: lojaDe(daLoja[0] || { loja }).nome, maior: Math.max(0, ...daLoja.filter(destaqueCredivel).map(descontoConfiavel)), n: daLoja.length };
  }).filter((x) => x.n > 0 && x.loja !== "shopee").sort((a, b) => b.maior - a.maior);
  if (!porLoja.length) { el.hidden = true; return; }
  el.innerHTML = `<div class="secao-head"><h2>Achadinhos pra virada</h2></div>
    <div class="circulos-lojas">${porLoja.map((x) => `<button type="button" class="circulo-loja" data-loja-circ="${esc(x.loja)}" aria-label="Ofertas ${esc(x.nome)}">
      <span class="circulo loja-${esc(x.loja)}"><span class="circulo-badge ${esc((LOJAS[x.loja]||{}).classe || x.loja)}">${(window.DROP_LOGOS_LOJAS||{})[x.loja] ? `<img src="${(window.DROP_LOGOS_LOJAS||{})[x.loja]}" alt="" loading="lazy" decoding="async" onload="this.classList.add('ok')" onerror="this.parentNode.textContent='${esc((LOJAS[x.loja]||{}).sigla || "")}'">` : esc((LOJAS[x.loja]||{}).sigla || x.nome.slice(0,2).toUpperCase())}</span></span>
      <span class="circulo-off">${x.maior ? `até ${x.maior}% OFF` : `${x.n} ofertas`}</span></button>`).join("")}</div>`;
  el.hidden = filtrando();
  el.querySelectorAll("[data-loja-circ]").forEach((b) => b.addEventListener("click", () => {
    estado.lojas = new Set([b.dataset.lojaCirc]); estado.modoBusca = true; render(); irProsResultados();
  }));
}
function renderEmAlta() {
  const el = $("#em-alta"); if (!el) return;
  const temCupom = ofertas.some((o) => cupomAplicavel(o));
  el.innerHTML = `<span class="em-alta-rotulo">${icon("flame")} Em alta:</span>` +
    `<span class="chips-rapidos">
       <button type="button" data-rapido="menor" class="${estado.ordenar==="menor-preco"?"ativo":""}" aria-pressed="${estado.ordenar==="menor-preco"}">Menor preço</button>
       <button type="button" data-rapido="desconto" class="${estado.ordenar==="maior-desconto"?"ativo":""}" aria-pressed="${estado.ordenar==="maior-desconto"}">Maior desconto</button>
       ${ofertas.some((o) => o.freteGratis) ? `<button type="button" data-rapido="frete" class="${estado.freteGratis?"ativo":""}" aria-pressed="${estado.freteGratis}">Frete grátis</button>` : ""}
       ${temCupom ? `<button type="button" data-rapido="cupom" class="${estado.comCupom?"ativo":""}" aria-pressed="${estado.comCupom}">Com cupom</button>` : ""}
     </span>`;
  el.querySelectorAll("[data-rapido]").forEach((b) => b.addEventListener("click", () => {
    const tipo = b.dataset.rapido;
    if (tipo === "menor") estado.ordenar = estado.ordenar === "menor-preco" ? "relevancia" : "menor-preco";
    if (tipo === "desconto") estado.ordenar = estado.ordenar === "maior-desconto" ? "relevancia" : "maior-desconto";
    if (tipo === "frete") estado.freteGratis = !estado.freteGratis;
    if (tipo === "cupom") estado.comCupom = !estado.comCupom;
    estado.modoBusca = filtrando() || estado.ordenar !== "relevancia";
    const sel = $("#ordenar"); if (sel) sel.value = estado.ordenar;
    render(); if (!filtrando() && estado.ordenar === "relevancia") window.scrollTo({ top: 0, behavior: "auto" });
  }));
  el.hidden = false;
}

async function init() {
  lerURL();
  if (avisoPrecoFaixa) setTimeout(() => toast(avisoPrecoFaixa), 400);
  if (location.hash === "#favoritos") abrirFavoritos(true);
  /* Voltar/Avancar do navegador: restaura estado da URL + rolagem
     guardada na entrada, sem empilhar passo novo. */
  addEventListener("popstate", (e) => {
    aplicandoHistorico = true;
    lerURL();
    if (location.hash === "#favoritos") abrirFavoritos(true); else abrirFavoritos(false);
    render();
    const y = e.state && typeof e.state.scroll === "number" ? e.state.scroll : 0;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      window.scrollTo({ top: y, behavior: "auto" });
      setTimeout(() => { aplicandoHistorico = false; }, 220);
    }));
  });
  /* origem do detalhe: clicar num produto guarda categoria/rolagem
     pra voltar exatamente pra ca (botao do navegador ou Voltar). */
  document.addEventListener("click", (e) => {
    const a = e.target.closest?.('a[href*="produto.html"]');
    if (!a || e.defaultPrevented) return;
    try { sessionStorage.setItem("drop:origem-produto", JSON.stringify({
      url: location.pathname + location.search, scroll: window.scrollY,
      categoria: [...estado.categorias][0] || "", busca: estado.busca, quando: Date.now(),
    })); } catch {}
  }, true);
  const feedEl = $("#feed");
  if (feedEl && !feedEl.innerHTML.trim()) feedEl.innerHTML = `<div class="skeleton-grade" aria-hidden="true">${'<div class="skeleton-card"><span class="sk-img"></span><span class="sk-linha larga"></span><span class="sk-linha"></span><span class="sk-linha curta"></span><span class="sk-preco"></span></div>'.repeat(8)}</div><p class="carregando-txt">Garimpando as ofertas…</p>`;
  try {
    const r = await fetch("ofertas.json?v=" + Date.now());
    const dados = await r.json();
    if (Array.isArray(dados)) {
      ofertas = dados.map(normalizar);
    } else {
      LOJAS = { ...LOJAS_PADRAO }; for (const [k, v] of Object.entries(dados.lojas || {})) LOJAS[k] = { ...(LOJAS_PADRAO[k] || {}), ...Object.fromEntries(Object.entries(v || {}).filter(([, x]) => x)) };
      ofertas = (dados.ofertas || []).map(normalizar);
      cupons = dados.cupons || [];
    }
  } catch { ofertas = []; }
  const falhouDados = () => !ofertas.length;
  /* ofertas coladas pelo dashboard (Supabase) entram junto das do ofertas.json */
  try {
    const cfg = window.DROP_SUPABASE;
    if (cfg?.url && cfg?.publishableKey) {
      const r = await fetch(cfg.url + "/rest/v1/ofertas_site?select=*&order=criado_em.desc&limit=500", {
        headers: { apikey: cfg.publishableKey, Authorization: "Bearer " + cfg.publishableKey },
      });
      if (r.ok) {
        const brutas = await r.json();
        const cfgCupons = brutas.find((o) => o.id === "__cupons__");
        try { const lista = JSON.parse(cfgCupons?.titulo || "[]"); if (Array.isArray(lista)) cupons = [...lista.filter((c) => c && c.codigo && c.ativo !== false), ...cupons]; } catch {}
        const cfgCats = brutas.find((o) => o.id === "__categorias__");
        try { const extras = JSON.parse(cfgCats?.titulo || "[]"); if (Array.isArray(extras)) CATEGORIAS_BASE = [...new Set([...CATEGORIAS_BASE, ...extras.filter((c) => typeof c === "string" && c.trim() && c !== "Outros")])]; } catch {}
        /* polimento132: banco e a fonte que o bot atualiza. Expirada no
           banco derruba ate a copia do ofertas.json; preco do banco
           vence o preco velho do JSON no mesmo link. */
        const mortas = new Set(brutas.filter((o) => ["expirada","invalida","oculta"].includes(o.status)).map((o) => o.link));
        ofertas = ofertas.filter((o) => !mortas.has(o.link));
        const doBanco = brutas.filter((o) => !String(o.id || "").startsWith("__") && o.status !== "pendente" && o.status !== "erro" && o.status !== "expirada" && o.status !== "invalida" && o.status !== "oculta").map(normalizar);
        const porLink = new Map(ofertas.map((o) => [o.link, o]));
        for (const b of doBanco) {
          const existente = porLink.get(b.link);
          if (existente) { existente.preco = b.preco; existente.precoAntigo = b.precoAntigo ?? existente.precoAntigo; existente.status = b.status; if (b.ultimaVerificacao) existente.ultimaVerificacao = b.ultimaVerificacao; if (!existente.imagem && b.imagem) existente.imagem = b.imagem; }
          else { ofertas.unshift(b); porLink.set(b.link, b); }
        }
        try { const mapa = await (await fetch("avaliacoes.json?t=" + Date.now())).json();
          for (const o of ofertas) { const a = mapa[o.link]; if (a && !o.avaliacao) { o.avaliacao = a.avaliacao; o.avaliacoes = a.avaliacoes; } } } catch {}
      }
      const ro = await fetch(cfg.url + "/rest/v1/ofertas_ocultas?select=link", {
        headers: { apikey: cfg.publishableKey, Authorization: "Bearer " + cfg.publishableKey },
      });
      if (ro.ok) {
        const ocultos = new Set((await ro.json()).map((o) => o.link));
        ofertas = ofertas.filter((o) => !ocultos.has(o.link));
      }
    }
  } catch { /* banco fora do ar: site segue com o ofertas.json */ }

  ofertas = ofertas.filter((o) => o.loja !== "shopee"); cupons = cupons.filter((c) => c.loja !== "shopee"); /* Shopee desativada por decisao do Cristian, reversivel, dados preservados */
  if (falhouDados()) {
    ofertasCarregadas = true; dadosFalharam = true; renderFavoritos();
    /* P0: nunca home vazia silenciosa (bundle/cache velho ou dados fora) */
    const feed = $("#feed");
    if (feed) feed.innerHTML = `<div class="vazio" role="alert"><strong>Não consegui carregar as ofertas agora.</strong><span>Pode ser conexão ou cache antigo do navegador.</span><p><button class="btn btn-oferta" type="button" id="tentar-de-novo">Tentar de novo</button> <a class="btn-sec" href="./">Recarregar a vitrine</a></p><p class="vazio-atalhos"><a href="${urlV("cupons.html")}">Cupons</a> · <a href="${CANAL}" target="_blank" rel="noopener">Canal no WhatsApp</a> · <a href="${urlV("comparar.html")}">Comparar preços</a></p></div>`;
    document.querySelector("#tentar-de-novo")?.addEventListener("click", () => location.reload());
    return;
  }
  /* categoria extra do banco so e conhecida depois de carregar:
     se o "invalida" do endereco era uma dessas, vira categoria. */
  if (estado.categoriaInvalida) {
    const conhecida = [...CATEGORIAS_BASE, ...ofertas.map((o) => o.categoria)]
      .find((c) => slugCategoria(c) === slugCategoria(estado.categoriaInvalida));
    if (conhecida) { estado.categorias = new Set([conhecida]); estado.categoriaInvalida = ""; }
  }
  numerarOfertas();
  ofertasCarregadas = true;
  $("#search-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const termo = $("#busca").value.trim();
    if (!termo) {
      /* busca so com espacos: topo, vitrine, sem area vazia */
      $("#busca").value = ""; estado.busca = "";
      window.__fecharSugestoes?.();
      render(); window.scrollTo({ top: 0, behavior: "auto" });
      return;
    }
    estado.busca = termo; registrarEvento("busca", { termo: estado.busca }); render(); irProsResultados();
  });
  /* digitar só mostra sugestões: sem render nem rolagem até Enter ou clique numa sugestão */
  $("#ordenar").addEventListener("change", (e) => {
    estado.ordenar = e.target.value;
    if (estado.ordenar !== "relevancia") estado.modoBusca = true;
    render(false);
  });
  $("#limpar-filtros").addEventListener("click", () => limparFiltros({ manterCategoria: true }));
  $("#brand")?.addEventListener("click", (e) => { e.preventDefault(); limparFiltros({ topo: true, suave: true }); });
  document.querySelector('.mainnav-link[data-nav-inicio]')?.addEventListener("click", (e) => {
    e.preventDefault(); limparFiltros({ topo: true });
  });
  $("#btn-favoritos").addEventListener("click", (e) => { e.preventDefault(); abrirFavoritos(true, { push: true }); });
  $("#fechar-favoritos")?.addEventListener("click", () => abrirFavoritos(false));
  $("#drawer-bg").addEventListener("click", () => abrirFavoritos(false));
  /* gaveta de filtros no celular: fundo, X, Esc e Aplicar fecham */
  const filtrosBg = document.createElement("div");
  filtrosBg.className = "drawer-bg filtros-bg"; filtrosBg.hidden = true;
  document.body.appendChild(filtrosBg);
  const flutuante = document.createElement("button");
  flutuante.type = "button"; flutuante.id = "filtros-flutuante"; flutuante.className = "filtros-flutuante";
  flutuante.innerHTML = `${icon("filter")} Filtros`;
  document.body.appendChild(flutuante);
  /* polimento107: filtro recolhe no rodape, sem cobrir cupom/rodapé */
  const rodapesFlut = document.querySelectorAll("footer");
  if (rodapesFlut.length && "IntersectionObserver" in window) { const ioFlut = new IntersectionObserver((es) => es.forEach((e) => flutuante.classList.toggle("recolhe", e.isIntersecting)), { rootMargin: "0px 0px 140px 0px" }); rodapesFlut.forEach((f) => ioFlut.observe(f)); }
  const aplicar = document.createElement("button");
  aplicar.type = "button"; aplicar.className = "btn btn-oferta aplicar-filtros"; aplicar.textContent = "Aplicar filtros";
  $("#sidebar").appendChild(aplicar);
  const abrirFiltros = (abrir) => {
    $("#sidebar").classList.toggle("aberta", abrir);
    filtrosBg.hidden = !abrir;
    document.body.classList.toggle("gaveta-aberta", abrir);
    flutuante.setAttribute("aria-expanded", String(abrir));
  };
  $("#abrir-filtros").addEventListener("click", () => abrirFiltros(true));
  flutuante.addEventListener("click", () => abrirFiltros(true));
  /* polimento81: flutuante nunca cobre preco nem o voltar ao topo:
     fica a esquerda e recolhe rolando pra baixo, volta pra cima */
  /* polimento107: flutuante so depois de rolar, nunca sobre o topo */
  const flutScroll = () => flutuante.classList.toggle("mostra", scrollY > 520);
  addEventListener("scroll", flutScroll, { passive: true }); flutScroll();
  $("#fechar-filtros")?.addEventListener("click", () => abrirFiltros(false));
  filtrosBg.addEventListener("click", () => abrirFiltros(false));
  aplicar.addEventListener("click", () => { abrirFiltros(false); irProsResultados(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") { abrirFiltros(false); abrirFavoritos(false); } });
  document.querySelectorAll("[data-goto-cat]").forEach((b) => b.addEventListener("click", () => {
    estado.categorias = new Set([b.dataset.gotoCat]);
    render();
    irTopoCategoria();
  }));

  document.querySelectorAll('.mainnav-link[href*="#favoritos"]').forEach((a) =>
    a.addEventListener("click", (e) => { e.preventDefault(); abrirFavoritos(true, { push: true }); }));
  aplicarCarrosselOuFaixa();
  ligarCarrossel();
  ligarContagens();
  ligarSugestoes();
  renderHeroOferta();
  renderAchadinhos();
  renderEmAlta();
  carregarAnuncios();
  ligarReveal();
  render();
  renderFavoritos();
  renderFrescor();
  renderDiferencial();
  renderCupomBanner();
  if (location.hash === "#favoritos") abrirFavoritos(true);
  historicoPronto = true;
  /* voltou do detalhe (link Voltar ou navegador sem bfcache):
     restaura a rolagem da origem se o endereco e o mesmo */
  try {
    const origem = JSON.parse(sessionStorage.getItem("drop:origem-produto") || "null");
    if (origem && origem.url === location.pathname + location.search && Date.now() - origem.quando < 30 * 60000) {
      sessionStorage.removeItem("drop:origem-produto");
      aplicandoHistorico = true;
      requestAnimationFrame(() => requestAnimationFrame(() => {
        window.scrollTo({ top: origem.scroll || 0, behavior: "auto" });
        setTimeout(() => { aplicandoHistorico = false; }, 220);
      }));
    }
  } catch {}
}
init().catch((e) => { console.error("INIT-ERRO", e && e.stack || e); const feed = document.querySelector("#feed"); if (feed && !feed.querySelector(".card")) feed.innerHTML = `<div class="vazio" role="alert"><strong>Algo não carregou direito.</strong><span>Recarregue a vitrine pra pegar a versão nova.</span><p><a class="btn btn-oferta" href="./">Recarregar a vitrine</a></p></div>`; });
