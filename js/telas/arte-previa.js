/* Módulo de prévia e pré-flight da arte (E5b-B): PG.ArtePrevia.
   Expõe: analisar(file, superficie, aoTerminar), faca(superficie, opcoes), caixa(produtoCodigo, imagemUrl).
   Não registra rota; o roteador carrega este arquivo antes de js/telas/arte.js. */
window.PG = window.PG || {};
(function () {
  'use strict';

  var D = document;
  var SVG_NS = 'http://www.w3.org/2000/svg';
  var XLINK_NS = 'http://www.w3.org/1999/xlink';
  var MAX_BYTES = 50 * 1024 * 1024; // 50 MB
  var TOLERANCIA_PROPORCAO = 0.02;  // 2%
  var MM_POR_POLEGADA = 25.4;
  var seqId = 0;

  var GUIAS_DEF = [
    { chave: 'sangria', nome: 'Sangria', classe: 'arte-faca__linha-sangria' },
    { chave: 'seguranca', nome: 'Margem de segurança', classe: 'arte-faca__linha-seguranca' },
    { chave: 'dobras', nome: 'Dobras (ilustrativas)', classe: 'arte-faca__linha-dobras' }
  ];

  function novoId(prefixo) {
    seqId += 1;
    return (prefixo || 'ap') + '-' + seqId;
  }

  function esc(s) {
    if (PG.Componentes && PG.Componentes.esc) return PG.Componentes.esc(s);
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function anunciar(texto) {
    if (PG.Componentes && PG.Componentes.anunciar) PG.Componentes.anunciar(texto);
  }

  function fmtNumero(n) {
    if (PG.App && PG.App.Util && PG.App.Util.numero) return PG.App.Util.numero(n);
    return Number(n).toLocaleString('pt-BR');
  }

  function fmtTamanhoArquivo(bytes) {
    var b = Number(bytes) || 0;
    if (b >= 1024 * 1024) {
      return (b / (1024 * 1024)).toFixed(1).replace('.', ',') + ' MB';
    }
    if (b >= 1024) {
      return Math.max(1, Math.round(b / 1024)) + ' KB';
    }
    return b + ' bytes';
  }

  function normalizarSuperficie(sup) {
    sup = sup || {};
    var largura = Number(sup.largura_mm) > 0 ? Number(sup.largura_mm) : 250;
    var altura = Number(sup.altura_mm) > 0 ? Number(sup.altura_mm) : 180;
    var sangria = sup.sangria_mm != null && !isNaN(Number(sup.sangria_mm)) ? Number(sup.sangria_mm) : 3;
    var margem = sup.margem_mm != null && !isNaN(Number(sup.margem_mm))
      ? Number(sup.margem_mm)
      : (sup.margem_seguranca_mm != null && !isNaN(Number(sup.margem_seguranca_mm)) ? Number(sup.margem_seguranca_mm) : 3);
    var dpiMin = sup.dpi_min != null && !isNaN(Number(sup.dpi_min))
      ? Number(sup.dpi_min)
      : (sup.dpi_minimo != null && !isNaN(Number(sup.dpi_minimo)) ? Number(sup.dpi_minimo) : 300);

    return {
      largura_mm: largura,
      altura_mm: altura,
      sangria_mm: sangria,
      margem_mm: margem,
      margem_seguranca_mm: margem,
      dpi_min: dpiMin,
      dpi_minimo: dpiMin,
      rotulo: sup.rotulo || ''
    };
  }

  function detectarFormato(file) {
    var mime = String((file && file.type) || '').toLowerCase().trim();
    var nome = String((file && file.name) || '').toLowerCase().trim();
    if (mime === 'image/png' || /\.png$/.test(nome)) {
      return { categoria: 'raster', tipo: 'image/png', rotulo: 'PNG' };
    }
    if (mime === 'image/jpeg' || mime === 'image/jpg' || /\.jpe?g$/.test(nome)) {
      return { categoria: 'raster', tipo: 'image/jpeg', rotulo: 'JPG' };
    }
    if (mime === 'image/svg+xml' || /\.svg$/.test(nome)) {
      return { categoria: 'svg', tipo: 'image/svg+xml', rotulo: 'SVG' };
    }
    if (mime === 'application/pdf' || /\.pdf$/.test(nome)) {
      return { categoria: 'pdf', tipo: 'application/pdf', rotulo: 'PDF' };
    }
    return { categoria: 'invalido', tipo: mime, rotulo: '' };
  }

  function responderAsync(aoTerminar, resultado) {
    if (typeof aoTerminar !== 'function') return;
    setTimeout(function () { aoTerminar(resultado); }, 0);
  }

  function semErros(itens) {
    return itens.every(function (it) { return it.status !== 'erro'; });
  }

  function areaComSangria(sup) {
    var sangria = sup.sangria_mm > 0 ? sup.sangria_mm : 0;
    return {
      largura_mm: sup.largura_mm + 2 * sangria,
      altura_mm: sup.altura_mm + 2 * sangria,
      sangria_mm: sangria
    };
  }

  function checarProporcao(larguraPx, alturaPx, sup) {
    var area = areaComSangria(sup);
    var propImg = larguraPx / alturaPx;
    var propArea = area.largura_mm / area.altura_mm;
    var desvio = Math.abs(propImg - propArea) / propArea;
    var textoArea = fmtNumero(area.largura_mm) + ' × ' + fmtNumero(area.altura_mm) + ' mm';
    var textoRegra = area.sangria_mm > 0
      ? 'A arte deve ter ' + textoArea + ' com a sangria (' + fmtNumero(area.sangria_mm) + ' mm por lado)'
      : 'A arte deve ter ' + textoArea;
    if (desvio <= TOLERANCIA_PROPORCAO) {
      return { status: 'ok', texto: 'Proporção compatível (' + textoArea + '). ' + textoRegra };
    }
    return { status: 'aviso', texto: 'Proporção diferente de ' + textoArea + ': a arte será cortada ou terá sobra. ' + textoRegra };
  }

  // ---------------------------------------------------------------- 1. Pré-flight local do arquivo
  function analisar(file, superficie, aoTerminar) {
    if (typeof aoTerminar !== 'function') return;
    var sup = normalizarSuperficie(superficie);

    if (!file) {
      responderAsync(aoTerminar, {
        ok: false,
        itens: [{ status: 'erro', texto: 'Nenhum arquivo selecionado' }],
        imagemUrl: null,
        larguraPx: null,
        alturaPx: null,
        tipo: ''
      });
      return;
    }

    var formato = detectarFormato(file);
    var itens = [];

    var tamanho = typeof file.size === 'number' && !isNaN(file.size) ? file.size : null;

    if (formato.categoria === 'invalido') {
      itens.push({ status: 'erro', texto: 'Formato não aceito. Envie PNG, JPG, SVG ou PDF' });
      if (tamanho != null && tamanho > MAX_BYTES) {
        itens.push({ status: 'erro', texto: 'Arquivo com ' + fmtTamanhoArquivo(tamanho) + ': acima do limite de 50 MB' });
      }
      responderAsync(aoTerminar, {
        ok: false,
        itens: itens,
        imagemUrl: null,
        larguraPx: null,
        alturaPx: null,
        tipo: formato.tipo
      });
      return;
    }

    var tamanhoInvalido = false;
    if (tamanho === 0) {
      tamanhoInvalido = true;
      itens.push({ status: 'erro', texto: 'Arquivo vazio (0 bytes). Escolha outro arquivo' });
    } else if (tamanho != null && tamanho > MAX_BYTES) {
      tamanhoInvalido = true;
      itens.push({ status: 'erro', texto: 'Arquivo com ' + fmtTamanhoArquivo(tamanho) + ': acima do limite de 50 MB' });
    } else if (tamanho != null) {
      itens.push({ status: 'ok', texto: 'Tamanho de ' + fmtTamanhoArquivo(tamanho) + ' (limite de 50 MB)' });
    }

    if (formato.categoria === 'pdf') {
      itens.unshift({ status: 'aviso', texto: 'PDF recebido; a conferência completa é feita pela equipe' });
      responderAsync(aoTerminar, {
        ok: semErros(itens),
        itens: itens,
        imagemUrl: null,
        larguraPx: null,
        alturaPx: null,
        tipo: formato.tipo
      });
      return;
    }

    itens.unshift({ status: 'ok', texto: 'Formato ' + formato.rotulo + ' aceito' });

    if (tamanhoInvalido) {
      responderAsync(aoTerminar, {
        ok: false,
        itens: itens,
        imagemUrl: null,
        larguraPx: null,
        alturaPx: null,
        tipo: formato.tipo
      });
      return;
    }

    var urlObjeto = null;
    try {
      urlObjeto = URL.createObjectURL(file);
    } catch (e) {
      itens.push({ status: 'erro', texto: 'Não foi possível abrir o arquivo no navegador' });
      responderAsync(aoTerminar, {
        ok: false,
        itens: itens,
        imagemUrl: null,
        larguraPx: null,
        alturaPx: null,
        tipo: formato.tipo
      });
      return;
    }

    var img = new Image();
    img.onload = function () {
      var larguraPx = img.naturalWidth || img.width || 0;
      var alturaPx = img.naturalHeight || img.height || 0;

      if (formato.categoria === 'svg') {
        itens.push({ status: 'ok', texto: 'Arte vetorial (SVG): mantém a nitidez em qualquer tamanho' });
        if (larguraPx > 0 && alturaPx > 0) {
          itens.push(checarProporcao(larguraPx, alturaPx, sup));
        } else {
          var areaSvg = areaComSangria(sup);
          var textoSvg = fmtNumero(areaSvg.largura_mm) + ' × ' + fmtNumero(areaSvg.altura_mm) + ' mm';
          var regraSvg = areaSvg.sangria_mm > 0
            ? ' A arte deve ter ' + textoSvg + ' com a sangria (' + fmtNumero(areaSvg.sangria_mm) + ' mm por lado)'
            : ' A arte deve ter ' + textoSvg;
          itens.push({ status: 'aviso', texto: 'Não foi possível ler as medidas do SVG; confira o encaixe na prévia.' + regraSvg });
        }
      } else if (larguraPx > 0 && alturaPx > 0) {
        var area = areaComSangria(sup);
        var dpiX = larguraPx / (area.largura_mm / MM_POR_POLEGADA);
        var dpiY = alturaPx / (area.altura_mm / MM_POR_POLEGADA);
        var dpiEfetivo = Math.round(Math.min(dpiX, dpiY));
        var textoAreaDpi = area.sangria_mm > 0
          ? 'na área com sangria (' + fmtNumero(area.largura_mm) + ' × ' + fmtNumero(area.altura_mm) + ' mm)'
          : 'na área impressa (' + fmtNumero(area.largura_mm) + ' × ' + fmtNumero(area.altura_mm) + ' mm)';

        if (dpiEfetivo >= sup.dpi_min) {
          itens.push({ status: 'ok', texto: 'Resolução de ' + fmtNumero(dpiEfetivo) + ' dpi ' + textoAreaDpi });
        } else {
          itens.push({
            status: 'erro',
            texto: 'Resolução de ' + fmtNumero(dpiEfetivo) + ' dpi ' + textoAreaDpi + ': abaixo de ' + fmtNumero(sup.dpi_min) + ' dpi, a impressão pode ficar borrada'
          });
        }
        itens.push(checarProporcao(larguraPx, alturaPx, sup));
      } else {
        itens.push({ status: 'erro', texto: 'Não foi possível ler largura e altura da imagem' });
      }

      aoTerminar({
        ok: semErros(itens),
        itens: itens,
        imagemUrl: urlObjeto,
        larguraPx: larguraPx || null,
        alturaPx: alturaPx || null,
        tipo: formato.tipo
      });
    };

    img.onerror = function () {
      try { URL.revokeObjectURL(urlObjeto); } catch (e) { /* segue */ }
      itens.push({ status: 'erro', texto: 'Não foi possível ler a imagem. Verifique se o arquivo está íntegro' });
      aoTerminar({
        ok: false,
        itens: itens,
        imagemUrl: null,
        larguraPx: null,
        alturaPx: null,
        tipo: formato.tipo
      });
    };

    img.src = urlObjeto;
  }

  // ---------------------------------------------------------------- helpers SVG
  function pStr(p) {
    return p[0].toFixed(1) + ',' + p[1].toFixed(1);
  }

  function poly(pts, classe) {
    return '<polygon' + (classe ? ' class="' + classe + '"' : '') + ' points="' + pts.map(pStr).join(' ') + '"/>';
  }

  function cotaIso(a, b, dx, dy, rot, anc, tx, ty, prefixo) {
    var cls = prefixo || 'arte-caixa__cota';
    var p1 = [a[0] + dx, a[1] + dy];
    var p2 = [b[0] + dx, b[1] + dy];
    return '<path class="' + cls + '-linha" d="M' + pStr([a[0] + dx * 0.25, a[1] + dy * 0.25]) +
      'L' + pStr([a[0] + dx * 1.25, a[1] + dy * 1.25]) +
      'M' + pStr([b[0] + dx * 0.25, b[1] + dy * 0.25]) +
      'L' + pStr([b[0] + dx * 1.25, b[1] + dy * 1.25]) +
      'M' + pStr(p1) + 'L' + pStr(p2) + '"/>' +
      '<text class="' + cls + '-texto" x="' + ((p1[0] + p2[0]) / 2 + tx).toFixed(1) +
      '" y="' + ((p1[1] + p2[1]) / 2 + ty).toFixed(1) + '" text-anchor="' + anc + '">' + esc(rot) + '</text>';
  }

  function amostraLinhaSvg(classeLinha) {
    return '<svg class="arte-faca__amostra" viewBox="0 0 28 8" width="28" height="8" aria-hidden="true" focusable="false">' +
      '<line class="' + classeLinha + '" x1="1" y1="4" x2="27" y2="4"/></svg>';
  }

  function matrizParaParalelogramo(p0, p1, p2, w, h) {
    var a = (p1[0] - p0[0]) / w;
    var b = (p1[1] - p0[1]) / w;
    var c = (p2[0] - p0[0]) / h;
    var d = (p2[1] - p0[1]) / h;
    return 'matrix(' + [a, b, c, d, p0[0], p0[1]].map(function (v) { return v.toFixed(4); }).join(' ') + ')';
  }

  // ---------------------------------------------------------------- 2. Prévia da faca técnica
  function faca(superficie, opcoes) {
    var sup = normalizarSuperficie(superficie);
    opcoes = opcoes || {};
    var tituloPeca = opcoes.titulo || sup.rotulo || 'Área impressa';
    var titulo = tituloPeca.indexOf('Planificação · ') === 0 ? tituloPeca : 'Planificação · ' + tituloPeca;
    var estadoGuias = { sangria: true, seguranca: true, dobras: true };
    if (opcoes.guias) {
      GUIAS_DEF.forEach(function (g) {
        if (typeof opcoes.guias[g.chave] === 'boolean') estadoGuias[g.chave] = opcoes.guias[g.chave];
      });
    }

    // Geometria em escala (mantém proporção exata largura_mm × altura_mm; reforça afastamento mínimo visível da sangria/margem)
    var areaW = 400;
    var escala = areaW / sup.largura_mm;
    var areaH = Math.round(sup.altura_mm * escala);
    if (areaH < 120) areaH = 120;
    if (areaH > 360) {
      areaH = 360;
      escala = areaH / sup.altura_mm;
      areaW = Math.round(sup.largura_mm * escala);
    }

    var sangriaPx = sup.sangria_mm > 0 ? Math.max(Math.round(sup.sangria_mm * escala), 10) : 0;
    var margemPx = sup.margem_mm > 0 ? Math.max(Math.round(sup.margem_mm * escala), 10) : 0;

    var padEsq = 32;
    var padTopo = 36;
    var padDir = 88;
    var padBase = 26;

    var areaX = padEsq + sangriaPx;
    var areaY = padTopo + sangriaPx;
    var bleedX = areaX - sangriaPx;
    var bleedY = areaY - sangriaPx;
    var bleedW = areaW + sangriaPx * 2;
    var bleedH = areaH + sangriaPx * 2;
    var segX = areaX + margemPx;
    var segY = areaY + margemPx;
    var segW = Math.max(20, areaW - margemPx * 2);
    var segH = Math.max(20, areaH - margemPx * 2);

    var vbW = bleedX + bleedW + padDir;
    var vbH = bleedY + bleedH + padBase;
    var clipId = novoId('faca-clip');

    // Dobras estruturais proporcionais (abas laterais e tampa/base sobre a área impressa)
    var dobraEsq = areaX + areaW * 0.18;
    var dobraDir = areaX + areaW * 0.82;
    var dobraSup = areaY + areaH * 0.2;
    var dobraInf = areaY + areaH * 0.8;
    var dDobras =
      'M' + dobraEsq.toFixed(1) + ',' + areaY.toFixed(1) + 'V' + (areaY + areaH).toFixed(1) +
      'M' + dobraDir.toFixed(1) + ',' + areaY.toFixed(1) + 'V' + (areaY + areaH).toFixed(1) +
      'M' + areaX.toFixed(1) + ',' + dobraSup.toFixed(1) + 'H' + (areaX + areaW).toFixed(1) +
      'M' + areaX.toFixed(1) + ',' + dobraInf.toFixed(1) + 'H' + (areaX + areaW).toFixed(1);

    // Marcas de corte externas nos 4 cantos da área impressa
    var cmOff = sangriaPx + 4;
    var cmLen = 8;
    var x2 = areaX + areaW;
    var y2 = areaY + areaH;
    var dMarcasCorte =
      'M' + (areaX - cmOff - cmLen) + ',' + areaY + 'H' + (areaX - cmOff) +
      'M' + areaX + ',' + (areaY - cmOff - cmLen) + 'V' + (areaY - cmOff) +
      'M' + (x2 + cmOff) + ',' + areaY + 'H' + (x2 + cmOff + cmLen) +
      'M' + x2 + ',' + (areaY - cmOff - cmLen) + 'V' + (areaY - cmOff) +
      'M' + (areaX - cmOff - cmLen) + ',' + y2 + 'H' + (areaX - cmOff) +
      'M' + areaX + ',' + (y2 + cmOff) + 'V' + (y2 + cmOff + cmLen) +
      'M' + (x2 + cmOff) + ',' + y2 + 'H' + (x2 + cmOff + cmLen) +
      'M' + x2 + ',' + (y2 + cmOff) + 'V' + (y2 + cmOff + cmLen);

    // Cotas horizontais (topo) e verticais (direita)
    var cotaTopoY = bleedY - 14;
    var cotaDirX = bleedX + bleedW + 14;
    var dCotas =
      'M' + areaX + ',' + (bleedY - 6) + 'V' + (cotaTopoY - 4) +
      'M' + x2 + ',' + (bleedY - 6) + 'V' + (cotaTopoY - 4) +
      'M' + areaX + ',' + cotaTopoY + 'H' + x2 +
      'M' + (bleedX + bleedW + 6) + ',' + areaY + 'H' + (cotaDirX + 4) +
      'M' + (bleedX + bleedW + 6) + ',' + y2 + 'H' + (cotaDirX + 4) +
      'M' + cotaDirX + ',' + areaY + 'V' + y2;

    var area = areaComSangria(sup);
    var textoSangria = area.sangria_mm > 0
      ? 'A arte deve ter ' + fmtNumero(area.largura_mm) + ' × ' + fmtNumero(area.altura_mm) + ' mm com a sangria (' + fmtNumero(area.sangria_mm) + ' mm por lado)'
      : 'Sangria ' + fmtNumero(sup.sangria_mm) + ' mm';
    var textoMedidas = 'Área impressa ' + fmtNumero(sup.largura_mm) + ' × ' + fmtNumero(sup.altura_mm) + ' mm · ' +
      textoSangria + ' · ' +
      'Margem de segurança ' + fmtNumero(sup.margem_mm) + ' mm · ' +
      'Mínimo ' + fmtNumero(sup.dpi_min) + ' dpi';

    var labelBase = titulo + ': área impressa ' + fmtNumero(sup.largura_mm) + ' por ' + fmtNumero(sup.altura_mm) + ' mm';

    var botoesHtml = GUIAS_DEF.map(function (g) {
      var ativo = estadoGuias[g.chave];
      return '<button type="button" class="arte-faca__botao-guia" data-guia="' + g.chave + '" aria-pressed="' + String(ativo) + '">' +
        amostraLinhaSvg(g.classe) +
        '<span class="arte-faca__botao-texto">' + esc(g.nome) + '</span></button>';
    }).join('');

    var legendaHtml =
      '<li class="arte-faca__legenda-item" data-legenda-guia="sangria" data-ativa="' + String(estadoGuias.sangria) + '">' +
      amostraLinhaSvg('arte-faca__linha-sangria') +
      '<span class="arte-faca__legenda-texto"><span class="arte-faca__legenda-nome">Sangria (+' + esc(fmtNumero(sup.sangria_mm)) + ' mm):</span> estenda o fundo até o tracejado.</span></li>' +
      '<li class="arte-faca__legenda-item" data-legenda-guia="seguranca" data-ativa="' + String(estadoGuias.seguranca) + '">' +
      amostraLinhaSvg('arte-faca__linha-seguranca') +
      '<span class="arte-faca__legenda-texto"><span class="arte-faca__legenda-nome">Margem de segurança (-' + esc(fmtNumero(sup.margem_mm)) + ' mm):</span> mantenha textos e logo dentro do pontilhado.</span></li>' +
      '<li class="arte-faca__legenda-item" data-legenda-guia="dobras" data-ativa="' + String(estadoGuias.dobras) + '">' +
      amostraLinhaSvg('arte-faca__linha-dobras') +
      '<span class="arte-faca__legenda-texto"><span class="arte-faca__legenda-nome">Dobras (ilustrativas):</span> Posição aproximada. Baixe o gabarito para ver as dobras reais.</span></li>';

    var svgHtml =
      '<svg class="arte-faca__svg" viewBox="0 0 ' + vbW + ' ' + vbH + '" role="img" aria-label="' + esc(labelBase + ', aguardando arquivo') + '">' +
      '<defs><clipPath id="' + clipId + '"><rect x="' + bleedX + '" y="' + bleedY + '" width="' + bleedW + '" height="' + bleedH + '"/></clipPath></defs>' +
      '<rect class="arte-faca__papel-sangria" x="' + bleedX + '" y="' + bleedY + '" width="' + bleedW + '" height="' + bleedH + '"/>' +
      '<g class="arte-faca__arte" clip-path="url(#' + clipId + ')">' +
      '<image data-faca-imagem x="' + bleedX + '" y="' + bleedY + '" width="' + bleedW + '" height="' + bleedH + '" preserveAspectRatio="xMidYMid slice"/>' +
      '</g>' +
      '<rect class="arte-faca__papel-area" x="' + areaX + '" y="' + areaY + '" width="' + areaW + '" height="' + areaH + '"/>' +
      '<g class="arte-faca__vazio" aria-hidden="true">' +
      '<text class="arte-faca__vazio-texto" x="' + (areaX + areaW / 2).toFixed(1) + '" y="' + (areaY + areaH / 2 - 6).toFixed(1) + '" text-anchor="middle">' + esc(tituloPeca) + '</text>' +
      '<text class="arte-faca__vazio-sub" x="' + (areaX + areaW / 2).toFixed(1) + '" y="' + (areaY + areaH / 2 + 14).toFixed(1) + '" text-anchor="middle">' + esc(fmtNumero(sup.largura_mm) + ' × ' + fmtNumero(sup.altura_mm) + ' mm') + '</text>' +
      '</g>' +
      '<g data-camada-guia="dobras"' + (estadoGuias.dobras ? '' : ' class="arte-faca__guia--oculta"') + '>' +
      '<path class="arte-faca__halo" d="' + dDobras + '"/>' +
      '<path class="arte-faca__linha-dobras" d="' + dDobras + '"/>' +
      '</g>' +
      '<g data-camada-guia="seguranca"' + (estadoGuias.seguranca ? '' : ' class="arte-faca__guia--oculta"') + '>' +
      '<rect class="arte-faca__halo" x="' + segX + '" y="' + segY + '" width="' + segW + '" height="' + segH + '"/>' +
      '<rect class="arte-faca__linha-seguranca" x="' + segX + '" y="' + segY + '" width="' + segW + '" height="' + segH + '"/>' +
      '</g>' +
      '<g data-camada-guia="sangria"' + (estadoGuias.sangria ? '' : ' class="arte-faca__guia--oculta"') + '>' +
      '<rect class="arte-faca__halo" x="' + bleedX + '" y="' + bleedY + '" width="' + bleedW + '" height="' + bleedH + '"/>' +
      '<rect class="arte-faca__linha-sangria" x="' + bleedX + '" y="' + bleedY + '" width="' + bleedW + '" height="' + bleedH + '"/>' +
      '</g>' +
      '<path class="arte-faca__marca-corte" d="' + dMarcasCorte + '"/>' +
      '<g class="arte-faca__cotas" aria-hidden="true">' +
      '<path class="arte-faca__cota-linha" d="' + dCotas + '"/>' +
      '<text class="arte-faca__cota-texto" x="' + (areaX + areaW / 2).toFixed(1) + '" y="' + (cotaTopoY - 6).toFixed(1) + '" text-anchor="middle">' + esc(fmtNumero(sup.largura_mm) + ' mm') + '</text>' +
      '<text class="arte-faca__cota-texto" x="' + (cotaDirX + 6).toFixed(1) + '" y="' + (areaY + areaH / 2 + 4).toFixed(1) + '" text-anchor="start">' + esc(fmtNumero(sup.altura_mm) + ' mm') + '</text>' +
      '</g></svg>';

    var el = D.createElement('figure');
    el.className = 'arte-faca';
    el.innerHTML =
      '<div class="arte-faca__topo">' +
      '<p class="arte-faca__etiqueta">Guias da faca</p>' +
      '<div class="arte-faca__controles" role="group" aria-label="Mostrar ou ocultar guias da faca">' + botoesHtml + '</div>' +
      '</div>' +
      '<div class="arte-faca__palco">' + svgHtml + '</div>' +
      '<ul class="arte-faca__legenda" aria-label="Legenda das guias da faca">' + legendaHtml + '</ul>' +
      '<figcaption class="arte-faca__medidas">' +
      '<p class="arte-faca__medidas-titulo">' + esc(titulo) + '</p>' +
      '<p class="arte-faca__medidas-texto">' + esc(textoMedidas) + '</p>' +
      '</figcaption>';

    var svgEl = el.querySelector('.arte-faca__svg');
    var imgEl = el.querySelector('[data-faca-imagem]');

    function mostrarImagem(url) {
      if (url) {
        imgEl.setAttribute('href', url);
        imgEl.setAttributeNS(XLINK_NS, 'xlink:href', url);
        el.classList.add('arte-faca--com-imagem');
        svgEl.setAttribute('aria-label', labelBase + ', com prévia da arte enviada');
      } else {
        imgEl.removeAttribute('href');
        imgEl.removeAttributeNS(XLINK_NS, 'href');
        el.classList.remove('arte-faca--com-imagem');
        svgEl.setAttribute('aria-label', labelBase + ', aguardando arquivo');
      }
    }

    function alternarGuia(nome, ligado) {
      if (!Object.prototype.hasOwnProperty.call(estadoGuias, nome)) return false;
      var novoEstado = typeof ligado === 'boolean' ? ligado : !estadoGuias[nome];
      estadoGuias[nome] = novoEstado;

      var camada = el.querySelector('[data-camada-guia="' + nome + '"]');
      if (camada) camada.classList.toggle('arte-faca__guia--oculta', !novoEstado);

      var btn = el.querySelector('[data-guia="' + nome + '"]');
      if (btn) btn.setAttribute('aria-pressed', String(novoEstado));

      var itemLeg = el.querySelector('[data-legenda-guia="' + nome + '"]');
      if (itemLeg) itemLeg.setAttribute('data-ativa', String(novoEstado));

      return novoEstado;
    }

    el.addEventListener('click', function (ev) {
      var btn = ev.target.closest('[data-guia]');
      if (!btn || !el.contains(btn)) return;
      var nome = btn.getAttribute('data-guia');
      var ligado = alternarGuia(nome);
      var def = GUIAS_DEF.filter(function (g) { return g.chave === nome; })[0];
      if (def) anunciar(def.nome + (ligado ? ' exibida na faca.' : ' ocultada na faca.'));
    });

    if (opcoes.imagemUrl) mostrarImagem(opcoes.imagemUrl);

    return {
      el: el,
      mostrarImagem: mostrarImagem,
      alternarGuia: alternarGuia
    };
  }

  // ---------------------------------------------------------------- 3. Prévia isométrica na caixa
  function montarSvgCaixa(produtoCodigo, imagemUrl, clipId) {
    var ehTampa = produtoCodigo === 'caixa_tampa';
    var temImg = Boolean(imagemUrl);

    if (ehTampa) {
      var dLx = 104, dLy = 60.3, dWx = 82, dWy = 47.6, hF = 34, hT = 14, x0 = 250, yF = 186, yT = 138;
      var f0 = [x0, yF], fL = [x0 - dLx, yF - dLy], fR = [x0 + dWx, yF - dWy], fB = [x0 - dLx + dWx, yF - dLy - dWy];
      var b0 = [x0, yF + hF], bL = [fL[0], fL[1] + hF], bR = [fR[0], fR[1] + hF], bB = [fB[0], fB[1] + hF];
      var t0 = [x0, yT], tL = [x0 - dLx - 3, yT - dLy - 1.7], tR = [x0 + dWx + 3, yT - dWy - 1.7], tB = [tL[0] + dWx + 3, tL[1] - dWy - 1.7];
      var tb0 = [t0[0], t0[1] + hT], tbL = [tL[0], tL[1] + hT], tbR = [tR[0], tR[1] + hT];
      var faceTampa = [t0, tL, tB, tR];
      var matrizTampa = matrizParaParalelogramo(tB, tR, tL, 250, 180);

      var arteTampa = temImg
        ? '<g clip-path="url(#' + clipId + ')">' +
          '<image href="' + esc(imagemUrl) + '" xlink:href="' + esc(imagemUrl) + '" x="0" y="0" width="250" height="180" preserveAspectRatio="xMidYMid slice" transform="' + matrizTampa + '"/>' +
          '</g>' + poly(faceTampa, 'arte-caixa__contorno')
        : poly([
          [t0[0] - dLx * 0.16 + dWx * 0.18, t0[1] - dLy * 0.16 - dWy * 0.18],
          [t0[0] - dLx * 0.84 + dWx * 0.18, t0[1] - dLy * 0.84 - dWy * 0.18],
          [t0[0] - dLx * 0.84 + dWx * 0.82, t0[1] - dLy * 0.84 - dWy * 0.82],
          [t0[0] - dLx * 0.16 + dWx * 0.82, t0[1] - dLy * 0.16 - dWy * 0.82]
        ], 'arte-caixa__placeholder');

      var labelTampa = temImg
        ? 'Prévia da arte aplicada na tampa da Caixa com tampa'
        : 'Ilustração da Caixa com tampa com área de impressão destacada na tampa';

      return {
        titulo: 'Caixa com tampa',
        legenda: 'Ilustração: a arte se distribui pelas faces conforme o gabarito.',
        svg: '<svg class="arte-caixa__svg" xmlns="' + SVG_NS + '" xmlns:xlink="' + XLINK_NS + '" viewBox="0 0 480 260" role="img" aria-label="' + esc(labelTampa) + '">' +
          '<defs><clipPath id="' + clipId + '">' + poly(faceTampa, '') + '</clipPath></defs>' +
          poly([[b0[0] - 8, b0[1] + 5], [bL[0] - 8, bL[1] + 5], [bB[0] - 8, bB[1] + 5], [bR[0] - 8, bR[1] + 5]], 'arte-caixa__sombra') +
          '<g class="arte-caixa__grupo">' +
          poly([f0, fL, fB, fR], 'arte-caixa__face--topo') +
          poly([f0, fL, bL, b0], 'arte-caixa__face--esq') +
          poly([f0, fR, bR, b0], 'arte-caixa__face--dir') +
          poly([t0, tL, tbL, tb0], 'arte-caixa__face--esq') +
          poly([t0, tR, tbR, tb0], 'arte-caixa__face--dir') +
          poly(faceTampa, 'arte-caixa__face--topo') +
          '</g>' + arteTampa + '<g aria-hidden="true">' +
          cotaIso(bL, b0, -15, 8.7, '25 cm', 'end', -8, 12) +
          cotaIso(b0, bR, 15, 8.7, '18 cm', 'start', 8, 12) +
          '</g></svg>'
      };
    }

    // Caixa para envio (padrão): mesma projeção isométrica (inclinação 0,58) da galeria do configurador
    var cLx = 112, cLy = cLx * 0.58, cWx = 88, cWy = cWx * 0.58, cH = 74;
    var cx0 = 248, cy0 = 136;
    var ct0 = [cx0, cy0], ctL = [cx0 - cLx, cy0 - cLy], ctR = [cx0 + cWx, cy0 - cWy], ctB = [cx0 - cLx + cWx, cy0 - cLy - cWy];
    var cb0 = [cx0, cy0 + cH], cbL = [ctL[0], ctL[1] + cH], cbR = [ctR[0], ctR[1] + cH], cbB = [ctB[0], ctB[1] + cH];
    var facePrincipal = [ct0, ctL, cbL, cb0];
    var matrizFace = matrizParaParalelogramo(ctL, ct0, cbL, 300, 200);

    var arteCaixa = temImg
      ? '<g clip-path="url(#' + clipId + ')">' +
        '<image href="' + esc(imagemUrl) + '" xlink:href="' + esc(imagemUrl) + '" x="0" y="0" width="300" height="200" preserveAspectRatio="xMidYMid slice" transform="' + matrizFace + '"/>' +
        '</g>' + poly(facePrincipal, 'arte-caixa__contorno')
      : poly([
        [cx0 - 0.16 * cLx, cy0 - 0.16 * cLy + 0.18 * cH],
        [cx0 - 0.84 * cLx, cy0 - 0.84 * cLy + 0.18 * cH],
        [cx0 - 0.84 * cLx, cy0 - 0.84 * cLy + 0.82 * cH],
        [cx0 - 0.16 * cLx, cy0 - 0.16 * cLy + 0.82 * cH]
      ], 'arte-caixa__placeholder');

    var labelCaixa = temImg
      ? 'Prévia da arte aplicada na face externa principal da Caixa para envio'
      : 'Ilustração da Caixa para envio com área de impressão destacada na face externa principal';

    return {
      titulo: 'Caixa para envio',
      legenda: 'Ilustração: a arte se distribui pelas faces conforme o gabarito.',
      svg: '<svg class="arte-caixa__svg" xmlns="' + SVG_NS + '" xmlns:xlink="' + XLINK_NS + '" viewBox="0 0 480 260" role="img" aria-label="' + esc(labelCaixa) + '">' +
        '<defs><clipPath id="' + clipId + '">' + poly(facePrincipal, '') + '</clipPath></defs>' +
        poly([[cb0[0] - 8, cb0[1] + 5], [cbL[0] - 8, cbL[1] + 5], [cbB[0] - 8, cbB[1] + 5], [cbR[0] - 8, cbR[1] + 5]], 'arte-caixa__sombra') +
        '<g class="arte-caixa__grupo">' +
        poly(facePrincipal, 'arte-caixa__face--esq') +
        poly([ct0, ctR, cbR, cb0], 'arte-caixa__face--dir') +
        poly([ct0, ctL, ctB, ctR], 'arte-caixa__face--topo') +
        '<path class="arte-caixa__dobra" d="M' + pStr([(ct0[0] + ctR[0]) / 2, (ct0[1] + ctR[1]) / 2]) +
        'L' + pStr([(ctL[0] + ctB[0]) / 2, (ctL[1] + ctB[1]) / 2]) + '"/>' +
        '</g>' + arteCaixa + '<g aria-hidden="true">' +
        cotaIso(cbL, cb0, -15, 8.7, 'Face principal', 'end', -8, 12) +
        cotaIso(cb0, cbR, 15, 8.7, '18 cm', 'start', 8, 12) +
        cotaIso(ctR, cbR, 18, 0, '9 cm', 'start', 7, 4) +
        '</g></svg>'
    };
  }

  function caixa(produtoCodigo, imagemUrl) {
    var clipId = novoId('caixa-clip');
    var dados = montarSvgCaixa(produtoCodigo, imagemUrl, clipId);

    var el = D.createElement('figure');
    el.className = 'arte-caixa';
    el.innerHTML =
      '<div class="arte-caixa__palco">' + dados.svg + '</div>' +
      '<figcaption class="arte-caixa__legenda">' +
      '<p class="arte-caixa__legenda-titulo">' + esc(dados.titulo) + '</p>' +
      '<p class="arte-caixa__legenda-texto">' + esc(dados.legenda) + '</p>' +
      '</figcaption>';

    return el;
  }

  PG.ArtePrevia = {
    analisar: analisar,
    faca: faca,
    caixa: caixa
  };
})();
