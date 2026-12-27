/** Troca de Óleo – Procura e necessidade de compra (v1.16.0).
 *  Guarda quando alguém CONSULTA ou PEDE um item sem estoque. O que é muito procurado entra sozinho na
 *  aba SugestaoCompra (a mesma que o app Parciais lê em Compras), com o motivo escrito na observação.
 *  Liga/desliga em Configurações › Compras por necessidade.
 */
ABAS.Procura = ['Id', 'Posto', 'Dia', 'Em', 'Tipo', 'Codigo', 'Nome', 'Fornecedor', 'Qtd', 'Veiculo', 'Por', 'PorNome'];
const OBS_NEC = 'Necessidade: ';

function ligado_(k) { return cfg_(k, GERAL[k]) !== 'NAO'; }
function numCfg_(k) { const n = parseInt(cfg_(k, GERAL[k]), 10); return n > 0 ? n : parseInt(GERAL[k], 10); }

/** Saldo por produto. Usa o relatório de estoque do Parciais quando ele for mais novo que a importação daqui.
 *  O relatório do B2Click só traz quem tem saldo: produto do cadastro que não veio nele = sem estoque. */
function saldosPosto_(posto) {
  const ch = 'SALDOS_' + posto, cache = CacheService.getScriptCache(), em = cache.get(ch);
  if (em) { const x = parse_(em, null); if (x) return x; }
  const r = { em: '', fonte: 'Troca de Óleo', itens: {} };
  ler_('Produtos').forEach(function (p) { if (p.Posto !== posto) return; r.itens[p.Codigo] = num_(p.Estoque); if (p.AtualizadoEm > r.em) r.em = p.AtualizadoEm; });
  if (ligado_('ESTOQUE_PARCIAIS')) {
    try { const u = saldosParciais_(postoCfg_(posto).CodigoPosto); if (u && u.em >= r.em) { Object.keys(r.itens).forEach(function (c) { r.itens[c] = u.itens[c] === undefined ? 0 : u.itens[c]; }); Object.keys(u.itens).forEach(function (c) { r.itens[c] = u.itens[c]; }); r.em = u.em; r.fonte = 'Parciais'; } } catch (e) {}
  }
  try { cache.put(ch, JSON.stringify(r), 300); } catch (e) {}
  return r;
}
function saldosParciais_(cod) {
  cod = String(cod || '').trim();
  if (!cod) { const ps = Object.keys(luCfgs_()); if (ps.length !== 1) return null; cod = ps[0]; }   // só um posto no Parciais
  const tab = function (n) { const t = luLinhasParciais_(n); return t.rows.map(function (r) { const o = {}; t.cab.forEach(function (h, i) { o[h] = txt_(r[i]); }); return o; }).filter(function (o) { return o.Posto === cod; }); };
  const lote = tab('EstoqueLotes').map(function (l) { return l.RelEm; }).filter(function (s) { return /^\d{4}-\d{2}-\d{2}/.test(s); }).sort().pop();
  if (!lote) return null;
  const it = {}; let n = 0;
  tab('EstoqueRel').forEach(function (x) { if (x.Codigo) { it[x.Codigo] = num_(x.Qtd); n++; } });
  if (n < 50) return null;   // relatório incompleto: não dá para dizer o que zerou
  tab('EstoqueMov').forEach(function (m) { if (m.Em > lote && it[m.Codigo] !== undefined) it[m.Codigo] = Math.round((it[m.Codigo] - num_(m.Qtd)) * 1000) / 1000; });
  return { em: lote, itens: it };
}
/* 1.17.0 – BAIXA NO ESTOQUE ÚNICO (planilha do Parciais, aba EstoqueMov), igual à Comanda. O relatório base é sempre o do Parciais.
 * Ref TROCA:<Id da O.S.>, vendedor = quem abriu a O.S. Grava só a diferença: editou, excluiu ou resgatou a O.S., acerta sozinho.
 * Liga/desliga em Configurações: BAIXA_PARCIAIS. Se o Parciais falhar, a O.S. é gravada do mesmo jeito e o caixa vê o aviso. */
