/**
 * TROCA DE ÓLEO – SERVIDOR (Google Apps Script ligado à planilha "Troca de Óleo – Controle")
 * Conta: apoio.escadabr@gmail.com
 * Versão 1.9.0 – 14/11/2026 (combustíveis e granel com preço à vista e a prazo por posto; preço à vista e a prazo; antes: código do posto, caixas e líderes por posto, caixa e cupom ao fechar O.S., ajuste manual de estoque, padrão de colunas da importação, categoria)
 *
 * PRIMEIRA VEZ: escolher a função configurarPlanilha › Executar (autoriza planilha, e-mail, Drive e Teams;
 *   cria as abas, o posto ESCADA, o usuário admin com senha sorteada, que aparece no registro de execução, e a rotina diária das 7h).
 * PUBLICAR: Implantar › Nova implantação › App da Web › Executar como: Eu › Quem pode acessar: Qualquer pessoa.
 * ATUALIZAR: Implantar › Gerenciar implantações › lápis › Versão: Nova versão › Implantar (a URL não muda).
 */
const VERSAO = '1.23.0';   // 1.23.0 (01/01/2027): sessão vence sem uso (Parciais › Recursos) e senha de instalação sorteada. 1.22.0 (29/12/2026): impressoras de todos os computadores (IMPRESSAO_REDE, pela lista do Banho); agente escolhido na tela é respeitado. 1.21.0 (29/12/2026): lista de clientes do B2Click (importarClientes). 1.20.0 (28/12/2026): acesso e perfil pela central de usuários do Parciais. 1.19.0: mensagens prontas de lembrete e pós-venda e edição por cliente. 1.18.1: nome, preço, saldo e produto novo vêm sozinhos do relatório do Parciais (Procura.gs). 1.18.0: PrecoEm = quando o preço de venda foi lançado no app (importação ou edição). 27/12/2026: desempenho (cada aba lida uma vez por pedido e guardada em cache com versão; catálogo no aparelho)
const TZ = 'America/Recife';

const ABAS = {
  Config:     ['Chave','Valor','Descricao'],
  Postos:     ['Codigo','Nome','Ativo','Emails','EmailsGerente','TeamsWebhook','ImpressoraPadrao','VenderSemEstoque','DiasPosVenda','AntecedenciaDias','IntervaloKm','IntervaloDias','MsgTroca','MsgAniversario','MsgPosVenda','MsgOS','AtualizadoEm','AtualizadoPor','CNPJ','Endereco','ImpressaoPadrao','CodigoPosto','Caixas','Lideres','Combustiveis','PrazoOSHoras'],
  Usuarios:   ['Login','Nome','NomePosto','Email','Perfil','Postos','SenhaHash','Salt','Ativo','TrocarSenha','CriadoEm','UltimoAcesso'],
  Clientes:   ['Id','Codigo','Tipo','Documento','Nome','Fantasia','WhatsApp','Fone','Email','Nascimento','AceitaMsg','Obs','PostoOrigem','Status','UnificadoEm','CriadoEm','CriadoPor','AtualizadoEm','AtualizadoPor'],
  Veiculos:   ['Id','Placa','ClienteId','ModeloId','Ano','Cor','KmAtual','Ficha','Obs','UltimaTrocaData','UltimaTrocaKm','ProximaData','ProximaKm','UltimoPosto','Status','CriadoEm','CriadoPor','AtualizadoEm','AtualizadoPor'],
  Modelos:    ['Id','Tipo','Marca','Modelo','Motor','Anos','Ficha','IntervaloKm','IntervaloDias','Obs','Status','UnificadoEm','CriadoEm','CriadoPor','AtualizadoEm','AtualizadoPor'],
  Produtos:   ['Posto','Codigo','Barras','Nome','Unidade','Grupo','PrecoVenda','PrecoCompra','Estoque','AtualizadoEm','Lote','Categoria','PrecoPrazo','PrecoEm'],
  OS:         ['Id','Posto','Numero','Data','ClienteId','ClienteNome','Placa','VeiculoId','Km','TrocaOleo','Status','Subtotal','Desconto','Total','Obs','Itens','Origem','CupomNumero','CupomChave','CupomData','CupomTotal','EstoqueBaixado','CriadoEm','CriadoPor','FechadoEm','FechadoPor','AtualizadoEm','AtualizadoPor','ExcluidoEm','ExcluidoPor','MotivoExclusao','LancadaEm','LancadaPor','CaixaNome','Pagamento','RestauradaEm','RestauradaPor','CupomModelo','CupomPdf','CupomAnexadoPor','CupomSemCliente','CupomXml'],
  Lembretes:  ['Id','Tipo','Posto','ClienteId','ClienteNome','VeiculoId','Placa','OSId','DataRef','Chave','Mensagem','WhatsApp','Email','EmailStatus','WhatsStatus','Status','Resultado','Nota','Obs','CriadoEm','AtualizadoEm','AtualizadoPor'],
  Impressoes: ['Id','Posto','Destino','Titulo','AlturaMm','Html','Status','Tentativas','CriadoEm','CriadoPor','PegoEm','ImpressoEm','Agente','Erro','AgenteAlvo'],
  EstoqueMov: ['Id','Data','Posto','Codigo','Nome','Tipo','Qtd','EstoqueAntes','EstoqueDepois','Referencia','Usuario'],
  EstoqueHist: ['Lote','Data','Posto','Codigo','Nome','EstoqueAnterior','SaidasCupom','EstoqueImportado','Diferenca','PrecoAnterior','PrecoNovo','Situacao','Usuario'],
  EstoqueLotes: ['Lote','Data','Posto','Usuario','Arquivo','Linhas','Novos','Atualizados','Entradas','Divergencias','Precos','Removidos','Responsavel'],
  Aplicacoes: ['Id','Fornecedor','CodigoFornecedor','CodigoProduto','Produto','Tipo','Marca','Modelo','Motor','Anos','Obs','CatalogoId','CriadoEm','CriadoPor','Fonte','FonteUrl','FonteData'],
  Catalogos: ['Id','Fornecedor','Nome','Url','Tipo','Linhas','CriadoEm','CriadoPor'],
  Log:        ['Data','Usuario','Acao','Detalhe']
};

const PERFIS = {
  TROCADOR:   ['ver','cadastro','os_editar','imprimir'],
  CAIXA:      ['ver','cadastro','os_editar','os_fechar','os_excluir','enviar','lembretes','extrato','imprimir','unificar','cupom'],
  IMPORTACAO: ['ver','ver_compra','importar','ajustar_estoque','cupom','cadastro','os_editar','os_fechar','imprimir','catalogo','gestao'],
  GERENTE:    ['ver','ver_compra','cadastro','os_editar','os_fechar','os_excluir','enviar','lembretes','extrato','imprimir','unificar','dashboard','ajustar_estoque','editar_preco','cupom','catalogo','gestao'],
  ADMIN:      ['*']
};

const GERAL = {
  EMAIL_ADMIN: 'apoio.escada@pichilau.com.br', MARCA_NOME: 'Postos Pichilau', MARCA_SUBTITULO: 'Troca de Óleo',
  COR_PRINCIPAL: '#4A1B6D', COR_DESTAQUE: '#FFC20E', COR_SECUNDARIA: '#58595B', ESTOQUE_TOLERANCIA: '0', DESCANSO_MINUTOS: '3', DESCANSO_IMAGENS: 'descanso.jpg',
  DESCANSO_TEXTO: 'Toque na tela para começar', CUPOM_ROTULO_OS: 'OS, O.S., ORDEM DE SERVICO, ORDEM', IMPORT_MAPA: '',
  TREINO_LIGADO: 'SIM', TREINO_CODIGOS: '',
  PROCURA_LIGADA: 'SIM', PROCURA_AUTO: 'SIM', PROCURA_DIAS: '30', PROCURA_MIN_CONSULTAS: '3', ESTOQUE_PARCIAIS: 'SIM', PRODUTOS_PARCIAIS: 'SIM', BAIXA_PARCIAIS: 'SIM', RANKING_TROCADOR: 'SIM', RANKING_COMISSAO: 'SIM', IMPRESSAO_REDE: 'SIM',
  BARRAS_QTD: 'SIM', CATALOGO_LOCAL: 'SIM', CATALOGO_FONTE: 'SIM', CATALOGO_LINKS: 'SIM', CATALOGO_SITES: 'Tecfil | https://catalogo.tecfil.com.br/\nWega | https://www.wegamotors.com/catalogo/\nLubrax (óleo por veículo) | https://www.lubrax.com.br/encontre-o-melhor-oleo'
};
function geral_() { const g = {}; Object.keys(GERAL).forEach(function (k) { g[k] = cfg_(k, GERAL[k]); }); return g; }
function geralPub_() { const g = geral_(); delete g.EMAIL_ADMIN; delete g.TREINO_CODIGOS; return g; }

const MSG = {
  troca: 'Olá, {nome}! Aqui é do {posto}. A troca de óleo do seu veículo {placa} ({modelo}) está prevista para {data}{km_txt}. Quer agendar? É só responder esta mensagem.',
  aniversario: 'Feliz aniversário, {nome}! 🎉 Toda a equipe do {posto} deseja um ótimo dia para você.',
  posvenda: 'Olá, {nome}! Aqui é do {posto}. Como está o veículo {placa} depois da troca de óleo do dia {data}? De 1 a 5, que nota você dá para o nosso atendimento?',
  os: 'Olá, {nome}! Segue o resumo da O.S. {os} do veículo {placa}: total {total}. Obrigado pela preferência! {posto}'
};

/* =================== ENTRADA =================== */
function doGet() {
  return json_({ ok: true, app: 'Troca de Óleo – Servidor', versao: VERSAO });
}
function doPost(e) {
  let res;
  const t0 = Date.now();
  try {
    const p = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    memoNovo_(); MED_ = p.medir ? [] : null; MED_T0_ = t0;
    if (p.fresco) MEMO_.semCache = true;   // botão Atualizar: lê direto da planilha
    res = rotear_(p);
  } catch (err) {
    res = { erro: String((err && err.message) || err) };
  }
  fecharGravacao_();
  if (MED_ && res && typeof res === 'object') res._ms = MED_.join(' ') + ' fim:' + (Date.now() - t0);
  return json_(res);
}
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function rotear_(p) {
  const a = p.acao;
  if (a === 'versao') return { ok: true, versao: VERSAO };
  const lu = luAcao_(p, 'troca'); if (lu) return lu;   // login único (1.15.0)
  if (a === 'login') return login_(p);
  if (a === 'publico') return { ok: true, geral: geralPub_() };
  if (a === 'pedirCodigo') return luPedirCodigo_({ codigo: p.login });
  if (a === 'redefinirSenha') return luRedefinir_({ codigo: p.login, cod: p.codigo, nova: p.senhaNova }, 'troca');
  if (a === 'agenteProximo') return agenteProximo_(p);
  if (a === 'agenteConcluir') return agenteConcluir_(p);
  const u = sessao_(p.token);
  if (!u && String(p.token || '').charAt(0) === 'U' && luSessao_(p.token)) return { erro: 'Seu cadastro não tem acesso ao Troca de Óleo. Se precisar, peça ao gerente.' };
  if (!u) return { erro: 'SESSAO', msg: 'Sessão expirada. Entre de novo.' };
  if (u.TrocarSenha === 'SIM' && a !== 'trocarSenha' && a !== 'sair') return { erro: 'TROCAR_SENHA' };
  const mapa = {
    sair: [sair_], trocarSenha: [trocarSenha_], quemSou: [quemSou_],
    sync: [sync_, 'ver'],
    salvarCliente: [salvarCliente_, 'cadastro'], importarClientes: [importarClientes_, 'dashboard'], unificarClientes: [unificarClientes_, 'unificar'],
    salvarVeiculo: [salvarVeiculo_, 'cadastro'],
    salvarModelo: [salvarModelo_, 'cadastro'], unificarModelos: [unificarModelos_, 'unificar'],
    salvarOS: [salvarOS_, 'os_editar'], listarOS: [listarOS_, 'ver'], obterOS: [obterOS_, 'ver'], excluirOS: [excluirOS_, 'os_excluir'], restaurarOS: [restaurarOS_, 'os_excluir'], anexarCupom: [anexarCupom_, 'cupom'], catalogos: [catalogos_, 'ver'], buscarAplicacoes: [buscarAplicacoesPosto_, 'ver'], catalogoBase: [catalogoBase_, 'ver'], enviarCatalogo: [enviarCatalogo_, 'catalogo'], excluirCatalogo: [excluirCatalogo_, 'catalogo'], acharOSCupom: [acharOSCupom_, 'cupom'], marcarLancada: [marcarLancada_, 'os_fechar'],
    enviarEmail: [enviarEmail_, 'enviar'],
    extrato: [extrato_, 'extrato'],
    lembretes: [lembretes_, 'lembretes'], salvarMensagens: [salvarMensagens_, 'gestao'], atualizarLembrete: [atualizarLembrete_, 'lembretes'], gerarLembretes: [gerarLembretesAgora_, 'lembretes'],
    dashboard: [dashboard_, 'dashboard'], gestaoTroca: [gestaoTroca_, 'ver'],
    importarProdutos: [importarProdutos_, 'importar'], salvarMapaImport: [salvarMapaImport_, 'importar'], ajustarEstoque: [ajustarEstoque_, 'ajustar_estoque'], editarPreco: [editarPreco_, 'editar_preco'], salvarCombustiveis: [salvarCombustiveis_, 'editar_preco'], produtosPosto: [produtosPosto_, 'ver'],
    estoqueLotes: [estoqueLotes_, 'ver_compra'], estoqueHistorico: [estoqueHistorico_, 'ver_compra'], estoqueMov: [estoqueMov_, 'ver_compra'],
    imprimir: [imprimir_, 'imprimir'], statusImpressao: [statusImpressao_, 'imprimir'], gerarPdf: [gerarPdf_, 'imprimir'],
    usuarios: [usuarios_, 'admin'], salvarUsuario: [salvarUsuario_, 'admin'],
    registrarProcura: [registrarProcura_, 'ver'], saldosPosto: [saldosPostoAcao_, 'ver'],
    sugestaoCompra: [sugestaoCompra_, 'ver'], salvarSugestaoCompra: [salvarSugestaoCompra_, 'ver'],
    config: [config_, 'admin'], salvarConfig: [salvarConfig_, 'admin']
  };
  const m = mapa[a];
  if (!m) return { erro: 'Ação desconhecida: ' + a };
  if (m[1] && !pode_(u, m[1])) return { erro: 'Seu login não tem permissão para esta ação.' };
  return m[0](p, u);
}

/* =================== PLANILHA =================== */
function ss_() { return SpreadsheetApp.getActiveSpreadsheet(); }
function aba_(nome) {
  const ss = ss_();
  let sh = ss.getSheetByName(nome);
  if (!sh) {
    sh = ss.insertSheet(nome);
    const h = ABAS[nome];
    sh.getRange(1, 1, sh.getMaxRows(), h.length).setNumberFormat('@');
    sh.getRange(1, 1, 1, h.length).setValues([h]).setFontWeight('bold').setBackground('#262B30').setFontColor('#ffffff');
    sh.setFrozenRows(1);
  } else if (ABAS[nome] && !ABA_OK_[nome]) {
    // versão nova com colunas novas: acrescenta no fim sem precisar rodar configurarPlanilha
    const cc = CacheService.getScriptCache(), ck = 'hdr_' + VERSAO + '_' + nome;
    if (!cc.get(ck)) {
      const h = cab_(sh);
      ABAS[nome].forEach(function (c) { if (h.indexOf(c) < 0) { sh.getRange(1, sh.getLastColumn() + 1).setValue(c).setFontWeight('bold'); h.push(c); suja_(nome); } });
      try { cc.put(ck, '1', 21600); } catch (e) { }
    }
  }
  ABA_OK_[nome] = true;
  return sh;
}
const ABA_OK_ = {};
function cab_(sh) { return sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String); }
function txt_(v) {
  if (v instanceof Date) {
    const s = Utilities.formatDate(v, TZ, 'yyyy-MM-dd HH:mm:ss');
    return s.slice(11) === '00:00:00' ? s.slice(0, 10) : s;
  }
  return v === null || v === undefined ? '' : String(v);
}
function cel_(v) {
  if (v === null || v === undefined) return '';
  const s = String(v);
  return s.charAt(0) === '=' ? "'" + s : s;
}
/* 1.17.0 – DESEMPENHO. Cada aba é lida UMA vez por pedido (MEMO_) e as mais usadas ficam no CacheService por 10 min, com versão:
   toda gravação troca a versão e a cópia deixa de valer. Dentro da trava (travar_) os dados vêm sempre da planilha.
   Mexeu à mão na planilha? Aparece em até 10 min, ou na hora pelo botão Atualizar do app. */
const ABAS_VCACHE = ['Config', 'Postos', 'Usuarios', 'Clientes', 'Veiculos', 'Modelos', 'Produtos', 'OS', 'Catalogos', 'Lembretes'];
const ABAS_FIXAS = { Config: 'Chave', Postos: 'Codigo', Usuarios: 'Login' };   // mudam pouco: na trava também valem do cache (gravar_ confere a linha)
let MEMO_ = { v: {}, sujas: {}, trava: false, semCache: false, cfg: null }, MED_ = null, MED_T0_ = 0;
function memoNovo_() { MEMO_ = { v: {}, sujas: {}, trava: false, semCache: false, cfg: null }; }
function med_(n) { if (MED_) MED_.push(n + ':' + (Date.now() - MED_T0_)); }
function novaVersao_(nomes) {
  try { const o = {}; nomes.forEach(function (n) { if (ABAS_VCACHE.indexOf(n) >= 0) o['tabv_' + n] = Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }); if (Object.keys(o).length) CacheService.getScriptCache().putAll(o, 21600); } catch (e) { }
}
/** Chamar depois de qualquer gravação na aba. Fora da trava, já confirma na planilha; dentro dela, a confirmação é ao soltar. */
function suja_(nome) {
  delete MEMO_.v[nome]; if (nome === 'Config') MEMO_.cfg = null;
  if (ABAS_VCACHE.indexOf(nome) < 0) return;
  MEMO_.sujas[nome] = 1; novaVersao_([nome]);
}
function fecharGravacao_() {
  const l = Object.keys(MEMO_.sujas); if (!l.length) return;
  try { SpreadsheetApp.flush(); } catch (e) { }
  novaVersao_(l); MEMO_.sujas = {};
}
function cacheLer_(cc, k) {
  const m = cc.get(k); if (!m || m.charAt(0) !== '#') return m;
  const n = +m.slice(1), ks = []; for (let i = 0; i < n; i++) ks.push(k + '_' + i);
  const o = cc.getAll(ks); let t = ''; for (let i = 0; i < n; i++) { if (o[ks[i]] == null) return null; t += o[ks[i]]; }
  return t;
}
function cacheGravar_(cc, k, txt, seg) {
  if (txt.length > 900000) return;
  if (txt.length < 60000) { cc.put(k, txt, seg); return; }
  const ps = {}; let n = 0; for (let i = 0; i < txt.length; i += 60000) ps[k + '_' + (n++)] = txt.slice(i, i + 60000);
  cc.putAll(ps, seg); cc.put(k, '#' + n, seg);
}
function lerAba_(nome) {
  if (MEMO_.v[nome]) return MEMO_.v[nome];
  const cc = CacheService.getScriptCache(), guarda = ABAS_VCACHE.indexOf(nome) >= 0 && !MEMO_.sujas[nome];
  let ver = '';
  if (guarda) {
    try {
      ver = cc.get('tabv_' + nome); if (!ver) { novaVersao_([nome]); ver = cc.get('tabv_' + nome) || ''; }
      if (ver && !MEMO_.semCache && (!MEMO_.trava || ABAS_FIXAS[nome])) { const o = JSON.parse(cacheLer_(cc, 'tab_' + nome) || 'null'); if (o && o.ver === ver) return (MEMO_.v[nome] = o); }
    } catch (e) { }
  }
  const sh = aba_(nome), all = sh.getDataRange().getValues();
  const o = { ver: ver, cab: all[0].map(String), v: all.slice(1).map(function (r) { return r.map(txt_); }) };
  med_('L.' + nome + '(' + o.v.length + ')');
  if (guarda && ver) { try { cacheGravar_(cc, 'tab_' + nome, JSON.stringify(o), 600); } catch (e) { } }
  return (MEMO_.v[nome] = o);
}
function ler_(nome) {
  const a = lerAba_(nome), h = a.cab;
  return a.v.map(function (r, i) { const o = { _linha: i + 2 }; for (let j = 0; j < h.length; j++) o[h[j]] = r[j]; return o; });
}
function gravar_(nome, obj) {
  const sh = aba_(nome);
  const h = cab_(sh);
  const row = h.map(function (c) { return cel_(obj[c]); });
  let lin = obj._linha || sh.getLastRow() + 1;
  if (obj._linha && ABAS_FIXAS[nome]) {   // linha veio do cache: confere se ainda é a mesma
    const c = h.indexOf(ABAS_FIXAS[nome]) + 1, k = String(obj[ABAS_FIXAS[nome]]);
    if (txt_(sh.getRange(lin, c).getValue()) !== k) { const ks = sh.getRange(1, c, sh.getLastRow(), 1).getValues().map(function (r) { return txt_(r[0]); }), i = ks.indexOf(k, 1); lin = i > 0 ? i + 1 : sh.getLastRow() + 1; }
  }
  sh.getRange(lin, 1, 1, h.length).setNumberFormat('@').setValues([row]);
  obj._linha = lin; suja_(nome);
  return obj;
}
function acrescentar_(nome, objs) {
  if (!objs.length) return;
  const sh = aba_(nome);
  const h = cab_(sh);
  const lin = sh.getLastRow() + 1, falta = lin + objs.length - 1 - sh.getMaxRows();
  if (falta > 0) sh.insertRowsAfter(sh.getMaxRows(), falta + 200);   // 1.16.0: aba nova nasce com 1000 linhas
  const rows = objs.map(function (o) { return h.map(function (c) { return cel_(o[c]); }); });
  sh.getRange(lin, 1, rows.length, h.length).setNumberFormat('@').setValues(rows); suja_(nome);
}
function trocarRef_(aba, campo, de, para) {
  const sh = aba_(aba);
  const n = sh.getLastRow();
  if (n < 2) return 0;
  const h = cab_(sh);
  const j = h.indexOf(campo);
  if (j < 0) return 0;
  const rg = sh.getRange(2, j + 1, n - 1, 1);
  const v = rg.getValues();
  let k = 0;
  v.forEach(function (r) { if (String(r[0]) === de) { r[0] = para; k++; } });
  if (k) { rg.setNumberFormat('@').setValues(v); suja_(aba); }
  return k;
}
function limpa_(o) { const r = Object.assign({}, o); delete r._linha; return r; }

