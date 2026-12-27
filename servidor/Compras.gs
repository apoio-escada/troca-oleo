/** Troca de Óleo – Sugestão de compra do trocador (v1.14.0).
 *  O trocador digita quanto acha que precisa comprar de cada produto. O app Parciais de Venda
 *  lê a aba SugestaoCompra desta planilha e mostra ao lado da sugestão do app e do B2Click.
 *  Roteador (Código.gs › rotear_ › mapa): sugestaoCompra e salvarSugestaoCompra (perm 'ver').
 */
ABAS.SugestaoCompra = ['Id', 'Posto', 'Codigo', 'Nome', 'Qtd', 'Obs', 'Por', 'PorNome', 'Em'];

function sugestaoCompra_(p, u) {
  const posto = String(p.posto || '');
  if (!postoOk_(u, posto)) return { erro: 'Sem acesso a este posto.' };
  const sal = saldosPosto_(posto); limparNecessidade_(posto, sal.itens);
  const lista = ler_('SugestaoCompra').filter(function (x) { return x.Posto === posto && num_(x.Qtd) > 0; })
    .map(function (x) { return { codigo: x.Codigo, nome: x.Nome, qtd: num_(x.Qtd), obs: x.Obs, por: x.PorNome || x.Por, em: x.Em }; });
  return { ok: true, lista: lista, necessidade: ligado_('PROCURA_LIGADA') ? necessidades_(posto).slice(0, 200) : [], saldos: { em: sal.em, fonte: sal.fonte, itens: sal.itens } };
}

function salvarSugestaoCompra_(p, u) {
  const posto = String(p.posto || '');
  if (!postoOk_(u, posto)) return { erro: 'Sem acesso a este posto.' };
  const itens = (p.itens || []).slice(0, 3000);
  const l = travar_();
  try {
    const atuais = ler_('SugestaoCompra').filter(function (x) { return x.Posto === posto; });
    const por = {}; atuais.forEach(function (x) { por[x.Codigo] = x; });
    const ag = agora_(), novos = []; let n = 0;
    if (p.limpar) atuais.forEach(function (x) { if (x.Qtd !== '') { x.Qtd = ''; x.Obs = ''; x.Por = u.Login; x.PorNome = u.Nome; x.Em = ag; gravar_('SugestaoCompra', x); n++; } });
    itens.forEach(function (it) {
      const cod = String(it.codigo || '').trim(); if (!cod) return;
      const q = num_(it.qtd), qtd = q > 0 ? String(Math.round(q * 1000) / 1000) : '';
      const obs = String(it.obs || '').slice(0, 200), x = por[cod];
      if (x) {
        if (x.Qtd === qtd && x.Obs === obs) return;
        x.Qtd = qtd; x.Obs = obs; x.Nome = String(it.nome || x.Nome || '').slice(0, 120); x.Por = u.Login; x.PorNome = u.Nome; x.Em = ag;
        gravar_('SugestaoCompra', x); n++;
      } else if (qtd) {
        const o = { Id: posto + '|' + cod, Posto: posto, Codigo: cod, Nome: String(it.nome || '').slice(0, 120), Qtd: qtd, Obs: obs, Por: u.Login, PorNome: u.Nome, Em: ag };
        novos.push(o); por[cod] = o; n++;
      }
    });
    acrescentar_('SugestaoCompra', novos);
    log_(u.Login, 'SUGESTAO_COMPRA', posto + ': ' + n + ' item(ns)' + (p.limpar ? ' (limpou)' : ''));
    return { ok: true, n: n, msg: n ? n + ' item(ns) salvo(s).' : 'Nada mudou.' };
  } finally { l.releaseLock(); }
}
