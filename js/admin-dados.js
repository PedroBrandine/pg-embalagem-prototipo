/* Dados do admin do catálogo (R3, parte A). Sem servidor: tudo fica em PG.Estado, chave 'admin-catalogo'.
   Espelha catalogo.publicar_produto de 04-banco/schema_v2.sql: toda edição vai para o RASCUNHO do produto; a loja só lê o PUBLICADO.

   AO CARREGAR (depois de dados.js, antes de qualquer tela usar PG.regras):
   - lê o estado gravado e aplica o PUBLICADO sobre PG.catalogo.produtos, PG.vitrine, PG.categorias, feriados e horários de corte,
     sempre no mesmo objeto/array (nada é substituído, só reescrito por dentro);
   - se o hash tem previa=1, aplica o RASCUNHO, mostra a faixa de pré-visualização e recarrega ao sair dela;
   - sem nada gravado, a loja fica idêntica à de antes (os 19 produtos publicados, rascunho igual ao publicado).
   PG.seed e js/dados-seed.js ficam intactos (testes.html testa o seed puro).

   MODELO DO PRODUTO NO ADMIN (o que obter/salvarRascunho/novo trocam; vale para produto online e sob orçamento)
     { slug, codigo, nome, categoria, resumo, medida, tipo, uso:[], caracteristicas:[], palavras_chave:[],
       seo_titulo, seo_descricao, destaque, combina:[slug], especificacoes:[[rótulo, valor]],
       fotos:[{ arquivo, alt }],        // arquivo: nome da biblioteca (img/fotos/<nome>-960.jpg) ou dataURL JPEG enviada
       compra:'online'|'orcamento', minimo_personalizado, minimo_liso, unidade, unidade_plural,
       ilustracao, ilustracao_alt, ilustracao_w, ilustracao_h, ilustracoes_pecas,
       motor: null | {
         qtd_livre, qtd_min, qtd_max, qtd_multiplo,
         faixas:[25,50,100],            // colunas da grade de preços (só do admin; o motor deriva das chaves de precos)
         partes:[{ codigo, nome, ordem, atributos:[{ chave, rotulo, ordem, papel:'estrutural'|'adicional',
                                                     opcoes:[{ codigo, rotulo, rotulo_curto?, ordem, padrao, prazo_extra_du }] }],
                   variantes:[{ sku, opcoes:[códigos estruturais], precos:{ '25': 300 }, ativa?: false }] }],
         ajustes:[{ opcao, tipo:'percentual'|'por_unidade', valor }],      // 'fixo' NÃO existe no motor (ver validar)
         incompativeis:[{ a, b, motivo }], pacotes:[{ codigo, nome, ordem, quantidade_padrao, opcoes:[] }],
         regras_quantidade:[{ opcao, minimo, maximo, motivo }],
         logistica:{ sku: gramas }, superficies:{ sku: [[chave, rótulo, largura_mm, altura_mm]] },
         gabaritos:[{ sku, formato, orientacao, escopo, url_externa }], servicos:[{ codigo, preco, prazo_dias, nivel }],
         producao:{ tipos:[{ fila, linha, prioridade }], prazos:[{ fila, de, ate|null, dias_uteis, taxa }] }
       } }
   variante.ativa === false: a combinação existe só no rascunho; o publicado não a leva para o motor.
   Com compra 'orcamento' o motor (se houver) é guardado mas não é publicado.

   API EM PG.Admin: ver o relatório .orquestracao/log/R3-A.md (assinaturas) e a seção "API" no fim deste arquivo.
   Convenção: operações que podem falhar por regra devolvem { ok:false, erro:'texto', codigo, erros?:[{campo,mensagem}] }
   em vez de lançar exceção. Perfil Equipe: não altera preços, não publica, não arquiva, não grava a loja. */
