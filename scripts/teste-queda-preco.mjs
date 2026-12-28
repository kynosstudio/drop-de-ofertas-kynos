/* Teste do selo "Baixou de preço" (polimento133): node scripts/teste-queda-preco.mjs */
import { createRequire } from "node:module";
const { quedaDePreco } = createRequire(import.meta.url)("../queda-preco.js");
const agora = Date.parse("2026-12-28T12:00:00-03:00");
const dia = 86400000;
let ok = 0, total = 0;
function t(nome, oferta, esperado) {
  total++;
  const q = quedaDePreco(oferta, agora);
  const passou = esperado === null ? q === null : !!q && q.de === esperado;
  if (passou) ok++; else console.log("FALHOU:", nome, JSON.stringify(q));
}
t("queda explicita ontem", { preco: 249, precoAnteriorConhecido: 299, precoBaixouEm: new Date(agora - dia).toISOString() }, 299);
t("queda supabase snake_case", { preco: 249, preco_anterior_conhecido: 299, preco_baixou_em: new Date(agora - dia).toISOString() }, 299);
t("historico transicao queda", { preco: 249, historicoPreco: [{ preco: 299, em: new Date(agora - 3 * dia).toISOString() }, { preco: 249, em: new Date(agora - dia).toISOString() }] }, 299);
t("sem historico", { preco: 249, precoAntigo: 399 }, null);
t("riscado nao conta", { preco: 249, precoAntigo: 399, historicoPreco: [{ preco: 249, em: new Date(agora - dia).toISOString() }] }, null);
t("subiu de volta", { preco: 299, precoAnteriorConhecido: 249, precoBaixouEm: new Date(agora - dia).toISOString() }, null);
t("historico subida", { preco: 299, historicoPreco: [{ preco: 249, em: new Date(agora - 3 * dia).toISOString() }, { preco: 299, em: new Date(agora - dia).toISOString() }] }, null);
t("queda velha 8 dias", { preco: 249, precoAnteriorConhecido: 299, precoBaixouEm: new Date(agora - 8 * dia).toISOString() }, null);
t("queda futura", { preco: 249, precoAnteriorConhecido: 299, precoBaixouEm: new Date(agora + dia).toISOString() }, null);
t("historico nao termina no atual", { preco: 249, historicoPreco: [{ preco: 299, em: new Date(agora - 3 * dia).toISOString() }, { preco: 279, em: new Date(agora - dia).toISOString() }] }, null);
t("sem preco", { preco: null, precoAnteriorConhecido: 299, precoBaixouEm: new Date(agora - dia).toISOString() }, null);
t("queda hoje", { preco: 249, precoAnteriorConhecido: 299, precoBaixouEm: new Date(agora - 3600000).toISOString() }, 299);
console.log(`${ok}/${total} PASS`);
process.exit(ok === total ? 0 : 1);