/* =================== UTILITÁRIOS =================== */
function agora_() { return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm:ss'); }
function hoje_() { return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'); }
function dUTC_(s) { const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) : NaN; }
function diasEntre_(a, b) { return Math.round((dUTC_(b) - dUTC_(a)) / 864e5); }
function somaDias_(s, n) { return new Date(dUTC_(s) + n * 864e5).toISOString().slice(0, 10); }
function dataBR_(s) { const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[3] + '/' + m[2] + '/' + m[1] : ''; }
function num_(v) {
  if (typeof v === 'number') return isFinite(v) ? v : 0;
  let s = String(v || '').trim().replace(/[R$\s]/g, '');
  if (!s) return 0;
  if (s.indexOf(',') >= 0) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  const n = parseFloat(s);
  return isFinite(n) ? n : 0;
}
function arred_(n) { return Math.round(n * 100) / 100; }
function arred3_(n) { return Math.round(n * 1000) / 1000; }
function brl_(n) { return 'R$ ' + arred_(n).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
function milhar_(n) { return String(Math.round(num_(n))).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
function soDig_(s) { return String(s || '').replace(/\D/g, ''); }
function normPlaca_(s) { return String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }
function fmtPlaca_(p) { p = normPlaca_(p); return /^[A-Z]{3}\d{4}$/.test(p) ? p.slice(0, 3) + '-' + p.slice(3) : p; }
function norm_(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); }
function parse_(s, pad) { try { return s ? JSON.parse(s) : pad; } catch (e) { return pad; } }
let SEQ_ID_ = 0;
function novoId_(p) { SEQ_ID_ = (SEQ_ID_ + 1) % 100; return p + Utilities.formatDate(new Date(), TZ, 'yyMMddHHmmss') + ('0' + SEQ_ID_).slice(-2) + Math.floor(10 + Math.random() * 90); }
function primeiroNome_(s) { s = String(s || '').trim().split(/\s+/)[0] || ''; return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase(); }
function primeiroEmail_(s) { return String(s || '').split(/[;,\s]+/).filter(function (x) { return /@/.test(x); })[0] || ''; }
function escHtml_(s) { return String(s || '').replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
function preencher_(tpl, d) { return String(tpl || '').replace(/\{(\w+)\}/g, function (m, k) { return d[k] !== undefined ? d[k] : m; }); }
function log_(u, a, d) { try { acrescentar_('Log', [{ Data: agora_(), Usuario: u, Acao: a, Detalhe: String(d || '').slice(0, 500) }]); } catch (e) {} }
function travar_(ms) {
  const l = LockService.getScriptLock(); l.waitLock(ms || 25000);
  MEMO_.trava = true; Object.keys(MEMO_.v).forEach(function (n) { if (!ABAS_FIXAS[n]) delete MEMO_.v[n]; });   // o que foi lido antes da trava não vale para gravar
  return { releaseLock: function () { fecharGravacao_(); MEMO_.trava = false; l.releaseLock(); } };
}

function docValido_(d) { d = soDig_(d); if (d.length === 11) return cpfOk_(d); if (d.length === 14) return cnpjOk_(d); return false; }
function cpfOk_(c) {
  if (/^(\d)\1+$/.test(c)) return false;
  for (let t = 9; t < 11; t++) {
    let s = 0;
    for (let i = 0; i < t; i++) s += +c[i] * (t + 1 - i);
    if (((s * 10) % 11) % 10 !== +c[t]) return false;
  }
  return true;
}
function cnpjOk_(c) {
  if (/^(\d)\1+$/.test(c)) return false;
  const calc = function (n) {
    const pesos = n === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    let s = 0;
    for (let i = 0; i < n; i++) s += +c[i] * pesos[i];
    const r = s % 11;
    return r < 2 ? 0 : 11 - r;
  };
  return calc(12) === +c[12] && calc(13) === +c[13];
}

function cfg_(k, pad) { if (!MEMO_.cfg) { const m = {}; ler_('Config').forEach(function (x) { if (!(x.Chave in m)) m[x.Chave] = x.Valor; }); MEMO_.cfg = m; } const v = MEMO_.cfg[k]; return v !== undefined && v !== '' ? v : pad; }
function setCfg_(k, v, desc) {
  const r = ler_('Config').filter(function (x) { return x.Chave === k; })[0] || { Chave: k, Descricao: desc || '' };
  r.Valor = v;
  gravar_('Config', r);
}
function postoCfg_(cod) { return ler_('Postos').filter(function (x) { return x.Codigo === cod; })[0] || {}; }

/* =================== ACESSO =================== */
function pode_(u, p) { const ps = PERFIS[u.Perfil] || []; return ps.indexOf('*') >= 0 || ps.indexOf(p) >= 0; }
function postosDo_(u) {
  const todos = ler_('Postos').filter(function (x) { return x.Ativo === 'SIM'; }).map(function (x) { return x.Codigo; });
  if (pode_(u, '*') || u.Postos === 'TODOS') return todos;
  const meus = String(u.Postos || '').split(',').map(function (s) { return s.trim(); });
  return todos.filter(function (c) { return meus.indexOf(c) >= 0; });
}
function postoOk_(u, p) { return !!p && postosDo_(u).indexOf(p) >= 0; }
function postosPub_(u) {
  const meus = postosDo_(u);
  return ler_('Postos').filter(function (x) { return meus.indexOf(x.Codigo) >= 0; }).map(function (x) {
    const o = limpa_(x); delete o.TeamsWebhook; delete o.Emails; delete o.EmailsGerente; return o;
  });
}
function pubUser_(u) { return { login: u.Login, nome: u.Nome, nomePosto: u.NomePosto || '', perfil: u.Perfil, postos: u.Postos, perms: PERFIS[u.Perfil] || [] }; }
function hash_(salt, senha) {
  const b = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + '|' + String(senha || ''), Utilities.Charset.UTF_8);
  return b.map(function (x) { return ('0' + (x & 255).toString(16)).slice(-2); }).join('');
}
function sessao_(token) {
  if (!token) return null;
  if (String(token).charAt(0) === 'U') return usuarioLU_(luSessao_(token));
  const c = CacheService.getScriptCache();
  const s = c.get('tk_' + token);
  if (!s) return null;
  c.put('tk_' + token, s, 21600);
  const t = JSON.parse(s);
  const u = ler_('Usuarios').filter(function (x) { return x.Login === t.login; })[0];
  if (!u || u.Ativo !== 'SIM') return null;
  return u;
}
function login_(p) {
  // 1.15.0: login único – código do colaborador + PIN/senha (planilha do Parciais).
  const r = luLogin_({ codigo: p.login, senha: p.senha, aparelho: p.aparelho }, 'troca');
  if (r.erro) return { erro: r.msg || r.erro };
  const u = usuarioLU_(r.pessoa);
  if (!u) return { erro: 'Seu cadastro não tem acesso ao Troca de Óleo. Fale com o gerente.' };
  return { ok: true, token: r.tok, usuario: pubUser_(u), postos: postosPub_(u), trocarSenha: false };
}
/** Usuário do Troca para a pessoa do login único (perfil pela função no Parciais). Frentista não tem acesso. */
function usuarioLU_(pe) {
  if (!pe) return null;
  if (pe.admin) { const a = ler_('Usuarios').filter(function (x) { return x.Perfil === 'ADMIN' && x.Ativo === 'SIM'; })[0]; return a ? Object.assign({}, a, { TrocarSenha: 'NAO' }) : null; }
  const perfil = (pe.perfis && pe.perfis.troca) || (!(pe.apps && pe.apps.troca === '') && emTreino_(pe.codigo) ? 'TROCADOR' : ''); if (!perfil) return null;
  const c = CacheService.getScriptCache(), k = 'lut_' + pe.codigo, em = c.get(k);
  let u = ler_('Usuarios').filter(function (x) { return String(x.Login).toLowerCase() === String(pe.codigo).toLowerCase(); })[0];
  if (!u || (!em && (u.Perfil !== perfil || u.Ativo !== 'SIM' || u.Nome !== pe.nome))) {
    const postos = ler_('Postos').filter(function (x) { return x.Ativo === 'SIM'; });
    const po = postos.filter(function (x) { return String(x.CodigoPosto || '') === String(pe.posto) || x.Codigo === String(pe.posto); })[0] || (postos.length === 1 ? postos[0] : null);
    u = u || { Login: pe.codigo, CriadoEm: agora_(), Email: '', NomePosto: '', SenhaHash: '', Salt: '' };
    u.Nome = pe.nome; u.Perfil = perfil; u.Ativo = 'SIM'; u.TrocarSenha = 'NAO'; if (!u.Postos) u.Postos = po ? po.Codigo : '';
    gravar_('Usuarios', u); log_(u.Login, 'USUARIO_LOGIN_UNICO', perfil);
  }
  try { c.put(k, '1', 600); } catch (e) { }
  return Object.assign({}, u, { TrocarSenha: 'NAO' });
}
/** 1.16.0: frentista em treinamento na troca de óleo entra como TROCADOR (lista de códigos em Configurações). A função dele no Parciais não muda. */
function emTreino_(cod) {
  if (cfg_('TREINO_LIGADO', GERAL.TREINO_LIGADO) === 'NAO') return false;
  return String(cfg_('TREINO_CODIGOS', '')).split(/[;,\s]+/).filter(String).indexOf(String(cod)) >= 0;
}
function mascararEmail_(e) { const m = String(e || '').match(/^(.)(.*)(@.*)$/); return m ? m[1] + '***' + m[3] : ''; }
/** Esqueci a senha: código de 6 números para o e-mail do usuário (ou do administrador), vale 30 min, uso único. */
function pedirCodigo_(p) {
  const login = String(p.login || '').trim().toLowerCase();
  const c = CacheService.getScriptCache();
  if (!login) return { erro: 'Informe o usuário.' };
  if (c.get('cod_bloq_' + login)) return { erro: 'Muitas tentativas erradas. Aguarde 15 minutos.' };
  if (c.get('cod_espera_' + login)) return { erro: 'Um código acabou de ser enviado. Aguarde 2 minutos para pedir outro.' };
  const u = ler_('Usuarios').filter(function (x) { return String(x.Login).toLowerCase() === login && x.Ativo === 'SIM'; })[0];
  if (!u) return { erro: 'Usuário não encontrado ou inativo.' };
  const para = u.Email || cfg_('EMAIL_ADMIN', GERAL.EMAIL_ADMIN);
  const codigo = String(Math.floor(100000 + Math.random() * 900000));
  c.put('cod_' + login, JSON.stringify({ codigo: codigo, tent: 0 }), 1800);
  c.put('cod_espera_' + login, '1', 120);
  MailApp.sendEmail({ to: para, name: cfg_('MARCA_SUBTITULO', GERAL.MARCA_SUBTITULO),
    subject: 'Código para redefinir a senha – ' + cfg_('MARCA_SUBTITULO', GERAL.MARCA_SUBTITULO),
    htmlBody: '<p style="font-family:Arial,sans-serif;font-size:15px">Código para redefinir a senha do usuário <b>' + escHtml_(u.Login) + '</b> (' + escHtml_(u.Nome) + '):</p>' +
      '<p style="font-family:Arial,sans-serif;font-size:28px;font-weight:bold;letter-spacing:4px">' + codigo + '</p>' +
      '<p style="font-family:Arial,sans-serif;font-size:13px;color:#555">Vale por 30 minutos e só pode ser usado uma vez. Se você não pediu, ignore este e-mail.</p>' });
  log_(login, 'CODIGO_SENHA', para);
  return { ok: true, para: mascararEmail_(para), doAdmin: !u.Email };
}
function redefinirSenha_(p) {
  const login = String(p.login || '').trim().toLowerCase();
  const c = CacheService.getScriptCache();
  if (c.get('cod_bloq_' + login)) return { erro: 'Muitas tentativas erradas. Aguarde 15 minutos e peça outro código.' };
  const s = c.get('cod_' + login);
  if (!s) return { erro: 'Código vencido ou não pedido. Peça um novo código.' };
  const o = JSON.parse(s);
  if (o.codigo !== String(p.codigo || '').trim()) {
    o.tent++;
    if (o.tent >= 6) { c.remove('cod_' + login); c.put('cod_bloq_' + login, '1', 900); return { erro: 'Muitas tentativas erradas. Aguarde 15 minutos e peça outro código.' }; }
    c.put('cod_' + login, JSON.stringify(o), 1800);
    return { erro: 'Código incorreto. Restam ' + (6 - o.tent) + ' tentativa(s).' };
  }
  if (String(p.senhaNova || '').length < 6) return { erro: 'A nova senha precisa ter pelo menos 6 caracteres.' };
  const lock = travar_();
  try {
    const u = ler_('Usuarios').filter(function (x) { return String(x.Login).toLowerCase() === login; })[0];
    if (!u) return { erro: 'Usuário não encontrado.' };
    u.Salt = Utilities.getUuid().slice(0, 12); u.SenhaHash = hash_(u.Salt, p.senhaNova); u.TrocarSenha = 'NAO';
    gravar_('Usuarios', u);
  } finally { lock.releaseLock(); }
  c.remove('cod_' + login); c.remove('bloq_' + login);
  log_(login, 'SENHA_REDEFINIDA', 'por código');
  return { ok: true };
}
/** Emergência: no editor, Executar esta função envia o código do 1º administrador para o EMAIL_ADMIN. */
function enviarCodigoAdmin() {
  const a = ler_('Usuarios').filter(function (x) { return x.Perfil === 'ADMIN' && x.Ativo === 'SIM'; })[0];
  if (a) Logger.log(JSON.stringify(pedirCodigo_({ login: a.Login })));
}
function sair_(p) { if (String(p.token).charAt(0) === 'U') return luAcao_({ acao: 'luSair', tok: p.token }, 'troca'); CacheService.getScriptCache().remove('tk_' + p.token); return { ok: true }; }
function quemSou_(p, u) { return { ok: true, usuario: pubUser_(u), postos: postosPub_(u) }; }
function trocarSenha_(p, u) {
  if (String(p.token).charAt(0) === 'U') return luAcao_({ acao: 'luTrocar', tok: p.token, atual: p.senhaAtual, nova: p.senhaNova }, 'troca');
  if (hash_(u.Salt, p.senhaAtual) !== u.SenhaHash) return { erro: 'A senha atual não confere.' };
  if (String(p.senhaNova || '').length < 6) return { erro: 'A nova senha precisa ter pelo menos 6 caracteres.' };
  u.Salt = Utilities.getUuid().slice(0, 12);
  u.SenhaHash = hash_(u.Salt, p.senhaNova);
  u.TrocarSenha = 'NAO';
  gravar_('Usuarios', u);
  log_(u.Login, 'TROCOU_SENHA', '');
  return { ok: true };
}

/* =================== SINCRONIZAÇÃO =================== */
function sync_(p, u) {
  if (!postoOk_(u, p.posto)) return { erro: 'Posto não liberado para este login.' };
  const verCompra = pode_(u, 'ver_compra');
  const at = function (x) { return x.Status === 'ATIVO'; };
  const d = { clientes: ler_('Clientes').filter(at).map(limpa_), veiculos: ler_('Veiculos').filter(at).map(limpa_), modelos: ler_('Modelos').filter(at).map(limpa_), produtos: produtosRede_(p.posto, verCompra) };
  const r = { ok: true, postos: postosPub_(u), usuario: pubUser_(u), agente: agenteStatus_(p.posto), geral: geralPub_(), ts: agora_(), cat: catalogoVer_() };
  // 1.17.0: o app manda a marca do que já tem; se nada mudou, a lista não vai de novo
  r.ver = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, JSON.stringify(d), Utilities.Charset.UTF_8));
  if (p.ver && p.ver === r.ver) r.iguais = true; else Object.assign(r, d);
  return r;
}

/** Catálogo da rede: produtos do posto (com o estoque dele) + produtos cadastrados só em outros postos,
 *  com estoque 0 neste posto e preço do cadastro mais recente (Rede = 'SIM'). Estoque continua por posto. */
function produtosRede_(posto, verCompra) {
  const meus = {}, outros = {};
  ler_('Produtos').forEach(function (x) {
    if (!x.Codigo) return;
    if (x.Posto === posto) meus[x.Codigo] = x;
    else if (!outros[x.Codigo] || String(x.AtualizadoEm) > String(outros[x.Codigo].AtualizadoEm)) outros[x.Codigo] = x;
  });
  const pub = function (x, rede) {
    const o = limpa_(x); if (!verCompra) delete o.PrecoCompra; delete o.Lote;
    if (rede) { o.Posto = posto; o.Estoque = '0'; o.Rede = 'SIM'; o.PostoCadastro = x.Posto; }
    return o;
  };
  return Object.keys(meus).map(function (k) { return pub(meus[k], false); })
    .concat(Object.keys(outros).filter(function (k) { return !meus[k]; }).map(function (k) { return pub(outros[k], true); }));
}

/* =================== CLIENTES E VEÍCULOS =================== */
/** 1.21.0: lista de clientes do B2Click (só código e nome). Quem já existe com o mesmo código não muda; cadastro sem código e com o mesmo nome ganha o código. */
function importarClientes_(p, u) {
  const v = {}, lista = (p.lista || []).slice(0, 3000).map(function (x) { return { Codigo: String(x.Codigo || '').trim().slice(0, 20), Nome: String(x.Nome || '').replace(/\s+/g, ' ').trim().slice(0, 120) }; })
    .filter(function (x) { return /^\d+$/.test(x.Codigo) && x.Nome && !v[x.Codigo] && (v[x.Codigo] = 1); });
  if (!lista.length) return { erro: 'Nenhum cliente com código e nome.' };
  const lock = travar_();
  try {
    const nz = function (s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim(); };
    const cod = {}, nome = {}; ler_('Clientes').forEach(function (c) { if (c.Status !== 'ATIVO') return; if (c.Codigo) cod[String(c.Codigo).trim()] = c; else { const k = nz(c.Nome); nome[k] = k in nome ? null : c; } });
    const novos = [], ag = agora_(); let ja = 0, lig = 0;
    lista.forEach(function (x) {
      if (cod[x.Codigo]) { ja++; return; }
      const c = nome[nz(x.Nome)];
      if (c && lig < 200) { c.Codigo = x.Codigo; c.AtualizadoEm = ag; c.AtualizadoPor = u.Login; gravar_('Clientes', c); cod[x.Codigo] = c; nome[nz(x.Nome)] = null; lig++; return; }
      const n = { Id: novoId_('C'), Codigo: x.Codigo, Tipo: /\b(LTDA|S ?A|ME|EPP|EIRELI|MEI|CIA|TRANSPORTES?|TRANSPORTADORA|COMERCIO|INDUSTRIA|SERVICOS|PREFEITURA|MUNICIPIO|COOPERATIVA|ASSOCIACAO)\b/.test(nz(x.Nome)) ? 'PJ' : 'PF', Nome: x.Nome, AceitaMsg: 'NAO', PostoOrigem: p.posto || '', Status: 'ATIVO', CriadoEm: ag, CriadoPor: u.Login, AtualizadoEm: ag, AtualizadoPor: u.Login };
      novos.push(n); cod[x.Codigo] = n;
    });
    acrescentar_('Clientes', novos);
    log_(u.Login, 'CLIENTES_LISTA', novos.length + ' novos, ' + lig + ' ligados, ' + ja + ' ja existiam');
    return { ok: true, novos: novos.length, ligados: lig, existiam: ja, msg: novos.length + ' cliente(s) novo(s)' + (lig ? ', ' + lig + ' que já existia(m) ganharam o código' : '') + ' e ' + ja + ' já cadastrado(s).' };
  } finally { lock.releaseLock(); }
}
function salvarCliente_(p, u) {
  const lock = travar_();
  try {
    const c = p.cliente || {};
    c.Documento = soDig_(c.Documento);
    if (c.Documento && !docValido_(c.Documento)) return { erro: 'CPF/CNPJ inválido.' };
    c.Tipo = c.Documento.length === 14 ? 'PJ' : (c.Documento.length === 11 ? 'PF' : (c.Tipo || 'PF'));
    c.Nome = String(c.Nome || '').trim();
    if (!c.Nome) return { erro: 'Informe o nome.' };
    c.WhatsApp = soDig_(c.WhatsApp); c.Fone = soDig_(c.Fone); c.Email = String(c.Email || '').trim().toLowerCase();
    c.Codigo = String(c.Codigo || '').trim();
    const todos = ler_('Clientes');
    if (c.Codigo) {
      const dc = todos.filter(function (x) { return x.Status === 'ATIVO' && String(x.Codigo) === c.Codigo && x.Id !== c.Id; })[0];
      if (dc) return { erro: 'O código ' + c.Codigo + ' já está no cadastro de ' + dc.Nome + '.' };
    }
    if (c.Documento) {
      const d = todos.filter(function (x) { return x.Status === 'ATIVO' && x.Documento === c.Documento && x.Id !== c.Id; })[0];
      if (d) return { erro: 'DUPLICADO', msg: 'Já existe cliente com este CPF/CNPJ.', existente: limpa_(d) };
    }
    let reg;
    if (c.Id) {
      reg = todos.filter(function (x) { return x.Id === c.Id; })[0];
      if (!reg) return { erro: 'Cliente não encontrado.' };
    } else {
      reg = { Id: novoId_('C'), Status: 'ATIVO', CriadoEm: agora_(), CriadoPor: u.Login, PostoOrigem: p.posto || '' };
    }
    ['Codigo', 'Tipo', 'Documento', 'Nome', 'Fantasia', 'WhatsApp', 'Fone', 'Email', 'Nascimento', 'AceitaMsg', 'Obs'].forEach(function (k) { if (c[k] !== undefined) reg[k] = c[k]; });
    reg.AtualizadoEm = agora_(); reg.AtualizadoPor = u.Login;
    gravar_('Clientes', reg);
    const vs = [], erros = [];
    (p.veiculos || []).forEach(function (v) {
      v.ClienteId = reg.Id;
      const r = salvarVeiculoInterno_(v, u, p.posto);
      if (r.erro) erros.push(r); else vs.push(r.veiculo);
    });
    log_(u.Login, c.Id ? 'CLIENTE_EDITAR' : 'CLIENTE_NOVO', reg.Id);
    return { ok: true, cliente: limpa_(reg), veiculos: vs, erros: erros };
  } finally { lock.releaseLock(); }
}
function salvarVeiculo_(p, u) {
  const lock = travar_();
  try { return salvarVeiculoInterno_(p.veiculo || {}, u, p.posto); } finally { lock.releaseLock(); }
}
function salvarVeiculoInterno_(v, u, posto) {
  const placa = normPlaca_(v.Placa);
  if (!/^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/.test(placa)) return { erro: 'Placa inválida: ' + (v.Placa || '(vazia)'), placa: placa };
  if (!v.ClienteId) return { erro: 'Veículo sem cliente.', placa: placa };
  const todos = ler_('Veiculos');
  const outro = todos.filter(function (x) { return x.Status === 'ATIVO' && x.Placa === placa && x.Id !== v.Id; })[0];
  if (outro) {
    if (outro.ClienteId !== v.ClienteId && !v.transferir) {
      const dono = ler_('Clientes').filter(function (c) { return c.Id === outro.ClienteId; })[0] || {};
      return { erro: 'PLACA_EXISTE', placa: placa, clienteId: outro.ClienteId, clienteNome: dono.Nome || '', msg: 'A placa ' + fmtPlaca_(placa) + ' está no cadastro de ' + (dono.Nome || 'outro cliente') + '.' };
    }
    if (!v.Id) v.Id = outro.Id;
  }
  let reg = v.Id ? todos.filter(function (x) { return x.Id === v.Id; })[0] : null;
  if (!reg) reg = { Id: novoId_('V'), Status: 'ATIVO', CriadoEm: agora_(), CriadoPor: u.Login, UltimoPosto: posto || '' };
  const antes = reg.ClienteId;
  reg.Placa = placa;
  reg.ClienteId = v.ClienteId;
  reg.Status = v.remover ? 'INATIVO' : 'ATIVO';
  ['ModeloId', 'Ano', 'Cor', 'KmAtual', 'Obs'].forEach(function (k) { if (v[k] !== undefined) reg[k] = String(v[k]); });
  if (v.Ficha !== undefined) reg.Ficha = typeof v.Ficha === 'string' ? v.Ficha : JSON.stringify(v.Ficha || []);
  reg.AtualizadoEm = agora_(); reg.AtualizadoPor = u.Login;
  gravar_('Veiculos', reg);
  if (antes && antes !== reg.ClienteId) log_(u.Login, 'PLACA_TRANSFERIDA', placa + ' de ' + antes + ' para ' + reg.ClienteId);
  return { ok: true, veiculo: limpa_(reg) };
}
function unificarClientes_(p, u) {
  if (!p.manterId || !p.removerId || p.manterId === p.removerId) return { erro: 'Escolha dois cadastros diferentes.' };
  const lock = travar_(30000);
  try {
    const todos = ler_('Clientes');
    const m = todos.filter(function (x) { return x.Id === p.manterId; })[0];
    const r = todos.filter(function (x) { return x.Id === p.removerId; })[0];
    if (!m || !r) return { erro: 'Cadastro não encontrado.' };
    ['Codigo', 'Documento', 'Tipo', 'Nome', 'Fantasia', 'WhatsApp', 'Fone', 'Email', 'Nascimento', 'Obs'].forEach(function (k) { if (!m[k] && r[k]) m[k] = r[k]; });
    if (r.AceitaMsg === 'SIM') m.AceitaMsg = 'SIM';
    if (r.Obs && m.Obs && m.Obs.indexOf(r.Obs) < 0) m.Obs = m.Obs + ' | ' + r.Obs;
    m.AtualizadoEm = agora_(); m.AtualizadoPor = u.Login;
    gravar_('Clientes', m);
    const nv = trocarRef_('Veiculos', 'ClienteId', r.Id, m.Id);
    const no = trocarRef_('OS', 'ClienteId', r.Id, m.Id);
    trocarRef_('Lembretes', 'ClienteId', r.Id, m.Id);
    r.Status = 'UNIFICADO'; r.UnificadoEm = m.Id; r.AtualizadoEm = agora_(); r.AtualizadoPor = u.Login;
    gravar_('Clientes', r);
    log_(u.Login, 'CLIENTES_UNIFICADOS', r.Id + ' → ' + m.Id + ' (' + nv + ' placas, ' + no + ' O.S.)');
    const veiculos = ler_('Veiculos').filter(function (x) { return x.ClienteId === m.Id && x.Status === 'ATIVO'; }).map(limpa_);
    return { ok: true, cliente: limpa_(m), removidoId: r.Id, veiculos: veiculos };
  } finally { lock.releaseLock(); }
}

