/* Admin do catálogo, editor do produto (#/admin/produto/:slug). Parte B da R3.
   Usa só PG.Admin (js/admin-dados.js) e PG.AdminUI (js/telas/admin-comum.js). Preços, ajustes e faixas só são editáveis pelo Dono.

   Abas (ARIA tabs, estado em ?aba=): Vitrine · Venda · Opções · Preços · Prazo e peso · Arte · Publicar.
   Produto sob orçamento mostra só Vitrine, Venda e Publicar.
   O editor trabalha numa cópia do rascunho (S.obj). "Salvar rascunho" grava com PG.Admin.salvarRascunho; "Publicar" só passa pelo checklist de PG.Admin.
   Sair com alterações não salvas pede confirmação (clique em link, voltar do navegador, recarregar/fechar a página). */
(function () {
  'use strict';
  var U = function () { return PG.AdminUI; };
  var A = function () { return PG.Admin; };
  var esc = function (s) { return PG.AdminUI.esc(s); };
  var D = document;
  var S = null;   // estado do editor aberto

  var ABAS = [['vitrine', 'Vitrine'], ['venda', 'Venda'], ['opcoes', 'Opções'], ['precos', 'Preços'], ['prazo', 'Prazo e peso'], ['arte', 'Arte'], ['publicar', 'Publicar']];
  var NOME_ABA = {}; ABAS.forEach(function (a) { NOME_ABA[a[0]] = a[1]; });
  var SO_ONLINE = { opcoes: 1, precos: 1, prazo: 1, arte: 1 };
  var MAX_FOTOS = 6, MAX_CARACT = 6, LIMITE_PRAZO_CAMPOS = 12;
  var FORMATOS = [['pdf', 'PDF'], ['ai', 'AI (Illustrator)'], ['indd', 'INDD (InDesign)'], ['canva', 'Canva']];
  var ORIENTACOES = [['unica', 'Única'], ['horizontal', 'Horizontal'], ['vertical', 'Vertical']];
  var ESCOPOS = [['variante', 'Só desta variante'], ['conjunto', 'Conjunto (todas as peças)']];

  // ================================================================ utilidades
  function clone(x) { return x === undefined ? undefined : JSON.parse(JSON.stringify(x)); }
  function canon(x) {
    if (Array.isArray(x)) return x.map(canon);
    if (x && typeof x === 'object') { var o = {}; Object.keys(x).sort().forEach(function (k) { if (x[k] !== undefined) o[k] = canon(x[k]); }); return o; }
    return x;
  }
  function um(v) { return Array.isArray(v) ? (v[0] == null ? '' : String(v[0])) : (v == null ? '' : String(v)); }
  function idn(p) { S.n = (S.n || 0) + 1; return 'ed-' + p + '-' + S.n; }
  function cssEsc(s) { return (window.CSS && CSS.escape) ? CSS.escape(s) : String(s).replace(/["\\]/g, '\\$&'); }
  function inteiro(t) { var s = String(t == null ? '' : t).replace(/[\s.]/g, ''); return /^\d+$/.test(s) ? Number(s) : null; }
  function decimal(t) { var s = String(t == null ? '' : t).trim(); return s === '' ? null : A().precos.lerPreco(s); }
  function numTexto(n) { return n == null || n === '' ? '' : String(n).replace('.', ','); }
  function attrs(d) { var s = ''; Object.keys(d || {}).forEach(function (k) { s += ' data-' + k + '="' + esc(d[k]) + '"'; }); return s; }
  function nd(el, k) { var v = el.getAttribute('data-' + k); return v == null || v === '' ? null : Number(v); }
  function hora() { return new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }); }
  function pct(v) { return v == null ? '' : (v > 0 ? '+' : '') + String(v).replace('.', ',') + '%'; }
  function moedaUn(n) { return n == null ? '' : 'R$ ' + Number(n).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 4 }); }
  function ehDono() { return A().perfil() === 'dono'; }
  function M() { return S.obj.motor; }
  function ehOnline() { return !!S && S.obj.compra === 'online' && !!S.obj.motor; }
  function sujo() { return !!S && S.ativo && !S.descartar && JSON.stringify(S.obj) !== S.base; }
  function painelEl(aba) { return S.raiz.querySelector('#painel-' + aba); }
  function btnIcone(acao, ico, rotulo, dados, desab, dir) {
    return '<button type="button" class="botao-icone botao-icone--borda" data-acao="' + acao + '"' + attrs(dados) + (dir ? ' data-dir="' + dir + '"' : '') +
      ' aria-label="' + esc(rotulo) + '" title="' + esc(rotulo) + '"' + (desab ? ' aria-disabled="true"' : '') + '>' + U().icone(ico) + '</button>';
  }
  function btnTexto(acao, rotulo, dados, extra, classe) {
    return '<button type="button" class="botao ' + (classe || 'botao--secundario') + ' botao--compacto" data-acao="' + acao + '"' + attrs(dados) + (extra || '') + '>' + rotulo + '</button>';
  }
  // checkbox ou radio com área de toque de 44 px (o desenho visível fica no span irmão)
  function marca(tipo, nome, dados, marcado, rotuloAria, extra) {
    return '<span class="editor-marca"><input type="' + tipo + '"' + (nome ? ' name="' + esc(nome) + '"' : '') + attrs(dados) + (marcado ? ' checked' : '') + (extra || '') +
      ' aria-label="' + esc(rotuloAria) + '"><span class="editor-marca__caixa editor-marca__caixa--' + tipo + '" aria-hidden="true"></span></span>';
  }
  function escolha(tipo, nome, dados, marcado, texto, ajuda, extra) {
    return '<label class="editor-escolha"><span class="editor-marca"><input type="' + tipo + '"' + (nome ? ' name="' + esc(nome) + '"' : '') + attrs(dados) + (marcado ? ' checked' : '') + (extra || '') +
      '><span class="editor-marca__caixa editor-marca__caixa--' + tipo + '" aria-hidden="true"></span></span>' +
      '<span class="editor-escolha__texto">' + texto + (ajuda ? '<small>' + ajuda + '</small>' : '') + '</span></label>';
  }
  function campo(id, rotulo, controle, ajuda, op) {
    op = op || {};
    return '<div class="campo' + (op.classe ? ' ' + op.classe : '') + '"><label class="campo__rotulo" for="' + id + '">' + rotulo + (op.opcional ? ' <span class="campo__opcional">(opcional)</span>' : '') + '</label>' +
      controle + (ajuda ? '<p class="campo__ajuda" id="' + id + '-aj">' + ajuda + '</p>' : '') + '</div>';
  }
  function ajudaDe(id, ajuda) { return ajuda ? ' aria-describedby="' + id + '-aj"' : ''; }
  function entrada(id, f, valor, op) {
    op = op || {};
    return '<input class="entrada' + (op.classe ? ' ' + op.classe : '') + '" type="' + (op.tipo || 'text') + '" id="' + id + '" data-f="' + f + '"' + attrs(op.dados) +
      (op.campo ? ' data-campo="' + esc(op.campo) + '"' : '') + ' value="' + esc(valor) + '"' + (op.maxlength ? ' maxlength="' + op.maxlength + '"' : '') +
      (op.inputmode ? ' inputmode="' + op.inputmode + '"' : '') + (op.aria ? ' aria-label="' + esc(op.aria) + '"' : '') + (op.obrig ? ' aria-required="true"' : '') +
      ' autocomplete="off"' + (op.ajuda ? ajudaDe(id, true) : '') + (op.somenteLeitura ? ' readonly aria-readonly="true"' : '') + '>';
  }
  function selecao(id, f, itens, atual, op) {
    op = op || {};
    return '<select class="entrada' + (op.classe ? ' ' + op.classe : '') + '" id="' + id + '" data-f="' + f + '"' + attrs(op.dados) + (op.campo ? ' data-campo="' + esc(op.campo) + '"' : '') +
      (op.aria ? ' aria-label="' + esc(op.aria) + '"' : '') + (op.obrig ? ' aria-required="true"' : '') + (op.ajuda ? ajudaDe(id, true) : '') + (op.desab ? ' disabled' : '') + '>' +
      itens.map(function (it) { return it.grupo ? '<optgroup label="' + esc(it.grupo) + '">' + it.itens.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (o[0] === atual ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</optgroup>' :
        '<option value="' + esc(it[0]) + '"' + (it[0] === atual ? ' selected' : '') + '>' + esc(it[1]) + '</option>'; }).join('') + '</select>';
  }

  // ================================================================ estrutura do motor (partes, atributos, opções, variantes)
  function opsValidas(at) { return (at.opcoes || []).filter(function (o) { return o.codigo; }); }
  function estrut(pt) { return (pt.atributos || []).filter(function (a) { return a.papel === 'estrutural' && a.chave && opsValidas(a).length; }); }
  function padraoDe(at) { var o = opsValidas(at).filter(function (x) { return x.padrao; })[0] || opsValidas(at)[0]; return o ? o.codigo : null; }
  function comboKey(arr) { return (arr || []).slice().sort().join('|'); }
  function combos(pt) {
    var lista = [[]], excedeu = false;
    estrut(pt).forEach(function (at) {
      var nova = [];
      lista.forEach(function (base) { opsValidas(at).forEach(function (o) { nova.push(base.concat(o.codigo)); }); });
      lista = nova;
      if (lista.length > 400) { excedeu = true; lista = lista.slice(0, 400); }
    });
    return { lista: lista, excedeu: excedeu };
  }
  function achaOpcao(cod) {
    var r = null;
    M().partes.forEach(function (pt) { (pt.atributos || []).forEach(function (at) { (at.opcoes || []).forEach(function (o) { if (o.codigo === cod) r = { o: o, at: at, pt: pt }; }); }); });
    return r;
  }
  function rotuloCombo(pt, cods) {
    var l = cods.map(function (c) { var x = achaOpcao(c); return x ? (x.o.rotulo_curto || x.o.rotulo || c) : c; });
    return (M().partes.length > 1 ? (pt.nome || pt.codigo) + ': ' : '') + (l.join(' · ') || pt.nome || 'Produto');
  }
  function todasOpcoes() {
    var l = [];
    M().partes.forEach(function (pt) {
      (pt.atributos || []).forEach(function (at) {
        opsValidas(at).forEach(function (o) { l.push({ codigo: o.codigo, rotulo: o.rotulo || o.codigo, atributo: at.rotulo || at.chave, parte: pt.nome || pt.codigo, papel: at.papel }); });
      });
    });
    return l;
  }
  function itensOpcoes(somenteAdicionais, extraCodigo) {
    var grupos = [], porGrupo = {}, multi = M().partes.length > 1;
    todasOpcoes().forEach(function (x) {
      if (somenteAdicionais && x.papel !== 'adicional' && x.codigo !== extraCodigo) return;
      var g = (multi ? x.parte + ' · ' : '') + x.atributo;
      if (!porGrupo[g]) { porGrupo[g] = { grupo: g, itens: [] }; grupos.push(porGrupo[g]); }
      porGrupo[g].itens.push([x.codigo, x.rotulo]);
    });
    return [['', 'Escolha uma opção']].concat(grupos);
  }
  function codigosUsados() { var m = {}; todasOpcoes().forEach(function (o) { m[o.codigo] = true; }); return m; }
  function gerarCodigo(rotulo, usados, fallback) {
    var base = A().slugificar(rotulo).replace(/-/g, '_') || fallback, c = base, n = 2;
    while (usados[c]) c = base + '_' + n++;
    return c;
  }
  function skusDaLoja() {
    var m = {};
    A().listar().forEach(function (l) {
      if (l.venda !== 'online' || l.id === S.dado.id) return;
      var d = A().obter(l.slug); if (!d) return;
      [d.publicado, d.rascunho].forEach(function (a) { if (a && a.motor) a.motor.partes.forEach(function (pt) { (pt.variantes || []).forEach(function (v) { m[v.sku] = true; }); }); });
    });
    return m;
  }
  function skusUsados() {
    var m = skusDaLoja();
    M().partes.forEach(function (pt) { (pt.variantes || []).forEach(function (v) { if (v.sku) m[v.sku] = true; }); });
    return m;
  }
  function sigla(c) { return String(c).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 3) || 'X'; }
  function skuSugerido(pt, combo, usados) {
    var ini = String(S.obj.codigo || 'P').split(/[_-]/).map(function (w) { return w.charAt(0); }).join('').toUpperCase() || 'P';
    var p = [ini]; if (M().partes.length > 1) p.push(sigla(pt.codigo));
    combo.forEach(function (c) { p.push(sigla(c)); });
    var sku = p.join('-'), t = sku, n = 2;
    while (usados[t]) t = sku + '-' + n++;
    usados[t] = true;
    return t;
  }
  function acharVariante(pt, key) { var r = null; (pt.variantes || []).forEach(function (v) { if (comboKey(v.opcoes) === key) r = v; }); return r; }

  function sincronizarPacotes() {
    var ats = [];
    M().partes.forEach(function (pt) { (pt.atributos || []).forEach(function (at) { if (at.chave && opsValidas(at).length) ats.push(at); }); });
    (M().pacotes || []).forEach(function (pk) {
      pk.opcoes = ats.map(function (at) {
        var ex = (pk.opcoes || []).filter(function (c) { return opsValidas(at).some(function (o) { return o.codigo === c; }); })[0];
        return ex || padraoDe(at);
      });
    });
  }
  // mantém as variantes de acordo com as opções estruturais: completa, remove sobras e cria as combinações novas (as lacunas antigas continuam desligadas)
  function reconciliar() {
    if (!ehOnline()) return;
    var m = M(), usados = skusUsados();
    m.partes.forEach(function (pt, i) {
      pt.ordem = i + 1;
      (pt.atributos || []).forEach(function (a, j) { a.ordem = j + 1; (a.opcoes || []).forEach(function (o, k) { o.ordem = k + 1; }); });
    });
    m.partes.forEach(function (pt) {
      if (!pt.codigo) return;
      var estr = estrut(pt), validos = {};
      estr.forEach(function (at) { opsValidas(at).forEach(function (o) { validos[o.codigo] = at.chave; }); });
      var vs = pt.variantes || [];
      vs.forEach(function (v) {
        var porAt = {};
        (v.opcoes || []).forEach(function (c) { if (validos[c] && !porAt[validos[c]]) porAt[validos[c]] = c; });
        v.opcoes = estr.map(function (at) { return porAt[at.chave] || padraoDe(at); });
        if (!v.sku) v.sku = skuSugerido(pt, v.opcoes, usados);
        if (!v.precos || typeof v.precos !== 'object') v.precos = {};
      });
      var vistos = {}, unicos = [];
      vs.forEach(function (v) { var k = comboKey(v.opcoes); if (vistos[k]) return; vistos[k] = v; unicos.push(v); });
      var conhecidas = {}; unicos.forEach(function (v) { v.opcoes.forEach(function (c) { conhecidas[c] = true; }); });
      var cb = combos(pt);
      if (!cb.excedeu) cb.lista.forEach(function (c) {
        if (vistos[comboKey(c)]) return;
        if (!c.some(function (x) { return !conhecidas[x]; })) return;
        var v = { sku: skuSugerido(pt, c, usados), opcoes: c, precos: {} };
        unicos.push(v); vistos[comboKey(c)] = v;
      });
      var ordem = cb.lista.map(comboKey);
      unicos.sort(function (a, b) { return ordem.indexOf(comboKey(a.opcoes)) - ordem.indexOf(comboKey(b.opcoes)); });
      pt.variantes = unicos;
    });
    var skus = {};
    m.partes.forEach(function (pt) { (pt.variantes || []).forEach(function (v) { skus[v.sku] = true; }); });
    ['logistica', 'superficies'].forEach(function (k) { Object.keys(m[k] || {}).forEach(function (s) { if (!skus[s]) delete m[k][s]; }); });
    m.gabaritos = (m.gabaritos || []).filter(function (g) { return skus[g.sku]; });
    sincronizarPacotes();
  }
  function limparReferencias(cod) {
    var m = M();
    m.ajustes = (m.ajustes || []).filter(function (x) { return x.opcao !== cod; });
    m.incompativeis = (m.incompativeis || []).filter(function (x) { return x.a !== cod && x.b !== cod; });
    m.regras_quantidade = (m.regras_quantidade || []).filter(function (x) { return x.opcao !== cod; });
    m.partes.forEach(function (pt) { pt.variantes = (pt.variantes || []).filter(function (v) { return (v.opcoes || []).indexOf(cod) < 0; }); });
  }
  function variantesAtivas() {
    var l = [];
    M().partes.forEach(function (pt) { (pt.variantes || []).forEach(function (v) { if (v.ativa !== false) l.push({ pt: pt, v: v }); }); });
    return l;
  }
  function renomearSku(velho, novo) {
    var m = M();
    m.partes.forEach(function (pt) { (pt.variantes || []).forEach(function (v) { if (v.sku === velho) v.sku = novo; }); });
    ['logistica', 'superficies'].forEach(function (k) { if (m[k] && m[k][velho] !== undefined) { m[k][novo] = m[k][velho]; delete m[k][velho]; } });
    (m.gabaritos || []).forEach(function (g) { if (g.sku === velho) g.sku = novo; });
  }

  // ================================================================ mensagens, erros e resumo
  function estadoMsg(t) {
    var el = S.raiz.querySelector('[data-estado]'); if (!el) return;
    el.textContent = ''; setTimeout(function () { if (S && S.ativo) el.textContent = t; }, 40);
  }
  function itensResumo(lista) {
    var cap = 12, mais = lista.length - cap;
    var li = lista.slice(0, cap).map(function (e) {
      var pre = e.aba && NOME_ABA[e.aba] ? '<span class="editor-resumo__aba">' + esc(NOME_ABA[e.aba]) + ':</span> ' : '';
      return '<li>' + (e.aba || e.campo ? '<a href="#" data-editor-ir="' + esc(e.campo || '') + '" data-aba="' + esc(e.aba || '') + '">' + pre + esc(e.mensagem) + '</a>' : pre + esc(e.mensagem)) + '</li>';
    }).join('');
    if (mais > 0) li += '<li>E mais ' + mais + ' ' + (mais === 1 ? 'item' : 'itens') + '. Veja todos na aba <a href="#" data-editor-ir="" data-aba="publicar">Publicar</a>.</li>';
    return '<ul>' + li + '</ul>';
  }
  function mostrarResumo(tipo, titulo, lista, alerta) {
    var el = S.raiz.querySelector('[data-resumo]');
    el.innerHTML = '<div class="alerta alerta--' + tipo + ' editor-resumo' + (tipo === 'erro' ? ' admin-resumo-erros' : '') + '" role="' + (alerta ? 'alert' : 'status') + '" tabindex="-1" data-resumo-erros>' +
      U().icone(tipo) + '<div><p class="alerta__titulo">' + esc(titulo) + '</p>' + (lista && lista.length ? itensResumo(lista) : '') + '</div></div>';
    return el.firstElementChild;
  }
  function limparResumo() { var el = S.raiz.querySelector('[data-resumo]'); if (el) el.innerHTML = ''; }
  function abaDoCampo(campo) {
    if (/^(nome|categoria|resumo|slug|fotos|seo_|caracteristicas)/.test(campo)) return 'vitrine';
    if (/^(preco:|faixas|precos)/.test(campo)) return 'precos';
    if (/^(peso:|prazo:|prazos|pesos|producao)/.test(campo)) return 'prazo';
    if (campo === 'compra') return 'venda';
    return ehOnline() ? 'opcoes' : 'vitrine';
  }
  function marcarErro(el, msg) {
    if (!el.id) el.id = idn('c');
    if (el.closest('.campo')) { U().campoComErro(el, msg); return; }
    var id = el.id + '-erro', p = D.getElementById(id);
    if (!p) { p = D.createElement('p'); p.className = 'editor-erro-celula'; p.id = id; el.insertAdjacentElement('afterend', p); }
    p.textContent = msg;
    el.setAttribute('aria-invalid', 'true');
    var d = (el.getAttribute('aria-describedby') || '').split(' ').filter(Boolean);
    if (d.indexOf(id) < 0) d.push(id);
    el.setAttribute('aria-describedby', d.join(' '));
  }
  function limparErro(el) {
    if (!el.hasAttribute('aria-invalid')) return;
    if (el.closest('.campo')) { U().campoSemErro(el); return; }
    var id = el.id + '-erro', p = D.getElementById(id); if (p) p.remove();
    el.removeAttribute('aria-invalid');
    var d = (el.getAttribute('aria-describedby') || '').split(' ').filter(function (x) { return x && x !== id; });
    if (d.length) el.setAttribute('aria-describedby', d.join(' ')); else el.removeAttribute('aria-describedby');
  }
  function chaveErro(aba, campo) { return aba + '|' + campo; }
  function aplicarErros(painel, aba) {
    Object.keys(S.erros).forEach(function (k) {
      var i = k.indexOf('|'); if (k.slice(0, i) !== aba) return;
      var el = painel.querySelector('[data-campo="' + cssEsc(k.slice(i + 1)) + '"]');
      if (el && /^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName)) marcarErro(el, S.erros[k]);
    });
  }
  function registrarErros(lista) {
    S.erros = {};
    lista.forEach(function (e) { var aba = e.aba || abaDoCampo(e.campo || ''); S.erros[chaveErro(aba, e.campo || '')] = e.mensagem; });
    ABAS.forEach(function (a) { if (S.renderizado[a[0]]) aplicarErros(painelEl(a[0]), a[0]); });
  }
  function desmarcarErroDe(el) {
    if (!el.hasAttribute('data-campo')) return;
    var painel = el.closest('[role="tabpanel"]'); if (!painel) return;
    var k = chaveErro(painel.getAttribute('data-aba'), el.getAttribute('data-campo'));
    if (S.erros[k]) { delete S.erros[k]; limparErro(el); }
  }

  // ================================================================ topo, abas e contadores
  function hashEditor(aba) { return PG.Rotas.montar('/admin/produto/' + encodeURIComponent(S.slug), { aba: aba || S.aba }); }
  function abaVisivel(aba) { return !SO_ONLINE[aba] || ehOnline(); }
  function atualizarTopo() {
    var R = S.raiz, P = S.obj;
    R.querySelector('[data-titulo]').textContent = P.nome || 'Produto sem nome';
    R.querySelector('[data-migalha]').textContent = P.nome || 'Produto sem nome';
    R.querySelector('[data-selos]').innerHTML = U().selo(S.dado.status) + ' ' + U().seloVenda(ehOnline() ? 'online' : 'orcamento') + (S.dado.em_revisao ? ' ' + U().seloRevisao() : '');
    R.querySelector('[data-sujo]').textContent = sujo() ? 'Há alterações que ainda não foram salvas no rascunho.' : '';
    var dono = ehDono(), emPublicar = S.aba === 'publicar';
    R.querySelectorAll('[data-acao="publicar"]').forEach(function (b) {
      var topo = b.hasAttribute('data-publicar-topo');
      b.textContent = dono ? 'Publicar' : 'Enviar para revisão';
      b.className = 'botao ' + (topo ? (emPublicar ? 'botao--secundario' : 'botao--primario') : 'botao--primario');
    });
    R.querySelector('[data-arquivado]').hidden = !S.dado.arquivado;
    ABAS.forEach(function (a) {
      var t = R.querySelector('#aba-' + a[0]); if (t) t.hidden = !abaVisivel(a[0]);
    });
  }
  function contarPendencias() {
    var itens = []; try { itens = A().checklist(S.slug, S.obj) || []; } catch (e) { itens = []; }
    S.itens = itens;
    var n = {}, total = 0;
    itens.forEach(function (i) { if (!i.ok && i.bloqueia) { n[i.aba] = (n[i.aba] || 0) + 1; total++; } });
    n.publicar = total;
    return n;
  }
  function atualizarContadores() {
    var n = contarPendencias();
    ABAS.forEach(function (a) {
      var el = S.raiz.querySelector('[data-n-aba="' + a[0] + '"]'); if (!el) return;
      var q = n[a[0]] || 0;
      el.innerHTML = q ? '<span class="selo selo--aviso editor-aba__n">' + q + '<span class="visualmente-oculto"> ' + (q === 1 ? 'pendência' : 'pendências') + '</span></span>' : '';
    });
  }
  function agendarEstado() {
    clearTimeout(S.timer);
    S.timer = setTimeout(function () { if (!S || !S.ativo) return; atualizarTopo(); atualizarContadores(); }, 350);
  }
  function tocar() {
    ABAS.forEach(function (a) { if (a[0] !== S.aba) S.obsoleto[a[0]] = true; });
    agendarEstado();
  }
  function ativarAba(aba, op) {
    op = op || {};
    if (!abaVisivel(aba) || !NOME_ABA[aba]) aba = 'vitrine';
    S.aba = aba;
    ABAS.forEach(function (a) {
      var t = S.raiz.querySelector('#aba-' + a[0]), p = painelEl(a[0]), ativa = a[0] === aba;
      t.setAttribute('aria-selected', ativa ? 'true' : 'false'); t.tabIndex = ativa ? 0 : -1; p.hidden = !ativa;
    });
    if (!S.renderizado[aba] || S.obsoleto[aba]) desenharPainel(aba);
    S.hashAtual = hashEditor();
    if (location.hash !== S.hashAtual) history.replaceState(null, '', S.hashAtual);
    atualizarTopo();
    if (op.foco) { var t = S.raiz.querySelector('#aba-' + aba); if (t) t.focus(); }
  }
  function irParaCampo(campo, aba) {
    if (aba && NOME_ABA[aba]) ativarAba(aba);
    var painel = painelEl(S.aba);
    var el = campo ? painel.querySelector('[data-campo="' + cssEsc(campo) + '"]') : null;
    if (!el) el = painel.querySelector('.editor-painel__titulo');
    if (el) { el.scrollIntoView({ block: 'center' }); el.focus({ preventScroll: true }); }
  }

  // ================================================================ painel Vitrine
  function htmlLinhaCaract(i, texto, total) {
    var id = idn('car');
    return '<li class="editor-item"><div class="campo"><label class="campo__rotulo" for="' + id + '">Característica ' + (i + 1) + '</label>' +
      entrada(id, 'caract', texto, { dados: { i: i }, maxlength: 60 }) + '</div><div class="editor-item__acoes">' +
      btnIcone('caract-sobe', 'seta-baixo', 'Subir a característica ' + (i + 1), { i: i, foco: 'caract-sobe-' + i }, i === 0, 'cima') +
      btnIcone('caract-desce', 'seta-baixo', 'Descer a característica ' + (i + 1), { i: i, foco: 'caract-desce-' + i }, i === total - 1) +
      btnIcone('caract-remove', 'lixeira', 'Remover a característica ' + (i + 1), { i: i }, false) + '</div></li>';
  }
  function htmlCaracts() {
    var P = S.obj, n = P.caracteristicas.length;
    return '<ol class="editor-itens" data-lista="caract">' + P.caracteristicas.map(function (t, i) { return htmlLinhaCaract(i, t, n); }).join('') + '</ol>' +
      '<button type="button" class="botao botao--secundario botao--compacto" data-acao="caract-add" data-campo="caracteristicas"' + (n >= MAX_CARACT ? ' aria-disabled="true"' : '') + '>Adicionar característica</button>' +
      (n >= MAX_CARACT ? '<p class="campo__ajuda">O máximo é ' + MAX_CARACT + ' características.</p>' : '');
  }
  function htmlFotos() {
    var P = S.obj, n = P.fotos.length;
    var li = P.fotos.map(function (f, i) {
      var capa = i === 0 ? '<span class="selo selo--info">Capa</span>' : (i === 1 ? '<span class="selo selo--neutro">Aparece ao passar o mouse</span>' : '');
      var idAlt = idn('alt');
      var img = f.arquivo ? '<img src="' + esc(PG.foto(f.arquivo, 480)) + '" alt="" width="96" height="96">' : '<span class="editor-foto__vazia">Sem imagem</span>';
      var origem = /^data:/.test(f.arquivo) ? 'Foto enviada deste computador' : (f.arquivo ? 'Biblioteca: ' + esc(f.arquivo) : '');
      return '<li class="editor-foto"><div class="editor-foto__img">' + img + '</div><div class="editor-foto__corpo">' +
        '<p class="editor-foto__titulo"><strong>Foto ' + (i + 1) + '</strong> ' + capa + '</p>' + (origem ? '<p class="pequeno suave">' + origem + '</p>' : '') +
        '<div class="campo">' + '<label class="campo__rotulo" for="' + idAlt + '">Texto alternativo da foto ' + (i + 1) + '</label>' +
        entrada(idAlt, 'foto-alt', f.alt, { dados: { i: i }, campo: 'fotos.' + i + '.alt', maxlength: 140, obrig: true }) + '</div></div>' +
        '<div class="editor-foto__acoes">' +
        btnIcone('foto-sobe', 'seta-baixo', 'Subir a foto ' + (i + 1), { i: i, foco: 'foto-sobe-' + i }, i === 0, 'cima') +
        btnIcone('foto-desce', 'seta-baixo', 'Descer a foto ' + (i + 1), { i: i, foco: 'foto-desce-' + i }, i === n - 1) +
        '<button type="button" class="botao-icone botao-icone--borda" data-acao="foto-troca" data-i="' + i + '" data-campo="fotos.' + i + '.arquivo" aria-label="Trocar a foto ' + (i + 1) + '" title="Trocar a foto ' + (i + 1) + '">' + U().icone('editar') + '</button>' +
        btnIcone('foto-remove', 'lixeira', 'Remover a foto ' + (i + 1), { i: i }, n === 1) + '</div></li>';
    }).join('');
    return '<ol class="editor-fotos">' + li + '</ol><div class="campo"><button type="button" class="botao botao--secundario" data-acao="foto-add" data-campo="fotos" id="' + idn('fadd') + '"' + (n >= MAX_FOTOS ? ' aria-disabled="true"' : '') + '>Adicionar foto</button>' +
      '<p class="campo__ajuda">' + (n >= MAX_FOTOS ? 'O máximo é ' + MAX_FOTOS + ' fotos.' : 'De 1 a ' + MAX_FOTOS + ' fotos. Escolha da biblioteca ou envie do computador (a foto é reduzida para 960 px).') + '</p></div>';
  }
  function htmlPreviaSeo() {
    var P = S.obj, t = P.seo_titulo || P.nome || 'Título do produto', d = P.seo_descricao || P.resumo || 'A descrição aparece aqui.';
    return '<p class="editor-seo__titulo">' + esc(t) + ' | PG Embalagem</p><p class="editor-seo__url">www.pgembalagem.exemplo › produto › ' + esc(P.slug || 'endereco') + '</p><p class="editor-seo__desc">' + esc(d) + '</p>';
  }
  function htmlVitrine() {
    var P = S.obj, cats = A().loja().categorias, idN = idn('nome'), idS = idn('slug'), idC = idn('cat'), idR = idn('res'), idM = idn('med'), idMin = idn('min'), idMl = idn('minl'), idP = idn('pal'), idT = idn('seot'), idD = idn('seod');
    var publicado = !!S.dado.publicado;
    var slugAjuda = 'Aparece no endereço da página: <code>#/produto/<span data-slug-previa>' + esc(P.slug) + '</span></code>. Só letras minúsculas sem acento, números e hífen.' +
      (publicado ? ' Trocar o endereço de um produto já publicado quebra os links antigos.' : '');
    return '<h2 class="editor-painel__titulo" tabindex="-1">Vitrine</h2><p class="admin-intro">Como o produto aparece na loja: cartão, página do produto e buscadores.</p>' +
      '<div class="editor-formulario">' +
      campo(idN, 'Nome do produto', entrada(idN, 'nome', P.nome, { campo: 'nome', maxlength: 80, obrig: true })) +
      campo(idS, 'Endereço na loja', entrada(idS, 'slug', P.slug, { campo: 'slug', maxlength: 60, obrig: true, ajuda: true }), slugAjuda) +
      campo(idC, 'Categoria', selecao(idC, 'categoria', [['', 'Escolha a categoria']].concat(cats.map(function (c) { return [c.slug, c.nome + (c.visivel === false ? ' (oculta)' : '')]; })), P.categoria, { campo: 'categoria', obrig: true })) +
      campo(idR, 'Resumo', '<textarea class="entrada" id="' + idR + '" data-f="resumo" data-campo="resumo" rows="3" maxlength="160" aria-required="true"' + ajudaDe(idR, true) + '>' + esc(P.resumo) + '</textarea>',
        '<span data-cont="resumo">' + P.resumo.length + '</span> de 160 caracteres. Aparece nos cartões e na busca.') +
      '<fieldset class="admin-fieldset"><legend class="campo__rotulo">Características</legend><p class="campo__ajuda">De 1 a ' + MAX_CARACT + ' itens curtos (o ideal é de 3 a ' + MAX_CARACT + '). Use os botões para mudar a ordem.</p>' +
      '<div data-secao="caracts">' + htmlCaracts() + '</div></fieldset>' +
      campo(idM, 'Medida', entrada(idM, 'medida', P.medida, { maxlength: 80, ajuda: true }), 'Exemplo: 12 × 12 × 4 cm ou A5 (14,8 × 21 cm).') +
      '<div class="editor-duas">' +
      campo(idMin, 'Quantidade mínima para orçamento', entrada(idMin, 'min-pers', P.minimo_personalizado == null ? '' : P.minimo_personalizado, { classe: 'entrada--curta', inputmode: 'numeric', ajuda: true }),
        ehOnline() ? 'Usada quando o cliente pede orçamento em vez de comprar online.' : 'Com personalização (a marca do cliente).', { opcional: ehOnline() }) +
      (ehOnline() ? '' : campo(idMl, 'Quantidade mínima sem personalização', entrada(idMl, 'min-liso', P.minimo_liso == null ? '' : P.minimo_liso, { classe: 'entrada--curta', inputmode: 'numeric', ajuda: true }), 'Para o produto liso, sem impressão.', { opcional: true })) +
      '</div>' +
      campo(idP, 'Palavras de busca', entrada(idP, 'palavras', P.palavras_chave.join(', '), { ajuda: true }), 'Separe por vírgula. Ajudam o cliente a achar o produto na busca da loja.', { opcional: true }) +
      '<fieldset class="admin-fieldset"><legend class="campo__rotulo">Resultado nos buscadores (SEO)</legend>' +
      campo(idT, 'Título para buscadores', entrada(idT, 'seo-t', P.seo_titulo, { campo: 'seo_titulo', maxlength: 70, ajuda: true }), '<span data-cont="seot">' + P.seo_titulo.length + '</span> de 60 caracteres recomendados.', { opcional: true }) +
      campo(idD, 'Descrição para buscadores', '<textarea class="entrada" id="' + idD + '" data-f="seo-d" rows="2" maxlength="200"' + ajudaDe(idD, true) + '>' + esc(P.seo_descricao) + '</textarea>', '<span data-cont="seod">' + P.seo_descricao.length + '</span> de 160 caracteres recomendados.', { opcional: true }) +
      '<p class="campo__rotulo" id="seo-previa-r">Prévia do resultado</p><div class="editor-seo" data-seo-previa aria-labelledby="seo-previa-r" role="group">' + htmlPreviaSeo() + '</div></fieldset>' +
      '<fieldset class="admin-fieldset"><legend class="campo__rotulo">Fotos</legend><p class="campo__ajuda">A primeira é a capa e a segunda aparece quando o cliente passa o mouse no cartão. Cada foto precisa de texto alternativo (descreva o que aparece, para quem não enxerga a imagem).</p>' +
      '<div data-secao="fotos">' + htmlFotos() + '</div></fieldset></div>';
  }

  // ================================================================ painel Venda
  function htmlVenda() {
    var P = S.obj, online = P.compra === 'online' && !!P.motor, dono = ehDono(), montando = !!S.ui.montar && !P.motor;
    var onlines = A().listar().filter(function (l) { return l.venda === 'online' && l.slug !== S.slug; });
    var padrao = onlines.filter(function (l) { return l.categoria === P.categoria; })[0] || onlines[0];
    var idSel = idn('copiar');
    var corpo = '<h2 class="editor-painel__titulo" tabindex="-1">Venda</h2><p class="admin-intro">Defina se o cliente pede orçamento ou compra direto no site.</p>' +
      (dono ? '' : '<div class="alerta alerta--info">' + U().icone('info') + '<div><p>Só o perfil Dono muda a forma de venda, porque a compra online exige preços.</p></div></div>') +
      '<fieldset class="admin-fieldset editor-formulario"><legend class="campo__rotulo">Como o cliente compra este produto</legend>' +
      escolha('radio', 'venda', { f: 'venda', v: 'orcamento', campo: 'compra' }, !online && !montando, 'Sob orçamento', 'O cliente pede um orçamento. Só a vitrine é necessária.', dono ? '' : ' disabled') +
      escolha('radio', 'venda', { f: 'venda', v: 'online' }, online || montando, 'Compra online', 'O cliente escolhe as opções, vê preço e prazo na hora e compra. Exige opções, preços, prazos e pesos.', dono ? '' : ' disabled') + '</fieldset>';
    if (!online && P.motor) corpo += '<div class="alerta alerta--info">' + U().icone('info') + '<div><p>A estrutura de opções e preços deste produto continua guardada, mas só vale na loja se a compra online estiver ligada.</p></div></div>';
    if (montando) {
      corpo += '<fieldset class="admin-fieldset editor-formulario"><legend class="campo__rotulo">Montar as opções da compra online</legend>' +
        '<p class="campo__ajuda">Até você escolher, o produto continua sob orçamento.</p>' +
        (onlines.length ? escolha('radio', 'montar', { f: 'montar-modo', v: 'copiar' }, S.ui.montar === 'copiar', 'Copiar a estrutura de outro produto', 'Traz opções, variantes, preços, prazos e pesos. Depois é só trocar nomes, opções e preços.') +
          campo(idSel, 'Copiar a estrutura de', selecao(idSel, 'montar-origem', onlines.map(function (l) { return [l.slug, l.nome]; }), S.ui.origem || (padrao && padrao.slug) || '', {})) : '') +
        escolha('radio', 'montar', { f: 'montar-modo', v: 'zero' }, S.ui.montar === 'zero' || !onlines.length, 'Começar do zero', 'Uma parte, sem opções e sem preços. Você monta tudo nas abas seguintes.') +
        '<div class="campo"><button type="button" class="botao botao--secundario" data-acao="montar">Ligar a compra online</button></div></fieldset>';
    }
    if (online) {
      var nv = variantesAtivas().length, fx = M().faixas.length;
      corpo += '<p class="campo__ajuda">' + nv + (nv === 1 ? ' combinação ativa' : ' combinações ativas') + ' e ' + fx + (fx === 1 ? ' faixa de quantidade' : ' faixas de quantidade') + '. Continue pelas abas Opções, Preços, Prazo e peso e Arte.</p>';
    }
    return corpo;
  }

  // ================================================================ painel Opções
  function htmlQuantidade() {
    var m = M(), livre = !!m.qtd_livre, id1 = idn('qmin'), id2 = idn('qmax'), id3 = idn('qmul');
    return '<fieldset class="admin-fieldset"><legend class="campo__rotulo">Quantidade</legend>' +
      escolha('radio', 'qtdmodo', { f: 'qtd-modo', v: 'faixas' }, !livre, 'Por faixas', 'O cliente escolhe uma das quantidades da grade de preços (por exemplo 25, 50 e 100).', livre ? '' : ' data-campo="quantidade"') +
      escolha('radio', 'qtdmodo', { f: 'qtd-modo', v: 'livre' }, livre, 'Quantidade livre', 'O cliente digita a quantidade, entre um mínimo e um máximo. O preço entre as faixas é calculado.') +
      (livre ? '<div class="editor-tres">' +
        campo(id1, 'Mínimo', entrada(id1, 'qtd-min', m.qtd_min == null ? '' : m.qtd_min, { classe: 'entrada--curta', inputmode: 'numeric', campo: 'quantidade' })) +
        campo(id2, 'Máximo', entrada(id2, 'qtd-max', m.qtd_max == null ? '' : m.qtd_max, { classe: 'entrada--curta', inputmode: 'numeric' })) +
        campo(id3, 'Múltiplo', entrada(id3, 'qtd-mult', m.qtd_multiplo == null ? '' : m.qtd_multiplo, { classe: 'entrada--curta', inputmode: 'numeric', ajuda: true }), 'Exemplo: 50 aceita 50, 100, 150.', { opcional: true }) + '</div>' : '') +
      '</fieldset>';
  }
  function htmlOpcaoLinha(pi, ai, oi, at, o, total) {
    var nomeAt = at.rotulo || at.chave || 'atributo', rot = o.rotulo || 'nova opção';
    return '<tr><th scope="row"><input class="entrada" type="text" data-f="op-rot"' + attrs({ p: pi, a: ai, o: oi }) + ' value="' + esc(o.rotulo) + '" aria-label="Nome da opção ' + (oi + 1) + ' de ' + esc(nomeAt) + '" maxlength="60" autocomplete="off"></th>' +
      '<td data-celula="codigo"><code>' + (o.codigo ? esc(o.codigo) : '—') + '</code></td>' +
      '<td>' + marca('radio', 'pad-' + pi + '-' + ai, { f: 'op-padrao', p: pi, a: ai, o: oi }, !!o.padrao, 'Opção padrão: ' + rot) + '</td>' +
      '<td><input class="entrada entrada--curta" type="text" inputmode="numeric" data-f="op-prazo"' + attrs({ p: pi, a: ai, o: oi }) + ' value="' + esc(o.prazo_extra_du || 0) + '" aria-label="Prazo extra em dias úteis de ' + esc(rot) + '" autocomplete="off"></td>' +
      '<td class="editor-tabela__acoes"><div class="admin-acoes">' +
      btnIcone('op-sobe', 'seta-baixo', 'Subir a opção ' + esc(rot), { p: pi, a: ai, o: oi, foco: 'op-sobe-' + pi + '-' + ai + '-' + oi }, oi === 0, 'cima') +
      btnIcone('op-desce', 'seta-baixo', 'Descer a opção ' + esc(rot), { p: pi, a: ai, o: oi, foco: 'op-desce-' + pi + '-' + ai + '-' + oi }, oi === total - 1) +
      btnIcone('op-remove', 'lixeira', 'Remover a opção ' + esc(rot), { p: pi, a: ai, o: oi }, false) + '</div></td></tr>';
  }
  function htmlAtributo(pi, ai, pt, at) {
    var id1 = idn('atr'), id2 = idn('papel'), n = pt.atributos.length, cod = at.chave ? 'atributo:' + pt.codigo + '.' + at.chave : '';
    var nomeAt = at.rotulo || 'novo atributo';
    return '<fieldset class="admin-fieldset editor-atributo"><legend class="campo__rotulo">Atributo ' + (ai + 1) + (at.rotulo ? ': ' + esc(at.rotulo) : '') + '</legend>' +
      '<div class="editor-linha-campos">' +
      campo(id1, 'Nome do atributo', entrada(id1, 'atr-rot', at.rotulo, { dados: { p: pi, a: ai }, campo: cod, maxlength: 40 })) +
      campo(id2, 'Tipo', selecao(id2, 'atr-papel', [['estrutural', 'Estrutural (define a variante)'], ['adicional', 'Adicional (soma ao preço)']], at.papel, { dados: { p: pi, a: ai } })) +
      '<div class="editor-item__acoes">' +
      btnIcone('atr-sobe', 'seta-baixo', 'Subir o atributo ' + esc(nomeAt), { p: pi, a: ai, foco: 'atr-sobe-' + pi + '-' + ai }, ai === 0, 'cima') +
      btnIcone('atr-desce', 'seta-baixo', 'Descer o atributo ' + esc(nomeAt), { p: pi, a: ai, foco: 'atr-desce-' + pi + '-' + ai }, ai === n - 1) +
      btnIcone('atr-remove', 'lixeira', 'Remover o atributo ' + esc(nomeAt), { p: pi, a: ai }, false) + '</div></div>' +
      '<div class="editor-rolagem" role="region" aria-label="Opções de ' + esc(nomeAt) + '" tabindex="0"><table class="editor-tabela"><caption class="visualmente-oculto">Opções do atributo ' + esc(nomeAt) + '</caption>' +
      '<thead><tr><th scope="col">Opção</th><th scope="col">Código</th><th scope="col">Padrão</th><th scope="col">Prazo extra (dias úteis)</th><th scope="col"><span class="visualmente-oculto">Ações</span></th></tr></thead><tbody>' +
      (at.opcoes || []).map(function (o, oi) { return htmlOpcaoLinha(pi, ai, oi, at, o, at.opcoes.length); }).join('') + '</tbody></table></div>' +
      '<div class="campo">' + btnTexto('op-add', 'Adicionar opção', { p: pi, a: ai }) + '</div></fieldset>';
  }
  function htmlVariantes(pi) {
    var pt = M().partes[pi]; if (!pt) return '';
    if (!pt.codigo) return '<p class="campo__ajuda">Dê um nome à parte para gerar as variantes.</p>';
    var cb = combos(pt), dono = true;
    var linhas = cb.lista.map(function (c) {
      var k = comboKey(c), v = acharVariante(pt, k), ativa = !!v && v.ativa !== false;
      var rot = rotuloCombo(pt, c);
      return '<tr><th scope="row">' + esc(rot) + '</th><td>' + (v ? '<input class="entrada" type="text" data-f="var-sku" data-p="' + pi + '" data-k="' + esc(k) + '" data-campo="variante:' + esc(v.sku) + '" data-sku="' + esc(v.sku) + '" value="' + esc(v.sku) + '" aria-label="SKU de ' + esc(rot) + '" maxlength="40" autocomplete="off">' : '<span class="suave">Sem cadastro</span>') + '</td>' +
        '<td>' + marca('checkbox', '', { f: 'var-ativa', p: pi, k: k }, ativa, 'Vende a combinação ' + rot, ' data-foco="var-' + pi + '-' + esc(k) + '"') +
        '<span class="editor-estado-celula">' + (ativa ? 'Vende' : 'Desligada') + '</span></td></tr>';
    }).join('');
    return '<h4 class="editor-subtitulo">Variantes</h4><p class="campo__ajuda">Uma para cada combinação das opções estruturais. O SKU é sugerido e pode ser trocado. Desligue as combinações que a gráfica não faz.' +
      (cb.excedeu ? ' São combinações demais: só as primeiras 400 aparecem.' : '') + '</p>' +
      '<div class="editor-rolagem" role="region" aria-label="Variantes de ' + esc(pt.nome || pt.codigo) + '" tabindex="0"><table class="editor-tabela"><caption class="visualmente-oculto">Variantes da parte ' + esc(pt.nome || pt.codigo) + '</caption>' +
      '<thead><tr><th scope="col">Combinação</th><th scope="col">SKU</th><th scope="col">Venda</th></tr></thead><tbody>' + linhas + '</tbody></table></div>';
  }
  function htmlParte(pi) {
    var pt = M().partes[pi], idN = idn('parte'), multi = M().partes.length > 1;
    return '<section class="editor-parte" aria-labelledby="' + idN + '-t"><div class="editor-parte__topo"><h3 id="' + idN + '-t">' + (multi ? 'Parte ' + (pi + 1) : 'Estrutura do produto') + '</h3>' +
      (multi ? btnTexto('parte-remove', 'Remover esta parte', { p: pi }, '', 'botao--texto') : '') + '</div>' +
      campo(idN, 'Nome da parte', entrada(idN, 'parte-nome', pt.nome, { dados: { p: pi }, campo: pt.codigo ? 'parte:' + pt.codigo : '', maxlength: 40, ajuda: true }), multi ? 'Exemplo: Tampa, Fundo.' : 'Se o produto tiver peças separadas (tampa e fundo, por exemplo), adicione outra parte.', { classe: 'editor-campo-medio' }) +
      pt.atributos.map(function (at, ai) { return htmlAtributo(pi, ai, pt, at); }).join('') +
      '<div class="campo">' + btnTexto('atr-add', 'Adicionar atributo', { p: pi }) + '</div>' +
      '<div data-secao="variantes" data-p="' + pi + '">' + htmlVariantes(pi) + '</div></section>';
  }
  function htmlIncompativeis() {
    var m = M(), itens = itensOpcoes(false);
    var li = (m.incompativeis || []).map(function (x, i) {
      var ia = idn('inca'), ib = idn('incb'), im = idn('incm');
      return '<li class="editor-regra"><div class="editor-linha-campos">' +
        campo(ia, 'Se o cliente escolher', selecao(ia, 'inc-a', itens, x.a, { dados: { i: i }, campo: 'incompativel:' + i })) +
        campo(ib, 'não pode junto com', selecao(ib, 'inc-b', itens, x.b, { dados: { i: i } })) +
        campo(im, 'Motivo (o cliente vê)', entrada(im, 'inc-motivo', x.motivo, { dados: { i: i }, maxlength: 120 })) +
        '<div class="editor-item__acoes">' + btnIcone('inc-remove', 'lixeira', 'Remover a combinação que não existe ' + (i + 1), { i: i }, false) + '</div></div></li>';
    }).join('');
    return (li ? '<ul class="editor-itens">' + li + '</ul>' : '<p class="campo__ajuda">Nenhuma combinação bloqueada.</p>') +
      '<div class="campo">' + btnTexto('inc-add', 'Adicionar combinação que não existe', {}) + '</div>';
  }
  function htmlRegras() {
    var m = M(), itens = itensOpcoes(false);
    var li = (m.regras_quantidade || []).map(function (x, i) {
      var io = idn('regop'), i1 = idn('regmin'), i2 = idn('regmax'), im = idn('regm');
      return '<li class="editor-regra"><div class="editor-linha-campos">' +
        campo(io, 'Opção', selecao(io, 'reg-op', itens, x.opcao, { dados: { i: i }, campo: 'regra:' + i })) +
        campo(i1, 'Mínimo', entrada(i1, 'reg-min', x.minimo == null ? '' : x.minimo, { dados: { i: i }, classe: 'entrada--curta', inputmode: 'numeric' }), '', { opcional: true }) +
        campo(i2, 'Máximo', entrada(i2, 'reg-max', x.maximo == null ? '' : x.maximo, { dados: { i: i }, classe: 'entrada--curta', inputmode: 'numeric' }), '', { opcional: true }) +
        campo(im, 'Motivo (o cliente vê)', entrada(im, 'reg-motivo', x.motivo, { dados: { i: i }, maxlength: 120 })) +
        '<div class="editor-item__acoes">' + btnIcone('reg-remove', 'lixeira', 'Remover o limite de quantidade ' + (i + 1), { i: i }, false) + '</div></div></li>';
    }).join('');
    return (li ? '<ul class="editor-itens">' + li + '</ul>' : '<p class="campo__ajuda">Nenhum limite de quantidade por opção.</p>') +
      '<div class="campo">' + btnTexto('reg-add', 'Adicionar limite de quantidade', {}) + '</div>';
  }
  function htmlPacotes() {
    var m = M(), ats = [];
    m.partes.forEach(function (pt) { (pt.atributos || []).forEach(function (at) { if (at.chave && opsValidas(at).length) ats.push({ pt: pt, at: at }); }); });
    var li = (m.pacotes || []).map(function (pk, i) {
      var inome = idn('pkn'), iq = idn('pkq');
      return '<li class="editor-regra"><div class="editor-linha-campos">' +
        campo(inome, 'Nome do pacote', entrada(inome, 'pac-nome', pk.nome, { dados: { i: i }, campo: 'pacote:' + pk.codigo, maxlength: 40 })) +
        campo(iq, 'Quantidade inicial', entrada(iq, 'pac-qtd', pk.quantidade_padrao == null ? '' : pk.quantidade_padrao, { dados: { i: i }, classe: 'entrada--curta', inputmode: 'numeric' }), '', { opcional: true }) +
        '<div class="editor-item__acoes">' + btnIcone('pac-remove', 'lixeira', 'Remover o pacote ' + esc(pk.nome), { i: i }, false) + '</div></div>' +
        '<div class="editor-linha-campos">' + ats.map(function (x, j) {
          var is = idn('pks');
          return campo(is, (M().partes.length > 1 ? esc(x.pt.nome) + ': ' : '') + esc(x.at.rotulo), selecao(is, 'pac-op', opsValidas(x.at).map(function (o) { return [o.codigo, o.rotulo || o.codigo]; }), pk.opcoes[j] || padraoDe(x.at), { dados: { i: i, j: j } }));
        }).join('') + '</div></li>';
    }).join('');
    return (li ? '<ul class="editor-itens">' + li + '</ul>' : '<p class="campo__ajuda">Nenhum pacote. Pacotes são configurações prontas (por exemplo, Econômica e Recomendada) que o cliente escolhe com um toque.</p>') +
      '<div class="campo">' + btnTexto('pac-add', 'Adicionar pacote', {}, ats.length ? '' : ' aria-disabled="true"') + '</div>';
  }
  function htmlOpcoes() {
    return '<h2 class="editor-painel__titulo" tabindex="-1">Opções</h2><p class="admin-intro">O que o cliente escolhe antes de comprar. As variantes (combinações) são geradas a partir dos atributos estruturais.</p>' +
      '<div class="editor-formulario">' + htmlQuantidade() + '</div><div data-secao="partes">' + M().partes.map(function (pt, pi) { return htmlParte(pi); }).join('') + '</div>' +
      '<div class="campo">' + btnTexto('parte-add', 'Adicionar parte', {}) + '</div>' +
      '<section class="editor-parte" aria-labelledby="inc-t"><h3 id="inc-t">Combinações que não existem</h3><p class="campo__ajuda">Duas opções que a gráfica não faz juntas. O cliente vê o motivo e não consegue escolher as duas.</p><div data-secao="incompativeis">' + htmlIncompativeis() + '</div></section>' +
      '<section class="editor-parte" aria-labelledby="reg-t"><h3 id="reg-t">Limites de quantidade por opção</h3><p class="campo__ajuda">Uma opção que só vale acima de um mínimo ou até um máximo de unidades.</p><div data-secao="regras">' + htmlRegras() + '</div></section>' +
      '<section class="editor-parte" aria-labelledby="pac-t"><h3 id="pac-t">Pacotes</h3><div data-secao="pacotes">' + htmlPacotes() + '</div></section>';
  }

  // ================================================================ painel Preços
  function htmlDiferencas(difs, rotulo) {
    if (!difs.length) return '<p class="campo__ajuda">Nenhuma diferença: os preços já estão assim.</p>';
    return '<div class="editor-rolagem" role="region" aria-label="' + esc(rotulo) + '" tabindex="0"><table class="editor-tabela"><caption class="visualmente-oculto">' + esc(rotulo) + '</caption>' +
      '<thead><tr><th scope="col">SKU</th><th scope="col">Quantidade</th><th scope="col">Preço atual</th><th scope="col">Preço novo</th><th scope="col">Variação</th></tr></thead><tbody>' +
      difs.map(function (d) {
        var v = d.variacao, forte = v != null && Math.abs(v) > 30;
        return '<tr><th scope="row">' + esc(d.sku) + '</th><td>' + esc(d.quantidade) + ' un.</td><td>' + (d.de == null ? '<span class="suave">Sem preço</span>' : esc(U().moeda(d.de))) + '</td>' +
          '<td>' + (d.para == null ? '<strong>Remove o preço</strong>' : esc(U().moeda(d.para))) + '</td>' +
          '<td>' + (v == null ? '—' : (forte ? '<strong>' + pct(v) + '</strong> <span class="selo selo--aviso">Acima de 30%</span>' : pct(v))) + '</td></tr>';
      }).join('') + '</tbody></table></div>';
  }
  function htmlFaixas() {
    var m = M(), dono = ehDono(), n = m.faixas.length;
    return '<ul class="editor-itens editor-itens--linha">' + m.faixas.map(function (q, i) {
      var id = idn('fx');
      return '<li class="editor-faixa"><div class="campo"><label class="campo__rotulo" for="' + id + '">Faixa ' + (i + 1) + '</label>' +
        (dono ? entrada(id, 'faixa', q, { dados: { i: i }, classe: 'entrada--curta', inputmode: 'numeric', campo: i === 0 ? 'faixas' : '' }) : '<output class="editor-valor" id="' + id + '">' + esc(q) + ' un.</output>') + '</div>' +
        (dono ? btnIcone('faixa-remove', 'lixeira', 'Remover a faixa de ' + q + ' unidades', { i: i }, n === 1) : '') + '</li>';
    }).join('') + '</ul>' + (dono ? '<div class="campo">' + btnTexto('faixa-add', 'Adicionar faixa', {}) + '</div>' : '');
  }
  function htmlGrade() {
    var m = M(), dono = ehDono(), fx = m.faixas, linhas = '', desligadas = 0;
    m.partes.forEach(function (pt) {
      (pt.variantes || []).forEach(function (v) {
        if (v.ativa === false) { desligadas++; return; }
        var rot = rotuloCombo(pt, v.opcoes);
        linhas += '<tr><th scope="row" data-campo="variante:' + esc(v.sku) + '" tabindex="-1"><span class="editor-var__nome">' + esc(rot) + '</span><span class="editor-var__sku">' + esc(v.sku) + '</span></th>' +
          fx.map(function (q) {
            var val = v.precos[q];
            if (!dono) return '<td class="editor-preco">' + (val == null ? '<span class="suave">—</span>' : esc(U().formatarPreco(val))) + '</td>';
            var id = idn('pr');
            return '<td class="editor-preco"><input class="entrada editor-preco__campo" type="text" inputmode="decimal" id="' + id + '" data-f="preco" data-sku="' + esc(v.sku) + '" data-q="' + q + '" data-campo="preco:' + esc(v.sku) + ':' + q + '" value="' + esc(U().formatarPreco(val)) +
              '" aria-label="Preço total de ' + esc(rot) + ' para ' + q + ' unidades, em reais" autocomplete="off"></td>';
          }).join('') + '</tr>';
      });
    });
    if (!linhas) return '<p class="campo__ajuda">Nenhuma variante ativa. Monte as opções na aba Opções.</p>';
    return '<div class="editor-rolagem" role="region" aria-label="Grade de preços" tabindex="0"><table class="editor-tabela editor-grade"><caption class="visualmente-oculto">Preço total em reais por variante e quantidade. Célula vazia: não vende nessa quantidade.</caption>' +
      '<thead><tr><th scope="col">Variante</th>' + fx.map(function (q) { return '<th scope="col" class="editor-preco">' + q + ' un.</th>'; }).join('') + '</tr></thead><tbody>' + linhas + '</tbody></table></div>' +
      (desligadas ? '<p class="campo__ajuda">' + desligadas + (desligadas === 1 ? ' combinação desligada não aparece' : ' combinações desligadas não aparecem') + ' na grade.</p>' : '');
  }
  function htmlAjustes() {
    var m = M(), dono = ehDono();
    var linhas = (m.ajustes || []).map(function (x, i) {
      var io = idn('ajo'), it = idn('ajt'), iv = idn('ajv'), o = achaOpcao(x.opcao), rot = o ? (o.o.rotulo || x.opcao) : x.opcao;
      if (!dono) return '<tr><th scope="row">' + esc(rot) + '</th><td>' + (x.tipo === 'percentual' ? 'Percentual' : 'Por unidade') + '</td><td>' + (x.tipo === 'percentual' ? esc(numTexto(x.valor)) + '%' : esc(U().moeda(x.valor)) + ' por unidade') + '</td><td></td></tr>';
      return '<tr><th scope="row">' + selecao(io, 'ajuste-op', itensOpcoes(true, x.opcao), x.opcao, { dados: { i: i }, campo: 'ajuste:' + i, aria: 'Opção do ajuste ' + (i + 1) }) + '</th>' +
        '<td>' + selecao(it, 'ajuste-tipo', [['percentual', 'Percentual (%)'], ['por_unidade', 'Por unidade (R$)']], x.tipo, { dados: { i: i }, aria: 'Tipo do ajuste ' + (i + 1) }) + '</td>' +
        '<td><div class="editor-valor-un">' + entrada(iv, 'ajuste-valor', numTexto(x.valor), { dados: { i: i }, classe: 'entrada--curta', inputmode: 'decimal', aria: 'Valor do ajuste ' + (i + 1) + (x.tipo === 'percentual' ? ', em porcentagem' : ', em reais por unidade') }) +
        '<span>' + (x.tipo === 'percentual' ? '%' : 'R$ por unidade') + '</span></div></td><td class="editor-tabela__acoes">' + btnIcone('ajuste-remove', 'lixeira', 'Remover o ajuste ' + (i + 1), { i: i }, false) + '</td></tr>';
    }).join('');
    return (linhas ? '<div class="editor-rolagem" role="region" aria-label="Ajustes das opções adicionais" tabindex="0"><table class="editor-tabela"><caption class="visualmente-oculto">Ajustes de preço das opções adicionais</caption>' +
      '<thead><tr><th scope="col">Opção</th><th scope="col">Tipo</th><th scope="col">Valor</th><th scope="col"><span class="visualmente-oculto">Ações</span></th></tr></thead><tbody>' + linhas + '</tbody></table></div>' :
      '<p class="campo__ajuda">Nenhum ajuste. Uma opção adicional sem ajuste não muda o preço.</p>') +
      (dono ? '<div class="campo">' + btnTexto('ajuste-add', 'Adicionar ajuste', {}) + '</div>' : '');
  }
  function htmlSimulador() {
    return '<aside class="editor-sim" aria-labelledby="sim-h"><h3 id="sim-h" class="editor-sim__titulo">Simulador de preço</h3>' +
      '<p class="campo__ajuda">Calcula com o mesmo motor da loja, usando o que está na tela, mesmo sem salvar.</p>' +
      '<div data-sim-campos></div><div class="editor-sim__saida" data-sim-saida aria-live="polite"></div></aside>';
  }
  function htmlPrecos() {
    var dono = ehDono();
    return '<h2 class="editor-painel__titulo" tabindex="-1">Preços</h2><p class="admin-intro">Preço total do pedido por variante e por faixa de quantidade. Célula vazia significa que não vende nessa quantidade.</p>' +
      (dono ? '' : '<div class="alerta alerta--info">' + U().icone('info') + '<div><p>Você vê os preços, mas só o perfil Dono pode alterá-los.</p></div></div>') +
      '<div class="editor-precos"><div class="editor-precos__principal">' +
      '<div class="editor-barra-acoes" role="group" aria-label="Ações dos preços">' +
      (dono ? '<button type="button" class="botao botao--secundario botao--compacto" data-acao="colar-abrir" aria-expanded="' + (S.ui.colar ? 'true' : 'false') + '" aria-controls="sub-colar">Colar da planilha</button>' : '') +
      '<button type="button" class="botao botao--secundario botao--compacto" data-acao="csv">Baixar modelo CSV</button>' +
      (dono ? '<button type="button" class="botao botao--secundario botao--compacto" data-acao="reaj-abrir" aria-expanded="' + (S.ui.reaj ? 'true' : 'false') + '" aria-controls="sub-reaj">Reajustar…</button>' : '') + '</div>' +
      (dono ? '<div class="editor-sub" id="sub-colar"' + (S.ui.colar ? '' : ' hidden') + '><h3>Colar da planilha</h3>' +
        '<p class="campo__ajuda">Colunas: produto, sku, variante, quantidade, preço (o modelo CSV deste produto já vem assim). Só as linhas deste produto são usadas. Para vários produtos de uma vez, use a tela Preços.</p>' +
        '<div class="campo"><label class="campo__rotulo" for="colar-texto">Cole aqui as linhas copiadas do Excel ou do Google Planilhas</label><textarea class="entrada" id="colar-texto" data-f="colar-texto" rows="6" spellcheck="false">' + esc(S.ui.colarTexto || '') + '</textarea></div>' +
        '<div class="campo"><label class="campo__rotulo" for="colar-arquivo">Ou escolha um arquivo .csv</label><input class="entrada" type="file" id="colar-arquivo" data-f="colar-arquivo" accept=".csv,.txt,text/csv,text/plain"></div>' +
        '<div class="admin-acoes">' + btnTexto('colar-conferir', 'Conferir as diferenças', {}) + btnTexto('colar-limpar', 'Limpar', {}, '', 'botao--texto') + '</div>' +
        '<div data-colar-saida aria-live="polite"></div></div>' : '') +
      (dono ? '<div class="editor-sub" id="sub-reaj"' + (S.ui.reaj ? '' : ' hidden') + '><h3>Reajustar os preços</h3>' +
        '<p class="campo__ajuda">Aplica um percentual a todos os preços deste produto. Use um número negativo para reduzir.</p>' +
        '<div class="editor-duas">' + campo('reaj-pct', 'Percentual', '<input class="entrada entrada--curta" type="text" inputmode="decimal" id="reaj-pct" data-f="reaj-pct" value="' + esc(S.ui.reajPct || '') + '" autocomplete="off" aria-describedby="reaj-pct-aj">', 'Exemplo: 8 ou -5,5.') +
        campo('reaj-arred', 'Arredondar para', selecao('reaj-arred', 'reaj-arred', [['0.01', 'R$ 0,01'], ['0.1', 'R$ 0,10'], ['1', 'R$ 1,00']], S.ui.reajArred || '0.01', {})) + '</div>' +
        '<div class="admin-acoes">' + btnTexto('reaj-previa', 'Ver a prévia', {}) + '</div><div data-reaj-saida aria-live="polite"></div></div>' : '') +
      '<h3 class="editor-subtitulo">Faixas de quantidade</h3><div data-secao="faixas">' + htmlFaixas() + '</div>' +
      '<h3 class="editor-subtitulo">Grade de preços</h3><div data-secao="grade">' + htmlGrade() + '</div>' +
      '<h3 class="editor-subtitulo">Ajustes das opções adicionais</h3><p class="campo__ajuda">Quanto cada opção adicional soma ao preço: um percentual do preço da parte ou um valor por unidade.</p><div data-secao="ajustes">' + htmlAjustes() + '</div>' +
      '</div>' + htmlSimulador() + '</div>';
  }

  // ---------------------------------------------------------------- simulador (motor real da loja)
  function opcoesDoSim() {
    var lista = [], escolhas = S.sim.escolhas;
    M().partes.forEach(function (pt) {
      (pt.atributos || []).forEach(function (at) {
        if (!at.chave || !opsValidas(at).length) return;
        var k = pt.codigo + '|' + at.chave, c = escolhas[k];
        if (!opsValidas(at).some(function (o) { return o.codigo === c; })) c = escolhas[k] = padraoDe(at);
        lista.push(c);
      });
    });
    return lista;
  }
  function desenharSimCampos() {
    var el = S.raiz.querySelector('[data-sim-campos]'); if (!el) return;
    var h = '';
    M().partes.forEach(function (pt) {
      (pt.atributos || []).forEach(function (at) {
        if (!at.chave || !opsValidas(at).length) return;
        var id = idn('sim'), k = pt.codigo + '|' + at.chave, atual = S.sim.escolhas[k];
        h += campo(id, (M().partes.length > 1 ? esc(pt.nome) + ': ' : '') + esc(at.rotulo || at.chave), selecao(id, 'sim-op', opsValidas(at).map(function (o) { return [o.codigo, o.rotulo || o.codigo]; }),
          opsValidas(at).some(function (o) { return o.codigo === atual; }) ? atual : padraoDe(at), { dados: { k: k } }));
      });
    });
    if (M().qtd_livre) { var iq = idn('simq'); h += campo(iq, 'Quantidade', entrada(iq, 'sim-qtd', S.sim.qtd || '', { classe: 'entrada--curta', inputmode: 'numeric' })); }
    el.innerHTML = h || '<p class="campo__ajuda">Cadastre atributos e opções para simular.</p>';
  }
  function textoErroMotor(e) {
    var d = (e && e.detalhe) || {};
    switch (e && e.codigo) {
      case 'opcoes_incompativeis': return 'Essa combinação foi marcada como inexistente. ' + (d.motivo || '');
      case 'configuracao_invalida': return 'Não existe variante ativa para essa combinação (desligada ou sem cadastro).';
      case 'configuracao_ambigua': return 'Mais de uma variante ativa serve a essa combinação.';
      case 'quantidade_abaixo_do_minimo': return 'Quantidade abaixo do mínimo de ' + d.limite + ' un. ' + (d.motivo || '');
      case 'quantidade_acima_do_maximo': return 'Quantidade acima do máximo de ' + d.limite + ' un. ' + (d.motivo || '');
      case 'quantidade_indisponivel': return 'Essa quantidade não está disponível' + (d.motivo === 'multiplo_invalido' ? ': não é múltiplo de ' + d.multiplo + '.' : d.motivo === 'abaixo_do_minimo' ? ': abaixo do mínimo.' : d.motivo === 'acima_do_maximo' ? ': acima do máximo.' : '.');
      case 'quantidade_invalida': return 'Informe uma quantidade inteira.';
      default: return 'O motor não conseguiu calcular (' + ((e && (e.codigo || e.message)) || 'erro') + ').';
    }
  }
  function atualizarSimSaida() {
    var el = S.raiz.querySelector('[data-sim-saida]'); if (!el) return;
    var cat = null, R = null;
    try { cat = A().catalogoParaSimulacao(S.slug, S.obj); R = PG.Regras.criar(cat); } catch (e) { el.innerHTML = '<p class="campo__erro" style="display:flex">' + esc('O motor não conseguiu montar este produto: ' + (e && (e.codigo || e.message) || e)) + '</p>'; return; }
    var cod = S.obj.codigo, opcoes = opcoesDoSim(), h = '';
    try {
      var lista = R.cotarQuantidades(cod, opcoes);
      if (S.obj.motor.qtd_livre) {
        var q = inteiro(S.sim.qtd);
        if (q) { try { var c = R.cotar(cod, opcoes, q); h += '<p class="editor-sim__total"><span>' + esc(q) + ' un.</span> <strong>' + esc(U().moeda(c.preco_total)) + '</strong></p><p class="pequeno">' + esc(moedaUn(c.preco_unitario)) + ' por unidade' + (c.origem_preco === 'interpolado' ? ' (valor calculado entre faixas)' : '') + '</p>'; } catch (e2) { h += '<p class="campo__erro" style="display:flex">' + esc(textoErroMotor(e2)) + '</p>'; } }
        else h += '<p class="campo__ajuda">Informe uma quantidade para ver o preço.</p>';
      }
      if (lista.length) {
        h += '<div class="editor-rolagem" role="region" aria-label="Preços simulados" tabindex="0"><table class="editor-tabela"><caption class="visualmente-oculto">Preço simulado por quantidade</caption><thead><tr><th scope="col">Quantidade</th><th scope="col">Por unidade</th><th scope="col">Total</th></tr></thead><tbody>' +
          lista.map(function (c) { return '<tr><th scope="row">' + c.quantidade + ' un.</th><td>' + esc(moedaUn(c.preco_unitario)) + '</td><td>' + esc(U().moeda(c.preco_total)) + '</td></tr>'; }).join('') + '</tbody></table></div>';
      } else if (!S.obj.motor.qtd_livre) h += '<p class="campo__erro" style="display:flex">Nenhuma quantidade com preço para essa combinação. Preencha a grade ou confira os limites de quantidade.</p>';
    } catch (e) { h = '<p class="campo__erro" style="display:flex">' + esc(textoErroMotor(e)) + '</p>'; }
    el.innerHTML = h;
  }

  // ================================================================ painel Prazo e peso
  function htmlPrazo() {
    var m = M(), dono = ehDono(), filas = A().loja().filas, tipos = m.producao.tipos, prazos = m.producao.prazos;
    var corpo = '<h2 class="editor-painel__titulo" tabindex="-1">Prazo e peso</h2><p class="admin-intro">Quanto tempo a gráfica leva para produzir e quanto pesa cada variante (o peso alimenta o frete).</p>' +
      '<section class="editor-parte" aria-labelledby="prz-t"><h3 id="prz-t">Prazo de produção</h3><p class="campo__ajuda">Em dias úteis, por fila e por faixa de quantidade. As faixas de uma fila não podem se sobrepor nem deixar buracos.' + (dono ? '' : ' A taxa só o Dono altera.') + '</p>';
    filas.forEach(function (f) {
      var on = tipos.some(function (t) { return t.fila === f.codigo; });
      corpo += '<div class="editor-fila">' + escolha('checkbox', '', { f: 'fila-on', fila: f.codigo, campo: 'producao' }, on, 'Oferecer a fila ' + esc(f.nome));
      if (on) {
        var linhas = '', primeiro = true;
        prazos.forEach(function (x, i) {
          if (x.fila !== f.codigo) return;
          var rot = 'faixa ' + (x.de) + (x.ate == null ? ' em diante' : ' a ' + x.ate);
          linhas += '<tr><th scope="row"><input class="entrada entrada--curta" type="text" inputmode="numeric" data-f="prazo-de" data-i="' + i + '"' + (primeiro ? ' data-campo="prazo:' + esc(f.codigo) + '"' : '') + ' value="' + esc(x.de) + '" aria-label="De quantas unidades, fila ' + esc(f.nome) + ', ' + rot + '" autocomplete="off"></th>' +
            '<td><input class="entrada entrada--curta" type="text" inputmode="numeric" data-f="prazo-ate" data-i="' + i + '" value="' + esc(x.ate == null ? '' : x.ate) + '" aria-label="Até quantas unidades, fila ' + esc(f.nome) + ', ' + rot + '. Vazio é sem limite" autocomplete="off"></td>' +
            '<td><input class="entrada entrada--curta" type="text" inputmode="numeric" data-f="prazo-dias" data-i="' + i + '" value="' + esc(x.dias_uteis) + '" aria-label="Dias úteis, fila ' + esc(f.nome) + ', ' + rot + '" autocomplete="off"></td>' +
            '<td>' + (dono ? '<input class="entrada entrada--curta" type="text" inputmode="decimal" data-f="prazo-taxa" data-i="' + i + '" value="' + esc(U().formatarPreco(x.taxa)) + '" aria-label="Taxa em reais, fila ' + esc(f.nome) + ', ' + rot + '" autocomplete="off">' : esc(U().moeda(x.taxa))) + '</td>' +
            '<td class="editor-tabela__acoes">' + btnIcone('prazo-remove', 'lixeira', 'Remover a ' + rot + ' da fila ' + f.nome, { i: i }, false) + '</td></tr>';
          primeiro = false;
        });
        corpo += '<div class="editor-rolagem" role="region" aria-label="Prazos da fila ' + esc(f.nome) + '" tabindex="0"><table class="editor-tabela"><caption class="visualmente-oculto">Prazos da fila ' + esc(f.nome) + '</caption>' +
          '<thead><tr><th scope="col">De (un.)</th><th scope="col">Até (un.)</th><th scope="col">Dias úteis</th><th scope="col">Taxa (R$)</th><th scope="col"><span class="visualmente-oculto">Ações</span></th></tr></thead><tbody>' + (linhas || '<tr><td colspan="5"><span class="suave">Nenhuma faixa de prazo.</span></td></tr>') + '</tbody></table></div>' +
          '<div class="campo">' + btnTexto('prazo-add', 'Adicionar faixa de prazo', { fila: f.codigo }) + '</div>';
      }
      corpo += '</div>';
    });
    corpo += '</section><section class="editor-parte" aria-labelledby="peso-t"><h3 id="peso-t">Peso por variante</h3><p class="campo__ajuda">Peso de uma unidade, em gramas.</p>';
    var at = variantesAtivas();
    corpo += at.length ? '<div class="editor-rolagem" role="region" aria-label="Peso por variante" tabindex="0"><table class="editor-tabela"><caption class="visualmente-oculto">Peso unitário em gramas por variante ativa</caption>' +
      '<thead><tr><th scope="col">Variante</th><th scope="col">Peso (g)</th></tr></thead><tbody>' +
      at.map(function (x) {
        var id = idn('peso'), rot = rotuloCombo(x.pt, x.v.opcoes);
        return '<tr><th scope="row"><span class="editor-var__nome">' + esc(rot) + '</span><span class="editor-var__sku">' + esc(x.v.sku) + '</span></th><td>' + entrada(id, 'peso', numTexto(m.logistica[x.v.sku]), { dados: { sku: x.v.sku }, campo: 'peso:' + x.v.sku, classe: 'entrada--curta', inputmode: 'decimal', aria: 'Peso unitário em gramas de ' + rot }) + '</td></tr>';
      }).join('') + '</tbody></table></div>' : '<p class="campo__ajuda">Nenhuma variante ativa.</p>';
    return corpo + '</section>';
  }

  // ================================================================ painel Arte
  function htmlArte() {
    var m = M(), at = variantesAtivas(), skus = at.map(function (x) { return [x.v.sku, rotuloCombo(x.pt, x.v.opcoes) + ' (' + x.v.sku + ')']; });
    var gabs = (m.gabaritos || []).map(function (g, i) {
      var skusG = skus.some(function (s) { return s[0] === g.sku; }) ? skus : skus.concat([[g.sku, g.sku]]);
      var n = ' do gabarito ' + (i + 1);
      return '<tr><th scope="row">' + selecao(idn('gs'), 'gab-sku', skusG, g.sku, { dados: { i: i }, aria: 'Variante' + n }) + '</th>' +
        '<td>' + selecao(idn('gf'), 'gab-formato', FORMATOS.some(function (f) { return f[0] === g.formato; }) ? FORMATOS : FORMATOS.concat([[g.formato, String(g.formato).toUpperCase()]]), g.formato, { dados: { i: i }, aria: 'Formato' + n }) + '</td>' +
        '<td>' + selecao(idn('go'), 'gab-ori', ORIENTACOES, g.orientacao || 'unica', { dados: { i: i }, aria: 'Orientação' + n }) + '</td>' +
        '<td>' + selecao(idn('ge'), 'gab-esc', ESCOPOS, g.escopo || 'variante', { dados: { i: i }, aria: 'Vale para' + n }) + '</td>' +
        '<td>' + entrada(idn('gu'), 'gab-url', g.url_externa, { dados: { i: i }, aria: 'Arquivo' + n }) + '</td>' +
        '<td class="editor-tabela__acoes">' + btnIcone('gab-remove', 'lixeira', 'Remover o gabarito ' + (i + 1), { i: i }, false) + '</td></tr>';
    }).join('');
    var sups = '';
    at.forEach(function (x) {
      var lista = m.superficies[x.v.sku] || [], rot = rotuloCombo(x.pt, x.v.opcoes);
      if (!lista.length) sups += '<tr><th scope="row"><span class="editor-var__nome">' + esc(rot) + '</span><span class="editor-var__sku">' + esc(x.v.sku) + '</span></th><td colspan="3"><span class="suave">Sem área de impressão definida</span></td><td class="editor-tabela__acoes">' + btnIcone('sup-add', 'mais', 'Adicionar face de ' + rot, { sku: x.v.sku }, false) + '</td></tr>';
      lista.forEach(function (s, j) {
        sups += '<tr><th scope="row"><span class="editor-var__nome">' + esc(rot) + '</span><span class="editor-var__sku">' + esc(x.v.sku) + '</span></th>' +
          '<td><input class="entrada" type="text" data-f="sup-rot" data-sku="' + esc(x.v.sku) + '" data-j="' + j + '" value="' + esc(s[1]) + '" aria-label="Nome da face ' + (j + 1) + ' de ' + esc(rot) + '" autocomplete="off"></td>' +
          '<td><input class="entrada entrada--curta" type="text" inputmode="numeric" data-f="sup-w" data-sku="' + esc(x.v.sku) + '" data-j="' + j + '" value="' + esc(s[2]) + '" aria-label="Largura em milímetros da face ' + (j + 1) + ' de ' + esc(rot) + '" autocomplete="off"></td>' +
          '<td><input class="entrada entrada--curta" type="text" inputmode="numeric" data-f="sup-h" data-sku="' + esc(x.v.sku) + '" data-j="' + j + '" value="' + esc(s[3]) + '" aria-label="Altura em milímetros da face ' + (j + 1) + ' de ' + esc(rot) + '" autocomplete="off"></td>' +
          '<td class="editor-tabela__acoes"><div class="admin-acoes">' + btnIcone('sup-remove', 'lixeira', 'Remover a face ' + (j + 1) + ' de ' + rot, { sku: x.v.sku, j: j }, false) + (j === lista.length - 1 ? btnIcone('sup-add', 'mais', 'Adicionar face a ' + rot, { sku: x.v.sku }, false) : '') + '</div></td></tr>';
      });
    });
    return '<h2 class="editor-painel__titulo" tabindex="-1">Arte</h2><p class="admin-intro">Gabaritos (facas) para o cliente baixar e as medidas da área de impressão de cada variante.</p>' +
      '<section class="editor-parte" aria-labelledby="gab-t"><h3 id="gab-t">Gabaritos</h3>' +
      (gabs ? '<div class="editor-rolagem" role="region" aria-label="Gabaritos" tabindex="0"><table class="editor-tabela editor-tabela--gab"><caption class="visualmente-oculto">Gabaritos por variante</caption><thead><tr><th scope="col">Variante</th><th scope="col">Formato</th><th scope="col">Orientação</th><th scope="col">Vale para</th><th scope="col">Arquivo (nome ou endereço)</th><th scope="col"><span class="visualmente-oculto">Ações</span></th></tr></thead><tbody>' + gabs + '</tbody></table></div>' : '<p class="campo__ajuda">Nenhum gabarito. O cliente não terá arquivo de faca para baixar.</p>') +
      '<div class="campo">' + btnTexto('gab-add', 'Adicionar gabarito', {}, at.length ? '' : ' aria-disabled="true"') + '</div></section>' +
      '<section class="editor-parte" aria-labelledby="sup-t"><h3 id="sup-t">Área de impressão</h3><p class="campo__ajuda">Medidas de cada face impressa, em milímetros. A loja usa para conferir o arquivo do cliente e desenhar a prévia.</p>' +
      (sups ? '<div class="editor-rolagem" role="region" aria-label="Área de impressão por variante" tabindex="0"><table class="editor-tabela"><caption class="visualmente-oculto">Faces impressas e medidas por variante</caption>' +
        '<thead><tr><th scope="col">Variante</th><th scope="col">Face</th><th scope="col">Largura (mm)</th><th scope="col">Altura (mm)</th><th scope="col"><span class="visualmente-oculto">Ações</span></th></tr></thead><tbody>' + sups + '</tbody></table></div>' : '<p class="campo__ajuda">Nenhuma variante ativa.</p>') + '</section>' +
      '<section class="editor-parte" aria-labelledby="fmt-t"><h3 id="fmt-t">Formatos de arte aceitos</h3><p>O cliente envia a arte em <strong>PDF</strong>, que a loja confere sozinha (tamanho, sangria e resolução). Os formatos aceitos valem para a loja inteira nesta versão.</p></section>';
  }

  // ================================================================ painel Publicar
  function htmlPublicar() {
    var itens = S.itens || [], dono = ehDono(), grupos = [], porAba = {};
    itens.forEach(function (i) { if (!porAba[i.aba]) { porAba[i.aba] = []; grupos.push(i.aba); } porAba[i.aba].push(i); });
    grupos.sort(function (a, b) { return ABAS.map(function (x) { return x[0]; }).indexOf(a) - ABAS.map(function (x) { return x[0]; }).indexOf(b); });
    var pend = itens.filter(function (i) { return !i.ok && i.bloqueia; }).length;
    var chk = grupos.map(function (aba) {
      return '<section class="editor-chk__grupo" aria-labelledby="chk-' + aba + '"><h4 id="chk-' + aba + '">' + esc(NOME_ABA[aba] || aba) + '</h4><ul class="editor-chk">' +
        porAba[aba].map(function (i) {
          if (i.ok) return '<li class="editor-chk__item"><span class="editor-chk__estado editor-chk__estado--ok">' + U().icone('check') + 'Pronto</span><span>' + esc(i.rotulo) + '</span></li>';
          var tipo = i.bloqueia ? 'falta' : 'aviso';
          return '<li class="editor-chk__item"><span class="editor-chk__estado editor-chk__estado--' + tipo + '">' + U().icone(i.bloqueia ? 'erro' : 'aviso') + (i.bloqueia ? 'Falta' : 'Aviso') + '</span><span><a href="#" data-editor-ir="' + esc(i.campo) + '" data-aba="' + esc(i.aba) + '">' + esc(i.mensagem) + '</a>' + (i.bloqueia ? '' : ' <span class="suave">Não impede a publicação.</span>') + '</span></li>';
        }).join('') + '</ul></section>';
    }).join('');
    var hist = A().historico(S.slug);
    var podeDescartar = !!S.dado.publicado && S.dado.status === 'alterado';
    return '<h2 class="editor-painel__titulo" tabindex="-1">Publicar</h2>' +
      '<p class="admin-intro">' + (dono ? 'Publicar copia o rascunho para a loja. Pedidos já feitos guardam o preço do momento e não mudam.' : 'Você envia o rascunho para revisão. Só o Dono publica.') + '</p>' +
      (S.dado.arquivado ? '<div class="alerta alerta--aviso">' + U().icone('aviso') + '<div><p>Este produto está arquivado. Desarquive na lista de produtos para poder publicar.</p></div></div>' : '') +
      '<p class="editor-chk__resumo" role="status">' + (pend ? (pend === 1 ? 'Falta 1 item para poder publicar.' : 'Faltam ' + pend + ' itens para poder publicar.') : 'Tudo pronto para publicar.') + '</p>' +
      '<h3>Checklist</h3>' + chk +
      '<div class="admin-acoes-form"><button type="button" class="botao botao--primario" data-acao="publicar">' + (dono ? 'Publicar' : 'Enviar para revisão') + '</button>' +
      (podeDescartar ? '<button type="button" class="botao botao--secundario" data-acao="descartar">Descartar o rascunho e voltar ao publicado</button>' : '') + '</div>' +
      '<h3 class="editor-subtitulo">Histórico do produto</h3>' +
      (hist.length ? '<div class="editor-rolagem" role="region" aria-label="Histórico do produto" tabindex="0"><table class="editor-tabela"><caption class="visualmente-oculto">Histórico de alterações do produto</caption>' +
        '<thead><tr><th scope="col">Quando</th><th scope="col">Quem</th><th scope="col">O que</th></tr></thead><tbody>' +
        hist.map(function (h) { return '<tr><th scope="row"><time datetime="' + esc(h.quando) + '">' + esc(U().data(h.quando)) + '</time></th><td>' + esc(h.quem) + '</td><td>' + esc(h.o_que) + '</td></tr>'; }).join('') + '</tbody></table></div>' :
        '<p class="campo__ajuda">Ainda não há alterações registradas. O catálogo original não tem histórico.</p>');
  }

  // ================================================================ desenho dos painéis
  var PAINEIS = { vitrine: htmlVitrine, venda: htmlVenda, opcoes: htmlOpcoes, precos: htmlPrecos, prazo: htmlPrazo, arte: htmlArte, publicar: htmlPublicar };
  var SECOES = {
    caracts: function () { return htmlCaracts(); },
    fotos: function () { return htmlFotos(); },
    variantes: function (el) { return htmlVariantes(nd(el, 'p')); },
    incompativeis: function () { return htmlIncompativeis(); },
    regras: function () { return htmlRegras(); },
    pacotes: function () { return htmlPacotes(); },
    partes: function () { return M().partes.map(function (pt, pi) { return htmlParte(pi); }).join(''); },
    faixas: function () { return htmlFaixas(); },
    grade: function () { return htmlGrade(); },
    ajustes: function () { return htmlAjustes(); }
  };
  function desenharPainel(aba) {
    var painel = painelEl(aba);
    if (aba === 'publicar') contarPendencias();
    painel.innerHTML = PAINEIS[aba]();
    S.renderizado[aba] = true; S.obsoleto[aba] = false;
    aplicarErros(painel, aba);
    if (aba === 'precos') { desenharSimCampos(); atualizarSimSaida(); }
  }
  function redesenharPainel(aba, foco) {
    desenharPainel(aba);
    focar(aba, foco);
  }
  function focar(aba, foco) {
    if (!foco) return;
    var el = painelEl(aba).querySelector('[data-foco="' + cssEsc(foco) + '"]');
    if (!el || el.getAttribute('aria-disabled') === 'true') { var alt = painelEl(aba).querySelector('[data-foco="' + cssEsc(foco.replace('sobe', 'desce')) + '"]'); el = alt || el; }
    if (el) el.focus();
  }
  function redesenharSecoes(nomes, foco) {
    var painel = painelEl(S.aba);
    nomes.forEach(function (n) {
      painel.querySelectorAll('[data-secao="' + n + '"]').forEach(function (el) { el.innerHTML = SECOES[n](el); });
    });
    aplicarErros(painel, S.aba);
    focar(S.aba, foco);
  }

  // ================================================================ ações de gravação
  function mapaErros(r) {
    return (r.erros || []).map(function (e) { return { campo: e.campo, aba: e.aba, mensagem: e.mensagem }; });
  }
  function recarregar(msg) {
    S.dado = A().obter(S.slug);
    S.obj = clone(S.dado.rascunho); S.base = JSON.stringify(S.obj);
    ABAS.forEach(function (a) { S.obsoleto[a[0]] = true; });
    ativarAba(S.aba);
    atualizarTopo(); atualizarContadores();
    if (msg) estadoMsg(msg);
  }
  function falhaSalvar(r) {
    var lista = mapaErros(r);
    if (!lista.length) lista = [{ mensagem: r.erro }];
    registrarErros(lista);
    var el = mostrarResumo('erro', r.codigo === 'sem_espaco' ? 'Não foi possível salvar' : 'Não foi possível salvar o rascunho', lista.length === 1 && lista[0].mensagem === r.erro ? [] : lista, true);
    if (lista.length === 1 && lista[0].mensagem === r.erro) el.querySelector('p').insertAdjacentHTML('afterend', '<p>' + esc(r.erro) + '</p>');
    el.scrollIntoView({ block: 'center' }); el.focus();
  }
  function salvar(op) {
    op = op || {};
    var r = A().salvarRascunho(S.slug, S.obj);
    if (!r.ok) { if (!op.silencioso) falhaSalvar(r); else falhaSalvar(r); return false; }
    S.slug = r.slug;
    S.dado = A().obter(r.slug);
    var igual = JSON.stringify(canon(S.dado.rascunho)) === JSON.stringify(canon(S.obj));
    if (!igual) { S.obj = clone(S.dado.rascunho); ABAS.forEach(function (a) { S.obsoleto[a[0]] = true; }); }
    S.base = JSON.stringify(S.obj);
    S.erros = {};
    S.raiz.querySelectorAll('[aria-invalid="true"]').forEach(limparErro);
    S.hashAtual = hashEditor();
    if (location.hash !== S.hashAtual) history.replaceState(null, '', S.hashAtual);
    if (!igual) { desenharPainel(S.aba); }
    S.obsoleto.publicar = true;
    atualizarTopo(); atualizarContadores();
    if (op.silencioso) return true;
    var pend = (S.itens || []).filter(function (i) { return !i.ok && i.bloqueia; }).map(function (i) { return { campo: i.campo, aba: i.aba, mensagem: i.mensagem }; });
    var extra = r.ignorados && r.ignorados.length ? ' Os preços não foram alterados: só o Dono edita preços.' : '';
    var msg = (r.alterado === false ? 'Nenhuma alteração nova para salvar. O rascunho já estava salvo.' : 'Rascunho salvo às ' + hora() + '.') + extra;
    estadoMsg(msg);
    if (pend.length) mostrarResumo('aviso', 'Rascunho salvo, mas ' + (pend.length === 1 ? 'falta 1 item' : 'faltam ' + pend.length + ' itens') + ' para poder publicar', pend, false);
    else limparResumo();
    return true;
  }
  function publicar() {
    if (!ehDono()) {
      if (!salvar({ silencioso: true })) return;
      var rr = A().enviarParaRevisao(S.slug);
      S.dado = A().obter(S.slug);
      atualizarTopo(); S.obsoleto.publicar = true;
      if (S.aba === 'publicar') desenharPainel('publicar');
      if (!rr.ok) { mostrarResumo('erro', 'Não foi possível enviar para revisão', [{ mensagem: rr.erro }], true); return; }
      mostrarResumo('sucesso', 'Enviado para revisão', [{ mensagem: 'O rascunho foi salvo e o Dono vai conferir e publicar.' }], false);
      estadoMsg('Enviado para revisão às ' + hora() + '.');
      return;
    }
    if (!salvar({ silencioso: true })) return;
    var pend = A().validar(S.slug).filter(function (i) { return i.bloqueia; });
    if (pend.length) {
      registrarErros(pend);
      var el = mostrarResumo('erro', 'Ainda não dá para publicar: ' + (pend.length === 1 ? 'falta 1 item' : 'faltam ' + pend.length + ' itens'), pend, true);
      el.scrollIntoView({ block: 'center' }); el.focus();
      return;
    }
    var r = A().publicar(S.slug);
    if (!r.ok) {
      var lista = mapaErros(r); if (!lista.length) lista = [{ mensagem: r.erro }];
      registrarErros(lista);
      var el2 = mostrarResumo('erro', 'Não foi possível publicar', lista, true);
      el2.scrollIntoView({ block: 'center' }); el2.focus();
      return;
    }
    S.erros = {};
    S.dado = A().obter(S.slug);
    S.obsoleto.publicar = true;
    atualizarTopo(); atualizarContadores();
    if (S.aba === 'publicar') desenharPainel('publicar');
    var ok = mostrarResumo('sucesso', 'Publicado', [], false);
    ok.querySelector('.alerta__titulo').insertAdjacentHTML('afterend', '<p>A loja já mostra esta versão (versão ' + r.versao + ' do catálogo). <a href="#/produto/' + encodeURIComponent(r.slug) + '" target="_blank" rel="noopener">Ver na loja<span class="visualmente-oculto"> (abre em nova aba)</span></a></p>');
    estadoMsg('Publicado às ' + hora() + '. Versão ' + r.versao + ' do catálogo.');
  }
  function garantirSalvo() { return !sujo() || salvar({ silencioso: true }); }

  // ================================================================ campos: o que cada controle faz com o estado
  function lerMinimo(el) { var t = el.value.trim(); return t === '' ? null : inteiro(t); }
  function erroNumero(el, msg) { marcarErro(el, msg); return false; }
  var CAMPOS = {
    nome: { fn: function (el) {
      S.obj.nome = el.value;
      if (S.slugAuto) { S.obj.slug = A().slugificar(el.value); var s = S.raiz.querySelector('[data-f="slug"]'); if (s) { s.value = S.obj.slug; previaSlug(); } }
      S.raiz.querySelector('[data-titulo]').textContent = el.value || 'Produto sem nome';
      S.raiz.querySelector('[data-migalha]').textContent = el.value || 'Produto sem nome';
      atualizarPreviaSeo();
    } },
    slug: { fn: function (el) {
      var v = el.value.trim(); S.obj.slug = v; S.slugAuto = false; previaSlug(); atualizarPreviaSeo();
      var msg = null;
      if (!v) msg = 'Informe o endereço do produto.';
      else if (!/^[a-z0-9-]+$/.test(v)) msg = 'Use só letras minúsculas sem acento, números e hífen.';
      else if (A().listar().some(function (l) { return l.id !== S.dado.id && l.slug === v; })) msg = 'Este endereço já é usado por outro produto.';
      if (msg) marcarErro(el, msg); else limparErro(el);
    } },
    categoria: { ev: 'change', fn: function (el) { S.obj.categoria = el.value; } },
    resumo: { fn: function (el) { S.obj.resumo = el.value; S.raiz.querySelector('[data-cont="resumo"]').textContent = el.value.length; atualizarPreviaSeo(); } },
    medida: { fn: function (el) { S.obj.medida = el.value; } },
    'min-pers': { fn: function (el) { S.obj.minimo_personalizado = lerMinimo(el); } },
    'min-liso': { fn: function (el) { S.obj.minimo_liso = lerMinimo(el); } },
    palavras: { fn: function (el) { S.obj.palavras_chave = el.value.split(',').map(function (x) { return x.trim(); }).filter(Boolean); } },
    'seo-t': { fn: function (el) { S.obj.seo_titulo = el.value; S.raiz.querySelector('[data-cont="seot"]').textContent = el.value.length; atualizarPreviaSeo(); } },
    'seo-d': { fn: function (el) { S.obj.seo_descricao = el.value; S.raiz.querySelector('[data-cont="seod"]').textContent = el.value.length; atualizarPreviaSeo(); } },
    caract: { fn: function (el) { S.obj.caracteristicas[nd(el, 'i')] = el.value; } },
    'foto-alt': { fn: function (el) { S.obj.fotos[nd(el, 'i')].alt = el.value; } },

    venda: { ev: 'change', fn: function (el) {
      if (!ehDono()) return false;
      var v = el.getAttribute('data-v'), P = S.obj;
      if (v === 'online') {
        if (P.motor) {
          P.compra = 'online'; reconciliar(); S.ui.montar = false; redesenharPainel('venda'); atualizarTopo();
          var r1 = painelEl('venda').querySelector('[data-f="venda"][data-v="online"]'); if (r1) r1.focus();
          estadoMsg('Compra online ligada. As abas Opções, Preços, Prazo e peso e Arte apareceram.');
        }
        else {
          S.ui.montar = A().listar().some(function (l) { return l.venda === 'online' && l.slug !== S.slug; }) ? 'copiar' : 'zero';
          redesenharPainel('venda'); var r = painelEl('venda').querySelector('[data-f="venda"][data-v="online"]'); if (r) r.focus();
        }
      } else {
        P.compra = 'orcamento'; S.ui.montar = false; redesenharPainel('venda'); atualizarTopo();
        var r2 = painelEl('venda').querySelector('[data-f="venda"][data-v="orcamento"]'); if (r2) r2.focus();
        estadoMsg('Produto sob orçamento. As abas de compra online ficaram escondidas.');
      }
    } },
    'montar-modo': { ev: 'change', fn: function (el) { S.ui.montar = el.getAttribute('data-v'); return false; } },
    'montar-origem': { ev: 'change', fn: function (el) { S.ui.origem = el.value; return false; } },

    'qtd-modo': { ev: 'change', fn: function (el) { M().qtd_livre = el.getAttribute('data-v') === 'livre'; if (M().qtd_livre && M().qtd_min == null) { M().qtd_min = 1; M().qtd_max = 1000; } redesenharPainel('opcoes', null); var r = painelEl('opcoes').querySelector('[data-f="qtd-modo"]:checked'); if (r) r.focus(); } },
    'qtd-min': { fn: function (el) { M().qtd_min = lerMinimo(el); } },
    'qtd-max': { fn: function (el) { M().qtd_max = lerMinimo(el); } },
    'qtd-mult': { fn: function (el) { M().qtd_multiplo = lerMinimo(el); } },
    'parte-nome': { ev: 'change', fn: function (el) {
      var pt = M().partes[nd(el, 'p')]; pt.nome = el.value.trim();
      if (!pt.codigo && pt.nome) { var u = {}; M().partes.forEach(function (x) { if (x.codigo) u[x.codigo] = true; }); pt.codigo = gerarCodigo(pt.nome, u, 'parte'); reconciliar(); redesenharSecoes(['partes']); }
      else redesenharSecoes(['variantes', 'incompativeis', 'regras', 'pacotes']);
    } },
    'atr-rot': { ev: 'change', fn: function (el) {
      var pt = M().partes[nd(el, 'p')], at = pt.atributos[nd(el, 'a')]; at.rotulo = el.value.trim();
      var leg = el.closest('fieldset').querySelector('legend'); if (leg) leg.textContent = 'Atributo ' + (nd(el, 'a') + 1) + (at.rotulo ? ': ' + at.rotulo : '');
      if (!at.chave && at.rotulo) { var u = {}; pt.atributos.forEach(function (x) { if (x.chave) u[x.chave] = true; }); at.chave = gerarCodigo(at.rotulo, u, 'atributo'); el.setAttribute('data-campo', 'atributo:' + pt.codigo + '.' + at.chave); }
      reconciliar(); redesenharSecoes(['variantes', 'incompativeis', 'regras', 'pacotes']);
    } },
    'atr-papel': { ev: 'change', fn: function (el) { var pt = M().partes[nd(el, 'p')], at = pt.atributos[nd(el, 'a')]; at.papel = el.value; reconciliar(); redesenharSecoes(['variantes', 'pacotes']); } },
    'op-rot': { ev: 'change', fn: function (el) {
      var at = M().partes[nd(el, 'p')].atributos[nd(el, 'a')], o = at.opcoes[nd(el, 'o')]; o.rotulo = el.value.trim();
      if (!o.codigo && o.rotulo) {
        o.codigo = gerarCodigo(o.rotulo, codigosUsados(), 'opcao');
        var cel = el.closest('tr').querySelector('[data-celula="codigo"]'); if (cel) cel.innerHTML = '<code>' + esc(o.codigo) + '</code>';
        reconciliar();
      }
      redesenharSecoes(['variantes', 'incompativeis', 'regras', 'pacotes', 'ajustes']);
    } },
    'op-padrao': { ev: 'change', fn: function (el) { var at = M().partes[nd(el, 'p')].atributos[nd(el, 'a')], i = nd(el, 'o'); at.opcoes.forEach(function (o, k) { o.padrao = k === i; }); sincronizarPacotes(); } },
    'op-prazo': { ev: 'change', fn: function (el) {
      var v = el.value.trim() === '' ? 0 : inteiro(el.value);
      if (v == null) return erroNumero(el, 'Use um número inteiro de dias úteis (0 ou mais).');
      limparErro(el); M().partes[nd(el, 'p')].atributos[nd(el, 'a')].opcoes[nd(el, 'o')].prazo_extra_du = v;
    } },
    'var-sku': { ev: 'change', fn: function (el) {
      var pt = M().partes[nd(el, 'p')], v = acharVariante(pt, el.getAttribute('data-k')), novo = el.value.trim(), velho = v.sku;
      if (novo === velho) { limparErro(el); return false; }
      if (!novo) { el.value = velho; return erroNumero(el, 'O SKU não pode ficar vazio.'); }
      if (skusUsados()[novo]) return erroNumero(el, 'Este SKU já é usado ' + (skusDaLoja()[novo] ? 'em outro produto.' : 'neste produto.'));
      limparErro(el); renomearSku(velho, novo); el.setAttribute('data-sku', novo); el.setAttribute('data-campo', 'variante:' + novo);
    } },
    'var-ativa': { ev: 'change', fn: function (el) {
      var pi = nd(el, 'p'), pt = M().partes[pi], k = el.getAttribute('data-k'), v = acharVariante(pt, k);
      if (el.checked) {
        if (v) delete v.ativa;
        else { var combo = k.split('|'); v = { sku: skuSugerido(pt, combo.filter(Boolean), skusUsados()), opcoes: combo.filter(Boolean), precos: {} }; pt.variantes.push(v); reconciliar(); }
      } else if (v) v.ativa = false;
      redesenharSecoes(['variantes'], 'var-' + pi + '-' + k);
    } },
    'inc-a': { ev: 'change', fn: function (el) { M().incompativeis[nd(el, 'i')].a = el.value; } },
    'inc-b': { ev: 'change', fn: function (el) { M().incompativeis[nd(el, 'i')].b = el.value; } },
    'inc-motivo': { fn: function (el) { M().incompativeis[nd(el, 'i')].motivo = el.value; } },
    'reg-op': { ev: 'change', fn: function (el) { M().regras_quantidade[nd(el, 'i')].opcao = el.value; } },
    'reg-min': { ev: 'change', fn: function (el) { var v = lerMinimo(el); if (el.value.trim() !== '' && v == null) return erroNumero(el, 'Use um número inteiro.'); limparErro(el); M().regras_quantidade[nd(el, 'i')].minimo = v; } },
    'reg-max': { ev: 'change', fn: function (el) { var v = lerMinimo(el); if (el.value.trim() !== '' && v == null) return erroNumero(el, 'Use um número inteiro.'); limparErro(el); M().regras_quantidade[nd(el, 'i')].maximo = v; } },
    'reg-motivo': { fn: function (el) { M().regras_quantidade[nd(el, 'i')].motivo = el.value; } },
    'pac-nome': { ev: 'change', fn: function (el) {
      var pk = M().pacotes[nd(el, 'i')]; pk.nome = el.value.trim();
      if (!pk.codigo && pk.nome) { var u = {}; M().pacotes.forEach(function (x) { if (x.codigo) u[x.codigo] = true; }); pk.codigo = gerarCodigo(pk.nome, u, 'pacote'); el.setAttribute('data-campo', 'pacote:' + pk.codigo); }
    } },
    'pac-qtd': { ev: 'change', fn: function (el) { var v = lerMinimo(el); if (el.value.trim() !== '' && v == null) return erroNumero(el, 'Use um número inteiro.'); limparErro(el); M().pacotes[nd(el, 'i')].quantidade_padrao = v; } },
    'pac-op': { ev: 'change', fn: function (el) { M().pacotes[nd(el, 'i')].opcoes[nd(el, 'j')] = el.value; } },

    faixa: { ev: 'change', fn: function (el) {
      if (!ehDono()) return false;
      var m = M(), i = nd(el, 'i'), velho = m.faixas[i], novo = inteiro(el.value);
      if (novo == null || novo < 1) { return erroNumero(el, 'Use um número inteiro a partir de 1.'); }
      if (novo !== velho && m.faixas.indexOf(novo) >= 0) { return erroNumero(el, 'Já existe uma faixa de ' + novo + ' un.'); }
      limparErro(el);
      if (novo === velho) { el.value = velho; return false; }
      m.partes.forEach(function (pt) { (pt.variantes || []).forEach(function (v) { if (v.precos[velho] != null) { v.precos[novo] = v.precos[velho]; delete v.precos[velho]; } }); });
      m.faixas[i] = novo;
      var antes = m.faixas.join(','); m.faixas.sort(function (a, b) { return a - b; });
      if (antes !== m.faixas.join(',')) redesenharSecoes(['faixas']);
      redesenharSecoes(['grade']); atualizarSimSaida();
    } },
    preco: { ev: 'change', fn: function (el) {
      if (!ehDono()) return false;
      var sku = el.getAttribute('data-sku'), q = nd(el, 'q'), txt = el.value.trim(), v = null;
      M().partes.forEach(function (pt) { (pt.variantes || []).forEach(function (x) { if (x.sku === sku) v = x; }); });
      if (!v) return false;
      if (txt === '') { delete v.precos[q]; limparErro(el); atualizarSimSaida(); return; }
      var n = decimal(txt);
      if (n == null) return erroNumero(el, 'Preço inválido. Use um valor como 1.234,56.');
      if (!(n > 0)) return erroNumero(el, 'Use um valor maior que zero, ou deixe vazio.');
      limparErro(el); v.precos[q] = n; el.value = U().formatarPreco(n); atualizarSimSaida();
    } },
    'ajuste-op': { ev: 'change', fn: function (el) { if (!ehDono()) return false; M().ajustes[nd(el, 'i')].opcao = el.value; atualizarSimSaida(); } },
    'ajuste-tipo': { ev: 'change', fn: function (el) { if (!ehDono()) return false; M().ajustes[nd(el, 'i')].tipo = el.value; redesenharSecoes(['ajustes']); atualizarSimSaida(); } },
    'ajuste-valor': { ev: 'change', fn: function (el) {
      if (!ehDono()) return false;
      var n = decimal(el.value); if (n == null) return erroNumero(el, 'Use um número, como 10 ou 0,5.');
      limparErro(el); M().ajustes[nd(el, 'i')].valor = n; el.value = numTexto(n); atualizarSimSaida();
    } },
    'sim-op': { ev: 'change', fn: function (el) { S.sim.escolhas[el.getAttribute('data-k')] = el.value; atualizarSimSaida(); return false; } },
    'sim-qtd': { ev: 'input', fn: function (el) { S.sim.qtd = el.value; atualizarSimSaida(); return false; } },
    'colar-texto': { fn: function (el) { S.ui.colarTexto = el.value; return false; } },
    'colar-arquivo': { ev: 'change', fn: function (el) {
      var f = el.files && el.files[0]; if (!f) return false;
      var lei = new FileReader();
      lei.onload = function () { S.ui.colarTexto = String(lei.result || ''); var t = D.getElementById('colar-texto'); if (t) t.value = S.ui.colarTexto; estadoMsg('Arquivo ' + f.name + ' lido. Confira as diferenças.'); };
      lei.readAsText(f);
      return false;
    } },
    'reaj-pct': { fn: function (el) { S.ui.reajPct = el.value; return false; } },
    'reaj-arred': { ev: 'change', fn: function (el) { S.ui.reajArred = el.value; return false; } },

    'fila-on': { ev: 'change', fn: function (el) {
      var f = el.getAttribute('data-fila'), pr = M().producao, tem = pr.tipos.some(function (t) { return t.fila === f; });
      if (el.checked && !tem) { pr.tipos.push({ fila: f, linha: 'padrao', prioridade: 0 }); pr.prazos.push({ fila: f, de: 1, ate: null, dias_uteis: 6, taxa: 0 }); redesenharPainel('prazo', null); focoFila(f); }
      else if (!el.checked && tem) {
        U().confirmar({ titulo: 'Desligar esta fila?', texto: 'Os prazos da fila ' + A().nomeFila(f) + ' deste produto serão removidos.', rotulo: 'Desligar a fila', perigo: true }).then(function (sim) {
          if (!S || !S.ativo) return;
          if (sim) { pr.tipos = pr.tipos.filter(function (t) { return t.fila !== f; }); pr.prazos = pr.prazos.filter(function (x) { return x.fila !== f; }); tocar(); }
          redesenharPainel('prazo', null); focoFila(f);
        });
        return false;
      }
    } },
    'prazo-de': { ev: 'change', fn: function (el) { var v = inteiro(el.value); if (v == null || v < 1) return erroNumero(el, 'Use um número inteiro a partir de 1.'); limparErro(el); M().producao.prazos[nd(el, 'i')].de = v; } },
    'prazo-ate': { ev: 'change', fn: function (el) { var t = el.value.trim(), v = t === '' ? null : inteiro(t); if (t !== '' && (v == null || v < 1)) return erroNumero(el, 'Use um número inteiro ou deixe vazio para sem limite.'); limparErro(el); M().producao.prazos[nd(el, 'i')].ate = v; } },
    'prazo-dias': { ev: 'change', fn: function (el) { var v = inteiro(el.value); if (v == null || v < 1) return erroNumero(el, 'Use 1 dia útil ou mais.'); limparErro(el); M().producao.prazos[nd(el, 'i')].dias_uteis = v; } },
    'prazo-taxa': { ev: 'change', fn: function (el) {
      if (!ehDono()) return false;
      var t = el.value.trim(), n = t === '' ? 0 : decimal(t); if (n == null || n < 0) return erroNumero(el, 'Use um valor em reais, de zero para cima.');
      limparErro(el); M().producao.prazos[nd(el, 'i')].taxa = n; el.value = U().formatarPreco(n);
    } },
    peso: { ev: 'change', fn: function (el) {
      var sku = el.getAttribute('data-sku'), t = el.value.trim();
      if (t === '') { delete M().logistica[sku]; limparErro(el); return; }
      var n = decimal(t); if (n == null || !(n > 0)) return erroNumero(el, 'Informe o peso em gramas, maior que zero.');
      limparErro(el); M().logistica[sku] = n; el.value = numTexto(n);
    } },
    'gab-sku': { ev: 'change', fn: function (el) { M().gabaritos[nd(el, 'i')].sku = el.value; } },
    'gab-formato': { ev: 'change', fn: function (el) { M().gabaritos[nd(el, 'i')].formato = el.value; } },
    'gab-ori': { ev: 'change', fn: function (el) { M().gabaritos[nd(el, 'i')].orientacao = el.value; } },
    'gab-esc': { ev: 'change', fn: function (el) { M().gabaritos[nd(el, 'i')].escopo = el.value; } },
    'gab-url': { fn: function (el) { M().gabaritos[nd(el, 'i')].url_externa = el.value; } },
    'sup-rot': { ev: 'change', fn: function (el) { var s = M().superficies[el.getAttribute('data-sku')][nd(el, 'j')]; s[1] = el.value.trim(); } },
    'sup-w': { ev: 'change', fn: function (el) { var v = inteiro(el.value); if (v == null || v < 1) return erroNumero(el, 'Informe a medida em milímetros.'); limparErro(el); M().superficies[el.getAttribute('data-sku')][nd(el, 'j')][2] = v; } },
    'sup-h': { ev: 'change', fn: function (el) { var v = inteiro(el.value); if (v == null || v < 1) return erroNumero(el, 'Informe a medida em milímetros.'); limparErro(el); M().superficies[el.getAttribute('data-sku')][nd(el, 'j')][3] = v; } }
  };
  function focoFila(f) { var el = painelEl('prazo').querySelector('[data-f="fila-on"][data-fila="' + cssEsc(f) + '"]'); if (el) el.focus(); }
  function previaSlug() { var s = S.raiz.querySelector('[data-slug-previa]'); if (s) s.textContent = S.obj.slug; }
  function atualizarPreviaSeo() { var el = S.raiz.querySelector('[data-seo-previa]'); if (el) el.innerHTML = htmlPreviaSeo(); }

  function aoEvento(ev) {
    var el = ev.target.closest ? ev.target.closest('[data-f]') : null; if (!el) return;
    var def = CAMPOS[el.getAttribute('data-f')];
    if (!def || (def.ev || 'input') !== ev.type) return;
    if (def.fn(el, ev) === false) return;
    desmarcarErroDe(el);
    tocar();
  }

  // ================================================================ ações de clique
  function trocarItens(lista, i, delta) { var j = i + delta; if (j < 0 || j >= lista.length) return false; var t = lista[i]; lista[i] = lista[j]; lista[j] = t; return true; }
  function totalCombos() { return M().partes.reduce(function (s, pt) { return s + combos(pt).lista.length; }, 0); }
  var ACOES = {
    salvar: function () { salvar(); },
    publicar: function () { publicar(); },
    descartar: function () {
      U().confirmar({ titulo: 'Descartar o rascunho?', texto: 'O rascunho volta a ser igual ao que está publicado. As alterações salvas e não publicadas serão perdidas.', rotulo: 'Descartar rascunho', perigo: true }).then(function (sim) {
        if (!sim || !S || !S.ativo) return;
        var r = A().descartarRascunho(S.slug);
        if (!r.ok) { mostrarResumo('erro', 'Não foi possível descartar', [{ mensagem: r.erro }], true); return; }
        limparResumo(); S.erros = {}; recarregar('Rascunho descartado. Voltou ao que está publicado.');
      });
    },
    'caract-add': function () { if (S.obj.caracteristicas.length >= MAX_CARACT) return; S.obj.caracteristicas.push(''); redesenharSecoes(['caracts']); var l = S.raiz.querySelectorAll('[data-f="caract"]'); if (l.length) l[l.length - 1].focus(); },
    'caract-sobe': function (d) { var i = Number(d.i); if (trocarItens(S.obj.caracteristicas, i, -1)) redesenharSecoes(['caracts'], 'caract-sobe-' + (i - 1)); },
    'caract-desce': function (d) { var i = Number(d.i); if (trocarItens(S.obj.caracteristicas, i, 1)) redesenharSecoes(['caracts'], 'caract-desce-' + (i + 1)); },
    'caract-remove': function (d) { var i = Number(d.i); S.obj.caracteristicas.splice(i, 1); redesenharSecoes(['caracts']); var l = S.raiz.querySelectorAll('[data-f="caract"]'); var alvo = l[Math.min(i, l.length - 1)]; if (alvo) alvo.focus(); else S.raiz.querySelector('[data-acao="caract-add"]').focus(); },
    'foto-add': function () {
      if (S.obj.fotos.length >= MAX_FOTOS) return;
      U().escolherFoto({ titulo: 'Adicionar foto', envio: true, aoEscolher: function (arq) {
        if (!S || !S.ativo) return;
        S.obj.fotos.push({ arquivo: arq, alt: '' }); tocar(); redesenharSecoes(['fotos']);
        var l = S.raiz.querySelectorAll('[data-f="foto-alt"]'); if (l.length) l[l.length - 1].focus();
        estadoMsg('Foto adicionada. Escreva o texto alternativo.');
      } });
    },
    'foto-troca': function (d, b) {
      var i = Number(d.i);
      U().escolherFoto({ titulo: 'Trocar a foto ' + (i + 1), envio: true, aoEscolher: function (arq) { if (!S || !S.ativo) return; S.obj.fotos[i].arquivo = arq; tocar(); redesenharSecoes(['fotos']); var alt = S.raiz.querySelector('[data-f="foto-alt"][data-i="' + i + '"]'); if (alt) alt.focus(); } });
    },
    'foto-sobe': function (d) { var i = Number(d.i); if (trocarItens(S.obj.fotos, i, -1)) redesenharSecoes(['fotos'], 'foto-sobe-' + (i - 1)); },
    'foto-desce': function (d) { var i = Number(d.i); if (trocarItens(S.obj.fotos, i, 1)) redesenharSecoes(['fotos'], 'foto-desce-' + (i + 1)); },
    'foto-remove': function (d) { var i = Number(d.i); if (S.obj.fotos.length <= 1) return; S.obj.fotos.splice(i, 1); redesenharSecoes(['fotos']); var l = S.raiz.querySelectorAll('[data-f="foto-alt"]'); if (l.length) l[Math.min(i, l.length - 1)].focus(); },

    montar: function () {
      if (!ehDono()) return;
      var modo = S.ui.montar, P = S.obj;
      if (modo === 'copiar') {
        var origem = painelEl('venda').querySelector('[data-f="montar-origem"]'), m = A().copiarMotor(origem ? origem.value : (S.ui.origem || ''));
        if (!m) { mostrarResumo('erro', 'Não foi possível copiar', [{ mensagem: 'Escolha um produto online para copiar a estrutura.' }], true); return; }
        P.motor = m;
      } else P.motor = A().motorVazio(P.slug);
      P.compra = 'online'; S.ui.montar = false; reconciliar(); tocar();
      atualizarTopo(); atualizarContadores();
      estadoMsg(modo === 'copiar' ? 'Estrutura copiada. Troque nomes, opções e preços.' : 'Compra online ligada. Monte as opções.');
      ativarAba('opcoes', { foco: true }); S.raiz.querySelector('#painel-opcoes .editor-painel__titulo').focus();
    },
    'parte-add': function () {
      M().partes.push({ codigo: '', nome: '', ordem: M().partes.length + 1, atributos: [], variantes: [{ sku: '', opcoes: [], precos: {} }] });
      redesenharPainel('opcoes'); var l = painelEl('opcoes').querySelectorAll('[data-f="parte-nome"]'); l[l.length - 1].focus();
    },
    'parte-remove': function (d) {
      var pi = Number(d.i != null ? d.i : d.p), pt = M().partes[pi];
      U().confirmar({ titulo: 'Remover esta parte?', texto: 'A parte “' + (pt.nome || 'sem nome') + '”, com seus atributos, opções, variantes e preços, será removida do rascunho.', rotulo: 'Remover a parte', perigo: true }).then(function (sim) {
        if (!sim || !S || !S.ativo) return;
        (pt.atributos || []).forEach(function (at) { (at.opcoes || []).forEach(function (o) { if (o.codigo) limparReferencias(o.codigo); }); });
        M().partes.splice(pi, 1); reconciliar(); tocar(); redesenharPainel('opcoes'); estadoMsg('Parte removida.');
        var t = painelEl('opcoes').querySelector('.editor-painel__titulo'); if (t) t.focus();
      });
    },
    'atr-add': function (d) {
      var pt = M().partes[Number(d.p)]; pt.atributos.push({ chave: '', rotulo: '', ordem: pt.atributos.length + 1, papel: 'estrutural', opcoes: [] });
      redesenharPainel('opcoes'); var el = painelEl('opcoes').querySelectorAll('[data-f="atr-rot"][data-p="' + d.p + '"]'); el[el.length - 1].focus();
    },
    'atr-sobe': function (d) { var pt = M().partes[Number(d.p)], i = Number(d.a); if (trocarItens(pt.atributos, i, -1)) { reconciliar(); redesenharPainel('opcoes', 'atr-sobe-' + d.p + '-' + (i - 1)); } },
    'atr-desce': function (d) { var pt = M().partes[Number(d.p)], i = Number(d.a); if (trocarItens(pt.atributos, i, 1)) { reconciliar(); redesenharPainel('opcoes', 'atr-desce-' + d.p + '-' + (i + 1)); } },
    'atr-remove': function (d) {
      var pt = M().partes[Number(d.p)], at = pt.atributos[Number(d.a)];
      U().confirmar({ titulo: 'Remover este atributo?', texto: 'O atributo “' + (at.rotulo || 'sem nome') + '” e suas opções saem do produto. Combinações, ajustes e regras que usam essas opções também saem.', rotulo: 'Remover o atributo', perigo: true }).then(function (sim) {
        if (!sim || !S || !S.ativo) return;
        (at.opcoes || []).forEach(function (o) { if (o.codigo) limparReferencias(o.codigo); });
        pt.atributos.splice(Number(d.a), 1); reconciliar(); tocar(); redesenharPainel('opcoes'); estadoMsg('Atributo removido.');
        var b = painelEl('opcoes').querySelector('[data-acao="atr-add"][data-p="' + d.p + '"]'); if (b) b.focus();
      });
    },
    'op-add': function (d) {
      var at = M().partes[Number(d.p)].atributos[Number(d.a)];
      at.opcoes.push({ codigo: '', rotulo: '', ordem: at.opcoes.length + 1, padrao: at.opcoes.length === 0, prazo_extra_du: 0 });
      redesenharPainel('opcoes'); var el = painelEl('opcoes').querySelectorAll('[data-f="op-rot"][data-p="' + d.p + '"][data-a="' + d.a + '"]'); el[el.length - 1].focus();
    },
    'op-sobe': function (d) { var at = M().partes[Number(d.p)].atributos[Number(d.a)], i = Number(d.o); if (trocarItens(at.opcoes, i, -1)) { reconciliar(); redesenharPainel('opcoes', 'op-sobe-' + d.p + '-' + d.a + '-' + (i - 1)); } },
    'op-desce': function (d) { var at = M().partes[Number(d.p)].atributos[Number(d.a)], i = Number(d.o); if (trocarItens(at.opcoes, i, 1)) { reconciliar(); redesenharPainel('opcoes', 'op-desce-' + d.p + '-' + d.a + '-' + (i + 1)); } },
    'op-remove': function (d) {
      var at = M().partes[Number(d.p)].atributos[Number(d.a)], i = Number(d.o), o = at.opcoes[i];
      function remover() {
        if (o.codigo) limparReferencias(o.codigo);
        at.opcoes.splice(i, 1);
        if (at.opcoes.length && !at.opcoes.some(function (x) { return x.padrao; })) at.opcoes[0].padrao = true;
        reconciliar(); tocar(); redesenharPainel('opcoes'); estadoMsg('Opção removida.');
        var b = painelEl('opcoes').querySelector('[data-acao="op-add"][data-p="' + d.p + '"][data-a="' + d.a + '"]'); if (b) b.focus();
      }
      if (!o.codigo) { remover(); return; }
      U().confirmar({ titulo: 'Remover esta opção?', texto: 'A opção “' + (o.rotulo || o.codigo) + '” sai do produto. As variantes, ajustes, combinações e limites que usam essa opção também saem.', rotulo: 'Remover a opção', perigo: true }).then(function (sim) { if (sim && S && S.ativo) remover(); });
    },
    'inc-add': function () { M().incompativeis.push({ a: '', b: '', motivo: '' }); redesenharSecoes(['incompativeis']); var l = painelEl('opcoes').querySelectorAll('[data-f="inc-a"]'); if (l.length) l[l.length - 1].focus(); },
    'inc-remove': function (d) { M().incompativeis.splice(Number(d.i), 1); redesenharSecoes(['incompativeis']); var b = painelEl('opcoes').querySelector('[data-acao="inc-add"]'); if (b) b.focus(); },
    'reg-add': function () { M().regras_quantidade.push({ opcao: '', minimo: null, maximo: null, motivo: '' }); redesenharSecoes(['regras']); var l = painelEl('opcoes').querySelectorAll('[data-f="reg-op"]'); if (l.length) l[l.length - 1].focus(); },
    'reg-remove': function (d) { M().regras_quantidade.splice(Number(d.i), 1); redesenharSecoes(['regras']); var b = painelEl('opcoes').querySelector('[data-acao="reg-add"]'); if (b) b.focus(); },
    'pac-add': function () {
      var ats = []; M().partes.forEach(function (pt) { (pt.atributos || []).forEach(function (at) { if (at.chave && opsValidas(at).length) ats.push(at); }); });
      if (!ats.length) return;
      var u = {}; M().pacotes.forEach(function (x) { u[x.codigo] = true; });
      M().pacotes.push({ codigo: '', nome: '', ordem: M().pacotes.length + 1, quantidade_padrao: null, opcoes: ats.map(padraoDe) });
      redesenharSecoes(['pacotes']); var l = painelEl('opcoes').querySelectorAll('[data-f="pac-nome"]'); if (l.length) l[l.length - 1].focus();
    },
    'pac-remove': function (d) { M().pacotes.splice(Number(d.i), 1); M().pacotes.forEach(function (x, k) { x.ordem = k + 1; }); redesenharSecoes(['pacotes']); var b = painelEl('opcoes').querySelector('[data-acao="pac-add"]'); if (b) b.focus(); },

    'faixa-add': function () {
      if (!ehDono()) return; var fx = M().faixas, q = fx.length ? fx[fx.length - 1] * 2 : 25;
      while (fx.indexOf(q) >= 0) q++;
      fx.push(q); redesenharSecoes(['faixas', 'grade']); var l = painelEl('precos').querySelectorAll('[data-f="faixa"]'); if (l.length) { l[l.length - 1].focus(); l[l.length - 1].select(); } atualizarSimSaida();
    },
    'faixa-remove': function (d) {
      if (!ehDono()) return; var m = M(), i = Number(d.i), q = m.faixas[i];
      if (m.faixas.length <= 1) return;
      var tem = m.partes.some(function (pt) { return (pt.variantes || []).some(function (v) { return v.precos[q] != null; }); });
      function remover() {
        m.partes.forEach(function (pt) { (pt.variantes || []).forEach(function (v) { delete v.precos[q]; }); });
        m.faixas.splice(i, 1); tocar(); redesenharSecoes(['faixas', 'grade']); atualizarSimSaida(); estadoMsg('Faixa de ' + q + ' unidades removida.');
        var l = painelEl('precos').querySelectorAll('[data-f="faixa"]'); if (l.length) l[Math.min(i, l.length - 1)].focus();
      }
      if (!tem) { remover(); return; }
      U().confirmar({ titulo: 'Remover a faixa de ' + q + ' un.?', texto: 'Os preços digitados para ' + q + ' unidades neste produto serão apagados.', rotulo: 'Remover a faixa', perigo: true }).then(function (sim) { if (sim && S && S.ativo) remover(); });
    },
    'ajuste-add': function () {
      if (!ehDono()) return;
      var ad = todasOpcoes().filter(function (x) { return x.papel === 'adicional'; })[0];
      M().ajustes.push({ opcao: ad ? ad.codigo : '', tipo: 'percentual', valor: 0 }); redesenharSecoes(['ajustes']);
      var l = painelEl('precos').querySelectorAll('[data-f="ajuste-op"]'); if (l.length) l[l.length - 1].focus(); atualizarSimSaida();
    },
    'ajuste-remove': function (d) { if (!ehDono()) return; M().ajustes.splice(Number(d.i), 1); redesenharSecoes(['ajustes']); var b = painelEl('precos').querySelector('[data-acao="ajuste-add"]'); if (b) b.focus(); atualizarSimSaida(); },
    'colar-abrir': function (d, b) {
      S.ui.colar = !S.ui.colar; b.setAttribute('aria-expanded', S.ui.colar ? 'true' : 'false'); D.getElementById('sub-colar').hidden = !S.ui.colar;
      if (S.ui.colar) { S.ui.reaj = false; var r = painelEl('precos').querySelector('[data-acao="reaj-abrir"]'); if (r) r.setAttribute('aria-expanded', 'false'); D.getElementById('sub-reaj').hidden = true; D.getElementById('colar-texto').focus(); }
    },
    'colar-limpar': function () { S.ui.colarTexto = ''; D.getElementById('colar-texto').value = ''; S.raiz.querySelector('[data-colar-saida]').innerHTML = ''; S.ui.colarDifs = null; D.getElementById('colar-texto').focus(); },
    'colar-conferir': function () {
      if (!ehDono()) return;
      var saida = S.raiz.querySelector('[data-colar-saida]'), texto = S.ui.colarTexto || '';
      if (!texto.trim()) { saida.innerHTML = '<p class="campo__erro" style="display:flex">Cole as linhas da planilha antes de conferir.</p>'; D.getElementById('colar-texto').focus(); return; }
      if (!garantirSalvo()) return;
      var r = A().precos.ler(texto), meu = S.slug, difs = r.diferencas.filter(function (d) { return d.produto === meu; }), outras = r.diferencas.length - difs.length;
      S.ui.colarDifs = difs;
      var h = '';
      if (r.erros.length) h += '<div class="alerta alerta--erro">' + U().icone('erro') + '<div><p class="alerta__titulo">' + r.erros.length + (r.erros.length === 1 ? ' linha com problema' : ' linhas com problema') + '</p><ul>' +
        r.erros.slice(0, 10).map(function (e) { return '<li>Linha ' + e.linha + ': ' + esc(e.mensagem) + '</li>'; }).join('') + (r.erros.length > 10 ? '<li>E mais ' + (r.erros.length - 10) + '.</li>' : '') + '</ul></div></div>';
      if (outras > 0) h += '<p class="campo__ajuda">' + outras + (outras === 1 ? ' alteração é de outro produto e foi ignorada' : ' alterações são de outros produtos e foram ignoradas') + '. Para importar vários produtos, use a tela Preços.</p>';
      h += '<h4 class="editor-subtitulo">' + difs.length + (difs.length === 1 ? ' alteração encontrada' : ' alterações encontradas') + '</h4>' + htmlDiferencas(difs, 'Diferenças da planilha');
      if (difs.length) h += '<div class="admin-acoes">' + btnTexto('colar-aplicar', 'Aplicar ' + difs.length + (difs.length === 1 ? ' alteração' : ' alterações'), {}) + '</div>';
      saida.innerHTML = h;
      estadoMsg(difs.length + (difs.length === 1 ? ' alteração encontrada.' : ' alterações encontradas.') + (r.erros.length ? ' ' + r.erros.length + (r.erros.length === 1 ? ' linha com problema.' : ' linhas com problema.') : ''));
    },
    'colar-aplicar': function () {
      if (!ehDono() || !S.ui.colarDifs || !S.ui.colarDifs.length) return;
      var r = A().precos.aplicar(S.ui.colarDifs);
      if (!r.ok) { S.raiz.querySelector('[data-colar-saida]').insertAdjacentHTML('afterbegin', '<p class="campo__erro" style="display:flex">' + esc(r.erro) + '</p>'); return; }
      var n = r.alteradas; S.ui.colarDifs = null; S.ui.colarTexto = '';
      recarregar(n + (n === 1 ? ' preço aplicado' : ' preços aplicados') + ' ao rascunho às ' + hora() + '.');
      var t = D.getElementById('colar-texto'); if (t) t.value = '';
      var sa = S.raiz.querySelector('[data-colar-saida]'); if (sa) sa.innerHTML = '<div class="alerta alerta--sucesso">' + U().icone('sucesso') + '<div><p>' + n + (n === 1 ? ' preço aplicado' : ' preços aplicados') + ' ao rascunho. Publique para a loja mostrar.</p></div></div>';
      var b = painelEl('precos').querySelector('[data-acao="colar-abrir"]'); if (b) b.focus();
    },
    csv: function () {
      if (!garantirSalvo()) return;
      var txt = A().precos.modeloCsv([S.slug]);
      var blob = new Blob(['\ufeff' + txt], { type: 'text/csv;charset=utf-8' }), url = URL.createObjectURL(blob);
      var a = D.createElement('a'); a.href = url; a.download = 'precos-' + S.slug + '.csv'; D.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
      estadoMsg('Modelo CSV de ' + (S.obj.nome || S.slug) + ' baixado. Abra no Excel, edite a coluna preço e cole aqui.');
    },
    'reaj-abrir': function (d, b) {
      S.ui.reaj = !S.ui.reaj; b.setAttribute('aria-expanded', S.ui.reaj ? 'true' : 'false'); D.getElementById('sub-reaj').hidden = !S.ui.reaj;
      if (S.ui.reaj) { S.ui.colar = false; var c = painelEl('precos').querySelector('[data-acao="colar-abrir"]'); if (c) c.setAttribute('aria-expanded', 'false'); D.getElementById('sub-colar').hidden = true; D.getElementById('reaj-pct').focus(); }
    },
    'reaj-previa': function () {
      if (!ehDono()) return;
      var saida = S.raiz.querySelector('[data-reaj-saida]'), txt = String(S.ui.reajPct || '').trim().replace(',', '.');
      if (!/^-?\d+(\.\d+)?$/.test(txt)) { saida.innerHTML = '<p class="campo__erro" style="display:flex">Informe o percentual como número, por exemplo 8 ou -5,5.</p>'; D.getElementById('reaj-pct').focus(); return; }
      if (!garantirSalvo()) return;
      var arred = Number(S.ui.reajArred || 0.01), r = A().precos.simularReajuste([S.slug], Number(txt), arred);
      if (!r.ok) { saida.innerHTML = '<p class="campo__erro" style="display:flex">' + esc(r.erro) + '</p>'; return; }
      S.ui.reajDifs = { pct: Number(txt), arred: arred, n: r.diferencas.length };
      saida.innerHTML = '<h4 class="editor-subtitulo">Prévia do reajuste de ' + pct(Number(txt)) + '</h4>' + htmlDiferencas(r.diferencas, 'Prévia do reajuste') +
        (r.diferencas.length ? '<div class="admin-acoes">' + btnTexto('reaj-aplicar', 'Aplicar o reajuste em ' + r.diferencas.length + (r.diferencas.length === 1 ? ' preço' : ' preços'), {}) + '</div>' : '');
      estadoMsg('Prévia pronta: ' + r.diferencas.length + (r.diferencas.length === 1 ? ' preço muda.' : ' preços mudam.'));
    },
    'reaj-aplicar': function () {
      if (!ehDono() || !S.ui.reajDifs) return;
      var x = S.ui.reajDifs, r = A().precos.reajustar([S.slug], x.pct, x.arred);
      if (!r.ok) { S.raiz.querySelector('[data-reaj-saida]').insertAdjacentHTML('afterbegin', '<p class="campo__erro" style="display:flex">' + esc(r.erro) + '</p>'); return; }
      S.ui.reajDifs = null; S.ui.reajPct = '';
      recarregar('Reajuste de ' + pct(x.pct) + ' aplicado ao rascunho às ' + hora() + '.');
      var p = D.getElementById('reaj-pct'); if (p) p.value = '';
      var sa = S.raiz.querySelector('[data-reaj-saida]'); if (sa) sa.innerHTML = '<div class="alerta alerta--sucesso">' + U().icone('sucesso') + '<div><p>Reajuste aplicado a ' + r.alteradas + (r.alteradas === 1 ? ' preço' : ' preços') + ' do rascunho. Publique para a loja mostrar.</p></div></div>';
      var b = painelEl('precos').querySelector('[data-acao="reaj-abrir"]'); if (b) b.focus();
    },
    'prazo-add': function (d) {
      var f = d.fila, pr = M().producao, ult = pr.prazos.filter(function (x) { return x.fila === f; }).sort(function (a, b) { return (a.de || 0) - (b.de || 0); }).pop();
      var de = 1;
      if (ult) { if (ult.ate == null) { de = ult.de + 100; ult.ate = de - 1; } else de = ult.ate + 1; }
      pr.prazos.push({ fila: f, de: de, ate: null, dias_uteis: ult ? ult.dias_uteis : 6, taxa: ult ? ult.taxa : 0 });
      redesenharPainel('prazo', null);
      var l = painelEl('prazo').querySelectorAll('[data-f="prazo-de"]'); var alvo = null; l.forEach(function (x) { if (Number(x.getAttribute('data-i')) === pr.prazos.length - 1) alvo = x; }); if (alvo) alvo.focus();
    },
    'prazo-remove': function (d) {
      var pr = M().producao, i = Number(d.i), f = pr.prazos[i].fila;
      pr.prazos.splice(i, 1); redesenharPainel('prazo', null); focoFila(f);
    },
    'gab-add': function () {
      var at = variantesAtivas(); if (!at.length) return;
      M().gabaritos.push({ sku: at[0].v.sku, formato: 'pdf', orientacao: 'unica', escopo: 'variante', url_externa: '' });
      redesenharPainel('arte', null); var l = painelEl('arte').querySelectorAll('[data-f="gab-sku"]'); l[l.length - 1].focus();
    },
    'gab-remove': function (d) { M().gabaritos.splice(Number(d.i), 1); redesenharPainel('arte', null); var b = painelEl('arte').querySelector('[data-acao="gab-add"]'); if (b) b.focus(); },
    'sup-add': function (d) {
      var l = M().superficies[d.sku] = M().superficies[d.sku] || [];
      l.push([l.length ? 'face_' + (l.length + 1) : 'externa', l.length ? 'Face ' + (l.length + 1) : 'Face externa', 200, 100]);
      redesenharPainel('arte', null); var el = painelEl('arte').querySelectorAll('[data-f="sup-rot"][data-sku="' + cssEsc(d.sku) + '"]'); el[el.length - 1].focus();
    },
    'sup-remove': function (d) {
      var l = M().superficies[d.sku]; l.splice(Number(d.j), 1); if (!l.length) delete M().superficies[d.sku];
      redesenharPainel('arte', null);
    }
  };
  function aoClicar(ev) {
    var ir = ev.target.closest('[data-editor-ir]');
    if (ir) { ev.preventDefault(); irParaCampo(ir.getAttribute('data-editor-ir'), ir.getAttribute('data-aba')); return; }
    var t = ev.target.closest('[role="tab"]');
    if (t) { ativarAba(t.getAttribute('data-aba'), { foco: false }); return; }
    var b = ev.target.closest('[data-acao]'); if (!b || !S.raiz.contains(b)) return;
    if (b.getAttribute('aria-disabled') === 'true') { ev.preventDefault(); return; }
    var f = ACOES[b.getAttribute('data-acao')]; if (!f) return;
    var antes = JSON.stringify(S.obj);
    f(b.dataset, b);
    if (JSON.stringify(S.obj) !== antes) tocar();
  }
  function aoTeclar(ev) {
    var t = ev.target.closest && ev.target.closest('[role="tab"]');
    if (t && /^(ArrowLeft|ArrowRight|Home|End)$/.test(ev.key)) {
      var abas = ABAS.filter(function (a) { return abaVisivel(a[0]); }).map(function (a) { return a[0]; }), i = abas.indexOf(t.getAttribute('data-aba'));
      var j = ev.key === 'Home' ? 0 : ev.key === 'End' ? abas.length - 1 : (i + (ev.key === 'ArrowRight' ? 1 : -1) + abas.length) % abas.length;
      ev.preventDefault(); ativarAba(abas[j], { foco: true }); return;
    }
    // Enter numa célula de preço desce para a linha de baixo
    var c = ev.target.closest && ev.target.closest('[data-f="preco"]');
    if (c && ev.key === 'Enter') {
      ev.preventDefault();
      var q = c.getAttribute('data-q'), todos = [].slice.call(painelEl('precos').querySelectorAll('[data-f="preco"][data-q="' + q + '"]')), i2 = todos.indexOf(c);
      c.dispatchEvent(new Event('change', { bubbles: true }));
      var prox = todos[i2 + 1]; if (prox) { prox.focus(); prox.select(); }
    }
  }

  // ================================================================ saída com alterações não salvas
  // Sair do editor com alterações não salvas: a Navigation API cobre clique em link, voltar/avançar e troca de hash (o roteador
  // escuta o hashchange antes de qualquer outro ouvinte, então não dá para cancelar por ali). Sem ela, o clique em link é interceptado.
  function perguntarSair(hashDestino) {
    U().confirmar({ titulo: 'Sair sem salvar?', texto: 'Há alterações neste produto que ainda não foram salvas no rascunho. Se sair agora, elas serão perdidas.', rotulo: 'Sair sem salvar', perigo: true }).then(function (sim) {
      if (!sim || !S || !S.ativo) return;
      S.descartar = true; location.hash = hashDestino;
    });
  }
  function saindo(hash) {
    return !!hash && hash !== '#conteudo' && hash.split('?')[0] !== S.hashAtual.split('?')[0];
  }
  function aoNavegar(ev) {
    if (!S || !S.ativo || !sujo() || ev.navigationType === 'replace' || !ev.cancelable || !ev.destination.sameDocument) return;
    var h = new URL(ev.destination.url).hash;
    if (!saindo(h)) return;
    ev.preventDefault(); perguntarSair(h);
  }
  function aoClicarLink(ev) {
    if (!S || !S.ativo || !sujo() || ev.defaultPrevented) return;
    var a = ev.target.closest && ev.target.closest('a[href^="#"]'); if (!a || a.target === '_blank') return;
    var h = a.getAttribute('href');
    if (!saindo(h)) return;
    ev.preventDefault(); ev.stopPropagation(); perguntarSair(h);
  }
  function aoDescarregar(ev) { if (sujo() && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) { ev.preventDefault(); ev.returnValue = ''; return ''; } }

  // ================================================================ montagem da tela
  function htmlCasca() {
    return '<div class="container admin-corpo editor">' +
      '<nav class="migalhas" aria-label="Você está em"><ol><li><a href="#/admin">Produtos</a></li><li><span aria-current="page" data-migalha></span></li></ol></nav>' +
      '<div class="editor-topo"><div class="editor-topo__id"><h1 data-titulo></h1><div class="editor-topo__selos" data-selos></div></div>' +
      '<div class="editor-topo__acoes"><a class="botao botao--texto" data-previa href="#" target="_blank" rel="noopener">Pré-visualizar<span class="visualmente-oculto"> (abre em nova aba)</span></a>' +
      '<button type="button" class="botao botao--secundario" data-acao="salvar">Salvar rascunho</button>' +
      '<button type="button" class="botao botao--primario" data-acao="publicar" data-publicar-topo>Publicar</button></div></div>' +
      '<p class="editor-estado"><span class="editor-estado__sujo" data-sujo></span><span role="status" data-estado></span></p>' +
      '<div class="alerta alerta--aviso" data-arquivado hidden>' + U().icone('aviso') + '<div><p>Este produto está arquivado e não aparece na loja. Desarquive na lista de produtos para poder publicar.</p></div></div>' +
      '<div data-resumo></div>' +
      '<div class="editor-abas-rolagem"><div class="editor-abas" role="tablist" aria-label="Seções do produto">' +
      ABAS.map(function (a) { return '<button type="button" role="tab" class="editor-aba" id="aba-' + a[0] + '" data-aba="' + a[0] + '" aria-controls="painel-' + a[0] + '" aria-selected="false" tabindex="-1"><span>' + esc(a[1]) + '</span><span data-n-aba="' + a[0] + '"></span></button>'; }).join('') + '</div></div>' +
      '<div class="editor-paineis">' + ABAS.map(function (a) { return '<div role="tabpanel" class="editor-painel" id="painel-' + a[0] + '" data-aba="' + a[0] + '" aria-labelledby="aba-' + a[0] + '" hidden></div>'; }).join('') + '</div></div>';
  }
  function limparEditor(est) {
    if (!est) return;
    est.ativo = false; clearTimeout(est.timer);
    if (window.navigation) window.navigation.removeEventListener('navigate', est.guarda); else D.removeEventListener('click', est.guarda, true);
    window.removeEventListener('beforeunload', est.descarregar);
  }

  function renderEditor(main, params, query, anterior) {
    U().entrarModo();
    if (!A().perfil()) return U().telaPerfil(main);
    var dado = A().obter(params.slug);
    main.appendChild(U().barra('produtos'));
    if (!dado) {
      main.appendChild(U().h('<div class="container admin-corpo"><h1>Produto não encontrado</h1><p>Não existe um produto com o endereço “' + esc(params.slug) + '”.</p><p><a class="botao botao--secundario" href="#/admin">Voltar para a lista de produtos</a></p></div>'));
      return { titulo: 'Produto não encontrado · Catálogo', descricao: 'Produto não encontrado no catálogo.' };
    }
    var raiz = U().h(htmlCasca());
    main.appendChild(raiz);
    var obj = anterior && anterior.slug === dado.rascunho.slug ? anterior.obj : clone(dado.rascunho);
    S = { ativo: true, n: 0, raiz: raiz, slug: dado.rascunho.slug, dado: dado, obj: obj, base: anterior && anterior.slug === dado.rascunho.slug ? anterior.base : JSON.stringify(obj),
      aba: 'vitrine', renderizado: {}, obsoleto: {}, erros: {}, itens: [], ui: {}, sim: { escolhas: {}, qtd: '' }, slugAuto: false, descartar: false, hashAtual: '' };
    S.slugAuto = !dado.publicado && S.obj.slug === A().slugificar(S.obj.nome);
    S.perfilTela = A().perfil();
    S.descarregar = aoDescarregar;
    if (window.navigation) { S.guarda = aoNavegar; window.navigation.addEventListener('navigate', S.guarda); } else { S.guarda = aoClicarLink; D.addEventListener('click', S.guarda, true); }
    window.addEventListener('beforeunload', S.descarregar);
    raiz.addEventListener('input', aoEvento); raiz.addEventListener('change', aoEvento);
    raiz.addEventListener('click', aoClicar); raiz.addEventListener('keydown', aoTeclar);
    raiz.querySelector('[data-previa]').addEventListener('click', function (ev) {
      var a = ev.currentTarget; if (sujo() && !salvar({ silencioso: true })) { ev.preventDefault(); return; }
      a.setAttribute('href', '#/produto/' + encodeURIComponent(S.slug) + '?previa=1');
    });
    raiz.querySelector('[data-previa]').setAttribute('href', '#/produto/' + encodeURIComponent(S.slug) + '?previa=1');
    var est = S;
    if (PG.App && PG.App.aoSairDaRota) PG.App.aoSairDaRota(function () { limparEditor(est); if (S === est) S = null; });
    var aba = um(query && query.aba);
    contarPendencias();
    atualizarContadores();
    ativarAba(NOME_ABA[aba] ? aba : 'vitrine');
    return { titulo: (dado.rascunho.nome || 'Produto') + ' · Catálogo', descricao: 'Editor do produto no catálogo: vitrine, venda, opções, preços, prazos, arte e publicação.' };
  }
  function redesenhar(params, query) {
    var main = D.getElementById('conteudo');
    var anterior = S && S.ativo ? { slug: S.slug, obj: S.obj, base: S.base } : null;
    if (S) limparEditor(S);
    main.innerHTML = '';
    var meta = renderEditor(main, params, query, anterior);
    var h1 = main.querySelector('h1');
    if (h1) { h1.setAttribute('tabindex', '-1'); h1.focus({ preventScroll: true }); }
    if (meta && meta.titulo) D.title = meta.titulo + ' | PG Embalagem';
  }

  PG.Rotas.registrar('/admin/produto/:slug', {
    nome: 'admin-produto', titulo: 'Editar produto · Catálogo', manterAoMudarQuery: true,
    render: function (main, params, query) { return renderEditor(main, params, query, null); },
    atualizar: function (params, query) {
      if (S && S.ativo && S.slug === params.slug && A().perfil() && S.perfilTela === A().perfil()) { ativarAba(NOME_ABA[um(query.aba)] ? um(query.aba) : 'vitrine'); return; }
      redesenhar(params, query);
    }
  });
  // trocar o perfil (Dono/Equipe) muda o que a tela mostra: a próxima atualização redesenha tudo, mantendo o que foi digitado
  document.addEventListener('pg:admin-perfil', function () { if (S) S.perfilTela = null; });
})();