const CAB_EST_MOV_ = ['Id', 'Posto', 'Em', 'Dia', 'Origem', 'Ref', 'Codigo', 'Nome', 'Qtd', 'Por', 'Vendedor', 'Doc'];
function codParciais_(posto) { const c = String(postoCfg_(posto).CodigoPosto || '').trim(); if (c) return c; const ps = Object.keys(luCfgs_()); return ps.length === 1 ? ps[0] : ''; }
function baixaParciais_(o, u, nova) {
  if (!ligado_('BAIXA_PARCIAIS')) return '';
  try {
    const cod = codParciais_(o.Posto); if (!cod) return 'Estoque do Parciais não baixado: falta o código do posto em Configurações.';
    const ref = 'TROCA:' + o.Id, vd = String(o.CriadoPor || ''), quer = {}, tem = {}, nome = {};
    let sh = luSS_().getSheetByName('EstoqueMov');
    if (!sh) return 'Estoque do Parciais não baixado: aba EstoqueMov não encontrada.';
    const col = sh.getLastRow() > 1 ? sh.getRange(2, 6, sh.getLastRow() - 1, 1).getValues() : []; let n = 0;
    col.forEach(function (r, i) { if (String(r[0]) !== ref) return; const m = sh.getRange(i + 2, 1, 1, CAB_EST_MOV_.length).getValues()[0]; n++; if (String(m[4]) !== 'TROCA') return; const c = String(m[6]); tem[c] = (tem[c] || 0) + num_(m[8]); nome[c] = String(m[7]); });
    if (!n && !nova) return '';   // O.S. antiga, de antes desta ligação: não mexe
    const vale = o.Status === 'FECHADA' && o.EstoqueBaixado === 'SIM', dc = String(o.CupomData || '');
    if (vale && !n && dc) {   // cupom anexado depois: se o relatório de estoque já é mais novo que a venda, ela já está descontada nele
      const t = luLinhasParciais_('EstoqueLotes'), iP = t.cab.indexOf('Posto'), iR = t.cab.indexOf('RelEm');
      const rel = t.rows.filter(function (r) { return txt_(r[iP]) === cod; }).map(function (r) { return txt_(r[iR]); }).sort().pop() || '';
      if (rel > (dc.length <= 10 ? dc + ' 23:59:59' : dc.replace('T', ' '))) return '';
    }
    if (vale) parse_(o.Itens, []).forEach(function (i) { if (!i.codigo) return; quer[i.codigo] = (quer[i.codigo] || 0) + num_(i.qtd); nome[i.codigo] = i.nome; });
    const ag = agora_(), dia = (dc || String(o.FechadoEm || ag)).slice(0, 10), novas = [];
    Object.keys(Object.assign({}, quer, tem)).forEach(function (c) { const d = arred3_((quer[c] || 0) - (tem[c] || 0)); if (Math.abs(d) < 0.0005) return;
      novas.push([ref + '|' + c + '|' + vd + '|' + (n + novas.length + 1), cod, ag, dia, 'TROCA', ref, c, String(nome[c] || '').slice(0, 120), String(d), u.Nome || u.Login, vd, 'O.S. ' + o.Numero + ' ' + dataBR_(o.Data).slice(0, 5)]); });
    if (!novas.length) return '';
    sh.getRange(sh.getLastRow() + 1, 1, novas.length, CAB_EST_MOV_.length).setNumberFormat('@').setValues(novas); SpreadsheetApp.flush();
    try { CacheService.getScriptCache().remove('SALDOS_' + o.Posto); } catch (e) { }
    return '';
  } catch (e) { log_(u.Login, 'ESTOQUE_PARCIAIS_ERRO', o.Id + ' ' + String(e.message || e)); return 'Estoque do Parciais não baixado: ' + (e.message || e); }
}
function saldosPostoAcao_(p, u) {
  if (!postoOk_(u, p.posto)) return { erro: 'Sem acesso a este posto.' };
  const s = saldosPosto_(String(p.posto)); let novos = false;
  if (s.fonte === 'Parciais') try { novos = produtosDoParciais_(String(p.posto), s.em); } catch (e) { log_(u.Login, 'PRODUTOS_PARCIAIS_ERRO', String(e.message || e)); }
  return { ok: true, em: s.em, fonte: s.fonte, itens: s.itens, produtosNovos: novos };
}
/* 1.18.1 – O cadastro de produtos segue o último relatório de estoque enviado no Parciais (base única, José 27/12): nome, grupo, preço de venda,
 * saldo e produto novo. Roda uma vez por relatório. Produto que não veio nele = saldo zero (o B2Click só traz quem tem saldo). Barras daqui não são trocadas.
 * Liga/desliga em Configurações: PRODUTOS_PARCIAIS. */