/* =================== MODELOS (CATÁLOGO DE VEÍCULOS) =================== */
function chaveModelo_(x) { return norm_([x.Tipo, x.Marca, x.Modelo, x.Motor].join(' ')); }
function salvarModelo_(p, u) {
  const lock = travar_();
  try {
    const m = p.modelo || {};
    if (!m.Tipo || !String(m.Marca || '').trim() || !String(m.Modelo || '').trim()) return { erro: 'Informe tipo, marca e modelo.' };
    const todos = ler_('Modelos');
    if (!p.forcar) {
      const k = chaveModelo_(m);
      const d = todos.filter(function (x) { return x.Status === 'ATIVO' && x.Id !== m.Id && chaveModelo_(x) === k; })[0];
      if (d) return { erro: 'DUPLICADO', msg: 'Este modelo já está no catálogo.', existente: limpa_(d) };
    }
    let reg = m.Id ? todos.filter(function (x) { return x.Id === m.Id; })[0] : null;
    if (m.Id && !reg) return { erro: 'Modelo não encontrado.' };
    if (!reg) reg = { Id: novoId_('M'), Status: 'ATIVO', CriadoEm: agora_(), CriadoPor: u.Login };
    ['Tipo', 'Marca', 'Modelo', 'Motor', 'Anos', 'IntervaloKm', 'IntervaloDias', 'Obs'].forEach(function (k) { if (m[k] !== undefined) reg[k] = String(m[k]).trim(); });
    if (m.Ficha !== undefined) reg.Ficha = typeof m.Ficha === 'string' ? m.Ficha : JSON.stringify(m.Ficha || []);
    reg.AtualizadoEm = agora_(); reg.AtualizadoPor = u.Login;
    gravar_('Modelos', reg);
    log_(u.Login, m.Id ? 'MODELO_EDITAR' : 'MODELO_NOVO', reg.Id + ' ' + reg.Marca + ' ' + reg.Modelo);
    return { ok: true, modelo: limpa_(reg) };
  } finally { lock.releaseLock(); }
}
function unificarModelos_(p, u) {
  if (!p.manterId || !p.removerId || p.manterId === p.removerId) return { erro: 'Escolha dois modelos diferentes.' };
  const lock = travar_(30000);
  try {
    const todos = ler_('Modelos');
    const m = todos.filter(function (x) { return x.Id === p.manterId; })[0];
    const r = todos.filter(function (x) { return x.Id === p.removerId; })[0];
    if (!m || !r) return { erro: 'Modelo não encontrado.' };
    ['Motor', 'Anos', 'IntervaloKm', 'IntervaloDias', 'Obs'].forEach(function (k) { if (!m[k] && r[k]) m[k] = r[k]; });
    if (parse_(m.Ficha, []).length === 0 && parse_(r.Ficha, []).length) m.Ficha = r.Ficha;
    m.AtualizadoEm = agora_(); m.AtualizadoPor = u.Login;
    gravar_('Modelos', m);
    const nv = trocarRef_('Veiculos', 'ModeloId', r.Id, m.Id);
    r.Status = 'UNIFICADO'; r.UnificadoEm = m.Id; r.AtualizadoEm = agora_(); r.AtualizadoPor = u.Login;
    gravar_('Modelos', r);
    log_(u.Login, 'MODELOS_UNIFICADOS', r.Id + ' → ' + m.Id + ' (' + nv + ' veículos)');
    return { ok: true, modelo: limpa_(m), removidoId: r.Id };
  } finally { lock.releaseLock(); }
}

/* =================== ORDENS DE SERVIÇO =================== */
function proxNumero_(posto) {
  const pr = PropertiesService.getScriptProperties();
  let n = Number(pr.getProperty('SEQ_' + posto) || 0);
  if (!n) ler_('OS').forEach(function (o) { if (o.Posto === posto) n = Math.max(n, Number(o.Numero) || 0); });
  n++;
  pr.setProperty('SEQ_' + posto, String(n));
  return n;
}
function osPub_(o) { const r = limpa_(o); r.Itens = parse_(o.Itens, []); return r; }
function salvarOS_(p, u) {
  const o = p.os || {};
  const posto = o.Posto || p.posto;
  if (!postoOk_(u, posto)) return { erro: 'Posto não liberado para este login.' };
  const lock = travar_();
  try {
    const todos = ler_('OS');
    let reg = o.Id ? todos.filter(function (x) { return x.Id === o.Id; })[0] : null;
    if (o.Id && !reg) return { erro: 'O.S. não encontrada.' };
    if (reg && reg.Status === 'EXCLUIDA') return { erro: 'Esta O.S. foi excluída e não pode ser editada.' };
    if (reg && reg.Status === 'FECHADA' && !pode_(u, 'os_fechar')) return { erro: 'O.S. fechada só pode ser alterada pelo caixa ou gerente.' };
    if (p.fechar && !pode_(u, 'os_fechar')) return { erro: 'Seu login não fecha O.S.' };
    if (!o.ClienteId) return { erro: 'Escolha o cliente.' };
    const chave = soDig_(o.CupomChave), numCupom = String(o.CupomNumero || '').trim();
    if (chave || numCupom) {
      const usado = todos.filter(function (x) {
        return x.Status !== 'EXCLUIDA' && x.Id !== o.Id && ((chave && x.CupomChave === chave) || (!chave && numCupom && x.Posto === posto && x.CupomNumero === numCupom));
      })[0];
      if (usado) return { erro: 'Este cupom já está vinculado à O.S. nº ' + usado.Numero + '.' };
    }
    if (!reg) {
      const n = proxNumero_(posto);
      reg = { Id: posto + '-' + n, Posto: posto, Numero: String(n), Status: 'ABERTA', CriadoEm: agora_(), CriadoPor: u.Login };
    }
    const itens = (o.Itens || []).map(function (i) {
      const q = num_(i.qtd), pr = num_(i.preco);
      return { codigo: String(i.codigo || ''), barras: String(i.barras || '').slice(0, 40), nome: String(i.nome || ''), tipo: i.tipo || 'OUTRO', qtd: q, preco: pr, total: arred_(q * pr) };
    }).filter(function (i) { return i.nome && i.qtd > 0; });
    const temCupom = !!(soDig_(o.CupomChave) || String(o.CupomNumero || '').trim() || reg.CupomChave || reg.CupomNumero);
    if (p.fechar && !temCupom && postoCfg_(posto).VenderSemEstoque === 'NAO') {
      const prods = {}, sd = saldosPosto_(posto).itens;   // 1.17.0: vale o saldo mais novo (Parciais)
      ler_('Produtos').forEach(function (x) { if (x.Posto === posto) { if (sd[x.Codigo] !== undefined) x.Estoque = String(sd[x.Codigo]); prods[x.Codigo] = x; } });
      const soma = {};
      itens.forEach(function (i) { if (i.codigo && prods[i.codigo]) soma[i.codigo] = (soma[i.codigo] || 0) + i.qtd; });
      const falta = Object.keys(soma).filter(function (k) { return soma[k] > num_(prods[k].Estoque) + 0.0005; })
        .map(function (k) { return prods[k].Nome + ' (estoque ' + num_(prods[k].Estoque) + ', na O.S. ' + soma[k] + ')'; });
      if (falta.length) return { erro: 'Este posto está configurado para não vender sem estoque. Sem saldo: ' + falta.join('; ') + '.' };
    }
    const itensAntes = parse_(reg.Itens, []), baixadoAntes = reg.EstoqueBaixado === 'SIM';
    const sub = itens.reduce(function (s, i) { return s + i.total; }, 0);
    const desc = pode_(u, 'os_fechar') ? num_(o.Desconto) : num_(reg.Desconto);
    Object.assign(reg, {
      Data: o.Data || hoje_(), ClienteId: o.ClienteId, ClienteNome: o.ClienteNome || '', Placa: normPlaca_(o.Placa), VeiculoId: o.VeiculoId || '',
      Km: String(o.Km || ''), TrocaOleo: o.TrocaOleo ? 'SIM' : 'NAO', Subtotal: arred_(sub), Desconto: arred_(desc), Total: arred_(sub - desc),
      Obs: o.Obs || '', Itens: JSON.stringify(itens), AtualizadoEm: agora_(), AtualizadoPor: u.Login
    });
    if (o.Origem) reg.Origem = String(o.Origem);
    if (o.Pagamento) reg.Pagamento = o.Pagamento === 'PRAZO' ? 'PRAZO' : 'VISTA';
    if (o.CaixaNome !== undefined && String(o.CaixaNome).trim()) reg.CaixaNome = String(o.CaixaNome).trim().slice(0, 60);
    if (chave || numCupom) { reg.CupomChave = chave; reg.CupomNumero = numCupom; reg.CupomData = String(o.CupomData || ''); reg.CupomTotal = String(num_(o.CupomTotal) || ''); }
    if (p.fechar && reg.Status !== 'FECHADA') { reg.Status = 'FECHADA'; reg.FechadoEm = agora_(); reg.FechadoPor = u.Login; }
    let estoque = [];
    const ref = 'O.S. ' + reg.Id + (reg.CupomNumero ? ' / cupom ' + reg.CupomNumero : '');
    if ((reg.CupomChave || reg.CupomNumero) && reg.Status === 'FECHADA') {
      if (!baixadoAntes) {
        estoque = movimentarEstoque_(posto, itens, -1, 'SAIDA_CUPOM', ref, u.Login, reg.CupomData);
        reg.EstoqueBaixado = 'SIM';
      } else if (JSON.stringify(itensAntes) !== reg.Itens) {
        estoque = movimentarEstoque_(posto, itensAntes, 1, 'ESTORNO_EDICAO', ref, u.Login)
          .concat(movimentarEstoque_(posto, itens, -1, 'SAIDA_CUPOM', ref + ' (editada)', u.Login));
      }
    }
    gravar_('OS', reg);
    const avisoEst = reg.EstoqueBaixado === 'SIM' ? baixaParciais_(reg, u, !baixadoAntes) : '';
    let veiculo = null;
    if (reg.VeiculoId) veiculo = atualizarVeiculoPelaOS_(reg, u);
    log_(u.Login, p.fechar ? 'OS_FECHAR' : 'OS_SALVAR', reg.Id);
    return { ok: true, os: osPub_(reg), veiculo: veiculo, estoque: estoque, avisoEstoque: avisoEst };
  } finally { lock.releaseLock(); }
}
function atualizarVeiculoPelaOS_(os, u) {
  const v = ler_('Veiculos').filter(function (x) { return x.Id === os.VeiculoId; })[0];
  if (!v) return null;
  const km = num_(os.Km);
  if (km && km >= num_(v.KmAtual)) v.KmAtual = String(km);
  v.UltimoPosto = os.Posto;
  const ehMaisNova = !v.UltimaTrocaData || os.Data >= v.UltimaTrocaData;
  if (os.Status === 'FECHADA' && os.TrocaOleo === 'SIM' && ehMaisNova) {
    const m = ler_('Modelos').filter(function (x) { return x.Id === v.ModeloId; })[0] || {};
    const pc = postoCfg_(os.Posto);
    const intKm = num_(m.IntervaloKm) || num_(pc.IntervaloKm) || 10000;
    const intDias = num_(m.IntervaloDias) || num_(pc.IntervaloDias) || 180;
    const ant = ler_('OS').filter(function (x) { return x.VeiculoId === v.Id && x.Status === 'FECHADA' && x.TrocaOleo === 'SIM' && x.Id !== os.Id && x.Data < os.Data; })
      .sort(function (a, b) { return a.Data < b.Data ? 1 : -1; })[0];
    let dias = intDias;
    if (ant && km) {
      const dk = km - num_(ant.Km), dd = diasEntre_(ant.Data, os.Data);
      if (dk > 0 && dd > 0) dias = Math.max(7, Math.min(intDias, Math.round(intKm / (dk / dd))));
    }
    v.UltimaTrocaData = os.Data; v.UltimaTrocaKm = km ? String(km) : '';
    v.ProximaKm = km ? String(km + intKm) : ''; v.ProximaData = somaDias_(os.Data, dias);
  }
  v.AtualizadoEm = agora_(); v.AtualizadoPor = u.Login;
  gravar_('Veiculos', v);
  return limpa_(v);
}
function listarOS_(p, u) {
  const postos = p.posto === 'TODOS' ? postosDo_(u) : [p.posto];
  if (!postos.every(function (x) { return postoOk_(u, x); })) return { erro: 'Posto não liberado.' };
  const placa = normPlaca_(p.placa);
  let l = ler_('OS').filter(function (o) {
    return postos.indexOf(o.Posto) >= 0 && (!p.status ? o.Status !== 'EXCLUIDA' : o.Status === p.status) &&
      (!p.de || o.Data >= p.de) && (!p.ate || o.Data <= p.ate) && (!p.clienteId || o.ClienteId === p.clienteId) && (!placa || o.Placa === placa);
  });
  l.sort(function (a, b) { return a.AtualizadoEm < b.AtualizadoEm ? 1 : -1; });
  return { ok: true, lista: l.slice(0, Number(p.limite) || 200).map(osPub_) };
}
function obterOS_(p, u) {
  const cup = soDig_(p.cupom).replace(/^0+/, '');
  const o = ler_('OS').filter(function (x) {
    if (p.id) return x.Id === p.id;
    if (cup) return x.Posto === p.posto && x.Status !== 'EXCLUIDA' && soDig_(x.CupomNumero).replace(/^0+/, '') === cup;
    return x.Posto === p.posto && String(x.Numero) === String(Number(p.numero));
  })[0];
  if (!o || !postoOk_(u, o.Posto)) return { erro: 'O.S. não encontrada.' };
  return { ok: true, os: osPub_(o) };
}
/** Caixa: marca (ou desmarca) que a venda da O.S. já foi digitada no B2Click. */
function marcarLancada_(p, u) {
  const lock = travar_();
  try {
    const o = ler_('OS').filter(function (x) { return x.Id === p.id; })[0];
    if (!o || !postoOk_(u, o.Posto)) return { erro: 'O.S. não encontrada.' };
    if (o.Status === 'EXCLUIDA') return { erro: 'O.S. excluída.' };
    if (p.desfazer) { o.LancadaEm = ''; o.LancadaPor = ''; } else { o.LancadaEm = agora_(); o.LancadaPor = u.Login; }
    gravar_('OS', o);
    log_(u.Login, p.desfazer ? 'OS_DESMARCAR_LANCADA' : 'OS_LANCADA_B2CLICK', o.Id + ' nº ' + o.Numero);
    return { ok: true, os: osPub_(o) };
  } finally { lock.releaseLock(); }
}
/** Resgata uma O.S. excluída. Com cupom volta FECHADA e baixa o estoque de novo; sem cupom volta como estava (aberta ou fechada). */
function restaurarOS_(p, u) {
  const lock = travar_();
  try {
    const todas = ler_('OS');
    const o = todas.filter(function (x) { return x.Id === p.id; })[0];
    if (!o || !postoOk_(u, o.Posto)) return { erro: 'O.S. não encontrada.' };
    if (o.Status !== 'EXCLUIDA') return { erro: 'Esta O.S. não está excluída.' };
    const chave = soDig_(o.CupomChave), num = String(o.CupomNumero || '').trim();
    if (chave || num) {
      const dup = todas.filter(function (x) { return x.Id !== o.Id && x.Status !== 'EXCLUIDA' && ((chave && x.CupomChave === chave) || (!chave && x.Posto === o.Posto && x.CupomNumero === num)); })[0];
      if (dup) return { erro: 'O cupom desta O.S. já está na O.S. nº ' + dup.Numero + '. Não dá para resgatar com o mesmo cupom.' };
    }
    o.Status = (chave || num || o.FechadoEm) ? 'FECHADA' : 'ABERTA';
    o.RestauradaEm = agora_(); o.RestauradaPor = u.Login;
    let estoque = [];
    if ((chave || num) && o.EstoqueBaixado === 'ESTORNADO') {
      estoque = movimentarEstoque_(o.Posto, parse_(o.Itens, []), -1, 'SAIDA_CUPOM', 'O.S. ' + o.Id + ' (resgatada)', u.Login);
      o.EstoqueBaixado = 'SIM';
    }
    gravar_('OS', o);
    log_(u.Login, 'OS_RESGATAR', o.Id + ' nº ' + o.Numero + ' (excluída antes por ' + o.ExcluidoPor + ': ' + o.MotivoExclusao + ')');
    return { ok: true, os: osPub_(o), estoque: estoque, avisoEstoque: o.EstoqueBaixado === 'SIM' ? baixaParciais_(o, u, true) : '' };
  } finally { lock.releaseLock(); }
}
/* =================== CATÁLOGO DE APLICAÇÃO (fornecedores: qual filtro/óleo serve em qual veículo) =================== */
function pastaCatalogos_() {
  const it = DriveApp.getFoldersByName('Troca de Óleo - Catálogos de fornecedores');
  return it.hasNext() ? it.next() : DriveApp.createFolder('Troca de Óleo - Catálogos de fornecedores');
}
function catalogos_() {
  return { ok: true, lista: ler_('Catalogos').map(limpa_).sort(function (a, b) { return a.CriadoEm < b.CriadoEm ? 1 : -1; }), cfgMapa: cfg_('CATALOGO_MAPA', '') };
}
function buscarAplicacoesPosto_(p, u) { return postoOk_(u, p.posto) ? buscarAplicacoes_(p) : { erro: 'Sem acesso a este posto.' }; }
/** 24.280, 24-280 e 24280 são o mesmo modelo; VW, GM e MB são apelidos das montadoras. */
function juntaNum_(s) { return String(s || '').replace(/(\d)[.\-](?=\d{3}(\D|$))/g, '$1'); }
/** O ano cai em alguma faixa? Ex.: (2001–2006), (05/2010→), (83→). */
function anoServe_(s, ano) {
  const c4 = function (x) { x = +String(x).split('/').pop(); return x < 100 ? x + (x > 40 ? 1900 : 2000) : x; };
  return (String(s).match(/(?:\d{1,2}\/)?\d{2,4}(?:→|–(?:\d{1,2}\/)?\d{2,4})/g) || []).some(function (f) {
    if (/→$/.test(f)) return ano >= c4(f.slice(0, -1));
    const p = f.split('–'); return ano >= c4(p[0]) && ano <= c4(p[1]);
  });
}
function apelidos_(m) {
  const n = norm_(m);
  return /volkswagen/.test(n) ? 'vw volks' : /general motors|chevrolet/.test(n) ? 'gm chevrolet general motors' : /mercedes/.test(n) ? 'mb mercedes benz' : '';
}
/** Busca por veículo (marca, modelo, motor, ano) ou por produto/código. Todas as palavras precisam aparecer. */
function buscarAplicacoes_(p) {
  const toks = norm_(p.q).split(' ').filter(String), cod = String(p.codigoProduto || '').trim();
  const toksJ = norm_(juntaNum_(p.q)).split(' ').filter(String);
  const tem = function (t, k, a) { return t.indexOf(k) >= 0 || (/^(19[5-9]\d|20[0-4]\d)$/.test(k) && anoServe_(a.Motor + ' ' + a.Anos, +k)); };
  if (!toks.length && !cod) return { ok: true, lista: [] };
  const l = ler_('Aplicacoes').filter(function (a) {
    if (cod) return a.CodigoProduto.split(/[;,\s]+/).indexOf(cod) >= 0;   // 1.16.0: veículos de um produto nosso (código do B2Click)
    const bruto = [a.Fornecedor, a.CodigoFornecedor, a.CodigoProduto, a.Produto, a.Tipo, a.Marca, apelidos_(a.Marca), a.Modelo, a.Motor, a.Anos, a.Obs].join(' ');
    const t = norm_(bruto), tj = norm_(juntaNum_(bruto));
    return toks.every(function (k) { return tem(t, k, a); }) || toksJ.every(function (k) { return tem(tj, k, a); });
  });
  const s = saldosPosto_(String(p.posto || ''));
  return { ok: true, total: l.length, lista: l.slice(0, Number(p.limite) || 300).map(limpa_), saldos: { em: s.em, fonte: s.fonte, itens: s.itens } };
}
/** 1.17.0: catálogo inteiro para o aparelho procurar sem esperar o servidor. Só vai de novo quando algum catálogo muda. */
const CAT_COLS = ['Fornecedor', 'CodigoFornecedor', 'CodigoProduto', 'Produto', 'Tipo', 'Marca', 'Modelo', 'Motor', 'Anos', 'Obs', 'Fonte', 'FonteUrl', 'FonteData'];
function catalogoVer_() { return ler_('Catalogos').map(function (c) { return c.Id + ':' + c.Linhas; }).join('|') || '0'; }
function catalogoBase_(p, u) {
  if (!postoOk_(u, p.posto)) return { erro: 'Sem acesso a este posto.' };
  const ver = catalogoVer_(); if (p.ver && p.ver === ver) return { ok: true, ver: ver, iguais: true };
  const a = lerAba_('Aplicacoes'), ix = CAT_COLS.map(function (c) { return a.cab.indexOf(c); });
  return { ok: true, ver: ver, cols: CAT_COLS, linhas: a.v.filter(function (r) { return r[0]; }).map(function (r) { return ix.map(function (i) { return i < 0 ? '' : r[i]; }); }) };
}
/** Recebe o arquivo (PDF/planilha, guardado no Drive) e, se for planilha, as linhas já mapeadas. Envio em partes: a 1ª cria o catálogo. */
function enviarCatalogo_(p, u) {
  const lock = travar_(60000);
  try {
    let cat = p.catalogoId ? ler_('Catalogos').filter(function (c) { return c.Id === p.catalogoId; })[0] : null;
    if (!cat) {
      const forn = String(p.fornecedor || '').trim();
      if (!forn) return { erro: 'Informe o fornecedor.' };
      cat = { Id: novoId_('K'), Fornecedor: forn.slice(0, 60), Nome: String(p.nome || 'catalogo').slice(0, 120), Tipo: String(p.tipo || ''), Linhas: '0', CriadoEm: agora_(), CriadoPor: u.Login };
      if (p.arquivo) {
        const f = pastaCatalogos_().createFile(Utilities.newBlob(Utilities.base64Decode(p.arquivo), String(p.mime || 'application/octet-stream'), cat.Nome));
        f.setDescription('Catálogo de aplicação – ' + cat.Fornecedor);
        cat.Url = f.getUrl();
      }
      if (p.substituir) {
        const velhos = ler_('Catalogos').filter(function (c) { return norm_(c.Fornecedor) === norm_(cat.Fornecedor); }).map(function (c) { return c.Id; });
        if (velhos.length) removerAplicacoes_(velhos);
      }
    }
    const linhas = (p.linhas || []).map(function (l) {
      return { Id: novoId_('A'), Fornecedor: cat.Fornecedor, CodigoFornecedor: String(l.CodigoFornecedor || '').trim().slice(0, 40), CodigoProduto: String(l.CodigoProduto || '').trim().slice(0, 300),
        Produto: String(l.Produto || '').trim().slice(0, 120), Tipo: String(l.Tipo || '').trim().slice(0, 40), Marca: String(l.Marca || '').trim().slice(0, 40), Modelo: String(l.Modelo || '').trim().slice(0, 120),
        Motor: String(l.Motor || '').trim().slice(0, 1500), Anos: String(l.Anos || '').trim().slice(0, 30), Obs: String(l.Obs || '').trim().slice(0, 200), CatalogoId: cat.Id, CriadoEm: agora_(), CriadoPor: u.Login,
        Fonte: String(l.Fonte || '').trim().slice(0, 80), FonteUrl: /^https:\/\//i.test(String(l.FonteUrl || '').trim()) ? String(l.FonteUrl).trim().slice(0, 300) : '', FonteData: dataFonte_(l.FonteData) };
    }).filter(function (l) { return l.CodigoFornecedor || l.Produto || l.CodigoProduto; });
    if (linhas.length) acrescentar_('Aplicacoes', linhas);
    cat.Linhas = String(num_(cat.Linhas) + linhas.length);
    gravar_('Catalogos', cat);
    if (p.mapa) setCfg_('CATALOGO_MAPA', JSON.stringify(p.mapa), 'Padrão de colunas dos catálogos de aplicação');
    if (p.ultimo) log_(u.Login, 'CATALOGO_ENVIADO', cat.Fornecedor + ' – ' + cat.Nome + ' – ' + cat.Linhas + ' linha(s)');
    return { ok: true, catalogo: limpa_(cat) };
  } finally { lock.releaseLock(); }
}
/** Data da informação: aceita aaaa-mm-dd ou dd/mm/aaaa; outra coisa fica em branco. */
function dataFonte_(v) {
  const s = String(v || '').trim();
  const i = s.match(/^(\d{4})-(\d{2})-(\d{2})/); if (i) return i[0];
  const b = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/); return b ? b[3] + '-' + ('0' + b[2]).slice(-2) + '-' + ('0' + b[1]).slice(-2) : '';
}
function removerAplicacoes_(ids) {
  const sh = aba_('Aplicacoes'), n = sh.getLastRow();
  if (n < 2) return;
  const h = cab_(sh), ic = h.indexOf('CatalogoId');
  const v = sh.getRange(2, 1, n - 1, h.length).getValues();
  const fica = v.filter(function (r) { return ids.indexOf(txt_(r[ic])) < 0; });
  sh.getRange(2, 1, n - 1, h.length).clearContent();
  if (fica.length) sh.getRange(2, 1, fica.length, h.length).setValues(fica);
  suja_('Aplicacoes');
}
function excluirCatalogo_(p, u) {
  const lock = travar_(60000);
  try {
    const c = ler_('Catalogos').filter(function (x) { return x.Id === p.id; })[0];
    if (!c) return { erro: 'Catálogo não encontrado.' };
    removerAplicacoes_([c.Id]);
    const sh = aba_('Catalogos'); sh.deleteRow(c._linha); suja_('Catalogos');
    log_(u.Login, 'CATALOGO_EXCLUIDO', c.Fornecedor + ' – ' + c.Nome);
    return { ok: true };
  } finally { lock.releaseLock(); }
}

