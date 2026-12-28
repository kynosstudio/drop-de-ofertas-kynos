/* Drop de Ofertas — selo "Baixou de preço" (polimento133).
 * Só queda REAL e conhecida, nunca inventa:
 * - campos explícitos precoAnteriorConhecido + precoBaixouEm
 *   (ofertas.json) ou preco_anterior_conhecido + preco_baixou_em
 *   (Supabase ofertas_site, via supabase/migracao-queda-preco.sql);
 * - ou historicoPreco/historico_preco no formato que o site já usa:
 *   pontos { preco, em } do preço CONFERIDO naquela data. Vale a
 *   última transição: ponto mais recente igual ao preço atual e o
 *   ponto diferente anterior maior que ele (a queda foi vista na
 *   data do ponto mais recente).
 * - precoAntigo (riscado da loja) NÃO conta. Sem histórico, sem selo.
 * - some depois de 7 dias e some se o preço voltar a subir
 *   (anterior <= atual recusa aqui; quem grava também limpa).
 * - sem as colunas no Supabase, campos vêm undefined: site igual,
 *   só sem selo.
 */
(function (raiz) {
  "use strict";
  var VALIDADE_DIAS = 7;
  var DIA_MS = 86400000;
  function numero(v) {
    if (v === null || v === undefined || v === "") return null;
    var n = Number(v);
    return isFinite(n) && n > 0 ? n : null;
  }
  function instante(v) {
    if (!v) return null;
    var t = new Date(v).getTime();
    return isFinite(t) ? t : null;
  }
  function evidencia(o, atual) {
    var anterior = numero(o.precoAnteriorConhecido ?? o.preco_anterior_conhecido);
    var baixouEm = instante(o.precoBaixouEm ?? o.preco_baixou_em);
    if (anterior !== null && baixouEm !== null) return { anterior: anterior, em: baixouEm };
    var hist = o.historicoPreco || o.historico_preco;
    if (!Array.isArray(hist)) return null;
    var pts = [];
    for (var i = 0; i < hist.length; i++) {
      var h = hist[i];
      if (!h) continue;
      var p = numero(h.preco ?? h.valor);
      var em = instante(h.em || h.data || h.quando);
      if (p !== null && em !== null) pts.push({ preco: p, em: em });
    }
    pts.sort(function (a, b) { return a.em - b.em; });
    if (pts.length < 2) return null;
    var ultimo = pts[pts.length - 1];
    if (Math.abs(ultimo.preco - atual) > 0.01) return null;
    for (var j = pts.length - 2; j >= 0; j--) {
      if (Math.abs(pts[j].preco - atual) > 0.01)
        return { anterior: pts[j].preco, em: ultimo.em };
    }
    return null;
  }
  function quedaDePreco(o, agora) {
    if (!o) return null;
    var atual = numero(o.preco);
    if (atual === null) return null;
    var ev = evidencia(o, atual);
    if (!ev) return null;
    if (ev.anterior - atual < 0.01) return null;
    var ref = typeof agora === "number" ? agora : Date.now();
    var idade = ref - ev.em;
    if (idade < 0 || idade > VALIDADE_DIAS * DIA_MS) return null;
    return { de: ev.anterior, para: atual, em: ev.em, diasAtras: Math.floor(idade / DIA_MS) };
  }
  function quandoTexto(q) {
    if (!q) return "";
    var data = new Date(q.em).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
    if (q.diasAtras === 0) return "hoje (" + data + ")";
    if (q.diasAtras === 1) return "ontem (" + data + ")";
    return "há " + q.diasAtras + " dias (" + data + ")";
  }
  var api = { quedaDePreco: quedaDePreco, quandoTexto: quandoTexto, VALIDADE_DIAS: VALIDADE_DIAS };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  raiz.DropQueda = api;
})(typeof window !== "undefined" ? window : globalThis);
