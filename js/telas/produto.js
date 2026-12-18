/* Tela de produto configurável (#/produto/:slug): estado, opções, quantidade, resumo e URL.
   Integra PG.ProdutoEntrega (B) e PG.ProdutoExtras (C) pelo contrato da etapa E3. */
(function () {
  'use strict';

  var D = document, sessao = null, scriptsCarregados = {}, fmtDataCurta = null;
  var C = function () { return PG.Componentes; };
  var U = function () { return PG.App.Util; };
  var R = function () { return PG.regras; };
  var esc = function (s) { return C().esc(s); };
  var ic = function (n) { return C().icone(n); };
  var SEP = '<span class="visualmente-oculto">, </span>';
  var PAL = {
    couche: { t: '#F6F4F0', e: '#E6ECF3', d: '#C9D3E0' },
    kraft: { t: '#F4ECE1', e: '#B68D57', d: '#7A5A2E' }
  };

  function carregarScript(src, pronto) {
    if (scriptsCarregados[src] === true || D.querySelector('script[src="' + src + '"]')) {
      scriptsCarregados[src] = true; pronto(); return;
    }
    if (Array.isArray(scriptsCarregados[src])) { scriptsCarregados[src].push(pronto); return; }
    scriptsCarregados[src] = [pronto];
    var s = D.createElement('script');
    s.src = src;
    s.onload = function () {
      var fila = scriptsCarregados[src];
      scriptsCarregados[src] = true;
      if (Array.isArray(fila)) fila.forEach(function (fn) { fn(); });
    };
    s.onerror = function () { delete scriptsCarregados[src]; };
    D.head.appendChild(s);
  }
  function garantirCarrinho(pronto) { PG.Carrinho ? pronto() : carregarScript('js/carrinho.js', pronto); }
  function valorQuery(v) { return Array.isArray(v) ? (v[0] || '') : (v == null ? '' : String(v)); }
  function ordenar(lista) { return (lista || []).slice().sort(function (a, b) { return (a.ordem || 0) - (b.ordem || 0); }); }
  function fmtMed(t) { return String(t || '').replace(/\s+x\s+/g, ' × '); }
  function pluralDU(n) { return n === 1 ? '1 dia útil' : U().numero(n) + ' dias úteis'; }
  function dataAnuncio(iso) {
    if (!fmtDataCurta) fmtDataCurta = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'long', timeZone: 'UTC' });
    return fmtDataCurta.format(new Date(iso + 'T12:00:00Z'));
  }
  function mesmaLista(a, b) {
    if (!a || !b || a.length !== b.length) return false;
    var sa = a.slice().sort(), sb = b.slice().sort();
    for (var i = 0; i < sa.length; i++) if (sa[i] !== sb[i]) return false;
    return true;
  }
  function qtdInicial(cod, ops) {
    var f = R().faixaEfetiva(cod, ops);
    return (f.quantidades_tabeladas && f.quantidades_tabeladas.length) ? f.quantidades_tabeladas[0] : f.minimo;
  }
  function trocarOpcao(cod, lista, nova) {
    var r = R(), alvo = r.opcaoInfo(cod, nova);
    if (!alvo) return lista.slice();
    return lista.filter(function (c) {
      var ci = r.opcaoInfo(cod, c);
      return !(ci && ci.parte === alvo.parte && ci.atributo === alvo.atributo);
    }).concat([nova]);
  }
  function textoAjuste(motivo, antes, depois) {
    var m = (motivo || 'Esta escolha exige outra quantidade').replace(/\.$/, '');
    if (/^(Caixa|Laminação)\s/.test(m)) m = 'A ' + m.charAt(0).toLowerCase() + m.slice(1);
    return m + ', então mudamos de ' + U().numero(antes) + ' para ' + U().numero(depois) + '.';
  }
  function ajudaFaixa(f) {
    var mots = [f.motivo_minimo, f.motivo_maximo].filter(Boolean).map(function (m) { return esc(m.replace(/\.$/, '')); });
    var base = f.travada ? 'Com esta combinação, só ' + U().numero(f.minimo) + ' unidades.'
      : (!f.qtd_livre && f.quantidades_tabeladas && f.quantidades_tabeladas.length
        ? 'Quantidades disponíveis: ' + f.quantidades_tabeladas.map(U().numero).join(', ') + '.'
        : 'De ' + U().numero(f.minimo) + ' a ' + U().numero(f.maximo) + (f.multiplo > 1 ? ', em múltiplos de ' + U().numero(f.multiplo) : '') + '.');
    return base + (mots.length ? ' ' + mots.join('. ') + '.' : '');
  }

  // ---------------------------------------------------------------- URL e modo editar
  function resolverEntrada(item, query) {
    query = query || {};
    var regras = R(), cod = item.codigo, padraoOps = regras.opcoesPadrao(cod), padraoQtd = qtdInicial(cod, padraoOps);
    var avisoTopo = null, modoEditarId = null, modalidadeInicial = null, itemCar = null;
    var editarParam = valorQuery(query.editar).trim();
    if (editarParam && PG.Carrinho) {
      itemCar = PG.Carrinho.itens().filter(function (x) { return x.id === editarParam && x.produto_codigo === cod; })[0] || null;
      if (itemCar) { modoEditarId = itemCar.id; modalidadeInicial = itemCar.modalidade || itemCar.modalidade_codigo || null; }
      else avisoTopo = 'Este item não está mais no carrinho. Você pode configurar um novo pedido abaixo.';
    }
    var rawO = valorQuery(query.o).trim(), rawQ = valorQuery(query.q).trim(), rawS = valorQuery(query.s).trim();
    var temParams = Boolean(rawO || rawQ || rawS);
    var base = { opcoes: padraoOps, quantidade: padraoQtd, servicos: [], modoEditarId: modoEditarId, modalidadeInicial: modalidadeInicial, avisoTopo: avisoTopo };

    if (itemCar && !temParams) {
      var opIt = itemCar.opcoes.map(function (x) { return x.codigo; });
      var svIt = itemCar.servicos.map(function (x) { return x.codigo; });
      try {
        regras.cotar(cod, opIt, itemCar.quantidade); regras.validarServicos(cod, svIt);
        return Object.assign(base, { opcoes: opIt, quantidade: itemCar.quantidade, servicos: svIt });
      } catch (e) {
        return Object.assign(base, { avisoTopo: 'Algumas escolhas deste item não valem mais e voltaram ao padrão.' });
      }
    }
    if (!temParams) return base;
    try {
      var ops = padraoOps.slice();
      if (rawO) {
        var rec = rawO.split(',').map(function (x) { return x.trim(); }).filter(Boolean);
        if (!rec.length) throw new Error('vazio');
        var vistos = {};
        rec.forEach(function (c) {
          var inf = regras.opcaoInfo(cod, c); if (!inf) throw new Error('invalida');
          var k = inf.parte.codigo + '.' + inf.atributo.chave;
          if (vistos[k]) throw new Error('duplicada');
          vistos[k] = true; ops = trocarOpcao(cod, ops, c);
        });
      }
      regras.resolverVariantes(cod, ops);
      if (regras.incompatibilidades(cod, ops).length || regras.faixaEfetiva(cod, ops).vazia) throw new Error('invalida');
      var qtd = rawQ ? (/^\d+$/.test(rawQ) ? Number(rawQ) : NaN) : qtdInicial(cod, ops);
      if (!Number.isInteger(qtd)) throw new Error('qtd');
      regras.cotar(cod, ops, qtd);
      var svs = rawS ? rawS.split(',').map(function (x) { return x.trim(); }).filter(Boolean) : [];
      if (svs.length) regras.validarServicos(cod, svs);
      return Object.assign(base, { opcoes: ops, quantidade: qtd, servicos: svs });
    } catch (e) {
      return Object.assign(base, { avisoTopo: 'Algumas escolhas do link não valem mais e voltaram ao padrão.' });
    }
  }

  // ---------------------------------------------------------------- galeria isométrica reativa + legenda técnica
  function montarLegendaGaleria(item, ops) {
    var r = R(), multi = item.partes.length > 1, partes = [];
    ordenar(item.partes).forEach(function (pt) {
      var list = [];
      ordenar(pt.atributos).forEach(function (a) {
        var c = ops.filter(function (x) { var i = r.opcaoInfo(item.codigo, x); return i && i.parte === pt && i.atributo === a; })[0];
        if (!c || /^sem($|_)/.test(c)) return;
        var opc = r.opcaoInfo(item.codigo, c).opcao, txt = opc.rotulo_curto || opc.rotulo;
        if (a.chave === 'tamanho') txt = fmtMed(txt);
        if (a.chave === 'interior') { var m = /\(([^)]+)\)/.exec(txt); if (m) txt = m[1].charAt(0).toUpperCase() + m[1].slice(1); }
        list.push(txt);
      });
      if (list.length) partes.push(multi ? pt.nome + ': ' + list.join(' · ') : list.join(' · '));
    });
    return partes.join(' · ') || fmtMed(item.editorial && item.editorial.medida);
  }

  var pStr = function (p) { return p[0].toFixed(1) + ',' + p[1].toFixed(1); };
  var poly = function (pts, fill) { return '<polygon fill="' + fill + '" points="' + pts.map(pStr).join(' ') + '"/>'; };
  var cotaIso = function (a, b, dx, dy, rot, anc, tx, ty) {
    var p1 = [a[0] + dx, a[1] + dy], p2 = [b[0] + dx, b[1] + dy];
    return '<path class="galeria-cota__linha" d="M' + pStr([a[0] + dx * 0.25, a[1] + dy * 0.25]) + 'L' + pStr([a[0] + dx * 1.25, a[1] + dy * 1.25]) +
      'M' + pStr([b[0] + dx * 0.25, b[1] + dy * 0.25]) + 'L' + pStr([b[0] + dx * 1.25, b[1] + dy * 1.25]) +
      'M' + pStr(p1) + 'L' + pStr(p2) + '"/>' +
      '<text class="galeria-cota__texto" x="' + ((p1[0] + p2[0]) / 2 + tx).toFixed(1) + '" y="' + ((p1[1] + p2[1]) / 2 + ty).toFixed(1) + '" text-anchor="' + anc + '">' + esc(rot) + '</text>';
  };

  function montarSvgGaleria(item, ops) {
    var label = 'Ilustração da ' + item.nome + ': ' + montarLegendaGaleria(item, ops);
    if (item.codigo === 'caixa_tampa') {
      var pF = ops.indexOf('fundo_kraft') >= 0 ? PAL.kraft : PAL.couche;
      var pT = ops.indexOf('tampa_kraft') >= 0 ? PAL.kraft : PAL.couche;
      var dLx = 104, dLy = 60.3, dWx = 82, dWy = 47.6, hF = 34, hT = 14, x0 = 250, yF = 186, yT = 138;
      var f0 = [x0, yF], fL = [x0 - dLx, yF - dLy], fR = [x0 + dWx, yF - dWy], fB = [x0 - dLx + dWx, yF - dLy - dWy];
      var b0 = [x0, yF + hF], bL = [fL[0], fL[1] + hF], bR = [fR[0], fR[1] + hF], bB = [fB[0], fB[1] + hF];
      var t0 = [x0, yT], tL = [x0 - dLx - 3, yT - dLy - 1.7], tR = [x0 + dWx + 3, yT - dWy - 1.7], tB = [tL[0] + dWx + 3, tL[1] - dWy - 1.7];
      var tb0 = [t0[0], t0[1] + hT], tbL = [tL[0], tL[1] + hT], tbR = [tR[0], tR[1] + hT];
      var mT = poly([[t0[0] - dLx * 0.24 + dWx * 0.28, t0[1] - dLy * 0.24 - dWy * 0.28], [t0[0] - dLx * 0.72 + dWx * 0.28, t0[1] - dLy * 0.72 - dWy * 0.28], [t0[0] - dLx * 0.72 + dWx * 0.68, t0[1] - dLy * 0.72 - dWy * 0.68], [t0[0] - dLx * 0.24 + dWx * 0.68, t0[1] - dLy * 0.24 - dWy * 0.68]], '#012244');
      var refT = ops.indexOf('lam_tampa') >= 0
        ? '<path d="M' + pStr([t0[0] - dLx * 0.16 + dWx * 0.76, t0[1] - dLy * 0.16 - dWy * 0.76]) + 'L' + pStr([t0[0] - dLx * 0.84 + dWx * 0.24, t0[1] - dLy * 0.84 - dWy * 0.24]) + '" stroke="#FFFFFF" stroke-opacity="0.88" stroke-width="6" fill="none"/>'
        : '';
      return '<svg class="produto__svg" viewBox="0 0 480 260" role="img" aria-label="' + esc(label) + '">' +
        poly([[b0[0] - 8, b0[1] + 5], [bL[0] - 8, bL[1] + 5], [bB[0] - 8, bB[1] + 5], [bR[0] - 8, bR[1] + 5]], '#DDE2E8') +
        '<g stroke="#012244" stroke-width="2.5" stroke-linejoin="miter">' +
        poly([f0, fL, fB, fR], pF.t) + poly([f0, fL, bL, b0], pF.e) + poly([f0, fR, bR, b0], pF.d) +
        poly([t0, tL, tbL, tb0], pT.e) + poly([t0, tR, tbR, tb0], pT.d) + poly([t0, tL, tB, tR], pT.t) +
        '</g>' + mT + refT + '<g class="galeria-cota">' +
        cotaIso(bL, b0, -15, 8.7, '25 cm', 'end', -8, 12) + cotaIso(b0, bR, 15, 8.7, '18 cm', 'start', 8, 12) + '</g></svg>';
    }

    var ehG = ops.indexOf('26x9x18cm') >= 0, pal = ops.indexOf('kraft_140_ondae') >= 0 ? PAL.kraft : PAL.couche;
    var dLx = (ehG ? 26 : 13.5) * 4.9, dLy = dLx * 0.58, dWx = 18 * 4.9, dWy = dWx * 0.58, h = 50.4;
    var x0 = 236 + (dLx - dWx) / 2, y0 = 124 + (dLy + dWy - h) / 2;
    var t0 = [x0, y0], tL = [x0 - dLx, y0 - dLy], tR = [x0 + dWx, y0 - dWy], tB = [x0 - dLx + dWx, y0 - dLy - dWy];
    var b0 = [x0, y0 + h], bL = [tL[0], tL[1] + h], bR = [tR[0], tR[1] + h], bB = [tB[0], tB[1] + h];
    var marca = poly([[x0 - 0.28 * dLx, y0 - 0.28 * dLy + 0.3 * h], [x0 - 0.72 * dLx, y0 - 0.72 * dLy + 0.3 * h], [x0 - 0.72 * dLx, y0 - 0.72 * dLy + 0.68 * h], [x0 - 0.28 * dLx, y0 - 0.28 * dLy + 0.68 * h]], '#012244');
    var brilho = '';
    if (ops.indexOf('lam_brilho') >= 0) {
      var ba = [x0 - 0.16 * dLx + 0.74 * dWx, y0 - 0.16 * dLy - 0.74 * dWy];
      var bb = [x0 - 0.84 * dLx + 0.26 * dWx, y0 - 0.84 * dLy - 0.26 * dWy];
      brilho = '<path d="M' + pStr(ba) + 'L' + pStr(bb) + '" stroke="#FFFFFF" stroke-opacity="0.9" stroke-width="6" fill="none"/>' +
        '<path d="M' + pStr([ba[0] + 8, ba[1] + 4.6]) + 'L' + pStr([bb[0] + 8, bb[1] + 4.6]) + '" stroke="#FFFFFF" stroke-opacity="0.55" stroke-width="2" fill="none"/>';
    }
    return '<svg class="produto__svg" viewBox="0 0 480 260" role="img" aria-label="' + esc(label) + '">' +
      poly([[b0[0] - 8, b0[1] + 5], [bL[0] - 8, bL[1] + 5], [bB[0] - 8, bB[1] + 5], [bR[0] - 8, bR[1] + 5]], '#DDE2E8') +
      '<g stroke="#012244" stroke-width="2.5" stroke-linejoin="miter">' +
      poly([t0, tL, bL, b0], pal.e) + poly([t0, tR, bR, b0], pal.d) + poly([t0, tL, tB, tR], pal.t) +
      '<path fill="none" d="M' + pStr([(t0[0] + tR[0]) / 2, (t0[1] + tR[1]) / 2]) + 'L' + pStr([(tL[0] + tB[0]) / 2, (tL[1] + tB[1]) / 2]) + '"/>' +
      '</g>' + marca + brilho + '<g class="galeria-cota">' +
      cotaIso(bL, b0, -15, 8.7, ehG ? '26 cm' : '13,5 cm', 'end', -8, 12) +
      cotaIso(b0, bR, 15, 8.7, '18 cm', 'start', 8, 12) +
      cotaIso(tR, bR, 18, 0, '9 cm', 'start', 7, 4) + '</g></svg>';
  }

  // ---------------------------------------------------------------- galeria de varejo (fotos + prévia reativa) e ficha de compra
  function fotosDoProduto(item) {
    var ed = item.editorial || {}, lista = ed.fotos || item.fotos || [];
    return (lista && lista.length) ? lista : (ed.foto ? [ed.foto] : []);
  }
  function categoriaDoProduto(item) {
    var ed = item.editorial || {}, slug = item.categoria || ed.categoria || '';
    var lista = (PG.categorias && PG.categorias.length) ? PG.categorias : [];
    var cat = lista.filter(function (c) { return c.slug === slug; })[0];
    return cat ? { slug: cat.slug, nome: cat.nome } : null;
  }
  function htmlGaleriaVarejo(item) {
    var ed = item.editorial || {}, fotos = fotosDoProduto(item), total = fotos.length;
    var paineis = '', minis = '';
    fotos.forEach(function (f, i) {
      var opcoesImg = { sizes: '(min-width: 1024px) 50vw, 100vw', largura: 960, altura: 960, alt: item.nome + ', foto ' + (i + 1) + ' de ' + total };
      if (i === 0) {
        opcoesImg.prioritaria = true;
        opcoesImg.ilustracao = ed.ilustracao; opcoesImg.ilustracaoLargura = ed.ilustracao_w || 480; opcoesImg.ilustracaoAltura = ed.ilustracao_h || 360;
        opcoesImg.ilustracaoAlt = ed.ilustracao_alt || item.nome;
      }
      paineis += '<div class="produto__painel"' + (i === 0 ? '' : ' hidden') + ' data-painel="' + i + '">' + C().imagemFoto(f, opcoesImg) + '</div>';
      var miniImg = { sizes: '80px', largura: 480, altura: 480, alt: '' };
      if (i === 0) { miniImg.ilustracao = ed.ilustracao; miniImg.ilustracaoLargura = ed.ilustracao_w || 480; miniImg.ilustracaoAltura = ed.ilustracao_h || 360; }
      minis += '<button type="button" class="produto__mini" data-mini="' + i + '" aria-pressed="' + (i === 0) + '" aria-label="Foto ' + (i + 1) + ' de ' + total + '"' +
        (i === 0 ? '' : ' tabindex="-1"') + '>' + C().imagemFoto(f, miniImg) + '</button>';
    });
    var previaAtiva = total === 0;
    paineis += '<div class="produto__painel produto__previa"' + (previaAtiva ? '' : ' hidden') + ' data-painel="previa">' +
      '<div class="produto__previa-midia" data-galeria-midia></div>' +
      '<p class="produto__previa-legenda"><span class="produto__previa-etiqueta">Configuração atual</span><span class="produto__previa-texto" data-galeria-legenda></span></p></div>';
    minis += '<button type="button" class="produto__mini produto__mini--previa" data-mini="previa" aria-pressed="' + previaAtiva + '" aria-label="Prévia da sua caixa"' +
      (previaAtiva ? '' : ' tabindex="-1"') + '>' + ic('caixa') + '<span class="produto__mini-texto">Prévia</span></button>';
    return '<div class="produto__galeria-varejo" data-galeria-varejo>' +
      '<div class="produto__palco">' + paineis + '</div>' +
      '<div class="produto__minis" role="group" aria-label="Fotos e prévia de ' + esc(item.nome) + '">' + minis + '</div></div>';
  }
  function ligarGaleriaVarejo(raiz) {
    if (!raiz) return;
    var todas = function () { return [].slice.call(raiz.querySelectorAll('.produto__mini')); };
    var visiveis = function () { return todas().filter(function (b) { return !b.hidden; }); };
    function escolher(btn, foco) {
      var alvo = btn.getAttribute('data-mini');
      todas().forEach(function (b) { var on = b === btn; b.setAttribute('aria-pressed', String(on)); b.tabIndex = on ? 0 : -1; });
      [].forEach.call(raiz.querySelectorAll('.produto__painel'), function (p) { p.hidden = p.getAttribute('data-painel') !== alvo; });
      if (foco) btn.focus();
    }
    function renumerar() {
      var fotos = visiveis().filter(function (b) { return b.getAttribute('data-mini') !== 'previa'; });
      fotos.forEach(function (b, i) { b.setAttribute('aria-label', 'Foto ' + (i + 1) + ' de ' + fotos.length); });
    }
    raiz.addEventListener('click', function (ev) {
      var b = ev.target.closest('.produto__mini'); if (b && raiz.contains(b)) escolher(b, false);
    });
    raiz.addEventListener('keydown', function (ev) {
      var b = ev.target.closest && ev.target.closest('.produto__mini'); if (!b) return;
      var vis = visiveis(), i = vis.indexOf(b), n = vis.length, novo = -1;
      if (ev.key === 'ArrowRight' || ev.key === 'ArrowDown') novo = (i + 1) % n;
      else if (ev.key === 'ArrowLeft' || ev.key === 'ArrowUp') novo = (i - 1 + n) % n;
      else if (ev.key === 'Home') novo = 0;
      else if (ev.key === 'End') novo = n - 1;
      if (novo < 0) return;
      ev.preventDefault(); escolher(vis[novo], true);
    });
    // foto que não existe (ainda): some a miniatura e o painel; a primeira cai na ilustração do produto
    raiz.addEventListener('error', function (ev) {
      var img = ev.target; if (!img || img.tagName !== 'IMG') return;
      var mini = img.closest('.produto__mini'); if (!mini || mini.getAttribute('data-mini') === '0') return;
      if (!img.hidden && img.hasAttribute('data-foto')) return; // o tratamento global ainda vai tratar
      var pos = mini.getAttribute('data-mini'), painel = raiz.querySelector('.produto__painel[data-painel="' + pos + '"]');
      var eraAtiva = mini.getAttribute('aria-pressed') === 'true';
      mini.hidden = true; if (painel) painel.hidden = true;
      renumerar();
      if (eraAtiva) escolher(visiveis()[0], false);
    }, true);
  }
  function htmlCaracteristicas(item) {
    var ed = item.editorial || {}, lista = ed.caracteristicas || item.caracteristicas || [];
    if (!lista.length) return '';
    return '<ul class="produto__caracteristicas">' + lista.map(function (t) {
      return '<li>' + ic('check') + '<span>' + esc(t) + '</span></li>';
    }).join('') + '</ul>';
  }

  function renderSlugInexistente(main) {
    D.body.classList.remove('com-barra-fixa');
    main.innerHTML = '<div class="container produto produto--vazio"><nav class="migalhas" aria-label="Você está em"><ol>' +
      '<li><a href="#/">Início</a></li><li><a href="#/produtos">Produtos</a></li><li><span aria-current="page">Produto não encontrado</span></li></ol></nav>' +
      '<div class="vazio">' + C().caixaPG() + '<h1 class="vazio__titulo">Produto não encontrado</h1>' +
      '<p class="suave produto__vazio-texto">Este endereço não corresponde a uma embalagem configurável da PG Embalagem.</p>' +
      '<div class="produto__vazio-acoes"><a class="botao botao--primario" href="#/produtos">Ver todos os produtos</a>' +
      '<a class="botao botao--secundario" href="#/orcamento">Pedir orçamento</a></div></div></div>';
    return { titulo: 'Produto não encontrado', descricao: 'Produto não encontrado no catálogo da PG Embalagem.' };
  }

  // ---------------------------------------------------------------- sessão da tela de produto
  function criarSessao(main, item, entrada) {
    var regras = R(), codigo = item.codigo, ed = item.editorial || {};
    var ajustes = {}, selosEstaticos = {}, regrasQtd = {};
    (item.ajustes || []).forEach(function (aj) { ajustes[aj.opcao] = aj; });
    (item.regras_quantidade || []).forEach(function (r) { regrasQtd[r.opcao] = r; });
    item.partes.forEach(function (pt) {
      pt.atributos.forEach(function (a) {
        a.opcoes.forEach(function (o) {
          var s = [], rq = regrasQtd[o.codigo];
          if (rq && rq.minimo) s.push({ texto: 'Mín. ' + U().numero(rq.minimo) + ' un.' });
          if (rq && rq.maximo) s.push({ texto: 'Máx. ' + U().numero(rq.maximo) + ' un.' });
          if (o.prazo_extra_du) s.push({ texto: '+' + pluralDU(o.prazo_extra_du), tipo: 'info' });
          if (regras.filasVetadas(codigo, [o.codigo]).length) s.push({ texto: 'Só entrega Padrão', tipo: 'aviso' });
          selosEstaticos[o.codigo] = s;
        });
      });
    });

    var estado = {
      item: item, codigo: codigo, opcoes: entrada.opcoes.slice(), quantidade: entrada.quantidade,
      servicos: entrada.servicos.slice(), skus: [], cotacao: null, erro: null, agora: new Date()
    };
    var modoEditarId = entrada.modoEditarId, modalidadeInicial = entrada.modalidadeInicial || null;
    var modalidadeAtual = modalidadeInicial, avisoQuedaModalidade = null, avisoTopoTexto = entrada.avisoTopo;
    var erroQuantidade = null, entregaResultado = null, sucessoResumo = null;
    var ultimoBlocoValoresHtml = '', assinaturaTabela = null, ultimoHashGravado = null;
    var ultimoPrecoAnunciado = null, timerAnuncio = null, montado = false, emSincronizacao = false, focarAposAbrirDrawer = false;
    var grupos = {}, listaGrupos = [], campoQtd = null, carrosselPacotes = null;
    var entregaMod = null, condicoesMod = null, servicosMod = null, gabaritosMod = null;
    var barra = null, btnBarraFixa = null, resumoAcoes = null, drawerRefs = null;

    var info = function (c) { return regras.opcaoInfo(codigo, c); };
    var tituloResumoAtual = function () { return modoEditarId ? 'Editar item' : 'Resumo'; };
    var nomeOpcaoCurto = function (codOpc) {
      var oi = info(codOpc);
      return oi && oi.opcao ? (oi.opcao.rotulo_curto || oi.opcao.rotulo).replace(/\s+externa$/i, '') : (codOpc || 'esta opção');
    };
    var urlOrcamento = function (q) {
      var cepOrc = entregaResultado && entregaResultado.cep ? String(entregaResultado.cep).replace(/\D/g, '') : '';
      return '#/orcamento?de=' + encodeURIComponent(item.slug) + '&q=' + encodeURIComponent(q != null ? q : estado.quantidade) +
        '&o=' + estado.opcoes.map(encodeURIComponent).join(',') +
        (cepOrc.length === 8 ? '&cep=' + cepOrc : '');
    };
    var vetoExpressaAtual = function () {
      if (entregaResultado && entregaResultado.expressa_vetada) return entregaResultado.expressa_vetada;
      var vet = regras.filasVetadas(codigo, estado.opcoes);
      return vet && vet.length ? { opcao: vet[0].opcao, motivo: vet[0].motivo } : null;
    };

    function recalcularEstado() {
      estado.agora = new Date(); estado.skus = []; estado.cotacao = null; estado.erro = null;
      try { estado.skus = regras.resolverVariantes(codigo, estado.opcoes).map(function (x) { return x.variante.sku; }); }
      catch (e) { estado.erro = e; return; }
      if (erroQuantidade) { estado.erro = new PG.Regras.ErroRegra('quantidade_invalida', { motivo: erroQuantidade }); return; }
      try { estado.cotacao = regras.cotar(codigo, estado.opcoes, estado.quantidade); }
      catch (e) { estado.erro = e; }
    }

    function resumoServicosAtual() {
      try { return regras.resumoServicos(codigo, estado.servicos); }
      catch (e) { return { itens: [], preco_total: 0, prazo_dias: 0 }; }
    }

    function dadosEntregaEscolhida() {
      if (!entregaResultado || entregaResultado.sem_entrega || !entregaResultado.escolhida) return null;
      var e = entregaResultado.escolhida;
      return {
        codigo: e.codigo || e.servico_codigo || null,
        nome: e.nome || e.servico_nome || 'Entrega',
        preco: e.preco != null ? e.preco : e.preco_frete,
        data_entrega: e.data_entrega,
        corte_texto: e.corte_texto || (e.corte_arte ? 'Envie a arte até ' + e.corte_arte : ''),
        dias_extra_servicos: e.dias_extra_servicos != null ? e.dias_extra_servicos : (resumoServicosAtual().prazo_dias || 0)
      };
    }

    function calcularTotais() {
      if (!estado.cotacao || erroQuantidade) return null;
      var serv = resumoServicosAtual(), ent = dadosEntregaEscolhida();
      var cP = regras.centavos(estado.cotacao.preco_total), cS = regras.centavos(serv.preco_total), cF = ent ? regras.centavos(ent.preco) : 0;
      return {
        produto: estado.cotacao.preco_total, unitario: estado.cotacao.preco_unitario,
        servicos: serv, entrega: ent, total: regras.reais(cP + cS + cF)
      };
    }

    var textoTotalAnuncio = function (t) { return t ? (t.entrega ? 'Total com frete: ' : 'Total: ') + U().moeda(t.total) + '.' : ''; };

    function motivoBloqueio() {
      if (erroQuantidade) return erroQuantidade;
      if (estado.erro) return (estado.erro.detalhe && estado.erro.detalhe.motivo) || 'Revise as escolhas acima para continuar.';
      if (!estado.cotacao) return 'Escolha uma combinação válida para continuar.';
      if (entregaResultado && entregaResultado.sem_entrega) return 'Não entregamos no CEP ' + entregaResultado.cep + ' com esta configuração.';
      return null;
    }

    function sincronizarUrl() {
      var p = [];
      if (modoEditarId) p.push('editar=' + encodeURIComponent(modoEditarId));
      if (estado.opcoes.length) p.push('o=' + estado.opcoes.map(encodeURIComponent).join(','));
      if (estado.quantidade != null) p.push('q=' + encodeURIComponent(estado.quantidade));
      if (estado.servicos.length) p.push('s=' + estado.servicos.map(encodeURIComponent).join(','));
      var novo = '#/produto/' + encodeURIComponent(item.slug) + (p.length ? '?' + p.join('&') : '');
      ultimoHashGravado = novo;
      if (location.hash !== novo) PG.Rotas.ir(novo, { substituir: true });
    }

    function cancelarAnuncioPreco() {
      clearTimeout(timerAnuncio);
      var t = calcularTotais();
      if (t) ultimoPrecoAnunciado = t.total;
    }
    function anunciarUnico(texto) { cancelarAnuncioPreco(); if (texto) C().anunciar(texto); }
    function agendarAnuncioPreco() {
      clearTimeout(timerAnuncio);
      if (!montado) return;
      var t = calcularTotais();
      if (!t || t.total === ultimoPrecoAnunciado) return;
      timerAnuncio = setTimeout(function () {
        var atual = calcularTotais();
        if (!atual || atual.total === ultimoPrecoAnunciado) return;
        ultimoPrecoAnunciado = atual.total;
        C().anunciar('Preço atualizado: ' + U().moeda(atual.total) + '.');
      }, 400);
    }

    var limparAvisosGrupos = function () { listaGrupos.forEach(function (g) { g.el.limparAviso(); }); };
    var mostrarAvisoGrupo = function (ch, op) { limparAvisosGrupos(); if (grupos[ch]) grupos[ch].mostrarAviso(C().avisoMudanca(op)); };
    var focarMarcadaDoGrupo = function (ch) {
      var g = grupos[ch]; if (!g) return null;
      var alvo = g.querySelector('.opcao[aria-checked="true"]') || g.querySelector('.opcao:not([aria-disabled="true"])');
      if (alvo) alvo.focus();
      return null;
    };
    var limparAvisoTopo = function () {
      if (!avisoTopoTexto) return;
      avisoTopoTexto = null;
      var box = main.querySelector('[data-aviso-topo]');
      if (box) { box.innerHTML = ''; box.hidden = true; }
    };
    var desfazerPara = function (cfgAntes, qtdAntes) {
      return function () {
        estado.opcoes = cfgAntes; estado.quantidade = qtdAntes; erroQuantidade = null;
        sincronizarTudo({ silencioso: true }); cancelarAnuncioPreco();
      };
    };

    function separarNomesOpcoes(grupoEl) {
      grupoEl.querySelectorAll('.opcao').forEach(function (b) {
        if (b.querySelector('[data-sep-a11y]')) return;
        var sep = function (txt) {
          var s = D.createElement('span'); s.className = 'visualmente-oculto'; s.setAttribute('data-sep-a11y', '1'); s.textContent = txt; return s;
        };
        var letra = b.querySelector('.opcao__letra');
        if (letra && letra.nextSibling) letra.parentNode.insertBefore(sep(' · '), letra.nextSibling);
        var blocos = b.querySelectorAll('.opcao__detalhe, .opcao__preco, .opcao__selos, .opcao__motivo');
        for (var i = 0; i < blocos.length; i++) b.insertBefore(sep(', '), blocos[i]);
        var selos = b.querySelectorAll('.opcao__selos .selo');
        for (var j = 1; j < selos.length; j++) selos[j].parentNode.insertBefore(sep(', '), selos[j]);
      });
    }

    function opcoesDoAtributo(pt, a) {
      var ch = pt.codigo + '.' + a.chave;
      return ordenar(a.opcoes).map(function (o) {
        var av = regras.avaliarOpcao(codigo, estado.opcoes, estado.quantidade, o.codigo);
        var ind = av.estado.indexOf('indisponivel') === 0, aj = ajustes[o.codigo];
        var opt = {
          valor: o.codigo, nome: o.rotulo_curto || o.rotulo,
          detalhe: av.estado === 'ajusta_quantidade' ? 'Ajusta a quantidade para ' + U().numero(av.quantidade_nova) + ' un.' : null,
          preco: aj ? (aj.tipo === 'percentual' ? '+' + String(aj.valor).replace('.', ',') + '% no preço' : '+ ' + U().moeda(aj.valor) + ' por unidade') : null,
          selos: selosEstaticos[o.codigo] || [], indisponivel: ind, motivo: av.motivo,
          acao: ind && av.acao_rapida ? { texto: av.acao_rapida.texto, aoClicar: function () { aplicarAcaoRapida(ch, o.codigo, av.acao_rapida); } } : null
        };
        if (/papel/.test(a.chave)) opt.amostra = /kraft/.test(o.codigo) ? 'kraft' : 'couche';
        if (a.chave === 'tamanho' && o.rotulo_curto && o.rotulo_curto.indexOf(' · ') > 0) {
          opt.letra = o.rotulo_curto.split(' · ')[0]; opt.nome = fmtMed(o.rotulo); opt.nomeCompleto = fmtMed(o.rotulo_curto);
        }
        return opt;
      });
    }

    function valorAtualAtributo(pt, a) {
      return estado.opcoes.filter(function (c) { var i = info(c); return i && i.parte === pt && i.atributo === a; })[0];
    }

    function redesenharGrupos() {
      listaGrupos.forEach(function (g) {
        g.el.atualizar(opcoesDoAtributo(g.parte, g.atributo), valorAtualAtributo(g.parte, g.atributo));
        separarNomesOpcoes(g.el);
      });
    }

    function redesenharGaleria() {
      var midia = main.querySelector('[data-galeria-midia]'), cap = main.querySelector('[data-galeria-legenda]');
      if (midia) midia.innerHTML = montarSvgGaleria(item, estado.opcoes);
      if (cap) cap.textContent = montarLegendaGaleria(item, estado.opcoes);
    }

    function redesenharPacotes() {
      if (!carrosselPacotes) return;
      var bateu = null;
      (item.pacotes || []).forEach(function (pk) { if (mesmaLista(estado.opcoes, pk.opcoes)) bateu = pk.codigo; });
      carrosselPacotes.querySelectorAll('.pacote').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-pacote') === bateu)); });
    }

    function atualizarMarcacaoTabela() {
      var box = main.querySelector('[data-tabela-quantidades]'), leg = main.querySelector('[data-legenda-preco]');
      if (box) {
        box.querySelectorAll('tr[data-qtd-linha]').forEach(function (tr) {
          var atual = !erroQuantidade && Number(tr.getAttribute('data-qtd-linha')) === estado.quantidade;
          tr.classList.toggle('tabela-qtd__linha--atual', atual);
          if (atual) tr.setAttribute('aria-current', 'true'); else tr.removeAttribute('aria-current');
          var btn = tr.querySelector('[data-escolher-qtd]'); if (btn) btn.setAttribute('aria-pressed', String(atual));
        });
      }
      if (leg) {
        var interp = Boolean(estado.cotacao && estado.cotacao.origem_preco === 'interpolado');
        leg.textContent = interp ? 'Preço calculado para esta quantidade.' : 'Clique numa linha para escolher a quantidade.';
        leg.classList.toggle('produto__legenda-preco--interpolado', interp);
      }
    }

    function redesenharTabelaQuantidades() {
      var box = main.querySelector('[data-tabela-quantidades]'), leg = main.querySelector('[data-legenda-preco]');
      if (!box) return;
      var novaAss = estado.opcoes.slice().sort().join('|');
      if (assinaturaTabela === novaAss && box.querySelector('table')) { atualizarMarcacaoTabela(); return; }
      assinaturaTabela = novaAss;
      var lista = [];
      try { lista = regras.cotarQuantidades(codigo, estado.opcoes); } catch (e) { lista = []; }
      if (!lista.length) { box.innerHTML = ''; if (leg) leg.textContent = ''; return; }
      box.innerHTML = '<table class="tabela-qtd"><caption class="visualmente-oculto">Tabela de preços por quantidade</caption>' +
        '<thead><tr><th scope="col">Quantidade</th><th scope="col">Total</th><th scope="col">Unitário</th></tr></thead><tbody>' +
        lista.map(function (c) {
          var atual = !erroQuantidade && c.quantidade === estado.quantidade;
          var desc = c.desconto_pct > 0 ? ' <span class="selo selo--sucesso">-' + c.desconto_pct + '%</span>' : '';
          return '<tr class="tabela-qtd__linha' + (atual ? ' tabela-qtd__linha--atual' : '') + '" data-qtd-linha="' + c.quantidade + '"' + (atual ? ' aria-current="true"' : '') + '>' +
            '<th scope="row" class="tabela-qtd__celula tabela-qtd__celula--qtd"><button type="button" class="tabela-qtd__escolher" data-escolher-qtd="' + c.quantidade + '" aria-pressed="' + atual + '">' +
            '<span class="tabela-qtd__numero">' + U().numero(c.quantidade) + ' un.</span>' + desc +
            '<span class="visualmente-oculto">, ' + esc(U().moeda(c.preco_total)) + ', ' + esc(U().moeda(c.preco_unitario)) + ' por unidade</span></button></th>' +
            '<td class="tabela-qtd__celula tabela-qtd__celula--total" data-rotulo="Total"><strong>' + esc(U().moeda(c.preco_total)) + '</strong></td>' +
            '<td class="tabela-qtd__celula tabela-qtd__celula--unit" data-rotulo="Unitário">' + esc(U().moeda(c.preco_unitario)) + ' <span class="suave">cada</span></td></tr>';
        }).join('') + '</tbody></table>';
      atualizarMarcacaoTabela();
    }

    function htmlFichaTecnica() {
      var linhas = [], multi = item.partes.length > 1;
      ordenar(item.partes).forEach(function (pt) {
        if (multi) {
          // E4: produto de 2 peças — subtítulo por peça com o preço dela (preço do conjunto com detalhe por peça)
          var cp = estado.cotacao && (estado.cotacao.partes || []).filter(function (x) { return x.parte_codigo === pt.codigo; })[0];
          linhas.push('<div class="resumo-ficha__item resumo-ficha__peca"><dt>' + esc(pt.nome) + '</dt><dd>' + (cp ? esc(U().moeda(cp.preco)) : '') + '</dd></div>');
        }
        ordenar(pt.atributos).forEach(function (a) {
          var cod = valorAtualAtributo(pt, a); if (!cod) return;
          var opc = info(cod).opcao, nome = opc.rotulo_curto || opc.rotulo;
          if (a.chave === 'tamanho') nome = fmtMed(nome);
          var unico = !multi && /^sem($|_)/.test(cod);
          var rot = multi ? a.rotulo.replace(/\s+d[ao]\s+(tampa|fundo)$/i, '') : a.rotulo;
          linhas.push('<div class="resumo-ficha__item' + (unico ? ' resumo-ficha__item--unico' : '') + '"><dt' + (unico ? ' class="visualmente-oculto"' : '') + '>' + esc(rot) + '</dt><dd>' + esc(nome) + '</dd></div>');
        });
      });
      return '<dl class="resumo-ficha" aria-label="Configuração escolhida">' + linhas.join('') + '</dl>';
    }

    function htmlAlertaSucesso() {
      return sucessoResumo ? C().alerta('sucesso', sucessoResumo.titulo, sucessoResumo.texto, '', 'tabindex="-1"') : '';
    }

    function htmlCorpoResumo(noDrawer) {
      var t = calcularTotais(), motivo = motivoBloqueio(), ent = dadosEntregaEscolhida();
      var semEntrega = Boolean(entregaResultado && entregaResultado.sem_entrega);
      var idMotivo = noDrawer ? 'drawer-motivo-bloqueio' : 'resumo-motivo-bloqueio';
      var blocoPreco = '';

      if (t) {
        var linhas = '<div class="resumo-linha"><span>' + esc(U().numero(estado.quantidade)) + ' unidades <small class="suave">(' + esc(U().moeda(t.unitario)) + ' cada)</small></span><strong class="preco">' + esc(U().moeda(t.produto)) + '</strong></div>';
        if (estado.cotacao.origem_preco === 'interpolado') linhas += '<p class="pequeno suave resumo-nota">Preço calculado para esta quantidade.</p>';
        if (t.servicos.itens.length) {
          linhas += '<div class="resumo-grupo"><p class="rotulo resumo-grupo__titulo">Serviços</p>' +
            t.servicos.itens.map(function (s) { return '<div class="resumo-linha"><span>' + esc(s.nome) + '</span><span class="preco">' + esc(U().moeda(s.preco)) + '</span></div>'; }).join('') + '</div>';
        }
        linhas += '<div class="resumo-grupo"><p class="rotulo resumo-grupo__titulo">Entrega</p>';
        if (semEntrega) {
          linhas += '<p class="pequeno resumo-entrega-alerta">Não entregamos no CEP ' + esc(entregaResultado.cep) + '.</p>' +
            '<a class="botao botao--texto resumo-ir-cep" href="' + esc(urlOrcamento()) + '">Pedir orçamento para este CEP</a>';
        } else if (ent) {
          var cL = ent.corte_texto ? ent.corte_texto.replace(/\.$/, '') : '';
          var cF = cL ? cL.charAt(0).toLowerCase() + cL.slice(1) : '';
          linhas += '<div class="resumo-linha"><span>' + esc(ent.nome) + '</span><span class="preco">' + esc(U().moeda(ent.preco)) + '</span></div>' +
            '<p class="pequeno suave resumo-entrega-detalhe">Entrega prevista em <strong class="data">' + esc(U().dataLonga(ent.data_entrega)) + '</strong>' + (cF ? ' · ' + esc(cF) : '') + '.</p>';
          if (ent.dias_extra_servicos > 0) linhas += '<p class="pequeno suave resumo-entrega-detalhe">+ ' + esc(pluralDU(ent.dias_extra_servicos)) + ' pelos serviços.</p>';
          if (avisoQuedaModalidade) linhas += '<p class="pequeno resumo-entrega-veto">' + esc(avisoQuedaModalidade) + '</p>';
        } else {
          var veto = vetoExpressaAtual();
          if (veto) linhas += '<p class="pequeno resumo-entrega-veto">Com ' + esc(nomeOpcaoCurto(veto.opcao)) + ', só entrega Padrão.</p>';
          linhas += '<p class="pequeno suave resumo-entrega-detalhe">Informe o CEP na seção de entrega para ver frete e data.</p>' +
            '<button type="button" class="botao botao--texto resumo-ir-cep" data-ir-cep>Ir para o cálculo de frete</button>';
        }
        linhas += '</div>';
        var sub = semEntrega ? '<small class="suave">Frete sob orçamento</small>' : (ent ? '' : '<small class="suave">+ frete</small>');
        ultimoBlocoValoresHtml = linhas + '<div class="resumo-total"><div class="resumo-total__rotulo">' + (ent ? 'Total com frete' : 'Total') + sub + '</div><strong class="resumo-total__valor preco">' + esc(U().moeda(t.total)) + '</strong></div>';
        blocoPreco = '<div class="resumo-valores">' + ultimoBlocoValoresHtml + '</div>';
      } else {
        blocoPreco = '<div class="resumo-valores resumo-valores--invalido">' +
          (ultimoBlocoValoresHtml ? '<div class="resumo-valores__fundo" aria-hidden="true">' + ultimoBlocoValoresHtml + '</div>' : '') +
          '<div class="resumo-valores__sobreposicao"><p class="pequeno resumo-valores__aviso">Preço indisponível com a configuração atual.</p></div></div>';
      }

      var textoMotivo = erroQuantidade ? 'Quantidade inválida' : motivo;
      var attrsMotivo = 'id="' + esc(idMotivo) + '"' + (erroQuantidade ? ' aria-describedby="produto-qtd-erro"' : '');
      return htmlFichaTecnica() + blocoPreco +
        '<p class="pequeno suave resumo-prazo-arte">' + ic('info') + '<span>O prazo conta depois da aprovação da arte.</span></p>' +
        (motivo ? C().alerta('aviso', '', esc(textoMotivo), '', attrsMotivo) : '');
    }

    function criarBlocoAcoes(origem, idMotivo) {
      var wrap = D.createElement('div');
      wrap.className = origem === 'drawer' ? 'produto-resumo__drawer-rodape' : 'produto-resumo__acoes';
      var btnIr = D.createElement('a');
      btnIr.className = 'botao botao--primario botao--bloco'; btnIr.href = '#/carrinho';
      btnIr.textContent = 'Ir para o carrinho'; btnIr.setAttribute('data-ir-carrinho', ''); btnIr.hidden = true;
      var btnP = D.createElement('button');
      btnP.type = 'button'; btnP.className = 'botao botao--primario botao--bloco'; btnP.setAttribute('data-acao-principal', '');
      var btnC = D.createElement('a');
      btnC.className = 'botao botao--secundario botao--bloco'; btnC.href = '#/carrinho';
      btnC.textContent = 'Cancelar edição'; btnC.setAttribute('data-cancelar-edicao', ''); btnC.hidden = true;
      wrap.appendChild(btnIr); wrap.appendChild(btnP); wrap.appendChild(btnC);
      btnP.addEventListener('click', function () { executarAcaoPrincipal(origem); });
      if (origem === 'drawer') { btnIr.addEventListener('click', fecharDrawerResumo); btnC.addEventListener('click', fecharDrawerResumo); }
      return { el: wrap, btnIr: btnIr, btnPrincipal: btnP, btnCancelar: btnC, idMotivo: idMotivo };
    }

    function atualizarBlocoAcoes(refs) {
      if (!refs) return;
      var bloq = Boolean(motivoBloqueio()), pos = Boolean(sucessoResumo) && !bloq;
      refs.el.classList.toggle('produto-resumo__acoes--editar', Boolean(modoEditarId) && !pos);
      refs.btnIr.hidden = !pos; refs.btnCancelar.hidden = !modoEditarId || pos;
      refs.btnPrincipal.classList.toggle('botao--primario', !pos);
      refs.btnPrincipal.classList.toggle('botao--secundario', pos);
      refs.btnPrincipal.textContent = modoEditarId ? 'Salvar alterações' : (pos ? 'Adicionar outro igual' : 'Adicionar ao carrinho');
      if (bloq) { refs.btnPrincipal.setAttribute('aria-disabled', 'true'); refs.btnPrincipal.setAttribute('aria-describedby', erroQuantidade ? refs.idMotivo + ' produto-qtd-erro' : refs.idMotivo); }
      else { refs.btnPrincipal.removeAttribute('aria-disabled'); refs.btnPrincipal.removeAttribute('aria-describedby'); }
    }

    function fecharDrawerResumo() {
      if (drawerRefs && drawerRefs.alerta && drawerRefs.alerta.isConnected) {
        var cam = drawerRefs.alerta.closest('[data-drawer-aberto]');
        if (cam && cam.__fechar) cam.__fechar(true);
      }
    }

    // Bloco de preço do topo: usa a cotação atual (quantidade e total do estado); chamado a cada redesenharResumo
    function redesenharPrecoTopo() {
      var box = main.querySelector('[data-preco-topo]'); if (!box) return;
      var cot = (!erroQuantidade && estado.cotacao) ? estado.cotacao : null;
      var seloOnline = '<span class="selo selo--info produto__preco-selo">Compra online</span>';
      box.innerHTML = cot
        ? '<p class="produto__preco-linha"><span class="produto__preco-qtd">' + esc(U().numero(estado.quantidade)) + (estado.quantidade === 1 ? ' unidade por' : ' unidades por') + '</span> ' +
          '<strong class="produto__preco-total preco">' + esc(U().moeda(cot.preco_total)) + '</strong> ' +
          '<span class="produto__preco-unit">' + esc(U().moeda(cot.preco_unitario)) + '/un.</span></p>' + seloOnline
        : '<p class="produto__preco-linha produto__preco-linha--indisponivel">Preço indisponível com a configuração atual.</p>' + seloOnline;
    }

    function redesenharResumo() {
      var corpo = main.querySelector('[data-resumo-corpo]'), alerta = main.querySelector('[data-resumo-alerta]');
      if (corpo) corpo.innerHTML = htmlCorpoResumo(false);
      if (alerta) { alerta.innerHTML = htmlAlertaSucesso(); alerta.hidden = !sucessoResumo; }
      atualizarBlocoAcoes(resumoAcoes);
      redesenharPrecoTopo();

      if (drawerRefs && drawerRefs.corpo && drawerRefs.corpo.isConnected) {
        drawerRefs.alerta.innerHTML = htmlAlertaSucesso(); drawerRefs.alerta.hidden = !sucessoResumo;
        drawerRefs.corpo.innerHTML = htmlCorpoResumo(true);
        atualizarBlocoAcoes(drawerRefs.acoes);
      }

      if (barra && btnBarraFixa) {
        var t = calcularTotais(), motivo = motivoBloqueio(), bloq = Boolean(motivo);
        var semEnt = Boolean(entregaResultado && entregaResultado.sem_entrega), pos = Boolean(sucessoResumo) && !bloq;
        var infoB = t
          ? U().numero(estado.quantidade) + ' un. · ' + U().moeda(t.unitario) + ' cada · ' + (semEnt ? 'Frete sob orçamento' : (t.entrega ? 'com frete ' + t.entrega.nome : '+ frete'))
          : (erroQuantidade ? 'Quantidade inválida' : (motivo || 'Revise a quantidade ou as opções'));
        btnBarraFixa.textContent = pos ? 'Ir para o carrinho' : (modoEditarId ? 'Salvar alterações' : 'Adicionar ao carrinho');
        if (bloq) { btnBarraFixa.setAttribute('aria-disabled', 'true'); btnBarraFixa.setAttribute('aria-describedby', erroQuantidade ? 'barra-fixa-info produto-qtd-erro' : 'barra-fixa-info'); }
        else { btnBarraFixa.removeAttribute('aria-disabled'); btnBarraFixa.removeAttribute('aria-describedby'); }
        barra.atualizar({ total: t ? U().moeda(t.total) : 'Indisponível', info: infoB, acao: btnBarraFixa });
      }
    }

    function executarAcaoPrincipal(origem) {
      var motivo = motivoBloqueio();
      if (motivo) {
        anunciarUnico('Não foi possível continuar. ' + motivo);
        if (erroQuantidade && campoQtd && campoQtd.input) {
          if (origem === 'drawer') fecharDrawerResumo();
          campoQtd.input.scrollIntoView({ block: 'center' }); campoQtd.input.focus();
        }
        return;
      }
      if (origem === 'barra' && sucessoResumo) { PG.Rotas.ir('#/carrinho'); return; }

      garantirCarrinho(function () {
        try {
          if (entregaResultado && entregaResultado.cep && PG.Carrinho.definirCep) PG.Carrinho.definirCep(entregaResultado.cep);
          var ent = dadosEntregaEscolhida();
          if (modoEditarId) {
            PG.Carrinho.substituir(modoEditarId, codigo, estado.opcoes, estado.quantidade, estado.servicos);
            if (ent && ent.codigo) PG.Carrinho.definirModalidade(modoEditarId, ent.codigo);
            else if (vetoExpressaAtual() && modalidadeInicial === 'relampago') PG.Carrinho.definirModalidade(modoEditarId, 'economico');
            sucessoResumo = { titulo: 'Alterações salvas', texto: esc(item.nome) + ', ' + U().numero(estado.quantidade) + ' unidades.' };
            anunciarUnico('Alterações salvas: ' + item.nome + ', ' + estado.quantidade + ' unidades.');
          } else {
            var ad = PG.Carrinho.adicionar(codigo, estado.opcoes, estado.quantidade, estado.servicos);
            if (ent && ent.codigo && ad && ad.id) PG.Carrinho.definirModalidade(ad.id, ent.codigo);
            sucessoResumo = { titulo: 'Adicionado ao carrinho', texto: esc(item.nome) + ', ' + U().numero(estado.quantidade) + ' unidades.' };
            anunciarUnico('Adicionado ao carrinho: ' + item.nome + ', ' + estado.quantidade + ' unidades.');
          }
          if (PG.App && PG.App.atualizarContador) PG.App.atualizarContador();
          redesenharResumo();
          if (origem === 'barra' && barra) {
            focarAposAbrirDrawer = true;
            var ab = barra.querySelector('[data-abrir-resumo]'); if (ab) ab.click();
          } else if (origem === 'drawer' && drawerRefs) {
            var alvoD = drawerRefs.alerta.querySelector('.alerta') || drawerRefs.acoes.btnIr; if (alvoD) alvoD.focus();
          } else if (resumoAcoes && resumoAcoes.btnIr) {
            resumoAcoes.btnIr.focus();
          }
        } catch (e) {
          anunciarUnico((e && e.detalhe && e.detalhe.motivo) || 'Não foi possível salvar no carrinho.');
        }
      });
    }

    function processarEntrega(res) {
      var ant = modalidadeAtual;
      entregaResultado = res || null;
      var nova = res && res.escolhida ? (res.escolhida.codigo || res.escolhida.servico_codigo) : null;
      if (ant === 'relampago' && res && res.expressa_vetada && nova === 'economico') {
        avisoQuedaModalidade = 'A modalidade mudou para Padrão porque ' + nomeOpcaoCurto(res.expressa_vetada.opcao) + ' não sai na Expressa.';
      } else if (!res || !res.expressa_vetada) {
        avisoQuedaModalidade = null;
      }
      if (nova) modalidadeAtual = nova;
    }

    function atualizarModulosExternos() {
      emSincronizacao = true;
      try {
        if (condicoesMod && condicoesMod.atualizar) condicoesMod.atualizar(estado);
        if (servicosMod && servicosMod.atualizar) servicosMod.atualizar(estado);
        if (gabaritosMod && gabaritosMod.atualizar) gabaritosMod.atualizar(estado);
        if (entregaMod && entregaMod.atualizar) entregaMod.atualizar(estado);
        if (entregaMod && entregaMod.resultado) processarEntrega(entregaMod.resultado());
      } finally { emSincronizacao = false; }
    }

    function sincronizarTudo(op) {
      op = op || {};
      if (!op.manterSucesso) sucessoResumo = null;
      recalcularEstado();
      if (campoQtd && !op.pularCampoQtd) {
        var f = regras.faixaEfetiva(codigo, estado.opcoes);
        campoQtd.configurar({ min: f.minimo, max: f.maximo, passo: f.multiplo || 1, valores: f.qtd_livre ? null : f.quantidades_tabeladas, ajuda: ajudaFaixa(f) });
        if (!erroQuantidade) campoQtd.definir(estado.quantidade);
      }
      redesenharGrupos();
      if (op.soQuantidade) atualizarMarcacaoTabela();
      else { redesenharGaleria(); redesenharPacotes(); redesenharTabelaQuantidades(); }
      atualizarModulosExternos();
      redesenharResumo();
      if (!op.pularUrl) sincronizarUrl();
      if (!op.silencioso) agendarAnuncioPreco();
    }

    function escolherOpcao(ch, novo) {
      limparAvisoTopo();
      var av = regras.avaliarOpcao(codigo, estado.opcoes, estado.quantidade, novo);
      var cfgAntes = estado.opcoes.slice(), qtdAntes = estado.quantidade;
      limparAvisosGrupos(); erroQuantidade = null;
      estado.opcoes = trocarOpcao(codigo, estado.opcoes, novo);
      if (av.estado === 'ajusta_quantidade' && av.quantidade_nova != null) {
        estado.quantidade = av.quantidade_nova;
        sincronizarTudo({ silencioso: true }); cancelarAnuncioPreco();
        var frase = textoAjuste(av.motivo, qtdAntes, estado.quantidade);
        mostrarAvisoGrupo(ch, {
          texto: esc(frase), anuncio: frase + ' ' + textoTotalAnuncio(calcularTotais()),
          aoDesfazer: desfazerPara(cfgAntes, qtdAntes), focoDepois: function () { return focarMarcadaDoGrupo(ch); }
        });
        return;
      }
      sincronizarTudo();
    }

    function aplicarAcaoRapida(ch, codOp, acao) {
      limparAvisoTopo();
      var cfgAntes = estado.opcoes.slice(), qtdAntes = estado.quantidade;
      erroQuantidade = null;
      (acao.trocas || []).forEach(function (t) { estado.opcoes = trocarOpcao(codigo, estado.opcoes, t.por); });
      estado.opcoes = trocarOpcao(codigo, estado.opcoes, codOp);
      if (acao.quantidade_nova != null) estado.quantidade = acao.quantidade_nova;
      sincronizarTudo({ silencioso: true }); cancelarAnuncioPreco();
      var partes = (acao.trocas || []).map(function (t) { var ti = info(t.por); return 'o ' + ti.atributo.rotulo.toLowerCase() + ' para ' + (ti.opcao.rotulo_curto || ti.opcao.rotulo); });
      var txt = 'Trocamos ' + partes.join(', ') + ' e escolhemos ' + (info(codOp).opcao.rotulo_curto || info(codOp).opcao.rotulo) +
        (acao.quantidade_nova != null ? ', mudando a quantidade de ' + U().numero(qtdAntes) + ' para ' + U().numero(estado.quantidade) : '') + '.';
      focarMarcadaDoGrupo(ch);
      mostrarAvisoGrupo(ch, {
        texto: esc(txt), anuncio: txt + ' ' + textoTotalAnuncio(calcularTotais()),
        aoDesfazer: desfazerPara(cfgAntes, qtdAntes), focoDepois: function () { return focarMarcadaDoGrupo(ch); }
      });
    }

    function escolherPacote(pacCod, gatilho) {
      limparAvisoTopo();
      if (pacCod === 'livre') {
        if (listaGrupos.length) {
          var red = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
          listaGrupos[0].el.scrollIntoView({ block: 'nearest', behavior: red ? 'auto' : 'smooth' });
          focarMarcadaDoGrupo(listaGrupos[0].chave);
        }
        return;
      }
      var pk = (item.pacotes || []).filter(function (x) { return x.codigo === pacCod; })[0];
      if (!pk) return;
      var cfgAntes = estado.opcoes.slice(), qtdAntes = estado.quantidade;
      limparAvisosGrupos(); erroQuantidade = null;
      estado.opcoes = pk.opcoes.slice();
      var f = regras.faixaEfetiva(codigo, estado.opcoes), qN = pk.quantidade_padrao || estado.quantidade;
      var fora = qN < f.minimo || qN > f.maximo || (f.qtd_livre ? qN % (f.multiplo || 1) !== 0 : f.quantidades_tabeladas.indexOf(qN) < 0);
      var ajustou = false;
      if (fora) { qN = regras.quantidadeMaisProxima(f, qN); ajustou = qN !== qtdAntes; }
      estado.quantidade = qN;
      sincronizarTudo({ silencioso: true });
      var avP = main.querySelector('[data-pacotes-aviso]');
      if (avP) {
        avP.innerHTML = '';
        if (ajustou) {
          var txtAj = 'O pacote ' + pk.nome + ' ajustou a quantidade de ' + U().numero(qtdAntes) + ' para ' + U().numero(estado.quantidade) + '.';
          cancelarAnuncioPreco();
          avP.appendChild(C().avisoMudanca({
            texto: esc(txtAj), anuncio: txtAj + ' ' + textoTotalAnuncio(calcularTotais()),
            aoDesfazer: desfazerPara(cfgAntes, qtdAntes), focoDepois: function () { return gatilho; }
          }));
          return;
        }
      }
      anunciarUnico('Pacote ' + pk.nome + ' escolhido. ' + textoTotalAnuncio(calcularTotais()));
    }

    function montarSlot(sel, no) {
      var sl = main.querySelector(sel); if (!sl) return;
      if (no) { sl.appendChild(no); sl.hidden = false; } else sl.hidden = true;
    }

    // ---------------------------------------------------------------- montagem do DOM (A11Y-03: aside antes de Especificações)
    recalcularEstado();
    var totIni = calcularTotais();
    ultimoPrecoAnunciado = totIni ? totIni.total : null;

    var catItem = categoriaDoProduto(item);
    var migalhasHtml = '<nav class="migalhas produto__migalhas" aria-label="Você está em"><ol><li><a href="#/">Início</a></li>' +
      (catItem ? '<li><a href="#/produtos?categoria=' + encodeURIComponent(catItem.slug) + '">' + esc(catItem.nome) + '</a></li>' : '<li><a href="#/produtos">Produtos</a></li>') +
      '<li><span aria-current="page">' + esc(item.nome) + '</span></li></ol></nav>';

    main.innerHTML =
      '<div class="container produto">' +
      '<div class="produto__aviso-topo" data-aviso-topo' + (avisoTopoTexto ? '' : ' hidden') + '>' + (avisoTopoTexto ? C().alerta('aviso', '', esc(avisoTopoTexto)) : '') + '</div>' +
      '<div class="produto__topo">' + migalhasHtml +
      '<div class="produto__topo-galeria">' + htmlGaleriaVarejo(item) + '</div>' +
      '<div class="produto__ficha">' +
      '<h1 class="produto__titulo">' + esc(item.nome) + '</h1>' +
      '<div class="produto__preco" data-preco-topo></div>' +
      '<p class="produto__resumo-texto">' + esc(ed.resumo || item.descricao_curta || '') + '</p>' +
      htmlCaracteristicas(item) +
      '<div class="produto__bloco produto__condicoes" data-slot-condicoes></div>' +
      '</div></div>' +
      '<section class="produto__configurador" id="produto-configurador" aria-labelledby="produto-monte-titulo">' +
      '<h2 class="produto__monte-titulo" id="produto-monte-titulo">Monte a sua embalagem</h2>' +
      '<div class="produto__layout"><div class="produto__principal">' +
      '<div class="produto__secao produto__secao--inicio" data-slot-pacotes hidden></div>' +
      '<section class="produto__secao produto__opcoes" aria-label="Opções do produto" data-slot-opcoes></section>' +
      '<div class="produto__secao produto__apoio" data-slot-gabaritos></div>' +
      '<div class="produto__bloco" data-slot-aviso-arte></div>' +
      '<section class="produto__secao produto__quantidade" aria-labelledby="produto-qtd-titulo"><h2 class="titulo-2 produto__subtitulo" id="produto-qtd-titulo">Quantidade</h2><div data-slot-qtd></div><div class="produto__tabela-wrap" data-tabela-quantidades></div><p class="pequeno suave produto__legenda-preco" data-legenda-preco></p></section>' +
      '<div class="produto__secao" data-slot-servicos></div>' +
      '<div class="produto__secao" data-slot-entrega></div>' +
      '</div>' +
      '<aside class="produto__resumo-coluna" aria-labelledby="produto-resumo-titulo"><div class="produto-resumo">' +
      '<div class="produto-resumo__topo"><h2 class="titulo-3 produto-resumo__titulo" id="produto-resumo-titulo">' + esc(tituloResumoAtual()) + '</h2></div>' +
      '<div class="resumo-feedback" data-resumo-alerta hidden></div>' +
      '<div class="produto-resumo__corpo" data-resumo-corpo></div>' +
      '<div data-resumo-acoes-slot></div></div></aside>' +
      '</div></section><div class="produto__complementos"><div class="produto__secao" data-slot-especificacoes></div><div class="produto__secao" data-slot-combina></div></div></div>';

    ligarGaleriaVarejo(main.querySelector('[data-galeria-varejo]'));
    var X = PG.ProdutoExtras || {};
    if (X.condicoes) { condicoesMod = X.condicoes(estado); montarSlot('[data-slot-condicoes]', condicoesMod && condicoesMod.el ? condicoesMod.el : condicoesMod); }
    else montarSlot('[data-slot-condicoes]', null);

    // Pacotes prontos (UX-02 + A11Y-05)
    var slotPacotes = main.querySelector('[data-slot-pacotes]');
    if (item.pacotes && item.pacotes.length > 1) {
      slotPacotes.hidden = false;
      var itensPac = ordenar(item.pacotes).map(function (pk) {
        var c = regras.precoPacote(codigo, pk.codigo);
        var selo = pk.codigo === 'recomendada' ? SEP + '<span class="selo selo--info pacote__selo">Mais pedida</span>' : '';
        var itensH = pk.opcoes.map(function (o) { var oi = info(o); return '<span class="pacote__item">' + esc(fmtMed(oi ? (oi.opcao.rotulo_curto || oi.opcao.rotulo) : o)) + '</span>'; }).join(SEP);
        return '<button type="button" class="pacote" aria-pressed="false" data-pacote="' + esc(pk.codigo) + '">' +
          '<span class="pacote__topo"><span class="pacote__nome">' + esc(pk.nome) + '</span>' + selo + '</span>' + SEP +
          '<span class="pacote__itens">' + itensH + '</span>' + SEP +
          '<span class="pacote__preco">' + esc(U().moeda(c.preco_total)) + SEP + '<small>' + U().numero(c.quantidade) + ' unidades · ' + esc(U().moeda(c.preco_unitario)) + ' cada</small></span></button>';
      });
      carrosselPacotes = C().carrossel({ id: 'produto-pacotes', titulo: 'Pacotes prontos', itens: itensPac, viraGrade: true, tagTitulo: 'h2' });
      slotPacotes.appendChild(carrosselPacotes);
      var rodPac = D.createElement('div'); rodPac.className = 'produto__pacotes-rodape';
      rodPac.innerHTML = '<button type="button" class="botao botao--texto produto__montar-livre" data-pacote="livre">Montar do meu jeito: escolha cada opção abaixo</button>';
      slotPacotes.appendChild(rodPac);
      var avPac = D.createElement('div'); avPac.className = 'produto__pacotes-aviso'; avPac.setAttribute('data-pacotes-aviso', '');
      slotPacotes.appendChild(avPac);
      slotPacotes.addEventListener('click', function (ev) { var b = ev.target.closest('[data-pacote]'); if (b) escolherPacote(b.getAttribute('data-pacote'), b); });
    }

    // Grupos de opções
    var slotOpcoes = main.querySelector('[data-slot-opcoes]'), multiPartes = item.partes.length > 1;
    ordenar(item.partes).forEach(function (pt) {
      var pai = slotOpcoes;
      if (multiPartes) {
        var sec = D.createElement('section'); sec.className = 'produto__peca';
        var h2 = D.createElement('h2'); h2.className = 'titulo-2 produto__peca-titulo'; h2.textContent = pt.nome;
        sec.appendChild(h2); slotOpcoes.appendChild(sec); pai = sec;
      }
      ordenar(pt.atributos).forEach(function (a) {
        var ch = pt.codigo + '.' + a.chave;
        var g = C().grupoOpcoes({
          id: 'prod-' + pt.codigo + '-' + a.chave, legenda: a.rotulo, compacto: a.opcoes.length <= 2,
          opcoes: opcoesDoAtributo(pt, a), valor: valorAtualAtributo(pt, a),
          aoEscolher: function (valor) { escolherOpcao(ch, valor); }
        });
        separarNomesOpcoes(g); grupos[ch] = g;
        listaGrupos.push({ chave: ch, parte: pt, atributo: a, el: g }); pai.appendChild(g);
      });
    });

    // Quantidade + tabela
    var fIni = regras.faixaEfetiva(codigo, estado.opcoes);
    campoQtd = C().campoQuantidade({
      id: 'produto-qtd', rotulo: 'Quantidade de unidades', valor: estado.quantidade,
      min: fIni.minimo, max: fIni.maximo, passo: fIni.multiplo || 1, valores: fIni.qtd_livre ? null : fIni.quantidades_tabeladas,
      ajuda: ajudaFaixa(fIni),
      mensagemAcima: function (m) { return 'Online vendemos até ' + U().numero(m) + ' unidades com esta configuração.'; },
      acaoAcima: function (v) { return '<a href="' + esc(urlOrcamento(v)) + '">Pedir orçamento para ' + U().numero(v) + ' unidades</a>'; },
      aoMudar: function (v, origem) {
        limparAvisoTopo(); erroQuantidade = null; estado.quantidade = v; limparAvisosGrupos();
        var avP = main.querySelector('[data-pacotes-aviso]'); if (avP) avP.innerHTML = '';
        sincronizarTudo({ pularCampoQtd: true, soQuantidade: true, silencioso: origem === 'botao' });
        if (origem === 'botao') anunciarUnico('Quantidade: ' + U().numero(v) + ' unidades. ' + textoTotalAnuncio(calcularTotais()));
      },
      aoErro: function (msg) {
        erroQuantidade = msg || null;
        if (!msg) return;
        cancelarAnuncioPreco(); sucessoResumo = null; recalcularEstado(); atualizarMarcacaoTabela();
        if (entregaMod && entregaMod.atualizar) {
          emSincronizacao = true;
          try { entregaMod.atualizar(estado); if (entregaMod.resultado) processarEntrega(entregaMod.resultado()); }
          finally { emSincronizacao = false; }
        }
        redesenharResumo();
      }
    });
    main.querySelector('[data-slot-qtd]').appendChild(campoQtd);

    main.querySelector('[data-tabela-quantidades]').addEventListener('click', function (ev) {
      var tr = ev.target.closest('[data-qtd-linha]'), qN = tr && Number(tr.getAttribute('data-qtd-linha'));
      if (!qN) return;
      limparAvisoTopo(); erroQuantidade = null; estado.quantidade = qN; limparAvisosGrupos();
      var avP = main.querySelector('[data-pacotes-aviso]'); if (avP) avP.innerHTML = '';
      sincronizarTudo({ soQuantidade: true, silencioso: true });
      anunciarUnico('Quantidade definida para ' + U().numero(qN) + ' unidades. ' + textoTotalAnuncio(calcularTotais()));
    });

    // Serviços, Entrega e blocos de apoio
    if (X.servicos) {
      servicosMod = X.servicos(estado, function (cods) {
        limparAvisoTopo();
        var antes = estado.servicos.slice();
        estado.servicos = Array.isArray(cods) ? cods.slice() : [];
        sucessoResumo = null; recalcularEstado();
        emSincronizacao = true;
        try {
          if (entregaMod && entregaMod.atualizar) entregaMod.atualizar(estado);
          if (entregaMod && entregaMod.resultado) processarEntrega(entregaMod.resultado());
        } finally { emSincronizacao = false; }
        redesenharResumo(); sincronizarUrl();
        var ad = estado.servicos.filter(function (c) { return antes.indexOf(c) < 0; })[0];
        var rm = antes.filter(function (c) { return estado.servicos.indexOf(c) < 0; })[0];
        var mS = (PG.catalogo && PG.catalogo.servicos_adicionais) || {};
        var fS = ad ? ((mS[ad] && mS[ad].nome) || ad) + ' incluído no pedido.' : (rm ? ((mS[rm] && mS[rm].nome) || rm) + ' removido do pedido.' : 'Serviços atualizados.');
        anunciarUnico(fS + ' ' + textoTotalAnuncio(calcularTotais()));
      });
      montarSlot('[data-slot-servicos]', servicosMod && servicosMod.el);
    } else montarSlot('[data-slot-servicos]', null);

    var slotEntrega = main.querySelector('[data-slot-entrega]');
    if (PG.ProdutoEntrega && PG.ProdutoEntrega.criar) {
      entregaMod = PG.ProdutoEntrega.criar({
        modalidadeInicial: modalidadeInicial,
        aoMudar: function (res) {
          processarEntrega(res);
          if (emSincronizacao) return;
          sucessoResumo = null; redesenharResumo();
          if (!montado) return;
          var ent = dadosEntregaEscolhida();
          if (res && res.sem_entrega) anunciarUnico('Não entregamos no CEP ' + res.cep + '. Frete sob orçamento.');
          else if (ent) anunciarUnico((avisoQuedaModalidade ? avisoQuedaModalidade + ' ' : '') + 'Frete ' + ent.nome + ' ' + U().moeda(ent.preco) + ', entrega em ' + dataAnuncio(ent.data_entrega) + '. ' + textoTotalAnuncio(calcularTotais()));
        }
      });
      montarSlot('[data-slot-entrega]', entregaMod && entregaMod.el);
    } else montarSlot('[data-slot-entrega]', null);

    if (X.botaoGabaritos) { gabaritosMod = X.botaoGabaritos(estado); montarSlot('[data-slot-gabaritos]', gabaritosMod && gabaritosMod.el); }
    else montarSlot('[data-slot-gabaritos]', null);
    montarSlot('[data-slot-aviso-arte]', X.avisoArte ? X.avisoArte() : null);
    montarSlot('[data-slot-especificacoes]', X.especificacoes ? X.especificacoes(item) : null);
    montarSlot('[data-slot-combina]', X.combina ? X.combina(item) : null);

    // Resumo desktop (botões fixos) e barra fixa dentro do main (A11Y-03)
    resumoAcoes = criarBlocoAcoes('resumo', 'resumo-motivo-bloqueio');
    main.querySelector('[data-resumo-acoes-slot]').appendChild(resumoAcoes.el);
    main.querySelector('.produto__resumo-coluna').addEventListener('click', function (ev) {
      if (!ev.target.closest('[data-ir-cep]')) return;
      if (entregaMod && entregaMod.focarCep) { entregaMod.focarCep(); return; }
      var inp = slotEntrega && slotEntrega.querySelector('input');
      if (inp) { inp.scrollIntoView({ block: 'center' }); inp.focus(); }
    });

    btnBarraFixa = D.createElement('button');
    btnBarraFixa.type = 'button'; btnBarraFixa.className = 'botao botao--primario';
    btnBarraFixa.addEventListener('click', function () { executarAcaoPrincipal('barra'); });
    barra = C().barraFixa({
      dentro: main, rotulo: 'Resumo de ' + item.nome, tituloResumo: tituloResumoAtual,
      detalhes: function () {
        var wrap = D.createElement('div'); wrap.className = 'produto-resumo__drawer-corpo';
        var al = D.createElement('div'); al.className = 'resumo-feedback'; al.setAttribute('data-drawer-resumo-alerta', '');
        al.innerHTML = htmlAlertaSucesso(); al.hidden = !sucessoResumo;
        var cp = D.createElement('div'); cp.className = 'produto-resumo__corpo'; cp.innerHTML = htmlCorpoResumo(true);
        cp.addEventListener('click', function (ev) {
          if (!ev.target.closest('[data-ir-cep]')) return;
          fecharDrawerResumo();
          if (entregaMod && entregaMod.focarCep) { entregaMod.focarCep(); return; }
          var inp = slotEntrega && slotEntrega.querySelector('input');
          if (inp) { inp.scrollIntoView({ block: 'center' }); inp.focus(); }
        });
        wrap.appendChild(al); wrap.appendChild(cp);
        drawerRefs = drawerRefs || {}; drawerRefs.alerta = al; drawerRefs.corpo = cp;
        return wrap;
      },
      rodapeResumo: function () {
        var ac = criarBlocoAcoes('drawer', 'drawer-motivo-bloqueio'); atualizarBlocoAcoes(ac);
        drawerRefs = drawerRefs || {}; drawerRefs.acoes = ac; return ac.el;
      },
      aoAbrirResumo: function () {
        if (!focarAposAbrirDrawer) return;
        focarAposAbrirDrawer = false;
        var alvo = (drawerRefs && drawerRefs.alerta && drawerRefs.alerta.querySelector('.alerta')) || (drawerRefs && drawerRefs.acoes && drawerRefs.acoes.btnIr);
        if (alvo) alvo.focus();
      },
      aoFecharResumo: function () { drawerRefs = null; }
    });
    var infoB = barra.querySelector('[data-info]'); if (infoB) infoB.id = 'barra-fixa-info';
    barra.montar();

    var mqDesktop = window.matchMedia && window.matchMedia('(min-width: 1024px)');
    function aoCruzarDesktop(ev) { if (ev.matches) fecharDrawerResumo(); }
    if (mqDesktop && mqDesktop.addEventListener) mqDesktop.addEventListener('change', aoCruzarDesktop);

    redesenharGaleria(); redesenharPacotes(); redesenharTabelaQuantidades(); atualizarModulosExternos(); redesenharResumo();
    var totApos = calcularTotais();
    ultimoPrecoAnunciado = totApos ? totApos.total : null;
    montado = true;

    function aplicarQueryExterna(query) {
      if (location.hash === ultimoHashGravado) return;
      ultimoHashGravado = location.hash;
      var nova = resolverEntrada(item, query);
      modoEditarId = nova.modoEditarId; modalidadeInicial = nova.modalidadeInicial || null;
      modalidadeAtual = modalidadeInicial; avisoQuedaModalidade = null; avisoTopoTexto = nova.avisoTopo;
      erroQuantidade = null; estado.opcoes = nova.opcoes.slice(); estado.quantidade = nova.quantidade; estado.servicos = nova.servicos.slice();
      limparAvisosGrupos();
      var boxAv = main.querySelector('[data-aviso-topo]');
      if (boxAv) { boxAv.innerHTML = avisoTopoTexto ? C().alerta('aviso', '', esc(avisoTopoTexto)) : ''; boxAv.hidden = !avisoTopoTexto; }
      var titR = main.querySelector('#produto-resumo-titulo'); if (titR) titR.textContent = tituloResumoAtual();
      sincronizarTudo({ pularUrl: true, silencioso: true });
    }

    function desmontar() {
      clearTimeout(timerAnuncio);
      if (mqDesktop && mqDesktop.removeEventListener) mqDesktop.removeEventListener('change', aoCruzarDesktop);
      fecharDrawerResumo();
      if (barra) { barra.remover(); barra = null; }
      if (carrosselPacotes && carrosselPacotes.desligar) carrosselPacotes.desligar();
      drawerRefs = null; D.body.classList.remove('com-barra-fixa');
    }

    return { aplicarQueryExterna: aplicarQueryExterna, desmontar: desmontar };
  }

  // ---------------------------------------------------------------- ciclo da rota
  function render(main, params, query) {
    var item = R().produtoPorSlug(params.slug);
    if (!item) {
      sessao = null;
      var vit = PG.ProdutoOrcamento && PG.ProdutoOrcamento.achar(params.slug);
      if (vit) return PG.ProdutoOrcamento.render(main, vit, query);
      return renderSlugInexistente(main);
    }
    D.body.classList.add('com-barra-fixa');
    var ativo = true;
    function iniciar() { if (ativo) sessao = criarSessao(main, item, resolverEntrada(item, query)); }
    PG.App.aoSairDaRota(function () { ativo = false; if (sessao) { sessao.desmontar(); sessao = null; } });
    if (valorQuery(query && query.editar).trim() && !PG.Carrinho) {
      main.innerHTML = '<div class="container secao"><h1>' + esc(item.nome) + '</h1><p class="suave">Carregando item…</p></div>';
      garantirCarrinho(iniciar);
    } else iniciar();
    var ed = item.editorial || {};
    return { titulo: ed.seo_titulo || item.nome, descricao: ed.seo_descricao || ed.resumo || item.descricao_curta };
  }

  function atualizarPelaUrl(params, query) {
    if (!sessao) return;
    if (valorQuery(query && query.editar).trim() && !PG.Carrinho) {
      garantirCarrinho(function () { if (sessao) sessao.aplicarQueryExterna(query); }); return;
    }
    sessao.aplicarQueryExterna(query);
  }

  PG.Rotas.registrar('/produto/:slug', {
    nome: 'produto', secaoNav: 'produtos', titulo: 'Produto', barraFixa: true, manterAoMudarQuery: true,
    render: render, atualizar: atualizarPelaUrl
  });
})();