/* =================== CUPOM / NF-e EM PDF ANEXADO DEPOIS (caixa só informou o nº) =================== */
function pastaCupons_() {
  const it = DriveApp.getFoldersByName('Troca de Óleo - Cupons e NF-e');
  return it.hasNext() ? it.next() : DriveApp.createFolder('Troca de Óleo - Cupons e NF-e');
}
/** Acha a O.S. do cupom: 1º pelo nº do cupom que o caixa digitou, 2º pela chave, 3º pelo nº da O.S. escrito no cupom. */
function acharOSCupom_(p, u) {
  const postos = postosDo_(u), cup = soDig_(p.numero).replace(/^0+/, ''), chave = soDig_(p.chave);
  const l = ler_('OS').filter(function (x) { return x.Status !== 'EXCLUIDA' && postos.indexOf(x.Posto) >= 0 && (!p.posto || x.Posto === p.posto); });
  let o = chave && l.filter(function (x) { return x.CupomChave === chave; })[0], como = 'chave';
  if (!o && cup) { o = l.filter(function (x) { return soDig_(x.CupomNumero).replace(/^0+/, '') === cup; })[0]; como = 'cupom'; }
  if (!o && p.osNumero) { o = l.filter(function (x) { return x.Posto === (p.posto || x.Posto) && String(x.Numero) === String(Number(p.osNumero)); })[0]; como = 'os'; }
  return o ? { ok: true, os: osPub_(o), como: como } : { ok: true, os: null };
}
function anexarCupom_(p, u) {
  const lock = travar_(60000);
  try {
    const todas = ler_('OS');
    const o = todas.filter(function (x) { return x.Id === p.id; })[0];
    if (!o || !postoOk_(u, o.Posto) || o.Status === 'EXCLUIDA') return { erro: 'O.S. não encontrada.' };
    const chave = soDig_(p.chave), num = String(Number(soDig_(p.numero)) || '');
    if (chave && o.CupomChave && o.CupomChave !== chave) return { erro: 'Esta O.S. já tem outra chave de cupom (' + o.CupomNumero + ').' };
    if (chave) {
      const dup = todas.filter(function (x) { return x.Id !== o.Id && x.Status !== 'EXCLUIDA' && x.CupomChave === chave; })[0];
      if (dup) return { erro: 'Este cupom já está na O.S. nº ' + dup.Numero + '.' };
    }
    if (chave) o.CupomChave = chave;
    if (num && !o.CupomNumero) o.CupomNumero = num;
    if (p.data && !o.CupomData) o.CupomData = String(p.data);
    if (p.total && !num_(o.CupomTotal)) o.CupomTotal = String(num_(p.total));
    if (p.modelo) o.CupomModelo = String(p.modelo);
    if (p.semCliente !== undefined) o.CupomSemCliente = p.semCliente ? 'SIM' : '';
    if (p.pdf) {
      const ehXml = /\.xml$/i.test(String(p.pdfNome || ''));
      const blob = Utilities.newBlob(Utilities.base64Decode(p.pdf), ehXml ? 'application/xml' : 'application/pdf', String(p.pdfNome || ('cupom-' + (o.CupomNumero || o.Id) + '.pdf')).slice(0, 120));
      const f = pastaCupons_().createFile(blob);
      f.setDescription('O.S. ' + o.Numero + ' (' + o.Posto + ') – cupom ' + (o.CupomNumero || ''));
      if (ehXml) o.CupomXml = f.getUrl(); else o.CupomPdf = f.getUrl();
    }
    o.CupomAnexadoPor = u.Login + ' ' + agora_();
    if (o.Status !== 'FECHADA') { o.Status = 'FECHADA'; o.FechadoEm = agora_(); o.FechadoPor = u.Login; }
    let estoque = [];
    const estNovo = (o.CupomChave || o.CupomNumero) && o.EstoqueBaixado !== 'SIM';
    if (estNovo) {
      estoque = movimentarEstoque_(o.Posto, parse_(o.Itens, []), -1, 'SAIDA_CUPOM', 'O.S. ' + o.Id + ' / cupom ' + o.CupomNumero, u.Login, o.CupomData);
      o.EstoqueBaixado = 'SIM';
    }
    o.AtualizadoEm = agora_(); o.AtualizadoPor = u.Login;
    gravar_('OS', o);
    log_(u.Login, 'CUPOM_ANEXADO', o.Id + ' nº ' + o.Numero + ' cupom ' + o.CupomNumero + (p.pdf ? ' (PDF)' : ''));
    return { ok: true, os: osPub_(o), estoque: estoque, avisoEstoque: estNovo ? baixaParciais_(o, u, true) : '' };
  } finally { lock.releaseLock(); }
}
function excluirOS_(p, u) {
  if (String(p.motivo || '').trim().length < 5) return { erro: 'Escreva o motivo da exclusão.' };
  const lock = travar_();
  try {
    const o = ler_('OS').filter(function (x) { return x.Id === p.id; })[0];
    if (!o || !postoOk_(u, o.Posto)) return { erro: 'O.S. não encontrada.' };
    o.Status = 'EXCLUIDA'; o.ExcluidoEm = agora_(); o.ExcluidoPor = u.Login; o.MotivoExclusao = String(p.motivo).trim();
    let estoque = [];
    if (o.EstoqueBaixado === 'SIM') { estoque = movimentarEstoque_(o.Posto, parse_(o.Itens, []), 1, 'ESTORNO_EXCLUSAO', 'O.S. ' + o.Id, u.Login); o.EstoqueBaixado = 'ESTORNADO'; }
    gravar_('OS', o);
    log_(u.Login, 'OS_EXCLUIR', o.Id + ' – ' + o.MotivoExclusao);
    return { ok: true, os: osPub_(o), estoque: estoque, avisoEstoque: o.EstoqueBaixado === 'ESTORNADO' ? baixaParciais_(o, u, false) : '' };
  } finally { lock.releaseLock(); }
}

/* =================== E-MAIL =================== */
function enviarEmail_(p, u) {
  const para = String(p.para || '').split(/[;,\s]+/).filter(function (x) { return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x); });
  if (!para.length) return { erro: 'Informe um e-mail válido.' };
  const pc = postoCfg_(p.posto);
  const msg = { to: para.join(','), subject: String(p.assunto || 'Troca de Óleo').slice(0, 200), htmlBody: p.corpo || ('<p>' + escHtml_(p.texto || '').replace(/\n/g, '<br>') + '</p>'), name: pc.Nome || 'Troca de Óleo' };
  const rt = primeiroEmail_(pc.Emails);
  if (rt) msg.replyTo = rt;
  if (p.html) {
    const pdf = Utilities.newBlob(p.html, 'text/html', 'doc.html').getAs('application/pdf').setName(p.nomeArquivo || 'documento.pdf');
    msg.attachments = [pdf];
  }
  MailApp.sendEmail(msg);
  log_(u.Login, 'EMAIL', para.join(',') + ' – ' + msg.subject);
  return { ok: true, restantes: MailApp.getRemainingDailyQuota() };
}

/* =================== EXTRATO =================== */
function extrato_(p, u) {
  const postos = p.posto === 'TODOS' ? postosDo_(u) : [p.posto];
  if (!postos.every(function (x) { return postoOk_(u, x); })) return { erro: 'Posto não liberado.' };
  const placa = normPlaca_(p.placa);
  const os = ler_('OS').filter(function (o) {
    return o.Status === 'FECHADA' && postos.indexOf(o.Posto) >= 0 && (!p.de || o.Data >= p.de) && (!p.ate || o.Data <= p.ate) &&
      (!p.clienteId || o.ClienteId === p.clienteId) && (!placa || o.Placa === placa);
  });
  const prod = {}, pedidos = [];
  let total = 0;
  os.forEach(function (o) {
    let itens = parse_(o.Itens, []);
    if (p.codigo) itens = itens.filter(function (i) { return i.codigo === p.codigo; });
    if (!itens.length) return;
    const t = p.codigo ? itens.reduce(function (s, i) { return s + num_(i.total); }, 0) : num_(o.Total);
    total += t;
    pedidos.push({ id: o.Id, numero: o.Numero, posto: o.Posto, data: o.Data, clienteId: o.ClienteId, clienteNome: o.ClienteNome, placa: o.Placa, km: o.Km, desconto: num_(o.Desconto), total: arred_(t), itens: itens });
    itens.forEach(function (i) {
      const k = i.codigo || i.nome;
      const r = prod[k] || (prod[k] = { codigo: i.codigo, nome: i.nome, qtd: 0, total: 0, vezes: 0 });
      r.qtd += num_(i.qtd); r.total += num_(i.total); r.vezes++;
    });
  });
  pedidos.sort(function (a, b) { return a.data < b.data ? 1 : -1; });
  const produtos = Object.keys(prod).map(function (k) { const r = prod[k]; r.qtd = arred_(r.qtd); r.total = arred_(r.total); return r; }).sort(function (a, b) { return b.total - a.total; });
  return { ok: true, pedidos: pedidos, produtos: produtos, total: arred_(total) };
}

/* =================== LEMBRETES E PÓS-VENDA =================== */
function lembretes_(p, u) {
  if (!postoOk_(u, p.posto)) return { erro: 'Posto não liberado.' };
  const st = p.status || 'PENDENTE';
  let l = ler_('Lembretes').filter(function (x) { return x.Posto === p.posto && (st === 'TODOS' || x.Status === st); });
  if (p.contar) {
    const c = { TROCA: 0, ANIVERSARIO: 0, POSVENDA: 0 };
    l.forEach(function (x) { c[x.Tipo] = (c[x.Tipo] || 0) + 1; });
    return { ok: true, contagem: c, total: l.length };
  }
  l.sort(function (a, b) { return a.CriadoEm < b.CriadoEm ? 1 : -1; });
  return { ok: true, lista: l.slice(0, 300).map(limpa_), mensagens: mensagensPosto_(p.posto) };
}
/* 1.19.0 – MENSAGENS PRONTAS (por posto). Guardadas na Config, chave MSGS_<posto>; a escolhida como padrão também vai para a coluna do posto (MsgTroca,
 * MsgAniversario, MsgPosVenda), que é a usada ao gerar os lembretes. */
const MSG_COL = { TROCA: 'MsgTroca', ANIVERSARIO: 'MsgAniversario', POSVENDA: 'MsgPosVenda' }, MSG_BASE = { TROCA: 'troca', ANIVERSARIO: 'aniversario', POSVENDA: 'posvenda' };
const MSG_EXTRAS = { POSVENDA: [['Ficou tudo certo?', 'Olá, {nome}! Aqui é do {posto}. Passando para saber se ficou tudo certo com o veículo {placa} depois da troca de óleo do dia {data}. Se precisar de algo, é só responder esta mensagem.'],
  ['Agradecimento', 'Olá, {nome}! Obrigado por cuidar do seu veículo {placa} com a gente. Conte sempre com a equipe do {posto}!']], TROCA: [], ANIVERSARIO: [] };
function mensagensPosto_(posto) {
  const g = parse_(cfg_('MSGS_' + posto, ''), {}) || {}, pc = postoCfg_(posto), r = {};
  Object.keys(MSG_COL).forEach(function (t) {
    const atual = pc[MSG_COL[t]] || MSG[MSG_BASE[t]]; let l = Array.isArray(g[t]) ? g[t] : [{ nome: 'Padrão do app', texto: MSG[MSG_BASE[t]] }].concat(MSG_EXTRAS[t].map(function (x) { return { nome: x[0], texto: x[1] }; }));
    if (!l.some(function (m) { return m.texto === atual; })) l = [{ nome: 'Mensagem atual', texto: atual }].concat(l);
    let achou = false; r[t] = l.map(function (m) { const pd = !achou && m.texto === atual; if (pd) achou = true; return { nome: m.nome, texto: m.texto, padrao: pd }; });
  });
  return r;
}
/** p: { posto, tipo, lista:[{nome,texto,padrao}], aplicar:[{id,msg}] } – aplicar = lembretes pendentes ainda não enviados que passam a usar a nova padrão. */
function salvarMensagens_(p, u) {
  if (!postoOk_(u, p.posto) || !MSG_COL[p.tipo]) return { erro: 'Posto não liberado.' };
  const l = (p.lista || []).slice(0, 20).map(function (m) { return { nome: String(m.nome || '').trim().slice(0, 60), texto: String(m.texto || '').trim().slice(0, 1500), padrao: !!m.padrao }; }).filter(function (m) { return m.nome && m.texto; });
  const pd = l.filter(function (m) { return m.padrao; })[0]; if (!pd) return { erro: 'Escolha qual mensagem é a padrão.' };
  const lock = travar_();
  try {
    const g = parse_(cfg_('MSGS_' + p.posto, ''), {}) || {}; g[p.tipo] = l.map(function (m) { return { nome: m.nome, texto: m.texto }; });
    setCfg_('MSGS_' + p.posto, JSON.stringify(g), 'Mensagens prontas (lembretes e pós-venda)');
    const reg = ler_('Postos').filter(function (x) { return x.Codigo === p.posto; })[0]; reg[MSG_COL[p.tipo]] = pd.texto; reg.AtualizadoEm = agora_(); reg.AtualizadoPor = u.Login; gravar_('Postos', reg);
    const novo = {}; (p.aplicar || []).slice(0, 300).forEach(function (x) { if (String(x.msg || '').trim()) novo[x.id] = String(x.msg).trim().slice(0, 1500); }); let n = 0;
    if (Object.keys(novo).length) ler_('Lembretes').forEach(function (x) { if (!novo[x.Id] || x.Posto !== p.posto || x.Tipo !== p.tipo || x.Status !== 'PENDENTE' || x.WhatsStatus === 'ENVIADO') return; x.Mensagem = novo[x.Id]; x.AtualizadoEm = agora_(); x.AtualizadoPor = u.Login; gravar_('Lembretes', x); n++; });
    log_(u.Login, 'MENSAGENS_SALVAR', p.posto + ' ' + p.tipo + ': ' + l.length + ' prontas, padrão "' + pd.nome + '", aplicada em ' + n);
    return { ok: true, mensagens: mensagensPosto_(p.posto), aplicadas: n };
  } finally { lock.releaseLock(); }
}
function atualizarLembrete_(p, u) {
  const lock = travar_();
  try {
    const l = ler_('Lembretes').filter(function (x) { return x.Id === p.id; })[0];
    if (!l || !postoOk_(u, l.Posto)) return { erro: 'Lembrete não encontrado.' };
    ['WhatsStatus', 'Status', 'Resultado', 'Nota', 'Obs'].forEach(function (k) { if (p[k] !== undefined) l[k] = String(p[k]); });
    if (p.Mensagem !== undefined) { const t = String(p.Mensagem).trim().slice(0, 1500); if (!t) return { erro: 'A mensagem está vazia.' }; if (l.Status !== 'CONCLUIDO') l.Mensagem = t; }
    l.AtualizadoEm = agora_(); l.AtualizadoPor = u.Login;
    gravar_('Lembretes', l);
    return { ok: true, lembrete: limpa_(l) };
  } finally { lock.releaseLock(); }
}
function gerarLembretesAgora_(p, u) {
  if (!postoOk_(u, p.posto)) return { erro: 'Posto não liberado.' };
  const r = gerarLembretes_([p.posto], false);
  log_(u.Login, 'LEMBRETES_GERAR', p.posto + ': ' + r.novos);
  return { ok: true, novos: r.novos };
}
/** Rotina diária (gatilho das 7h): gera lembretes, manda e-mails e o resumo no Teams. */
function rotinaDiaria() { gerarLembretes_(null, true); }

