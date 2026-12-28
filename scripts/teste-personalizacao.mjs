/* polimento134: testes da personalizacao local + ofertas do dia +
   colecoes. Uso: node scripts/teste-personalizacao.mjs */
import { createRequire } from "node:module";
const P = createRequire(import.meta.url)("../perfil-local.js");

let pass = 0, fail = 0;
const ok = (nome, cond) => { cond ? pass++ : fail++; console.log((cond ? "PASS" : "FAIL") + " " + nome); };
const storageFake = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) }; };
const AGORA = new Date("2026-12-28T20:00:00-03:00").getTime();
const base = (o) => o.desconto || 0;
const ofertas = [
  { id: "ssd", titulo: "SSD NVMe 1TB Kingston", categoria: "Informática", loja: "amazon", desconto: 20, criadoEm: "2026-12-28T09:00:00-03:00" },
  { id: "fone", titulo: "Fone Bluetooth JBL", categoria: "Áudio", loja: "mercadolivre", desconto: 55, criadoEm: "2026-12-27T09:00:00-03:00" },
  { id: "panela", titulo: "Panela de Pressão Elétrica", categoria: "Casa", loja: "magalu", desconto: 60, criadoEm: "2026-12-28T15:00:00-03:00" },
  { id: "teclado", titulo: "Teclado Mecânico RGB", categoria: "Periféricos", loja: "amazon", desconto: 25, criadoEm: "2026-12-20T09:00:00-03:00" },
];

/* sem dados: fallback honesto por desconto, personalizado=false */
{
  const st = storageFake();
  const r = P.selecionarDestaque(ofertas, { storage: st, agora: AGORA, base, limite: 2 });
  ok("sem dados nao finge personalizacao", r.personalizado === false);
  ok("fallback e maior desconto", r.ofertas[0].id === "panela");
}
/* pesquisa muda a ordem */
{
  const st = storageFake();
  P.registrarBusca("ssd nvme", { storage: st, agora: AGORA });
  P.registrarBusca("ssd", { storage: st, agora: AGORA });
  const r = P.selecionarDestaque(ofertas, { storage: st, agora: AGORA, base, limite: 2 });
  ok("com busca personaliza", r.personalizado === true);
  ok("buscado sobe pro topo", r.ofertas[0].id === "ssd");
}
/* favorito parecido puxa categoria/loja; o proprio favorito nao volta */
{
  const st = storageFake();
  const fav = { id: "mouse", titulo: "Mouse Gamer RGB", categoria: "Periféricos", loja: "amazon" };
  const r = P.selecionarDestaque(ofertas, { storage: st, agora: AGORA, base, limite: 2, favoritos: [fav] });
  ok("favorito personaliza", r.personalizado === true);
  ok("parecido com favorito sobe", r.ofertas[0].id === "teclado");
  const r2 = P.selecionarDestaque([...ofertas, fav], { storage: st, agora: AGORA, base, limite: 4, favoritos: [fav] });
  ok("proprio favorito fora do destaque", !r2.ofertas.some((o) => o.id === "mouse"));
}
/* rotina: categoria vista a noite pesa a noite */
{
  const st = storageFake();
  for (let i = 0; i < 3; i++) P.registrarCategoria("Casa", { storage: st, agora: AGORA });
  const p = P.perfil({ storage: st, agora: AGORA });
  ok("rotina registrada na faixa", (p.rotina.noite?.Casa?.n || 0) >= 3);
  const comRotina = P.pontuar(ofertas[2], { perfil: p, agora: AGORA, base });
  const semRotina = P.pontuar(ofertas[2], { perfil: P.perfil({ storage: storageFake(), agora: AGORA }), agora: AGORA, base });
  ok("rotina aumenta pontuacao da categoria", comRotina > semRotina);
}
/* dado velho poda */
{
  const st = storageFake();
  P.registrarBusca("ssd", { storage: st, agora: AGORA - 100 * 86400000 });
  const p = P.perfil({ storage: st, agora: AGORA });
  ok("sinal com 100 dias some", !p.buscas.ssd);
}
/* ofertas do dia: so hoje, recente primeiro */
{
  const dia = P.ofertasDoDia(ofertas, { agora: AGORA, timeZone: "America/Sao_Paulo" });
  ok("dia so tem ofertas de hoje", dia.length === 2 && dia.every((o) => o.criadoEm.startsWith("2026-12-28")));
  ok("dia mais recente primeiro", dia[0].id === "panela");
  const vazio = P.ofertasDoDia(ofertas, { agora: new Date("2026-12-29T10:00:00-03:00").getTime(), timeZone: "America/Sao_Paulo" });
  ok("sem oferta hoje = vazio honesto", vazio.length === 0);
}
/* colecoes: cria, atribui, renomeia, apaga sem perder favorito */
{
  const st = storageFake();
  const c = P.criarColecao("Meu setup", { storage: st });
  ok("cria colecao", !!c && P.colecoes({ storage: st }).colecoes.length === 1);
  ok("nome repetido recusa", P.criarColecao("meu setup", { storage: st }) === null);
  P.atribuirColecao("ssd", c.id, { storage: st });
  ok("atribui favorito", P.colecaoDe("ssd", { storage: st }) === c.id);
  ok("renomeia", P.renomearColecao(c.id, "Setup gamer", { storage: st }) && P.colecoes({ storage: st }).colecoes[0].nome === "Setup gamer");
  P.apagarColecao(c.id, { storage: st });
  ok("apagar colecao solta o favorito", P.colecaoDe("ssd", { storage: st }) === "" && P.colecoes({ storage: st }).colecoes.length === 0);
}
console.log(`\n${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