function produtosDoParciais_(posto, em) {
  if (!ligado_('PRODUTOS_PARCIAIS') || !em) return false;
  const pr = PropertiesService.getScriptProperties(), ch = 'PARC_PROD_' + posto; if (pr.getProperty(ch) === em) return false;
  const cod = codParciais_(posto), sd = saldosParciais_(cod); if (!cod || !sd || sd.em !== em) return false;
  const t = luLinhasParciais_('EstoqueRel'), c = {}; t.cab.forEach(function (n, i) { c[n] = i; });
  const g = function (r, n) { return c[n] === undefined ? '' : txt_(r[c[n]]).trim(); }, rel = {};
  t.rows.forEach(function (r) { if (g(r, 'Posto') === cod && g(r, 'Codigo')) rel[g(r, 'Codigo')] = r; });
  const lock = travar_(8000);
  try {
    if (pr.getProperty(ch) === em) return false;
    const sh = aba_('Produtos'), h = cab_(sh), ix = {}; h.forEach(function (x, j) { ix[x] = j; });
    const n0 = sh.getLastRow(), v = n0 > 1 ? sh.getRange(2, 1, n0 - 1, h.length).getValues().map(function (r) { return r.map(txt_); }) : [], tem = {};
    let novos = 0, precos = 0;
    v.forEach(function (row) {
      if (row[ix.Posto] !== posto) return; const k = row[ix.Codigo]; tem[k] = 1; if (row[ix.AtualizadoEm] > em) return;
      const r = rel[k]; if (!row[ix.PrecoEm]) row[ix.PrecoEm] = row[ix.AtualizadoEm];
      if (r) { precos += dados(row, r); row[ix.Estoque] = String(sd.itens[k]); } else row[ix.Estoque] = '0';
      row[ix.AtualizadoEm] = em;
    });
    Object.keys(rel).forEach(function (k) {
      if (tem[k]) return; const row = h.map(function () { return ''; }), r = rel[k];
      row[ix.Posto] = posto; row[ix.Codigo] = k; row[ix.Barras] = cel_(g(r, 'Barras')); dados(row, r); row[ix.Estoque] = String(sd.itens[k]); row[ix.AtualizadoEm] = em; v.push(row); novos++;
    });
    const falta = v.length + 1 - sh.getMaxRows(); if (falta > 0) sh.insertRowsAfter(sh.getMaxRows(), falta + 200);
    if (v.length) sh.getRange(2, 1, v.length, h.length).setNumberFormat('@').setValues(v);
    suja_('Produtos'); pr.setProperty(ch, em); CacheService.getScriptCache().remove('SALDOS_' + posto);
    log_('Parciais', 'PRODUTOS_PARCIAIS', posto + ' relatório ' + em + ': ' + Object.keys(rel).length + ' produtos, ' + novos + ' novos, ' + precos + ' preços mudaram');
    return true;
    function dados(row, r) {
      if (g(r, 'Nome')) row[ix.Nome] = cel_(g(r, 'Nome')); if (g(r, 'Setor')) row[ix.Grupo] = cel_(g(r, 'Setor')); if (g(r, 'Grupo')) row[ix.Categoria] = cel_(g(r, 'Grupo')); if (!row[ix.Barras]) row[ix.Barras] = cel_(g(r, 'Barras'));
      const novo = num_(g(r, 'Preco')), velho = num_(row[ix.PrecoVenda]); if (!(novo > 0)) return 0;
      if (row[ix.PrecoPrazo] !== '' && num_(row[ix.PrecoPrazo]) === velho) row[ix.PrecoPrazo] = String(novo);   // a prazo igual ao à vista continua igual
      row[ix.PrecoVenda] = String(novo); row[ix.PrecoEm] = em; return Math.abs(novo - velho) > 0.004 ? 1 : 0;
    }
  } finally { lock.releaseLock(); }
}

