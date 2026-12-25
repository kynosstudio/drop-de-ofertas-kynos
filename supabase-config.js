// Configuração pública do Supabase (Drop de Ofertas).
// A publishable key é pública por design — quem protege os dados é o RLS.
// NUNCA coloque aqui a secret/service_role key.
window.DROP_SUPABASE = {
  url: "https://iuraqddrkjqoifdzikqu.supabase.co",
  publishableKey: "sb_publishable_orMCeK0F1yHCGT5nAB2prg_vaib_iHV",
};

/* Categorias: base fixa + criadas pelo admin no dashboard.
   As criadas ficam numa linha de configuração da ofertas_site (leitura pública,
   escrita só admin pelo RLS) — sem precisar de tabela nova. */
window.DROP_CATEGORIAS_BASE = ["Monitores","Periféricos","Áudio","PC Gamer","Informática","Celulares","Games","Casa Tech","Casa","Ferramentas","Roupas","Beleza","Esporte","Mobilidade","Brinquedos","Outros"];
window.DROP_CATEGORIAS_ID = "__categorias__";

/* ===== Classificacao unica (polimento39) =====
   Regra unica pra home, tracker, dashboard e produto. Ordem importa:
   a primeira regra forte que casa com o titulo vence, mesmo se a
   categoria gravada estiver errada. Sem regra forte, mantem a gravada;
   "Outros" sem regra continua "Outros" (achados).
   - Ferramentas: ferramenta manual/eletrica de obra e limpeza pesada
     ("jogo de chave" e ferramenta, nao Games).
   - Casa Tech: eletrico/eletronico/smart de casa. Casa: manual,
     decoracao e enxoval (cafeteira italiana de fogao = Casa;
     chaleira eletrica = Casa Tech; escova secadora = Beleza).
   - Celulares: so celular/smartphone/tablet. Smartwatch/relogio
     smart = Perifericos (wearable, nao e celular: categoria
     "Celulares" com so smartwatch enganava quem procurava celular).
   - Bolsa feminina/de ombro = Roupas (acessorio de moda, nao
     "Outros"); mochila de viagem segue Outros.
   - Tapete/item pet (caes/gatos/pet) = Outros, nao Casa.
   - PC Gamer: setup e componentes gamer; notebook comum =
     Informatica. Tenis de corrida/academia = Esporte; roupa e
     calcado casual = Roupas. Bolsa/mochila de viagem = Outros
     (acessorio, sem gaveta forcada). Suplemento = Beleza. */