window.PG = window.PG || {};
(function () {
  'use strict';
  if (!PG.catalogo || !PG.vitrine || !PG.Estado) return;
  var cat = PG.catalogo;
  var CHAVE = 'admin-catalogo', CHAVE_PERFIL = 'admin-perfil';
  var LIMITE_HISTORICO = 50, LIMITE_FOTOS_ENVIADAS = 8, LIMITE_DESTAQUES = 8, LIMITE_ESTADO = 4500000;
  var MSG_SEM_ESPACO = 'O navegador ficou sem espaço para fotos. Use fotos da biblioteca ou remova alguma.';
  var ROTULO_PERFIL = { dono: 'Dono', equipe: 'Equipe' };

  // ---------------------------------------------------------------- utilitários
  function clone(x) { return x === undefined ? undefined : JSON.parse(JSON.stringify(x)); }
  function estavel(x) {
    if (Array.isArray(x)) return x.map(estavel);
    if (x && typeof x === 'object') { var o = {}; Object.keys(x).sort().forEach(function (k) { if (x[k] !== undefined) o[k] = estavel(x[k]); }); return o; }
    return x;
  }
  function iguais(a, b) { return JSON.stringify(estavel(a)) === JSON.stringify(estavel(b)); }
  function agora() { return new Date().toISOString(); }
  function ehNum(v) { return typeof v === 'number' && isFinite(v); }
  function vazio(s) { return s == null || String(s).trim() === ''; }
  function slugificar(t) {
    return String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
      .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/, '');
  }
  function falha(erro, codigo, erros) { var r = { ok: false, erro: erro, codigo: codigo || 'invalido' }; if (erros) r.erros = erros; return r; }
  function nomeFila(codigo) {
    var f = (cat.filas || []).filter(function (x) { return x.codigo === codigo; })[0];
    return f ? f.nome : codigo;
  }

  // ---------------------------------------------------------------- foto: nomes da biblioteca e fotos enviadas (dataURL)
  var fotoOrig = PG.foto, srcsetOrig = PG.fotoSrcset;
  if (typeof fotoOrig === 'function') {
    PG.foto = function (nome, largura) { return /^data:/.test(nome) ? nome : fotoOrig(nome, largura); };
    PG.fotoSrcset = function (nome) { return /^data:/.test(nome) ? '' : srcsetOrig(nome); };
  }
  var BIBLIOTECA = (function () {
    var itens = [];
    function add(grupo, nomes) { nomes.forEach(function (n) { itens.push({ nome: n, grupo: grupo, miniatura: 'img/fotos/' + n + '-480.jpg' }); }); }
    add('Embalagens', ['caixa-correios', 'caixa-correios-2', 'caixa-correios-3', 'caixa-correios-4', 'caixa-tampa', 'caixa-tampa-2', 'caixa-tampa-3',
      'caixa-doces', 'caixa-doces-2', 'caixa-delivery', 'caixa-delivery-2', 'cinta-embalagem', 'cinta-embalagem-2']);
    add('Rótulos', ['rotulo-potes', 'rotulo-potes-2', 'rotulo-garrafas', 'rotulo-garrafas-2', 'rotulo-cosmeticos', 'rotulo-cosmeticos-2']);
    add('Etiquetas e tags', ['tag-roupas', 'tag-roupas-2', 'etiqueta-adesiva', 'etiqueta-adesiva-2', 'tag-preco', 'tag-preco-2']);
    add('Impressos', ['flyer-frente', 'flyer-frente-2', 'flyer-frente-verso', 'flyer-frente-verso-2', 'folder', 'folder-2', 'cardapio', 'cardapio-2',
      'marcador', 'marcador-2', 'cartaz', 'cartaz-2']);
    add('Papelaria', ['envelope', 'envelope-2', 'pasta-bolsa', 'pasta-bolsa-2']);
    add('Categorias', ['cat-embalagens', 'cat-rotulos', 'cat-etiquetas', 'cat-impressos', 'cat-papelaria']);
    add('Segmentos', ['uso-ecommerce', 'uso-alimentos', 'uso-industria', 'uso-presentes']);
    add('Home e passos', ['hero-caixas', 'hero-presente', 'hero-impressos', 'passo-configure', 'passo-arte', 'passo-receba']);
    return itens;
  })();

  // ---------------------------------------------------------------- fotografia do catálogo original (antes de qualquer overlay)
  var BASE = {
    produtos: clone(cat.produtos), vitrine: clone(PG.vitrine), categorias: clone(PG.categorias),
    tipos: clone(cat.tipos_producao || []), prazos: clone(cat.prazos_producao || []), feriados: clone(cat.feriados || []),
    filas: clone(cat.filas || []), versao: cat.catalogo_versao || 1
  };

  function uniaoFaixas(partes) {
    var m = {};
    (partes || []).forEach(function (pt) { (pt.variantes || []).forEach(function (v) { Object.keys(v.precos || {}).forEach(function (q) { m[q] = true; }); }); });
    return Object.keys(m).map(Number).sort(function (a, b) { return a - b; });
  }
  function altPadrao(nome, i, n) { return nome + (n > 1 ? ', foto ' + (i + 1) + ' de ' + n : ''); }

  // motor do admin a partir de um produto do motor (PG.catalogo.produtos[i])
  function deOnline(p) {
    var ed = p.editorial || {};
    var nomes = p.fotos || ed.fotos || [];
    var partes = clone(p.partes);
    return {
      slug: p.slug, codigo: p.codigo, nome: p.nome, categoria: p.categoria || ed.categoria, resumo: ed.resumo || p.descricao_curta || '',
      medida: ed.medida || '', tipo: ed.tipo || '', uso: clone(ed.uso || []),
      caracteristicas: clone(p.caracteristicas || ed.caracteristicas || []), palavras_chave: clone(ed.palavras_chave || []),
      seo_titulo: ed.seo_titulo || '', seo_descricao: ed.seo_descricao || '',
      fotos: nomes.map(function (n, i) { return { arquivo: n, alt: altPadrao(p.nome, i, nomes.length) }; }),
      destaque: !!(p.destaque || ed.destaque), combina: clone(ed.combina || []), especificacoes: clone(ed.especificacoes || []),
      ilustracao: ed.ilustracao || '', ilustracao_alt: ed.ilustracao_alt || '', ilustracao_w: ed.ilustracao_w || 480, ilustracao_h: ed.ilustracao_h || 360,
      ilustracoes_pecas: clone(ed.ilustracoes_pecas || null),
      compra: 'online', minimo_personalizado: null, minimo_liso: null, unidade: 'unidade', unidade_plural: 'un.',
      motor: {
        qtd_livre: !!p.qtd_livre, qtd_min: p.qtd_min, qtd_max: p.qtd_max, qtd_multiplo: p.qtd_multiplo,
        faixas: uniaoFaixas(partes), partes: partes,
        ajustes: clone(p.ajustes || []), incompativeis: clone(p.incompativeis || []), pacotes: clone(p.pacotes || []),
        regras_quantidade: clone(p.regras_quantidade || []), logistica: clone(p.logistica || {}), superficies: clone(p.superficies || {}),
        gabaritos: clone(p.gabaritos || []), servicos: clone(p.servicos || []),
        producao: {
          tipos: BASE.tipos.filter(function (t) { return t.produto === p.codigo; }).map(function (t) { return { fila: t.fila, linha: t.linha, prioridade: t.prioridade }; }),
          prazos: BASE.prazos.filter(function (x) { return x.produto === p.codigo; }).map(function (x) { return { fila: x.fila, de: x.de, ate: x.ate, dias_uteis: x.dias_uteis, taxa: x.taxa }; })
        }
      }
    };
  }
  function deVitrine(v) {
    var nomes = v.fotos && v.fotos.length ? v.fotos : (v.foto ? [v.foto] : []);
    return {
      slug: v.slug, codigo: v.codigo, nome: v.nome, categoria: v.categoria, resumo: v.resumo || '', medida: v.medida || '', tipo: v.tipo || '',
      uso: clone(v.uso || []), caracteristicas: clone(v.caracteristicas || []), palavras_chave: clone(v.palavras_chave || []),
      seo_titulo: v.seo_titulo || '', seo_descricao: v.seo_descricao || '',
      fotos: nomes.map(function (n, i) { return { arquivo: n, alt: altPadrao(v.nome, i, nomes.length) }; }),
      destaque: !!v.destaque, combina: [], especificacoes: [],
      ilustracao: v.ilustracao || '', ilustracao_alt: v.ilustracao_alt || '', ilustracao_w: v.ilustracao_w || 480, ilustracao_h: v.ilustracao_h || 360,
      ilustracoes_pecas: null,
      compra: 'orcamento', minimo_personalizado: v.minimo_personalizado == null ? null : v.minimo_personalizado,
      minimo_liso: v.minimo_liso == null ? null : v.minimo_liso, unidade: v.unidade || 'unidade', unidade_plural: v.unidade_plural || 'un.',
      motor: null
    };
  }

  var ORIGINAIS = {}, ORDEM_BASE = [];
  BASE.produtos.forEach(function (p) { ORIGINAIS[p.slug] = deOnline(p); ORDEM_BASE.push(p.slug); });
  BASE.vitrine.forEach(function (v) { ORIGINAIS[v.slug] = deVitrine(v); ORDEM_BASE.push(v.slug); });

  // ---------------------------------------------------------------- do admin para o formato da loja
  function ativas(partes) {
    return clone(partes).map(function (pt) {
      pt.variantes = (pt.variantes || []).filter(function (v) { return v.ativa !== false; }).map(function (v) { delete v.ativa; return v; });
      return pt;
    });
  }
  function precoEntradaDe(partes) {
    try {
      var qs = null;
      partes.forEach(function (pt) {
        var d = {};
        pt.variantes.forEach(function (v) { Object.keys(v.precos).forEach(function (q) { d[q] = true; }); });
        var l = Object.keys(d).map(Number);
        qs = qs == null ? l : qs.filter(function (q) { return l.indexOf(q) >= 0; });
      });
      var q = Math.min.apply(null, qs);
      if (!isFinite(q)) return { preco_entrada: null, quantidade_minima: null };
      var total = partes.reduce(function (s, pt) {
        return s + Math.min.apply(null, pt.variantes.filter(function (v) { return v.precos[q] != null; }).map(function (v) { return Math.round(v.precos[q] * 100); }));
      }, 0);
      return { preco_entrada: isFinite(total) ? Math.round(total) / 100 : null, quantidade_minima: q };
    } catch (e) { return { preco_entrada: null, quantidade_minima: null }; }
  }
  function nomesFotos(a) { return a.fotos.map(function (f) { return f.arquivo; }).filter(Boolean); }

  function montarOnline(a) {
    var m = a.motor, nomes = nomesFotos(a), partes = ativas(m.partes), skus = {};
    partes.forEach(function (pt) { pt.variantes.forEach(function (v) { skus[v.sku] = true; }); });
    var entrada = precoEntradaDe(partes);
    var ed = {
      nome: a.nome, uso: clone(a.uso), tipo: a.tipo, compra: 'online', medida: a.medida, resumo: a.resumo,
      ilustracao: a.ilustracao, ilustracao_alt: a.ilustracao_alt, ilustracao_w: a.ilustracao_w, ilustracao_h: a.ilustracao_h,
      seo_titulo: a.seo_titulo, seo_descricao: a.seo_descricao, especificacoes: clone(a.especificacoes), palavras_chave: clone(a.palavras_chave),
      combina: clone(a.combina), categoria: a.categoria, foto: nomes[0] || '', fotos: nomes, destaque: !!a.destaque, caracteristicas: clone(a.caracteristicas),
      preco_entrada: entrada.preco_entrada, quantidade_minima: entrada.quantidade_minima
    };
    if (a.ilustracoes_pecas) ed.ilustracoes_pecas = clone(a.ilustracoes_pecas);
    var p = {
      codigo: a.codigo, slug: a.slug, nome: a.nome, descricao_curta: a.resumo, categoria: a.categoria,
      qtd_livre: !!m.qtd_livre, qtd_min: m.qtd_livre ? m.qtd_min : null, qtd_max: m.qtd_livre ? m.qtd_max : null, qtd_multiplo: m.qtd_livre ? m.qtd_multiplo : null,
      partes: partes, ajustes: clone(m.ajustes), incompativeis: clone(m.incompativeis), pacotes: clone(m.pacotes), regras_quantidade: clone(m.regras_quantidade),
      logistica: clone(m.logistica), superficies: clone(m.superficies),
      gabaritos: clone(m.gabaritos).filter(function (g) { return skus[g.sku]; }),
      servicos: clone(m.servicos), editorial: ed,
      foto: nomes[0] || '', fotos: nomes, destaque: !!a.destaque, caracteristicas: clone(a.caracteristicas)
    };
    return p;
  }
  function montarVitrine(a) {
    var nomes = nomesFotos(a);
    return {
      codigo: a.codigo, slug: a.slug, nome: a.nome, uso: clone(a.uso), tipo: a.tipo, compra: 'orcamento', medida: a.medida, resumo: a.resumo,
      minimo_liso: a.minimo_liso == null ? null : a.minimo_liso, minimo_personalizado: a.minimo_personalizado, unidade: a.unidade || 'unidade', unidade_plural: a.unidade_plural || 'un.',
      palavras_chave: clone(a.palavras_chave),
      ilustracao: a.ilustracao, ilustracao_alt: a.ilustracao_alt, ilustracao_w: a.ilustracao_w || 480, ilustracao_h: a.ilustracao_h || 360,
      seo_titulo: a.seo_titulo, seo_descricao: a.seo_descricao,
      categoria: a.categoria, foto: nomes[0] || '', fotos: nomes, destaque: !!a.destaque, caracteristicas: clone(a.caracteristicas)
    };
  }
  function tiposDe(a) { return (a.motor.producao.tipos || []).map(function (t) { return { produto: a.codigo, fila: t.fila, linha: t.linha, prioridade: t.prioridade }; }); }
  function prazosDe(a) {
    return (a.motor.producao.prazos || []).map(function (x) { return { produto: a.codigo, fila: x.fila, de: x.de, ate: x.ate == null ? null : x.ate, dias_uteis: x.dias_uteis, taxa: x.taxa }; });
  }
  function ehOnline(a) { return !!a && a.compra === 'online' && !!a.motor; }

  // ---------------------------------------------------------------- estado gravado
  var EST = null;
  function padrao() { return { v: 1, catalogo_versao: BASE.versao, extras: [], produtos: {}, historico: {}, loja: null }; }
  function carregar() {
    var e = PG.Estado.ler(CHAVE, null);
    EST = (e && e.v === 1 && e.produtos && typeof e.produtos === 'object') ? e : padrao();
    if (!Array.isArray(EST.extras)) EST.extras = [];
    if (!EST.historico) EST.historico = {};
  }
  function gravar() {
    var txt = JSON.stringify(EST);
    if (txt.length > LIMITE_ESTADO) return false;
    var antes = PG.Estado.persistente;
    PG.Estado.gravar(CHAVE, EST);
    return !(antes && !PG.Estado.persistente);
  }
  // Roda uma alteração com desfazer automático: se a regra recusar ou se o armazenamento encher, o estado volta como estava.
  function transacao(fn) {
    var bak = JSON.stringify(EST), r;
    try { r = fn(); } catch (e) { EST = JSON.parse(bak); throw e; }
    if (r && r.ok === false) { EST = JSON.parse(bak); return r; }
    if (!gravar()) { EST = JSON.parse(bak); try { PG.Estado.gravar(CHAVE, EST); } catch (e2) { /* segue */ } return falha(MSG_SEM_ESPACO, 'sem_espaco'); }
    reaplicar();
    return r;
  }
  function ids() { return ORDEM_BASE.concat(EST.extras); }
  function regLeitura(id) {
    var r = EST.produtos[id];
    if (r) return r;
    var o = ORIGINAIS[id];
    return o ? { publicado: o, rascunho: o, arquivado: false, atualizado_em: null, atualizado_por: null, em_revisao: null } : null;
  }
  function regEscrita(id) {
    var r = EST.produtos[id];
    if (!r) {
      var o = ORIGINAIS[id];
      if (!o) return null;
      r = EST.produtos[id] = { publicado: clone(o), rascunho: clone(o), arquivado: false, atualizado_em: null, atualizado_por: null, em_revisao: null };
    }
    return r;
  }
  function achar(slug) {
    if (slug == null) return null;
    var lista = ids(), i;
    for (i = 0; i < lista.length; i++) { var r = regLeitura(lista[i]); if (r.rascunho && r.rascunho.slug === slug) return lista[i]; }
    for (i = 0; i < lista.length; i++) { var q = regLeitura(lista[i]); if (q.publicado && q.publicado.slug === slug) return lista[i]; }
    return null;
  }
  function slugsEmUso(exceto) {
    var m = {};
    ids().forEach(function (id) {
      if (id === exceto) return;
      var r = regLeitura(id);
      if (r.rascunho) m[r.rascunho.slug] = id;
      if (r.publicado) m[r.publicado.slug] = id;
    });
    return m;
  }
  function codigosEmUso() {
    var m = {};
    ids().forEach(function (id) { var r = regLeitura(id); if (r.rascunho) m[r.rascunho.codigo] = true; if (r.publicado) m[r.publicado.codigo] = true; });
    return m;
  }
  function skusEmUso(excetoId) {
    var m = {};
    ids().forEach(function (id) {
      if (id === excetoId) return;
      var r = regLeitura(id);
      [r.publicado, r.rascunho].forEach(function (a) {
        if (ehOnline(a)) a.motor.partes.forEach(function (pt) { (pt.variantes || []).forEach(function (v) { m[v.sku] = id; }); });
      });
    });
    return m;
  }
  function statusDe(r) {
    if (r.arquivado) return 'arquivado';
    if (!r.publicado) return 'rascunho';
    return iguais(r.publicado, r.rascunho) ? 'publicado' : 'alterado';
  }

  // ---------------------------------------------------------------- perfil e autoria
  function perfil() { var p = PG.Estado.ler(CHAVE_PERFIL, null); return p === 'dono' || p === 'equipe' ? p : null; }
  function definirPerfil(p) {
    if (p !== 'dono' && p !== 'equipe') return false;
    PG.Estado.gravar(CHAVE_PERFIL, p);
    return true;
  }
  function autorDe(autor) { return autor ? String(autor) : (ROTULO_PERFIL[perfil()] || 'Sistema'); }
  function soDono() { return perfil() === 'dono' ? null : falha('Só o perfil Dono pode fazer isto.', 'sem_permissao'); }

  function hist(id, texto, autor) {
    var l = EST.historico[id] = EST.historico[id] || [];
    var quem = autorDe(autor);
    if (texto === 'rascunho salvo' && l.length && l[0].o_que === texto && l[0].quem === quem && Date.now() - Date.parse(l[0].quando) < 60000) { l[0].quando = agora(); return; }
    l.unshift({ quando: agora(), quem: quem, o_que: texto });
    if (l.length > LIMITE_HISTORICO) l.length = LIMITE_HISTORICO;
  }

  // ---------------------------------------------------------------- aplicar o catálogo gravado sobre a loja (no mesmo objeto)
  var MODO_PREVIA = /[?&]previa=1(?:&|$)/.test(location.hash);
  var motorAdmin = null;
  var rotuloAtual = null;

  function substituir(alvo, novos) { alvo.length = 0; novos.forEach(function (x) { alvo.push(x); }); }
  function destaquesEfetivos() {
    if (EST.loja && Array.isArray(EST.loja.destaques)) return EST.loja.destaques.slice();
    var l = [];
    ids().forEach(function (id) { var r = regLeitura(id); if (!r.arquivado && r.publicado && r.publicado.destaque) l.push(r.publicado.slug); });
    return l;
  }
  function ordenarDestaques(lista, ordem) {
    var pos = [], itens = [];
    lista.forEach(function (x, i) { if (ordem.indexOf(x.slug) >= 0) { pos.push(i); itens.push(x); } });
    itens.sort(function (a, b) { return ordem.indexOf(a.slug) - ordem.indexOf(b.slug); });
    pos.forEach(function (i, k) { lista[i] = itens[k]; });
  }
  function estruturaMinima(p) {
    return p && Array.isArray(p.partes) && p.partes.length && p.partes.every(function (pt) {
      return Array.isArray(pt.atributos) && Array.isArray(pt.variantes) && pt.variantes.length && pt.atributos.every(function (a) { return Array.isArray(a.opcoes) && a.opcoes.length; });
    });
  }

  function aplicar(qual) {
    var online = [], vit = [], tipos = [], prazos = [], gerenciados = {};
    BASE.produtos.forEach(function (p) { gerenciados[p.codigo] = true; });
    var ordemDest = destaquesEfetivos(), usarLoja = !!(EST.loja && Array.isArray(EST.loja.destaques));
    ids().forEach(function (id) {
      var r = regLeitura(id);
      [r.publicado, r.rascunho].forEach(function (a) { if (a && a.codigo) gerenciados[a.codigo] = true; });
      if (r.arquivado) return;
      var a = qual === 'rascunho' ? r.rascunho : r.publicado;
      if (!a) return;
      var dest = usarLoja ? ordemDest.indexOf(a.slug) >= 0 : !!a.destaque;
      if (ehOnline(a)) {
        var p;
        try { p = montarOnline(a); } catch (e) { return; }
        if (!estruturaMinima(p)) return;   // um produto quebrado nunca derruba a loja
        p.destaque = p.editorial.destaque = dest;
        online.push(p);
        tipos = tipos.concat(tiposDe(a)); prazos = prazos.concat(prazosDe(a));
      } else {
        var v = montarVitrine(a); v.destaque = dest; vit.push(v);
      }
    });
    if (usarLoja) { ordenarDestaques(online, ordemDest); ordenarDestaques(vit, ordemDest); }
    substituir(cat.produtos, online);
    substituir(PG.vitrine, vit);
    cat.tipos_producao = cat.tipos_producao || [];
    substituir(cat.tipos_producao, BASE.tipos.filter(function (t) { return !gerenciados[t.produto]; }).concat(tipos));
    cat.prazos_producao = cat.prazos_producao || [];
    substituir(cat.prazos_producao, BASE.prazos.filter(function (t) { return !gerenciados[t.produto]; }).concat(prazos));
    cat.catalogo_versao = EST.catalogo_versao;

    // loja: categorias, feriados e horário de corte
    var lj = EST.loja;
    var cats = lj && Array.isArray(lj.categorias)
      ? lj.categorias.slice().sort(function (x, y) { return x.ordem - y.ordem; }).filter(function (c) { return c.visivel !== false; })
          .map(function (c) { return { slug: c.slug, nome: c.nome, resumo: c.resumo || '', foto: c.foto || '' }; })
      : clone(BASE.categorias);
    substituir(PG.categorias, cats);
    cat.feriados = cat.feriados || [];
    substituir(cat.feriados, lj && Array.isArray(lj.feriados) ? clone(lj.feriados) : clone(BASE.feriados));
    (cat.filas || []).forEach(function (f) {
      var base = BASE.filas.filter(function (x) { return x.codigo === f.codigo; })[0];
      f.corte_arte = lj && lj.corte && lj.corte[f.codigo] ? lj.corte[f.codigo] : (base ? base.corte_arte : f.corte_arte);
    });
    PG.lojaConfig = lojaEfetiva();
    motorAdmin = null;   // o motor é recriado com o catálogo novo na próxima vez que alguma tela o pedir
  }
  function reaplicar() { aplicar(MODO_PREVIA ? 'rascunho' : 'publicado'); }

  // o getter de PG.regras de dados.js guarda o motor numa variável que não dá para zerar; este tem o mesmo contrato e zera ao republicar
  Object.defineProperty(PG, 'regras', {
    configurable: true,
    get: function () {
      if (!motorAdmin && PG.Regras) motorAdmin = PG.Regras.criar(cat);
      return motorAdmin;
    }
  });

  // ---------------------------------------------------------------- loja: categorias, destaques, banner, feriados, corte
  function lojaEfetiva() {
    var lj = EST.loja || {};
    var contagem = {};
    ids().forEach(function (id) { var r = regLeitura(id); if (r.arquivado) return; var a = r.rascunho || r.publicado; if (a) contagem[a.categoria] = (contagem[a.categoria] || 0) + 1; });
    var cats = (Array.isArray(lj.categorias) ? clone(lj.categorias) : BASE.categorias.map(function (c, i) {
      return { slug: c.slug, nome: c.nome, resumo: c.resumo || '', foto: c.foto || '', ordem: i + 1, visivel: true };
    })).sort(function (a, b) { return a.ordem - b.ordem; });
    cats.forEach(function (c) { c.produtos = contagem[c.slug] || 0; });
    var corte = {};
    (cat.filas || []).forEach(function (f) {
      var base = BASE.filas.filter(function (x) { return x.codigo === f.codigo; })[0];
      corte[f.codigo] = lj.corte && lj.corte[f.codigo] ? lj.corte[f.codigo] : (base ? base.corte_arte : f.corte_arte);
    });
    return {
      categorias: cats,
      destaques: destaquesEfetivos(),
      banner: clone(lj.banner || { foto: 'hero-caixas', titulo: 'Caixas com a sua marca' }),
      feriados: clone(Array.isArray(lj.feriados) ? lj.feriados : BASE.feriados),
      corte: corte,
      filas: (cat.filas || []).map(function (f) { return { codigo: f.codigo, nome: f.nome }; }),
      limite_destaques: LIMITE_DESTAQUES
    };
  }

  // ---------------------------------------------------------------- normalização do produto vindo do editor
  function motorVazio(slug) {
    var base = (String(slug || 'NOVO').toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'NOVO');
    return {
      qtd_livre: false, qtd_min: null, qtd_max: null, qtd_multiplo: null, faixas: [25, 50, 100],
      partes: [{ codigo: 'principal', nome: 'Produto', ordem: 1, atributos: [], variantes: [{ sku: base + '-1', opcoes: [], precos: {} }] }],
      ajustes: [], incompativeis: [], pacotes: [], regras_quantidade: [], logistica: {}, superficies: {}, gabaritos: [], servicos: [],
      producao: {
        tipos: [{ fila: 'economico', linha: 'padrao', prioridade: 0 }, { fila: 'relampago', linha: 'padrao', prioridade: 0 }],
        prazos: [
          { fila: 'economico', de: 1, ate: null, dias_uteis: 6, taxa: 36 },
          { fila: 'relampago', de: 1, ate: 100, dias_uteis: 4, taxa: 89 },
          { fila: 'relampago', de: 101, ate: 500, dias_uteis: 4, taxa: 200 }
        ]
      }
    };
  }
  function normalizarMotor(m) {
    m = clone(m) || {};
    ['partes', 'ajustes', 'incompativeis', 'pacotes', 'regras_quantidade', 'gabaritos', 'servicos'].forEach(function (k) { if (!Array.isArray(m[k])) m[k] = []; });
    ['logistica', 'superficies'].forEach(function (k) { if (!m[k] || typeof m[k] !== 'object' || Array.isArray(m[k])) m[k] = {}; });
    m.partes.forEach(function (pt) {
      if (!Array.isArray(pt.atributos)) pt.atributos = [];
      if (!Array.isArray(pt.variantes)) pt.variantes = [];
      pt.atributos.forEach(function (a) { if (!Array.isArray(a.opcoes)) a.opcoes = []; });
      pt.variantes.forEach(function (v) { if (!Array.isArray(v.opcoes)) v.opcoes = []; if (!v.precos || typeof v.precos !== 'object') v.precos = {}; });
    });
    if (!m.producao || typeof m.producao !== 'object') m.producao = { tipos: [], prazos: [] };
    if (!Array.isArray(m.producao.tipos)) m.producao.tipos = [];
    if (!Array.isArray(m.producao.prazos)) m.producao.prazos = [];
    m.qtd_livre = !!m.qtd_livre;
    if (!Array.isArray(m.faixas)) m.faixas = uniaoFaixas(m.partes);
    return m;
  }
  function normalizar(p, ref) {
    var a = clone(p);
    a.slug = String(a.slug == null ? '' : a.slug).trim();
    a.codigo = ref.codigo;
    ['nome', 'resumo', 'medida', 'tipo', 'seo_titulo', 'seo_descricao', 'categoria'].forEach(function (k) { a[k] = a[k] == null ? '' : String(a[k]); });
    ['caracteristicas', 'palavras_chave', 'uso', 'combina', 'especificacoes'].forEach(function (k) { if (!Array.isArray(a[k])) a[k] = []; });
    a.fotos = (Array.isArray(a.fotos) ? a.fotos : []).map(function (f) {
      return typeof f === 'string' ? { arquivo: f, alt: '' } : { arquivo: String(f && f.arquivo || ''), alt: String(f && f.alt || '') };
    });
    a.destaque = !!a.destaque;
    a.compra = a.compra === 'online' ? 'online' : 'orcamento';
    var mp = a.minimo_personalizado;
    a.minimo_personalizado = (mp == null || mp === '' || !isFinite(Number(mp))) ? null : Number(mp);
    a.minimo_liso = a.minimo_liso == null || a.minimo_liso === '' ? null : Number(a.minimo_liso);
    a.unidade = a.unidade || 'unidade'; a.unidade_plural = a.unidade_plural || 'un.';
    ['ilustracao', 'ilustracao_alt'].forEach(function (k) { a[k] = a[k] == null ? '' : String(a[k]); });
    a.ilustracao_w = a.ilustracao_w || 480; a.ilustracao_h = a.ilustracao_h || 360;
    if (a.ilustracoes_pecas === undefined) a.ilustracoes_pecas = null;
    if (a.compra === 'online' && !a.motor) a.motor = motorVazio(a.slug);
    a.motor = a.motor ? normalizarMotor(a.motor) : null;
    return a;
  }
  function contarEnviadas(a) { return a.fotos.filter(function (f) { return /^data:/.test(f.arquivo); }).length; }

  // SKUs são únicos na loja inteira (o motor indexa por SKU): cópias ganham sufixo -C1, -C2…
  function motorComSkusNovos(motor, excetoId) {
    var m = normalizarMotor(motor), usados = skusEmUso(excetoId), n = 1, ok;
    var antigos = [];
    m.partes.forEach(function (pt) { pt.variantes.forEach(function (v) { antigos.push(v.sku); }); });
    do {
      ok = antigos.every(function (s) { return !usados[s + '-C' + n]; });
      if (!ok) n++;
    } while (!ok && n < 500);
    var suf = '-C' + n;
    m.partes.forEach(function (pt) { pt.variantes.forEach(function (v) { v.sku = v.sku + suf; }); });
    function renomear(o) { var r = {}; Object.keys(o).forEach(function (k) { r[k + suf] = o[k]; }); return r; }
    m.logistica = renomear(m.logistica); m.superficies = renomear(m.superficies);
    m.gabaritos.forEach(function (g) { g.sku = g.sku + suf; });
    return m;
  }

  // ---------------------------------------------------------------- catálogo completo com um produto do admin no lugar (simulador e ensaio do motor)
  function catalogoCom(a) {
    var c = {};
    Object.keys(cat).forEach(function (k) { if (k !== 'produtos') c[k] = clone(cat[k]); });
    c.produtos = cat.produtos.filter(function (p) { return p.codigo !== a.codigo; }).map(function (p) { return clone(p); });
    c.tipos_producao = (c.tipos_producao || []).filter(function (t) { return t.produto !== a.codigo; });
    c.prazos_producao = (c.prazos_producao || []).filter(function (t) { return t.produto !== a.codigo; });
    if (ehOnline(a)) {
      c.produtos.push(montarOnline(a));
      c.tipos_producao = c.tipos_producao.concat(tiposDe(a));
      c.prazos_producao = c.prazos_producao.concat(prazosDe(a));
    }
    return c;
  }

  // ================================================================ validação (espelha as funções de publicação do schema)
  var ERROS_CONFIG = ['opcao_invalida', 'opcao_duplicada', 'opcao_obrigatoria_ausente', 'configuracao_invalida', 'configuracao_ambigua', 'opcoes_incompativeis', 'pacote_inexistente'];
  function descreverErroMotor(e) {
    var d = e && e.detalhe || {};
    switch (e && e.codigo) {
      case 'opcao_invalida': return 'a opção "' + d.opcao + '" não existe';
      case 'opcao_duplicada': return 'duas opções do mesmo atributo (' + d.atributo + ')';
      case 'opcao_obrigatoria_ausente': return 'falta escolher uma opção do atributo "' + d.atributo + '" na parte "' + d.parte + '"';
      case 'configuracao_invalida': return 'não existe variante ativa para essa combinação' + (d.parte ? ' na parte "' + d.parte + '"' : '');
      case 'configuracao_ambigua': return 'mais de uma variante ativa serve a essa combinação' + (d.parte ? ' na parte "' + d.parte + '"' : '');
      case 'opcoes_incompativeis': return 'a combinação está marcada como incompatível (' + (d.motivo || '') + ')';
      default: return (e && e.codigo) || 'erro do motor';
    }
  }

  function verificar(a, id) {
    var itens = [];
    function grupo(campo, aba, rotulo, bloqueia, falhas) {
      if (!falhas.length) { itens.push({ campo: campo, aba: aba, rotulo: rotulo, ok: true, mensagem: '', bloqueia: bloqueia }); return; }
      falhas.forEach(function (f) { itens.push({ campo: f.campo || campo, aba: aba, rotulo: rotulo, ok: false, mensagem: f.mensagem, bloqueia: bloqueia }); });
    }
    var todasCats = lojaEfetiva().categorias;

    // ---- vitrine (todos)
    grupo('nome', 'vitrine', 'Nome', true, vazio(a.nome) ? [{ mensagem: 'Informe o nome do produto.' }] : []);
    var catObj = todasCats.filter(function (c) { return c.slug === a.categoria; })[0];
    grupo('categoria', 'vitrine', 'Categoria', true, !catObj ? [{ mensagem: 'Escolha a categoria do produto.' }] : []);
    var fr = [];
    if (vazio(a.resumo)) fr.push({ mensagem: 'Escreva o resumo do produto.' });
    else if (a.resumo.length > 160) fr.push({ mensagem: 'O resumo tem ' + a.resumo.length + ' caracteres; o limite é 160.' });
    grupo('resumo', 'vitrine', 'Resumo', true, fr);
    fr = [];
    if (!a.fotos.length) fr.push({ campo: 'fotos', mensagem: 'Adicione ao menos uma foto.' });
    a.fotos.forEach(function (f, i) {
      if (vazio(f.arquivo)) fr.push({ campo: 'fotos.' + i + '.arquivo', mensagem: 'A foto ' + (i + 1) + ' está sem imagem.' });
      else if (vazio(f.alt)) fr.push({ campo: 'fotos.' + i + '.alt', mensagem: 'A foto ' + (i + 1) + ' precisa de texto alternativo.' });
    });
    grupo('fotos', 'vitrine', 'Fotos com texto alternativo', true, fr);
    fr = [];
    var outros = slugsEmUso(id);
    if (vazio(a.slug)) fr.push({ mensagem: 'Informe o endereço (slug) do produto.' });
    else if (!/^[a-z0-9-]+$/.test(a.slug)) fr.push({ mensagem: 'O endereço só pode ter letras minúsculas sem acento, números e hífen.' });
    else if (outros[a.slug]) { var o = regLeitura(outros[a.slug]); fr.push({ mensagem: 'Este endereço já é usado por "' + ((o.rascunho || o.publicado).nome) + '".' }); }
    grupo('slug', 'vitrine', 'Endereço único', true, fr);
    if (a.fotos.length && contarEnviadas(a) > LIMITE_FOTOS_ENVIADAS) {
      grupo('fotos', 'vitrine', 'Fotos enviadas', true, [{ mensagem: 'No máximo ' + LIMITE_FOTOS_ENVIADAS + ' fotos enviadas por produto.' }]);
    }
    // avisos
    grupo('seo_titulo', 'vitrine', 'Título e descrição para buscadores', false, vazio(a.seo_titulo) || vazio(a.seo_descricao) ? [{ mensagem: 'O título ou a descrição para buscadores está em branco. O produto publica mesmo assim.' }] : []);
    grupo('fotos', 'vitrine', 'Mais de uma foto', false, a.fotos.length === 1 ? [{ mensagem: 'Só 1 foto. Com 2 ou mais a vitrine fica mais completa (a segunda aparece ao passar o mouse).' }] : []);
    grupo('caracteristicas', 'vitrine', 'Características', false, a.caracteristicas.length < 3 ? [{ mensagem: 'Só ' + a.caracteristicas.length + ' característica(s). O ideal é de 3 a 6.' }] : []);
    if (catObj && catObj.visivel === false) grupo('categoria', 'vitrine', 'Categoria visível', false, [{ mensagem: 'A categoria "' + catObj.nome + '" está oculta no menu; o produto só aparece na busca e na lista geral.' }]);

    if (!ehOnline(a)) {
      if (a.compra === 'online') grupo('compra', 'venda', 'Opções do motor', true, [{ mensagem: 'Monte as opções antes de vender online.' }]);
      return itens;
    }
    var m = a.motor, partes = m.partes;

    // ---- opções (estrutura do motor)
    var f = [], codigosOpcao = {}, partesCod = {}, chavesVistas;
    if (!partes.length) f.push({ campo: 'partes', mensagem: 'O produto precisa de pelo menos uma parte.' });
    partes.forEach(function (pt) {
      if (vazio(pt.codigo)) f.push({ campo: 'partes', mensagem: 'Há uma parte sem código.' });
      else if (partesCod[pt.codigo]) f.push({ campo: 'parte:' + pt.codigo, mensagem: 'A parte "' + pt.codigo + '" aparece duas vezes.' });
      partesCod[pt.codigo] = true;
      chavesVistas = {};
      (pt.atributos || []).forEach(function (at) {
        var c = 'atributo:' + pt.codigo + '.' + at.chave, rot = at.rotulo || at.chave;
        if (chavesVistas[at.chave]) f.push({ campo: c, mensagem: 'O atributo "' + rot + '" aparece duas vezes na parte "' + pt.nome + '".' });
        chavesVistas[at.chave] = true;
        if (!at.opcoes.length) { f.push({ campo: c, mensagem: 'O atributo "' + rot + '" não tem nenhuma opção.' }); return; }
        var pads = at.opcoes.filter(function (op) { return op.padrao; }).length;
        if (pads === 0) f.push({ campo: c, mensagem: 'Escolha a opção padrão de "' + rot + '".' });
        else if (pads > 1) f.push({ campo: c, mensagem: '"' + rot + '" tem mais de uma opção padrão; deixe só uma.' });
        at.opcoes.forEach(function (op) {
          if (vazio(op.codigo)) f.push({ campo: c, mensagem: 'Uma opção de "' + rot + '" está sem código.' });
          else if (codigosOpcao[op.codigo]) f.push({ campo: c, mensagem: 'O código de opção "' + op.codigo + '" está repetido no produto.' });
          codigosOpcao[op.codigo] = { parte: pt, atributo: at };
        });
      });
    });
    grupo('opcoes', 'opcoes', 'Atributos e opção padrão', true, f);

    f = [];
    var skusLoja = skusEmUso(id), skusDoProduto = {};
    partes.forEach(function (pt) {
      var estrut = (pt.atributos || []).filter(function (x) { return x.papel === 'estrutural'; });
      var ativasP = (pt.variantes || []).filter(function (v) { return v.ativa !== false; });
      if (!ativasP.length) f.push({ campo: 'parte:' + pt.codigo, mensagem: 'A parte "' + pt.nome + '" não tem nenhuma variante ativa.' });
      var combos = {};
      (pt.variantes || []).forEach(function (v) {
        var cv = 'variante:' + v.sku;
        if (vazio(v.sku)) { f.push({ campo: 'partes', mensagem: 'Há uma variante sem SKU na parte "' + pt.nome + '".' }); return; }
        if (skusDoProduto[v.sku]) f.push({ campo: cv, mensagem: 'O SKU "' + v.sku + '" está repetido neste produto.' });
        else if (skusLoja[v.sku]) f.push({ campo: cv, mensagem: 'O SKU "' + v.sku + '" já é usado em outro produto.' });
        skusDoProduto[v.sku] = true;
        if (v.ativa === false) return;
        var porAtributo = {}, ruim = false;
        v.opcoes.forEach(function (c) {
          var info = codigosOpcao[c];
          if (!info || info.parte !== pt || info.atributo.papel !== 'estrutural') { ruim = true; return; }
          if (porAtributo[info.atributo.chave]) ruim = true;
          porAtributo[info.atributo.chave] = c;
        });
        if (ruim || estrut.some(function (x) { return !porAtributo[x.chave]; })) {
          f.push({ campo: cv, mensagem: 'A variante ' + v.sku + ' precisa de exatamente uma opção estrutural de cada atributo da parte "' + pt.nome + '".' });
          return;
        }
        var chave = estrut.map(function (x) { return porAtributo[x.chave]; }).join('|');
        if (combos[chave]) f.push({ campo: cv, mensagem: 'As variantes ' + combos[chave] + ' e ' + v.sku + ' têm a mesma combinação; só uma pode ficar ativa.' });
        combos[chave] = v.sku;
      });
    });
    grupo('variantes', 'opcoes', 'Variantes', true, f);

    f = [];
    (m.ajustes || []).forEach(function (x, i) {
      var c = 'ajuste:' + i;
      if (!codigosOpcao[x.opcao]) f.push({ campo: c, mensagem: 'O ajuste de preço aponta para uma opção que não existe ("' + x.opcao + '").' });
      if (x.tipo !== 'percentual' && x.tipo !== 'por_unidade') f.push({ campo: c, mensagem: 'O motor de preços só aceita ajuste "percentual" ou "por unidade" (não existe valor fixo).' });
      if (!ehNum(x.valor)) f.push({ campo: c, mensagem: 'O valor do ajuste de "' + x.opcao + '" não é um número.' });
    });
    (m.incompativeis || []).forEach(function (x, i) {
      var c = 'incompativel:' + i;
      if (!codigosOpcao[x.a] || !codigosOpcao[x.b]) f.push({ campo: c, mensagem: 'A combinação que não existe aponta para uma opção que não existe.' });
      else if (x.a === x.b) f.push({ campo: c, mensagem: 'Uma combinação que não existe precisa de duas opções diferentes.' });
      if (vazio(x.motivo)) f.push({ campo: c, mensagem: 'Escreva o motivo da combinação que não existe.' });
    });
    (m.regras_quantidade || []).forEach(function (x, i) {
      var c = 'regra:' + i;
      if (!codigosOpcao[x.opcao]) f.push({ campo: c, mensagem: 'O limite de quantidade aponta para uma opção que não existe ("' + x.opcao + '").' });
      if (x.minimo == null && x.maximo == null) f.push({ campo: c, mensagem: 'Informe o mínimo, o máximo ou os dois no limite de "' + x.opcao + '".' });
      if (x.minimo != null && !(Number.isInteger(x.minimo) && x.minimo >= 1)) f.push({ campo: c, mensagem: 'O mínimo de "' + x.opcao + '" precisa ser um número inteiro a partir de 1.' });
      if (x.maximo != null && !(Number.isInteger(x.maximo) && x.maximo >= 1)) f.push({ campo: c, mensagem: 'O máximo de "' + x.opcao + '" precisa ser um número inteiro a partir de 1.' });
      if (x.minimo != null && x.maximo != null && x.minimo > x.maximo) f.push({ campo: c, mensagem: 'O mínimo de "' + x.opcao + '" é maior que o máximo.' });
      if (vazio(x.motivo)) f.push({ campo: c, mensagem: 'Escreva o motivo do limite de "' + x.opcao + '".' });
    });
    var nAtributos = partes.reduce(function (s, pt) { return s + (pt.atributos || []).length; }, 0);
    (m.pacotes || []).forEach(function (pk) {
      var c = 'pacote:' + pk.codigo, ruim = (pk.opcoes || []).filter(function (x) { return !codigosOpcao[x]; });
      if (ruim.length) f.push({ campo: c, mensagem: 'O pacote "' + pk.nome + '" usa opções que não existem (' + ruim.join(', ') + ').' });
      else if (pk.opcoes.length !== nAtributos) f.push({ campo: c, mensagem: 'O pacote "' + pk.nome + '" precisa de uma opção para cada atributo (' + nAtributos + ' no total).' });
    });
    grupo('referencias', 'opcoes', 'Pacotes, ajustes e regras apontam para opções que existem', true, f);

    f = [];
    if (m.qtd_livre) {
      if (!(Number.isInteger(m.qtd_min) && Number.isInteger(m.qtd_max) && m.qtd_min >= 1 && m.qtd_max >= m.qtd_min)) f.push({ campo: 'quantidade', mensagem: 'Na quantidade livre, informe o mínimo e o máximo (inteiros, o máximo não menor que o mínimo).' });
      if (m.qtd_multiplo != null && !(Number.isInteger(m.qtd_multiplo) && m.qtd_multiplo >= 1)) f.push({ campo: 'quantidade', mensagem: 'O múltiplo da quantidade livre precisa ser um inteiro a partir de 1.' });
    }
    grupo('quantidade', 'opcoes', 'Quantidade livre ou por faixas', true, f);

    // ---- preços
    f = [];
    var fx = m.faixas || [];
    if (!fx.length) f.push({ campo: 'faixas', mensagem: 'Crie ao menos uma faixa de quantidade.' });
    fx.forEach(function (q, i) {
      if (!(Number.isInteger(q) && q >= 1)) f.push({ campo: 'faixas', mensagem: 'A faixa ' + (i + 1) + ' não é um número inteiro a partir de 1.' });
      else if (i > 0 && q <= fx[i - 1]) f.push({ campo: 'faixas', mensagem: 'As faixas precisam ser crescentes: ' + q + ' não vem depois de ' + fx[i - 1] + '.' });
    });
    grupo('faixas', 'precos', 'Faixas de quantidade crescentes', true, f);

    f = []; var f2 = [], fAv = [];
    partes.forEach(function (pt) {
      (pt.variantes || []).forEach(function (v) {
        if (v.ativa === false) return;
        var qs = Object.keys(v.precos || {});
        var cv = 'variante:' + v.sku;
        if (!qs.length) { f.push({ campo: cv, mensagem: 'A variante ' + v.sku + ' não tem preço em nenhuma faixa.' }); return; }
        qs.forEach(function (q) {
          var pr = v.precos[q];
          if (fx.indexOf(Number(q)) < 0) f.push({ campo: 'preco:' + v.sku + ':' + q, mensagem: 'A variante ' + v.sku + ' tem preço para ' + q + ' un., que não é uma das faixas.' });
          if (!(ehNum(pr) && pr > 0)) f2.push({ campo: 'preco:' + v.sku + ':' + q, mensagem: 'Preço inválido em ' + v.sku + ' para ' + q + ' un.: use um valor maior que zero.' });
        });
        var ordenadas = qs.map(Number).sort(function (x, y) { return x - y; });
        for (var i = 1; i < ordenadas.length; i++) {
          var u0 = v.precos[ordenadas[i - 1]] / ordenadas[i - 1], u1 = v.precos[ordenadas[i]] / ordenadas[i];
          if (ehNum(u0) && ehNum(u1) && u1 > u0 + 1e-9) { fAv.push({ campo: cv, mensagem: 'Em ' + v.sku + ', o preço por unidade sobe de ' + ordenadas[i - 1] + ' para ' + ordenadas[i] + ' un. Confira se não é engano.' }); break; }
        }
      });
    });
    grupo('precos', 'precos', 'Toda variante ativa tem preço em alguma faixa', true, f);
    grupo('precos', 'precos', 'Nenhum preço negativo ou zero', true, f2);
    grupo('precos', 'precos', 'Preço por unidade cai com a quantidade', false, fAv);

    f = [];
    if (partes.length && partes.every(function (pt) { return (pt.variantes || []).some(function (v) { return v.ativa !== false; }); })) {
      var comuns = null;
      partes.forEach(function (pt) {
        var u = {};
        (pt.variantes || []).forEach(function (v) { if (v.ativa !== false) Object.keys(v.precos || {}).forEach(function (q) { u[q] = true; }); });
        var l = Object.keys(u);
        comuns = comuns == null ? l : comuns.filter(function (q) { return u[q]; });
      });
      if (!comuns.length) f.push({ campo: 'faixas', mensagem: 'Nenhuma quantidade tem preço em todas as partes; o cliente não conseguiria comprar.' });
    }
    grupo('faixas', 'precos', 'Existe quantidade com preço em todas as partes', true, f);

    // ---- prazo e peso
    f = [];
    var tipos = m.producao.tipos || [], prazos = m.producao.prazos || [];
    if (!tipos.length) f.push({ campo: 'producao', mensagem: 'Cadastre ao menos uma fila de produção (Padrão ou Expressa).' });
    var filas = {};
    tipos.forEach(function (t) {
      if (!(cat.filas || []).some(function (x) { return x.codigo === t.fila; })) f.push({ campo: 'prazo:' + t.fila, mensagem: 'A fila "' + t.fila + '" não existe.' });
      filas[t.fila] = true;
    });
    var qtds = fx.filter(function (q) { return Number.isInteger(q); });
    if (m.qtd_livre && Number.isInteger(m.qtd_min) && Number.isInteger(m.qtd_max)) qtds = qtds.concat([m.qtd_min, m.qtd_max]);
    Object.keys(filas).forEach(function (fila) {
      var rs = prazos.filter(function (x) { return x.fila === fila; });
      var cp = 'prazo:' + fila;
      if (!rs.length) { f.push({ campo: cp, mensagem: 'A fila ' + nomeFila(fila) + ' não tem nenhum prazo.' }); return; }
      rs.forEach(function (x) {
        if (!(Number.isInteger(x.dias_uteis) && x.dias_uteis >= 1)) f.push({ campo: cp, mensagem: 'Fila ' + nomeFila(fila) + ': o prazo precisa ser de 1 dia útil ou mais.' });
        if (!(Number.isInteger(x.de) && x.de >= 1) || (x.ate != null && !(Number.isInteger(x.ate) && x.ate >= x.de))) f.push({ campo: cp, mensagem: 'Fila ' + nomeFila(fila) + ': faixa de quantidade do prazo inválida.' });
        if (!ehNum(x.taxa) || x.taxa < 0) f.push({ campo: cp, mensagem: 'Fila ' + nomeFila(fila) + ': a taxa da fila precisa ser um valor de zero para cima.' });
      });
      var ord = rs.slice().sort(function (x, y) { return x.de - y.de; });
      for (var i = 1; i < ord.length; i++) {
        if (ord[i - 1].ate == null || ord[i].de <= ord[i - 1].ate) { f.push({ campo: cp, mensagem: 'Fila ' + nomeFila(fila) + ': as faixas de prazo se sobrepõem.' }); break; }
      }
      qtds.slice().sort(function (x, y) { return x - y; }).some(function (q) {
        var cobre = rs.some(function (x) { return q >= x.de && (x.ate == null || q <= x.ate); });
        if (!cobre) { f.push({ campo: cp, mensagem: 'Fila ' + nomeFila(fila) + ': sem prazo para ' + q + ' un.' }); return true; }
        return false;
      });
      if (m.qtd_livre && qtds.length) {
        var lo = Math.min.apply(null, qtds), hi = Math.max.apply(null, qtds);
        for (var j = 1; j < ord.length; j++) {
          if (ord[j - 1].ate != null && ord[j].de > ord[j - 1].ate + 1 && ord[j].de > lo && ord[j - 1].ate < hi) { f.push({ campo: cp, mensagem: 'Fila ' + nomeFila(fila) + ': há um buraco entre as faixas de prazo (' + (ord[j - 1].ate + 1) + ' a ' + (ord[j].de - 1) + ' un.).' }); break; }
        }
      }
    });
    grupo('prazos', 'prazo', 'Prazo para cada fila e faixa de quantidade', true, f);
    f = [];
    partes.forEach(function (pt) {
      (pt.variantes || []).forEach(function (v) {
        if (v.ativa === false) return;
        var w = (m.logistica || {})[v.sku];
        if (!(ehNum(w) && w > 0)) f.push({ campo: 'peso:' + v.sku, mensagem: 'Informe o peso unitário (em gramas) da variante ' + v.sku + '.' });
      });
    });
    grupo('pesos', 'prazo', 'Peso de cada variante ativa', true, f);

    // ---- arte
    grupo('gabaritos', 'arte', 'Gabaritos', false, !(m.gabaritos || []).length ? [{ mensagem: 'Nenhum gabarito cadastrado. O cliente não terá arquivo de faca para baixar.' }] : []);

    // ---- ensaio com o motor (só quando a estrutura já passou nas checagens acima)
    var bloqueios = itens.filter(function (x) { return !x.ok && x.bloqueia && ['opcoes', 'precos', 'prazo'].indexOf(x.aba) >= 0; }).length;
    if (!bloqueios && PG.Regras) {
      f = [];
      try {
        var R = PG.Regras.criar(catalogoCom(a));
        var pad = R.opcoesPadrao(a.codigo);
        try {
          if (!R.cotarQuantidades(a.codigo, pad).length) f.push({ campo: 'quantidade', aba: 'precos', mensagem: 'A configuração padrão não tem nenhuma quantidade disponível. Confira as faixas de preço e os limites de quantidade.' });
        } catch (e) {
          f.push({ campo: 'opcoes', aba: 'opcoes', mensagem: 'A configuração padrão não pôde ser calculada: ' + descreverErroMotor(e) + '.' });
        }
        (m.pacotes || []).forEach(function (pk) {
          try { if (!R.cotarQuantidades(a.codigo, pk.opcoes).length) f.push({ campo: 'pacote:' + pk.codigo, aba: 'opcoes', mensagem: 'O pacote "' + pk.nome + '" não tem nenhuma quantidade disponível.' }); }
          catch (e2) { f.push({ campo: 'pacote:' + pk.codigo, aba: 'opcoes', mensagem: 'O pacote "' + pk.nome + '" não pôde ser calculado: ' + descreverErroMotor(e2) + '.' }); }
        });
      } catch (e3) {
        f.push({ campo: 'opcoes', aba: 'opcoes', mensagem: 'O motor de preços não conseguiu montar este produto (' + (e3 && e3.message || e3) + ').' });
      }
      if (!f.length) itens.push({ campo: 'motor', aba: 'opcoes', rotulo: 'O motor consegue calcular a configuração padrão e os pacotes', ok: true, mensagem: '', bloqueia: true });
      f.forEach(function (x) { itens.push({ campo: x.campo, aba: x.aba, rotulo: 'Ensaio com o motor', ok: false, mensagem: x.mensagem, bloqueia: true }); });
    }
    return itens;
  }

  function produtoParaValidar(slug, produto) {
    var id = achar(slug);
    if (id == null && !produto) return null;
    var r = id != null ? regLeitura(id) : null;
    var a = produto ? normalizar(produto, { codigo: (r && r.rascunho && r.rascunho.codigo) || produto.codigo || 'novo' }) : r.rascunho;
    return { id: id, a: a };
  }

  // ================================================================ preços: CSV, colar da planilha, reajuste
  function semAcento(s) { return String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim(); }
  // devolve { vazio:true } | { invalido:true } | { valor:number }
  function lerPrecoDet(t) {
    var s = String(t == null ? '' : t).replace(/R\$/gi, '').replace(/[\s ]/g, '');
    if (s === '') return { vazio: true };
    if (!/^[0-9.,]+$/.test(s)) return { invalido: true };
    var ultV = s.lastIndexOf(','), ultP = s.lastIndexOf('.');
    if (ultV >= 0 && ultP >= 0) {
      if (ultV > ultP) s = s.replace(/\./g, '').replace(',', '.');
      else s = s.replace(/,/g, '');
    } else if (ultV >= 0) {
      if ((s.match(/,/g) || []).length > 1) return { invalido: true };
      s = s.replace(',', '.');
    } else if (ultP >= 0) {
      if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
      else if ((s.match(/\./g) || []).length > 1) return { invalido: true };
    }
    if (!/^\d+(\.\d+)?$/.test(s)) return { invalido: true };
    var v = Math.round(parseFloat(s) * 100) / 100;
    return isFinite(v) ? { valor: v } : { invalido: true };
  }
  function lerPreco(t) { var d = lerPrecoDet(t); return d.valor == null ? null : d.valor; }
  function lerQuantidade(t) {
    var s = String(t == null ? '' : t).replace(/[\s ]/g, '');
    if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
    return /^\d+$/.test(s) && Number(s) >= 1 ? Number(s) : null;
  }
  function formatarPrecoCsv(v) { return v == null ? '' : v.toFixed(2).replace('.', ','); }
  function celulaCsv(v) { var s = String(v == null ? '' : v); return /[;"\r\n\t]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }

  function analisarCsv(texto) {
    var t = String(texto == null ? '' : texto).replace(/^﻿/, '');
    var primeira = t.split(/\r\n|\n|\r/).filter(function (l) { return l.trim() !== ''; })[0] || '';
    var delim = primeira.indexOf('\t') >= 0 ? '\t' : (primeira.indexOf(';') >= 0 ? ';' : ',');
    var regs = [], campo = '', linha = [], aspas = false, nLinha = 1, inicio = 1, i, c;
    function fecharCampo() { linha.push(campo); campo = ''; }
    function fecharLinha() {
      fecharCampo();
      if (linha.some(function (x) { return x.trim() !== ''; })) regs.push({ n: inicio, campos: linha });
      linha = []; inicio = nLinha;
    }
    for (i = 0; i < t.length; i++) {
      c = t.charAt(i);
      if (aspas) {
        if (c === '"') { if (t.charAt(i + 1) === '"') { campo += '"'; i++; } else aspas = false; }
        else { if (c === '\n') nLinha++; campo += c; }
      } else if (c === '"' && campo === '') aspas = true;
      else if (c === delim) fecharCampo();
      else if (c === '\r' || c === '\n') {
        if (c === '\r' && t.charAt(i + 1) === '\n') i++;
        nLinha++; fecharLinha();
      } else campo += c;
    }
    if (campo !== '' || linha.length) fecharLinha();
    return { registros: regs, delim: delim };
  }

  function onlineDoRascunho(slugOuId) {
    var id = achar(slugOuId); if (id == null) return null;
    var r = regLeitura(id);
    return ehOnline(r.rascunho) ? { id: id, a: r.rascunho, reg: r } : null;
  }
  function todosOnline() {
    var l = [];
    ids().forEach(function (id) { var r = regLeitura(id); if (!r.arquivado && ehOnline(r.rascunho)) l.push({ id: id, a: r.rascunho, reg: r }); });
    return l;
  }
  function rotuloVariante(a, pt, v) {
    var multi = a.motor.partes.length > 1;
    var lab = v.opcoes.map(function (c) {
      var o = null;
      (pt.atributos || []).forEach(function (at) { at.opcoes.forEach(function (op) { if (op.codigo === c) o = op; }); });
      return o ? (o.rotulo_curto || o.rotulo || c) : c;
    }).join(' · ');
    return (multi ? pt.nome + ': ' : '') + (lab || pt.nome);
  }

  function modeloCsv(slugs) {
    var alvo = slugs && slugs.length ? [].concat(slugs).map(onlineDoRascunho).filter(Boolean) : todosOnline();
    var linhas = ['produto;sku;variante;quantidade;preco'];
    alvo.forEach(function (x) {
      x.a.motor.partes.forEach(function (pt) {
        pt.variantes.forEach(function (v) {
          if (v.ativa === false) return;
          (x.a.motor.faixas || []).forEach(function (q) {
            linhas.push([x.a.slug, v.sku, rotuloVariante(x.a, pt, v), q, formatarPrecoCsv(v.precos[q] == null ? null : v.precos[q])].map(celulaCsv).join(';'));
          });
        });
      });
    });
    return linhas.join('\r\n') + '\r\n';
  }

  function lerPrecos(texto) {
    var saida = { linhas: [], erros: [], diferencas: [] };
    var an = analisarCsv(texto), regs = an.registros;
    if (!regs.length) { saida.erros.push({ linha: 1, mensagem: 'A planilha está vazia. Cole as linhas copiadas do Excel ou do Google Planilhas.' }); return saida; }
    var cab = regs[0].campos.map(semAcento), col = { produto: 0, sku: 1, variante: 2, quantidade: 3, preco: 4 }, comCabecalho = cab.indexOf('sku') >= 0;
    if (comCabecalho) {
      col = { produto: cab.indexOf('produto'), sku: cab.indexOf('sku'), variante: cab.indexOf('variante'), quantidade: -1, preco: -1 };
      ['quantidade', 'qtd', 'qtde'].forEach(function (k) { if (col.quantidade < 0) col.quantidade = cab.indexOf(k); });
      ['preco', 'valor', 'preco unitario'].forEach(function (k) { if (col.preco < 0) col.preco = cab.indexOf(k); });
      if (col.quantidade < 0 || col.preco < 0) {
        saida.erros.push({ linha: regs[0].n, mensagem: 'O cabeçalho precisa ter as colunas sku, quantidade e preco.' });
        return saida;
      }
      regs = regs.slice(1);
    }
    var online = todosOnline(), porSku = {}, porSlug = {};
    online.forEach(function (x) {
      porSlug[x.a.slug] = x; porSlug[semAcento(x.a.nome)] = x;
      x.a.motor.partes.forEach(function (pt) { pt.variantes.forEach(function (v) { porSku[v.sku] = { x: x, v: v }; }); });
    });
    var vistos = {};
    regs.forEach(function (rg) {
      var cel = function (k) { return col[k] >= 0 && col[k] < rg.campos.length ? rg.campos[col[k]].trim() : ''; };
      if (!comCabecalho && rg.campos.length < 5) { saida.erros.push({ linha: rg.n, mensagem: 'Esta linha tem ' + rg.campos.length + ' coluna(s); o modelo tem 5 (produto, sku, variante, quantidade, preco).' }); return; }
      var sku = cel('sku'), prod = cel('produto');
      if (!sku) { saida.erros.push({ linha: rg.n, mensagem: 'Linha sem SKU.' }); return; }
      var achado = porSku[sku];
      if (!achado) { saida.erros.push({ linha: rg.n, mensagem: 'O SKU "' + sku + '" não existe em nenhum produto de compra online.' }); return; }
      if (prod) {
        var dono = porSlug[prod] || porSlug[semAcento(prod)];
        if (!dono) { saida.erros.push({ linha: rg.n, mensagem: 'O produto "' + prod + '" não foi encontrado ou não é de compra online.' }); return; }
        if (dono !== achado.x) { saida.erros.push({ linha: rg.n, mensagem: 'O SKU "' + sku + '" não pertence ao produto "' + prod + '".' }); return; }
      }
      var q = lerQuantidade(cel('quantidade'));
      if (q == null) { saida.erros.push({ linha: rg.n, mensagem: 'Quantidade inválida: "' + cel('quantidade') + '". Use um número inteiro a partir de 1.' }); return; }
      var pr = lerPrecoDet(cel('preco'));
      if (pr.invalido || (pr.valor != null && pr.valor <= 0)) { saida.erros.push({ linha: rg.n, mensagem: 'Preço inválido: "' + cel('preco') + '". Use valores como 1.234,56, 1234.56 ou R$ 1.234,56, maiores que zero.' }); return; }
      var chave = sku + '|' + q;
      if (vistos[chave]) { saida.erros.push({ linha: rg.n, mensagem: 'O SKU "' + sku + '" com ' + q + ' un. já apareceu na linha ' + vistos[chave] + '.' }); return; }
      vistos[chave] = rg.n;
      var para = pr.valor == null ? null : pr.valor;
      saida.linhas.push({ linha: rg.n, produto: achado.x.a.slug, sku: sku, quantidade: q, preco: para });
      var de = achado.v.precos[q] == null ? null : achado.v.precos[q];
      if (de !== para) {
        saida.diferencas.push({ produto: achado.x.a.slug, produto_nome: achado.x.a.nome, sku: sku, quantidade: q, de: de, para: para,
          variacao: de != null && para != null ? Math.round((para - de) / de * 1000) / 10 : null });
      }
    });
    return saida;
  }

  function gravarPrecos(difs, autor, texto) {
    var porProduto = {};
    difs.forEach(function (d) { (porProduto[d.produto] = porProduto[d.produto] || []).push(d); });
    var slugs = Object.keys(porProduto), alteradas = 0;
    slugs.forEach(function (slug) {
      var x = onlineDoRascunho(slug); if (!x) return;
      var r = regEscrita(x.id), a = clone(r.rascunho);
      porProduto[slug].forEach(function (d) {
        var v = null;
        a.motor.partes.forEach(function (pt) { pt.variantes.forEach(function (vv) { if (vv.sku === d.sku) v = vv; }); });
        if (!v) return;
        if (d.para == null) delete v.precos[d.quantidade]; else v.precos[d.quantidade] = d.para;
        if (d.para != null && a.motor.faixas.indexOf(d.quantidade) < 0) { a.motor.faixas.push(d.quantidade); a.motor.faixas.sort(function (p, q) { return p - q; }); }
        alteradas++;
      });
      r.rascunho = a; r.atualizado_em = agora(); r.atualizado_por = autorDe(autor);
      hist(x.id, texto(porProduto[slug].length), autor);
    });
    return { ok: true, produtos: slugs, alteradas: alteradas };
  }
  function aplicarPrecos(difs, autor) {
    var p = soDono(); if (p) return p;
    if (!Array.isArray(difs) || !difs.length) return falha('Não há diferenças para aplicar.', 'vazio');
    return transacao(function () { return gravarPrecos(difs, autor, function (n) { return 'preços atualizados pela planilha (' + n + ' alteração' + (n === 1 ? '' : 'ões') + ')'; }); });
  }
  function calcularReajuste(slug, pct, arred) {
    var x = onlineDoRascunho(slug); if (!x) return [];
    var passo = Number(arred) || 0.01, fator = 1 + Number(pct) / 100, difs = [];
    x.a.motor.partes.forEach(function (pt) {
      pt.variantes.forEach(function (v) {
        Object.keys(v.precos).forEach(function (q) {
          var de = v.precos[q], cent = de * 100 * fator, passoC = Math.round(passo * 100);
          var para = Math.round(Math.round(cent / passoC) * passoC) / 100;
          if (para > 0 && Math.abs(para - de) > 1e-9) difs.push({ produto: x.a.slug, produto_nome: x.a.nome, sku: v.sku, quantidade: Number(q), de: de, para: para, variacao: Math.round((para - de) / de * 1000) / 10 });
        });
      });
    });
    return difs;
  }
  function validarReajuste(pct, arred) {
    if (!ehNum(Number(pct)) || pct === '' || pct == null || Number(pct) <= -100 || Number(pct) > 1000) return falha('Informe um percentual entre -99 e 1000.', 'invalido');
    if ([0.01, 0.1, 1].indexOf(Number(arred)) < 0) return falha('O arredondamento deve ser 0,01, 0,10 ou 1,00.', 'invalido');
    return null;
  }
  function simularReajuste(slugs, pct, arred) {
    var e = validarReajuste(pct, arred); if (e) return e;
    var difs = [];
    [].concat(slugs).forEach(function (s) { difs = difs.concat(calcularReajuste(s, pct, arred)); });
    return { ok: true, diferencas: difs };
  }
  function reajustar(slugs, pct, arred, autor) {
    var p = soDono(); if (p) return p;
    var s = simularReajuste(slugs, pct, arred); if (!s.ok) return s;
    if (!s.diferencas.length) return falha('O reajuste não muda nenhum preço.', 'vazio');
    var rotuloPct = (Number(pct) > 0 ? '+' : '') + String(Number(pct)).replace('.', ',') + '%';
    var r = transacao(function () { return gravarPrecos(s.diferencas, autor, function () { return 'reajuste de ' + rotuloPct + ' nos preços (arredondado em ' + formatarPrecoCsv(Number(arred)) + ')'; }); });
    if (r.ok) r.diferencas = s.diferencas;
    return r;
  }

  // ================================================================ operações do catálogo
  function listar() {
    return ids().map(function (id) {
      var r = regLeitura(id), a = r.rascunho || r.publicado;
      return {
        id: id, slug: a.slug, nome: a.nome, categoria: a.categoria, venda: ehOnline(a) ? 'online' : 'orcamento', status: statusDe(r),
        foto: a.fotos.length ? a.fotos[0].arquivo : '', ilustracao: a.ilustracao || '',
        atualizado_em: r.atualizado_em, atualizado_por: r.atualizado_por, em_revisao: !!r.em_revisao
      };
    });
  }
  function obter(slug) {
    var id = achar(slug); if (id == null) return null;
    var r = regLeitura(id);
    return { id: id, publicado: clone(r.publicado), rascunho: clone(r.rascunho), status: statusDe(r), arquivado: !!r.arquivado,
      em_revisao: clone(r.em_revisao), atualizado_em: r.atualizado_em, atualizado_por: r.atualizado_por };
  }

  function preservarPrecos(novo, antigo) {
    var mudou = false;
    if (!ehOnline(novo)) return false;
    var antPrecos = {};
    if (ehOnline(antigo)) antigo.motor.partes.forEach(function (pt) { pt.variantes.forEach(function (v) { antPrecos[v.sku] = v.precos; }); });
    novo.motor.partes.forEach(function (pt) {
      pt.variantes.forEach(function (v) {
        var ant = antPrecos[v.sku] || {};
        if (!iguais(v.precos, ant)) mudou = true;
        v.precos = clone(ant);
      });
    });
    var antAj = ehOnline(antigo) ? antigo.motor.ajustes : [], antFx = ehOnline(antigo) ? antigo.motor.faixas : [];
    if (!iguais(novo.motor.ajustes, antAj) || !iguais(novo.motor.faixas, antFx)) mudou = true;
    novo.motor.ajustes = clone(antAj); novo.motor.faixas = clone(antFx);
    return mudou;
  }

  function salvarRascunho(slug, produto, autor) {
    var id = achar(slug);
    if (id == null) return falha('Produto não encontrado.', 'inexistente');
    if (!produto || typeof produto !== 'object') return falha('Dados do produto inválidos.', 'invalido');
    return transacao(function () {
      var r = regEscrita(id), antigo = r.rascunho;
      var a = normalizar(produto, antigo);
      if (a.slug !== antigo.slug) {
        if (!/^[a-z0-9-]+$/.test(a.slug)) return falha('O endereço só pode ter letras minúsculas sem acento, números e hífen.', 'invalido', [{ campo: 'slug', mensagem: 'Use só letras minúsculas, números e hífen.' }]);
        var uso = slugsEmUso(id);
        if (uso[a.slug]) return falha('Este endereço já é usado por outro produto.', 'slug_repetido', [{ campo: 'slug', mensagem: 'Este endereço já é usado por outro produto.' }]);
      }
      if (contarEnviadas(a) > LIMITE_FOTOS_ENVIADAS) return falha('No máximo ' + LIMITE_FOTOS_ENVIADAS + ' fotos enviadas por produto. Use fotos da biblioteca ou remova alguma.', 'limite_fotos');
      var ignorados = [];
      if (perfil() === 'equipe' && preservarPrecos(a, antigo)) ignorados.push('precos');
      if (iguais(a, antigo)) return { ok: true, slug: antigo.slug, status: statusDe(r), alterado: false, ignorados: ignorados };
      r.rascunho = a; r.atualizado_em = agora(); r.atualizado_por = autorDe(autor);
      hist(id, 'rascunho salvo', autor);
      return { ok: true, slug: a.slug, status: statusDe(r), alterado: true, ignorados: ignorados };
    });
  }

  var TIPO_POR_CATEGORIA = { embalagens: 'caixa', rotulos: 'rotulo', 'etiquetas-tags': 'etiqueta', impressos: 'impresso', papelaria: 'papelaria' };
  var ILUSTRACAO_POR_CATEGORIA = {
    embalagens: ['img/produto-caixa-correios.svg', 'Ilustração de uma caixa de papel fechada'],
    rotulos: ['img/produto-adesivo.svg', 'Ilustração de etiquetas adesivas em uma cartela'],
    'etiquetas-tags': ['img/produto-adesivo.svg', 'Ilustração de etiquetas adesivas em uma cartela'],
    impressos: ['img/produto-papel-seda.svg', 'Ilustração de uma folha de papel impressa'],
    papelaria: ['img/produto-papel-seda.svg', 'Ilustração de uma folha de papel impressa']
  };
  function slugLivre(base, usados) { var s = base || 'produto', n = 2, t = s; while (usados[t]) { t = s + '-' + n; n++; } return t; }
  function novoId(slug) { var id = slug, n = 2; while (EST.produtos[id] || ORIGINAIS[id] || ids().indexOf(id) >= 0) id = slug + '~' + (n++); return id; }

  function novo(d) {
    d = d || {};
    var erros = [];
    if (vazio(d.nome)) erros.push({ campo: 'nome', mensagem: 'Informe o nome do produto.' });
    var catObj = lojaEfetiva().categorias.filter(function (c) { return c.slug === d.categoria; })[0];
    if (!catObj) erros.push({ campo: 'categoria', mensagem: 'Escolha a categoria.' });
    var fotos = Array.isArray(d.fotos) ? d.fotos : (d.foto ? [{ arquivo: d.foto, alt: d.foto_alt || '' }] : []);
    fotos = fotos.map(function (f) { return typeof f === 'string' ? { arquivo: f, alt: '' } : { arquivo: String(f.arquivo || ''), alt: String(f.alt || '') }; });
    if (d.slug && !/^[a-z0-9-]+$/.test(d.slug)) erros.push({ campo: 'slug', mensagem: 'Use só letras minúsculas sem acento, números e hífen.' });
    if (fotos.length > LIMITE_FOTOS_ENVIADAS + 6) erros.push({ campo: 'fotos', mensagem: 'Foto demais.' });
    if (erros.length) return falha('Revise os campos.', 'invalido', erros);
    return transacao(function () {
      var usados = slugsEmUso(null);
      var base = d.slug ? d.slug : slugificar(d.nome);
      if (d.slug && usados[d.slug]) return falha('Este endereço já é usado por outro produto.', 'slug_repetido', [{ campo: 'slug', mensagem: 'Este endereço já é usado por outro produto.' }]);
      var slug = d.slug ? d.slug : slugLivre(base, usados);
      var cods = codigosEmUso(), codigo = slug.replace(/-/g, '_'), n = 2;
      while (cods[codigo]) codigo = slug.replace(/-/g, '_') + '_' + (n++);
      var ilu = ILUSTRACAO_POR_CATEGORIA[d.categoria] || ILUSTRACAO_POR_CATEGORIA.embalagens;
      var minimo = d.minimo == null || d.minimo === '' ? null : Number(d.minimo);
      var a = {
        slug: slug, codigo: codigo, nome: String(d.nome).trim(), categoria: d.categoria, resumo: String(d.resumo || '').trim(), medida: String(d.medida || '').trim(),
        tipo: TIPO_POR_CATEGORIA[d.categoria] || '', uso: [], caracteristicas: [], palavras_chave: [], seo_titulo: '', seo_descricao: '',
        fotos: fotos, destaque: false, combina: [], especificacoes: [],
        ilustracao: ilu[0], ilustracao_alt: ilu[1], ilustracao_w: 480, ilustracao_h: 360, ilustracoes_pecas: null,
        compra: 'orcamento', minimo_personalizado: ehNum(minimo) && minimo >= 1 ? minimo : null, minimo_liso: null, unidade: 'unidade', unidade_plural: 'un.', motor: null
      };
      if (contarEnviadas(a) > LIMITE_FOTOS_ENVIADAS) return falha('No máximo ' + LIMITE_FOTOS_ENVIADAS + ' fotos enviadas por produto.', 'limite_fotos');
      var id = novoId(slug);
      EST.produtos[id] = { publicado: null, rascunho: a, arquivado: false, atualizado_em: agora(), atualizado_por: autorDe(d.autor), em_revisao: null };
      EST.extras.push(id);
      hist(id, 'produto criado (só vitrine, sob orçamento)', d.autor);
      return { ok: true, slug: slug };
    });
  }

  function duplicar(slug, autor) {
    var id = achar(slug); if (id == null) return null;
    var res = transacao(function () {
      var r = regLeitura(id), a = clone(r.rascunho), usados = slugsEmUso(null);
      var base = a.slug + '-copia', novoSlug = slugLivre(base, usados);
      var cods = codigosEmUso(), codigo = novoSlug.replace(/-/g, '_'), n = 2;
      while (cods[codigo]) codigo = novoSlug.replace(/-/g, '_') + '_' + (n++);
      a.slug = novoSlug; a.codigo = codigo; a.nome = a.nome + ' (cópia)'; a.destaque = false;
      if (a.motor) a.motor = motorComSkusNovos(a.motor, null);
      var nid = novoId(novoSlug);
      EST.produtos[nid] = { publicado: null, rascunho: a, arquivado: false, atualizado_em: agora(), atualizado_por: autorDe(autor), em_revisao: null };
      EST.extras.push(nid);
      hist(nid, 'duplicado de "' + r.rascunho.nome + '"', autor);
      return { ok: true, slug: novoSlug };
    });
    return res && res.ok ? res.slug : null;
  }
  function copiarMotor(slugOrigem) {
    var id = achar(slugOrigem); if (id == null) return null;
    var r = regLeitura(id);
    return r.rascunho.motor ? motorComSkusNovos(r.rascunho.motor, null) : null;
  }

  function arquivar(slug, autor) {
    var p = soDono(); if (p) return p;
    var id = achar(slug); if (id == null) return falha('Produto não encontrado.', 'inexistente');
    return transacao(function () { var r = regEscrita(id); r.arquivado = true; r.atualizado_em = agora(); r.atualizado_por = autorDe(autor); hist(id, 'arquivado (some da loja)', autor); return { ok: true }; });
  }
  function desarquivar(slug, autor) {
    var p = soDono(); if (p) return p;
    var id = achar(slug); if (id == null) return falha('Produto não encontrado.', 'inexistente');
    return transacao(function () { var r = regEscrita(id); r.arquivado = false; r.atualizado_em = agora(); r.atualizado_por = autorDe(autor); hist(id, 'desarquivado', autor); return { ok: true }; });
  }
  function descartarRascunho(slug, autor) {
    var id = achar(slug); if (id == null) return falha('Produto não encontrado.', 'inexistente');
    var r0 = regLeitura(id);
    if (!r0.publicado) return falha('Este produto ainda não foi publicado: não há versão anterior para voltar.', 'sem_publicado');
    return transacao(function () {
      var r = regEscrita(id); r.rascunho = clone(r.publicado); r.em_revisao = null; r.atualizado_em = agora(); r.atualizado_por = autorDe(autor);
      hist(id, 'rascunho descartado (voltou ao publicado)', autor);
      return { ok: true };
    });
  }
  function enviarParaRevisao(slug, autor) {
    var id = achar(slug); if (id == null) return falha('Produto não encontrado.', 'inexistente');
    return transacao(function () {
      var r = regEscrita(id); r.em_revisao = { quando: agora(), quem: autorDe(autor) };
      hist(id, 'enviado para revisão', autor);
      return { ok: true };
    });
  }

  function validar(slug, produto) {
    var x = produtoParaValidar(slug, produto); if (!x) return [];
    return verificar(x.a, x.id).filter(function (i) { return !i.ok; }).map(function (i) { return { campo: i.campo, aba: i.aba, mensagem: i.mensagem, bloqueia: i.bloqueia }; });
  }
  function checklist(slug, produto) {
    var x = produtoParaValidar(slug, produto); return x ? verificar(x.a, x.id) : [];
  }

  function publicar(slug, autor) {
    var p = soDono(); if (p) return p;
    var id = achar(slug); if (id == null) return falha('Produto não encontrado.', 'inexistente');
    var r0 = regLeitura(id);
    if (r0.arquivado) return falha('Este produto está arquivado. Desarquive antes de publicar.', 'arquivado');
    var bloqueios = verificar(r0.rascunho, id).filter(function (i) { return !i.ok && i.bloqueia; });
    if (bloqueios.length) {
      return falha('Há ' + bloqueios.length + ' pendência' + (bloqueios.length === 1 ? '' : 's') + ' que impede' + (bloqueios.length === 1 ? '' : 'm') + ' a publicação.', 'pendencias',
        bloqueios.map(function (i) { return { campo: i.campo, aba: i.aba, mensagem: i.mensagem }; }));
    }
    if (ehOnline(r0.rascunho) && PG.Regras) {
      try { PG.Regras.criar(catalogoCom(r0.rascunho)); }
      catch (e) { return falha('O motor de preços não aceitou este produto: ' + (e && e.message || e) + '.', 'motor'); }
    }
    return transacao(function () {
      var r = regEscrita(id);
      r.publicado = clone(r.rascunho); r.em_revisao = null; r.atualizado_em = agora(); r.atualizado_por = autorDe(autor);
      EST.catalogo_versao += 1;
      hist(id, 'publicado (versão ' + EST.catalogo_versao + ' do catálogo)', autor);
      return { ok: true, versao: EST.catalogo_versao, slug: r.publicado.slug };
    });
  }

  // ---------------------------------------------------------------- loja (categorias, destaques, banner, feriados, corte)
  function salvarLoja(cfg, autor) {
    var p = soDono(); if (p) return p;
    cfg = cfg || {};
    var erros = [], atual = lojaEfetiva();
    var cats = Array.isArray(cfg.categorias) ? cfg.categorias : atual.categorias;
    var vistos = {};
    if (!cats.length) erros.push({ campo: 'categorias', mensagem: 'Mantenha ao menos uma categoria.' });
    cats.forEach(function (c, i) {
      if (!c || !/^[a-z0-9-]+$/.test(c.slug || '')) erros.push({ campo: 'categorias.' + i + '.slug', mensagem: 'O código da categoria ' + (i + 1) + ' só pode ter letras minúsculas, números e hífen.' });
      else if (vistos[c.slug]) erros.push({ campo: 'categorias.' + i + '.slug', mensagem: 'A categoria "' + c.slug + '" está repetida.' });
      else vistos[c.slug] = true;
      if (c && vazio(c.nome)) erros.push({ campo: 'categorias.' + i + '.nome', mensagem: 'Informe o nome da categoria ' + (i + 1) + '.' });
    });
    atual.categorias.forEach(function (c) {
      if (!vistos[c.slug] && c.produtos > 0) erros.push({ campo: 'categorias', mensagem: 'A categoria "' + c.nome + '" tem ' + c.produtos + ' produto(s) e não pode ser excluída; só ocultada.' });
    });
    var dest = Array.isArray(cfg.destaques) ? cfg.destaques : atual.destaques;
    if (dest.length > LIMITE_DESTAQUES) erros.push({ campo: 'destaques', mensagem: 'O "Mais pedidos" aceita no máximo ' + LIMITE_DESTAQUES + ' produtos.' });
    dest.forEach(function (s) { var id = achar(s); if (id == null || regLeitura(id).arquivado) erros.push({ campo: 'destaques', mensagem: 'O produto "' + s + '" não existe ou está arquivado.' }); });
    var feriados = Array.isArray(cfg.feriados) ? cfg.feriados : atual.feriados;
    feriados.forEach(function (f, i) {
      var okData = f && /^\d{4}-\d{2}-\d{2}$/.test(f.data || '') && !isNaN(Date.parse(f.data + 'T12:00:00Z'));
      if (!okData) erros.push({ campo: 'feriados.' + i + '.data', mensagem: 'A data do feriado ' + (i + 1) + ' é inválida.' });
      if (!f || vazio(f.nome)) erros.push({ campo: 'feriados.' + i + '.nome', mensagem: 'Informe o nome do feriado ' + (i + 1) + '.' });
    });
    var corte = cfg.corte || atual.corte;
    Object.keys(corte).forEach(function (fila) { if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(corte[fila])) erros.push({ campo: 'corte.' + fila, mensagem: 'O horário de corte de ' + nomeFila(fila) + ' deve ser HH:MM.' }); });
    var banner = cfg.banner || atual.banner;
    if (banner && vazio(banner.titulo)) erros.push({ campo: 'banner.titulo', mensagem: 'Informe o título do banner.' });
    if (erros.length) return falha('Revise os campos da loja.', 'invalido', erros);
    return transacao(function () {
      EST.loja = {
        categorias: cats.map(function (c, i) { return { slug: c.slug, nome: String(c.nome).trim(), resumo: String(c.resumo || '').trim(), foto: String(c.foto || ''), ordem: i + 1, visivel: c.visivel !== false }; }),
        destaques: dest.slice(), banner: { foto: String(banner.foto || ''), titulo: String(banner.titulo).trim() },
        feriados: feriados.map(function (f) { return { data: f.data, nome: String(f.nome).trim(), tipo: f.tipo || 'recesso_operacional' }; })
          .sort(function (x, y) { return x.data < y.data ? -1 : x.data > y.data ? 1 : 0; }),
        corte: clone(corte)
      };
      hist('__loja', 'configurações da loja salvas', autor);
      return { ok: true };
    });
  }

  // ---------------------------------------------------------------- backup, restauração e histórico
  function exportar() {
    return JSON.stringify({ formato: 'pg-admin-catalogo', versao: 1, exportado_em: agora(), estado: EST }, null, 1);
  }
  function importar(json) {
    var p = soDono(); if (p) return p;
    var o;
    try { o = typeof json === 'string' ? JSON.parse(json) : json; } catch (e) { return falha('O arquivo não é um JSON válido.', 'invalido'); }
    if (!o || o.formato !== 'pg-admin-catalogo' || !o.estado || o.estado.v !== 1 || typeof o.estado.produtos !== 'object') return falha('Este arquivo não é um backup do catálogo do admin.', 'invalido');
    var e = o.estado, erro = null;
    Object.keys(e.produtos).forEach(function (k) {
      var r = e.produtos[k];
      if (!r || !r.rascunho || typeof r.rascunho.slug !== 'string' || !Array.isArray(r.rascunho.fotos)) erro = 'O backup tem um produto com dados incompletos (' + k + ').';
    });
    if (erro) return falha(erro, 'invalido');
    var extras = Array.isArray(e.extras) ? e.extras : [];
    for (var i = 0; i < extras.length; i++) if (!e.produtos[extras[i]]) return falha('O backup lista um produto novo que não está nos dados.', 'invalido');
    return transacao(function () {
      EST = clone(e);
      if (!Array.isArray(EST.extras)) EST.extras = [];
      if (!EST.historico) EST.historico = {};
      if (!ehNum(EST.catalogo_versao)) EST.catalogo_versao = BASE.versao;
      hist('__loja', 'catálogo importado de um backup', null);
      return { ok: true, produtos: Object.keys(EST.produtos).length };
    });
  }
  function restaurarOriginal() {
    var p = soDono(); if (p) return p;
    PG.Estado.apagar(CHAVE);
    EST = padrao();
    reaplicar();
    return { ok: true };
  }
  function historico(slug) {
    var id = slug === '__loja' ? '__loja' : achar(slug);
    return id == null ? [] : clone(EST.historico[id] || []);
  }

  // ---------------------------------------------------------------- fotos enviadas: reduz no canvas (960 px, JPEG 0,8)
  function reduzirFoto(arquivo) {
    return new Promise(function (resolve, reject) {
      if (!arquivo || !/^image\//.test(arquivo.type || '')) { reject(new Error('Escolha um arquivo de imagem (JPG, PNG ou WebP).')); return; }
      var leitor = new FileReader();
      leitor.onerror = function () { reject(new Error('Não foi possível ler a foto.')); };
      leitor.onload = function () {
        var img = new Image();
        img.onerror = function () { reject(new Error('Não foi possível abrir a foto.')); };
        img.onload = function () {
          var maior = Math.max(img.naturalWidth, img.naturalHeight), esc = maior > 960 ? 960 / maior : 1;
          var c = document.createElement('canvas');
          c.width = Math.max(1, Math.round(img.naturalWidth * esc)); c.height = Math.max(1, Math.round(img.naturalHeight * esc));
          var g = c.getContext('2d');
          g.fillStyle = '#ffffff'; g.fillRect(0, 0, c.width, c.height);
          g.drawImage(img, 0, 0, c.width, c.height);
          resolve(c.toDataURL('image/jpeg', 0.8));
        };
        img.src = leitor.result;
      };
      leitor.readAsDataURL(arquivo);
    });
  }

  // ================================================================ API pública
  PG.Admin = {
    listar: listar, obter: obter, salvarRascunho: salvarRascunho, novo: novo, duplicar: duplicar, arquivar: arquivar, desarquivar: desarquivar,
    validar: validar, checklist: checklist, publicar: publicar, descartarRascunho: descartarRascunho, enviarParaRevisao: enviarParaRevisao,
    historico: historico, perfil: perfil, definirPerfil: definirPerfil, rotuloPerfil: function (p) { return ROTULO_PERFIL[p || perfil()] || ''; },
    loja: lojaEfetiva, salvarLoja: salvarLoja,
    precos: {
      modeloCsv: modeloCsv, ler: lerPrecos, aplicar: aplicarPrecos, reajustar: reajustar, simularReajuste: simularReajuste,
      lerPreco: lerPreco, formatarCsv: formatarPrecoCsv
    },
    exportar: exportar, importar: importar, restaurarOriginal: restaurarOriginal,
    // extras que as telas do admin reaproveitam
    motorVazio: motorVazio, copiarMotor: copiarMotor, slugificar: slugificar,
    catalogoParaSimulacao: function (slug, produto) { var x = produtoParaValidar(slug, produto); return x ? catalogoCom(x.a) : null; },
    fotos: { biblioteca: function () { return clone(BIBLIOTECA); }, reduzir: reduzirFoto, limite: LIMITE_FOTOS_ENVIADAS, mensagemSemEspaco: MSG_SEM_ESPACO },
    versao: function () { return EST.catalogo_versao; }, modoPrevia: function () { return MODO_PREVIA; },
    aplicarPublicado: reaplicar,
    nomeFila: nomeFila,
    // abre a loja já recarregada (o índice de busca e o motor da aba atual só se refazem ao carregar a página)
    irParaLoja: function (hash) { location.hash = hash || '#/'; location.reload(); }
  };

  // ---------------------------------------------------------------- início
  carregar();
  reaplicar();
  PG.Estado.aoMudar(function (k, v, deOutraAba) {
    if (k === CHAVE && deOutraAba) { carregar(); reaplicar(); }
  });

  // moldura do admin: esconde cabeçalho, rodapé e WhatsApp (css/admin.css) enquanto o hash é de #/admin
  function ehAdmin() { return /^#\/admin(?:[\/?]|$)/.test(location.hash); }
  function marcarModoAdmin() { if (document.body) document.body.classList.toggle('modo-admin', ehAdmin()); }
  marcarModoAdmin();

  // pré-visualização do rascunho: faixa no topo; sair da prévia (ou entrar nela) recarrega para voltar ao publicado
  if (MODO_PREVIA && document.body) {
    var link = document.createElement('link');
    link.rel = 'stylesheet'; link.href = 'css/admin.css';
    document.head.appendChild(link);
    var faixa = document.createElement('div');
    faixa.className = 'faixa-previa'; faixa.setAttribute('role', 'status');
    faixa.innerHTML = '<div class="container"><p><strong>Pré-visualização do rascunho.</strong> A loja ainda mostra a versão publicada.</p></div>';
    document.body.insertBefore(faixa, document.body.firstChild);
    document.body.classList.add('modo-previa');
  }
  window.addEventListener('hashchange', function () {
    var quer = /[?&]previa=1(?:&|$)/.test(location.hash);
    if (quer !== MODO_PREVIA) { location.reload(); return; }
    marcarModoAdmin();
  });
})();
