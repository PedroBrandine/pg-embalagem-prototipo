/* Tela de checkout (#/checkout): dados de contato, endereço com recálculo de frete por CEP,
   pagamento simulado, resumo do pedido (coluna fixa >= 1024 px; acordeão no topo < 1024 px),
   revalidação de preço e confirmação idempotente via PG.Carrinho. */
(function () {
  'use strict';

  var C = function () { return PG.Componentes; };
  var U = function () { return PG.App.Util; };
  var esc = function (s) { return C().esc(s); };
  var ic = function (n) { return C().icone(n); };

  var fmtDiaSP = null;
  var fmtDataCurtaPedido = null;

  var UFS = [
    ['AC', 'Acre'], ['AL', 'Alagoas'], ['AP', 'Amapá'], ['AM', 'Amazonas'],
    ['BA', 'Bahia'], ['CE', 'Ceará'], ['DF', 'Distrito Federal'], ['ES', 'Espírito Santo'],
    ['GO', 'Goiás'], ['MA', 'Maranhão'], ['MT', 'Mato Grosso'], ['MS', 'Mato Grosso do Sul'],
    ['MG', 'Minas Gerais'], ['PA', 'Pará'], ['PB', 'Paraíba'], ['PR', 'Paraná'],
    ['PE', 'Pernambuco'], ['PI', 'Piauí'], ['RJ', 'Rio de Janeiro'], ['RN', 'Rio Grande do Norte'],
    ['RS', 'Rio Grande do Sul'], ['RO', 'Rondônia'], ['RR', 'Roraima'], ['SC', 'Santa Catarina'],
    ['SP', 'São Paulo'], ['SE', 'Sergipe'], ['TO', 'Tocantins']
  ];

  var PAGAMENTOS = [
    {
      valor: 'pix',
      nome: 'Pix',
      detalhe: 'Aprovação imediata. A produção começa depois que você aprova a arte.',
      selos: [{ texto: 'Aprovação na hora', tipo: 'sucesso' }]
    },
    {
      valor: 'boleto',
      nome: 'Boleto bancário',
      detalhe: 'Compensa em até 2 dias úteis. A produção começa depois da compensação e da aprovação da arte.'
    },
    {
      valor: 'cartao',
      nome: 'Cartão de crédito',
      detalhe: 'Aprovação na hora na simulação. Nenhum número de cartão é pedido aqui.'
    }
  ];

  var NOME_PAGAMENTO = {
    pix: 'Pix',
    boleto: 'Boleto bancário',
    cartao: 'Cartão de crédito'
  };

  var CABECALHO_ENXUTO_HTML =
    '<div class="checkout-enxuto">' +
    ' <a class="checkout-voltar" href="#/carrinho">' +
    '  <svg class="icone" width="24" height="24" aria-hidden="true" focusable="false"><use href="#ico-seta-esq"></use></svg>' +
    '  <span>Voltar ao carrinho</span>' +
    ' </a>' +
    ' <nav class="checkout-etapas" aria-label="Etapas do pedido">' +
    '  <ol class="checkout-etapas__lista">' +
    '   <li class="checkout-etapas__item checkout-etapas__item--feita"><a href="#/carrinho">Carrinho</a></li>' +
    '   <li class="checkout-etapas__item checkout-etapas__item--atual"><span aria-current="step">Dados e pagamento</span></li>' +
    '   <li class="checkout-etapas__item checkout-etapas__item--proxima"><span>Confirmação</span></li>' +
    '  </ol>' +
    ' </nav>' +
    '</div>';

  // ---------------------------------------------------------------- utilitários
  function prefereMenosMovimento() {
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  function rolarEFocar(el) {
    if (!el) return;
    if (typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ block: 'center', behavior: prefereMenosMovimento() ? 'auto' : 'smooth' });
    }
    try { el.focus({ preventScroll: true }); }
    catch (e) { el.focus(); }
  }

  function normalizarCep(valor) {
    var d = String(valor == null ? '' : valor).replace(/\D/g, '');
    return d.length === 8 ? d.slice(0, 5) + '-' + d.slice(5) : null;
  }

  function formatarTelefone(valor) {
    var d = String(valor == null ? '' : valor).replace(/\D/g, '');
    if (d.length > 11 && d.indexOf('55') === 0) d = d.slice(2);
    d = d.slice(0, 11);
    if (d.length <= 2) return d;
    if (d.length <= 6) return '(' + d.slice(0, 2) + ') ' + d.slice(2);
    if (d.length <= 10) return '(' + d.slice(0, 2) + ') ' + d.slice(2, 6) + '-' + d.slice(6);
    return '(' + d.slice(0, 2) + ') ' + d.slice(2, 7) + '-' + d.slice(7);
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

  function formatarDataPedido(iso) {
    if (!iso) return '';
    try {
      if (!fmtDataCurtaPedido) {
        fmtDataCurtaPedido = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
      }
      return fmtDataCurtaPedido.format(new Date(iso));
    } catch (e) {
      return '';
    }
  }

  function textoCorte(inicioProducao, corteArte, agora) {
    var quando = inicioProducao && inicioProducao === diaEmSP(agora || new Date()) ? 'de hoje' : 'do próximo dia útil';
    return 'até ' + corteArte + ' ' + quando;
  }

  function plural(n, singular, pluralTxt) {
    return U().numero(n) + ' ' + (n === 1 ? singular : pluralTxt);
  }

  function ultimoPedido() {
    var dados = PG.Estado.ler('pedidos', null);
    if (!dados || !dados.porNumero) return null;
    var lista = Object.keys(dados.porNumero).map(function (num) { return dados.porNumero[num]; }).filter(Boolean);
    if (!lista.length) return null;
    lista.sort(function (a, b) {
      var ta = a.criado_em || '', tb = b.criado_em || '';
      if (ta !== tb) return ta < tb ? 1 : -1;
      return Number(b.numero || 0) - Number(a.numero || 0);
    });
    return lista[0];
  }

  function resumoOpcoesItem(item) {
    var ops = item.opcoes || [];
    if (!ops.length) return '';
    var partes = [], mapa = {};
    ops.forEach(function (o) {
      var chave = o.parte_codigo || 'unica';
      if (!mapa[chave]) {
        mapa[chave] = { nome: o.parte_nome || '', rotulos: [] };
        partes.push(mapa[chave]);
      }
      mapa[chave].rotulos.push(rotuloSemPeca(o.rotulo_exibicao || o.rotulo, o.parte_nome));
    });
    if (partes.length <= 1) return esc(partes[0].rotulos.join(' · '));
    return partes.map(function (pt) {
      return '<span class="checkout-item__peca-linha"><strong class="checkout-item__peca">' + esc(pt.nome) + ':</strong> ' + esc(pt.rotulos.join(' · ')) + '</span>';
    }).join('');
  }

  // Miniatura do produto no resumo (campo foto de PG.catalogo.produtos); sem foto, ilustração; sem nada, quadro vazio
  function htmlFotoItem(item) {
    var lista = (PG.catalogo && PG.catalogo.produtos) || [];
    var prod = lista.filter(function (p) { return p.codigo === item.produto_codigo || p.slug === item.produto_slug; })[0];
    if (!prod) return '';
    var d = C().dadosDoProduto(prod);
    return C().imagemFoto(d.foto, {
      largura: 960, altura: 960, sizes: '72px',
      ilustracao: d.ilustracao, ilustracaoLargura: d.ilustracaoLargura, ilustracaoAltura: d.ilustracaoAltura
    });
  }

  // Retratos antigos guardam "Tampa Couché": tira o nome da peça do começo, porque a peça já aparece como subtítulo
  function rotuloSemPeca(rotulo, peca) {
    rotulo = String(rotulo || '');
    if (peca && rotulo.indexOf(peca + ' ') === 0 && rotulo.length > peca.length + 1) return rotulo.slice(peca.length + 1);
    return rotulo;
  }

  function inicioDoMenorCorte(res) {
    if (!res || !res.menor_corte) return null;
    for (var i = 0; i < res.itens.length; i++) {
      var m = res.itens[i].modalidade;
      if (m && m.corte_arte === res.menor_corte && m.inicio_producao) return m.inicio_producao;
    }
    return null;
  }

  // ---------------------------------------------------------------- estado vazio
  function renderVazio(main, avisoExtra) {
    var ult = ultimoPedido();
    var ultHtml = '';
    if (ult) {
      var qtdItens = (ult.itens || []).length;
      var dataTxt = formatarDataPedido(ult.criado_em);
      var metaPartes = [];
      if (qtdItens) metaPartes.push(plural(qtdItens, 'item', 'itens'));
      if (ult.totais && ult.totais.total != null) metaPartes.push(U().moeda(ult.totais.total));
      if (dataTxt) metaPartes.push('em ' + dataTxt);
      ultHtml =
        '<div class="checkout-vazio__ultimo">' +
        ' <p class="checkout-vazio__ultimo-titulo">Último pedido confirmado: #' + esc(ult.numero) + '</p>' +
        (metaPartes.length ? ' <p class="checkout-vazio__ultimo-meta">' + esc(metaPartes.join(' · ')) + '</p>' : '') +
        ' <a class="botao botao--secundario botao--compacto" href="#/pedido/' + esc(encodeURIComponent(ult.numero)) + '">Ver pedido #' + esc(ult.numero) + '</a>' +
        '</div>';
    }

    main.innerHTML =
      '<div class="container checkout checkout--vazio">' +
      (avisoExtra ? '<div class="checkout__alertas">' + C().alerta('aviso', avisoExtra.titulo, avisoExtra.texto, '', 'role="status"') + '</div>' : '') +
      ' <div class="vazio">' +
      '  ' + C().caixaPG() +
      '  <h1 class="vazio__titulo">O seu carrinho está vazio</h1>' +
      '  <p class="suave checkout-vazio__texto">Escolha uma embalagem no catálogo para configurar, ver o prazo de entrega e finalizar o pedido.</p>' +
      '  <div class="checkout-vazio__acoes">' +
      '   <a class="botao botao--primario" href="#/produtos">Ver produtos</a>' +
      '  </div>' +
      ultHtml +
      ' </div>' +
      '</div>';

    return {
      titulo: 'O seu carrinho está vazio',
      descricao: 'Adicione embalagens personalizadas ao carrinho para finalizar o pedido na PG Embalagem.'
    };
  }

  // ---------------------------------------------------------------- HTML do resumo do pedido (desktop e acordeão)
  function htmlCorpoResumo(res, agora) {
    var itensHtml = res.itens.map(function (x) {
      var it = x.item;
      var opcoesTxt = resumoOpcoesItem(it);
      var servHtml = (it.servicos || []).length
        ? '<p class="checkout-item__servicos">Serviços: ' +
          it.servicos.map(function (s) { return esc(s.nome) + ' (' + esc(U().moeda(s.preco)) + ')'; }).join(', ') +
          '</p>'
        : '';

      var precoMudouHtml = '';
      if (x.preco_mudou) {
        var linhasPreco = [];
        if (x.preco_atual != null) {
          linhasPreco.push('de <span class="checkout-alerta-antigo">' + esc(U().moeda(it.preco_produto)) + '</span> para <strong>' + esc(U().moeda(x.preco_atual)) + '</strong>');
        }
        if (x.preco_servicos_atual != null) {
          linhasPreco.push('serviços de <span class="checkout-alerta-antigo">' + esc(U().moeda(it.preco_servicos)) + '</span> para <strong>' + esc(U().moeda(x.preco_servicos_atual)) + '</strong>');
        }
        precoMudouHtml =
          '<div class="checkout-item__preco-mudou">' +
          ' <span class="selo selo--aviso">Preço atualizado</span>' +
          ' <span>' + linhasPreco.join(' · ') + '</span>' +
          '</div>';
      }

      var entregaHtml = '';
      if (x.modalidade) {
        var m = x.modalidade;
        entregaHtml =
          '<div class="checkout-item__entrega">' +
          ' <div class="checkout-item__entrega-linha">' +
          '  <span>Entrega <strong>' + esc(m.servico_nome) + '</strong></span>' +
          '  <strong class="preco">' + esc(U().moeda(m.preco_frete)) + '</strong>' +
          ' </div>' +
          ' <span>Previsão: <time class="data" datetime="' + esc(m.data_entrega) + '">' + esc(U().dataLonga(m.data_entrega)) + '</time></span>' +
          ' <span class="suave">Envie a arte ' + esc(textoCorte(m.inicio_producao, m.corte_arte, agora)) + '</span>' +
          (x.aviso_modalidade ? ' <span class="checkout-item__entrega-aviso">' + esc(x.aviso_modalidade) + '</span>' : '') +
          '</div>';
      } else if (x.sem_entrega) {
        entregaHtml =
          '<div class="checkout-item__entrega checkout-item__entrega--erro">' +
          ' <span>Sem entrega disponível para o CEP ' + esc(res.cep || '') + '.</span>' +
          '</div>';
      } else if (x.erro) {
        entregaHtml =
          '<div class="checkout-item__entrega checkout-item__entrega--erro">' +
          ' <span>Item indisponível para entrega. Volte ao carrinho para revisar.</span>' +
          '</div>';
      } else {
        entregaHtml =
          '<div class="checkout-item__entrega">' +
          ' <span class="suave">Digite um CEP válido no endereço para calcular o frete e a data.</span>' +
          '</div>';
      }

      return (
        '<li class="checkout-item">' +
        ' <div class="checkout-item__foto">' + htmlFotoItem(it) + '</div>' +
        ' <div class="checkout-item__conteudo">' +
        ' <div class="checkout-item__topo">' +
        '  <span class="checkout-item__nome">' + esc(it.produto_nome) + ' <span class="checkout-item__qtd">· ' + esc(U().numero(it.quantidade)) + ' un.</span></span>' +
        '  <span class="checkout-item__preco preco">' + esc(U().moeda(it.preco_produto)) + '</span>' +
        ' </div>' +
        (opcoesTxt ? ' <p class="checkout-item__opcoes">' + opcoesTxt + '</p>' : '') +
        servHtml +
        precoMudouHtml +
        entregaHtml +
        ' </div>' +
        '</li>'
      );
    }).join('');

    var prazosHtml = '';
    if (res.ultima_entrega && res.menor_corte) {
      var inicioCorte = inicioDoMenorCorte(res);
      prazosHtml =
        '<div class="checkout-prazos">' +
        ' <p class="checkout-prazos__linha">' + ic('calendario') + '<span><strong>Última entrega prevista:</strong> <time class="data" datetime="' + esc(res.ultima_entrega) + '">' + esc(U().dataLonga(res.ultima_entrega)) + '</time>' +
        (res.remessas > 1 ? ' (' + esc(plural(res.remessas, 'remessa', 'remessas')) + ')' : '') + '</span></p>' +
        ' <p class="checkout-prazos__linha">' + ic('arquivo') + '<span><strong>Corte da arte:</strong> envie ' + esc(textoCorte(inicioCorte, res.menor_corte, agora)) + ' para manter esta data.</span></p>' +
        ' <p class="checkout-prazos__nota">O prazo começa a contar depois da aprovação da arte.</p>' +
        '</div>';
    } else if (!res.cep_valido) {
      prazosHtml =
        '<div class="checkout-prazos">' +
        ' <p class="checkout-prazos__linha">' + ic('caminhao') + '<span>Informe o CEP no endereço para ver a data de entrega e o corte da arte.</span></p>' +
        ' <p class="checkout-prazos__nota">O prazo começa a contar depois da aprovação da arte.</p>' +
        '</div>';
    } else {
      prazosHtml =
        '<div class="checkout-prazos">' +
        ' <p class="checkout-prazos__linha">' + ic('aviso') + '<span>Não foi possível calcular a entrega para todos os itens neste CEP.</span></p>' +
        ' <p class="checkout-prazos__nota">Altere o CEP ou fale com a equipe para combinarmos o envio.</p>' +
        '</div>';
    }

    var freteValorTxt = !res.cep_valido
      ? 'Informe o CEP'
      : (res.remessas > 0 ? U().moeda(res.totais.frete) : 'Indisponível');
    var freteCalculado = res.cep_valido && res.remessas > 0;
    var remessasTxt = res.remessas > 1 ? ' (' + esc(plural(res.remessas, 'remessa', 'remessas')) + ')' : '';
    var difPreco = Number(res.totais.diferenca_preco || 0);
    var notaPreco = difPreco !== 0
      ? '<span class="checkout-totais__detalhe">Inclui os novos preços (' + (difPreco > 0 ? '+ ' : '− ') + esc(U().moeda(Math.abs(difPreco))) + ')</span>'
      : '';
    var totalNota = res.cep_valido && res.remessas === res.itens.length ? 'Total com frete' : 'Total parcial';

    return (
      '<ul class="checkout-itens">' + itensHtml + '</ul>' +
      prazosHtml +
      '<dl class="checkout-totais">' +
      ' <div class="checkout-totais__linha"><dt>Produtos</dt><dd class="preco">' + esc(U().moeda(res.totais.produtos)) + '</dd></div>' +
      (res.totais.servicos > 0 ? ' <div class="checkout-totais__linha"><dt>Serviços adicionais</dt><dd class="preco">' + esc(U().moeda(res.totais.servicos)) + '</dd></div>' : '') +
      ' <div class="checkout-totais__linha"><dt>Transporte' + remessasTxt + '</dt><dd class="preco">' + esc(freteCalculado ? U().moeda(res.totais.transporte) : freteValorTxt) + '</dd></div>' +
      ' <div class="checkout-totais__linha"><dt>Taxa de produção</dt><dd class="preco">' + esc(freteCalculado ? U().moeda(res.totais.taxa_producao) : freteValorTxt) + '</dd></div>' +
      ' <div class="checkout-totais__total"><dt>' + esc(totalNota) + notaPreco + '</dt><dd class="preco">' + esc(U().moeda(res.totais.total)) + '</dd></div>' +
      '</dl>'
    );
  }

  // ---------------------------------------------------------------- HTML de campo padrão
  function htmlCampo(op) {
    var ajudaId = op.id + '-ajuda';
    var erroId = op.id + '-erro';
    var rotExtra = op.opcional ? ' <span class="campo__opcional">(opcional)</span>' : '';
    var controle = '';
    if (op.tipo === 'select') {
      controle =
        '<select class="entrada" id="' + op.id + '" name="' + op.nome + '"' +
        (op.autocomplete ? ' autocomplete="' + op.autocomplete + '"' : '') +
        ' aria-describedby="' + ajudaId + '">' +
        op.opcoesHtml +
        '</select>';
    } else {
      controle =
        '<input class="entrada" id="' + op.id + '" name="' + op.nome + '" type="' + (op.tipo || 'text') + '"' +
        (op.inputmode ? ' inputmode="' + op.inputmode + '"' : '') +
        (op.autocomplete ? ' autocomplete="' + op.autocomplete + '"' : '') +
        (op.placeholder ? ' placeholder="' + esc(op.placeholder) + '"' : '') +
        (op.maxlength ? ' maxlength="' + op.maxlength + '"' : '') +
        ' aria-describedby="' + ajudaId + '">';
    }
    return (
      '<div class="campo" data-campo="' + op.id + '">' +
      ' <label class="campo__rotulo" for="' + op.id + '">' + esc(op.rotulo) + rotExtra + '</label>' +
      ' ' + controle +
      ' <p class="campo__ajuda" id="' + ajudaId + '">' + esc(op.ajuda) + '</p>' +
      ' <p class="campo__erro" id="' + erroId + '">' + ic('erro') + '<span></span></p>' +
      '</div>'
    );
  }

  // ---------------------------------------------------------------- renderização principal
  function render(main) {
    document.documentElement.style.setProperty('--altura-barra-fixa', '0px');

    var agora = new Date();
    var resumoAtual = PG.Carrinho.resumo({ agora: agora });
    if (!resumoAtual.itens.length) {
      return renderVazio(main, null);
    }

    var chaveVista = resumoAtual.chave;
    var pagamentoAtual = 'pix';
    var atualizacaoInterna = false;
    var confirmando = false;
    var avisoOutraAba = false;
    var precosAceitosTotal = null;
    var erroGenerico = null;
    var errosAtuais = [];
    var htmlAlertasAnterior = '';

    var ufOptionsHtml = '<option value="">Selecione o estado</option>' +
      UFS.map(function (u) { return '<option value="' + u[0] + '">' + u[0] + ' — ' + esc(u[1]) + '</option>'; }).join('');

    var raiz = document.createElement('div');
    raiz.className = 'container checkout';
    raiz.innerHTML =
      '<div class="checkout__abertura">' +
      ' <h1>Finalizar pedido</h1>' +
      ' <p class="checkout__subtitulo">Preencha seus dados de contato, entrega e pagamento. Depois de confirmar, você envia a arte das embalagens na próxima tela.</p>' +
      '</div>' +
      '<div class="checkout__alertas" data-alertas-checkout></div>' +
      '<div class="checkout__layout">' +
      ' <div class="checkout__principal">' +
      '  <section class="checkout-acordeao" aria-label="Resumo do pedido">' +
      '   <button type="button" class="checkout-acordeao__gatilho" aria-expanded="false" aria-controls="checkout-resumo-movel" data-acordeao-gatilho>' +
      '    <span class="checkout-acordeao__rotulo" data-acordeao-texto></span>' +
      '    <span class="checkout-acordeao__seta" aria-hidden="true">' + ic('seta-baixo') + '</span>' +
      '   </button>' +
      '   <div class="checkout-acordeao__painel" id="checkout-resumo-movel" hidden data-resumo-movel></div>' +
      '  </section>' +
      '  <form class="checkout-form" novalidate data-checkout-form>' +
      '   <div class="checkout-erros-caixa" data-resumo-erros></div>' +
      '   <section class="checkout-bloco" aria-labelledby="chk-sec-contato">' +
      '    <div class="checkout-bloco__topo">' +
      '     <h2 class="checkout-bloco__titulo" id="chk-sec-contato">Contato</h2>' +
      '     <p class="checkout-bloco__nota">Sem senha nem cadastro. Enviamos a prova digital e os avisos de entrega para estes dados.</p>' +
      '    </div>' +
      htmlCampo({
        id: 'chk-nome', nome: 'nome', rotulo: 'Nome completo',
        autocomplete: 'name',
        ajuda: 'Nome de quem vai acompanhar o pedido e aprovar a arte.'
      }) +
      '    <div class="checkout-grade checkout-grade--2 checkout-grade--fim">' +
      htmlCampo({
        id: 'chk-email', nome: 'email', tipo: 'email', inputmode: 'email', rotulo: 'E-mail',
        autocomplete: 'email', placeholder: 'nome@empresa.com.br',
        ajuda: 'Usado para enviar o número do pedido e a prova da arte.'
      }) +
      htmlCampo({
        id: 'chk-telefone', nome: 'telefone', tipo: 'tel', inputmode: 'tel', rotulo: 'Telefone ou WhatsApp',
        autocomplete: 'tel', placeholder: '(11) 90000-0000', maxlength: '16',
        ajuda: 'DDD + número. Usamos só se precisar falar sobre a arte ou a entrega.'
      }) +
      '    </div>' +
      '   </section>' +
      '   <section class="checkout-bloco" aria-labelledby="chk-sec-endereco">' +
      '    <div class="checkout-bloco__topo">' +
      '     <h2 class="checkout-bloco__titulo" id="chk-sec-endereco">Endereço de entrega</h2>' +
      '     <p class="checkout-bloco__nota">O CEP já vem do carrinho. Alterar o CEP recalcula o frete, as datas e o corte da arte.</p>' +
      '    </div>' +
      '    <div class="checkout-cep-wrap">' +
      '     <div data-cep-alvo></div>' +
      '     <p class="checkout-cep-status" data-cep-status></p>' +
      '    </div>' +
      htmlCampo({
        id: 'chk-rua', nome: 'rua', rotulo: 'Rua ou avenida',
        autocomplete: 'street-address',
        ajuda: 'Nome do logradouro onde as embalagens serão entregues.'
      }) +
      '    <div class="checkout-grade checkout-grade--numero">' +
      htmlCampo({
        id: 'chk-numero', nome: 'numero', rotulo: 'Número',
        autocomplete: 'off',
        ajuda: 'Digite "S/N" se não houver número.'
      }) +
      htmlCampo({
        id: 'chk-complemento', nome: 'complemento', rotulo: 'Complemento', opcional: true,
        autocomplete: 'address-line2',
        ajuda: 'Apartamento, sala, galpão ou referência.'
      }) +
      '    </div>' +
      htmlCampo({
        id: 'chk-bairro', nome: 'bairro', rotulo: 'Bairro',
        autocomplete: 'address-level3',
        ajuda: 'Bairro ou distrito do endereço de entrega.'
      }) +
      '    <div class="checkout-grade checkout-grade--cidade checkout-grade--fim">' +
      htmlCampo({
        id: 'chk-cidade', nome: 'cidade', rotulo: 'Cidade',
        autocomplete: 'address-level2',
        ajuda: 'Município de destino da entrega.'
      }) +
      htmlCampo({
        id: 'chk-uf', nome: 'uf', tipo: 'select', rotulo: 'UF',
        autocomplete: 'address-level1', opcoesHtml: ufOptionsHtml,
        ajuda: 'Estado de destino.'
      }) +
      '    </div>' +
      '   </section>' +
      '   <section class="checkout-bloco checkout-pagamento" aria-labelledby="chk-sec-pagamento">' +
      '    <div class="checkout-bloco__topo">' +
      '     <h2 class="checkout-bloco__titulo" id="chk-sec-pagamento">Pagamento</h2>' +
      '     <p class="checkout-bloco__nota">Escolha a forma de pagamento simulada para registrar o pedido.</p>' +
      '    </div>' +
      '    <div data-pagamento-grupo></div>' +
      '    <div class="checkout-boleto-aviso checkout-boleto-aviso--neutro" data-boleto-aviso>' +
      '     ' + C().alerta('aviso', '', 'Com boleto, a produção começa depois da compensação (até 2 dias úteis).') +
      '    </div>' +
      '    <p class="checkout-demo-nota">' + ic('info') + '<span>Pagamento de demonstração: este protótipo não cobra valores reais e não solicita dados de cartão.</span></p>' +
      '   </section>' +
      '   <div class="checkout-final">' +
      '    <p class="checkout-final__bloqueio" data-bloqueio-inline hidden></p>' +
      '    <button type="submit" class="botao botao--primario botao--bloco checkout-final__botao" data-btn-confirmar><span class="botao__giro" aria-hidden="true"></span><span data-btn-confirmar-texto>Confirmar pedido</span></button>' +
      '    <ul class="checkout-confianca" aria-label="Informações de segurança e atendimento">' +
      '     <li>' + ic('check') + '<span><strong>Prova digital antes de imprimir:</strong> você confere e aprova a arte antes de a produção começar.</span></li>' +
      '     <li>' + ic('info') + '<span><strong>Dados fictícios do protótipo:</strong> preços, prazos e pagamento são exemplos para demonstração.</span></li>' +
      '     <li>' + ic('whatsapp') + '<span><strong>Atendimento por WhatsApp:</strong> precisa de ajuda? <a href="' + esc(PG.empresa.whatsapp_link) + '" target="_blank" rel="noopener">Falar no ' + esc(PG.empresa.whatsapp) + '<span class="visualmente-oculto"> (abre em nova aba)</span></a>.</span></li>' +
      '    </ul>' +
      '   </div>' +
      '  </form>' +
      ' </div>' +
      ' <aside class="checkout__resumo-coluna" aria-labelledby="chk-resumo-titulo">' +
      '  <div class="checkout-resumo">' +
      '   <div class="checkout-resumo__topo">' +
      '    <h2 class="checkout-resumo__titulo" id="chk-resumo-titulo">Resumo do pedido</h2>' +
      '    <p class="checkout-resumo__contagem" data-resumo-contagem></p>' +
      '   </div>' +
      '   <div class="checkout-resumo__corpo" data-resumo-desktop></div>' +
      '  </div>' +
      ' </aside>' +
      '</div>';

    main.appendChild(raiz);

    // Referências do DOM
    var alertasEl = raiz.querySelector('[data-alertas-checkout]');
    var acordeaoBtn = raiz.querySelector('[data-acordeao-gatilho]');
    var acordeaoTexto = raiz.querySelector('[data-acordeao-texto]');
    var resumoMovelEl = raiz.querySelector('[data-resumo-movel]');
    var resumoDesktopEl = raiz.querySelector('[data-resumo-desktop]');
    var resumoContagemEl = raiz.querySelector('[data-resumo-contagem]');
    var formEl = raiz.querySelector('[data-checkout-form]');
    var resumoErrosEl = raiz.querySelector('[data-resumo-erros]');
    var cepAlvo = raiz.querySelector('[data-cep-alvo]');
    var cepStatusEl = raiz.querySelector('[data-cep-status]');
    var pagamentoAlvo = raiz.querySelector('[data-pagamento-grupo]');
    var boletoAvisoEl = raiz.querySelector('[data-boleto-aviso]');
    var bloqueioInlineEl = raiz.querySelector('[data-bloqueio-inline]');
    var btnConfirmar = raiz.querySelector('[data-btn-confirmar]');
    var btnConfirmarTexto = raiz.querySelector('[data-btn-confirmar-texto]');
    var telInput = raiz.querySelector('#chk-telefone');

    // Montar campo CEP do DS (recalcula frete, datas e corte ao completar 8 dígitos)
    var campoCep = C().campoCep({
      id: 'chk-cep',
      rotulo: 'CEP',
      ajuda: 'Só os 8 números; o traço entra sozinho. Mudar o CEP recalcula o frete e a data.',
      valor: resumoAtual.cep || '',
      aoEnviar: aoMudarCep
    });
    cepAlvo.appendChild(campoCep);

    // Também trata o evento change (útil para preenchimento automático ou scripts)
    campoCep.input.addEventListener('change', function () {
      var cepNorm = normalizarCep(campoCep.input.value);
      if (cepNorm && cepNorm !== resumoAtual.cep) aoMudarCep(cepNorm);
    });

    // Montar radiogroup de pagamento simulado (sem campos reais de cartão)
    var grupoPagamento = C().grupoOpcoes({
      id: 'chk-pagamento',
      legenda: 'Forma de pagamento',
      valor: pagamentoAtual,
      opcoes: PAGAMENTOS,
      aoEscolher: function (valor) {
        pagamentoAtual = valor;
        limparAvisoPrecoAceito();
        boletoAvisoEl.classList.toggle('checkout-boleto-aviso--neutro', valor !== 'boleto');
        if (valor === 'boleto') {
          C().anunciar('Boleto bancário selecionado. Com boleto, a produção começa depois da compensação (até 2 dias úteis).');
        } else {
          C().anunciar((NOME_PAGAMENTO[valor] || valor) + ' selecionado.');
        }
      }
    });
    pagamentoAlvo.appendChild(grupoPagamento);

    // Acordeão do resumo (< 1024 px)
    acordeaoBtn.addEventListener('click', function () {
      var aberto = acordeaoBtn.getAttribute('aria-expanded') === 'true';
      acordeaoBtn.setAttribute('aria-expanded', String(!aberto));
      resumoMovelEl.hidden = aberto;
      atualizarTextoAcordeao();
    });

    // Máscara suave de telefone
    telInput.addEventListener('input', function () {
      var formatado = formatarTelefone(telInput.value);
      if (telInput.value !== formatado) telInput.value = formatado;
    });

    // ---------------------------------------------------------------- atualização de resumo, CEP e alertas
    function limparAvisoPrecoAceito() {
      if (precosAceitosTotal == null) return;
      precosAceitosTotal = null;
      atualizarAlertas(false);
    }

    function definirEstadoConfirmando(ativo) {
      confirmando = !!ativo;
      if (ativo) {
        btnConfirmarTexto.textContent = 'Confirmando…';
        btnConfirmar.setAttribute('aria-busy', 'true');
        btnConfirmar.setAttribute('aria-disabled', 'true');
      } else {
        btnConfirmarTexto.textContent = 'Confirmar pedido';
        btnConfirmar.removeAttribute('aria-busy');
        if (bloqueioInlineEl.hidden) btnConfirmar.removeAttribute('aria-disabled');
      }
    }

    function atualizarTextoAcordeao() {
      var aberto = acordeaoBtn.getAttribute('aria-expanded') === 'true';
      var prefixo = aberto ? 'Ocultar resumo do pedido' : 'Ver resumo do pedido';
      var metaPartes = [];
      if (resumoAtual.ultima_entrega) {
        metaPartes.push('entrega até ' + U().data(resumoAtual.ultima_entrega));
      }
      if (resumoAtual.remessas > 0) {
        metaPartes.push(plural(resumoAtual.remessas, 'remessa', 'remessas'));
      }
      acordeaoTexto.innerHTML =
        '<span class="checkout-acordeao__titulo">' + esc(prefixo + ' · ' + U().moeda(resumoAtual.totais.total)) + '</span>' +
        (metaPartes.length ? '<span class="checkout-acordeao__meta">' + esc(' · ' + metaPartes.join(' · ')) + '</span>' : '');
    }

    function atualizarStatusCep() {
      var semEntrega = resumoAtual.itens.filter(function (x) { return x.sem_entrega; });
      cepStatusEl.className = 'checkout-cep-status';
      if (!resumoAtual.cep_valido) {
        cepStatusEl.textContent = 'Digite os 8 números do CEP para calcular o frete.';
      } else if (semEntrega.length) {
        cepStatusEl.classList.add('checkout-cep-status--erro');
        cepStatusEl.textContent = 'Sem entrega disponível para o CEP ' + resumoAtual.cep + '.';
      } else if (resumoAtual.ultima_entrega) {
        cepStatusEl.classList.add('checkout-cep-status--ok');
        cepStatusEl.textContent = 'Transporte + taxa de produção: ' + U().moeda(resumoAtual.totais.frete) +
          ' · última entrega prevista em ' + U().dataLonga(resumoAtual.ultima_entrega) + '.';
      } else {
        cepStatusEl.textContent = 'CEP ' + resumoAtual.cep + ' aplicado.';
      }
    }

    function itensComPrecoMudado(res) {
      return (res.itens || []).filter(function (x) { return x.preco_mudou; });
    }

    function itensSemEntrega(res) {
      return (res.itens || []).filter(function (x) { return x.sem_entrega; });
    }

    function itensComErro(res) {
      return (res.itens || []).filter(function (x) { return !!x.erro; });
    }

    function atualizarAlertas(forcarRoleAlert) {
      var blocos = [];
      var precoMudou = itensComPrecoMudado(resumoAtual);
      var semEntrega = itensSemEntrega(resumoAtual);
      var comErro = itensComErro(resumoAtual);

      if (avisoOutraAba) {
        blocos.push(
          C().alerta(
            'aviso',
            'O carrinho mudou em outra aba',
            'Recarregamos o resumo com os itens e valores atuais. Confira antes de confirmar o pedido.',
            '',
            'role="status" tabindex="-1" data-alerta-outra-aba'
          )
        );
      }

      if (precoMudou.length) {
        var listaPrecos = precoMudou.map(function (x) {
          var it = x.item;
          var partes = [];
          if (x.preco_atual != null) {
            partes.push('de <span class="checkout-alerta-antigo preco">' + esc(U().moeda(it.preco_produto)) + '</span> para <strong class="preco">' + esc(U().moeda(x.preco_atual)) + '</strong>');
          }
          if (x.preco_servicos_atual != null) {
            partes.push('serviços de <span class="checkout-alerta-antigo preco">' + esc(U().moeda(it.preco_servicos)) + '</span> para <strong class="preco">' + esc(U().moeda(x.preco_servicos_atual)) + '</strong>');
          }
          return '<li>' + esc(it.produto_nome) + ' (' + esc(U().numero(it.quantidade)) + ' un.): ' + partes.join('; ') + '.</li>';
        }).join('');
        var tituloPreco = precoMudou.length === 1
          ? 'O preço de 1 item mudou desde que entrou no carrinho'
          : 'O preço de ' + precoMudou.length + ' itens mudou desde que entraram no carrinho';
        blocos.push(
          '<div class="alerta alerta--aviso" role="status" tabindex="-1" data-alerta-preco>' +
          ' ' + ic('aviso') +
          ' <div>' +
          '  <p class="alerta__titulo">' + esc(tituloPreco) + '</p>' +
          '  <p>Aceite os novos preços para continuar com o pedido.</p>' +
          '  <ul class="checkout-alerta-lista">' + listaPrecos + '</ul>' +
          '  <div class="alerta__acoes"><button type="button" class="botao botao--secundario botao--compacto" data-aceitar-precos>Aceitar novos preços</button></div>' +
          ' </div>' +
          '</div>'
        );
      } else if (precosAceitosTotal != null) {
        blocos.push(
          C().alerta(
            'sucesso',
            '',
            'Preços aceitos. Total agora: <strong class="preco">' + esc(U().moeda(precosAceitosTotal)) + '</strong>',
            '',
            'data-alerta-preco-aceito'
          )
        );
      }

      if (semEntrega.length) {
        var nomes = semEntrega.map(function (x) { return x.item.produto_nome; });
        var textoSemEntrega = (nomes.length === 1
          ? esc(nomes[0]) + ' não tem entrega disponível para o CEP ' + esc(resumoAtual.cep || '') + '.'
          : esc(nomes.join(', ')) + ' não têm entrega disponível para o CEP ' + esc(resumoAtual.cep || '') + '.') +
          ' Informe outro CEP, revise o carrinho ou peça um orçamento para combinarmos o envio.';
        blocos.push(
          C().alerta(
            'erro',
            'Não é possível confirmar com item sem entrega',
            textoSemEntrega,
            '<a class="botao botao--texto" href="#/orcamento">Pedir orçamento</a><a class="botao botao--texto" href="#/carrinho">Voltar ao carrinho</a>',
            'role="status" tabindex="-1" data-alerta-bloqueio'
          )
        );
      }

      if (comErro.length) {
        blocos.push(
          C().alerta(
            'erro',
            'Há um item no carrinho que precisa de revisão',
            'Um ou mais itens não podem ser finalizados com a configuração atual. Volte ao carrinho para ajustar.',
            '<a class="botao botao--texto" href="#/carrinho">Revisar carrinho</a>',
            'role="status" tabindex="-1" data-alerta-bloqueio'
          )
        );
      }

      if (erroGenerico) {
        blocos.push(
          C().alerta('erro', 'Não foi possível confirmar o pedido', esc(erroGenerico), '', 'role="status" tabindex="-1" data-alerta-bloqueio')
        );
      }

      // Só troca o HTML se mudou: evita refazer o nó (e perder o foco ou repetir o anúncio) a cada recálculo
      var htmlAlertas = blocos.join('');
      if (htmlAlertas !== htmlAlertasAnterior) {
        alertasEl.innerHTML = htmlAlertas;
        htmlAlertasAnterior = htmlAlertas;
      }

      // Estado visual do botão primário e motivo inline perto do botão
      var bloqueioTexto = '';
      var bloqueioErro = false;
      if (precoMudou.length) {
        bloqueioTexto = 'Aceite os novos preços no aviso acima para liberar a confirmação do pedido.';
      } else if (semEntrega.length) {
        bloqueioTexto = 'Confirmação bloqueada: há item sem entrega disponível para o CEP ' + (resumoAtual.cep || '') + '.';
        bloqueioErro = true;
      } else if (comErro.length) {
        bloqueioTexto = 'Confirmação bloqueada: volte ao carrinho para corrigir o item com erro.';
        bloqueioErro = true;
      }

      if (bloqueioTexto) {
        bloqueioInlineEl.textContent = bloqueioTexto;
        bloqueioInlineEl.className = 'checkout-final__bloqueio' + (bloqueioErro ? ' checkout-final__bloqueio--erro' : '');
        bloqueioInlineEl.hidden = false;
        btnConfirmar.setAttribute('aria-disabled', 'true');
        btnConfirmar.setAttribute('aria-describedby', 'chk-bloqueio-inline');
        bloqueioInlineEl.id = 'chk-bloqueio-inline';
      } else {
        bloqueioInlineEl.textContent = '';
        bloqueioInlineEl.hidden = true;
        if (!confirmando) btnConfirmar.removeAttribute('aria-disabled');
        btnConfirmar.removeAttribute('aria-describedby');
      }
    }

    function atualizarResumoEAlertas(forcarRoleAlert) {
      var html = htmlCorpoResumo(resumoAtual, agora);
      resumoDesktopEl.innerHTML = html;
      resumoMovelEl.innerHTML = html;
      resumoContagemEl.textContent = plural(resumoAtual.itens.length, 'item', 'itens') +
        (resumoAtual.remessas ? ' · ' + plural(resumoAtual.remessas, 'remessa', 'remessas') : '');
      atualizarTextoAcordeao();
      atualizarStatusCep();
      atualizarAlertas(forcarRoleAlert);
    }

    function aoMudarCep(cepNorm) {
      var antes = resumoAtual.cep;
      atualizacaoInterna = true;
      try {
        PG.Carrinho.definirCep(cepNorm);
      } finally {
        atualizacaoInterna = false;
      }
      agora = new Date();
      resumoAtual = PG.Carrinho.resumo({ agora: agora });
      chaveVista = resumoAtual.chave;
      avisoOutraAba = false;
      precosAceitosTotal = null;
      erroGenerico = null;
      atualizarResumoEAlertas(false);
      if (errosAtuais.length) revalidarAposCorrecao();
      if (cepNorm !== antes) {
        if (itensSemEntrega(resumoAtual).length) {
          C().anunciar('Não há entrega disponível para o CEP ' + cepNorm + '.');
        } else if (resumoAtual.ultima_entrega) {
          C().anunciar('Frete recalculado para ' + cepNorm + ': total ' + U().moeda(resumoAtual.totais.total) +
            ', última entrega prevista em ' + U().dataLonga(resumoAtual.ultima_entrega) + '.');
        } else {
          C().anunciar('CEP atualizado para ' + cepNorm + '.');
        }
      }
    }

    // Aceitar novos preços
    alertasEl.addEventListener('click', function (ev) {
      var btn = ev.target.closest('[data-aceitar-precos]');
      if (!btn) return;
      var pendentes = itensComPrecoMudado(resumoAtual);
      if (!pendentes.length) return;
      atualizacaoInterna = true;
      try {
        pendentes.forEach(function (x) { PG.Carrinho.aceitarPrecoAtual(x.item.id); });
      } finally {
        atualizacaoInterna = false;
      }
      agora = new Date();
      resumoAtual = PG.Carrinho.resumo({ agora: agora });
      chaveVista = resumoAtual.chave;
      avisoOutraAba = false;
      erroGenerico = null;
      precosAceitosTotal = resumoAtual.totais.total;
      atualizarResumoEAlertas(false);
      C().anunciar('Preços aceitos. Total agora: ' + U().moeda(resumoAtual.totais.total) + '.');
      // Devolve foco de forma útil sem deixar cair no body
      var primeiroVazio = validarCamposSomenteLeitura()[0];
      rolarEFocar(primeiroVazio ? primeiroVazio.el : btnConfirmar);
    });

    // ---------------------------------------------------------------- validação do formulário
    var REGRAS_CAMPOS = [
      {
        id: 'chk-nome',
        rotulo: 'Nome completo',
        validar: function (v) {
          if (!v) return 'Digite o seu nome completo.';
          if (v.length < 2) return 'Digite pelo menos 2 letras no nome.';
          return null;
        }
      },
      {
        id: 'chk-email',
        rotulo: 'E-mail',
        validar: function (v) {
          if (!v) return 'Digite o seu e-mail para receber o número do pedido e a prova da arte.';
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) return 'Digite um e-mail válido, com @ e domínio (por exemplo, nome@empresa.com.br).';
          return null;
        }
      },
      {
        id: 'chk-telefone',
        rotulo: 'Telefone ou WhatsApp',
        validar: function (v) {
          var d = v.replace(/\D/g, '');
          if (!d) return 'Digite o telefone com DDD.';
          if (d.length < 10 || d.length > 11) return 'Digite o DDD e o número completo (10 ou 11 dígitos).';
          return null;
        }
      },
      {
        id: 'chk-cep',
        rotulo: 'CEP',
        ehCep: true,
        validar: function (v) {
          var d = v.replace(/\D/g, '');
          if (!d) return 'Digite o CEP de entrega (8 números).';
          if (d.length !== 8) return 'O CEP tem 8 números; faltam ' + (8 - d.length) + '.';
          return null;
        }
      },
      {
        id: 'chk-rua',
        rotulo: 'Rua ou avenida',
        validar: function (v) { return v ? null : 'Digite o nome da rua ou avenida.'; }
      },
      {
        id: 'chk-numero',
        rotulo: 'Número',
        validar: function (v) { return v ? null : 'Digite o número do endereço ou "S/N".'; }
      },
      {
        id: 'chk-bairro',
        rotulo: 'Bairro',
        validar: function (v) { return v ? null : 'Digite o bairro.'; }
      },
      {
        id: 'chk-cidade',
        rotulo: 'Cidade',
        validar: function (v) { return v ? null : 'Digite a cidade.'; }
      },
      {
        id: 'chk-uf',
        rotulo: 'UF',
        validar: function (v) { return v ? null : 'Escolha o estado (UF).'; }
      }
    ];

    function aplicarErroCampo(regra, msg) {
      var el = raiz.querySelector('#' + regra.id);
      if (!el) return;
      var ajudaId = regra.id + '-ajuda';
      var erroId = regra.id + '-erro';
      var campoEl = el.closest('.campo');
      if (campoEl) campoEl.classList.toggle('campo--erro', !!msg);
      el.setAttribute('aria-invalid', msg ? 'true' : 'false');
      el.setAttribute('aria-describedby', ajudaId + (msg ? ' ' + erroId : ''));
      var erroSpan = raiz.querySelector('#' + erroId + ' span');
      if (erroSpan) erroSpan.textContent = msg || '';
    }

    function validarCamposSomenteLeitura() {
      var lista = [];
      REGRAS_CAMPOS.forEach(function (regra) {
        var el = raiz.querySelector('#' + regra.id);
        if (!el) return;
        var msg = regra.validar(String(el.value || '').trim());
        if (msg) lista.push({ id: regra.id, rotulo: regra.rotulo, mensagem: msg, el: el });
      });
      return lista;
    }

    function renderizarResumoErros(erros, anunciarResumo) {
      errosAtuais = erros;
      if (!erros.length) {
        resumoErrosEl.innerHTML = '';
        return;
      }
      var titulo = erros.length === 1
        ? 'Confira 1 campo antes de confirmar'
        : 'Confira ' + erros.length + ' campos antes de confirmar';
      var itens = erros.map(function (e) {
        return '<li><a href="#' + esc(e.id) + '" data-ir-campo="' + esc(e.id) + '">' + esc(e.rotulo) + ': ' + esc(e.mensagem) + '</a></li>';
      }).join('');
      var caixa = resumoErrosEl.querySelector('.checkout-erros');
      if (caixa && !anunciarResumo) {
        // correção campo a campo: atualiza a lista no mesmo nó, sem novo anúncio
        var tituloEl = caixa.querySelector('#chk-erros-titulo'), listaEl = caixa.querySelector('.checkout-erros__lista');
        if (tituloEl && listaEl) {
          if (tituloEl.textContent !== titulo) tituloEl.textContent = titulo;
          if (listaEl.innerHTML !== itens) listaEl.innerHTML = itens;
          return;
        }
      }
      // role="alert" só no envio do formulário; o foco vai ao primeiro campo com erro, então não há anunciar() extra
      resumoErrosEl.innerHTML =
        '<div class="alerta alerta--erro checkout-erros"' + (anunciarResumo ? ' role="alert"' : '') + ' aria-labelledby="chk-erros-titulo">' +
        ' ' + ic('erro') +
        ' <div>' +
        '  <h2 class="alerta__titulo checkout-erros__titulo" id="chk-erros-titulo">' + esc(titulo) + '</h2>' +
        '  <ul class="checkout-erros__lista">' + itens + '</ul>' +
        ' </div>' +
        '</div>';
    }

    function validarFormularioCompleto() {
      var erros = [];
      REGRAS_CAMPOS.forEach(function (regra) {
        var el = raiz.querySelector('#' + regra.id);
        if (!el) return;
        var msg = regra.validar(String(el.value || '').trim());
        aplicarErroCampo(regra, msg);
        if (msg) erros.push({ id: regra.id, rotulo: regra.rotulo, mensagem: msg, el: el });
      });
      return erros;
    }

    function revalidarAposCorrecao() {
      if (!errosAtuais.length) return;
      var restantes = [];
      REGRAS_CAMPOS.forEach(function (regra) {
        var el = raiz.querySelector('#' + regra.id);
        if (!el) return;
        var estavaComErro = errosAtuais.some(function (e) { return e.id === regra.id; });
        var msg = regra.validar(String(el.value || '').trim());
        if (estavaComErro) aplicarErroCampo(regra, msg);
        if (estavaComErro && msg) restantes.push({ id: regra.id, rotulo: regra.rotulo, mensagem: msg, el: el });
      });
      renderizarResumoErros(restantes, false);
    }

    // Links do resumo de erros focam o campo sem disparar o roteador por hash
    resumoErrosEl.addEventListener('click', function (ev) {
      var link = ev.target.closest('[data-ir-campo]');
      if (!link) return;
      ev.preventDefault();
      var alvo = raiz.querySelector('#' + link.getAttribute('data-ir-campo'));
      rolarEFocar(alvo);
    });

    // Limpa erro do campo assim que o usuário corrige
    formEl.addEventListener('input', function (ev) {
      limparAvisoPrecoAceito();
      var alvo = ev.target;
      if (!alvo || !alvo.id) return;
      var regra = REGRAS_CAMPOS.filter(function (r) { return r.id === alvo.id; })[0];
      if (!regra) return;
      var campoEl = alvo.closest('.campo');
      if (campoEl && campoEl.classList.contains('campo--erro')) {
        var msg = regra.validar(String(alvo.value || '').trim());
        if (!msg) {
          aplicarErroCampo(regra, null);
          revalidarAposCorrecao();
        }
      }
    });
    formEl.addEventListener('change', function (ev) {
      limparAvisoPrecoAceito();
      var alvo = ev.target;
      if (!alvo || !alvo.id) return;
      var regra = REGRAS_CAMPOS.filter(function (r) { return r.id === alvo.id; })[0];
      if (!regra) return;
      var campoEl = alvo.closest('.campo');
      if (campoEl && campoEl.classList.contains('campo--erro')) {
        var msg = regra.validar(String(alvo.value || '').trim());
        if (!msg) {
          aplicarErroCampo(regra, null);
          revalidarAposCorrecao();
        }
      }
    });

    // ---------------------------------------------------------------- coleta e confirmação
    function coletarDados(cepNorm) {
      var ler = function (id) { var el = raiz.querySelector('#' + id); return el ? String(el.value || '').trim() : ''; };
      return {
        cep: cepNorm,
        contato: {
          nome: ler('chk-nome'),
          email: ler('chk-email'),
          telefone: ler('chk-telefone')
        },
        endereco: {
          cep: cepNorm,
          rua: ler('chk-rua'),
          numero: ler('chk-numero'),
          complemento: ler('chk-complemento'),
          bairro: ler('chk-bairro'),
          cidade: ler('chk-cidade'),
          uf: ler('chk-uf')
        },
        pagamento: {
          codigo: pagamentoAtual,
          metodo: pagamentoAtual,
          nome: NOME_PAGAMENTO[pagamentoAtual] || pagamentoAtual,
          simulado: true
        }
      };
    }

    function focarAlertaBloqueio() {
      var alvo = alertasEl.querySelector('[data-aceitar-precos], [data-alerta-outra-aba], [data-alerta-bloqueio], [data-alerta-preco]');
      rolarEFocar(alvo);
    }

    function tratarCarrinhoMudou() {
      agora = new Date();
      var novo = PG.Carrinho.resumo({ agora: agora });
      if (!novo.itens.length) {
        renderVazio(main, {
          titulo: 'O carrinho mudou em outra aba',
          texto: 'Os itens foram removidos ou finalizados em outra aba.'
        });
        C().anunciar('O carrinho mudou em outra aba e agora está vazio.');
        return;
      }
      resumoAtual = novo;
      chaveVista = novo.chave;
      avisoOutraAba = true;
      precosAceitosTotal = null;
      erroGenerico = null;
      if (novo.cep && campoCep.input.value !== novo.cep) campoCep.input.value = novo.cep;
      atualizarResumoEAlertas(true);
      focarAlertaBloqueio();
    }

    formEl.addEventListener('submit', function (ev) {
      ev.preventDefault();
      if (confirmando) return;
      var tinhaAviso = precosAceitosTotal != null || !!erroGenerico;
      erroGenerico = null;
      precosAceitosTotal = null;
      if (tinhaAviso) atualizarAlertas(false);

      // 1. Valida formulário; no erro, resumo no topo e foco no primeiro campo com erro
      var erros = validarFormularioCompleto();
      if (erros.length) {
        renderizarResumoErros(erros, true);
        rolarEFocar(erros[0].el);
        return;
      }
      renderizarResumoErros([], false);

      var cepNorm = normalizarCep(campoCep.input.value);
      if (cepNorm && cepNorm !== resumoAtual.cep && PG.Carrinho.ler().chave === chaveVista) {
        atualizacaoInterna = true;
        try { PG.Carrinho.definirCep(cepNorm); } finally { atualizacaoInterna = false; }
        agora = new Date();
        resumoAtual = PG.Carrinho.resumo({ agora: agora });
        chaveVista = resumoAtual.chave;
        atualizarResumoEAlertas(false);
      }
      var dados = coletarDados(cepNorm);

      // 2. Idempotência: se esta mesma chave já gerou pedido (ex.: outra aba ou reenvio), vai ao mesmo pedido
      var pedidosExistentes = PG.Estado.ler('pedidos', null);
      if (pedidosExistentes && pedidosExistentes.porChave && pedidosExistentes.porChave[chaveVista]) {
        definirEstadoConfirmando(true);
        try {
          var resDup = PG.Carrinho.confirmarPedido(dados, chaveVista);
          if (resDup && resDup.pedido && resDup.pedido.numero) {
            PG.Rotas.ir('#/pedido/' + encodeURIComponent(resDup.pedido.numero), { substituir: true });
            return;
          }
          definirEstadoConfirmando(false);
          erroGenerico = 'Não conseguimos confirmar agora. Tente de novo.';
          atualizarAlertas(true);
          focarAlertaBloqueio();
          return;
        } catch (errDup) {
          definirEstadoConfirmando(false);
          if (errDup && errDup.codigo === 'carrinho_mudou') {
            tratarCarrinhoMudou();
            return;
          }
          if (errDup && errDup.codigo === 'carrinho_bloqueado') {
            resumoAtual = PG.Carrinho.resumo({ cep: cepNorm, agora: new Date() });
            chaveVista = resumoAtual.chave;
            atualizarResumoEAlertas(true);
            focarAlertaBloqueio();
            return;
          }
          erroGenerico = 'Não conseguimos confirmar agora. Tente de novo.';
          atualizarAlertas(true);
          focarAlertaBloqueio();
          return;
        }
      }

      // 3. Revalida preço e bloqueios antes de confirmar
      agora = new Date();
      var conferido = PG.Carrinho.resumo({ cep: cepNorm, agora: agora });
      if (itensComPrecoMudado(conferido).length) {
        resumoAtual = conferido;
        atualizarResumoEAlertas(true);
        focarAlertaBloqueio();
        return;
      }

      if (conferido.chave === chaveVista && !conferido.pode_finalizar) {
        resumoAtual = conferido;
        atualizarResumoEAlertas(true);
        focarAlertaBloqueio();
        return;
      }

      // 4. Confirma atômica e idempotentemente com a chave vista
      definirEstadoConfirmando(true);
      atualizacaoInterna = true;
      try {
        var resultado = PG.Carrinho.confirmarPedido(dados, chaveVista);
        if (resultado && resultado.pedido && resultado.pedido.numero) {
          PG.Rotas.ir('#/pedido/' + encodeURIComponent(resultado.pedido.numero), { substituir: true });
          return;
        }
        definirEstadoConfirmando(false);
        erroGenerico = 'Não conseguimos confirmar agora. Tente de novo.';
        atualizarAlertas(true);
        focarAlertaBloqueio();
      } catch (err) {
        definirEstadoConfirmando(false);
        if (err && err.codigo === 'carrinho_mudou') {
          tratarCarrinhoMudou();
          return;
        }
        if (err && err.codigo === 'carrinho_bloqueado') {
          resumoAtual = PG.Carrinho.resumo({ cep: cepNorm, agora: new Date() });
          chaveVista = resumoAtual.chave;
          atualizarResumoEAlertas(true);
          focarAlertaBloqueio();
          return;
        }
        erroGenerico = 'Não conseguimos confirmar agora. Tente de novo.';
        atualizarAlertas(true);
        focarAlertaBloqueio();
      } finally {
        atualizacaoInterna = false;
      }
    });

    // Sincroniza mudança local externa (ex.: simularPrecoAntigo no console), preservando chaveVista para detectar carrinho_mudou de outra aba
    var desligarEstado = PG.Estado.aoMudar(function (chave, valor, deOutraAba) {
      if (chave !== 'carrinho' || atualizacaoInterna || !raiz.isConnected || confirmando) return;
      if (deOutraAba) return;
      agora = new Date();
      var novo = PG.Carrinho.resumo({ agora: agora });
      if (!novo.itens.length) {
        renderVazio(main, null);
        return;
      }
      if (itensComPrecoMudado(novo).length) {
        resumoAtual = novo;
        chaveVista = novo.chave;
        precosAceitosTotal = null;
        atualizarResumoEAlertas(true);
        C().anunciar('O preço de um item mudou. Confira e clique em Aceitar novos preços.');
      }
    });
    if (PG.App && PG.App.aoSairDaRota) {
      PG.App.aoSairDaRota(function () { desligarEstado(); });
    }

    // Pintura inicial completa no mesmo quadro (sem salto de layout)
    atualizarResumoEAlertas(false);

    return {
      titulo: 'Finalizar pedido',
      descricao: 'Preencha contato, endereço de entrega e pagamento para confirmar o seu pedido na PG Embalagem.'
    };
  }

  PG.Rotas.registrar('/checkout', {
    nome: 'checkout',
    titulo: 'Finalizar pedido',
    descricao: 'Preencha contato, endereço de entrega e pagamento para confirmar o seu pedido na PG Embalagem.',
    cabecalhoEnxuto: { html: CABECALHO_ENXUTO_HTML },
    render: render
  });
})();