window.dropClassificarCategoria = function (titulo, atual) {
  const t = String(titulo || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const regras = [
    ["Ferramentas", /jogo de chave|chave catraca|caixa de ferramentas|soprador|furadeira|parafusadeira|lixadeira|martelo|alicate|trena|compressor de ar|serra (eletrica|circular|tupia)/],
    ["Brinquedos", /lego|brinquedo|boneca|pelucia|quebra-cabeca|jogo de tabuleiro|heroquest|expansao de jogo/],
    ["Games", /playstation|xbox|nintendo|console|\bps[45]\b|jogo (de )?(ps[45]|xbox|switch)|game pass/],
    ["Outros", /\bpet\b|caes e gatos|para (caes|gatos|cachorro)|tapete (refrescante|gelado)/],
    ["Periféricos", /smartwatch|relogio smart|redmi ?watch|pulseira inteligente/],
    ["Roupas", /^(bolsa)\b|bolsa (feminina|de ombro|baguete|transversal)/],
    ["Celulares", /smartphone|celular|iphone|galaxy|tablet/],
    ["Mobilidade", /triciclo|bicicleta|patinete|scooter|hoverboard|moto eletrica/],
    ["Casa", /cafeteira italiana|cafeteira de fogao/],
    ["Beleza", /perfume|creatina|whey|suplemento|shampoo|condicionador|maquiagem|batom|skincare|hidratante|protetor solar|barbeador|escova secadora|secador de cabelo|chapinha|desodorante colonia/],
    ["Esporte", /tenis.*(corrida|academia|caminhada)|bola de|halter|anilha|colchonete|barraca|camping|skate|patins|luva de boxe/],
    ["Outros", /^mochila\b|mochila (viagem|de viagem|escolar)/],
    ["Roupas", /cueca|meia|camiseta|camisa|calca|bermuda|vestido|blusa|jaqueta|chinelo|sapato|tenis|kit \d+ pares/],
    ["Monitores", /monitor|ultrawide/],
    ["Periféricos", /teclado|mouse|mousepad|webcam|gamepad|headset|controle (sem fio|bluetooth|gamer)/],
    ["Áudio", /fone|headphone|caixa de som|soundbar|microfone|earbud|airpods/],
    ["Informática", /notebook(?! gamer)|computador|organizador de cabos|calha organizadora|hub usb|impressora/],
    ["PC Gamer", /placa de video|processador|ryzen|placa-mae|gabinete|notebook gamer|pc gamer|ssd|nvme|memoria ram|fonte de alimentacao|fonte .*\b(850w|750w|650w|gold|pcie)/],
    ["Casa Tech", /eletric|smart|bluetooth|air fryer|fritadeira|aspirador|echo|alexa|geladeira|micro-ondas|cafeteira|liquidificador|ventilador|ar-condicionado|ar condicionado|maquina de lavar|balanca.*(bioimpedancia|imc)/],
    ["Casa", /chaleira|panela|jogo de cama|lencol|toalha|cortina|tapete|mesa|cadeira|sofa|guarda-roupa|estante|prateleira|luminaria|abajur|jogo de facas|aparelho de jantar|manta|cesto|pano de prato|copo termico|cobre leito/],
  ];
  for (const [cat, re] of regras) if (re.test(t)) return cat;
  return atual && atual !== "Outros" ? atual : "Outros";
};
/* Limpeza de titulo na exibicao/entrada: nao inventa especificacao,
   so tira preco/loja do fim, codigo liderando, repeticao e fragmento
   cortado no fim. Tamanho e expansao viram selo, nao somem do titulo. */
window.dropLimparTitulo = function (titulo) {
  let t = String(titulo || "Oferta").trim();
  /* polimento53: titulo limpo na exibicao (dado bruto intocado):
     sem emoji/simbolo de marca, sem jargao de envio do anuncio,
     grafia comum corrigida, preposicao em caixa baixa. */
  t = t.replace(/[\u{1F000}-\u{1FAFF}\u2600-\u27BF\uFE0F]/gu, " ")
    .replace(/[®™©]/g, "")
    .replace(/\b(envio full|full express|frete gr[aá]tis|pronta entrega|promoção|promocao|oferta imperd[ií]vel)\b/gi, " ")
    .replace(/\bCaes\b/g, "Cães").replace(/\bIOS\b/g, "iOS")
    .replace(/\bWi-?fi\b/gi, "Wi-Fi").replace(/\bbluetooth\b/gi, "Bluetooth")
    .replace(/\bC\/(?=\w)/g, "com ")
    .replace(/\s+/g, " ").trim();
  t = t.replace(/\s(De|Da|Do|Das|Dos|Com|Para|Em|E|Por)(?=\s)/g, (m, w) => " " + w.toLowerCase());
  t = t.replace(/\s*-\s*R\$[\d.,]+\s*$/i, "").replace(/\s*\|\s*Mercado Livre.*$/i, "");
  t = t.replace(/AjustáVel/g, "Ajustável").replace(/\bE\b(?=\s[A-ZÁÉÍÓÚ])/g, "e");
  t = t.replace(/\s*[-–—|·:]\s*R\$\s*[\d.]+(?:,\d{1,2})?\b/gi, "").replace(/\bR\$\s*[\d.]+(?:,\d{1,2})?\b/gi, "");
  const codigo = t.match(/^([A-Za-z]{2,}-?\d{3,})\s+(?=[A-ZÁÉÍÓÚ])/);
  if (codigo) t = t.slice(codigo[0].length).trim() + " (" + codigo[1].toUpperCase() + ")";
  /* segmentos repetidos separados por virgula (organizador de cabos) */
  if (t.includes(",")) {
    const vistos = [], partes = [];
    for (const parte of t.split(",")) {
      const chave = parte.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter((w) => w.length > 2);
      const repetido = vistos.some((v) => {
        const comuns = chave.filter((w) => v.includes(w)).length;
        return chave.length && comuns / chave.length >= 0.6;
      });
      if (!repetido && parte.trim()) { partes.push(parte.trim()); vistos.push(chave); }
    }
    if (partes.length) t = partes.join(", ");
  }
  /* especificacao repetida simples: "127v ... 127v", "40cm ... 40 Cm" */
  const specsVistas = new Set();
  t = t.replace(/\b(\d+)\s*(v|cm|ml|w)\b/gi, (m, n, u) => {
    const chave = n + u.toLowerCase();
    if (specsVistas.has(chave)) return "";
    specsVistas.add(chave); return m;
  });
  t = t.replace(/\b(aplicativo)\s+App\b/gi, "$1");
  /* fragmento cortado no fim: "38 Br", "127v 6", "HJQI24C2WC/" */
  t = t.replace(/\s+\d{2}\s+Br$/i, (m) => m.replace(/\s+Br$/i, ""));
  t = t.replace(/\s+\d{1,2}$/, (m) => (/\d+v\b/i.test(t) ? "" : m));
  t = t.replace(/\s+[A-Z0-9]{6,}\/?$/, (m) => (m.includes("/") ? "" : m));
  t = t.replace(/[\s\-–—|·:,/]+$/, "").replace(/\s{2,}/g, " ").trim();
  return t || "Oferta";
};

window.dropCarregarCategorias = async function () {
  try {
    const cfg = window.DROP_SUPABASE;
    const r = await fetch(cfg.url + "/rest/v1/ofertas_site?id=eq.__categorias__&select=titulo", {
      headers: { apikey: cfg.publishableKey, Authorization: "Bearer " + cfg.publishableKey } });
    if (r.ok) {
      const linhas = await r.json();
      const extras = JSON.parse(linhas?.[0]?.titulo || "[]");
      if (Array.isArray(extras)) return [...new Set([...window.DROP_CATEGORIAS_BASE, ...extras.filter((c) => typeof c === "string" && c.trim())])];
    }
  } catch { /* sem banco: só as base */ }
  return [...window.DROP_CATEGORIAS_BASE];
};

/* Configurações editáveis pelo admin no dashboard, guardadas em linhas
   próprias da ofertas_site (leitura pública, escrita só admin pelo RLS):
   __notificacoes__ e __mensagens__. Sem tabela nova. */
window.DROP_CONFIG_IDS = { notificacoes: "__notificacoes__", mensagens: "__mensagens__" };
window.dropCarregarConfig = async function (id) {
  try {
    const cfg = window.DROP_SUPABASE;
    const r = await fetch(cfg.url + "/rest/v1/ofertas_site?id=eq." + encodeURIComponent(id) + "&select=titulo", {
      headers: { apikey: cfg.publishableKey, Authorization: "Bearer " + cfg.publishableKey } });
    if (r.ok) {
      const linhas = await r.json();
      if (linhas?.[0]?.titulo) return JSON.parse(linhas[0].titulo);
    }
  } catch { /* sem config salva: quem chama usa o padrão */ }
  return null;
};
window.DROP_NOTIFICACOES_PADRAO = { produtoNovo: true, cupomNovo: true, personalizadas: [] };

/* Mensagens prontas do tracker: padrão do site; o admin edita título/texto
   no dashboard (__mensagens__) e o tracker usa a versão do banco. */
window.DROP_MENSAGENS_PADRAO = [
  { id: "oferta", titulo: "Oferta (template do canal)", imagem: null,
    texto: "{gancho}\n\n🔥 {titulo}\n\n💵 {preco} ~{precoAntigo}~ ({desconto}% OFF)\n{cupom}\n✨ Link do produto:\n{link}\n\n#publi" },
  { id: "site", titulo: "Divulgar o site", imagem: ["DROP DE OFERTAS KYNOS", "Promoções reais todo dia", "Preço conferido, sem pegadinha"],
    texto: "*Você já conhece o site do Drop de Ofertas Kynos?*\n\nTodas as ofertas do canal num lugar só: busca (aceita o número da oferta), Monte sua casa, comparador e cupons testados.\n\nEntra aí: https://ofertas.kynoslabs.com.br/\n\n#publi" },
  { id: "comparar", titulo: "Ferramenta comparar preços", imagem: ["COMPARAR PREÇOS", "Qual loja tá mais barata?", "Drop de Ofertas Kynos"],
    texto: "*Antes de comprar, compara!*\n\nNo site do Drop você busca o produto e vê o preço conferido em cada loja — Mercado Livre, Amazon e mais.\n\nComparar agora: https://ofertas.kynoslabs.com.br/comparar.html\n\n#publi" },
  { id: "orcamento", titulo: "Por orçamento", imagem: ["POR ORÇAMENTO", "Tem até quanto pra gastar?", "Drop de Ofertas Kynos"],
    texto: "*Tem um valor em mente?*\n\nNo Drop você escolhe a faixa — até R$ 50, R$ 100, R$ 300... — e vê só o que cabe no bolso, com preço conferido.\n\nVer por orçamento: https://ofertas.kynoslabs.com.br/guia.html\n\n#publi" },
  { id: "monte", titulo: "Monte sua casa", imagem: ["MONTE SUA CASA", "Cômodo por cômodo, pagando menos", "Drop de Ofertas Kynos"],
    texto: "*Monte sua casa pagando menos!*\n\nEscolhe o cômodo, o site sugere os itens em promoção e você vê o total com a economia.\n\nTesta aí: https://ofertas.kynoslabs.com.br/monte.html\n\n#publi" },
  { id: "cupom", titulo: "Cupom testado", imagem: ["CUPOM TESTADO", "Código conferido antes de postar", "Drop de Ofertas Kynos"],
    texto: "*Cupom testado: {codigo}*\n\n{desconto} em {loja}. {regra}\nValidade: {validade}\n\nUsar aqui: {link}\n\n#publi" },
  { id: "natal", titulo: "Natal — presente de última hora", imagem: ["ESPECIAL DE NATAL", "Presente bom, preço baixo", "Drop de Ofertas Kynos"],
    texto: "*Chegou o Natal e ainda não comprou nada?*\n\nCalma que dá tempo: no Drop tem presente pra família toda com preço conferido e cupom testado.\n\nCorre: https://ofertas.kynoslabs.com.br/\nCupons: https://ofertas.kynoslabs.com.br/cupons.html\n\n#publi" },
  { id: "ano-novo", titulo: "Ano Novo — começa economizando", imagem: ["ANO NOVO", "Começa o ano pagando menos", "Drop de Ofertas Kynos"],
    texto: "*Ano novo, bolso novo!*\n\nComeça 2027 economizando: ofertas com preço conferido todo dia, comparador e cupons testados.\n\nEntra aí: https://ofertas.kynoslabs.com.br/\n\n#publi" },
  { id: "insta", titulo: "Instagram @promoskynos (sem foto)", imagem: null,
    texto: "*O Drop também tá no Instagram!*\n\nSegue lá pra não perder nenhuma oferta: @promoskynos\nhttps://www.instagram.com/promoskynos/\n\n#publi" },
];

/* Ganchos personalizados por topico/categoria (editaveis no dashboard,
   salvos em __ganchos__). {categoriaOuPalavra: "texto do gancho"} */
window.DROP_GANCHOS_PADRAO = {
  "ar-condicionado": "🥵 Calor de El Niño não perdoa! Garante o teu ar antes que o preço suba junto com a temperatura.",
  "ventilador": "🥵 Esse calor tá pedindo socorro? Olha esse preço antes que acabe.",
  "Casa Tech": "🏠 Tua casa merece esse upgrade — e teu bolso agradece o desconto.",
  "Casa": "🏠 Tua casa merece esse upgrade — e teu bolso agradece o desconto.",
  "Informática": "💻 Computador bom pagando menos — teu bolso agradece o desconto.",
  "Ferramentas": "🛠️ Ferramenta certa, preço certo — teu bolso agradece o desconto.",
  "PC Gamer": "🎮 Setup novo, FPS lá em cima sem estourar o orçamento.",
  "Periféricos": "🎮 Teu setup merece esse upgrade — e teu bolso agradece o desconto.",
  "Áudio": "🎧 Som de verdade pagando menos — teu ouvido agradece.",
  "Monitores": "🖥️ Tela nova muda o jogo (e o trabalho também).",
  "Celulares": "📱 Trocar de celular pagando menos é agora.",
  "Games": "🕹️ Pra zerar a fila de jogos sem pesar no bolso.",
  "Roupas": "👕 Renova o guarda-roupa pagando preço de promoção de verdade.",
  "Beleza": "✨ Autocuidado com desconto — porque tu merece.",
  "Esporte": "💪 Treino em dia e bolso tranquilo com esse desconto.",
  "Brinquedos": "🧸 Diversão garantida pagando menos.",
  "Mobilidade": "🛴 Pra ir mais longe pagando menos.",
  "Outros": "🔥 Oferta boa não espera — garante a tua pagando menos.",
  "natal": "🎄 Chegou o Natal e não comprou nada? Corre que ainda dá tempo de garantir esse presente pagando menos!",
  "presente": "🎁 Presente de última hora sem pagar caro — esse aqui salva!",
  "mae": "💐 Pra presentear a mãe com algo que ela vai amar (e teu bolso também).",
  "pai": "🎁 Presente pro pai com desconto de verdade, sem enrolação.",
  "familia": "🎄 Pra família toda aproveitar — Natal bom é Natal com desconto.",
  "ano-novo": "🎆 Começa o ano novo economizando — preço baixo pra entrar no ano no azul.",
};

/* Formatacao de preco UNICA do site: "R$ 503,41" (com espaco) em toda
   pagina. Antes cada pagina tinha a sua e o cupom mostrava sem espaco. */
window.dropMoeda = (v) => v == null || v === "" ? "" : "R$ " + Number(v).toLocaleString("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:2});

/* Comparar em outras lojas: endpoint do proxy (Supabase Edge Function) que
   guarda a chave oficial (Mercado Livre/Lomadee) no servidor. Vazio = so
   links de busca, sem preco de fora. Nunca colocar chave secreta aqui. */
window.DROP_COMPARAR_API = "";
/* Canal Lomadee verificado (publico, sem segredo): deep links de reserva.
   Preco de fora so via API com chave guardada como secret no Supabase. */
window.DROP_LOMADEE_CHANNEL = "drop-de-ofertas-kynos";

/* polimento53: endereco do detalhe curto e legivel.
   "produto.html?id=tenis-olympikus-corre-max-1a2b3c" em vez do id
   longo com data. O link antigo (id completo) continua abrindo:
   a pagina do produto resolve id exato OU este slug. */
window.dropSlugProduto = function (o) {
  const base = String(window.dropLimparTitulo ? window.dropLimparTitulo(o && o.titulo) : ((o && o.titulo) || "oferta")).toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")
    .split("-").filter((w) => w && !/^(de|da|do|com|para|em|e|a|o)$/.test(w))
    .slice(0, 5).join("-").slice(0, 42).replace(/-$/, "");
  const id = String((o && o.id) || "");
  let h = 0; for (let i = 0; i < id.length; i++) h = ((h * 31) + id.charCodeAt(i)) >>> 0;
  return (base || "oferta") + "-" + h.toString(36).slice(-6).padStart(6, "0");
};
window.dropUrlProduto = function (o) {
  return "produto.html?id=" + encodeURIComponent(window.dropSlugProduto(o));
};
/* Genero da loja: "no Mercado Livre / pagina do Mercado Livre",
   "na Amazon / pagina da Amazon". */
window.dropArtigoLoja = function (nome, forma) {
  const masc = /mercado livre|temu/i.test(String(nome || ""));
  return { no: masc ? "no" : "na", do: masc ? "do" : "da", ao: masc ? "ao" : "à" }[forma] || (masc ? "no" : "na");
};