function gerarLembretes_(filtro, comTeams) {
  const lock = travar_(60000);
  let novos = [];
  try {
    const postos = ler_('Postos').filter(function (x) { return x.Ativo === 'SIM' && (!filtro || filtro.indexOf(x.Codigo) >= 0); });
    const pc = {}; postos.forEach(function (x) { pc[x.Codigo] = x; });
    const hoje = hoje_(), mmdd = hoje.slice(5);
    const clientes = ler_('Clientes').filter(function (c) { return c.Status === 'ATIVO'; });
    const cMap = {}; clientes.forEach(function (c) { cMap[c.Id] = c; });
    const veiculos = ler_('Veiculos').filter(function (v) { return v.Status === 'ATIVO'; });
    const vMap = {}; veiculos.forEach(function (v) { vMap[v.Id] = v; });
    const modelos = {}; ler_('Modelos').forEach(function (m) { modelos[m.Id] = m; });
    const chaves = {}; ler_('Lembretes').forEach(function (l) { chaves[l.Chave] = 1; });
    const ultPosto = {}; veiculos.forEach(function (v) { if (v.UltimoPosto) ultPosto[v.ClienteId] = v.UltimoPosto; });

    const add = function (tipo, posto, c, v, osId, dataRef, chave, tpl, extra) {
      if (chaves[chave] || c.AceitaMsg !== 'SIM') return;
      chaves[chave] = 1;
      const m = v ? modelos[v.ModeloId] : null;
      extra = extra || {};
      const msg = preencher_(tpl, {
        nome: primeiroNome_(c.Nome || c.Fantasia), placa: v ? fmtPlaca_(v.Placa) : '', modelo: m ? (m.Marca + ' ' + m.Modelo).trim() : 'veículo',
        data: dataBR_(dataRef), km: extra.km ? milhar_(extra.km) : '', km_txt: extra.km ? ' ou aos ' + milhar_(extra.km) + ' km, o que vier primeiro' : '',
        posto: posto.Nome, os: extra.os || '', total: ''
      });
      novos.push({
        Id: novoId_('L'), Tipo: tipo, Posto: posto.Codigo, ClienteId: c.Id, ClienteNome: c.Nome || c.Fantasia, VeiculoId: v ? v.Id : '', Placa: v ? v.Placa : '',
        OSId: osId || '', DataRef: dataRef, Chave: chave, Mensagem: msg, WhatsApp: c.WhatsApp || '', Email: c.Email || '', EmailStatus: '',
        WhatsStatus: c.WhatsApp ? 'PENDENTE' : 'SEM_NUMERO', Status: 'PENDENTE', CriadoEm: agora_()
      });
    };

    veiculos.forEach(function (v) {
      const p = pc[v.UltimoPosto];
      if (!p || !v.ProximaData) return;
      const falta = diasEntre_(hoje, v.ProximaData);
      if (falta > (num_(p.AntecedenciaDias) || 5) || falta < -30) return;
      const c = cMap[v.ClienteId];
      if (c) add('TROCA', p, c, v, '', v.ProximaData, 'TROCA|' + v.Id + '|' + v.ProximaData, p.MsgTroca || MSG.troca, { km: v.ProximaKm });
    });
    clientes.forEach(function (c) {
      if (!c.Nascimento || String(c.Nascimento).slice(5, 10) !== mmdd) return;
      const p = pc[ultPosto[c.Id] || c.PostoOrigem];
      if (p) add('ANIVERSARIO', p, c, null, '', hoje, 'ANIV|' + c.Id + '|' + hoje.slice(0, 4), p.MsgAniversario || MSG.aniversario);
    });
    ler_('OS').forEach(function (o) {
      if (o.Status !== 'FECHADA') return;
      const p = pc[o.Posto];
      if (!p) return;
      const dias = num_(p.DiasPosVenda) || 7;
      const passou = diasEntre_(o.Data, hoje);
      if (passou < dias || passou > dias + 3) return;
      const c = cMap[o.ClienteId];
      if (c) add('POSVENDA', p, c, vMap[o.VeiculoId], o.Id, o.Data, 'POS|' + o.Id, p.MsgPosVenda || MSG.posvenda, { os: o.Numero });
    });

    novos.forEach(function (l) {
      if (!l.Email) { l.EmailStatus = 'SEM_EMAIL'; return; }
      try {
        const p = pc[l.Posto];
        const assunto = l.Tipo === 'TROCA' ? 'Sua troca de óleo está chegando – ' + p.Nome : (l.Tipo === 'ANIVERSARIO' ? 'Feliz aniversário! – ' + p.Nome : 'Como foi seu atendimento? – ' + p.Nome);
        const msg = { to: l.Email, subject: assunto, htmlBody: '<p style="font-family:Arial,sans-serif;font-size:15px">' + escHtml_(l.Mensagem).replace(/\n/g, '<br>') + '</p>', name: p.Nome };
        const rt = primeiroEmail_(p.Emails);
        if (rt) msg.replyTo = rt;
        MailApp.sendEmail(msg);
        l.EmailStatus = 'ENVIADO';
      } catch (e) { l.EmailStatus = 'ERRO: ' + String(e.message || e).slice(0, 80); }
    });
    acrescentar_('Lembretes', novos);
  } finally { lock.releaseLock(); }

  if (comTeams) {
    const pend = ler_('Lembretes').filter(function (l) { return l.Status === 'PENDENTE'; });
    ler_('Postos').filter(function (x) { return x.Ativo === 'SIM' && x.TeamsWebhook && (!filtro || filtro.indexOf(x.Codigo) >= 0); }).forEach(function (p) {
      const meus = pend.filter(function (l) { return l.Posto === p.Codigo; });
      if (!meus.length) return;
      const n = function (t) { return meus.filter(function (l) { return l.Tipo === t; }).length; };
      const nomes = { TROCA: 'Troca', ANIVERSARIO: 'Aniversário', POSVENDA: 'Pós-venda' };
      const linhas = ['Pendentes: ' + n('TROCA') + ' troca(s), ' + n('ANIVERSARIO') + ' aniversário(s), ' + n('POSVENDA') + ' pós-venda(s).']
        .concat(novos.filter(function (l) { return l.Posto === p.Codigo; }).slice(0, 20).map(function (l) {
          return nomes[l.Tipo] + ': ' + primeiroNome_(l.ClienteNome) + (l.Placa ? ' – ' + fmtPlaca_(l.Placa) : '') + (l.Tipo === 'TROCA' ? ' – prevista ' + dataBR_(l.DataRef) : '');
        }))
        .concat(['Abra o app › Mais › Lembretes e pós-venda para mandar o WhatsApp.']);
      try { teamsPost_(p.TeamsWebhook, '🛢️ Troca de Óleo – ' + p.Nome + ' – ' + dataBR_(hoje_()), linhas); } catch (e) { log_('sistema', 'TEAMS_ERRO', p.Codigo + ': ' + e); }
    });
  }
  return { novos: novos.length };
}
function teamsPost_(url, titulo, linhas) {
  const body = [{ type: 'TextBlock', text: titulo, weight: 'Bolder', size: 'Medium', wrap: true }]
    .concat(linhas.map(function (t) { return { type: 'TextBlock', text: t, wrap: true, spacing: 'Small' }; }));
  UrlFetchApp.fetch(url, {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    payload: JSON.stringify({ type: 'message', attachments: [{ contentType: 'application/vnd.microsoft.card.adaptive', contentUrl: null,
      content: { $schema: 'http://adaptivecards.io/schemas/adaptive-card.json', type: 'AdaptiveCard', version: '1.4', body: body } }] })
  });
}

/* =================== DASHBOARD =================== */
/** 1.17.0 – GESTÃO DA TROCA DE ÓLEO: O.S. feitas e excluídas, ranking dos trocadores, clientes, pós-venda e mais usados. Só leitura.
 *  Trocador = quem abriu a O.S. (CriadoPor). Captação = 1ª O.S. fechada da vida do cliente, feita por ele.
 *  Voltou com ele = cliente atendido no período que já tinha uma O.S. fechada antes, também dele. */
const GRUPOS_USO = [['FILTROS', 'Filtros', /^FILTRO_/, /FILTRO|\bFILT\b/], ['LUBRIFICANTES', 'Lubrificantes', /^(OLEO_|GRAXA)/, /LUBRAX|OLEO|\bGRAXA|15W|10W|5W|20W|0W|SAE|ATF/], ['ADITIVOS', 'Aditivos e ARLA', /^(ADITIVO|ARLA)$/, /ADITIVO|ARLA|RADIADOR|COOLANT|FLUIDO/], ['SERVICOS', 'Serviços', /^SERVICO$/, /MAO DE OBRA|SERVICO/]];
function grupoUso_(i) {
  const t = String(i.tipo || ''), n = norm_(i.nome).toUpperCase();
  for (let k = 0; k < GRUPOS_USO.length; k++) if (GRUPOS_USO[k][2].test(t)) return GRUPOS_USO[k][0];
  for (let k = 0; k < GRUPOS_USO.length; k++) if (GRUPOS_USO[k][3].test(n)) return GRUPOS_USO[k][0];
  return 'OUTROS';
}
/** Vendas por vendedor (relatório de comissão do B2Click, aba Vendedores do Parciais): só os trocadores, sem combustível. Vale o último envio de cada dia. */
function comissaoTrocadores_(posto, de, ate, trocs) {
  const cod = codParciais_(posto), sh = cod && luSS_().getSheetByName('Vendedores'), r = { dias: [], v: {} };
  if (!sh || sh.getLastRow() < 2) return r;
  const n = sh.getLastRow() - 1, ks = Object.keys(trocs).sort(), cc = CacheService.getScriptCache();
  const ck = 'COM_' + Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, [cod, de, ate, n, ks.join()].join('|'), Utilities.Charset.UTF_8)).slice(0, 40), em = cc.get(ck);
  if (em) { const x = parse_(em, null); if (x) return x; }
  const hm = function (v) { v = txt_(v); return v.length > 10 ? v.slice(11, 16) : v; }, ult = {};
  sh.getRange(2, 2, n, 3).getValues().forEach(function (l, i) { const d = txt_(l[1]).slice(0, 10), h = hm(l[2]); if (txt_(l[0]) !== cod || d < de || d > ate) return; if (!ult[d] || h >= ult[d].h) ult[d] = { h: h, i: i }; });
  const ds = Object.keys(ult).sort(); if (!ds.length) return r;
  const is = ds.map(function (d) { return ult[d].i; }), a = Math.min.apply(null, is), b = Math.max.apply(null, is), js = sh.getRange(2 + a, 7, b - a + 1, 1).getValues();
  ds.forEach(function (d) {
    const j = parse_(String(js[ult[d].i - a][0]), null); if (!j || !j.p || !j.p.itens) return; r.dias.push(d);
    j.p.itens.forEach(function (it) { const vd = String(it.vd || '').toLowerCase(), c = String(it.c || ''); if (!trocs[vd] || !c || String(it.s) === '1' || /^1000[1-4]$/.test(c)) return;
      const x = r.v[vd] = r.v[vd] || {}, y = x[c] = x[c] || [0, 0]; y[0] += Number(it.q) || 0; y[1] += Number(it.v) || 0; });
  });
  try { cc.put(ck, JSON.stringify(r), 300); } catch (e) { }
  return r;
}
function gestaoTroca_(p, u) {
  const postos = p.posto === 'TODOS' ? postosDo_(u) : [p.posto];
  if (!postos.every(function (x) { return postoOk_(u, x); })) return { erro: 'Posto não liberado.' };
  const tudo = pode_(u, 'gestao'), modo = cfg_('RANKING_TROCADOR', GERAL.RANKING_TROCADOR);   // trocador vê só o ranking (SIM | SEMRS = sem valores | NAO)
  if (!tudo && !(u.Perfil === 'TROCADOR' && modo !== 'NAO')) return { erro: 'Seu login não tem permissão para esta ação.' };
  const de = p.de || hoje_().slice(0, 8) + '01', ate = p.ate || hoje_(), no = function (d) { d = String(d || '').slice(0, 10); return d >= de && d <= ate; };
  const nomes = {}; ler_('Usuarios').forEach(function (x) { nomes[String(x.Login).toLowerCase()] = x.Nome; });
  const nome = function (l) { return nomes[String(l || '').toLowerCase()] || String(l || '—'); };
  const todas = ler_('OS').filter(function (o) { return postos.indexOf(o.Posto) >= 0; });
  const fech = todas.filter(function (o) { return o.Status === 'FECHADA'; }).sort(function (a, b) { return a.Data === b.Data ? (a.CriadoEm < b.CriadoEm ? -1 : 1) : a.Data < b.Data ? -1 : 1; });
  const pub = function (o) { return { id: o.Id, n: o.Numero, posto: o.Posto, data: o.Data, em: o.CriadoEm, cli: o.ClienteNome, cliId: o.ClienteId, placa: o.Placa, total: num_(o.Total), st: o.Status, por: nome(o.CriadoPor), caixa: o.CaixaNome || '', cupom: o.CupomNumero || '', lancada: !!o.LancadaEm, itens: parse_(o.Itens, []).map(function (i) { return num_(i.qtd) + ' ' + i.nome; }).join(' · ').slice(0, 200) }; };
  const feitas = todas.filter(function (o) { return o.Status !== 'EXCLUIDA' && no(o.Data); }).sort(function (a, b) { return a.CriadoEm < b.CriadoEm ? 1 : -1; });
  const excl = todas.filter(function (o) { return o.Status === 'EXCLUIDA' && no(o.ExcluidoEm); }).sort(function (a, b) { return a.ExcluidoEm < b.ExcluidoEm ? 1 : -1; });
  // trocadores: perfil no Troca, função no Parciais ou frentista em treinamento
  const troc = {}; ler_('Usuarios').forEach(function (x) { if (x.Perfil === 'TROCADOR' && x.Ativo !== 'NAO') troc[String(x.Login).toLowerCase()] = 1; });
  try { const cf = luCfgs_(); postos.forEach(function (po) { ((cf[codParciais_(po)] || {}).colaboradores || []).forEach(function (k) { if (!k.ativo || !k.cod) return; const l = k.cod.toLowerCase(); if (luPerfis_('', k.funcao).troca === 'TROCADOR' || emTreino_(k.cod)) { troc[l] = 1; if (!nomes[l]) nomes[l] = k.nome; } }); }); } catch (e) { }
  // ranking
  const R = {}, r_ = function (l) { l = String(l || ''); const k = l.toLowerCase(); return R[k] = R[k] || { login: l, nome: nome(l), clientes: 0, veiculos: 0, os: 0, abertas: 0, excluidas: 0, trocas: 0, valor: 0, litros: 0, captacao: 0, voltaram: 0, atendidos: 0, pecas: 0, pecasOS: 0, valorOS: 0, valorFora: 0, pos: 0, posFeito: 0, notas: 0, somaNotas: 0 }; };
  const cs = ler_('Clientes').filter(function (c) { return c.Status === 'ATIVO'; });
  cs.forEach(function (c) { if (c.CriadoPor && no(c.CriadoEm) && (!c.PostoOrigem || postos.indexOf(c.PostoOrigem) >= 0)) r_(c.CriadoPor).clientes++; });
  const vMap = {}; ler_('Veiculos').forEach(function (v) { vMap[v.Id] = v; if (v.Status === 'ATIVO' && v.CriadoPor && no(v.CriadoEm) && (!v.UltimoPosto || postos.indexOf(v.UltimoPosto) >= 0)) r_(v.CriadoPor).veiculos++; });
  const osV = {}, hist = {}, C = {}, uso = {}, volta = {}, atend = {};
  fech.forEach(function (o) {
    const l = String(o.CriadoPor || '').toLowerCase(), h = hist[o.ClienteId] = hist[o.ClienteId] || { n: 0, por: {} }, t = num_(o.Total);
    const c = C[o.ClienteId] = C[o.ClienteId] || { id: o.ClienteId, nome: o.ClienteNome, n: 0, v: 0, prim: o.Data, noPer: 0, vPer: 0 };
    c.n++; c.v += t; c.ult = o.Data; c.por = nome(o.CriadoPor); c.placa = o.Placa; c.nome = o.ClienteNome || c.nome;
    if (no(o.Data)) {
      const r = r_(o.CriadoPor); r.os++; r.valor += t; if (o.TrocaOleo === 'SIM') r.trocas++; c.noPer++; c.vPer += t;
      if (o.ClienteId && !h.n) r.captacao++;
      const k = l + '|' + o.ClienteId; if (!atend[k]) { atend[k] = 1; r.atendidos++; }
      if (h.por[l] && !volta[k]) { volta[k] = 1; r.voltaram++; }
      parse_(o.Itens, []).forEach(function (i) { const q = num_(i.qtd), g = grupoUso_(i); if (i.tipo === 'OLEO_MOTOR') r.litros += q; if (i.codigo) { r.pecas += q; r.pecasOS += q; const kv = o.Posto + '|' + l, dv = String(o.CupomData || o.FechadoEm || o.Data).slice(0, 10); ((osV[kv] = osV[kv] || {})[i.codigo] = osV[kv][i.codigo] || []).push([dv, q]); } const G = uso[g] = uso[g] || {}, ki = i.codigo || i.nome, x = G[ki] = G[ki] || { c: i.codigo, n: i.nome, q: 0, v: 0, os: 0 }; x.q += q; x.v += num_(i.total) || q * num_(i.preco); x.os++; });
    }
    h.n++; h.por[l] = 1;
  });
  // Base = relatório de comissão. Ex.: relatório 10 un. do filtro e 2 un. com O.S. → total 10 (2 com O.S. + 8 fora do app). O que tem O.S. não conta de novo.
  Object.keys(R).forEach(function (k) { R[k].valorOS = R[k].valor; });
  const base = { ligado: ligado_('RANKING_COMISSAO'), dias: 0, ult: '' };
  if (base.ligado) postos.forEach(function (po) {
    try {
      const rel = comissaoTrocadores_(po, de, ate, troc), dia = {}; rel.dias.forEach(function (d) { dia[d] = 1; if (d > base.ult) base.ult = d; }); base.dias = Math.max(base.dias, rel.dias.length);
      Object.keys(rel.v).forEach(function (vd) { const r = r_(vd), meus = osV[po + '|' + vd] || {};
        Object.keys(rel.v[vd]).forEach(function (c) { const y = rel.v[vd][c], comOS = (meus[c] || []).reduce(function (t, x) { return t + (dia[x[0]] ? x[1] : 0); }, 0), fora = Math.max(0, y[0] - comOS); if (fora < 0.0005) return;
          const vf = y[0] ? y[1] * fora / y[0] : 0; if (c !== '10008') r.pecas += fora; r.valor += vf; r.valorFora += vf; }); });
    } catch (e) { base.erro = String(e.message || e).slice(0, 120); }
  });
  todas.forEach(function (o) { if (o.Status === 'ABERTA' && no(o.Data)) r_(o.CriadoPor).abertas++; if (o.Status === 'EXCLUIDA' && no(o.ExcluidoEm)) r_(o.CriadoPor).excluidas++; });
  // pós-venda: conta para o trocador que fez a O.S.; "feitoPor" é quem falou com o cliente
  const dono = {}; todas.forEach(function (o) { dono[o.Id] = o; }); const pos = [];
  ler_('Lembretes').forEach(function (l) { if (l.Tipo !== 'POSVENDA' || postos.indexOf(l.Posto) < 0) return; const feito = l.Status === 'CONCLUIDO'; if (!no(l.CriadoEm) && !(feito && no(l.AtualizadoEm))) return;
    const o = dono[l.OSId]; if (o) { const r = r_(o.CriadoPor); r.pos++; if (feito) { r.posFeito++; if (num_(l.Nota)) { r.notas++; r.somaNotas += num_(l.Nota); } } }
    pos.push({ id: l.Id, em: l.CriadoEm.slice(0, 10), cli: l.ClienteNome, cliId: l.ClienteId, placa: l.Placa, os: o ? o.Numero : '', osId: l.OSId, por: o ? nome(o.CriadoPor) : '—', st: l.Status, res: l.Resultado, nota: num_(l.Nota), obs: l.Obs, feitoPor: feito ? nome(l.AtualizadoPor) : '', feitoEm: feito ? l.AtualizadoEm.slice(0, 10) : '' }); });
  const prox = {}; Object.keys(vMap).forEach(function (k) { const v = vMap[k]; if (v.Status === 'ATIVO' && v.ProximaData && (!prox[v.ClienteId] || v.ProximaData < prox[v.ClienteId])) prox[v.ClienteId] = v.ProximaData; });
  const clientes = cs.filter(function (c) { return C[c.Id] || !c.PostoOrigem || postos.indexOf(c.PostoOrigem) >= 0; }).map(function (c) { const x = C[c.Id] || {}; return { id: c.Id, cod: c.Codigo, nome: c.Nome, n: x.n || 0, v: arred_(x.v || 0), nPer: x.noPer || 0, vPer: arred_(x.vPer || 0), ult: x.ult || '', por: x.por || '', prox: prox[c.Id] || '', cad: c.CriadoEm.slice(0, 10), cadPor: nome(c.CriadoPor) }; });
  const f3 = function (x) { return Math.round(x * 1000) / 1000; }, fim_ = function (r) { ['valor', 'valorOS', 'valorFora'].forEach(function (k) { r[k] = arred_(r[k]); }); ['litros', 'pecas', 'pecasOS'].forEach(function (k) { r[k] = f3(r[k]); }); return r; };
  if (!tudo) {
    return { ok: true, de: de, ate: ate, soRanking: true, semRS: modo === 'SEMRS', base: base, eu: u.Login, ranking: Object.keys(R).filter(function (k) { return troc[k]; }).map(function (k) { const r = R[k]; fim_(r); if (modo === 'SEMRS') { delete r.valor; delete r.valorOS; delete r.valorFora; } r.nota = r.notas ? arred_(r.somaNotas / r.notas) : 0; delete r.somaNotas; return r; }) };
  }
  return {
    ok: true, de: de, ate: ate, base: base, totFeitas: feitas.length, feitas: feitas.slice(0, 1000).map(pub),
    excluidas: excl.slice(0, 500).map(function (o) { return Object.assign(pub(o), { exEm: o.ExcluidoEm, exPor: nome(o.ExcluidoPor), motivo: o.MotivoExclusao }); }),
    ranking: Object.keys(R).map(function (k) { const r = fim_(R[k]); r.troc = !!troc[k]; r.nota = r.notas ? arred_(r.somaNotas / r.notas) : 0; delete r.somaNotas; return r; }).filter(function (r) { return r.login; }),
    clientes: clientes, pos: pos.sort(function (a, b) { return a.em < b.em ? 1 : -1; }).slice(0, 1000),
    uso: GRUPOS_USO.map(function (g) { return [g[0], g[1]]; }).concat([['OUTROS', 'Outros']]).map(function (g) { const G = uso[g[0]] || {}; return { k: g[0], n: g[1], itens: Object.keys(G).map(function (c) { const x = G[c]; x.q = f3(x.q); x.v = arred_(x.v); return x; }).sort(function (a, b) { return b.q - a.q; }) }; })
  };
}
function dashboard_(p, u) {
  const postos = p.posto === 'TODOS' ? postosDo_(u) : [p.posto];
  if (!postos.every(function (x) { return postoOk_(u, x); })) return { erro: 'Posto não liberado.' };
  const de = p.de || hoje_().slice(0, 8) + '01', ate = p.ate || hoje_();
  const todasOS = ler_('OS').filter(function (o) { return o.Status === 'FECHADA' && postos.indexOf(o.Posto) >= 0; });
  const os = todasOS.filter(function (o) { return o.Data >= de && o.Data <= ate; });
  const vMap = {}; ler_('Veiculos').forEach(function (v) { vMap[v.Id] = v; });
  const mMap = {}; ler_('Modelos').forEach(function (m) { mMap[m.Id] = m; });
  let fat = 0, trocas = 0, litros = 0;
  const dia = {}, prod = {}, cli = {}, tipo = {}, porPosto = {};
  os.forEach(function (o) {
    const t = num_(o.Total);
    fat += t;
    if (o.TrocaOleo === 'SIM') trocas++;
    (dia[o.Data] = dia[o.Data] || { n: 0, v: 0 }).n++; dia[o.Data].v += t;
    (porPosto[o.Posto] = porPosto[o.Posto] || { n: 0, v: 0 }).n++; porPosto[o.Posto].v += t;
    const c = cli[o.ClienteId] = cli[o.ClienteId] || { nome: o.ClienteNome, n: 0, v: 0 }; c.n++; c.v += t;
    const v = vMap[o.VeiculoId], m = v ? mMap[v.ModeloId] : null, tp = (m && m.Tipo) || 'Sem modelo';
    (tipo[tp] = tipo[tp] || { n: 0, v: 0 }).n++; tipo[tp].v += t;
    parse_(o.Itens, []).forEach(function (i) {
      if (i.tipo === 'OLEO_MOTOR') litros += num_(i.qtd);
      const k = i.codigo || i.nome;
      const r = prod[k] = prod[k] || { codigo: i.codigo, nome: i.nome, qtd: 0, v: 0 }; r.qtd += num_(i.qtd); r.v += num_(i.total);
    });
  });
  const ord = function (o, campo, n) { return Object.keys(o).map(function (k) { const r = Object.assign({ chave: k }, o[k]); r.v = arred_(r.v); if (r.qtd !== undefined) r.qtd = arred_(r.qtd); return r; }).sort(function (a, b) { return b[campo] - a[campo]; }).slice(0, n || 10); };
  const lem = ler_('Lembretes').filter(function (l) { return postos.indexOf(l.Posto) >= 0 && l.CriadoEm.slice(0, 10) >= de && l.CriadoEm.slice(0, 10) <= ate; });
  const lemb = { TROCA: { n: 0, convertidos: 0 }, ANIVERSARIO: { n: 0 }, POSVENDA: { n: 0, notas: 0, somaNotas: 0 } };
  lem.forEach(function (l) {
    const r = lemb[l.Tipo]; if (!r) return;
    r.n++;
    if (l.Tipo === 'TROCA') {
      const d0 = l.CriadoEm.slice(0, 10), d1 = somaDias_(d0, 30);
      if (todasOS.some(function (o) { return o.Placa === l.Placa && o.Data >= d0 && o.Data <= d1; })) r.convertidos++;
    }
    if (l.Tipo === 'POSVENDA' && num_(l.Nota)) { r.notas++; r.somaNotas += num_(l.Nota); }
  });
  const novosCli = ler_('Clientes').filter(function (c) { return c.Status === 'ATIVO' && postos.indexOf(c.PostoOrigem) >= 0 && c.CriadoEm.slice(0, 10) >= de && c.CriadoEm.slice(0, 10) <= ate; }).length;
  const vendidos = {};
  os.forEach(function (o) { parse_(o.Itens, []).forEach(function (i) { if (i.codigo) vendidos[o.Posto + '|' + i.codigo] = 1; }); });
  const semEstoque = ler_('Produtos').filter(function (x) { return vendidos[x.Posto + '|' + x.Codigo] && num_(x.Estoque) <= 0; })
    .map(function (x) { return { posto: x.Posto, codigo: x.Codigo, nome: x.Nome, estoque: num_(x.Estoque) }; }).slice(0, 30);
  const hj = hoje_();
  const vencendo = Object.keys(vMap).map(function (k) { return vMap[k]; }).filter(function (v) { return v.Status === 'ATIVO' && postos.indexOf(v.UltimoPosto) >= 0 && v.ProximaData && diasEntre_(hj, v.ProximaData) <= 15 && diasEntre_(hj, v.ProximaData) >= -30; }).length;
  return {
    ok: true, de: de, ate: ate, os: os.length, trocas: trocas, faturamento: arred_(fat), ticket: os.length ? arred_(fat / os.length) : 0, litros: arred_(litros),
    novosClientes: novosCli, vencendo: vencendo, semEstoque: semEstoque,
    porDia: Object.keys(dia).sort().map(function (k) { return { data: k, n: dia[k].n, v: arred_(dia[k].v) }; }),
    produtos: ord(prod, 'v', 10), clientes: ord(cli, 'v', 10), tipos: ord(tipo, 'n', 12), postos: ord(porPosto, 'v', 20),
    lembretes: { troca: lemb.TROCA.n, convertidos: lemb.TROCA.convertidos, aniversario: lemb.ANIVERSARIO.n, posvenda: lemb.POSVENDA.n, notaMedia: lemb.POSVENDA.notas ? arred_(lemb.POSVENDA.somaNotas / lemb.POSVENDA.notas) : 0 }
  };
}