/** itens: [{tipo:'CONSULTA'|'PEDIDO', codigo, nome, fornecedor, qtd, veiculo}] */
function registrarProcura_(p, u) {
  const posto = String(p.posto || '');
  if (!postoOk_(u, posto)) return { erro: 'Sem acesso a este posto.' };
  if (!ligado_('PROCURA_LIGADA')) return { ok: true, n: 0, desligado: true };
  const sal = saldosPosto_(posto).itens, ag = agora_(), dia = ag.slice(0, 10), novos = [], cods = {};
  const lock = travar_();
  try {
    const ja = {}; ler_('Procura').forEach(function (x) { if (x.Dia === dia && x.Posto === posto) ja[x.Id] = x; });
    (p.itens || []).slice(0, 40).forEach(function (i) {
      const tipo = i.tipo === 'PEDIDO' ? 'PEDIDO' : 'CONSULTA', cod = String(i.codigo || '').trim().slice(0, 60);
      if (!cod || num_(sal[cod]) > 0) return;   // tem estoque: não é necessidade
      const vei = String(i.veiculo || '').trim().slice(0, 100);
      const id = [posto, dia, tipo, cod, u.Login, norm_(vei)].join('|');   // a mesma pessoa conta 1 vez por dia, item e veículo
      const q = Math.min(999, Math.max(1, num_(i.qtd) || 1));
      if (ja[id]) { if (tipo === 'PEDIDO' && num_(ja[id].Qtd) !== q) { ja[id].Qtd = String(q); ja[id].Em = ag; if (ja[id]._linha) gravar_('Procura', ja[id]); } cods[cod] = 1; return; }
      const o = { Id: id, Posto: posto, Dia: dia, Em: ag, Tipo: tipo, Codigo: cod, Nome: String(i.nome || '').slice(0, 120), Fornecedor: String(i.fornecedor || '').slice(0, 60), Qtd: tipo === 'PEDIDO' ? String(q) : '', Veiculo: vei, Por: u.Login, PorNome: u.Nome };
      ja[id] = o; novos.push(o); cods[cod] = 1;
    });
    acrescentar_('Procura', novos);
    const alvo = Object.keys(cods); if (alvo.length) aplicarNecessidade_(posto, alvo);
    if (novos.some(function (o) { return o.Tipo === 'PEDIDO'; })) log_(u.Login, 'SOLICITAR_COMPRA', novos.filter(function (o) { return o.Tipo === 'PEDIDO'; }).map(function (o) { return o.Codigo + ' x' + o.Qtd; }).join(', '));
    return { ok: true, n: novos.length };
  } finally { lock.releaseLock(); }
}

