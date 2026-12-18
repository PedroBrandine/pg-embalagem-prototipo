/* Tela de arte e prova (#/pedido/:numero/arte): um bloco por item × peça × superfície,
   com escolha entre arquivo pronto (upload real, pré-flight, faca com guias, prévia na caixa e aceite)
   e criação por designer (briefing, logo, envio e simulação de retorno da prova).
   Persiste cada mudança em pedido.artes[chave] via PG.Carrinho.salvarPedido. */
(function () {
  'use strict';

  var D = document;
  var C = function () { return PG.Componentes; };
  var U = function () { return PG.App.Util; };
  var R = function () { return PG.regras; };
  var Car = function () { return PG.Carrinho; };
  var Previa = function () { return PG.ArtePrevia; };
  var esc = function (s) { return C().esc(s); };
  var ic = function (n) { return C().icone(n); };

  var TERMO_ACEITE = 'Conferi a prévia e aprovo a impressão desta peça como está';
  var TEXTO_PDF_CONFERENCIA = 'Sem prévia no navegador para PDF: a equipe confere e envia a prova digital';
  var SELO_REVISAO = 'Revisão técnica contratada: nossa equipe confere antes da prova';
  var ACCEPT_ARQUIVO = '.png,.jpg,.jpeg,.svg,.pdf,image/png,image/jpeg,image/svg+xml,application/pdf';

  var fmtDiaSP = null;

  // ---------------------------------------------------------------- utilitários de data e texto
  function diaEmSP(data) {
    if (!fmtDiaSP) {
      fmtDiaSP = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'America/Sao_Paulo',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
      });
    }
    var ref = data instanceof Date ? data : new Date(data);
    if (isNaN(ref.getTime())) return '';
    var p = {};
    fmtDiaSP.formatToParts(ref).forEach(function (x) { p[x.type] = x.value; });
    return p.year + '-' + p.month + '-' + p.day;
  }

  function dataCurtaSegura(iso) {
    if (!iso) return '';
    try { return U().data(iso); } catch (e) { return String(iso); }
  }

  function dataLongaSegura(iso) {
    if (!iso) return '';
    try { return U().dataLonga(iso); } catch (e) { return String(iso); }
  }

  function textoCorte(hora, diaIso) {
    if (!hora) return '';
    if (!diaIso) return hora;
    var hoje = diaEmSP(new Date());
    if (hoje && diaIso === hoje) return hora + ' de hoje';
    return hora + ' de ' + dataCurtaSegura(diaIso);
  }

  function calcularDatas(pedido) {
    var itens = Array.isArray(pedido.itens) ? pedido.itens : [];
    var inicioMaisCedo = null;
    var primeiraEntrega = null;
    var ultimaEntrega = pedido.ultima_entrega || null;
    var corteRef = null;

    itens.forEach(function (it) {
      var e = it && it.entrega;
      if (!e) return;
      if (e.inicio_producao) {
        if (!inicioMaisCedo || e.inicio_producao < inicioMaisCedo) inicioMaisCedo = e.inicio_producao;
        if (e.corte_arte) {
          var melhor = !corteRef ||
            e.inicio_producao < corteRef.dia ||
            (e.inicio_producao === corteRef.dia && e.corte_arte < corteRef.hora);
          if (melhor) corteRef = { hora: e.corte_arte, dia: e.inicio_producao, entrega: e.data_entrega || null };
        }
      }
      if (e.data_entrega) {
        if (!primeiraEntrega || e.data_entrega < primeiraEntrega) primeiraEntrega = e.data_entrega;
        if (!ultimaEntrega || e.data_entrega > ultimaEntrega) ultimaEntrega = e.data_entrega;
      }
    });

    var horaCorte = (corteRef && corteRef.hora) || pedido.menor_corte || '';
    var diaCorte = (corteRef && corteRef.dia) || inicioMaisCedo || '';
    var entregaDestaque = (corteRef && corteRef.entrega && primeiraEntrega !== ultimaEntrega)
      ? corteRef.entrega
      : (ultimaEntrega || primeiraEntrega || '');

    var inicioProd = inicioMaisCedo || '';
    if (!inicioProd && R() && R().inicioProducao) {
      try { inicioProd = R().inicioProducao(new Date(), horaCorte || '18:00'); } catch (e) { inicioProd = ''; }
    }

    return {
      horaCorte: horaCorte,
      diaCorte: diaCorte,
      corteFormatado: textoCorte(horaCorte, diaCorte),
      entregaDestaque: entregaDestaque,
      inicioProducao: inicioProd
    };
  }

  function frasePrazo(datas) {
    if (datas.corteFormatado && datas.entregaDestaque) {
      return 'Envie até ' + datas.corteFormatado + ' para manter a entrega em ' + dataLongaSegura(datas.entregaDestaque);
    }
    if (datas.corteFormatado) {
      return 'Envie até ' + datas.corteFormatado + ' para liberar a produção no prazo';
    }
    if (datas.entregaDestaque) {
      return 'Envie a arte de todas as peças para manter a entrega em ' + dataLongaSegura(datas.entregaDestaque);
    }
    return 'Envie e aprove a arte de cada peça para iniciar a produção';
  }

  function preposicaoPeca(nomePeca) {
    var limpo = String(nomePeca || '').trim().toLowerCase();
    if (limpo === 'fundo' || limpo === 'berço' || limpo === 'berco' || limpo === 'adesivo' || limpo === 'papel de seda') {
      return 'do ' + nomePeca;
    }
    return 'da ' + nomePeca;
  }

  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function nomeFaceLimpo(s) {
    var rot = s.rotulo || '';
    var prefixo = s.parte_nome ? s.parte_nome + ' — ' : '';
    if (prefixo && rot.indexOf(prefixo) === 0) return rot.slice(prefixo.length);
    if (rot) return rot;
    return s.chave === 'externa' ? 'Face externa' : String(s.chave || 'Face');
  }

  function prefereMenosMovimento() {
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  function rolarEFocar(el) {
    if (!el) return;
    if (typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ block: 'center', behavior: prefereMenosMovimento() ? 'auto' : 'smooth' });
    }
    try { el.focus({ preventScroll: true }); } catch (e) { el.focus(); }
  }

  // ---------------------------------------------------------------- extração de peças e serviços do pedido
  function codigosOpcoes(item) {
    var ops = Array.isArray(item && item.opcoes) ? item.opcoes : [];
    return ops.map(function (o) {
      return typeof o === 'string' ? o : (o && o.codigo ? o.codigo : '');
    }).filter(Boolean);
  }

  function codigosServicos(item) {
    var servs = Array.isArray(item && item.servicos) ? item.servicos : [];
    return servs.map(function (s) {
      return typeof s === 'string' ? s : (s && s.codigo ? s.codigo : '');
    }).filter(Boolean);
  }

  function nomeProdutoDoItem(item) {
    if (item && item.produto_nome) return item.produto_nome;
    if (item && item.produto_codigo && R()) {
      try { return R().produto(item.produto_codigo).nome; } catch (e) { /* segue */ }
    }
    return (item && item.produto_codigo) || 'Embalagem';
  }

  function skusDoItem(item) {
    if (Array.isArray(item.variante_skus) && item.variante_skus.length) return item.variante_skus.slice();
    if (Array.isArray(item.skus) && item.skus.length) return item.skus.slice();
    if (item.produto_codigo && R()) {
      var ops = codigosOpcoes(item);
      if (ops.length) {
        try {
          return R().resolverVariantes(item.produto_codigo, ops).map(function (x) { return x.variante.sku; });
        } catch (e) { /* tenta padrão abaixo */ }
      }
      try {
        var padrao = R().opcoesPadrao(item.produto_codigo);
        return R().resolverVariantes(item.produto_codigo, padrao).map(function (x) { return x.variante.sku; });
      } catch (e2) { /* segue */ }
    }
    return [];
  }

  function superficiesDoItem(item) {
    var skus = skusDoItem(item);
    var lista = [];
    if (skus.length && R() && R().superficiesDasVariantes) {
      try { lista = R().superficiesDasVariantes(skus) || []; } catch (e) { lista = []; }
    }
    if (!lista.length && Array.isArray(item.superficies) && item.superficies.length) {
      lista = item.superficies.slice();
    }
    return lista;
  }

  function infoServicosItem(item) {
    var cods = codigosServicos(item);
    var contratados = [];
    if (item.produto_codigo && R() && R().resumoServicos) {
      try {
        contratados = R().resumoServicos(item.produto_codigo, cods).itens || [];
      } catch (e) {
        contratados = Array.isArray(item.servicos) ? item.servicos : [];
      }
    }
    var temRevisao = cods.indexOf('checagem_pro') >= 0;
    var temDesigner = cods.indexOf('montagem_arte_n7') >= 0;
    var ofertaDesigner = null;
    if (item.produto_codigo && R() && R().servicosDoProduto) {
      try {
        var ofertados = R().servicosDoProduto(item.produto_codigo) || [];
        for (var i = 0; i < ofertados.length; i++) {
          if (ofertados[i].codigo === 'montagem_arte_n7') {
            ofertaDesigner = ofertados[i];
            break;
          }
        }
      } catch (e2) { /* segue */ }
    }
    return {
      codigos: cods,
      contratados: contratados,
      temRevisao: temRevisao,
      temDesigner: temDesigner,
      ofertaDesigner: ofertaDesigner
    };
  }

  function normalizarSuperficie(s) {
    var sangria = s.sangria_mm != null ? Number(s.sangria_mm) : 3;
    var margem = s.margem_seguranca_mm != null
      ? Number(s.margem_seguranca_mm)
      : (s.margem_mm != null ? Number(s.margem_mm) : 3);
    var dpi = s.dpi_minimo != null
      ? Number(s.dpi_minimo)
      : (s.dpi_min != null ? Number(s.dpi_min) : 300);
    return {
      largura_mm: Number(s.largura_mm || 250),
      altura_mm: Number(s.altura_mm || 180),
      sangria_mm: sangria,
      margem_mm: margem,
      margem_seguranca_mm: margem,
      dpi_min: dpi,
      dpi_minimo: dpi,
      parte_codigo: s.parte_codigo || 'peca',
      parte_nome: s.parte_nome || 'Peça',
      chave: s.chave || 'externa',
      rotulo: s.rotulo || 'Face externa'
    };
  }

  function ehPdfPreflight(pf, nomeArquivo) {
    if (!pf) return false;
    var tipo = String(pf.tipo || '').toLowerCase().trim();
    if (tipo) return tipo === 'application/pdf';
    return /\.pdf$/i.test(String(nomeArquivo || '').trim());
  }

  function pecaEhPdf(peca) {
    return ehPdfPreflight(peca.estado.preflight, peca.estado.arquivo_nome);
  }

  function montarListaPecas(pedido) {
    var itens = Array.isArray(pedido.itens) ? pedido.itens : [];
    var artesSalvas = (pedido.artes && typeof pedido.artes === 'object') ? pedido.artes : {};
    var pecas = [];
    var chavesUsadas = {};

    itens.forEach(function (item, idxItem) {
      var prodNome = nomeProdutoDoItem(item);
      var servInfo = infoServicosItem(item);
      var sups = superficiesDoItem(item);
      var baseId = item.id ? String(item.id) : ('item-' + idxItem);

      sups.forEach(function (s, idxSup) {
        var sup = normalizarSuperficie(s);
        var parteCod = sup.parte_codigo || ('parte-' + idxSup);
        var supChave = sup.chave || 'externa';
        var chave = baseId + ':' + parteCod + ':' + supChave;
        if (chavesUsadas[chave]) chave = chave + ':' + idxItem + ':' + idxSup;
        chavesUsadas[chave] = true;
        var salvo = artesSalvas[chave] && typeof artesSalvas[chave] === 'object' ? artesSalvas[chave] : null;

        var caminhoInicial = (salvo && (salvo.caminho === 'arquivo' || salvo.caminho === 'designer'))
          ? salvo.caminho
          : (servInfo.temDesigner ? 'designer' : 'arquivo');

        var preflightSalvo = salvo && salvo.preflight && typeof salvo.preflight === 'object'
          ? {
            ok: !!salvo.preflight.ok,
            itens: Array.isArray(salvo.preflight.itens) ? salvo.preflight.itens.slice() : [],
            larguraPx: salvo.preflight.larguraPx || null,
            alturaPx: salvo.preflight.alturaPx || null,
            tipo: salvo.preflight.tipo || ''
          }
          : null;

        var designerStatusSalvo = (salvo && (salvo.designer_status === 'com_designer' || salvo.designer_status === 'prova_recebida'))
          ? salvo.designer_status
          : 'rascunho';

        var ehPdfSalvo = ehPdfPreflight(preflightSalvo, salvo && salvo.arquivo_nome);
        var emConferencia = !!(salvo && (salvo.em_conferencia || salvo.status === 'em_conferencia'));
        if (!preflightSalvo || !preflightSalvo.ok || !ehPdfSalvo) emConferencia = false;

        var aceitoArquivo = salvo
          ? (salvo.aceito_arquivo != null ? !!salvo.aceito_arquivo : (caminhoInicial === 'arquivo' && !!salvo.aceito))
          : false;
        if (!preflightSalvo || !preflightSalvo.ok || ehPdfSalvo) aceitoArquivo = false;

        var aceitoDesigner = salvo
          ? (salvo.aceito_designer != null ? !!salvo.aceito_designer : (caminhoInicial === 'designer' && !!salvo.aceito))
          : false;
        if (designerStatusSalvo !== 'prova_recebida') aceitoDesigner = false;

        pecas.push({
          indice: pecas.length + 1,
          chave: chave,
          idDom: 'arte-peca-' + (pecas.length + 1),
          item: item,
          produtoCodigo: item.produto_codigo || '',
          produtoNome: prodNome,
          quantidade: Number(item.quantidade || 0),
          parteCodigo: parteCod,
          parteNome: sup.parte_nome,
          faceChave: supChave,
          faceNome: nomeFaceLimpo(s),
          superficie: sup,
          servicos: servInfo,
          estado: {
            caminho: caminhoInicial,
            arquivo_nome: salvo && salvo.arquivo_nome ? String(salvo.arquivo_nome) : '',
            preflight: preflightSalvo,
            aceito_arquivo: aceitoArquivo,
            em_conferencia: emConferencia,
            briefing: salvo && salvo.briefing ? String(salvo.briefing) : '',
            logo_nome: salvo && salvo.logo_nome ? String(salvo.logo_nome) : '',
            designer_status: designerStatusSalvo,
            aceito_designer: aceitoDesigner
          },
          sessao: {
            analisando: false,
            imagemArquivoUrl: null,
            logoUrl: null,
            facaArquivo: null,
            facaDesigner: null
          },
          ui: {}
        });
      });
    });

    return pecas;
  }

  function pecaAceita(peca) {
    if (peca.estado.caminho === 'arquivo') {
      return !!(peca.estado.preflight && peca.estado.preflight.ok && !pecaEhPdf(peca) && peca.estado.aceito_arquivo);
    }
    return !!(peca.estado.designer_status === 'prova_recebida' && peca.estado.aceito_designer);
  }

  function pecaEmConferencia(peca) {
    return !!(
      peca.estado.caminho === 'arquivo' &&
      peca.estado.preflight &&
      peca.estado.preflight.ok &&
      pecaEhPdf(peca) &&
      peca.estado.em_conferencia
    );
  }

  function pecaConcluida(peca) {
    return pecaAceita(peca) || pecaEmConferencia(peca);
  }

  function resumoStatusPeca(peca) {
    if (peca.sessao.analisando) {
      return { codigo: 'analisando', texto: 'Conferindo arquivo', selo: 'selo--info', icone: 'info' };
    }
    if (pecaEmConferencia(peca)) {
      return { codigo: 'em_conferencia', texto: 'Em conferência', selo: 'selo--info', icone: 'info' };
    }
    if (pecaAceita(peca)) {
      return { codigo: 'aprovada', texto: 'Aprovada', selo: 'selo--sucesso', icone: 'sucesso' };
    }
    if (peca.estado.caminho === 'arquivo') {
      if (peca.estado.preflight) {
        if (!peca.estado.preflight.ok) {
          return { codigo: 'corrigir', texto: 'Corrigir arquivo', selo: 'selo--erro', icone: 'erro' };
        }
        if (pecaEhPdf(peca)) {
          return { codigo: 'pronta_conferencia', texto: 'Pronta para conferência', selo: 'selo--aviso', icone: 'aviso' };
        }
        return { codigo: 'pronta', texto: 'Pronta para aprovar', selo: 'selo--aviso', icone: 'aviso' };
      }
      return { codigo: 'pendente', texto: 'Aguardando arquivo', selo: 'selo--neutro', icone: 'arquivo' };
    }
    if (peca.estado.designer_status === 'prova_recebida') {
      return { codigo: 'prova_recebida', texto: 'Prova pronta', selo: 'selo--aviso', icone: 'aviso' };
    }
    if (peca.estado.designer_status === 'com_designer') {
      return { codigo: 'com_designer', texto: 'Com o designer', selo: 'selo--info', icone: 'info' };
    }
    return { codigo: 'pendente', texto: 'Aguardando briefing', selo: 'selo--neutro', icone: 'editar' };
  }

  function tituloCompletoPeca(peca) {
    return peca.parteNome + ' · ' + peca.faceNome;
  }

  function rotuloCurtoPeca(peca) {
    return peca.parteNome + ' (' + peca.faceChave + ')';
  }

  function textoMedidasPrincipal(sup) {
    return 'Área impressa ' + U().numero(sup.largura_mm) + ' × ' + U().numero(sup.altura_mm) +
      ' mm · sangria ' + U().numero(sup.sangria_mm) + ' mm';
  }

  function textoMedidasExtra(sup) {
    return 'Margem de segurança ' + U().numero(sup.margem_mm) + ' mm · mínimo ' + U().numero(sup.dpi_min) + ' dpi';
  }

  // Gera uma prova visual SVG limpa quando o cliente simula o retorno sem imagem de logo nesta sessão
  function gerarUrlProvaSimulada(pedido, peca) {
    var contato = (pedido && pedido.contato) || {};
    var marca = (contato.empresa || contato.razao_social || contato.nome || 'Sua marca').trim().slice(0, 32);
    var trecho = (peca.estado.briefing || '').replace(/\s+/g, ' ').trim().slice(0, 48);
    if (!trecho) trecho = peca.produtoNome + ' · ' + peca.parteNome;
    var w = Math.max(400, Math.round(peca.superficie.largura_mm * 2));
    var h = Math.max(280, Math.round(peca.superficie.altura_mm * 2));
    var escXml = function (s) {
      return String(s == null ? '' : s)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    };
    var svg =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + w + ' ' + h + '" width="' + w + '" height="' + h + '">' +
      '<rect width="100%" height="100%" fill="#F4ECE1"/>' +
      '<rect x="24" y="24" width="' + (w - 48) + '" height="' + (h - 48) + '" fill="none" stroke="#012244" stroke-width="3"/>' +
      '<rect x="44" y="44" width="' + (w - 88) + '" height="10" fill="#B68D57"/>' +
      '<text x="' + (w / 2) + '" y="' + Math.round(h * 0.48) + '" text-anchor="middle" font-family="Arial, sans-serif" font-size="30" font-weight="700" fill="#012244">' + escXml(marca.toUpperCase()) + '</text>' +
      '<text x="' + (w / 2) + '" y="' + Math.round(h * 0.62) + '" text-anchor="middle" font-family="Arial, sans-serif" font-size="16" fill="#4A5565">' + escXml(trecho) + '</text>' +
      '<text x="' + (w / 2) + '" y="' + Math.round(h * 0.78) + '" text-anchor="middle" font-family="Arial, sans-serif" font-size="13" fill="#7A5A2E">Prova digital simulada · ' + escXml(peca.parteNome) + '</text>' +
      '</svg>';
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }

  // ---------------------------------------------------------------- estado vazio (pedido inexistente)
  function renderVazio(main, numero) {
    D.body.classList.remove('com-barra-fixa');
    var detalhe = numero
      ? 'O pedido ' + esc(numero) + ' não está salvo neste navegador. Os pedidos deste protótipo ficam disponíveis apenas onde foram confirmados.'
      : 'Este endereço não traz um número de pedido válido.';

    main.innerHTML =
      '<div class="container arte arte--vazio">' +
      ' <nav class="migalhas" aria-label="Você está em">' +
      '  <ol><li><a href="#/">Início</a></li><li><span aria-current="page">Arte do pedido</span></li></ol>' +
      ' </nav>' +
      ' <div class="vazio">' +
      C().caixaPG() +
      '  <h1 class="arte__vazio-titulo">Não encontramos este pedido</h1>' +
      '  <p class="suave arte__vazio-texto">' + detalhe + '</p>' +
      '  <div class="arte__vazio-acoes">' +
      '   <a class="botao botao--primario" href="#/produtos">Ver produtos</a>' +
      '   <a class="botao botao--secundario" href="#/carrinho">Ir para o carrinho</a>' +
      '  </div>' +
      ' </div>' +
      '</div>';

    return {
      titulo: 'Pedido não encontrado',
      descricao: 'Não encontramos este pedido para envio de arte na PG Embalagem.'
    };
  }

  // ---------------------------------------------------------------- sessão da tela de arte
  function criarSessao(main, pedido) {
    var datas = calcularDatas(pedido);
    var pecas = montarListaPecas(pedido);
    var hrefPedido = '#/pedido/' + encodeURIComponent(pedido.numero);
    var urlsCriadas = [];
    var barra = null;
    var btnBarra = null;
    var timerRedirect = null;
    var concluido = false;
    var drawerRefs = null;

    function registrarUrl(url) {
      if (url && typeof url === 'string' && url.indexOf('blob:') === 0) {
        urlsCriadas.push(url);
      }
      return url;
    }

    function revogarUrl(url) {
      if (!url || typeof url !== 'string' || url.indexOf('blob:') !== 0) return;
      var i = urlsCriadas.indexOf(url);
      if (i >= 0) urlsCriadas.splice(i, 1);
      try { URL.revokeObjectURL(url); } catch (e) { /* segue */ }
    }

    function revogarTodasUrls() {
      urlsCriadas.splice(0).forEach(function (u) {
        try { URL.revokeObjectURL(u); } catch (e) { /* segue */ }
      });
    }

    function persistirPeca(peca) {
      pedido.artes = (pedido.artes && typeof pedido.artes === 'object') ? pedido.artes : {};
      var st = resumoStatusPeca(peca);
      pedido.artes[peca.chave] = {
        parte_codigo: peca.parteCodigo,
        parte_nome: peca.parteNome,
        superficie: peca.faceChave,
        produto_codigo: peca.produtoCodigo,
        caminho: peca.estado.caminho,
        arquivo_nome: peca.estado.arquivo_nome || '',
        preflight: peca.estado.preflight || null,
        aceito_arquivo: !!peca.estado.aceito_arquivo,
        em_conferencia: pecaEmConferencia(peca),
        briefing: peca.estado.briefing || '',
        logo_nome: peca.estado.logo_nome || '',
        designer_status: peca.estado.designer_status || 'rascunho',
        aceito_designer: !!peca.estado.aceito_designer,
        aceito: pecaAceita(peca),
        status: st.codigo,
        atualizado_em: new Date().toISOString()
      };
      if (Car() && Car().salvarPedido) Car().salvarPedido(pedido);
    }

    function contarProgresso() {
      var aprovadas = 0;
      var emConferencia = 0;
      var pendentes = [];
      pecas.forEach(function (p) {
        if (pecaConcluida(p)) {
          aprovadas++;
          if (pecaEmConferencia(p)) emConferencia++;
        } else {
          pendentes.push(p);
        }
      });
      return {
        aprovadas: aprovadas,
        emConferencia: emConferencia,
        total: pecas.length,
        todasAprovadas: pecas.length > 0 && aprovadas === pecas.length,
        pendentes: pendentes
      };
    }

    function textoProgresso(prog) {
      var palavra = prog.total === 1 ? 'peça pronta' : 'peças prontas';
      return U().numero(prog.aprovadas) + ' de ' + U().numero(prog.total) + ' ' + palavra;
    }

    function motivoIndisponivel(prog) {
      if (!prog.total) return 'Este pedido não possui peças com área de impressão configurada.';
      if (prog.todasAprovadas) return '';
      var faltam = prog.total - prog.aprovadas;
      if (faltam === 1) {
        return 'Falta 1 peça (' + rotuloCurtoPeca(prog.pendentes[0]) + ') para concluir o envio da arte.';
      }
      return 'Faltam ' + U().numero(faltam) + ' peças para concluir o envio da arte.';
    }

    // ---------------------------------------------------------------- montagem da caixa isométrica segura
    function montarCaixaNoSlot(slot, produtoCodigo, imagemUrl) {
      if (!slot) return;
      slot.innerHTML = '';
      if (Previa() && typeof Previa().caixa === 'function') {
        try {
          var fig = Previa().caixa(produtoCodigo, imagemUrl || null);
          if (fig && fig.nodeType === 1) {
            slot.appendChild(fig);
            return;
          }
        } catch (e) { /* fallback abaixo */ }
      }
      var p = D.createElement('p');
      p.className = 'pequeno suave';
      p.textContent = 'Prévia na caixa disponível após o carregamento da ilustração.';
      slot.appendChild(p);
    }

    function montarFacaNoSlot(slot, peca) {
      if (!slot) return null;
      slot.innerHTML = '';
      if (Previa() && typeof Previa().faca === 'function') {
        try {
          var inst = Previa().faca(peca.superficie, { titulo: tituloCompletoPeca(peca) });
          if (inst && inst.el && inst.el.nodeType === 1) {
            slot.appendChild(inst.el);
            return inst;
          }
        } catch (e) { /* fallback abaixo */ }
      }
      var p = D.createElement('p');
      p.className = 'pequeno suave';
      p.textContent = textoMedidasPrincipal(peca.superficie) + '.';
      slot.appendChild(p);
      return null;
    }

    function atualizarImagemFaca(facaInst, url) {
      if (!facaInst || typeof facaInst.mostrarImagem !== 'function') return;
      try { facaInst.mostrarImagem(url || null); } catch (e) { /* segue */ }
    }

    // ---------------------------------------------------------------- foco e anúncio do pré-flight
    function focarElemento(el, rolar) {
      if (!el || !el.isConnected) return;
      if (rolar && typeof el.scrollIntoView === 'function') {
        el.scrollIntoView({ block: 'nearest', behavior: prefereMenosMovimento() ? 'auto' : 'smooth' });
      }
      try { el.focus({ preventScroll: true }); } catch (e) { el.focus(); }
    }

    function focarTituloPreflight(peca) {
      var titulo = peca && peca.ui && peca.ui.preflightBox
        ? peca.ui.preflightBox.querySelector('[data-preflight-titulo]')
        : null;
      if (titulo) focarElemento(titulo, true);
    }

    function pontoFinal(texto) {
      var s = String(texto || '').trim();
      if (!s) return '';
      return /[.!?]$/.test(s) ? s : (s + '.');
    }

    function anuncioPreflight(peca) {
      var pf = peca.estado.preflight;
      var nome = peca.parteNome + ', ' + String(peca.faceNome || '').toLowerCase();
      if (!pf) return nome + ': aguardando arquivo.';
      var itens = Array.isArray(pf.itens) ? pf.itens : [];
      var itensErro = itens.filter(function (x) { return x.status === 'erro'; });
      var itensAviso = itens.filter(function (x) { return x.status === 'aviso'; });
      if (!pf.ok) {
        var qtdErro = itensErro.length || 1;
        var primeiroErro = itensErro[0] ? (' ' + pontoFinal(itensErro[0].texto)) : '';
        return nome + ': ' + qtdErro + (qtdErro === 1 ? ' item para corrigir.' : ' itens para corrigir.') + primeiroErro;
      }
      if (pecaEhPdf(peca)) {
        return nome + ': PDF recebido. ' + pontoFinal(TEXTO_PDF_CONFERENCIA) + ' Use o botão Enviar para conferência da equipe.';
      }
      if (itensAviso.length) {
        return nome + ': sem erros impeditivos, com ' + itensAviso.length +
          (itensAviso.length === 1 ? ' atenção. ' : ' atenções. ') +
          pontoFinal(itensAviso[0].texto) + ' Confira a prévia e marque o aceite da peça.';
      }
      return nome + ': sem erros impeditivos. Confira a prévia e marque o aceite da peça.';
    }

    // ---------------------------------------------------------------- renderização do pré-flight
    function htmlPreflight(peca) {
      if (peca.sessao.analisando) {
        return '<div class="arte-preflight__topo">' +
          '<h3 class="arte-preflight__titulo" tabindex="-1" data-preflight-titulo>Conferência do arquivo (pré-flight)</h3>' +
          '<span class="selo selo--info">Conferindo…</span>' +
          '</div>' +
          '<p class="arte-preflight__vazio">Medindo formato, proporção, resolução e tamanho do arquivo no navegador…</p>';
      }

      var pf = peca.estado.preflight;
      if (!pf) {
        return '<div class="arte-preflight__topo">' +
          '<h3 class="arte-preflight__titulo" tabindex="-1" data-preflight-titulo>Conferência do arquivo (pré-flight)</h3>' +
          '<span class="selo selo--neutro">Aguardando arquivo</span>' +
          '</div>' +
          '<p class="arte-preflight__vazio">Envie um arquivo PNG, JPG, SVG ou PDF acima para conferir formato, proporção, resolução e tamanho antes de aprovar.</p>';
      }

      var ehPdf = ehPdfPreflight(pf, peca.estado.arquivo_nome);
      var resumoSelo = pf.ok
        ? (ehPdf
          ? '<span class="selo selo--info">Conferência pela equipe</span>'
          : '<span class="selo selo--sucesso">Sem erros impeditivos</span>')
        : '<span class="selo selo--erro">' + (ehPdf ? 'Corrigir antes de enviar' : 'Corrigir antes de aprovar') + '</span>';

      var itens = Array.isArray(pf.itens) ? pf.itens : [];
      var listaHtml = itens.map(function (it) {
        var st = it.status === 'erro' ? 'erro' : (it.status === 'aviso' ? 'aviso' : 'ok');
        var rotStatus = st === 'erro' ? 'Corrigir' : (st === 'aviso' ? 'Atenção' : 'Aprovado');
        var nomeIco = st === 'erro' ? 'erro' : (st === 'aviso' ? 'aviso' : 'sucesso');
        return '<li class="arte-preflight__item arte-preflight__item--' + st + '">' +
          '<span class="arte-preflight__icone">' + ic(nomeIco) + '</span>' +
          '<span class="arte-preflight__conteudo">' +
          '<span class="arte-preflight__status">' + rotStatus + '</span>' +
          '<span class="arte-preflight__texto">' + esc(it.texto || '') + '</span>' +
          '</span>' +
          '</li>';
      }).join('');

      var detalhePx = (pf.larguraPx && pf.alturaPx)
        ? '<p class="pequeno suave">Dimensão lida: ' + esc(U().numero(pf.larguraPx)) + ' × ' + esc(U().numero(pf.alturaPx)) + ' px.</p>'
        : '';

      return '<div class="arte-preflight__topo">' +
        '<h3 class="arte-preflight__titulo" tabindex="-1" data-preflight-titulo>Conferência do arquivo (pré-flight)</h3>' +
        resumoSelo +
        '</div>' +
        '<ul class="arte-preflight__lista" aria-label="Resultado do pré-flight ' + esc(preposicaoPeca(peca.parteNome)) + '">' + listaHtml + '</ul>' +
        detalhePx;
    }

    // ---------------------------------------------------------------- sincronização de um bloco de peça
    function sincronizarPeca(peca) {
      var ui = peca.ui;
      if (!ui || !ui.art) return;

      var ativoAntes = D.activeElement;
      var focoNoBloco = !!(ativoAntes && ui.art.contains(ativoAntes));
      var focoNoPreflight = !!(ativoAntes && ui.preflightBox && ui.preflightBox.contains(ativoAntes));

      var st = resumoStatusPeca(peca);
      var aprovada = pecaAceita(peca);
      var emConferencia = pecaEmConferencia(peca);
      var comErro = peca.estado.caminho === 'arquivo' && peca.estado.preflight && !peca.estado.preflight.ok;

      ui.art.classList.toggle('arte-peca--aprovada', aprovada);
      ui.art.classList.toggle('arte-peca--conferencia', emConferencia);
      ui.art.classList.toggle('arte-peca--erro', !!comErro);

      ui.statusEl.className = 'selo arte-peca__status ' + st.selo;
      ui.statusEl.innerHTML = ic(st.icone) + '<span>' + esc(st.texto) + '</span>';

      var ehArquivo = peca.estado.caminho === 'arquivo';
      ui.painelArquivo.hidden = !ehArquivo;
      ui.painelDesigner.hidden = ehArquivo;

      // -- ramo arquivo pronto
      if (peca.estado.arquivo_nome) {
        ui.arquivoAtualEl.hidden = false;
        ui.arquivoAtualEl.innerHTML = ic('arquivo') + '<span>Arquivo atual: <strong>' + esc(peca.estado.arquivo_nome) + '</strong></span>';
      } else {
        ui.arquivoAtualEl.hidden = true;
        ui.arquivoAtualEl.innerHTML = '';
      }

      ui.preflightBox.innerHTML = htmlPreflight(peca);
      ui.preflightBox.setAttribute('aria-busy', peca.sessao.analisando ? 'true' : 'false');

      var ehPdf = pecaEhPdf(peca);
      var recarregadoSemImagem = !!(peca.estado.arquivo_nome && !peca.sessao.imagemArquivoUrl && !ehPdf);
      ui.avisoReloadArquivo.hidden = !recarregadoSemImagem;

      if (ehPdf) {
        ui.boxAceiteArquivo.hidden = true;
        ui.checkArquivo.disabled = true;
        ui.checkArquivo.checked = false;
        ui.boxPdfArquivo.hidden = false;

        var pdfOk = !!(peca.estado.preflight && peca.estado.preflight.ok && !peca.sessao.analisando);
        var pdfEnviado = pdfOk && !!peca.estado.em_conferencia;
        ui.boxPdfArquivo.classList.toggle('arte-pdf-conferencia--enviado', pdfEnviado);
        ui.pdfSelo.hidden = !pdfEnviado;
        ui.pdfTexto.textContent = TEXTO_PDF_CONFERENCIA;
        ui.acoesPdf.hidden = pdfEnviado;
        ui.btnConferenciaPdf.disabled = !pdfOk;

        if (!pdfOk) {
          ui.motivoPdfArquivo.textContent = peca.sessao.analisando
            ? 'Aguarde o fim da conferência do arquivo.'
            : 'Corrija os itens apontados no pré-flight e envie um novo arquivo para encaminhar à equipe.';
        } else if (pdfEnviado) {
          ui.motivoPdfArquivo.textContent = 'Peça encaminhada para conferência da equipe.';
        } else {
          ui.motivoPdfArquivo.textContent = 'Envie o PDF para a equipe conferir e preparar a prova digital desta peça.';
        }
        ui.motivoPdfArquivo.hidden = false;
      } else {
        ui.boxPdfArquivo.hidden = true;
        ui.boxAceiteArquivo.hidden = false;

        var podeAceitarArquivo = !!(peca.estado.preflight && peca.estado.preflight.ok && !peca.sessao.analisando);
        ui.checkArquivo.disabled = !podeAceitarArquivo;
        ui.checkArquivo.checked = podeAceitarArquivo && !!peca.estado.aceito_arquivo;
        ui.labelAceiteArquivo.classList.toggle('arte-aceite__escolha--bloqueado', !podeAceitarArquivo);
        ui.boxAceiteArquivo.classList.toggle('arte-aceite--liberado', podeAceitarArquivo && !ui.checkArquivo.checked);
        ui.boxAceiteArquivo.classList.toggle('arte-aceite--aprovado', podeAceitarArquivo && ui.checkArquivo.checked);

        if (!peca.estado.preflight) {
          ui.motivoAceiteArquivo.textContent = 'Envie um arquivo e aguarde o pré-flight para liberar a aprovação desta peça.';
          ui.motivoAceiteArquivo.hidden = false;
        } else if (!peca.estado.preflight.ok) {
          ui.motivoAceiteArquivo.textContent = 'Corrija os itens apontados no pré-flight e envie um novo arquivo para liberar a aprovação.';
          ui.motivoAceiteArquivo.hidden = false;
        } else if (ui.checkArquivo.checked) {
          ui.motivoAceiteArquivo.textContent = 'Peça aprovada para impressão.';
          ui.motivoAceiteArquivo.hidden = false;
        } else {
          ui.motivoAceiteArquivo.textContent = 'Pré-flight sem erros. Confira a faca e a prévia na caixa antes de marcar a aprovação.';
          ui.motivoAceiteArquivo.hidden = false;
        }
      }

      // -- ramo designer
      if (peca.estado.logo_nome) {
        ui.logoAtualEl.hidden = false;
        ui.logoAtualEl.innerHTML = ic('arquivo') + '<span>Logo selecionado: <strong>' + esc(peca.estado.logo_nome) + '</strong></span>';
      } else {
        ui.logoAtualEl.hidden = true;
        ui.logoAtualEl.innerHTML = '';
      }

      var ds = peca.estado.designer_status;
      ui.btnEnviarDesigner.textContent = ds === 'rascunho' ? 'Enviar para o designer' : 'Atualizar envio ao designer';

      if (ds === 'rascunho') {
        ui.designerStatusBloco.hidden = true;
        ui.designerProvaBloco.hidden = true;
      } else if (ds === 'com_designer') {
        ui.designerStatusBloco.hidden = false;
        ui.designerStatusBloco.classList.remove('arte-designer__status-bloco--prova');
        ui.designerStatusSelo.className = 'selo selo--info';
        ui.designerStatusSelo.textContent = 'Com o designer';
        ui.designerStatusTitulo.textContent = 'Solicitação recebida pelo designer';
        ui.designerStatusTexto.textContent = 'Nossa equipe monta a arte sobre a faca de ' + peca.parteNome +
          ' e envia a prova digital para você conferir. No protótipo, use o botão abaixo para ver o retorno.';
        ui.btnSimularProva.hidden = false;
        ui.designerProvaBloco.hidden = true;
      } else {
        ui.designerStatusBloco.hidden = false;
        ui.designerStatusBloco.classList.add('arte-designer__status-bloco--prova');
        ui.designerStatusSelo.className = 'selo selo--sucesso';
        ui.designerStatusSelo.textContent = 'Prova recebida';
        ui.designerStatusTitulo.textContent = 'Prova pronta para conferência';
        ui.designerStatusTexto.textContent = 'Confira abaixo como a arte ficou sobre a faca de ' + peca.parteNome +
          ' e marque a aprovação para liberar a produção.';
        ui.btnSimularProva.hidden = true;
        ui.designerProvaBloco.hidden = false;

        // garante que a faca e a caixa da prova existam (inclusive após reload da página)
        if (!peca.sessao.facaDesigner) {
          peca.sessao.facaDesigner = montarFacaNoSlot(ui.slotFacaDesigner, peca);
          var urlInicialProva = peca.sessao.logoUrl || gerarUrlProvaSimulada(pedido, peca);
          atualizarImagemFaca(peca.sessao.facaDesigner, urlInicialProva);
          montarCaixaNoSlot(ui.slotCaixaDesigner, peca.produtoCodigo, urlInicialProva);
        }
      }

      var podeAceitarDesigner = ds === 'prova_recebida';
      ui.checkDesigner.disabled = !podeAceitarDesigner;
      ui.checkDesigner.checked = podeAceitarDesigner && !!peca.estado.aceito_designer;
      ui.labelAceiteDesigner.classList.toggle('arte-aceite__escolha--bloqueado', !podeAceitarDesigner);
      ui.boxAceiteDesigner.classList.toggle('arte-aceite--liberado', podeAceitarDesigner && !ui.checkDesigner.checked);
      ui.boxAceiteDesigner.classList.toggle('arte-aceite--aprovado', podeAceitarDesigner && ui.checkDesigner.checked);
      ui.motivoAceiteDesigner.textContent = ui.checkDesigner.checked
        ? 'Prova aprovada para impressão.'
        : 'Confira a prova sobre a faca e marque a caixa acima para aprovar esta peça.';

      if (focoNoPreflight) {
        focarElemento(ui.preflightBox.querySelector('[data-preflight-titulo]'), false);
      } else if (focoNoBloco) {
        var ativoDepois = D.activeElement;
        var ocultoOuDesab = !ativoDepois || !ui.art.contains(ativoDepois) || ativoDepois.disabled ||
          !!(typeof ativoDepois.closest === 'function' && ativoDepois.closest('[hidden]'));
        if (ocultoOuDesab) {
          var alvoPreservado = ehArquivo
            ? ui.preflightBox.querySelector('[data-preflight-titulo]')
            : ui.art.querySelector('h2');
          if (alvoPreservado) {
            if (!alvoPreservado.hasAttribute('tabindex')) alvoPreservado.setAttribute('tabindex', '-1');
            focarElemento(alvoPreservado, false);
          }
        }
      }
    }

    // ---------------------------------------------------------------- conclusão do envio da arte
    function executarConcluir(origem) {
      var prog = contarProgresso();
      if (!prog.todasAprovadas) {
        var motivo = motivoIndisponivel(prog);
        C().anunciar(motivo);
        if (origem === 'drawer' && drawerRefs && drawerRefs.fechar) drawerRefs.fechar();
        var primeira = prog.pendentes[0];
        if (primeira && primeira.ui && primeira.ui.art) {
          var alvoFoco = primeira.estado.caminho === 'arquivo'
            ? (primeira.estado.preflight && primeira.estado.preflight.ok
              ? (pecaEhPdf(primeira) ? primeira.ui.btnConferenciaPdf : primeira.ui.checkArquivo)
              : primeira.ui.inputArquivo)
            : (primeira.estado.designer_status === 'prova_recebida'
              ? primeira.ui.checkDesigner
              : (primeira.estado.designer_status === 'com_designer' ? primeira.ui.btnSimularProva : primeira.ui.textareaBriefing));
          rolarEFocar(alvoFoco || primeira.ui.art);
        }
        return;
      }

      if (concluido) return;
      concluido = true;

      pecas.forEach(persistirPeca);
      var temEmConferencia = prog.emConferencia > 0;
      pedido.arte_status = temEmConferencia ? 'em_conferencia' : 'aprovada';
      pedido.arte_aprovada_em = new Date().toISOString();
      if (Car() && Car().salvarPedido) Car().salvarPedido(pedido);

      var dataProdTxt = datas.inicioProducao ? dataLongaSegura(datas.inicioProducao) : 'o próximo dia útil';
      var msgSucesso = temEmConferencia
        ? 'Envio da arte concluído. Nossa equipe confere o PDF e envia a prova digital antes de iniciar a produção.'
        : 'Arte aprovada. A produção começa em ' + dataProdTxt + '.';

      if (drawerRefs && drawerRefs.fechar) drawerRefs.fechar(true);

      retornoSlot.innerHTML = C().alerta(
        'sucesso',
        temEmConferencia ? 'Arte enviada para conferência' : 'Arte aprovada',
        esc(msgSucesso) + ' Voltando para o pedido ' + esc(pedido.numero) + '…',
        '<a class="botao botao--secundario botao--compacto" href="' + esc(hrefPedido) + '">Ir para o pedido ' + esc(pedido.numero) + ' agora</a>',
        'role="status"'
      );
      C().anunciar(msgSucesso);

      if (btnDesktop) {
        btnDesktop.setAttribute('aria-disabled', 'true');
        btnDesktop.setAttribute('aria-busy', 'true');
      }
      if (btnBarra) {
        btnBarra.setAttribute('aria-disabled', 'true');
        btnBarra.setAttribute('aria-busy', 'true');
      }

      rolarEFocar(retornoSlot.querySelector('a') || main.querySelector('h1'));

      timerRedirect = setTimeout(function () {
        timerRedirect = null;
        if (PG.Rotas && PG.Rotas.ir) PG.Rotas.ir('/pedido/' + encodeURIComponent(pedido.numero));
      }, 1300);
    }

    // ---------------------------------------------------------------- resumo lateral, barra fixa e progresso
    function htmlListaResumo() {
      return pecas.map(function (p) {
        var st = resumoStatusPeca(p);
        return '<li class="arte-resumo__item">' +
          '<a class="arte-resumo__link" href="#' + esc(p.idDom) + '" data-ir-peca="' + esc(p.idDom) + '">' +
          '<span class="arte-resumo__peca">' +
          '<span class="arte-resumo__peca-nome">' + esc(tituloCompletoPeca(p)) + '</span>' +
          '<span class="arte-resumo__peca-prod">' + esc(p.produtoNome) + '</span>' +
          '</span>' +
          '<span class="selo ' + esc(st.selo) + '">' + esc(st.texto) + '</span>' +
          '</a>' +
          '</li>';
      }).join('');
    }

    function ligarLinksPecas(raiz) {
      if (!raiz || raiz.__ligadoLinks) return;
      raiz.__ligadoLinks = true;
      raiz.addEventListener('click', function (ev) {
        var a = ev.target.closest('[data-ir-peca]');
        if (!a) return;
        ev.preventDefault();
        var alvoId = a.getAttribute('data-ir-peca');
        if (drawerRefs && drawerRefs.fechar) drawerRefs.fechar(true);
        var el = D.getElementById(alvoId);
        if (el) {
          var h = el.querySelector('h2');
          if (h) { h.setAttribute('tabindex', '-1'); rolarEFocar(h); }
          else rolarEFocar(el);
        }
      });
    }

    function garantirBarraFixa() {
      if (barra || !pecas.length) return;
      D.body.classList.add('com-barra-fixa');

      btnBarra = D.createElement('button');
      btnBarra.type = 'button';
      btnBarra.className = 'botao botao--primario';
      btnBarra.textContent = 'Concluir envio da arte';
      btnBarra.setAttribute('data-concluir-arte', 'barra');
      btnBarra.addEventListener('click', function () { executarConcluir('barra'); });

      barra = C().barraFixa({
        dentro: main,
        rotulo: 'Progresso da arte do pedido ' + pedido.numero,
        tituloResumo: 'Peças do pedido ' + pedido.numero,
        detalhes: function () {
          var prog = contarProgresso();
          var motivo = motivoIndisponivel(prog);
          var wrap = D.createElement('div');
          wrap.className = 'arte-drawer__corpo';
          wrap.innerHTML =
            '<p class="arte-resumo__contagem">' + esc(textoProgresso(prog)) + '</p>' +
            '<progress class="arte-progresso__barra' + (prog.todasAprovadas ? ' arte-progresso__barra--completa' : '') + '" value="' + prog.aprovadas + '" max="' + Math.max(1, prog.total) + '" aria-hidden="true"></progress>' +
            '<ul class="arte-resumo__lista">' + htmlListaResumo() + '</ul>' +
            (motivo ? '<p class="arte-resumo__motivo" id="arte-drawer-motivo">' + esc(motivo) + '</p>' : '');
          ligarLinksPecas(wrap);
          drawerRefs = drawerRefs || {};
          drawerRefs.corpo = wrap;
          return wrap;
        },
        rodapeResumo: function () {
          var prog = contarProgresso();
          var wrap = D.createElement('div');
          wrap.className = 'arte-drawer__rodape';
          var btn = D.createElement('button');
          btn.type = 'button';
          btn.className = 'botao botao--secundario botao--bloco';
          btn.textContent = 'Concluir envio da arte';
          if (!prog.todasAprovadas) {
            btn.setAttribute('aria-disabled', 'true');
            btn.setAttribute('aria-describedby', 'arte-drawer-motivo');
          }
          btn.addEventListener('click', function () { executarConcluir('drawer'); });
          wrap.appendChild(btn);
          return wrap;
        },
        aoAbrirResumo: function (raiz) {
          drawerRefs = drawerRefs || {};
          drawerRefs.fechar = raiz.__fechar;
        },
        aoFecharResumo: function () {
          drawerRefs = null;
        }
      });

      barra.montar(main);
    }

    function sincronizarProgresso() {
      var prog = contarProgresso();
      var txt = textoProgresso(prog);
      var motivo = motivoIndisponivel(prog);
      var maxVal = Math.max(1, prog.total);

      // mobile topo
      contagemMovelEl.textContent = txt;
      barraMovelEl.value = prog.aprovadas;
      barraMovelEl.max = maxVal;
      barraMovelEl.classList.toggle('arte-progresso__barra--completa', prog.todasAprovadas);
      motivoMovelEl.textContent = motivo || 'Todas as peças prontas. Você já pode concluir o envio da arte.';

      // desktop coluna sticky
      contagemDesktopEl.textContent = txt;
      barraDesktopEl.value = prog.aprovadas;
      barraDesktopEl.max = maxVal;
      barraDesktopEl.classList.toggle('arte-progresso__barra--completa', prog.todasAprovadas);
      listaResumoEl.innerHTML = htmlListaResumo();

      if (motivo) {
        motivoDesktopEl.textContent = motivo;
        motivoDesktopEl.hidden = false;
        btnDesktop.setAttribute('aria-disabled', 'true');
        btnDesktop.setAttribute('aria-describedby', 'arte-motivo-desktop');
      } else {
        motivoDesktopEl.textContent = '';
        motivoDesktopEl.hidden = true;
        btnDesktop.removeAttribute('aria-disabled');
        btnDesktop.removeAttribute('aria-describedby');
      }

      if (barra && btnBarra) {
        if (motivo) {
          btnBarra.setAttribute('aria-disabled', 'true');
        } else {
          btnBarra.removeAttribute('aria-disabled');
        }
        barra.atualizar({
          total: txt,
          info: motivo || 'Todas as peças prontas. Pronto para concluir.',
          acao: btnBarra
        });
      }
    }

    // ---------------------------------------------------------------- criação do bloco de cada peça
    function criarBlocoPeca(peca) {
      var art = D.createElement('article');
      art.className = 'arte-peca';
      art.id = peca.idDom;
      art.setAttribute('data-arte-chave', peca.chave);
      art.setAttribute('aria-labelledby', peca.idDom + '-titulo');

      var qtdTxt = peca.quantidade > 0
        ? U().numero(peca.quantidade) + (peca.quantidade === 1 ? ' unidade' : ' unidades')
        : '';
      var contextoTxt = [peca.produtoNome, qtdTxt].filter(Boolean).join(' · ');
      var prep = preposicaoPeca(peca.parteNome);

      var idFileArquivo = peca.idDom + '-arquivo';
      var idAjudaArquivo = peca.idDom + '-arquivo-ajuda';
      var idAceiteArquivo = peca.idDom + '-aceite-arquivo';
      var idBriefing = peca.idDom + '-briefing';
      var idBriefingAjuda = peca.idDom + '-briefing-ajuda';
      var idBriefingErro = peca.idDom + '-briefing-erro';
      var idFileLogo = peca.idDom + '-logo';
      var idAceiteDesigner = peca.idDom + '-aceite-designer';

      var seloRevisaoHtml = peca.servicos.temRevisao
        ? '<div class="arte-revisao">' + ic('sucesso') + '<span>' + esc(SELO_REVISAO) + '</span></div>'
        : '';

      var textoInfoDesigner = '';
      if (peca.servicos.temDesigner) {
        textoInfoDesigner = 'Criação da arte por designer já contratada neste pedido. Envie as instruções e o seu logo para montarmos a prova de ' + peca.parteNome + '.';
      } else if (peca.servicos.ofertaDesigner) {
        textoInfoDesigner = 'Serviço opcional de criação da arte por designer (' + U().moeda(Number(peca.servicos.ofertaDesigner.preco)) +
          ', soma ' + U().numero(peca.servicos.ofertaDesigner.prazo_dias) + ' dias úteis). Envie o briefing e o logo para receber a prova de ' + peca.parteNome + '.';
      } else {
        textoInfoDesigner = 'Envie um briefing e o seu logo para que um designer monte a prova de ' + peca.parteNome + ' sobre a faca.';
      }

      art.innerHTML =
        '<header class="arte-peca__cabeca">' +
        ' <div class="arte-peca__topo">' +
        '  <div class="arte-peca__identidade">' +
        '   <span class="arte-peca__indice" aria-hidden="true">' + esc(pad2(peca.indice)) + '</span>' +
        '   <div class="arte-peca__titulos">' +
        '    <h2 class="arte-peca__nome" id="' + esc(peca.idDom) + '-titulo">' + esc(tituloCompletoPeca(peca)) + '</h2>' +
        '    <p class="arte-peca__contexto">' + esc(contextoTxt) + '</p>' +
        '   </div>' +
        '  </div>' +
        '  <span class="selo arte-peca__status" data-status-peca></span>' +
        ' </div>' +
        ' <p class="arte-peca__medidas">' +
        '  <span class="arte-peca__medidas-principal">' + esc(textoMedidasPrincipal(peca.superficie)) + '</span>' +
        '  <span class="arte-peca__medidas-extra">' + esc(textoMedidasExtra(peca.superficie)) + '</span>' +
        ' </p>' +
        '</header>' +
        '<div class="arte-peca__corpo">' +
        ' <div class="arte-peca__caminho" data-slot-caminho></div>' +

        // ---- Ramo 1: Arquivo pronto
        ' <div class="arte-ramo" data-ramo-arquivo>' +
        seloRevisaoHtml +
        '  <div class="arte-upload">' +
        '   <label class="arte-upload__rotulo" for="' + esc(idFileArquivo) + '">Arquivo ' + esc(prep) + ' (' + esc(peca.produtoNome) + ')</label>' +
        '   <input class="arte-upload__input" id="' + esc(idFileArquivo) + '" type="file" accept="' + esc(ACCEPT_ARQUIVO) + '" aria-describedby="' + esc(idAjudaArquivo) + '" data-input-arquivo>' +
        '   <p class="campo__ajuda" id="' + esc(idAjudaArquivo) + '">Formatos aceitos: PNG, JPG, SVG e PDF (até 50 MB). A conferência acontece no seu navegador.</p>' +
        '   <p class="arte-upload__arquivo-atual" data-arquivo-atual hidden></p>' +
        '  </div>' +
        '  <div class="arte-preflight" data-preflight></div>' +
        '  <div class="arte-previas">' +
        '   <div class="arte-previas__painel">' +
        '    <div class="arte-previas__cabeca">' +
        '     <h3 class="arte-previas__titulo">Prévia sobre a faca</h3>' +
        '     <p class="arte-previas__medida">' + esc(textoMedidasPrincipal(peca.superficie)) + '</p>' +
        '    </div>' +
        '    <div class="arte-previas__slot" data-slot-faca-arquivo></div>' +
        '    <p class="arte-previas__aviso-reload" data-aviso-reload-arquivo hidden>A imagem enviada antes de recarregar não fica salva no navegador. O resultado do pré-flight foi mantido; reenvie o arquivo se quiser rever a prévia.</p>' +
        '   </div>' +
        '   <div class="arte-previas__painel">' +
        '    <div class="arte-previas__cabeca">' +
        '     <h3 class="arte-previas__titulo">Prévia na caixa</h3>' +
        '     <p class="arte-previas__medida">' + esc(peca.parteNome) + '</p>' +
        '    </div>' +
        '    <div class="arte-previas__slot" data-slot-caixa-arquivo></div>' +
        '   </div>' +
        '  </div>' +
        '  <div class="arte-aceite" data-box-aceite-arquivo>' +
        '   <label class="escolha arte-aceite__escolha" for="' + esc(idAceiteArquivo) + '" data-label-aceite-arquivo>' +
        '    <input type="checkbox" id="' + esc(idAceiteArquivo) + '" data-check-arquivo disabled>' +
        '    <span class="escolha__texto"><span class="arte-aceite__rotulo">' + esc(TERMO_ACEITE) + '</span>' +
        '    <small>Peça: ' + esc(tituloCompletoPeca(peca)) + ' (' + esc(peca.produtoNome) + ')</small></span>' +
        '   </label>' +
        '   <p class="arte-aceite__motivo" data-motivo-aceite-arquivo></p>' +
        '  </div>' +
        '  <div class="arte-pdf-conferencia" data-box-pdf-arquivo hidden>' +
        '   <div class="arte-pdf-conferencia__cabeca">' +
        '    <span class="selo selo--info" data-pdf-selo hidden>Em conferência</span>' +
        '    <p class="arte-pdf-conferencia__texto" tabindex="-1" data-pdf-texto>' + esc(TEXTO_PDF_CONFERENCIA) + '</p>' +
        '   </div>' +
        '   <div class="arte-pdf-conferencia__acoes" data-acoes-pdf>' +
        '    <button type="button" class="botao botao--secundario" data-btn-conferencia-pdf>Enviar para conferência da equipe</button>' +
        '   </div>' +
        '   <p class="arte-aceite__motivo" data-motivo-pdf-arquivo></p>' +
        '  </div>' +
        ' </div>' +

        // ---- Ramo 2: Criação por designer
        ' <div class="arte-ramo" data-ramo-designer hidden>' +
        '  <p class="arte-designer__info">' + esc(textoInfoDesigner) + '</p>' +
        '  <div class="campo" data-campo-briefing>' +
        '   <label class="campo__rotulo" for="' + esc(idBriefing) + '">Briefing ' + esc(prep) + ' (' + esc(peca.produtoNome) + ')</label>' +
        '   <textarea class="entrada arte-designer__textarea" id="' + esc(idBriefing) + '" rows="4" aria-describedby="' + esc(idBriefingAjuda) + '" placeholder="Ex.: Logo centralizado na tampa, cor azul-marinho, Instagram @suamarca na lateral." data-textarea-briefing>' + esc(peca.estado.briefing) + '</textarea>' +
        '   <p class="campo__ajuda" id="' + esc(idBriefingAjuda) + '">Informe textos, cores da marca e onde prefere o logo nesta peça.</p>' +
        '   <p class="campo__erro" id="' + esc(idBriefingErro) + '">' + ic('erro') + '<span></span></p>' +
        '  </div>' +
        '  <div class="arte-upload">' +
        '   <label class="arte-upload__rotulo" for="' + esc(idFileLogo) + '">Logo ' + esc(prep) + ' (' + esc(peca.produtoNome) + ')</label>' +
        '   <input class="arte-upload__input" id="' + esc(idFileLogo) + '" type="file" accept="' + esc(ACCEPT_ARQUIVO) + '" data-input-logo>' +
        '   <p class="campo__ajuda">Envie seu logo em PNG, SVG, JPG ou PDF.</p>' +
        '   <p class="arte-upload__arquivo-atual" data-logo-atual hidden></p>' +
        '  </div>' +
        '  <div class="arte-designer__acoes">' +
        '   <button type="button" class="botao botao--secundario" data-btn-enviar-designer>Enviar para o designer</button>' +
        '  </div>' +
        '  <div class="arte-designer__status-bloco" data-designer-status-bloco hidden>' +
        '   <div class="arte-designer__status-linha">' +
        '    <span class="selo selo--info" data-designer-status-selo>Com o designer</span>' +
        '    <p class="arte-designer__status-titulo" data-designer-status-titulo></p>' +
        '   </div>' +
        '   <p class="arte-designer__status-texto" data-designer-status-texto></p>' +
        '   <div class="arte-designer__acoes">' +
        '    <button type="button" class="botao botao--secundario" data-btn-simular-prova>Simular retorno da prova</button>' +
        '   </div>' +
        '  </div>' +
        '  <div class="arte-designer__prova" data-designer-prova hidden>' +
        '   <div class="arte-previas">' +
        '    <div class="arte-previas__painel">' +
        '     <div class="arte-previas__cabeca">' +
        '      <h3 class="arte-previas__titulo">Prova digital sobre a faca</h3>' +
        '      <p class="arte-previas__medida">' + esc(textoMedidasPrincipal(peca.superficie)) + '</p>' +
        '     </div>' +
        '     <div class="arte-previas__slot" data-slot-faca-designer></div>' +
        '    </div>' +
        '    <div class="arte-previas__painel">' +
        '     <div class="arte-previas__cabeca">' +
        '      <h3 class="arte-previas__titulo">Prévia na caixa</h3>' +
        '      <p class="arte-previas__medida">' + esc(peca.parteNome) + '</p>' +
        '     </div>' +
        '     <div class="arte-previas__slot" data-slot-caixa-designer></div>' +
        '    </div>' +
        '   </div>' +
        '   <div class="arte-aceite" data-box-aceite-designer>' +
        '    <label class="escolha arte-aceite__escolha" for="' + esc(idAceiteDesigner) + '" data-label-aceite-designer>' +
        '     <input type="checkbox" id="' + esc(idAceiteDesigner) + '" data-check-designer disabled>' +
        '     <span class="escolha__texto"><span class="arte-aceite__rotulo">' + esc(TERMO_ACEITE) + '</span>' +
        '     <small>Peça: ' + esc(tituloCompletoPeca(peca)) + ' (' + esc(peca.produtoNome) + ')</small></span>' +
        '    </label>' +
        '    <p class="arte-aceite__motivo" data-motivo-aceite-designer></p>' +
        '   </div>' +
        '  </div>' +
        ' </div>' +
        '</div>';

      peca.ui = {
        art: art,
        statusEl: art.querySelector('[data-status-peca]'),
        painelArquivo: art.querySelector('[data-ramo-arquivo]'),
        painelDesigner: art.querySelector('[data-ramo-designer]'),
        inputArquivo: art.querySelector('[data-input-arquivo]'),
        arquivoAtualEl: art.querySelector('[data-arquivo-atual]'),
        preflightBox: art.querySelector('[data-preflight]'),
        slotFacaArquivo: art.querySelector('[data-slot-faca-arquivo]'),
        slotCaixaArquivo: art.querySelector('[data-slot-caixa-arquivo]'),
        avisoReloadArquivo: art.querySelector('[data-aviso-reload-arquivo]'),
        boxAceiteArquivo: art.querySelector('[data-box-aceite-arquivo]'),
        labelAceiteArquivo: art.querySelector('[data-label-aceite-arquivo]'),
        checkArquivo: art.querySelector('[data-check-arquivo]'),
        motivoAceiteArquivo: art.querySelector('[data-motivo-aceite-arquivo]'),
        boxPdfArquivo: art.querySelector('[data-box-pdf-arquivo]'),
        pdfSelo: art.querySelector('[data-pdf-selo]'),
        pdfTexto: art.querySelector('[data-pdf-texto]'),
        acoesPdf: art.querySelector('[data-acoes-pdf]'),
        btnConferenciaPdf: art.querySelector('[data-btn-conferencia-pdf]'),
        motivoPdfArquivo: art.querySelector('[data-motivo-pdf-arquivo]'),
        campoBriefing: art.querySelector('[data-campo-briefing]'),
        textareaBriefing: art.querySelector('[data-textarea-briefing]'),
        erroBriefingSpan: art.querySelector('#' + idBriefingErro + ' span'),
        inputLogo: art.querySelector('[data-input-logo]'),
        logoAtualEl: art.querySelector('[data-logo-atual]'),
        btnEnviarDesigner: art.querySelector('[data-btn-enviar-designer]'),
        designerStatusBloco: art.querySelector('[data-designer-status-bloco]'),
        designerStatusSelo: art.querySelector('[data-designer-status-selo]'),
        designerStatusTitulo: art.querySelector('[data-designer-status-titulo]'),
        designerStatusTexto: art.querySelector('[data-designer-status-texto]'),
        btnSimularProva: art.querySelector('[data-btn-simular-prova]'),
        designerProvaBloco: art.querySelector('[data-designer-prova]'),
        slotFacaDesigner: art.querySelector('[data-slot-faca-designer]'),
        slotCaixaDesigner: art.querySelector('[data-slot-caixa-designer]'),
        boxAceiteDesigner: art.querySelector('[data-box-aceite-designer]'),
        labelAceiteDesigner: art.querySelector('[data-label-aceite-designer]'),
        checkDesigner: art.querySelector('[data-check-designer]'),
        motivoAceiteDesigner: art.querySelector('[data-motivo-aceite-designer]')
      };

      // ---- Seletor de caminho em radiogroup (PG.Componentes.grupoOpcoes)
      var opDesigner = {
        valor: 'designer',
        nome: 'Criação por designer',
        detalhe: peca.servicos.temDesigner
          ? 'Envie o logo e as instruções; o designer monta a prova sobre a faca.'
          : 'Envie o logo e o briefing; um designer monta a arte desta peça.',
        selos: peca.servicos.temDesigner ? [{ texto: 'Contratado', tipo: 'info' }] : []
      };
      if (!peca.servicos.temDesigner && peca.servicos.ofertaDesigner) {
        opDesigner.preco = U().moeda(Number(peca.servicos.ofertaDesigner.preco)) +
          ' · +' + U().numero(peca.servicos.ofertaDesigner.prazo_dias) + ' dias úteis';
      }

      var grupoCaminho = C().grupoOpcoes({
        id: peca.idDom + '-caminho',
        legenda: 'Como você quer enviar a arte ' + prep + '?',
        valor: peca.estado.caminho,
        opcoes: [
          {
            valor: 'arquivo',
            nome: 'Arquivo pronto',
            detalhe: 'Envie PNG, JPG, SVG ou PDF já montado para esta peça.'
          },
          opDesigner
        ],
        aoEscolher: function (valor) {
          peca.estado.caminho = valor;
          sincronizarPeca(peca);
          persistirPeca(peca);
          sincronizarProgresso();
          C().anunciar(tituloCompletoPeca(peca) + ': caminho alterado para ' + (valor === 'arquivo' ? 'Arquivo pronto' : 'Criação por designer') + '.');
        }
      });
      art.querySelector('[data-slot-caminho]').appendChild(grupoCaminho);

      // ---- Prévias iniciais do ramo Arquivo pronto (reserva espaço: zero CLS)
      peca.sessao.facaArquivo = montarFacaNoSlot(peca.ui.slotFacaArquivo, peca);
      montarCaixaNoSlot(peca.ui.slotCaixaArquivo, peca.produtoCodigo, null);

      // ---- Eventos: ramo Arquivo pronto
      peca.ui.inputArquivo.addEventListener('change', function () {
        var file = peca.ui.inputArquivo.files && peca.ui.inputArquivo.files[0];
        if (!file) return;

        peca.sessao.seqAnalise = (peca.sessao.seqAnalise || 0) + 1;
        var seq = peca.sessao.seqAnalise;
        peca.sessao.analisando = true;
        peca.estado.arquivo_nome = file.name;
        peca.estado.aceito_arquivo = false;
        peca.estado.em_conferencia = false;
        sincronizarPeca(peca);
        sincronizarProgresso();

        var timerAnuncio = setTimeout(function () {
          if (peca.sessao.analisando && seq === peca.sessao.seqAnalise && peca.ui.art.isConnected) {
            C().anunciar('Conferindo arquivo ' + file.name + ' para ' + tituloCompletoPeca(peca) + '.');
          }
        }, 250);

        if (!Previa() || typeof Previa().analisar !== 'function') {
          clearTimeout(timerAnuncio);
          peca.sessao.analisando = false;
          peca.estado.preflight = {
            ok: false,
            itens: [{ status: 'erro', texto: 'Módulo de conferência de arte indisponível neste momento.' }],
            larguraPx: null,
            alturaPx: null,
            tipo: file.type || ''
          };
          sincronizarPeca(peca);
          persistirPeca(peca);
          sincronizarProgresso();
          focarTituloPreflight(peca);
          C().anunciar(anuncioPreflight(peca));
          return;
        }

        try {
          Previa().analisar(file, peca.superficie, function (res) {
            clearTimeout(timerAnuncio);
            if (seq !== peca.sessao.seqAnalise || !peca.ui.art.isConnected) {
              if (res && res.imagemUrl) revogarUrl(res.imagemUrl);
              return;
            }
            res = res || { ok: false, itens: [] };
            var urlAntiga = peca.sessao.imagemArquivoUrl;
            peca.sessao.analisando = false;
            peca.sessao.imagemArquivoUrl = res.imagemUrl ? registrarUrl(res.imagemUrl) : null;
            peca.estado.preflight = {
              ok: !!res.ok,
              itens: Array.isArray(res.itens) ? res.itens.map(function (x) {
                return { status: x.status, texto: x.texto };
              }) : [],
              larguraPx: res.larguraPx || null,
              alturaPx: res.alturaPx || null,
              tipo: res.tipo || file.type || ''
            };
            peca.estado.aceito_arquivo = false;
            peca.estado.em_conferencia = false;

            atualizarImagemFaca(peca.sessao.facaArquivo, peca.sessao.imagemArquivoUrl);
            montarCaixaNoSlot(peca.ui.slotCaixaArquivo, peca.produtoCodigo, peca.sessao.imagemArquivoUrl);
            if (urlAntiga && urlAntiga !== peca.sessao.imagemArquivoUrl) revogarUrl(urlAntiga);

            sincronizarPeca(peca);
            persistirPeca(peca);
            sincronizarProgresso();
            focarTituloPreflight(peca);
            C().anunciar(anuncioPreflight(peca));
          });
        } catch (err) {
          clearTimeout(timerAnuncio);
          peca.sessao.analisando = false;
          peca.estado.preflight = {
            ok: false,
            itens: [{ status: 'erro', texto: 'Não foi possível ler este arquivo. Envie um PNG, JPG, SVG ou PDF válido.' }],
            larguraPx: null,
            alturaPx: null,
            tipo: file.type || ''
          };
          sincronizarPeca(peca);
          persistirPeca(peca);
          sincronizarProgresso();
          focarTituloPreflight(peca);
          C().anunciar(anuncioPreflight(peca));
        }
      });

      peca.ui.checkArquivo.addEventListener('change', function () {
        if (peca.ui.checkArquivo.disabled) return;
        peca.estado.aceito_arquivo = !!peca.ui.checkArquivo.checked;
        sincronizarPeca(peca);
        persistirPeca(peca);
        sincronizarProgresso();
        var prog = contarProgresso();
        C().anunciar(
          tituloCompletoPeca(peca) + (peca.estado.aceito_arquivo ? ' aprovada. ' : ' desmarcada. ') +
          textoProgresso(prog) + '.'
        );
      });

      peca.ui.btnConferenciaPdf.addEventListener('click', function () {
        if (peca.ui.btnConferenciaPdf.disabled || !peca.estado.preflight || !peca.estado.preflight.ok || !pecaEhPdf(peca)) return;
        peca.estado.em_conferencia = true;
        peca.estado.aceito_arquivo = false;
        sincronizarPeca(peca);
        persistirPeca(peca);
        sincronizarProgresso();
        var prog = contarProgresso();
        C().anunciar(
          tituloCompletoPeca(peca) + ': em conferência pela equipe. ' +
          textoProgresso(prog) + '.'
        );
        focarElemento(peca.ui.pdfTexto, false);
      });

      // ---- Eventos: ramo Criação por designer
      function erroBriefing(msg) {
        peca.ui.campoBriefing.classList.toggle('campo--erro', !!msg);
        peca.ui.textareaBriefing.setAttribute('aria-invalid', msg ? 'true' : 'false');
        peca.ui.textareaBriefing.setAttribute('aria-describedby', idBriefingAjuda + (msg ? ' ' + idBriefingErro : ''));
        peca.ui.erroBriefingSpan.textContent = msg || '';
      }

      peca.ui.textareaBriefing.addEventListener('input', function () {
        peca.estado.briefing = peca.ui.textareaBriefing.value;
        if (peca.estado.briefing.trim()) erroBriefing('');
        persistirPeca(peca);
      });

      peca.ui.inputLogo.addEventListener('change', function () {
        var file = peca.ui.inputLogo.files && peca.ui.inputLogo.files[0];
        if (!file) return;

        var urlAntiga = peca.sessao.logoUrl;
        peca.estado.logo_nome = file.name;
        erroBriefing('');

        var ehImagem = /^image\/(png|jpe?g|svg\+xml)$/i.test(file.type) || /\.(png|jpe?g|svg)$/i.test(file.name);
        if (ehImagem && window.URL && typeof URL.createObjectURL === 'function') {
          peca.sessao.logoUrl = registrarUrl(URL.createObjectURL(file));
        } else {
          peca.sessao.logoUrl = null;
        }
        if (urlAntiga && urlAntiga !== peca.sessao.logoUrl) revogarUrl(urlAntiga);

        if (peca.estado.designer_status === 'prova_recebida' && peca.sessao.facaDesigner) {
          var novaUrl = peca.sessao.logoUrl || gerarUrlProvaSimulada(pedido, peca);
          atualizarImagemFaca(peca.sessao.facaDesigner, novaUrl);
          montarCaixaNoSlot(peca.ui.slotCaixaDesigner, peca.produtoCodigo, novaUrl);
        }

        sincronizarPeca(peca);
        persistirPeca(peca);
        C().anunciar('Logo ' + file.name + ' anexado para ' + tituloCompletoPeca(peca) + '.');
      });

      peca.ui.btnEnviarDesigner.addEventListener('click', function () {
        var temBriefing = peca.estado.briefing.trim().length > 0;
        var temLogo = peca.estado.logo_nome.length > 0;
        if (!temBriefing && !temLogo) {
          var msg = 'Escreva as instruções do briefing ou envie um logo antes de encaminhar para o designer.';
          erroBriefing(msg);
          C().anunciar(msg);
          peca.ui.textareaBriefing.focus();
          return;
        }
        erroBriefing('');
        peca.estado.designer_status = 'com_designer';
        peca.estado.aceito_designer = false;
        peca.sessao.facaDesigner = null;
        sincronizarPeca(peca);
        persistirPeca(peca);
        sincronizarProgresso();
        C().anunciar(tituloCompletoPeca(peca) + ': enviado para o designer. Status: Com o designer.');
      });

      peca.ui.btnSimularProva.addEventListener('click', function () {
        peca.estado.designer_status = 'prova_recebida';
        peca.estado.aceito_designer = false;
        peca.sessao.facaDesigner = montarFacaNoSlot(peca.ui.slotFacaDesigner, peca);
        var urlProva = peca.sessao.logoUrl || gerarUrlProvaSimulada(pedido, peca);
        atualizarImagemFaca(peca.sessao.facaDesigner, urlProva);
        montarCaixaNoSlot(peca.ui.slotCaixaDesigner, peca.produtoCodigo, urlProva);

        sincronizarPeca(peca);
        persistirPeca(peca);
        sincronizarProgresso();
        C().anunciar('Prova digital ' + prep + ' recebida. Confira a prévia sobre a faca e aprove a peça.');
        rolarEFocar(peca.ui.checkDesigner);
      });

      peca.ui.checkDesigner.addEventListener('change', function () {
        if (peca.ui.checkDesigner.disabled) return;
        peca.estado.aceito_designer = !!peca.ui.checkDesigner.checked;
        sincronizarPeca(peca);
        persistirPeca(peca);
        sincronizarProgresso();
        var prog = contarProgresso();
        C().anunciar(
          tituloCompletoPeca(peca) + (peca.estado.aceito_designer ? ' aprovada. ' : ' desmarcada. ') +
          textoProgresso(prog) + '.'
        );
      });

      sincronizarPeca(peca);
      return art;
    }

    // ---------------------------------------------------------------- estrutura principal da tela
    main.innerHTML =
      '<div class="container arte">' +
      ' <nav class="migalhas" aria-label="Você está em">' +
      '  <ol>' +
      '   <li><a href="#/">Início</a></li>' +
      '   <li><a href="' + esc(hrefPedido) + '">Pedido ' + esc(pedido.numero) + '</a></li>' +
      '   <li><span aria-current="page">Arte</span></li>' +
      '  </ol>' +
      ' </nav>' +
      ' <header class="arte__topo">' +
      '  <div class="arte__topo-linha">' +
      '   <div class="arte__topo-texto">' +
      '    <h1 class="titulo-1 arte__titulo">Arte do pedido ' + esc(pedido.numero) + '</h1>' +
      '   </div>' +
      '   <a class="botao botao--texto arte__topo-voltar" href="' + esc(hrefPedido) + '">' + ic('seta-esq') + ' Voltar ao pedido</a>' +
      '  </div>' +
      '  <p class="arte__prazo">' + ic('calendario') + '<span>' + esc(frasePrazo(datas)) + '</span></p>' +
      ' </header>' +
      ' <div class="arte__retorno" data-retorno-geral></div>' +
      ' <section class="arte__progresso-movel" aria-label="Progresso de aprovação">' +
      '  <div class="arte__progresso-topo">' +
      '   <p class="arte__progresso-contagem" data-contagem-movel></p>' +
      '  </div>' +
      '  <progress class="arte-progresso__barra" value="0" max="1" aria-hidden="true" data-barra-movel></progress>' +
      '  <p class="arte__progresso-motivo" data-motivo-movel></p>' +
      ' </section>' +
      ' <div class="arte__grade">' +
      '  <div class="arte__coluna-pecas" data-lista-pecas></div>' +
      '  <aside class="arte__coluna-resumo" aria-labelledby="arte-resumo-titulo">' +
      '   <div class="arte-resumo">' +
      '    <div class="arte-resumo__cabeca">' +
      '     <h2 class="titulo-3 arte-resumo__titulo" id="arte-resumo-titulo">Progresso da arte</h2>' +
      '     <p class="arte-resumo__contagem" data-contagem-desktop></p>' +
      '     <progress class="arte-progresso__barra" value="0" max="1" aria-hidden="true" data-barra-desktop></progress>' +
      '    </div>' +
      '    <ul class="arte-resumo__lista" data-lista-resumo></ul>' +
      '    <p class="arte-resumo__motivo" id="arte-motivo-desktop" data-motivo-desktop></p>' +
      '    <div class="arte-resumo__acoes">' +
      '     <button type="button" class="botao botao--primario botao--bloco" data-concluir-arte="desktop">Concluir envio da arte</button>' +
      '     <p class="pequeno arte-resumo__nota">O prazo de produção começa a contar depois da aprovação de todas as peças.</p>' +
      '    </div>' +
      '   </div>' +
      '  </aside>' +
      ' </div>' +
      '</div>';

    var retornoSlot = main.querySelector('[data-retorno-geral]');
    var listaPecasEl = main.querySelector('[data-lista-pecas]');
    var contagemMovelEl = main.querySelector('[data-contagem-movel]');
    var barraMovelEl = main.querySelector('[data-barra-movel]');
    var motivoMovelEl = main.querySelector('[data-motivo-movel]');
    var contagemDesktopEl = main.querySelector('[data-contagem-desktop]');
    var barraDesktopEl = main.querySelector('[data-barra-desktop]');
    var listaResumoEl = main.querySelector('[data-lista-resumo]');
    var motivoDesktopEl = main.querySelector('[data-motivo-desktop]');
    var btnDesktop = main.querySelector('[data-concluir-arte="desktop"]');

    btnDesktop.addEventListener('click', function () { executarConcluir('desktop'); });
    ligarLinksPecas(listaResumoEl);

    if (!pecas.length) {
      D.body.classList.remove('com-barra-fixa');
      listaPecasEl.innerHTML =
        '<div class="vazio vazio--pequeno">' +
        C().caixaPG('pg-caixa--pequena') +
        '<h2 class="vazio__titulo">Nenhuma peça com área de impressão neste pedido</h2>' +
        '<p class="suave">Volte ao resumo do pedido ou confira o catálogo de embalagens.</p>' +
        '<div class="arte__vazio-acoes">' +
        ' <a class="botao botao--secundario" href="' + esc(hrefPedido) + '">Voltar ao pedido ' + esc(pedido.numero) + '</a>' +
        ' <a class="botao botao--secundario" href="#/produtos">Ver produtos</a>' +
        '</div>' +
        '</div>';
    } else {
      pecas.forEach(function (peca) {
        listaPecasEl.appendChild(criarBlocoPeca(peca));
      });
      garantirBarraFixa();
    }

    sincronizarProgresso();

    var mqDesktop = window.matchMedia && matchMedia('(min-width: 1024px)');
    function aoCruzarDesktop(ev) {
      if (ev.matches && drawerRefs && drawerRefs.fechar) drawerRefs.fechar(true);
    }
    if (mqDesktop && mqDesktop.addEventListener) mqDesktop.addEventListener('change', aoCruzarDesktop);

    return {
      desmontar: function () {
        if (timerRedirect) { clearTimeout(timerRedirect); timerRedirect = null; }
        if (mqDesktop && mqDesktop.removeEventListener) mqDesktop.removeEventListener('change', aoCruzarDesktop);
        if (barra) { barra.remover(); barra = null; }
        D.body.classList.remove('com-barra-fixa');
        revogarTodasUrls();
        drawerRefs = null;
      }
    };
  }

  // ---------------------------------------------------------------- registro da rota
  function render(main, params) {
    var numero = params && params.numero ? String(params.numero).trim() : '';
    var pedido = (numero && Car() && Car().pedido) ? Car().pedido(numero) : null;

    if (!pedido) return renderVazio(main, numero);

    var sessao = criarSessao(main, pedido);
    PG.App.aoSairDaRota(function () {
      if (sessao) { sessao.desmontar(); sessao = null; }
    });

    return {
      titulo: 'Arte do pedido ' + pedido.numero,
      descricao: 'Envie os arquivos ou o briefing da arte de cada peça do pedido ' + pedido.numero + ' na PG Embalagem.'
    };
  }

  PG.Rotas.registrar('/pedido/:numero/arte', {
    nome: 'arte',
    titulo: 'Arte do pedido',
    barraFixa: true,
    render: render
  });
})();
