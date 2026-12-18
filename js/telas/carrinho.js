/* Tela do carrinho (#/carrinho): itens com ficha técnica, quantidade na faixa, entrega por item (P9),
   resumo fixo (coluna >= 1024 px; barraFixa < 1024 px), preço mudado, desfazer remoção e impressão limpa. */
(function () {
  'use strict';

  var D = document;
  var C = function () { return PG.Componentes; };
  var U = function () { return PG.App.Util; };
  var R = function () { return PG.regras; };
  var Car = function () { return PG.Carrinho; };
  var esc = function (s) { return C().esc(s); };
  var ic = function (n) { return C().icone(n); };

  var fmtDiaSP = null;
  var fmtDataAnuncio = null;
  var fmtDataEmissao = null;

  function ordenar(lista) {
    return (lista || []).slice().sort(function (a, b) { return (a.ordem || 0) - (b.ordem || 0); });
  }

  function fmtMed(t) {
    return String(t || '').replace(/\s+x\s+/g, ' × ');
  }

  function pluralDU(n) {
    return n === 1 ? '1 dia útil' : U().numero(n) + ' dias úteis';
  }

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
    var p = {};
    fmtDiaSP.formatToParts(ref).forEach(function (x) { p[x.type] = x.value; });
    return p.year + '-' + p.month + '-' + p.day;
  }

  function dataAnuncio(iso) {
    if (!fmtDataAnuncio) {
      fmtDataAnuncio = new Intl.DateTimeFormat('pt-BR', {
        day: 'numeric',
        month: 'long',
        timeZone: 'UTC'
      });
    }
    return fmtDataAnuncio.format(new Date(iso + 'T12:00:00Z'));
  }

  function dataEmissao(data) {
    if (!fmtDataEmissao) {
      fmtDataEmissao = new Intl.DateTimeFormat('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric'
      });
    }
    return fmtDataEmissao.format(data || new Date());
  }

  function textoCorteCurto(inicioProducao, corteArte, agora) {
    var hoje = diaEmSP(agora);
    var quando = inicioProducao === hoje ? 'de hoje' : 'do próximo dia útil';
    return 'até ' + corteArte + ' ' + quando;
  }

  function textoContagem(n) {
    if (!n) return '';
    return n === 1 ? '1 item' : U().numero(n) + ' itens';
  }

  function textoRemessas(res) {
    if (!res || !res.remessas || !res.ultima_entrega) return '';
    var dt = U().data(res.ultima_entrega);
    if (res.remessas === 1) return 'Envio em 1 remessa, entrega prevista em ' + dt + '.';
    return 'Envio em ' + U().numero(res.remessas) + ' remessas, última entrega prevista em ' + dt + '.';
  }

  function codigosItem(it) {
    return (it.opcoes || []).map(function (o) { return o.codigo; });
  }

  function urlEditar(it) {
    return '#/produto/' + encodeURIComponent(it.produto_slug) + '?editar=' + encodeURIComponent(it.id);
  }

  function urlOrcamento(it, qtd) {
    var q = qtd != null ? qtd : it.quantidade;
    var ops = codigosItem(it).map(encodeURIComponent).join(',');
    return '#/orcamento?de=' + encodeURIComponent(it.produto_slug) + '&q=' + encodeURIComponent(q) + (ops ? '&o=' + ops : '');
  }

  function ajudaFaixa(f) {
    var mots = [f.motivo_minimo, f.motivo_maximo].filter(Boolean).map(function (m) { return esc(m.replace(/\.$/, '')); });
    var base = f.travada
      ? 'Com esta combinação, só ' + U().numero(f.minimo) + ' unidades.'
      : (!f.qtd_livre && f.quantidades_tabeladas && f.quantidades_tabeladas.length
        ? 'Quantidades disponíveis: ' + f.quantidades_tabeladas.map(U().numero).join(', ') + '.'
        : 'De ' + U().numero(f.minimo) + ' a ' + U().numero(f.maximo) + (f.multiplo > 1 ? ', em múltiplos de ' + U().numero(f.multiplo) : '') + '.');
    return base + (mots.length ? ' ' + mots.join('. ') + '.' : '');
  }

  function produtoSeguro(codigo) {
    try { return R().produto(codigo); } catch (e) { return null; }
  }

  function detectarVetoExpressa(it) {
    var cods = codigosItem(it);
    if (!cods.length || !R().filasVetadas) return null;
    var vetadas;
    try { vetadas = R().filasVetadas(it.produto_codigo, cods); } catch (e) { return null; }
    if (!vetadas || !vetadas.length) return null;
    var alvo = vetadas.filter(function (v) { return v.fila === 'relampago'; })[0] || vetadas[0];
    var motivo = alvo.motivo ? String(alvo.motivo).replace(/\.$/, '') : 'Esta configuração não sai na modalidade Expressa';
    return {
      fila_nome: alvo.fila_nome || 'Expressa',
      opcao: alvo.opcao || '',
      motivo: motivo
    };
  }

  // ---------------------------------------------------------------- HTML dos blocos do item
  // Foto do produto (campo foto de PG.catalogo.produtos); sem foto, cai na ilustração do produto ou na caixa PG
  function produtoDoCatalogo(it) {
    var lista = (PG.catalogo && PG.catalogo.produtos) || [];
    return lista.filter(function (p) { return p.codigo === it.produto_codigo || p.slug === it.produto_slug; })[0] || null;
  }

  function htmlIlustracao(it) {
    var prod = produtoSeguro(it.produto_codigo);
    var ed = prod && prod.editorial;
    var cat = produtoDoCatalogo(it);
    if (cat) {
      var d = C().dadosDoProduto(cat);
      var img = C().imagemFoto(d.foto, {
        largura: 960, altura: 960, sizes: '120px',
        ilustracao: d.ilustracao, ilustracaoLargura: d.ilustracaoLargura, ilustracaoAltura: d.ilustracaoAltura
      });
      if (img) return img;
    }
    if (ed && ed.ilustracao) {
      return '<img src="' + esc(ed.ilustracao) + '" alt="' + esc(ed.ilustracao_alt || '') +
        '" width="' + (ed.ilustracao_w || 480) + '" height="' + (ed.ilustracao_h || 360) + '" decoding="async">';
    }
    return C().caixaPG('pg-caixa--pequena');
  }

  // Copia o padrão de htmlFichaTecnica (produto.js): atributo -> valor; por peça quando houver 2 peças
  function htmlFichaTecnica(it) {
    var prod = produtoSeguro(it.produto_codigo);
    var cods = codigosItem(it);
    var linhas = [];

    if (prod && prod.partes && prod.partes.length) {
      var multi = prod.partes.length > 1;
      ordenar(prod.partes).forEach(function (pt) {
        if (multi) {
          var cp = (it.partes || []).filter(function (x) { return x.parte_codigo === pt.codigo; })[0];
          linhas.push('<div class="carrinho-ficha__item carrinho-ficha__peca"><dt>' + esc(pt.nome) + '</dt><dd class="preco">' + (cp ? esc(U().moeda(cp.preco)) : '') + '</dd></div>');
        }
        ordenar(pt.atributos).forEach(function (a) {
          var cod = cods.filter(function (c) {
            var inf = R().opcaoInfo(it.produto_codigo, c);
            return inf && inf.parte === pt && inf.atributo === a;
          })[0];
          if (!cod) return;
          var inf = R().opcaoInfo(it.produto_codigo, cod);
          var nome = inf && inf.opcao ? (inf.opcao.rotulo_curto || inf.opcao.rotulo) : cod;
          if (a.chave === 'tamanho') nome = fmtMed(nome);
          var rot = multi ? a.rotulo.replace(/\s+d[ao]\s+(tampa|fundo)$/i, '') : a.rotulo;
          linhas.push('<div class="carrinho-ficha__item"><dt>' + esc(rot) + '</dt><dd>' + esc(nome) + '</dd></div>');
        });
      });
    } else {
      var porParte = {}, ordemPartes = [];
      (it.opcoes || []).forEach(function (o) {
        var pk = o.parte_codigo || '_';
        if (!porParte[pk]) { porParte[pk] = { nome: o.parte_nome || '', itens: [] }; ordemPartes.push(pk); }
        porParte[pk].itens.push(o);
      });
      var multiRetrato = ordemPartes.length > 1;
      ordemPartes.forEach(function (pk) {
        var g = porParte[pk];
        if (multiRetrato) {
          var cpR = (it.partes || []).filter(function (x) { return x.parte_codigo === pk; })[0];
          linhas.push('<div class="carrinho-ficha__item carrinho-ficha__peca"><dt>' + esc(g.nome) + '</dt><dd class="preco">' + (cpR ? esc(U().moeda(cpR.preco)) : '') + '</dd></div>');
        }
        g.itens.forEach(function (o) {
          var rotR = multiRetrato ? String(o.atributo || '').replace(/\s+d[ao]\s+(tampa|fundo)$/i, '') : (o.atributo || '');
          linhas.push('<div class="carrinho-ficha__item"><dt>' + esc(rotR) + '</dt><dd>' + esc(fmtMed(o.rotulo || o.codigo)) + '</dd></div>');
        });
      });
    }

    return '<dl class="carrinho-ficha" aria-label="Configuração de ' + esc(it.produto_nome) + '">' + linhas.join('') + '</dl>';
  }

  function htmlServicos(it) {
    if (!it.servicos || !it.servicos.length) return '';
    return '<div class="carrinho-servicos">' +
      '<p class="carrinho-servicos__titulo">Serviços incluídos</p>' +
      '<ul class="carrinho-servicos__lista">' +
      it.servicos.map(function (s) {
        var prazo = s.prazo_dias > 0 ? ' <span class="carrinho-servicos__prazo">(+' + esc(pluralDU(s.prazo_dias)) + ')</span>' : '';
        return '<li class="carrinho-servicos__linha">' +
          '<span class="carrinho-servicos__nome">' + esc(s.nome) + prazo + '</span>' +
          '<span class="carrinho-servicos__preco preco">' + esc(U().moeda(s.preco)) + '</span>' +
          '</li>';
      }).join('') +
      '</ul></div>';
  }

  function htmlAlertaItem(x) {
    var it = x.item;
    if (x.preco_mudou) {
      var antes, depois, texto;
      if (x.preco_atual != null && x.preco_servicos_atual == null) {
        antes = it.preco_produto;
        depois = x.preco_atual;
        texto = 'O preço deste item mudou de ' + esc(U().moeda(antes)) + ' para ' + esc(U().moeda(depois)) + '.';
      } else if (x.preco_servicos_atual != null && x.preco_atual == null) {
        antes = it.preco_servicos;
        depois = x.preco_servicos_atual;
        texto = 'O preço dos serviços deste item mudou de ' + esc(U().moeda(antes)) + ' para ' + esc(U().moeda(depois)) + '.';
      } else {
        antes = R().reais(R().centavos(it.preco_produto) + R().centavos(it.preco_servicos));
        depois = R().reais(R().centavos(x.preco_atual != null ? x.preco_atual : it.preco_produto) +
          R().centavos(x.preco_servicos_atual != null ? x.preco_servicos_atual : it.preco_servicos));
        texto = 'O preço deste item mudou de ' + esc(U().moeda(antes)) + ' para ' + esc(U().moeda(depois)) + '.';
      }
      var acao = '<button type="button" class="botao botao--secundario botao--compacto" data-aceitar-preco="' + esc(it.id) + '">Aceitar o novo preço</button>';
      return C().alerta('aviso', 'Preço atualizado', texto, acao);
    }
    if (x.erro) {
      return C().alerta('erro', 'Item indisponível', 'Esta configuração não está mais disponível no catálogo. Edite o item ou remova do carrinho.');
    }
    return '';
  }

  function htmlPrecoItem(it) {
    var servLinha = it.preco_servicos > 0
      ? '<p class="carrinho-item__preco-serv preco">Serviços: ' + esc(U().moeda(it.preco_servicos)) + '</p>'
      : '';
    var interp = it.origem_preco === 'interpolado'
      ? '<p class="carrinho-item__preco-nota">Preço calculado para esta quantidade.</p>'
      : '';
    return '<p class="carrinho-item__preco-total preco">' + esc(U().moeda(it.preco_produto)) + '</p>' +
      '<p class="carrinho-item__preco-unit preco">' + esc(U().moeda(it.preco_unitario)) + ' por unidade</p>' +
      servLinha + interp;
  }

  function htmlModalidadeConteudo(f, agora) {
    var corte = textoCorteCurto(f.inicio_producao, f.corte_arte, agora);
    var partesPrazo = ['<span>Produção: <strong>' + esc(pluralDU(f.dias_producao_base)) + '</strong></span>'];
    if (f.dias_extra_opcoes > 0) {
      partesPrazo.push('<span>+ <strong>' + esc(pluralDU(f.dias_extra_opcoes)) + '</strong> de acabamento</span>');
    }
    if (f.dias_extra_servicos > 0) {
      partesPrazo.push('<span>+ <strong>' + esc(pluralDU(f.dias_extra_servicos)) + '</strong> de serviços</span>');
    }
    partesPrazo.push('<span>Transporte: <strong>' + esc(pluralDU(f.dias_transporte)) + '</strong></span>');

    return '<span class="entrega-item__grade">' +
      ' <span class="entrega-item__principal">' +
      '  <span class="entrega-item__topo">' +
      '   <span class="opcao__nome">' + esc(f.servico_nome) + '</span>' +
      '   <strong class="entrega-item__preco preco">' + esc(U().moeda(f.preco_frete)) + '</strong>' +
      '  </span>' +
      '  <span class="entrega-item__data-linha">Entrega prevista em <time class="entrega-item__data" datetime="' + esc(f.data_entrega) + '">' + esc(U().dataLonga(f.data_entrega)) + '</time> <span class="suave">(' + esc(pluralDU(f.prazo_dias_uteis)) + ')</span></span>' +
      '  <span class="entrega-item__corte">Envie a arte ' + esc(corte) + '</span>' +
      ' </span>' +
      ' <span class="entrega-item__quebra">' +
      '  <span class="entrega-item__custos">' +
      '   <span>Transporte: <strong class="preco">' + esc(U().moeda(f.frete_transporte)) + '</strong></span>' +
      '   <span>Taxa de produção: <strong class="preco">' + esc(U().moeda(f.taxa_fila)) + '</strong></span>' +
      '  </span>' +
      '  <span class="entrega-item__prazos">' + partesPrazo.join('') + '</span>' +
      ' </span>' +
      '</span>';
  }

  function htmlCabecalhoImpressao(res) {
    var emp = PG.empresa || {};
    var cepTxt = res && res.cep_valido ? 'CEP de entrega: ' + esc(res.cep) : 'CEP de entrega não informado';
    return '<div class="carrinho-impressao-cabecalho__marca">' +
      '<img src="img/pg-logo.jpg" alt="' + esc(emp.nome || 'PG Embalagem') + '" width="132" height="63" decoding="async">' +
      '<p class="carrinho-impressao-cabecalho__emissao">Orçamento · Emitido em ' + esc(dataEmissao(new Date())) + '</p>' +
      '<p class="pequeno">' + cepTxt + '</p>' +
      '</div>' +
      '<div class="carrinho-impressao-cabecalho__empresa">' +
      '<p><strong>' + esc(emp.nome || 'PG Embalagem') + '</strong></p>' +
      (emp.cnpj ? '<p>CNPJ ' + esc(emp.cnpj) + '</p>' : '') +
      (emp.endereco ? '<p>' + esc(emp.endereco) + '</p>' : '') +
      (emp.whatsapp ? '<p>WhatsApp: ' + esc(emp.whatsapp) + '</p>' : '') +
      (emp.email ? '<p>' + esc(emp.email) + '</p>' : '') +
      (emp.horario ? '<p>' + esc(emp.horario) + '</p>' : '') +
      '</div>';
  }

  // ---------------------------------------------------------------- sessão da tela de carrinho
  function criarSessao(main) {
    var emAlteracaoInterna = false;
    var errosQtd = {};
    var cartoes = {};
    var campoCep = null;
    var barra = null;
    var btnBarraFixa = null;
    var resumoAcoes = null;
    var drawerRefs = null;
    var ultimoResumo = null;
    var agoraAtual = new Date();

    main.innerHTML =
      '<div class="container carrinho">' +
      ' <div class="carrinho-impressao-cabecalho" data-impressao-cabecalho></div>' +
      ' <nav class="migalhas" aria-label="Você está em"><ol>' +
      '  <li><a href="#/">Início</a></li>' +
      '  <li><span aria-current="page">Carrinho</span></li>' +
      ' </ol></nav>' +
      ' <header class="carrinho__topo">' +
      '  <div class="carrinho__titulo-bloco">' +
            '   <h1>Carrinho <span class="carrinho__contagem" data-contagem></span></h1>' +
      '  </div>' +
      '  <a class="botao botao--texto carrinho__continuar" href="#/produtos" data-continuar>Continuar comprando</a>' +
      ' </header>' +
      ' <div class="carrinho__aviso-remocao" data-aviso-remocao></div>' +
      ' <div class="carrinho__vazio-slot" data-vazio-slot hidden></div>' +
      ' <div class="carrinho__layout" data-layout-cheio hidden>' +
      '  <div class="carrinho__principal">' +
      '   <section class="carrinho__cep" aria-labelledby="carrinho-cep-titulo">' +
      '    <div class="carrinho__cep-cabeca">' +
      '     <h2 class="carrinho__cep-titulo" id="carrinho-cep-titulo">Entrega</h2>' +
      '     <p class="pequeno suave carrinho__cep-nota">Informe o CEP para calcular frete, taxa de produção e data prevista de cada item.</p>' +
      '    </div>' +
      '    <div data-slot-cep></div>' +
      '   </section>' +
      '   <ul class="carrinho-lista" data-lista-itens aria-label="Itens no carrinho"></ul>' +
      '  </div>' +
      '  <aside class="carrinho__resumo-coluna" aria-labelledby="carrinho-resumo-titulo">' +
      '   <div class="carrinho-resumo">' +
      '    <div class="carrinho-resumo__topo">' +
      '     <h2 class="titulo-3 carrinho-resumo__titulo" id="carrinho-resumo-titulo">Resumo do pedido</h2>' +
      '    </div>' +
      '    <div class="carrinho-resumo__corpo" data-resumo-corpo></div>' +
      '    <div data-resumo-acoes-slot></div>' +
      '   </div>' +
      '  </aside>' +
      ' </div>' +
      ' <p class="carrinho-impressao-rodape">Orçamento gerado pelo protótipo da PG Embalagem (valores, prazos e dados de exemplo). Os prazos contam depois da aprovação da arte.</p>' +
      '</div>';

    var contagemEl = main.querySelector('[data-contagem]');
    var continuarEl = main.querySelector('[data-continuar]');
    var avisoRemocaoEl = main.querySelector('[data-aviso-remocao]');
    var vazioSlot = main.querySelector('[data-vazio-slot]');
    var layoutCheio = main.querySelector('[data-layout-cheio]');
    var listaItensEl = main.querySelector('[data-lista-itens]');
    var resumoCorpoEl = main.querySelector('[data-resumo-corpo]');
    var resumoAcoesSlot = main.querySelector('[data-resumo-acoes-slot]');
    var impressaoCabEl = main.querySelector('[data-impressao-cabecalho]');

    vazioSlot.innerHTML =
      '<div class="vazio carrinho__vazio">' +
      C().caixaPG() +
      '<h2 class="vazio__titulo">O seu carrinho está vazio</h2>' +
      '<p class="suave">Escolha uma embalagem e configure do seu jeito.</p>' +
      '<a class="botao botao--primario" href="#/produtos">Ver produtos</a>' +
      '</div>';

    function lerResumoAtual() {
      agoraAtual = new Date();
      ultimoResumo = Car().resumo({ agora: agoraAtual });
      return ultimoResumo;
    }

    function focarCep() {
      if (!campoCep || !campoCep.input) return;
      var reduz = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
      campoCep.input.scrollIntoView({ block: 'center', behavior: reduz ? 'auto' : 'smooth' });
      try { campoCep.input.focus({ preventScroll: true }); } catch (e) { campoCep.input.focus(); }
    }

    function fecharDrawerResumo() {
      if (drawerRefs && drawerRefs.corpo && drawerRefs.corpo.isConnected) {
        var cam = drawerRefs.corpo.closest('[data-drawer-aberto]');
        if (cam && cam.__fechar) cam.__fechar(true);
      }
    }

    function imprimirOrcamento() {
      fecharDrawerResumo();
      impressaoCabEl.innerHTML = htmlCabecalhoImpressao(ultimoResumo || lerResumoAtual());
      window.print();
    }

    // ---------------------------------------------------------------- bloqueios e ação principal
    function motivoBloqueio(res) {
      if (!res || !res.itens.length) return { texto: 'Adicione um item ao carrinho para continuar.', tipo: 'carrinho_vazio' };
      for (var i = 0; i < res.itens.length; i++) {
        var id = res.itens[i].item.id;
        var invalidoNoCampo = cartoes[id] && cartoes[id].campoQtd && !cartoes[id].campoQtd.valido();
        if (errosQtd[id] || invalidoNoCampo) {
          return {
            texto: 'Corrija a quantidade de ' + res.itens[i].item.produto_nome + ' antes de finalizar.',
            tipo: 'erro_qtd',
            itemId: id
          };
        }
      }
      if (res.pode_finalizar) return null;
      var bs = res.bloqueios || [];
      var achar = function (t) { return bs.filter(function (b) { return b.tipo === t; })[0] || null; };
      var bPreco = achar('preco_mudou');
      if (bPreco) return { texto: 'Aceite o novo preço dos itens marcados antes de finalizar.', tipo: 'preco_mudou', itemId: bPreco.item };
      if (achar('sem_cep')) return { texto: 'Informe o CEP para calcular a entrega e finalizar.', tipo: 'sem_cep' };
      if (achar('cep_invalido')) return { texto: 'Informe um CEP válido com 8 números para finalizar.', tipo: 'cep_invalido' };
      var bSem = achar('sem_entrega');
      if (bSem) return { texto: 'Um ou mais itens não têm entrega neste CEP. Remova o item ou peça um orçamento.', tipo: 'sem_entrega', itemId: bSem.item };
      var bInv = achar('item_invalido') || achar('erro_frete');
      if (bInv) return { texto: 'Revise os itens com alerta antes de finalizar.', tipo: 'item_invalido', itemId: bInv.item };
      return { texto: 'Revise o carrinho antes de finalizar.', tipo: 'outro' };
    }

    function executarFinalizar(origem) {
      var res = ultimoResumo || lerResumoAtual();
      var bloq = motivoBloqueio(res);
      if (bloq) {
        if (origem === 'drawer') fecharDrawerResumo();
        C().anunciar('Não é possível finalizar o pedido. ' + bloq.texto);
        if (bloq.tipo === 'sem_cep' || bloq.tipo === 'cep_invalido') {
          focarCep();
        } else if (bloq.tipo === 'erro_qtd' && bloq.itemId && cartoes[bloq.itemId] && cartoes[bloq.itemId].campoQtd) {
          var inp = cartoes[bloq.itemId].campoQtd.input;
          inp.scrollIntoView({ block: 'center' });
          inp.focus();
        } else if (bloq.tipo === 'preco_mudou' && bloq.itemId) {
          var btnPreco = main.querySelector('[data-aceitar-preco="' + CSS.escape(bloq.itemId) + '"]');
          if (btnPreco) { btnPreco.scrollIntoView({ block: 'center' }); btnPreco.focus(); }
        } else if (bloq.itemId && cartoes[bloq.itemId]) {
          var lk = cartoes[bloq.itemId].el.querySelector('[data-item-link]');
          if (lk) { lk.scrollIntoView({ block: 'center' }); lk.focus(); }
        }
        return;
      }
      if (origem === 'drawer') fecharDrawerResumo();
      PG.Rotas.ir('#/checkout');
    }

    // ---------------------------------------------------------------- resumo (desktop, drawer e barra fixa)
    function htmlCorpoResumo(res, idMotivo) {
      var bloq = motivoBloqueio(res);
      var temSemEntrega = res.itens.some(function (x) { return x.sem_entrega; });
      var freteCalculado = res.cep_valido && res.remessas > 0;
      var textoSemFrete = !res.cep_valido ? 'Informe o CEP' : (temSemEntrega ? 'Sob orçamento' : 'Indisponível');
      var transporteTxt = freteCalculado ? U().moeda(res.totais.transporte) : textoSemFrete;
      var taxaTxt = freteCalculado ? U().moeda(res.totais.taxa_producao) : textoSemFrete;
      var todosComEntrega = res.cep_valido && res.remessas === res.itens.length && res.itens.length > 0;
      var subTotal = todosComEntrega ? '' : (!res.cep_valido ? '<small>+ frete e taxa de produção</small>' : '<small>Frete sob orçamento em parte do pedido</small>');
      var remessasTxt = textoRemessas(res);

      return '<dl class="carrinho-resumo__linhas">' +
        ' <div class="carrinho-resumo__linha"><dt>Produtos</dt><dd class="preco">' + esc(U().moeda(res.totais.produtos)) + '</dd></div>' +
        ' <div class="carrinho-resumo__linha"><dt>Serviços</dt><dd class="preco">' + esc(U().moeda(res.totais.servicos)) + '</dd></div>' +
        ' <div class="carrinho-resumo__linha' + (freteCalculado ? '' : ' carrinho-resumo__linha--suave') + '"><dt>Transporte</dt><dd class="preco">' + esc(transporteTxt) + '</dd></div>' +
        ' <div class="carrinho-resumo__linha' + (freteCalculado ? '' : ' carrinho-resumo__linha--suave') + '"><dt>Taxa de produção</dt><dd class="preco">' + esc(taxaTxt) + '</dd></div>' +
        '</dl>' +
        '<div class="carrinho-resumo__total">' +
        ' <div class="carrinho-resumo__total-rotulo">' + (todosComEntrega ? 'Total com entrega' : 'Total') + subTotal + '</div>' +
        ' <strong class="carrinho-resumo__total-valor preco">' + esc(U().moeda(res.totais.total)) + '</strong>' +
        '</div>' +
        (remessasTxt ? '<div class="carrinho-resumo__remessas">' + ic('caminhao') + '<p>' + esc(remessasTxt) + '</p></div>' : '') +
        '<p class="pequeno suave carrinho-resumo__prazo-arte">' + ic('info') + '<span>O prazo conta depois da aprovação da arte.</span></p>' +
        (bloq ? C().alerta('aviso', '', esc(bloq.texto), '', 'id="' + esc(idMotivo) + '"') : '');
    }

    function criarBlocoAcoesResumo(origem, idMotivo) {
      var wrap = D.createElement('div');
      wrap.className = origem === 'drawer' ? 'carrinho-resumo__drawer-rodape' : 'carrinho-resumo__acoes';

      var btnFin = D.createElement('button');
      btnFin.type = 'button';
      btnFin.className = 'botao botao--primario botao--bloco';
      btnFin.textContent = 'Finalizar pedido';
      btnFin.setAttribute('data-finalizar', '');
      btnFin.addEventListener('click', function () { executarFinalizar(origem); });

      var btnImp = D.createElement('button');
      btnImp.type = 'button';
      btnImp.className = 'botao botao--texto carrinho-resumo__imprimir';
      btnImp.innerHTML = ic('download') + ' Baixar orçamento';
      btnImp.setAttribute('data-imprimir', '');
      btnImp.addEventListener('click', imprimirOrcamento);

      wrap.appendChild(btnFin);
      wrap.appendChild(btnImp);
      return { el: wrap, btnFinalizar: btnFin, btnImprimir: btnImp, idMotivo: idMotivo };
    }

    function atualizarBotoesResumo(refs, res) {
      if (!refs) return;
      var bloq = motivoBloqueio(res);
      if (bloq) {
        refs.btnFinalizar.setAttribute('aria-disabled', 'true');
        refs.btnFinalizar.setAttribute('aria-describedby', refs.idMotivo);
      } else {
        refs.btnFinalizar.removeAttribute('aria-disabled');
        refs.btnFinalizar.removeAttribute('aria-describedby');
      }
    }

    function garantirBarraFixa() {
      if (barra) return;
      D.body.classList.add('com-barra-fixa');
      btnBarraFixa = D.createElement('button');
      btnBarraFixa.type = 'button';
      btnBarraFixa.className = 'botao botao--primario';
      btnBarraFixa.textContent = 'Finalizar pedido';
      btnBarraFixa.addEventListener('click', function () { executarFinalizar('barra'); });

      barra = C().barraFixa({
        dentro: main,
        rotulo: 'Resumo do carrinho',
        tituloResumo: 'Resumo do pedido',
        detalhes: function () {
          var wrap = D.createElement('div');
          wrap.className = 'carrinho-resumo__drawer-corpo';
          wrap.innerHTML = htmlCorpoResumo(ultimoResumo || lerResumoAtual(), 'drawer-motivo-bloqueio');
          drawerRefs = drawerRefs || {};
          drawerRefs.corpo = wrap;
          return wrap;
        },
        rodapeResumo: function () {
          var ac = criarBlocoAcoesResumo('drawer', 'drawer-motivo-bloqueio');
          atualizarBotoesResumo(ac, ultimoResumo || lerResumoAtual());
          drawerRefs = drawerRefs || {};
          drawerRefs.acoes = ac;
          return ac.el;
        },
        aoFecharResumo: function () { drawerRefs = null; }
      });
      var infoB = barra.querySelector('[data-info]');
      if (infoB) infoB.id = 'carrinho-barra-info';
      barra.montar();
    }

    function removerBarraFixa() {
      fecharDrawerResumo();
      if (barra) {
        barra.remover();
        barra = null;
        btnBarraFixa = null;
      }
      D.body.classList.remove('com-barra-fixa');
    }

    function redesenharResumo(res) {
      res = res || ultimoResumo || lerResumoAtual();
      impressaoCabEl.innerHTML = htmlCabecalhoImpressao(res);

      if (!res.itens.length) {
        removerBarraFixa();
        return;
      }

      resumoCorpoEl.innerHTML = htmlCorpoResumo(res, 'carrinho-motivo-bloqueio');
      atualizarBotoesResumo(resumoAcoes, res);

      if (drawerRefs && drawerRefs.corpo && drawerRefs.corpo.isConnected) {
        drawerRefs.corpo.innerHTML = htmlCorpoResumo(res, 'drawer-motivo-bloqueio');
        atualizarBotoesResumo(drawerRefs.acoes, res);
      }

      garantirBarraFixa();
      var bloq = motivoBloqueio(res);
      var infoTexto;
      if (bloq) {
        infoTexto = bloq.texto;
      } else if (res.remessas > 0 && res.ultima_entrega) {
        infoTexto = (res.remessas === 1 ? '1 remessa' : U().numero(res.remessas) + ' remessas') + ' · entrega até ' + U().data(res.ultima_entrega);
      } else {
        infoTexto = textoContagem(res.itens.length);
      }
      if (bloq) {
        btnBarraFixa.setAttribute('aria-disabled', 'true');
        btnBarraFixa.setAttribute('aria-describedby', 'carrinho-barra-info');
      } else {
        btnBarraFixa.removeAttribute('aria-disabled');
        btnBarraFixa.removeAttribute('aria-describedby');
      }
      barra.atualizar({
        total: U().moeda(res.totais.total),
        info: infoTexto,
        acao: btnBarraFixa
      });
    }

    // ---------------------------------------------------------------- entrega por item (radiogroup acessível)
    function ligarRadiogroupItem(grupo, itemId) {
      function escolher(cod) {
        if (!cod) return;
        var resAntes = ultimoResumo || lerResumoAtual();
        var xAntes = resAntes.itens.filter(function (k) { return k.item.id === itemId; })[0];
        if (xAntes && xAntes.modalidade && xAntes.modalidade.servico_codigo === cod) return;

        emAlteracaoInterna = true;
        try { Car().definirModalidade(itemId, cod); }
        finally { emAlteracaoInterna = false; }

        var res = lerResumoAtual();
        var x = res.itens.filter(function (k) { return k.item.id === itemId; })[0];
        if (x && cartoes[itemId]) atualizarCartao(cartoes[itemId], x, res, { manterQtd: true });
        redesenharResumo(res);

        if (x && x.modalidade) {
          C().anunciar('Entrega de ' + x.item.produto_nome + ': ' + x.modalidade.servico_nome + ', ' +
            U().moeda(x.modalidade.preco_frete) + ', entrega em ' + dataAnuncio(x.modalidade.data_entrega) +
            '. Total do pedido: ' + U().moeda(res.totais.total) + '.');
        }
      }

      grupo.addEventListener('click', function (ev) {
        var b = ev.target.closest('.opcao');
        if (b) escolher(b.getAttribute('data-modalidade'));
      });
      grupo.addEventListener('focusin', function (ev) {
        var b = ev.target.closest('.opcao');
        if (!b) return;
        grupo.querySelectorAll('.opcao').forEach(function (x) { x.tabIndex = x === b ? 0 : -1; });
      });
      grupo.addEventListener('keydown', function (ev) {
        var b = ev.target.closest('.opcao');
        if (!b) return;
        var todos = [].slice.call(grupo.querySelectorAll('.opcao'));
        var i = todos.indexOf(b), prox = null;
        if (ev.key === 'ArrowDown' || ev.key === 'ArrowRight') prox = todos[(i + 1) % todos.length];
        else if (ev.key === 'ArrowUp' || ev.key === 'ArrowLeft') prox = todos[(i - 1 + todos.length) % todos.length];
        else if (ev.key === 'Home') prox = todos[0];
        else if (ev.key === 'End') prox = todos[todos.length - 1];
        else if (ev.key === ' ' || ev.key === 'Enter') {
          ev.preventDefault();
          escolher(b.getAttribute('data-modalidade'));
          return;
        }
        if (!prox) return;
        ev.preventDefault();
        prox.focus();
        escolher(prox.getAttribute('data-modalidade'));
      });
    }

    function atualizarEntregaCartao(card, x, res) {
      var it = x.item;
      var veto = detectarVetoExpressa(it);
      card.seloVeto.hidden = !veto;

      var htmlVeto = veto ? C().alerta('aviso', 'Só entrega Padrão', esc(veto.motivo) + '.') : '';
      if (card.vetoBox.__html !== htmlVeto) {
        card.vetoBox.innerHTML = htmlVeto;
        card.vetoBox.__html = htmlVeto;
      }

      var htmlAvisoMod = x.aviso_modalidade ? C().alerta('info', '', esc(x.aviso_modalidade)) : '';
      if (card.avisoModBox.__html !== htmlAvisoMod) {
        card.avisoModBox.innerHTML = htmlAvisoMod;
        card.avisoModBox.__html = htmlAvisoMod;
      }

      var box = card.entregaConteudo;
      if (x.erro) {
        var hErr = '<div class="carrinho-entrega__espera"><p class="pequeno suave">Entrega indisponível para esta configuração.</p></div>';
        if (box.__html !== hErr || box.querySelector('[role="radiogroup"]')) { box.innerHTML = hErr; box.__html = hErr; }
        return;
      }

      if (!res.cep_valido) {
        var hEsp = '<div class="carrinho-entrega__espera">' +
          '<p class="pequeno suave">Informe o CEP acima para ver as opções de entrega, o prazo e a data prevista deste item.</p>' +
          '<button type="button" class="botao botao--texto carrinho-entrega__ir-cep" data-ir-cep>Informar CEP</button>' +
          '</div>';
        if (box.__html !== hEsp || box.querySelector('[role="radiogroup"]')) { box.innerHTML = hEsp; box.__html = hEsp; }
        return;
      }

      if (x.sem_entrega) {
        var hSem = '<div class="carrinho-entrega__sem-entrega">' +
          '<p class="carrinho-entrega__sem-titulo">Sem entrega para o CEP ' + esc(res.cep) + '</p>' +
          '<p class="pequeno suave">Não entregamos este item neste CEP. Peça um orçamento para combinarmos o transporte e o prazo.</p>' +
          '<a class="botao botao--secundario botao--compacto" href="' + esc(urlOrcamento(it)) + '">Pedir orçamento para este CEP</a>' +
          '</div>';
        if (box.__html !== hSem || box.querySelector('[role="radiogroup"]')) { box.innerHTML = hSem; box.__html = hSem; }
        return;
      }

      var codMarcado = x.modalidade ? x.modalidade.servico_codigo : null;
      var grupo = box.querySelector('[role="radiogroup"]');
      var reutilizar = false;
      if (grupo) {
        var btnsExist = [].slice.call(grupo.querySelectorAll('.opcao'));
        reutilizar = btnsExist.length === x.fretes.length && btnsExist.every(function (b, idx) {
          return b.getAttribute('data-modalidade') === x.fretes[idx].servico_codigo;
        });
      }

      if (reutilizar) {
        var btns = [].slice.call(grupo.querySelectorAll('.opcao'));
        var ativo = btns.filter(function (b) { return b === D.activeElement; })[0];
        var marcado = null;
        x.fretes.forEach(function (f, idx) {
          var b = btns[idx];
          var eh = f.servico_codigo === codMarcado;
          b.setAttribute('aria-checked', String(eh));
          b.tabIndex = -1;
          if (eh) marcado = b;
          var html = htmlModalidadeConteudo(f, agoraAtual);
          if (b.__html !== html) { b.innerHTML = html; b.__html = html; }
        });
        var tabAlvo = ativo || marcado || btns[0];
        if (tabAlvo) tabAlvo.tabIndex = 0;
        return;
      }

      box.__html = null;
      box.innerHTML = '';
      var novoGrupo = D.createElement('div');
      novoGrupo.className = 'carrinho-entrega__lista';
      novoGrupo.setAttribute('role', 'radiogroup');
      novoGrupo.setAttribute('aria-labelledby', card.entregaTituloId);

      x.fretes.forEach(function (f) {
        var eh = f.servico_codigo === codMarcado;
        var b = D.createElement('button');
        b.type = 'button';
        b.className = 'opcao';
        b.setAttribute('role', 'radio');
        b.setAttribute('data-modalidade', f.servico_codigo);
        b.setAttribute('aria-checked', String(eh));
        b.tabIndex = eh ? 0 : -1;
        var html = htmlModalidadeConteudo(f, agoraAtual);
        b.innerHTML = html;
        b.__html = html;
        novoGrupo.appendChild(b);
      });

      ligarRadiogroupItem(novoGrupo, it.id);
      box.appendChild(novoGrupo);

      var nota = D.createElement('p');
      nota.className = 'carrinho-entrega__nota pequeno suave';
      nota.textContent = 'O prazo conta depois da aprovação da arte.';
      box.appendChild(nota);
    }

    // ---------------------------------------------------------------- cartões de item
    function criarCartao(x, idx, totalItens, res) {
      var it = x.item;
      var entregaTituloId = 'entrega-titulo-' + it.id;
      var li = D.createElement('li');
      li.setAttribute('data-item-id', it.id);

      var art = D.createElement('article');
      art.className = 'carrinho-item';
      art.innerHTML =
        '<div class="carrinho-item__alerta" data-item-alerta></div>' +
        '<div class="carrinho-item__corpo">' +
        ' <div class="carrinho-item__cabecalho">' +
        '  <div class="carrinho-item__midia">' + htmlIlustracao(it) + '</div>' +
        '  <div class="carrinho-item__detalhes">' +
        '   <div class="carrinho-item__topo">' +
        '    <div class="carrinho-item__ident">' +
        '     <p class="carrinho-item__remessa" data-item-remessa></p>' +
        '     <h2 class="carrinho-item__nome"><a class="carrinho-item__link" href="' + esc(urlEditar(it)) + '" data-item-link="' + esc(it.id) + '">' + esc(it.produto_nome) + '</a></h2>' +
        '    </div>' +
        '    <div class="carrinho-item__acoes">' +
        '     <a class="botao botao--texto carrinho-item__editar" href="' + esc(urlEditar(it)) + '">' + ic('editar') + ' Editar<span class="visualmente-oculto"> ' + esc(it.produto_nome) + '</span></a>' +
        '     <button type="button" class="botao botao--texto carrinho-item__remover" data-remover-item="' + esc(it.id) + '">' + ic('lixeira') + ' Remover<span class="visualmente-oculto"> ' + esc(it.produto_nome) + '</span></button>' +
        '    </div>' +
        '   </div>' +
        '   <div data-item-ficha></div>' +
        '   <div data-item-servicos></div>' +
        '  </div>' +
        ' </div>' +
        ' <div class="carrinho-item__financeiro">' +
        '  <div class="carrinho-item__qtd">' +
        '   <div data-item-qtd-slot></div>' +
        '   <p class="carrinho-item__qtd-impressao" data-item-qtd-impressao></p>' +
        '  </div>' +
        '  <div class="carrinho-item__preco-bloco" data-item-preco></div>' +
        ' </div>' +
        '</div>' +
        '<div class="carrinho-entrega">' +
        ' <div class="carrinho-entrega__cabeca">' +
        '  <h3 class="carrinho-entrega__titulo" id="' + esc(entregaTituloId) + '">Entrega de ' + esc(it.produto_nome) + '</h3>' +
        '  <span class="selo selo--aviso" data-item-selo-veto hidden>Só Padrão</span>' +
        ' </div>' +
        ' <div class="carrinho-entrega__veto" data-item-veto></div>' +
        ' <div class="carrinho-entrega__aviso" data-item-aviso-mod></div>' +
        ' <div class="carrinho-entrega__conteudo" data-item-entrega-conteudo></div>' +
        '</div>';

      li.appendChild(art);

      var faixa = null;
      try { faixa = R().faixaEfetiva(it.produto_codigo, codigosItem(it)); } catch (e) { faixa = null; }

      var campoQtd = null;
      if (faixa && !faixa.vazia) {
        campoQtd = C().campoQuantidade({
          id: 'qtd-' + it.id,
          rotulo: 'Quantidade',
          valor: it.quantidade,
          min: faixa.minimo,
          max: faixa.maximo,
          passo: faixa.multiplo || 1,
          valores: faixa.qtd_livre ? null : faixa.quantidades_tabeladas,
          ajuda: ajudaFaixa(faixa),
          mensagemAcima: function (m) { return 'Online vendemos até ' + U().numero(m) + ' unidades com esta configuração.'; },
          acaoAcima: function (v) { return '<a href="' + esc(urlOrcamento(it, v)) + '">Pedir orçamento para ' + U().numero(v) + ' unidades</a>'; },
          aoMudar: function (novaQtd, origem) {
            delete errosQtd[it.id];
            emAlteracaoInterna = true;
            try { Car().alterarQuantidade(it.id, novaQtd); }
            catch (e) {
              emAlteracaoInterna = false;
              return;
            }
            emAlteracaoInterna = false;
            var resNovo = lerResumoAtual();
            var xNovo = resNovo.itens.filter(function (k) { return k.item.id === it.id; })[0];
            if (xNovo && cartoes[it.id]) {
              atualizarCartao(cartoes[it.id], xNovo, resNovo, { manterQtd: true });
            }
            redesenharResumo(resNovo);
            if (xNovo && origem !== 'botao') {
              C().anunciar('Quantidade de ' + xNovo.item.produto_nome + ': ' + U().numero(novaQtd) + ' unidades. Total do pedido: ' + U().moeda(resNovo.totais.total) + '.');
            } else if (xNovo) {
              C().anunciar(xNovo.item.produto_nome + ', ' + U().numero(novaQtd) + ' unidades. Total do pedido: ' + U().moeda(resNovo.totais.total) + '.');
            }
          },
          aoErro: function (msg) {
            if (msg) errosQtd[it.id] = msg;
            else delete errosQtd[it.id];
            redesenharResumo(ultimoResumo || lerResumoAtual());
          }
        });
        art.querySelector('[data-item-qtd-slot]').appendChild(campoQtd);
      } else {
        art.querySelector('[data-item-qtd-slot]').innerHTML =
          '<p class="pequeno suave">Quantidade: <strong>' + esc(U().numero(it.quantidade)) + ' unidades</strong></p>';
      }

      var card = {
        id: it.id,
        el: li,
        campoQtd: campoQtd,
        entregaTituloId: entregaTituloId,
        alertaBox: art.querySelector('[data-item-alerta]'),
        remessaEl: art.querySelector('[data-item-remessa]'),
        fichaBox: art.querySelector('[data-item-ficha]'),
        servicosBox: art.querySelector('[data-item-servicos]'),
        precoBox: art.querySelector('[data-item-preco]'),
        qtdImpressaoEl: art.querySelector('[data-item-qtd-impressao]'),
        seloVeto: art.querySelector('[data-item-selo-veto]'),
        vetoBox: art.querySelector('[data-item-veto]'),
        avisoModBox: art.querySelector('[data-item-aviso-mod]'),
        entregaConteudo: art.querySelector('[data-item-entrega-conteudo]')
      };

      atualizarCartao(card, x, res, { indice: idx, totalItens: totalItens, manterQtd: true });
      return card;
    }

    function atualizarCartao(card, x, res, opts) {
      opts = opts || {};
      var it = x.item;
      if (opts.indice != null && opts.totalItens != null) {
        card.remessaEl.textContent = opts.totalItens > 1
          ? 'Remessa ' + (opts.indice + 1) + ' de ' + opts.totalItens
          : 'Remessa 1';
      }

      var htmlAl = htmlAlertaItem(x);
      if (card.alertaBox.__html !== htmlAl) {
        card.alertaBox.innerHTML = htmlAl;
        card.alertaBox.__html = htmlAl;
      }

      var htmlF = htmlFichaTecnica(it);
      if (card.fichaBox.__html !== htmlF) {
        card.fichaBox.innerHTML = htmlF;
        card.fichaBox.__html = htmlF;
      }

      var htmlS = htmlServicos(it);
      if (card.servicosBox.__html !== htmlS) {
        card.servicosBox.innerHTML = htmlS;
        card.servicosBox.__html = htmlS;
      }

      var htmlP = htmlPrecoItem(it);
      if (card.precoBox.__html !== htmlP) {
        card.precoBox.innerHTML = htmlP;
        card.precoBox.__html = htmlP;
      }

      card.qtdImpressaoEl.textContent = 'Quantidade: ' + U().numero(it.quantidade) + ' unidades';

      if (card.campoQtd && !opts.manterQtd && !errosQtd[it.id]) {
        try {
          var fx = R().faixaEfetiva(it.produto_codigo, codigosItem(it));
          if (!fx.vazia) {
            card.campoQtd.configurar({
              min: fx.minimo,
              max: fx.maximo,
              passo: fx.multiplo || 1,
              valores: fx.qtd_livre ? null : fx.quantidades_tabeladas,
              ajuda: ajudaFaixa(fx)
            });
          }
        } catch (e) { /* segue */ }
        card.campoQtd.definir(it.quantidade);
      }

      atualizarEntregaCartao(card, x, res);
    }

    // ---------------------------------------------------------------- sincronização geral
    function sincronizarTela(opts) {
      opts = opts || {};
      var res = lerResumoAtual();
      var n = res.itens.length;

      contagemEl.textContent = textoContagem(n);
      contagemEl.hidden = n === 0;
      continuarEl.hidden = n === 0;

      if (campoCep && campoCep.input && !opts.manterCep) {
        var cepEsperado = res.cep || '';
        if (campoCep.input.value !== cepEsperado) {
          campoCep.input.value = cepEsperado;
          campoCep.erro(null);
        }
      }

      if (!n) {
        cartoes = {};
        errosQtd = {};
        listaItensEl.innerHTML = '';
        layoutCheio.hidden = true;
        vazioSlot.hidden = false;
        redesenharResumo(res);
        return res;
      }

      vazioSlot.hidden = true;
      layoutCheio.hidden = false;

      var idsPresentes = {};
      res.itens.forEach(function (x) { idsPresentes[x.item.id] = true; });
      Object.keys(errosQtd).forEach(function (id) { if (!idsPresentes[id]) delete errosQtd[id]; });

      var ordemAtual = [].slice.call(listaItensEl.children).map(function (li) { return li.getAttribute('data-item-id'); });
      var ordemNova = res.itens.map(function (x) { return x.item.id; });
      var mesmaOrdem = ordemAtual.length === ordemNova.length && ordemAtual.every(function (id, i) { return id === ordemNova[i] && cartoes[id]; });

      if (mesmaOrdem && !opts.forcarRecriar) {
        res.itens.forEach(function (x, i) {
          atualizarCartao(cartoes[x.item.id], x, res, { indice: i, totalItens: n, manterQtd: !!opts.manterQtd });
        });
      } else {
        Object.keys(cartoes).forEach(function (id) { if (!idsPresentes[id]) delete cartoes[id]; });
        listaItensEl.innerHTML = '';
        res.itens.forEach(function (x, i) {
          var card = cartoes[x.item.id];
          if (!card || opts.forcarRecriar) {
            card = criarCartao(x, i, n, res);
            cartoes[x.item.id] = card;
          } else {
            atualizarCartao(card, x, res, { indice: i, totalItens: n, manterQtd: !!opts.manterQtd });
          }
          listaItensEl.appendChild(card.el);
        });
      }

      redesenharResumo(res);
      return res;
    }

    // ---------------------------------------------------------------- montagem inicial dos controles fixos
    var inicial = lerResumoAtual();

    campoCep = C().campoCep({
      id: 'carrinho-cep',
      rotulo: 'CEP de entrega',
      botao: 'Calcular frete',
      ajuda: 'Só os 8 números; o traço entra sozinho. Exemplo: 01310-100.',
      valor: inicial.cep || '',
      aoEnviar: function (cep) {
        emAlteracaoInterna = true;
        try { Car().definirCep(cep); }
        finally { emAlteracaoInterna = false; }
        var res = sincronizarTela({ manterQtd: true, manterCep: true });
        if (!res.itens.length) return;
        var sem = res.itens.filter(function (x) { return x.sem_entrega; }).length;
        if (sem === res.itens.length) {
          C().anunciar('Não entregamos no CEP ' + cep + ' para os itens do carrinho.');
        } else if (sem > 0) {
          C().anunciar('Frete calculado para o CEP ' + cep + '. Um ou mais itens não têm entrega neste CEP.');
        } else {
          C().anunciar('Frete calculado para o CEP ' + cep + '. ' + textoRemessas(res) + ' Total: ' + U().moeda(res.totais.total) + '.');
        }
      }
    });
    main.querySelector('[data-slot-cep]').appendChild(campoCep);

    resumoAcoes = criarBlocoAcoesResumo('resumo', 'carrinho-motivo-bloqueio');
    resumoAcoesSlot.appendChild(resumoAcoes.el);

    // ---------------------------------------------------------------- delegação de cliques na lista
    listaItensEl.addEventListener('click', function (ev) {
      var btnCep = ev.target.closest('[data-ir-cep]');
      if (btnCep) { focarCep(); return; }

      var btnAceitar = ev.target.closest('[data-aceitar-preco]');
      if (btnAceitar) {
        var idPreco = btnAceitar.getAttribute('data-aceitar-preco');
        var itemAntes = (ultimoResumo && ultimoResumo.itens.filter(function (k) { return k.item.id === idPreco; })[0]) || null;
        emAlteracaoInterna = true;
        try { Car().aceitarPrecoAtual(idPreco); }
        finally { emAlteracaoInterna = false; }
        var resP = sincronizarTela({ manterQtd: true });
        var nomeP = itemAntes ? itemAntes.item.produto_nome : 'item';
        C().anunciar('Novo preço aceito para ' + nomeP + '. Total do pedido: ' + U().moeda(resP.totais.total) + '.');
        var linkVolta = main.querySelector('[data-item-link="' + CSS.escape(idPreco) + '"]');
        if (linkVolta) linkVolta.focus();
        return;
      }

      var btnRemover = ev.target.closest('[data-remover-item]');
      if (btnRemover) {
        var idRem = btnRemover.getAttribute('data-remover-item');
        delete errosQtd[idRem];
        delete cartoes[idRem];
        emAlteracaoInterna = true;
        var removido = null;
        try { removido = Car().remover(idRem); }
        finally { emAlteracaoInterna = false; }
        if (!removido) return;

        sincronizarTela({ manterQtd: true });
        avisoRemocaoEl.innerHTML = '';
        var aviso = C().avisoMudanca({
          texto: 'Item removido: <strong>' + esc(removido.item.produto_nome) + '</strong> (' + esc(U().numero(removido.item.quantidade)) + ' un.).',
          anuncio: 'Item removido: ' + removido.item.produto_nome + '. Você pode desfazer.',
          aoDesfazer: function () {
            emAlteracaoInterna = true;
            try { Car().restaurar(removido); }
            finally { emAlteracaoInterna = false; }
            sincronizarTela({ forcarRecriar: true });
          },
          focoDepois: function () {
            return main.querySelector('[data-item-link="' + CSS.escape(removido.item.id) + '"]') || main.querySelector('h1');
          }
        });
        avisoRemocaoEl.appendChild(aviso);
        var btnDesfazer = aviso.querySelector('[data-desfazer]');
        if (btnDesfazer) btnDesfazer.focus();
      }
    });

    // Sincronização em tempo real (outra aba ou mudança externa no estado)
    var desligarEstado = PG.Estado.aoMudar(function (chave, valor, deOutraAba) {
      if (chave !== 'carrinho') return;
      if (emAlteracaoInterna && !deOutraAba) return;
      avisoRemocaoEl.innerHTML = '';
      sincronizarTela({ forcarRecriar: !!deOutraAba });
    });

    var mqDesktop = window.matchMedia && matchMedia('(min-width: 1024px)');
    function aoCruzarDesktop(ev) { if (ev.matches) fecharDrawerResumo(); }
    if (mqDesktop && mqDesktop.addEventListener) mqDesktop.addEventListener('change', aoCruzarDesktop);

    sincronizarTela();

    return {
      desmontar: function () {
        if (desligarEstado) desligarEstado();
        if (mqDesktop && mqDesktop.removeEventListener) mqDesktop.removeEventListener('change', aoCruzarDesktop);
        removerBarraFixa();
        drawerRefs = null;
      }
    };
  }

  // ---------------------------------------------------------------- registro da rota
  function render(main) {
    var sessao = criarSessao(main);
    PG.App.aoSairDaRota(function () {
      if (sessao) { sessao.desmontar(); sessao = null; }
    });
    return {
      titulo: 'Carrinho',
      descricao: 'Revise suas embalagens personalizadas, escolha a entrega de cada item e finalize o pedido na PG Embalagem.'
    };
  }

  PG.Rotas.registrar('/carrinho', {
    nome: 'carrinho',
    titulo: 'Carrinho',
    barraFixa: true,
    render: render
  });
})();