/** Resumo por item sem estoque dentro da janela (dias). Compra resolvida (sugestão limpa) zera a contagem anterior. */
function necessidades_(posto) {
  const dias = numCfg_('PROCURA_DIAS'), min = numCfg_('PROCURA_MIN_CONSULTAS');
  const de = Utilities.formatDate(new Date(Date.now() - dias * 864e5), TZ, 'yyyy-MM-dd');
  const sal = saldosPosto_(posto).itens, sug = {}, g = {};
  ler_('SugestaoCompra').forEach(function (x) { if (x.Posto === posto) sug[x.Codigo] = x; });
  ler_('Procura').forEach(function (x) {
    if (x.Posto !== posto || x.Dia < de || num_(sal[x.Codigo]) > 0) return;
    const s = sug[x.Codigo]; if (s && !(num_(s.Qtd) > 0) && x.Em <= s.Em) return;
    const o = g[x.Codigo] = g[x.Codigo] || { codigo: x.Codigo, nome: x.Nome, fornecedor: x.Fornecedor, pedidos: 0, consultas: 0, qtd: 1, ultima: '', pes: {}, vei: {} };
    if (x.Tipo === 'PEDIDO') { o.pedidos++; o.qtd = Math.max(o.qtd, num_(x.Qtd)); } else o.consultas++;
    if (x.Em > o.ultima) { o.ultima = x.Em; if (x.Nome) o.nome = x.Nome; }
    o.pes[x.Por] = 1; if (x.Veiculo) o.vei[x.Veiculo] = (o.vei[x.Veiculo] || 0) + 1;
  });
  return Object.keys(g).map(function (c) {
    const o = g[c], v = Object.keys(o.vei).sort(function (a, b) { return o.vei[b] - o.vei[a]; }).slice(0, 3);
    return { codigo: c, nome: o.nome, fornecedor: o.fornecedor, pedidos: o.pedidos, consultas: o.consultas, pessoas: Object.keys(o.pes).length, qtd: o.qtd, ultima: o.ultima, veiculos: v, pontos: o.pedidos * 3 + o.consultas, entra: o.pedidos > 0 || o.consultas >= min };
  }).sort(function (a, b) { return b.pontos - a.pontos || (a.ultima < b.ultima ? 1 : -1); });
}
function textoNec_(n) { return (OBS_NEC + [n.pedidos ? n.pedidos + ' pedido(s)' : '', n.consultas ? n.consultas + ' consulta(s)' : ''].filter(String).join(', ') + ' em ' + numCfg_('PROCURA_DIAS') + ' dias' + (n.veiculos.length ? ' – ' + n.veiculos.join('; ') : '')).slice(0, 200); }
/** Leva para a sugestão de compra. Não mexe em quantidade nem observação que alguém digitou. */
function aplicarNecessidade_(posto, cods) {
  if (!ligado_('PROCURA_AUTO')) return;
  const por = {}; ler_('SugestaoCompra').forEach(function (x) { if (x.Posto === posto) por[x.Codigo] = x; });
  const novos = [];
  necessidades_(posto).forEach(function (n) {
    if (!n.entra || cods.indexOf(n.codigo) < 0) return;
    const x = por[n.codigo], ag = agora_(), auto = x && String(x.Obs).indexOf(OBS_NEC) === 0;
    if (x && num_(x.Qtd) > 0 && !auto) return;
    const o = x || { Id: posto + '|' + n.codigo, Posto: posto, Codigo: n.codigo };
    o.Nome = n.nome || o.Nome || ''; o.Qtd = String(Math.max(n.qtd, auto ? num_(o.Qtd) : 0)); o.Obs = textoNec_(n); o.Por = 'NECESSIDADE'; o.PorNome = 'Procura no app'; o.Em = ag;
    if (x) gravar_('SugestaoCompra', o); else novos.push(o);
  });
  acrescentar_('SugestaoCompra', novos);
}
/** Chegou mercadoria: a sugestão automática sai sozinha; a digitada fica. */
function limparNecessidade_(posto, sal) {
  ler_('SugestaoCompra').forEach(function (x) {
    if (x.Posto === posto && num_(x.Qtd) > 0 && String(x.Obs).indexOf(OBS_NEC) === 0 && num_(sal[x.Codigo]) > 0) { x.Qtd = ''; x.Obs = ''; x.Em = agora_(); gravar_('SugestaoCompra', x); }
  });
}
