#!/usr/bin/env node
/* Revalidação automática: roda no GitHub Actions a cada 6h.
   Confere preço/status de cada oferta na página pública do produto,
   marca cupom vencido e mantém histórico de preço. Sem login/cookies. */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const OFERTAS = join(RAIZ, "ofertas.json");
const SUPA = process.env.SUPABASE_URL || "https://iuraqddrkjqoifdzikqu.supabase.co";
const KEY = process.env.SUPABASE_PUBLISHABLE_KEY || "sb_publishable_orMCeK0F1yHCGT5nAB2prg_vaib_iHV";

/* polimento121: o site mistura ofertas.json + Supabase, mas a
   revalidacao so olhava o JSON. Oferta so no banco (ex.: perfume
   Ilia) nunca era conferida e ficava com preco velho pra sempre.
   Agora o banco entra na mesma lista antes de conferir; o site ja
   da prioridade ao JSON quando o link existe nos dois, entao o
   preco/status conferido aqui vence o registro velho do banco. */
async function sincronizarBanco(dados) {
  try {
    const r = await fetch(SUPA + "/rest/v1/ofertas_site?select=*&order=criado_em.desc&limit=500", {
      headers: { apikey: KEY, Authorization: "Bearer " + KEY },
    });
    if (!r.ok) return 0;
    const brutas = await r.json();
    const links = new Set((dados.ofertas || []).map((o) => o.link));
    let novas = 0;
    for (const b of brutas) {
      if (!b.link || String(b.id || "").startsWith("__") || b.status === "pendente" || b.status === "erro" || links.has(b.link)) continue;
      dados.ofertas.push({
        id: String(b.id), titulo: b.titulo, categoria: b.categoria, loja: b.loja,
        preco: b.preco ?? null, precoAntigo: b.precoAntigo ?? b.preco_antigo ?? null,
        imagem: b.imagem || "", imagens: b.imagens || (b.imagem ? [b.imagem] : []),
        link: b.link, marca: b.marca || "", atributos: b.atributos || {}, tags: b.tags || [],
        freteGratis: !!(b.freteGratis ?? b.frete_gratis), avaliacao: b.avaliacao ?? null,
        avaliacoes: b.avaliacoes ?? null, parcelas: b.parcelas || "", destaque: !!b.destaque,
        status: b.status || "valida", responsavel: b.responsavel || "", criadoEm: b.criadoEm || b.criado_em || "",
        cupom: b.cupom || null, validade: b.validade || b.expira_em || "",
        historicoPreco: b.historicoPreco || b.historico_preco || [],
        ultimaVerificacao: b.ultimaVerificacao || b.ultima_verificacao || "",
      });
      links.add(b.link); novas++;
    }
    return novas;
  } catch { return 0; }
}

async function buscarPreco(url) {
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 15000);
    const resp = await fetch(url, {
      redirect: "follow", signal: ctrl.signal,
      headers: { "user-agent": "Mozilla/5.0 (compatible; DropDeOfertasTracker/1.0)", "accept-language": "pt-BR" },
    });
    clearTimeout(timer);
    if (resp.status === 404 || resp.status === 410) return { status: "invalida" };
    const html = (await resp.text()).slice(0, 600000);
    /* frase solta na pagina (relacionados/rodape) nao derruba oferta:
       invalida so 404/410 acima; sem preco confirmado = nao-verificada */
    let preco = null;
    for (const m of html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
      try {
        const dados = JSON.parse(m[1]);
        const itens = Array.isArray(dados) ? dados : [dados];
        const produto = itens.find((i) => i && i.offers);
        const oferta = Array.isArray(produto?.offers) ? produto.offers[0] : produto?.offers;
        if (oferta?.price) { preco = Number(oferta.price); break; }
      } catch { /* ignora */ }
    }
    return { status: preco ? "valida" : "nao-verificada", preco };
  } catch {
    return { status: "nao-verificada" };
  }
}