/* =================== ESTOQUE =================== */
/** Soma (sinal +1) ou baixa (sinal -1) os itens no estoque do posto e registra em EstoqueMov.
 *  Na baixa pelo cupom: se a última importação do produto é posterior ao cupom, o relatório do B2Click
 *  já contém essa venda, então só registra (sem mexer no saldo) para não baixar duas vezes. */
function movimentarEstoque_(posto, itens, sinal, tipo, ref, usuario, dataCupom) {
  const sh = aba_('Produtos');
  const n = sh.getLastRow();
  if (n < 2 || !itens || !itens.length) return [];
  const h = cab_(sh), ix = {};
  h.forEach(function (c, j) { ix[c] = j; });
  const v = sh.getRange(2, 1, n - 1, h.length).getValues();
  const mapa = {};
  v.forEach(function (r, i) { if (txt_(r[ix.Posto]) === posto) mapa[txt_(r[ix.Codigo])] = i; });
  const quando = dataCupom ? (String(dataCupom).length <= 10 ? dataCupom + ' 23:59:59' : String(dataCupom)) : '';
  const movs = [], alterados = {};
  itens.forEach(function (it) {
    const i = it.codigo ? mapa[String(it.codigo)] : undefined;
    if (i === undefined || !num_(it.qtd)) return;
    const antes = num_(v[i][ix.Estoque]);
    const jaNoRelatorio = sinal < 0 && quando && txt_(v[i][ix.AtualizadoEm]) > quando;
    const depois = jaNoRelatorio ? antes : arred3_(antes + sinal * num_(it.qtd));
    v[i][ix.Estoque] = String(depois);
    movs.push({ Id: novoId_('E'), Data: agora_(), Posto: posto, Codigo: String(it.codigo), Nome: it.nome, Tipo: jaNoRelatorio ? tipo + '_JA_NO_RELATORIO' : tipo, Qtd: String(sinal * num_(it.qtd)), EstoqueAntes: String(antes), EstoqueDepois: String(depois), Referencia: ref, Usuario: usuario });
    alterados[String(it.codigo)] = String(depois);
  });
  if (!movs.length) return [];
  sh.getRange(2, ix.Estoque + 1, v.length, 1).setNumberFormat('@').setValues(v.map(function (r) { return [txt_(r[ix.Estoque])]; })); suja_('Produtos');
  try { CacheService.getScriptCache().remove('SALDOS_' + posto); } catch (e) { }
  acrescentar_('EstoqueMov', movs);
  return Object.keys(alterados).map(function (k) { return { Codigo: k, Estoque: alterados[k] }; });
}
function estoqueLotes_(p, u) {
  const postos = p.posto === 'TODOS' ? postosDo_(u) : [p.posto];
  const l = ler_('EstoqueLotes').filter(function (x) { return postos.indexOf(x.Posto) >= 0; }).map(limpa_).sort(function (a, b) { return a.Data < b.Data ? 1 : -1; });
  return { ok: true, lista: l.slice(0, Number(p.limite) || 60) };
}
function estoqueHistorico_(p, u) {
  const l = ler_('EstoqueHist').filter(function (x) { return x.Lote === p.lote && postoOk_(u, x.Posto); }).map(limpa_);
  return { ok: true, lista: l };
}
function estoqueMov_(p, u) {
  if (!postoOk_(u, p.posto)) return { erro: 'Posto não liberado.' };
  const de = p.de || somaDias_(hoje_(), -7), ate = (p.ate || hoje_()) + ' 99';
  const l = ler_('EstoqueMov').filter(function (x) { return x.Posto === p.posto && x.Data >= de && x.Data <= ate && (!p.codigo || x.Codigo === p.codigo); }).map(limpa_)
    .sort(function (a, b) { return a.Data < b.Data ? 1 : -1; });
  return { ok: true, lista: l.slice(0, 600) };
}

/* =================== IMPORTAÇÃO DE PRODUTOS =================== */
function importarProdutos_(p, u) {
  const postos = (p.postos || []).filter(function (x) { return postoOk_(u, x); });
  if (!postos.length) return { erro: 'Escolha ao menos um posto liberado para o seu login.' };
  const lock = travar_(60000);
  try {
    const sh = aba_('Produtos');
    const h = cab_(sh);
    const ix = {}; h.forEach(function (c, j) { ix[c] = j; });
    const n0 = sh.getLastRow();
    let v = n0 > 1 ? sh.getRange(2, 1, n0 - 1, h.length).getValues().map(function (r) { return r.map(txt_); }) : [];
    const mapa = {}; v.forEach(function (r, i) { mapa[r[ix.Posto] + '|' + r[ix.Codigo]] = i; });
    let ins = 0, upd = 0;
    const ts = agora_(), tol = num_(cfg_('ESTOQUE_TOLERANCIA', '0')) + 0.0005, hist = [];
    const saidas = {};
    ler_('EstoqueMov').forEach(function (m) { if (postos.indexOf(m.Posto) >= 0) (saidas[m.Posto + '|' + m.Codigo] = saidas[m.Posto + '|' + m.Codigo] || []).push(m); });
    postos.forEach(function (posto) {
      (p.linhas || []).forEach(function (l) {
        const cod = String(l.Codigo === undefined ? '' : l.Codigo).trim();
        if (!cod) return;
        const k = posto + '|' + cod;
        let row;
        const existe = mapa[k] !== undefined;
        if (existe) { row = v[mapa[k]]; upd++; } else { row = h.map(function () { return ''; }); v.push(row); mapa[k] = v.length - 1; ins++; }
        const estAntes = num_(row[ix.Estoque]), precoAntes = num_(row[ix.PrecoVenda]), ultImport = row[ix.AtualizadoEm];
        const temEst = l.Estoque !== undefined && String(l.Estoque).trim() !== '', temPreco = l.PrecoVenda !== undefined && String(l.PrecoVenda).trim() !== '';
        const estNovo = temEst ? arred3_(num_(l.Estoque)) : estAntes, precoNovo = temPreco ? num_(l.PrecoVenda) : precoAntes;
        const saiu = (saidas[k] || []).filter(function (m) { return m.Data > ultImport && m.Tipo.indexOf('_JA_NO_RELATORIO') < 0; }).reduce(function (t, m) { return t + num_(m.Qtd); }, 0);
        let situ = '';
        if (!existe) situ = 'NOVO';
        else if (temEst && Math.abs(estNovo - estAntes) > tol) situ = estNovo > estAntes ? 'ENTRADA' : 'SAIDA_SEM_CUPOM';
        if (temEst && estNovo < 0) situ = 'ESTOQUE_NEGATIVO';
        const mudouPreco = existe && temPreco && Math.abs(precoNovo - precoAntes) > 0.004;
        if (!situ && mudouPreco) situ = 'PRECO_ALTERADO';
        if (situ) hist.push({ Lote: p.lote || '', Data: ts, Posto: posto, Codigo: cod, Nome: String(l.Nome || row[ix.Nome] || ''), EstoqueAnterior: existe ? String(estAntes) : '',
          SaidasCupom: saiu ? String(arred3_(-saiu)) : '', EstoqueImportado: temEst ? String(estNovo) : '', Diferenca: existe && temEst ? String(arred3_(estNovo - estAntes)) : '',
          PrecoAnterior: mudouPreco ? String(precoAntes) : '', PrecoNovo: mudouPreco ? String(precoNovo) : '', Situacao: situ, Usuario: u.Login });
        row[ix.Posto] = posto; row[ix.Codigo] = cod;
        ['Barras', 'Nome', 'Unidade', 'Grupo', 'Categoria'].forEach(function (f) { if (l[f] !== undefined && String(l[f]).trim() !== '') row[ix[f]] = cel_(String(l[f]).trim()); });
        ['PrecoVenda', 'PrecoPrazo', 'PrecoCompra', 'Estoque'].forEach(function (f) { if (l[f] !== undefined && String(l[f]).trim() !== '') row[ix[f]] = String(num_(l[f])); });
        if ((temPreco || (l.PrecoPrazo !== undefined && String(l.PrecoPrazo).trim() !== '')) && ix.PrecoEm !== undefined) row[ix.PrecoEm] = ts;
        else if (existe && ix.PrecoEm !== undefined && !row[ix.PrecoEm]) row[ix.PrecoEm] = ultImport;   // só estoque: o preço continua com a data de antes
        row[ix.AtualizadoEm] = ts; row[ix.Lote] = p.lote || '';
      });
    });
    let removidos = 0;
    if (p.ultimo && p.modo === 'substituir' && p.lote) {
      const antes = v.length;
      v = v.filter(function (r) {
        const sai = postos.indexOf(r[ix.Posto]) >= 0 && r[ix.Lote] !== p.lote;
        if (sai) hist.push({ Lote: p.lote, Data: ts, Posto: r[ix.Posto], Codigo: r[ix.Codigo], Nome: r[ix.Nome], EstoqueAnterior: r[ix.Estoque], Situacao: 'REMOVIDO', Usuario: u.Login });
        return !sai;
      });
      removidos = antes - v.length;
    }
    acrescentar_('EstoqueHist', hist);
    if (v.length) sh.getRange(2, 1, v.length, h.length).setNumberFormat('@').setValues(v);
    const sobra = (n0 - 1) - v.length;
    if (sobra > 0) sh.getRange(v.length + 2, 1, sobra, h.length).clearContent();
    suja_('Produtos');
    let resumo = null;
    if (p.ultimo) {
      log_(u.Login, 'IMPORTAR_PRODUTOS', postos.join(',') + ' lote ' + p.lote + (removidos ? ' removidos ' + removidos : ''));
      resumo = fecharLoteEstoque_(p, u, postos);
    }
    return { ok: true, inseridos: ins, atualizados: upd, removidos: removidos, resumo: resumo };
  } finally { lock.releaseLock(); }
}

function fecharLoteEstoque_(p, u, postos) {
  const hist = ler_('EstoqueHist').filter(function (x) { return x.Lote === p.lote; });
  const totalLinhas = Number(p.totalLinhas) || 0, tot = { novos: 0, entradas: 0, divergencias: 0, precos: 0, removidos: 0 };
  const lotes = postos.map(function (posto) {
    const meus = hist.filter(function (x) { return x.Posto === posto; });
    const c = function (sit) { return meus.filter(function (x) { return sit.indexOf(x.Situacao) >= 0; }).length; };
    const r = { Lote: p.lote, Data: agora_(), Posto: posto, Usuario: u.Login, Responsavel: String(p.responsavel || ''), Arquivo: String(p.arquivo || ''), Linhas: String(totalLinhas), Novos: String(c(['NOVO'])),
      Atualizados: String(totalLinhas - c(['NOVO'])), Entradas: String(c(['ENTRADA'])), Divergencias: String(c(['SAIDA_SEM_CUPOM', 'ESTOQUE_NEGATIVO'])), Precos: String(meus.filter(function (x) { return x.PrecoNovo; }).length), Removidos: String(c(['REMOVIDO'])) };
    tot.novos += +r.Novos; tot.entradas += +r.Entradas; tot.divergencias += +r.Divergencias; tot.precos += +r.Precos; tot.removidos += +r.Removidos;
    const pc = postoCfg_(posto);
    if (+r.Divergencias && pc.TeamsWebhook) {
      const linhas = ['Importação do estoque do B2Click por ' + u.Login + (p.responsavel ? ' (' + p.responsavel + ')' : '') + ': ' + r.Divergencias + ' divergência(s), ' + r.Entradas + ' entrada(s), ' + r.Precos + ' preço(s) alterado(s).']
        .concat(meus.filter(function (x) { return x.Situacao === 'SAIDA_SEM_CUPOM' || x.Situacao === 'ESTOQUE_NEGATIVO'; }).slice(0, 15).map(function (x) {
          return x.Nome + ': app ' + x.EstoqueAnterior + ', B2Click ' + x.EstoqueImportado + (x.Situacao === 'ESTOQUE_NEGATIVO' ? ' (negativo)' : '');
        })).concat(['Detalhes no app › Mais › Histórico de estoque.']);
      try { teamsPost_(pc.TeamsWebhook, '📦 Estoque – ' + pc.Nome + ' – divergências', linhas); } catch (e) { log_('sistema', 'TEAMS_ERRO', String(e)); }
    }
    return r;
  });
  acrescentar_('EstoqueLotes', lotes);
  return tot;
}

/* =================== IMPRESSÃO (fila do agente impressor) =================== */
function pastaImpressoes_() {
  const it = DriveApp.getFoldersByName('Troca de Óleo - Impressões');
  return it.hasNext() ? it.next() : DriveApp.createFolder('Troca de Óleo - Impressões');
}
/* Agente impressor único (servidor do Comanda) – liga quando a aba Config tiver AGENTE_UNICO_URL e AGENTE_UNICO_CHAVE.
 * Sem essas chaves (ou se o Comanda não responder), imprime pelo agente antigo (imprimirLocal_). */
function imprimir_(p, u) {
  const g = { AGENTE_UNICO_URL: cfg_('AGENTE_UNICO_URL'), AGENTE_UNICO_CHAVE: cfg_('AGENTE_UNICO_CHAVE'), AGENTE_UNICO_POSTO: cfg_('AGENTE_UNICO_POSTO'), FORMATO: String(cfg_('AGENTE_UNICO_FORMATO') || 'A4').trim().toUpperCase(), IMPRESSORA: cfg_('AGENTE_UNICO_IMPRESSORA') || '', AGENTE: cfg_('AGENTE_UNICO_AGENTE') || '' };
  const fmtU = g.FORMATO === 'APP' ? (p.destino === 'A4' ? 'A4' : '80mm') : (g.FORMATO === '80MM' || g.FORMATO === '80' ? '80mm' : 'A4');
  if (p.agente || !g.AGENTE_UNICO_URL || !g.AGENTE_UNICO_CHAVE) return imprimirLocal_(p, u);
  if (!postoOk_(u, p.posto)) return { erro: 'Sem acesso a este posto.' };
  if (!p.html) return { erro: 'Nada para imprimir.' };
  try {
    const r = UrlFetchApp.fetch(g.AGENTE_UNICO_URL, { method: 'post', contentType: 'application/json', muteHttpExceptions: true, followRedirects: true,
      payload: JSON.stringify({ acao: 'imprimirExterno', appChave: g.AGENTE_UNICO_CHAVE, posto: g.AGENTE_UNICO_POSTO || p.posto, app: 'TROCA', titulo: p.titulo || 'Troca de Óleo', html: p.html, formato: fmtU, alturaMm: p.alturaMm || '', agente: g.AGENTE, impressora: g.IMPRESSORA, usuario: (u && (u.Nome || u.Login)) || '' }) });
    const j = JSON.parse(r.getContentText());
    if (!j.ok) return imprimirLocal_(p, u);
    return { ok: true, id: j.id, agente: { agentes: [{ nome: 'Agente único', online: j.agentesOnline > 0, destinos: ['80mm', 'A4'] }] } };
  } catch (e) { return imprimirLocal_(p, u); }
}
function imprimirLocal_(p, u) {
  if (!postoOk_(u, p.posto)) return { erro: 'Posto não liberado.' };
  if (!p.html) return { erro: 'Nada para imprimir.' };
  const reg = { Id: novoId_('I'), Posto: p.posto, AgenteAlvo: String(p.agente || '').slice(0, 60), Destino: p.destino === 'A4' ? 'A4' : '80mm', Titulo: String(p.titulo || '').slice(0, 120), AlturaMm: String(p.alturaMm || ''), Status: 'PENDENTE', Tentativas: '0', CriadoEm: agora_(), CriadoPor: u.Login };
  if (p.html.length <= 45000) reg.Html = p.html;
  else reg.Html = 'DRIVE:' + pastaImpressoes_().createFile(reg.Id + '.html', p.html, MimeType.HTML).getId();
  const lock = travar_();
  try { acrescentar_('Impressoes', [reg]); } finally { lock.releaseLock(); }
  CacheService.getScriptCache().put('FILA_' + p.posto, '1', 21600);
  return { ok: true, id: reg.Id, agente: agenteStatus_(p.posto) };
}
function statusImpressao_(p) {
  const r = ler_('Impressoes').filter(function (x) { return x.Id === p.id; })[0];
  return r ? { ok: true, status: r.Status, erro: r.Erro } : { erro: 'Impressão não encontrada.' };
}
/* Agentes impressores: vários por posto. Cada um avisa a cada poucos segundos (cache AGS_<posto>). */
function agentesDo_(posto) {
  const s = CacheService.getScriptCache().get('AGS_' + posto);
  const m = s ? JSON.parse(s) : {};
  return Object.keys(m).map(function (n) { return { nome: n, em: m[n].em, versao: m[n].versao, destinos: m[n].destinos || ['80mm', 'A4'], online: Date.now() - m[n].em < 120000 }; })
    .sort(function (a, b) { return (b.online - a.online) || (a.nome < b.nome ? -1 : 1); });
}
function agenteStatus_(posto) {
  const l = agentesDo_(posto), on = l.filter(function (a) { return a.online; });
  return { online: on.length > 0, nome: on.map(function (a) { return a.nome; }).join(', '), agentes: l };
}
/** PDF da O.S./extrato para o aparelho baixar ou compartilhar (WhatsApp etc.). */
function gerarPdf_(p) {
  if (!p.html) return { erro: 'Nada para gerar.' };
  const pdf = Utilities.newBlob(p.html, 'text/html', 'doc.html').getAs('application/pdf');
  return { ok: true, nome: String(p.nome || 'documento.pdf'), base64: Utilities.base64Encode(pdf.getBytes()) };
}
function chaveAgenteOk_(k) {
  const cache = CacheService.getScriptCache();
  let c = cache.get('AGK');
  if (!c) { c = cfg_('AGENTE_CHAVE', ''); if (c) cache.put('AGK', c, 600); }
  return !!c && String(k || '') === c;
}
function agenteProximo_(p) {
  if (!chaveAgenteOk_(p.chave)) return { erro: 'Chave do agente inválida.' };
  const postos = String(p.postos || '').split(',').map(function (s) { return s.trim(); }).filter(String);
  const cache = CacheService.getScriptCache();
  const nome = String(p.nome || 'Agente').slice(0, 60);
  const destinos = Array.isArray(p.destinos) && p.destinos.length ? p.destinos.map(String) : null;
  postos.forEach(function (x) {
    const s = cache.get('AGS_' + x), m = s ? JSON.parse(s) : {};
    Object.keys(m).forEach(function (k) { if (Date.now() - m[k].em > 7 * 864e5) delete m[k]; });
    m[nome] = { em: Date.now(), versao: String(p.versao || ''), destinos: destinos || ['80mm', 'A4'] };
    cache.put('AGS_' + x, JSON.stringify(m), 21600);
  });
  const serve = function (x) { return (!x.AgenteAlvo || x.AgenteAlvo === nome) && (!destinos || destinos.indexOf(x.Destino) >= 0); };
  const comFila = postos.filter(function (x) { return cache.get('FILA_' + x) || !cache.get('CHK_' + x); });
  if (!comFila.length) return { ok: true, job: null };
  comFila.forEach(function (x) { cache.put('CHK_' + x, '1', 600); });
  const lock = travar_();
  try {
    const lista = ler_('Impressoes');
    const agora = Date.now();
    const pego = function (x) { return x.PegoEm ? Utilities.parseDate(x.PegoEm, TZ, 'yyyy-MM-dd HH:mm:ss').getTime() : 0; };
    const job = lista.filter(function (x) {
      return comFila.indexOf(x.Posto) >= 0 && serve(x) && (x.Status === 'PENDENTE' || (x.Status === 'IMPRIMINDO' && agora - pego(x) > 600000 && num_(x.Tentativas) < 3));
    })[0];
    if (!job) {
      comFila.forEach(function (x) { if (!lista.some(function (j) { return j.Posto === x && (j.Status === 'IMPRIMINDO' || j.Status === 'PENDENTE'); })) cache.remove('FILA_' + x); });
      return { ok: true, job: null };
    }
    job.Status = 'IMPRIMINDO'; job.PegoEm = agora_(); job.Tentativas = String(num_(job.Tentativas) + 1); job.Agente = nome;
    gravar_('Impressoes', job);
    let html = job.Html;
    if (html.indexOf('DRIVE:') === 0) html = DriveApp.getFileById(html.slice(6)).getBlob().getDataAsString('UTF-8');
    return { ok: true, job: { id: job.Id, posto: job.Posto, destino: job.Destino, titulo: job.Titulo, alturaMm: num_(job.AlturaMm), html: html } };
  } finally { lock.releaseLock(); }
}
function agenteConcluir_(p) {
  if (!chaveAgenteOk_(p.chave)) return { erro: 'Chave do agente inválida.' };
  const lock = travar_();
  try {
    const j = ler_('Impressoes').filter(function (x) { return x.Id === p.id; })[0];
    if (!j) return { erro: 'Impressão não encontrada.' };
    j.Status = p.ok ? 'IMPRESSO' : (num_(j.Tentativas) >= 3 ? 'ERRO' : 'PENDENTE');
    j.ImpressoEm = agora_(); j.Erro = String(p.erro || '').slice(0, 300);
    if (p.ok) {
      if (String(j.Html).indexOf('DRIVE:') === 0) { try { DriveApp.getFileById(j.Html.slice(6)).setTrashed(true); } catch (e) {} }
      j.Html = '';
    }
    gravar_('Impressoes', j);
    if (j.Status === 'PENDENTE') CacheService.getScriptCache().put('FILA_' + j.Posto, '1', 21600);
    return { ok: true };
  } finally { lock.releaseLock(); }
}

/* =================== ESTOQUE: ajuste manual, produtos por posto, padrão da importação =================== */
function ajustarEstoque_(p, u) {
  if (!postoOk_(u, p.posto)) return { erro: 'Posto não liberado.' };
  if (String(p.motivo || '').trim().length < 3) return { erro: 'Escreva o motivo do ajuste.' };
  if (String(p.novo === undefined ? '' : p.novo).trim() === '') return { erro: 'Informe o novo saldo.' };
  const lock = travar_();
  try {
    const x = ler_('Produtos').filter(function (r) { return r.Posto === p.posto && r.Codigo === String(p.codigo); })[0];
    if (!x) return { erro: 'Produto não importado neste posto. Importe o relatório do B2Click primeiro.' };
    const antes = num_(x.Estoque), depois = arred3_(num_(p.novo));
    x.Estoque = String(depois);
    gravar_('Produtos', x);
    const quem = u.Login + (p.responsavel ? ' (' + String(p.responsavel).slice(0, 60) + ')' : '');
    acrescentar_('EstoqueMov', [{ Id: novoId_('E'), Data: agora_(), Posto: p.posto, Codigo: x.Codigo, Nome: x.Nome, Tipo: 'AJUSTE_MANUAL', Qtd: String(arred3_(depois - antes)),
      EstoqueAntes: String(antes), EstoqueDepois: String(depois), Referencia: String(p.motivo).trim().slice(0, 200), Usuario: quem }]);
    log_(u.Login, 'ESTOQUE_AJUSTE', p.posto + ' ' + x.Codigo + ' ' + antes + ' > ' + depois);
    return { ok: true, codigo: x.Codigo, estoque: String(depois) };
  } finally { lock.releaseLock(); }
}
function editarPreco_(p, u) {
  if (!postoOk_(u, p.posto)) return { erro: 'Posto não liberado.' };
  const lock = travar_();
  try {
    const x = ler_('Produtos').filter(function (r) { return r.Posto === p.posto && r.Codigo === String(p.codigo); })[0];
    if (!x) return { erro: 'Produto não importado neste posto.' };
    const antes = 'vista ' + x.PrecoVenda + ' / prazo ' + (x.PrecoPrazo || '-');
    if (String(p.vista || '').trim() !== '') x.PrecoVenda = String(num_(p.vista));
    x.PrecoPrazo = String(p.prazo || '').trim() !== '' ? String(num_(p.prazo)) : '';
    x.PrecoEm = agora_(); gravar_('Produtos', x);
    log_(u.Login, 'PRECO_EDITADO', p.posto + ' ' + x.Codigo + ' ' + antes + ' > vista ' + x.PrecoVenda + ' / prazo ' + (x.PrecoPrazo || '-'));
    return { ok: true, codigo: x.Codigo, PrecoVenda: x.PrecoVenda, PrecoPrazo: x.PrecoPrazo, PrecoEm: x.PrecoEm };
  } finally { lock.releaseLock(); }
}
/** Combustíveis e granel (gasolina, etanol, diesel, ARLA, óleo a granel): preço por posto, sem controle de estoque no app. */
function salvarCombustiveis_(p, u) {
  if (!postoOk_(u, p.posto)) return { erro: 'Posto não liberado.' };
  const lista = (p.lista || []).map(function (x) {
    return { codigo: String(x.codigo || '').trim().slice(0, 30), nome: String(x.nome || '').trim().slice(0, 80), un: String(x.un || 'L').trim().slice(0, 6) || 'L',
      vista: num_(x.vista), prazo: String(x.prazo === undefined ? '' : x.prazo).trim() === '' ? '' : num_(x.prazo), ativo: x.ativo !== false };
  }).filter(function (x) { return x.nome; });
  const lock = travar_();
  try {
    const reg = postoCfg_(p.posto);
    if (!reg.Codigo) return { erro: 'Posto não encontrado.' };
    reg.Combustiveis = JSON.stringify(lista); reg.AtualizadoEm = agora_(); reg.AtualizadoPor = u.Login;
    gravar_('Postos', reg);
    log_(u.Login, 'COMBUSTIVEIS_PRECOS', p.posto + ' ' + lista.map(function (x) { return x.nome + ' ' + x.vista + '/' + x.prazo; }).join('; ').slice(0, 450));
    return { ok: true, postos: postosPub_(u) };
  } finally { lock.releaseLock(); }
}
function produtosPosto_(p, u) {
  if (!postoOk_(u, p.posto)) return { erro: 'Posto não liberado.' };
  return { ok: true, produtos: produtosRede_(p.posto, pode_(u, 'ver_compra')) };
}
function salvarMapaImport_(p, u) {
  setCfg_('IMPORT_MAPA', JSON.stringify(p.mapa || {}), 'Padrão de colunas da importação de produtos');
  log_(u.Login, 'IMPORT_MAPA', JSON.stringify(p.mapa || {}));
  return { ok: true };
}

/* =================== USUÁRIOS =================== */
function usuarios_() {
  return { ok: true, lista: ler_('Usuarios').map(function (x) { return { Login: x.Login, Nome: x.Nome, NomePosto: x.NomePosto, Email: x.Email, Perfil: x.Perfil, Postos: x.Postos, Ativo: x.Ativo, TrocarSenha: x.TrocarSenha, UltimoAcesso: x.UltimoAcesso }; }) };
}
function salvarUsuario_(p, u) {
  const d = p.usuario || {};
  const login = String(d.Login || '').trim().toLowerCase();
  if (!/^[a-z0-9._-]{3,30}$/.test(login)) return { erro: 'Login: 3 a 30 letras minúsculas, números, ponto, hífen ou sublinhado.' };
  if (!PERFIS[d.Perfil]) return { erro: 'Escolha o perfil.' };
  const lock = travar_();
  try {
    const todos = ler_('Usuarios');
    let reg = todos.filter(function (x) { return x.Login === login; })[0];
    if (d.novo && reg) return { erro: 'Já existe um usuário com este login.' };
    if (!reg) {
      if (String(d.Senha || '').length < 6) return { erro: 'Defina uma senha inicial com pelo menos 6 caracteres.' };
      reg = { Login: login, CriadoEm: agora_() };
    }
    if (login === u.Login && (d.Ativo !== 'SIM' || d.Perfil !== 'ADMIN')) return { erro: 'Você não pode desativar nem tirar o perfil de administrador do próprio login.' };
    reg.Nome = String(d.Nome || '').trim() || login;
    reg.NomePosto = String(d.NomePosto || '').trim();
    reg.Email = String(d.Email || '').trim().toLowerCase();
    reg.Perfil = d.Perfil;
    reg.Postos = d.Postos === 'TODOS' ? 'TODOS' : String(d.Postos || '');
    reg.Ativo = d.Ativo === 'NAO' ? 'NAO' : 'SIM';
    if (d.Senha) {
      if (String(d.Senha).length < 6) return { erro: 'A senha precisa ter pelo menos 6 caracteres.' };
      reg.Salt = Utilities.getUuid().slice(0, 12);
      reg.SenhaHash = hash_(reg.Salt, d.Senha);
      reg.TrocarSenha = login === u.Login ? 'NAO' : 'SIM';
    }
    gravar_('Usuarios', reg);
    log_(u.Login, 'USUARIO_SALVAR', login + ' ' + reg.Perfil);
    return { ok: true };
  } finally { lock.releaseLock(); }
}

/* =================== CONFIGURAÇÕES =================== */
function config_() {
  const postos = ler_('Postos').map(limpa_);
  const agentes = {};
  postos.forEach(function (x) { agentes[x.Codigo] = agenteStatus_(x.Codigo); });
  const geral = geral_(); geral.AGENTE_CHAVE = cfg_('AGENTE_CHAVE', '');
  return { ok: true, postos: postos, geral: geral, agentes: agentes, padrao: MSG, padraoGeral: GERAL };
}
function salvarConfig_(p, u) {
  const lock = travar_();
  try {
    const todos = ler_('Postos');
    (p.postos || []).forEach(function (x) {
      const cod = String(x.Codigo || '').trim().toUpperCase().replace(/[^A-Z0-9_]/g, '');
      if (!cod) return;
      let reg = todos.filter(function (t) { return t.Codigo === cod; })[0];
      if (!reg) { reg = { Codigo: cod }; todos.push(reg); }
      ABAS.Postos.forEach(function (k) { if (k !== 'Codigo' && x[k] !== undefined) reg[k] = String(x[k]); });
      reg.AtualizadoEm = agora_(); reg.AtualizadoPor = u.Login;
      gravar_('Postos', reg);
    });
    const g = p.geral || {};
    Object.keys(GERAL).forEach(function (k) { if (g[k] !== undefined && String(g[k]) !== cfg_(k, GERAL[k])) setCfg_(k, String(g[k]).trim(), k); });
    if (g.AGENTE_CHAVE) { setCfg_('AGENTE_CHAVE', g.AGENTE_CHAVE, 'Chave do agente impressor'); CacheService.getScriptCache().remove('AGK'); }
    log_(u.Login, 'CONFIG_SALVAR', (p.postos || []).map(function (x) { return x.Codigo; }).join(','));
    return config_();
  } finally { lock.releaseLock(); }
}

/* =================== INSTALAÇÃO =================== */
function configurarPlanilha() {
  garantirAgenteUnico_();
  Object.keys(ABAS).forEach(function (n) {
    const sh = aba_(n);
    const h = cab_(sh);
    ABAS[n].forEach(function (c) { if (h.indexOf(c) < 0) { sh.getRange(1, sh.getLastColumn() + 1).setValue(c).setFontWeight('bold'); } });
  });
  if (!cfg_('AGENTE_CHAVE', '')) setCfg_('AGENTE_CHAVE', Utilities.getUuid().replace(/-/g, '').slice(0, 20), 'Chave do agente impressor (copiar para o config.json do agente)');
  Object.keys(GERAL).forEach(function (k) { if (!cfg_(k, '')) setCfg_(k, GERAL[k], k); });
  if (!ler_('Postos').length) {
    gravar_('Postos', { Codigo: 'ESCADA', Nome: 'Posto Escada', Ativo: 'SIM', ImpressoraPadrao: '80mm', VenderSemEstoque: 'SIM', DiasPosVenda: '7', AntecedenciaDias: '5', IntervaloKm: '10000', IntervaloDias: '180', AtualizadoEm: agora_(), AtualizadoPor: 'instalacao' });
  }
  if (!ler_('Usuarios').length) {
    const salt = Utilities.getUuid().slice(0, 12), senha0 = Utilities.getUuid().replace(/-/g, '').slice(0, 12);   // sorteada a cada instalação; aparece só no registro de execução de quem instala
    Logger.log('Senha provisória do usuário admin (trocar no 1º acesso): ' + senha0);
    gravar_('Usuarios', { Login: 'admin', Nome: 'Administrador', Perfil: 'ADMIN', Postos: 'TODOS', Salt: salt, SenhaHash: hash_(salt, senha0), Ativo: 'SIM', TrocarSenha: 'SIM', CriadoEm: agora_() });
  }
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'rotinaDiaria') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('rotinaDiaria').timeBased().atHour(7).everyDays(1).inTimezone(TZ).create();
  pastaImpressoes_();
  Logger.log('Pronto. E-mails restantes hoje: ' + MailApp.getRemainingDailyQuota() + '. Chave do agente: ' + cfg_('AGENTE_CHAVE', ''));
}
/** Teste do Teams: troque o código do posto e execute. */
function testarTeams() { const p = postoCfg_('ESCADA'); if (p.TeamsWebhook) teamsPost_(p.TeamsWebhook, '🛢️ Troca de Óleo – teste', ['Se você está lendo isto, o aviso do Teams está funcionando.']); }

// ===== Agente único de impressão: configuração fácil (menu da planilha) =====
const AGU_LINHAS_ = [
  ['AGENTE_UNICO_URL', '', 'Agente único: endereço do servidor. Pegue em Comanda › Ajustes › Agente impressor › Ligar outros apps › Copiar. Vazio = usa o agente antigo.'],
  ['AGENTE_UNICO_CHAVE', '', 'Agente único: chave dos apps (mesmo lugar, segundo Copiar).'],
  ['AGENTE_UNICO_FORMATO', 'A4', 'Agente único: papel da Troca de Óleo. A4, 80mm ou APP (segue a escolha da tela de impressão).'],
  ['AGENTE_UNICO_IMPRESSORA', '', 'Agente único: nome da impressora no computador do agente (opcional; vazio = impressora padrão do agente).'],
  ['AGENTE_UNICO_AGENTE', '', 'Agente único: nome do computador/agente que imprime (opcional; vazio = qualquer agente online do posto).'],
  ['AGENTE_UNICO_POSTO', '', 'Agente único: código do posto no Comanda (opcional; vazio = usa o posto da Troca).']
];

function garantirAgenteUnico_() {
  try {
    const sh = SpreadsheetApp.getActive().getSheetByName('Config');
    if (!sh) return null;
    const n = Math.max(1, sh.getLastRow());
    const ks = sh.getRange(1, 1, n, 1).getValues().map(function (r) { return String(r[0]).trim(); });
    AGU_LINHAS_.forEach(function (l) { if (ks.indexOf(l[0]) < 0) { sh.appendRow(l); suja_('Config'); } });
    return sh;
  } catch (e) { return null; }
}

function onOpen() {
  try {
    SpreadsheetApp.getUi().createMenu('Agente impressor')
      .addItem('Ligar ao agente único…', 'ligarAgenteUnico')
      .addItem('Escolher papel (A4 / 80mm)…', 'papelAgenteUnico')
      .addItem('Desligar (voltar ao agente antigo)', 'desligarAgenteUnico')
      .addToUi();
  } catch (e) {}
  garantirAgenteUnico_();
}

function aguGravar_(chave, valor) {
  const sh = garantirAgenteUnico_();
  if (!sh) throw new Error('Aba Config não encontrada.');
  const ks = sh.getRange(1, 1, sh.getLastRow(), 1).getValues().map(function (r) { return String(r[0]).trim(); });
  const i = ks.indexOf(chave);
  sh.getRange(i + 1, 2).setValue(valor); suja_('Config');
}

function ligarAgenteUnico() {
  const ui = SpreadsheetApp.getUi();
  const r1 = ui.prompt('Ligar ao agente único (1/3)', 'Cole o ENDEREÇO DO SERVIDOR.\nOnde pegar: app Comanda › Ajustes › Agente impressor › Ligar outros apps › 1º Copiar.', ui.ButtonSet.OK_CANCEL);
  if (r1.getSelectedButton() !== ui.Button.OK) return;
  const url = r1.getResponseText().trim();
  if (!/^https:\/\/script\.google\.com\/.+\/exec/.test(url)) { ui.alert('Endereço inválido. Ele começa com https://script.google.com/ e termina com /exec.'); return; }
  const r2 = ui.prompt('Ligar ao agente único (2/3)', 'Cole a CHAVE DOS APPS (2º Copiar, no mesmo lugar).', ui.ButtonSet.OK_CANCEL);
  if (r2.getSelectedButton() !== ui.Button.OK) return;
  const chave = r2.getResponseText().trim();
  if (chave.length < 10) { ui.alert('Chave inválida.'); return; }
  const r3 = ui.prompt('Ligar ao agente único (3/3)', 'Papel: digite A4, 80mm ou APP (segue a tela de impressão).\nDeixe vazio para A4.', ui.ButtonSet.OK_CANCEL);
  if (r3.getSelectedButton() !== ui.Button.OK) return;
  const fmt = aguFormato_(r3.getResponseText());
  // teste de ligação
  let teste = '';
  try {
    const resp = UrlFetchApp.fetch(url, { method: 'post', contentType: 'application/json', muteHttpExceptions: true, followRedirects: true, payload: JSON.stringify({ acao: 'ping' }) });
    teste = /"ok"\s*:\s*true/.test(resp.getContentText()) ? 'Servidor respondeu.' : 'Atenção: o servidor não respondeu como esperado.';
  } catch (e) { teste = 'Atenção: não consegui falar com o servidor (' + e.message + ').'; }
  aguGravar_('AGENTE_UNICO_URL', url);
  aguGravar_('AGENTE_UNICO_CHAVE', chave);
  aguGravar_('AGENTE_UNICO_FORMATO', fmt);
  ui.alert('Pronto', 'Troca de Óleo ligada ao agente único. Papel: ' + fmt + '.\n' + teste + '\nFaça uma impressão de teste pelo app.', ui.ButtonSet.OK);
}

function aguFormato_(t) {
  t = String(t || '').trim().toUpperCase();
  if (t === 'APP') return 'APP';
  if (t === '80' || t === '80MM') return '80mm';
  return 'A4';
}

function papelAgenteUnico() {
  const ui = SpreadsheetApp.getUi();
  const r = ui.prompt('Papel da Troca de Óleo', 'Digite A4, 80mm ou APP (segue a tela de impressão).', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  const fmt = aguFormato_(r.getResponseText());
  aguGravar_('AGENTE_UNICO_FORMATO', fmt);
  ui.alert('Papel definido: ' + fmt + '.');
}

function desligarAgenteUnico() {
  const ui = SpreadsheetApp.getUi();
  if (ui.alert('Desligar o agente único?', 'A Troca de Óleo volta a imprimir pelo agente antigo.', ui.ButtonSet.YES_NO) !== ui.Button.YES) return;
  aguGravar_('AGENTE_UNICO_URL', '');
  ui.alert('Desligado. A chave ficou guardada; para religar use "Ligar ao agente único…".');
}

/* ===== login único: a planilha das senhas é a do Parciais (Config PARCIAIS_PLANILHA_ID) ===== */
function luPlanilha_() { return SpreadsheetApp.openById(cfg_('PARCIAIS_PLANILHA_ID', '1mhCKpcluyXdppkSQNPDhqAadE8ezsWtKFYNmcA72Nmc')); }
/* ===================== LOGIN ÚNICO 1.0.0 (Postos Pichilau) =====================
 * Mesmo arquivo nos servidores do Parciais, Comanda, Troca de Óleo e Encerrante ARLA.
 * Senhas e sessões ficam na planilha "Parciais de Venda – Controle" (abas LoginSenhas e LoginSessoes).
 * Cada servidor define luPlanilha_() (a planilha do Parciais) e chama luAcao_(pedido, 'app') no doPost.
 * Login = código do colaborador (cadastro do Parciais) ou "admin". Sessão sem prazo: só termina em Sair,
 * ao trocar a senha ou quando o colaborador é desativado.
 * Frentista, caixa e trocador: PIN de 4 números. Líder, gerente, triagem e admin: senha de 6 ou mais.
 */
const LU_VERSAO = '1.1.0';
const LU_ABAS = {
  LoginSenhas: ['Codigo', 'Nome', 'Posto', 'Alg', 'Sal', 'Hash', 'Extra', 'TrocarSenha', 'Erros', 'BloqueadoAte', 'Apelidos', 'AlteradoEm', 'Ativo'],
  LoginSessoes: ['Token', 'Codigo', 'Pessoa', 'Criada', 'UltimoUso', 'App', 'Aparelho']
};
const LU_APELIDO_ATE = '2027-01-10';   // logins antigos (ex.: mauricio) aceitos até esta data
const LU_MAX_ERROS = 5, LU_BLOQUEIO_MIN = 15;

function luAgora_() { return Utilities.formatDate(new Date(), 'America/Recife', 'yyyy-MM-dd HH:mm:ss'); }
function luNorm_(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); }
function luSha_(s) { return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8); }
function luB64_(s) { return Utilities.base64Encode(luSha_(s)); }
function luHex_(s) { return luSha_(s).map(function (x) { return ('0' + (x & 255).toString(16)).slice(-2); }).join(''); }
/** Confere a senha contra um hash. Algoritmos: C (novo/Comanda), T (Troca), P (usuário do Parciais), PA (admin do Parciais). */
function luConfere_(h, senha) {
  if (!h || !h.hash) return false;
  senha = String(senha);
  if (h.alg === 'C') return luB64_(h.sal + '|' + senha) === h.hash;
  if (h.alg === 'T') return luHex_(h.sal + '|' + senha) === h.hash;
  if (h.alg === 'P') return luB64_('parciais|u|' + h.sal + '|' + senha) === h.hash;
  if (h.alg === 'PA') return luB64_('parciais|' + senha) === h.hash;
  return false;
}
function luNovoHash_(senha) { const sal = Utilities.getUuid().replace(/-/g, '').slice(0, 16); return { alg: 'C', sal: sal, hash: luB64_(sal + '|' + senha) }; }

/* ---------- planilha ---------- */
let LU_SS_ = null;
function luSS_() { return LU_SS_ || (LU_SS_ = luPlanilha_()); }
function luAba_(n) {
  const ss = luSS_(); let sh = ss.getSheetByName(n);
  if (!sh) { sh = ss.insertSheet(n); sh.getRange('A:Z').setNumberFormat('@'); sh.getRange(1, 1, 1, LU_ABAS[n].length).setValues([LU_ABAS[n]]).setFontWeight('bold'); sh.setFrozenRows(1); }
  return sh;
}
function luLer_(n) {
  const sh = luAba_(n), last = sh.getLastRow(); if (last < 2) return [];
  const cab = LU_ABAS[n], v = sh.getRange(2, 1, last - 1, cab.length).getValues();
  return v.map(function (r, i) { const o = { _l: i + 2 }; cab.forEach(function (c, k) { o[c] = r[k] === null || r[k] === undefined ? '' : String(r[k]); }); return o; });
}
function luGravar_(n, o) {
  const sh = luAba_(n), cab = LU_ABAS[n], row = cab.map(function (c) { return o[c] === undefined || o[c] === null ? '' : String(o[c]); });
  if (o._l) sh.getRange(o._l, 1, 1, cab.length).setValues([row]); else { sh.appendRow(row); o._l = sh.getLastRow(); }
  return o;
}
function luTrava_(f) { const l = LockService.getScriptLock(); l.waitLock(20000); try { return f(); } finally { l.releaseLock(); } }