async function main() {
  const dados = JSON.parse(readFileSync(OFERTAS, "utf8"));
  dados.ofertas = dados.ofertas || [];
  const sincronizadas = await sincronizarBanco(dados);
  const agora = new Date();
  const relatorio = { executadoEm: agora.toISOString(), sincronizadasDoBanco: sincronizadas, verificadas: 0, precosMudaram: [], invalidadas: [], semDesconto: [] };

  for (const o of dados.ofertas || []) {
    if (!o.link) continue;
    const r = await buscarPreco(o.link);
    relatorio.verificadas++;
    /* frescor honesto: so marca conferido quando preco foi confirmado */
    if (r.status === "invalida" && o.status !== "invalida") {
      o.status = "invalida";
      relatorio.invalidadas.push(o.titulo);
    } else if (r.status === "valida" && r.preco) {
      o.ultimaVerificacao = agora.toISOString();
      /* polimento92: historico honesto — ponto e a conferencia de
         agora com o preco conferido agora; sem ponto inventado. */
      const hist = Array.isArray(o.historicoPreco) ? o.historicoPreco : [];
      const ultimo = hist[hist.length - 1];
      if (!ultimo || Math.abs(Number(ultimo.preco) - r.preco) > 0.01)
        o.historicoPreco = [...hist, { preco: r.preco, em: agora.toISOString() }];
      if (o.preco && Math.abs(r.preco - o.preco) > 0.01) {
        relatorio.precosMudaram.push(`${o.titulo}: ${o.preco} -> ${r.preco}`);
        o.preco = r.preco;
      }
      /* desconto sempre recalculado do preco real conferido */
      o.desconto = o.precoAntigo && o.preco < o.precoAntigo
        ? Math.round((1 - o.preco / o.precoAntigo) * 100) : 0;
      if (!o.precoAntigo || o.preco >= o.precoAntigo) { /* sem diferenca real = sem promocao */
        /* subiu e acabou a promocao: sai do site ate voltar a baixar */
        if (o.status !== "expirada") relatorio.semDesconto.push(o.titulo);
        o.status = "expirada";
      } else {
        o.status = "valida";
      }
    }
    /* polimento105: sem diferenca real na base, sai sozinha mesmo
       se a pagina nao confirmou preco nesta rodada. Nada manual. */
    if (!(Number(o.preco) > 0 && Number(o.precoAntigo) > Number(o.preco))) {
      if (o.status !== "expirada" && !relatorio.semDesconto.includes(o.titulo)) relatorio.semDesconto.push(o.titulo);
      o.status = "expirada"; o.desconto = 0;
    }
    /* Sem preco confirmado nesta rodada: conta a falha. Promocao
       que ninguem consegue confirmar ha mais de 48h sai da vitrine
       ate voltar a ser confirmada (nao fica preco velho no ar). */
    if (r.status === "nao-verificada") {
      o.falhasVerificacao = (Number(o.falhasVerificacao) || 0) + 1;
      const ultima = o.ultimaVerificacao ? new Date(o.ultimaVerificacao) : null;
      const horasSemConfirmar = ultima && Number.isFinite(ultima.getTime())
        ? (agora - ultima) / 3600000 : Infinity;
      if (horasSemConfirmar > 48 && o.status !== "expirada") {
        o.status = "expirada";
        if (!relatorio.semDesconto.includes(o.titulo)) relatorio.semDesconto.push(o.titulo + " (sem confirmação há +48h)");
      }
    } else if (r.status === "valida") {
      o.falhasVerificacao = 0;
    }
  }

  for (const c of dados.cupons || []) {
    c.status = c.validadeAte && new Date(c.validadeAte) < agora ? "expirado" : "disponivel";
  }

  console.log(JSON.stringify(relatorio, null, 2));
  if (process.env.TRACKER_DRY === "1") return;
  writeFileSync(OFERTAS, JSON.stringify(dados, null, 2) + "\n");
  writeFileSync(join(RAIZ, "revalidacao-log.json"), JSON.stringify(relatorio, null, 2) + "\n");
}
main();