/* ---------- quem é a pessoa (cadastro do Parciais) ---------- */
function luLinhasParciais_(nome) {
  const sh = luSS_().getSheetByName(nome); if (!sh || sh.getLastRow() < 2) return { cab: [], rows: [] };
  const v = sh.getDataRange().getValues(); return { cab: v[0].map(function (c) { return String(c).trim(); }), rows: v.slice(1) };
}
function luCfgs_() {
  const c = CacheService.getScriptCache(), em = c.get('lu_cfgs2');
  if (em) { try { return JSON.parse(em); } catch (e) { } }
  const t = luLinhasParciais_('Config'), o = {};
  t.rows.forEach(function (r) { try { const j = JSON.parse(r[1]); o[String(r[0])] = { nome: j.nome || '', colaboradores: (j.colaboradores || []).map(function (k) { return { cod: String(k.cod || '').trim(), nome: k.nome || '', funcao: k.funcao || '', lider: k.lider || '', ativo: k.ativo !== false }; }), emailCodigos: j.emailCodigos || {}, central: !(j.rec && j.rec.central === false), vence: j.rec && j.rec.sesOn === false ? 0 : Math.min(365, Math.max(1, Number(j.rec && j.rec.sesDias) || 30)), acesso: j.acessoApps || {}, gerenteEmail: (j.destinos && j.destinos.gerente && j.destinos.gerente.email) || '' }; } catch (e) { } });
  try { const s = JSON.stringify(o); if (s.length < 90000) c.put('lu_cfgs2', s, 300); } catch (e) { }
  return o;
}
function luUsuariosParciais_() {
  const t = luLinhasParciais_('Usuarios'), i = function (n) { return t.cab.indexOf(n); };
  return t.rows.map(function (r) { return { usuario: String(r[i('Usuario')] || '').trim(), posto: String(r[i('Posto')] || ''), nome: String(r[i('Nome')] || ''), lider: String(r[i('LiderId')] || ''), papel: String(r[i('Papel')] || 'lider'), ativo: String(r[i('Ativo')]) !== 'NAO', codigo: i('Codigo') >= 0 ? String(r[i('Codigo')] || '').trim() : '' }; });
}
/** Perfil de cada app a partir do papel (Usuarios do Parciais) e da função (colaboradores). */
function luPerfis_(papel, funcao) {
  const f = luNorm_(funcao);
  if (papel === 'admin') return { parciais: 'admin', comanda: 'ADMIN', troca: 'ADMIN', encerrante: 'admin', recolha: 'sim' };
  if (papel === 'auditoria' || papel === 'financeiro') return { parciais: papel, comanda: '', troca: '', encerrante: '', recolha: 'sim' };   // 1.15.0: escritório (login pelo e-mail)
  if (papel === 'gerente' || /gerente/.test(f)) return { parciais: papel === 'gerente' ? 'gerente' : 'pista', comanda: 'GERENTE', troca: 'GERENTE', encerrante: 'gerente', recolha: 'sim' };
  if (papel === 'lider' || /lider|chefe|supervisor|encarregad/.test(f)) return { parciais: papel === 'lider' ? 'lider' : 'pista', comanda: 'LIDER', troca: 'IMPORTACAO', encerrante: 'lider', recolha: 'sim' };
  if (papel === 'triagem' || /triagem/.test(f)) return { parciais: papel === 'triagem' ? 'triagem' : 'pista', comanda: 'CAIXA', troca: 'IMPORTACAO', encerrante: '', recolha: 'sim' };
  if (/caixa/.test(f)) return { parciais: 'pista', comanda: 'CAIXA', troca: 'CAIXA', encerrante: '' };
  if (/troca|lubrific/.test(f)) return { parciais: 'pista', comanda: 'FRENTISTA', troca: 'TROCADOR', encerrante: '' };
  return { parciais: 'pista', comanda: 'FRENTISTA', troca: '', encerrante: '' };
}
/* Login único 1.1.0 (28/12/2026) – CENTRAL DE USUÁRIOS (Parciais › Ajustes). Cada pessoa segue a função dela; o gerente pode liberar, mudar o nível ou bloquear app por app.
 * Fica no cadastro do posto: cfg.acessoApps = { codigo: { comanda:'CAIXA', troca:'' (bloqueado) … } }. Sem a chave = padrão da função. cfg.rec.central = false desliga.
 * Gerente e administrador não entram na regra. GERENTE e ADMIN nunca são dados por aqui (vêm do cadastro). p.base = perfil da função, antes da regra. */
const LU_NIVEIS = { comanda: ['FRENTISTA', 'CAIXA', 'LIDER'], troca: ['TROCADOR', 'CAIXA', 'IMPORTACAO'], encerrante: ['lider'], recolha: ['sim'], relatorios: ['sim'], pdv: ['sim'] };
function luAcesso_(p, cfg) {
  p.base = p.perfis.comanda; p.baseT = p.perfis.troca;
  if (!cfg || !cfg.central || p.admin || p.papel === 'gerente' || p.perfis.comanda === 'GERENTE') return p;
  const a = (cfg.acesso || {})[String(p.codigo).toLowerCase()]; if (!a) return p;
  const n = {}; Object.keys(LU_NIVEIS).forEach(function (k) { if (typeof a[k] === 'string' && (a[k] === '' || LU_NIVEIS[k].indexOf(a[k]) >= 0)) { p.perfis[k] = a[k]; n[k] = a[k]; } });
  if (Object.keys(n).length) p.apps = n;
  return p;
}
/** Devolve a pessoa do código, ou null se não existe/inativa. */
function luPessoa_(codigo) {
  codigo = String(codigo || '').trim().toLowerCase();
  if (!codigo) return null;
  if (codigo === 'admin') return { codigo: 'admin', nome: 'Administrador', posto: '*', funcao: 'Administrador', papel: 'admin', usuario: 'admin', lider: '', admin: true, tipo: 'senha', perfis: luPerfis_('admin', '') };
  const cfgs = luCfgs_(); let col = null, posto = '';
  Object.keys(cfgs).forEach(function (p) { cfgs[p].colaboradores.forEach(function (k) { if (!col && k.cod.toLowerCase() === codigo) { col = k; posto = p; } }); });
  const us = luUsuariosParciais_().filter(function (u) { return u.codigo.toLowerCase() === codigo; })[0] || null;
  if (col && !col.ativo && !(us && us.ativo)) return null;
  if (!col && !(us && us.ativo)) return null;
  const papel = us && us.ativo ? us.papel : '';
  const funcao = col ? col.funcao : (papel === 'gerente' ? 'Gerente' : papel === 'triagem' ? 'Triagem' : 'Líder');
  const p = {
    codigo: col ? col.cod : us.codigo, nome: (col && col.nome) || (us && us.nome) || codigo, posto: posto || (us && us.posto) || '',
    funcao: funcao, papel: papel, usuario: papel ? us.usuario : '', lider: (us && papel ? us.lider : '') || (col ? col.lider : ''), admin: false
  };
  p.perfis = luPerfis_(papel, funcao);
  p.tipo = /^(gerente|lider|triagem|auditoria|financeiro)$/.test(papel) || /^(GERENTE|LIDER)$/.test(p.perfis.comanda) || /@/.test(p.codigo) ? 'senha' : 'pin';
  return luAcesso_(p, cfgs[p.posto]);
}
function luRegraSenha_(tipo, nova) {
  nova = String(nova || '');
  if (tipo === 'pin') { if (!/^\d{4}$/.test(nova)) return 'O PIN tem 4 números.'; if (/^(\d)\1{3}$|^1234$|^4321$|^0123$/.test(nova)) return 'PIN fácil demais. Escolha outro.'; return ''; }
  return nova.length < 6 ? 'A senha precisa ter 6 caracteres ou mais.' : '';
}

/* ---------- senhas ---------- */
function luLinhaSenha_(codigo, comApelido) {
  codigo = String(codigo || '').trim().toLowerCase();
  const l = luLer_('LoginSenhas');
  let r = l.filter(function (x) { return x.Codigo.toLowerCase() === codigo; })[0];
  if (!r && comApelido && luAgora_().slice(0, 10) <= LU_APELIDO_ATE) r = l.filter(function (x) { return x.Apelidos && x.Apelidos.toLowerCase().split(',').map(function (s) { return s.trim(); }).indexOf(codigo) >= 0; })[0];
  return r || null;
}
function luCandidatos_(r) {
  const c = []; if (r.Hash) c.push({ alg: r.Alg || 'C', sal: r.Sal, hash: r.Hash });
  try { (JSON.parse(r.Extra || '[]') || []).forEach(function (h) { c.push(h); }); } catch (e) { }
  return c;
}
function luDefinirHash_(r, senha, trocar) {
  const h = luNovoHash_(senha); r.Alg = h.alg; r.Sal = h.sal; r.Hash = h.hash; r.Extra = ''; r.TrocarSenha = trocar ? 'SIM' : 'NAO'; r.Erros = '0'; r.BloqueadoAte = ''; r.AlteradoEm = luAgora_();
}
function luMascara_(e) { const m = String(e || '').match(/^(.{2})(.*)(@.*)$/); return m ? m[1] + '***' + m[3] : ''; }

/* ---------- sessões ---------- */
function luCriarSessao_(p, app, aparelho) {
  const tok = 'U' + Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '').slice(0, 8);
  const ag = luAgora_();
  luGravar_('LoginSessoes', { Token: tok, Codigo: p.codigo, Pessoa: JSON.stringify(p), Criada: ag, UltimoUso: ag, App: app || '', Aparelho: String(aparelho || '').slice(0, 120) });
  return tok;
}
/** 01/01/2027: a sessão vence sem uso (Parciais › Ajustes › Recursos: sesOn e sesDias, padrão 30 dias). Renova a cada dia de uso.
 *  Sessões antigas contam a partir de LU_VENCE_INI. Se não der para ler a configuração, não derruba ninguém. */
const LU_VENCE_INI = '2027-01-01';
function luVenceu_(uso, p, hoje) {
  try {
    const C = luCfgs_(), c = C[String(p.posto || '')] || C[Object.keys(C)[0]] || {}, v = c.vence === undefined ? 30 : Number(c.vence); if (!v) return false;
    let u = uso && uso.getTime ? Utilities.formatDate(uso, 'America/Recife', 'yyyy-MM-dd') : String(uso || '').slice(0, 10); if (!/^\d{4}-\d{2}-\d{2}$/.test(u) || u < LU_VENCE_INI) u = LU_VENCE_INI;
    return (Date.parse(hoje + 'T00:00:00Z') - Date.parse(u + 'T00:00:00Z')) / 864e5 > v;
  } catch (e) { return false; }
}
/** Pessoa da sessão (ou null). Guarda 5 min no cache deste servidor. */
function luSessao_(tok) {
  tok = String(tok || '');
  if (!/^U[0-9a-f]{40}$/.test(tok)) return null;
  const c = CacheService.getScriptCache(), k = 'lus_' + tok, em = c.get(k);
  if (em) { try { return JSON.parse(em); } catch (e) { } }
  const sh = luAba_('LoginSessoes'), f = sh.getRange('A:A').createTextFinder(tok).matchEntireCell(true).findNext();
  if (!f) return null;
  const row = sh.getRange(f.getRow(), 1, 1, LU_ABAS.LoginSessoes.length).getValues()[0];
  let p = null; try { p = JSON.parse(String(row[2])); } catch (e) { return null; }
  const ag = luAgora_();
  if (luVenceu_(row[4], p, ag.slice(0, 10))) return null;
  if (String(row[4]).slice(0, 10) !== ag.slice(0, 10)) { try { sh.getRange(f.getRow(), 5).setValue(ag); } catch (e) { } }
  try { c.put(k, JSON.stringify(p), 1800); } catch (e) { }   // 1.17.0: 30 min (igual à Comanda)
  return p;
}
function luApagarSessoes_(filtro) {
  const sh = luAba_('LoginSessoes'), l = luLer_('LoginSessoes').filter(filtro).map(function (x) { return x._l; }).sort(function (a, b) { return b - a; });
  l.forEach(function (n) { sh.deleteRow(n); });
  return l.length;
}
/** Encerra as sessões de quem foi desativado no Parciais (o Parciais chama ao salvar o cadastro). */
function luLimparInativos_() {
  CacheService.getScriptCache().remove('lu_cfgs2');
  const vistos = {};
  return luApagarSessoes_(function (s) { if (s.Codigo === 'admin') return false; if (!(s.Codigo in vistos)) vistos[s.Codigo] = !!luPessoa_(s.Codigo); return !vistos[s.Codigo]; });
}

/* ---------- ações (sem login, exceto as marcadas) ---------- */
function luAcao_(b, app) {
  const A = String(b.action || b.acao || '');
  if (A.indexOf('lu') !== 0) return null;
  try {
    if (A === 'luLogin') return luLogin_(b, app);
    if (A === 'luPedirCodigo') return luPedirCodigo_(b);
    if (A === 'luRedefinir') return luRedefinir_(b, app);
    const p = luSessao_(b.tok);
    if (!p) return { erro: 'SESSAO', msg: 'Sua sessão terminou. Entre de novo.' };
    if (A === 'luSessao') return { ok: true, pessoa: p };
    if (A === 'luSair') { luTrava_(function () { luApagarSessoes_(function (s) { return s.Token === b.tok; }); }); CacheService.getScriptCache().remove('lus_' + b.tok); return { ok: true }; }
    if (A === 'luTrocar') return luTrocar_(p, b);
    if (A === 'luDefinir') return luDefinir_(p, b);
    if (A === 'luSituacao') return luSituacao_(p, b);
    return { erro: 'Ação desconhecida: ' + A };
  } catch (e) { return { erro: 'Erro no login: ' + String(e && e.message || e).slice(0, 150) }; }
}
function luLogin_(b, app) {
  const cod0 = String(b.codigo || '').trim().toLowerCase(), senha = String(b.senha || '');
  if (!cod0 || !senha) return { erro: 'Digite o código e a senha.' };
  return luTrava_(function () {
    let r = luLinhaSenha_(cod0, true);
    const codigo = r ? r.Codigo.toLowerCase() : cod0, apelido = r && codigo !== cod0;
    const p = luPessoa_(codigo);
    if (!p) return { erro: 'Código não encontrado ou inativo no cadastro do Parciais. Fale com o gerente.' };
    if (r && r.Ativo === 'NAO') return { erro: 'Acesso bloqueado. Fale com o gerente.' };
    const cands = r ? luCandidatos_(r) : [];
    if (!cands.length) return { erro: 'PRIMEIRO_ACESSO', msg: 'Primeiro acesso: toque em "Primeiro acesso / esqueci" para criar ' + (p.tipo === 'pin' ? 'seu PIN.' : 'sua senha.'), tipo: p.tipo, codigo: p.codigo };
    const ag = luAgora_();
    if (r.BloqueadoAte && r.BloqueadoAte > ag) return { erro: 'Muitas tentativas erradas. Tente de novo às ' + r.BloqueadoAte.slice(11, 16) + ' ou peça ao gerente uma senha nova.' };
    const ok = cands.filter(function (h) { return luConfere_(h, senha); })[0];
    if (!ok) {
      r.Erros = String((+r.Erros || 0) + 1);
      if (+r.Erros >= LU_MAX_ERROS) { r.BloqueadoAte = Utilities.formatDate(new Date(Date.now() + LU_BLOQUEIO_MIN * 60000), 'America/Recife', 'yyyy-MM-dd HH:mm:ss'); r.Erros = '0'; }
      luGravar_('LoginSenhas', r);
      return { erro: r.BloqueadoAte > ag ? 'Muitas tentativas erradas. Bloqueado por ' + LU_BLOQUEIO_MIN + ' minutos.' : 'Código ou senha incorretos.' };
    }
    if (ok.alg !== 'C' || r.Extra) { r.Alg = 'C'; r.Sal = Utilities.getUuid().replace(/-/g, '').slice(0, 16); r.Hash = luB64_(r.Sal + '|' + senha); r.Extra = ''; }
    r.Erros = '0'; r.BloqueadoAte = ''; r.Nome = p.nome; r.Posto = p.posto;
    luGravar_('LoginSenhas', r);
    const tok = luCriarSessao_(p, app, b.aparelho);
    return { ok: true, tok: tok, pessoa: p, trocar: r.TrocarSenha === 'SIM', apelido: apelido ? p.codigo : '' };
  });
}
function luDestinoCodigo_(p) {
  if (p.admin) return 'apoio.escada@pichilau.com.br';
  const c = luCfgs_()[p.posto] || {}, e = c.emailCodigos || {};
  return String(e[p.tipo] || e.senha || c.gerenteEmail || 'apoio.escada@pichilau.com.br').split(/[;,\s]+/).filter(function (x) { return /@/.test(x); })[0] || 'apoio.escada@pichilau.com.br';
}
function luPedirCodigo_(b) {
  const r0 = luLinhaSenha_(b.codigo, true), codigo = r0 ? r0.Codigo : String(b.codigo || '').trim().toLowerCase();
  const p = luPessoa_(codigo);
  if (!p) return { erro: 'Código não encontrado ou inativo no cadastro do Parciais. Fale com o gerente.' };
  const c = CacheService.getScriptCache();
  if (c.get('lucw_' + p.codigo)) return { erro: 'Já enviei um código há pouco. Espere 1 minuto.' };
  const cod = String(Math.floor(100000 + Math.random() * 900000)), para = luDestinoCodigo_(p);
  c.put('luc_' + p.codigo, JSON.stringify({ h: luB64_('cod|' + cod), t: 0 }), 15 * 60); c.put('lucw_' + p.codigo, '1', 60);
  MailApp.sendEmail({ to: para, subject: 'Código de acesso de ' + p.nome + ' (' + p.codigo + '): ' + cod,
    htmlBody: '<p>Código para criar ou trocar ' + (p.tipo === 'pin' ? 'o PIN' : 'a senha') + ' de <b>' + p.nome + '</b> (código ' + p.codigo + ') nos apps do posto:</p><p style="font-size:28px;font-weight:bold;letter-spacing:4px">' + cod + '</p><p>Vale 15 minutos. Entregue só para a própria pessoa. Se ninguém pediu, ignore.</p>' });
  return { ok: true, msg: 'Código enviado para ' + luMascara_(para) + ' (vale 15 minutos). Peça o código a quem recebe esse e-mail.', tipo: p.tipo, codigo: p.codigo };
}
function luRedefinir_(b, app) {
  const r0 = luLinhaSenha_(b.codigo, true), codigo = r0 ? r0.Codigo : String(b.codigo || '').trim().toLowerCase();
  const p = luPessoa_(codigo); if (!p) return { erro: 'Código não encontrado.' };
  const c = CacheService.getScriptCache(), k = 'luc_' + p.codigo; let j = null; try { j = JSON.parse(c.get(k) || 'null'); } catch (e) { }
  if (!j) return { erro: 'Código vencido ou não pedido. Peça outro.' };
  if (luB64_('cod|' + String(b.cod || '').replace(/\D/g, '')) !== j.h) { j.t++; if (j.t >= 5) c.remove(k); else c.put(k, JSON.stringify(j), 15 * 60); return { erro: j.t >= 5 ? 'Muitas tentativas. Peça outro código.' : 'Código incorreto.' }; }
  const regra = luRegraSenha_(p.tipo, b.nova); if (regra) return { erro: regra };
  c.remove(k);
  return luTrava_(function () {
    const r = luLinhaSenha_(p.codigo, false) || { Codigo: p.codigo, Ativo: 'SIM', Apelidos: '' };
    r.Nome = p.nome; r.Posto = p.posto; luDefinirHash_(r, b.nova, false); luGravar_('LoginSenhas', r);
    luApagarSessoes_(function (s) { return s.Codigo.toLowerCase() === p.codigo.toLowerCase(); });
    return { ok: true, tok: luCriarSessao_(p, app, b.aparelho), pessoa: p, trocar: false };
  });
}
function luTrocar_(p, b) {
  const regra = luRegraSenha_(p.tipo, b.nova); if (regra) return { erro: regra };
  return luTrava_(function () {
    const r = luLinhaSenha_(p.codigo, false);
    if (!r) return { erro: 'Cadastro de senha não encontrado.' };
    if (r.TrocarSenha !== 'SIM' && !luCandidatos_(r).some(function (h) { return luConfere_(h, b.atual); })) return { erro: 'Senha atual incorreta.' };
    luDefinirHash_(r, b.nova, false); luGravar_('LoginSenhas', r);
    luApagarSessoes_(function (s) { return s.Codigo.toLowerCase() === p.codigo.toLowerCase() && s.Token !== b.tok; });
    return { ok: true };
  });
}
/** Gerente (do posto) ou admin define uma senha/PIN provisório; a pessoa troca no próximo acesso. */
function luDefinir_(eu, b) {
  if (!(eu.admin || eu.papel === 'gerente' || eu.perfis.comanda === 'GERENTE')) return { erro: 'Só o gerente ou o administrador pode fazer isso.' };
  const p = luPessoa_(b.codigo); if (!p) return { erro: 'Código não encontrado ou inativo.' };
  if (!eu.admin && (p.admin || p.posto !== eu.posto)) return { erro: 'Esse colaborador é de outro posto.' };
  if (b.bloquear !== undefined) return luTrava_(function () { const r = luLinhaSenha_(p.codigo, false) || { Codigo: p.codigo, Nome: p.nome, Posto: p.posto }; r.Ativo = b.bloquear ? 'NAO' : 'SIM'; luGravar_('LoginSenhas', r); if (b.bloquear) luApagarSessoes_(function (s) { return s.Codigo === p.codigo; }); return { ok: true }; });
  const regra = luRegraSenha_(p.tipo, b.nova); if (regra) return { erro: regra };
  return luTrava_(function () {
    const r = luLinhaSenha_(p.codigo, false) || { Codigo: p.codigo, Ativo: 'SIM', Apelidos: '' };
    r.Nome = p.nome; r.Posto = p.posto; luDefinirHash_(r, b.nova, true); luGravar_('LoginSenhas', r);
    luApagarSessoes_(function (s) { return s.Codigo === p.codigo; });
    return { ok: true, msg: (p.tipo === 'pin' ? 'PIN' : 'Senha') + ' provisório definido para ' + p.nome + '. Ele troca no próximo acesso.' };
  });
}
/** Lista de quem tem senha, quem falta fazer o primeiro acesso e quem está bloqueado (gerente/admin). */
function luSituacao_(eu, b) {
  if (!(eu.admin || eu.papel === 'gerente' || eu.perfis.comanda === 'GERENTE')) return { erro: 'Só o gerente ou o administrador.' };
  const posto = eu.admin ? String(b.posto || '') : eu.posto, senhas = {};
  luLer_('LoginSenhas').forEach(function (r) { senhas[r.Codigo.toLowerCase()] = r; });
  const cfg = luCfgs_()[posto] || { colaboradores: [] }, l = [];
  const add = function (cod, nome) { const p = luPessoa_(cod); if (!p) return; const r = senhas[String(cod).toLowerCase()]; l.push({ codigo: p.codigo, nome: nome || p.nome, funcao: p.funcao, tipo: p.tipo, temSenha: !!(r && (r.Hash || r.Extra)), provisoria: !!(r && r.TrocarSenha === 'SIM'), bloqueado: !!(r && r.Ativo === 'NAO') }); };
  cfg.colaboradores.filter(function (k) { return k.ativo && k.cod; }).forEach(function (k) { add(k.cod, k.nome); });
  luUsuariosParciais_().filter(function (u) { return u.ativo && u.codigo && u.posto === posto && !l.some(function (x) { return x.codigo === u.codigo; }); }).forEach(function (u) { add(u.codigo, u.nome); });
  return { ok: true, lista: l };
}
