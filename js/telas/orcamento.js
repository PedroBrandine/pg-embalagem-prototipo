/* Tela de pedido de orçamento (#/orcamento): formulário B2B, ficha da configuração vinda de produto,
   pré-preenchimento por catálogo ou assunto, validação acessível, confirmação na própria tela e texto de apoio. */
(function () {
  'use strict';

  var C = function () { return PG.Componentes; };
  var U = function () { return PG.App.Util; };
  var R = function () { return PG.regras; };
  var esc = function (s) { return C().esc(s); };
  var ic = function (n) { return C().icone(n); };

  var fmtDiaSP = null;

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

  function valorUnico(v) {
    if (Array.isArray(v)) return v[0] == null ? '' : String(v[0]);
    return v == null ? '' : String(v);
  }

  function listaQuery(v) {
    if (v == null) return [];
    return [].concat(v).map(function (x) { return String(x == null ? '' : x).trim(); }).filter(Boolean);
  }

  function ordenar(lista) {
    return (lista || []).slice().sort(function (a, b) { return (a.ordem || 0) - (b.ordem || 0); });
  }

  function fmtMedida(texto) {
    return String(texto || '').replace(/\s+x\s+/g, ' × ');
  }

  function diaHojeSP() {
    if (!fmtDiaSP) {
      fmtDiaSP = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'America/Sao_Paulo',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
      });
    }
    var p = {};
    fmtDiaSP.formatToParts(new Date()).forEach(function (x) { p[x.type] = x.value; });
    return p.year + '-' + p.month + '-' + p.day;
  }

  function formatarDataSegura(iso) {
    if (!iso) return '';
    try { return U().dataLonga(iso); }
    catch (e) { return String(iso); }
  }

  function formatarCnpj(valor) {
    var d = String(valor == null ? '' : valor).replace(/\D/g, '').slice(0, 14);
    if (d.length <= 2) return d;
    if (d.length <= 5) return d.slice(0, 2) + '.' + d.slice(2);
    if (d.length <= 8) return d.slice(0, 2) + '.' + d.slice(2, 5) + '.' + d.slice(5);
    if (d.length <= 12) return d.slice(0, 2) + '.' + d.slice(2, 5) + '.' + d.slice(5, 8) + '/' + d.slice(8);
    return d.slice(0, 2) + '.' + d.slice(2, 5) + '.' + d.slice(5, 8) + '/' + d.slice(8, 12) + '-' + d.slice(12);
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

  function formatarCep(valor) {
    var d = String(valor == null ? '' : valor).replace(/\D/g, '').slice(0, 8);
    if (d.length <= 5) return d;
    return d.slice(0, 5) + '-' + d.slice(5);
  }

  function unidadeExtenso(unidadePlural, quantidade) {
    var q = Number(quantidade);
    if (unidadePlural === 'rolos') return q === 1 ? 'rolo' : 'rolos';
    if (unidadePlural === 'folhas') return q === 1 ? 'folha' : 'folhas';
    return q === 1 ? 'unidade' : 'unidades';
  }

  function gerarProtocolo(sequencia) {
    var ano = diaHojeSP().slice(0, 4);
    var num = String(sequencia || 1);
    while (num.length < 4) num = '0' + num;
    return 'ORC-' + ano + '-' + num;
  }

  function lerCepSalvo(query) {
    var daUrl = String(valorUnico(query && query.cep)).replace(/\D/g, '');
    if (daUrl.length === 8) return daUrl.slice(0, 5) + '-' + daUrl.slice(5);
    var car = PG.Estado && PG.Estado.ler ? PG.Estado.ler('carrinho', null) : null;
    if (!car || !car.cep) return '';
    var d = String(car.cep).replace(/\D/g, '');
    return d.length === 8 ? d.slice(0, 5) + '-' + d.slice(5) : '';
  }

  // ---------------------------------------------------------------- catálogo unificado (os 6 produtos)
  function obterProdutos() {
    var lista = [];
    ((PG.catalogo && PG.catalogo.produtos) || []).forEach(function (p) {
      var ed = p.editorial || {};
      lista.push({
        slug: p.slug,
        codigo: p.codigo,
        nome: p.nome,
        online: true,
        medida: ed.medida || '',
        unidade_plural: 'un.',
        minimo_online: ed.quantidade_minima || 25,
        maximo_online: p.qtd_livre ? p.qtd_max : null,
        produtoObj: p
      });
    });
    (PG.vitrine || []).forEach(function (v) {
      lista.push({
        slug: v.slug,
        codigo: v.codigo,
        nome: v.nome,
        online: false,
        medida: v.medida || '',
        unidade_plural: v.unidade_plural || 'un.',
        minimo_liso: v.minimo_liso,
        minimo_personalizado: v.minimo_personalizado,
        vitrineObj: v
      });
    });
    return lista;
  }

  function acharProduto(lista, chave) {
    if (!chave) return null;
    var alvo = String(chave).trim().toLowerCase();
    for (var i = 0; i < lista.length; i++) {
      if (lista[i].slug.toLowerCase() === alvo || lista[i].codigo.toLowerCase() === alvo) return lista[i];
    }
    return null;
  }

  function nomeFiltro(lista, codigo) {
    for (var i = 0; i < (lista || []).length; i++) {
      if (lista[i].codigo === codigo) return lista[i].nome;
    }
    return '';
  }

  function descricaoReferenciaProduto(item) {
    if (!item) {
      return 'Escolha o produto para ver medidas de referência e quantidades mínimas.';
    }
    if (item === 'outro') {
      return 'Informe na mensagem o formato, as medidas desejadas (comprimento × largura × altura) e o acabamento.';
    }
    if (!item.online) {
      var un = item.unidade_plural || 'un.';
      var partes = [];
      if (item.medida) partes.push(item.medida);
      if (item.minimo_personalizado != null) {
        partes.push('personalizado a partir de ' + U().numero(item.minimo_personalizado) + ' ' + un);
      }
      if (item.minimo_liso != null) {
        partes.push('liso a partir de ' + U().numero(item.minimo_liso) + ' ' + un);
      }
      return '<strong>' + esc(item.nome) + ':</strong> ' + esc(partes.join(' · ')) + '.';
    }
    var det = [];
    if (item.medida) det.push(item.medida);
    if (item.codigo === 'caixa_correios') {
      det.push('compra online de 25 a 100 un. (Caixa G até 50 un.)');
    } else if (item.codigo === 'caixa_tampa') {
      det.push('compra online em 25 ou 50 un.');
    }
    det.push('volumes maiores ou outras medidas sob orçamento');
    return '<strong>' + esc(item.nome) + ':</strong> ' + esc(det.join(' · ')) + '.';
  }

  function textoAjudaQuantidade(item) {
    if (!item || item === 'outro') {
      return 'Informe a quantidade aproximada desejada (número inteiro).';
    }
    if (!item.online) {
      var un = item.unidade_plural || 'un.';
      var partes = ['Quantidade em ' + (un === 'un.' ? 'unidades' : un) + '.'];
      if (item.minimo_personalizado != null) {
        partes.push('Personalizado a partir de ' + U().numero(item.minimo_personalizado) + ' ' + un + '.');
      }
      if (item.minimo_liso != null) {
        partes.push('Liso a partir de ' + U().numero(item.minimo_liso) + ' ' + un + '.');
      }
      return partes.join(' ');
    }
    return 'Quantidade em unidades. Para quantidades maiores que o limite online, respondemos com proposta sob medida.';
  }

  // ---------------------------------------------------------------- interpretação da URL (produto, vitrine, catálogo, assunto)
  function trocarOpcaoNoArray(regras, codigoProd, lista, nova) {
    var alvo = regras.opcaoInfo(codigoProd, nova);
    if (!alvo) return lista.slice();
    return lista.filter(function (c) {
      var ci = regras.opcaoInfo(codigoProd, c);
      return !(ci && ci.parte === alvo.parte && ci.atributo === alvo.atributo);
    }).concat([nova]);
  }

  function resolverConfiguracaoProduto(prodInfo, rawO, qtdNum) {
    if (!prodInfo || !prodInfo.online || !rawO || !R()) return null;
    var regras = R();
    var prod = regras.produtoPorSlug(prodInfo.slug);
    if (!prod) return null;

    var codigos = rawO.split(',').map(function (x) { return x.trim(); }).filter(Boolean);
    if (!codigos.length) return null;

    var escolhidasPorChave = {};
    var validos = [];
    codigos.forEach(function (cod) {
      var inf = regras.opcaoInfo(prod.codigo, cod);
      if (!inf) return;
      var k = inf.parte.codigo + '.' + inf.atributo.chave;
      if (escolhidasPorChave[k]) return;
      escolhidasPorChave[k] = inf;
      validos.push(cod);
    });

    if (!validos.length) return null;

    var multi = prod.partes.length > 1;
    var itensFicha = [];
    ordenar(prod.partes).forEach(function (pt) {
      var linhasParte = [];
      ordenar(pt.atributos).forEach(function (a) {
        var inf = escolhidasPorChave[pt.codigo + '.' + a.chave];
        if (!inf) return;
        var valor = (PG.rotuloExibicao ? PG.rotuloExibicao(inf.opcao) : (inf.opcao.rotulo_curto || inf.opcao.rotulo)) || inf.opcao.codigo;
        if (a.chave === 'tamanho') valor = fmtMedida(valor);
        var rotAtributo = multi ? a.rotulo.replace(/\s+d[ao]\s+(tampa|fundo)$/i, '') : a.rotulo;
        linhasParte.push({
          parte: pt.nome,
          atributo: rotAtributo,
          atributoCompleto: a.rotulo,
          codigo: inf.opcao.codigo,
          valor: valor
        });
      });
      if (linhasParte.length) {
        if (multi) itensFicha.push({ ehPeca: true, rotulo: pt.nome, valor: '' });
        linhasParte.forEach(function (ln) { itensFicha.push(ln); });
      }
    });

    // Calcula o motivo usando PG.regras.faixaEfetiva
    var motivo = 'Configuração trazida da página do produto para atendimento sob orçamento.';
    var opsCompletas = regras.opcoesPadrao(prod.codigo);
    validos.forEach(function (cod) { opsCompletas = trocarOpcaoNoArray(regras, prod.codigo, opsCompletas, cod); });

    try {
      var inc = regras.incompatibilidades(prod.codigo, opsCompletas);
      if (inc.length) {
        motivo = inc[0].motivo.replace(/\.$/, '') + ' na compra online.';
      } else {
        var faixa = regras.faixaEfetiva(prod.codigo, opsCompletas);
        if (faixa.vazia) {
          motivo = 'Combinação sem faixa disponível na compra online.';
        } else if (qtdNum != null) {
          if (faixa.maximo != null && qtdNum > faixa.maximo) {
            if (faixa.origem_maximo === 'opcao' && faixa.motivo_maximo) {
              motivo = 'Acima do limite online de ' + U().numero(faixa.maximo) + ' unidades (' + faixa.motivo_maximo.replace(/\.$/, '') + ').';
            } else {
              motivo = 'Acima do limite online de ' + U().numero(faixa.maximo) + ' unidades.';
            }
          } else if (faixa.minimo != null && qtdNum < faixa.minimo) {
            if (faixa.origem_minimo === 'opcao' && faixa.motivo_minimo) {
              motivo = 'Abaixo do mínimo online de ' + U().numero(faixa.minimo) + ' unidades (' + faixa.motivo_minimo.replace(/\.$/, '') + ').';
            } else {
              motivo = 'Abaixo do mínimo online de ' + U().numero(faixa.minimo) + ' unidades.';
            }
          } else if (!faixa.qtd_livre && faixa.quantidades_tabeladas && faixa.quantidades_tabeladas.indexOf(qtdNum) < 0) {
            motivo = 'Quantidade fora da tabela online (' + faixa.quantidades_tabeladas.map(U().numero).join(', ') + ' unidades).';
          } else if (faixa.qtd_livre && faixa.multiplo > 1 && qtdNum % faixa.multiplo !== 0) {
            motivo = 'Quantidade fora dos múltiplos de ' + U().numero(faixa.multiplo) + ' da compra online.';
          } else {
            motivo = 'Configuração trazida da página do produto para atendimento sob orçamento (frete, prazo ou condição especial).';
          }
        }
      }
    } catch (e) {
      motivo = 'Configuração trazida da página do produto para atendimento sob orçamento.';
    }

    var hrefVoltar = '#/produto/' + encodeURIComponent(prod.slug) + '?o=' + validos.map(encodeURIComponent).join(',');

    return {
      produtoCodigo: prod.codigo,
      produtoSlug: prod.slug,
      produtoNome: prod.nome,
      codigos: validos,
      itens: itensFicha,
      quantidade: qtdNum,
      motivo: motivo,
      hrefVoltar: hrefVoltar
    };
  }

  function montarMensagemCatalogo(busca, usosNomes, tiposNomes) {
    var filtros = [];
    if (usosNomes.length) filtros.push('uso: ' + usosNomes.join(', '));
    if (tiposNomes.length) filtros.push('tipo: ' + tiposNomes.join(', '));

    if (busca && filtros.length) {
      return 'Procurei por "' + busca + '" no catálogo (' + filtros.join('; ') + ') e gostaria de um orçamento.';
    }
    if (busca) {
      return 'Procurei por "' + busca + '" no catálogo e gostaria de um orçamento.';
    }
    if (filtros.length) {
      return 'Filtrei o catálogo por ' + filtros.join(' e ') + ', mas não encontrei o modelo exato. Gostaria de um orçamento.';
    }
    return '';
  }

  function resolverEntrada(query, produtos) {
    query = query || {};
    var rawDe = valorUnico(query.de).trim();
    var rawQ = valorUnico(query.q).trim();
    var rawO = valorUnico(query.o).trim();
    var rawAssunto = valorUnico(query.assunto).trim();
    var rawUsos = listaQuery(query.uso);
    var rawTipos = listaQuery(query.tipo);

    var prodEncontrado = acharProduto(produtos, rawDe);
    var qEhNumero = /^\d+$/.test(rawQ) && Number(rawQ) > 0;
    var veioDeProduto = !!(prodEncontrado || rawO);

    var quantidadeInicial = (veioDeProduto && qEhNumero) ? Number(rawQ) : null;
    var buscaCatalogo = (!veioDeProduto && rawQ) ? rawQ : '';

    var usosNomes = rawUsos.map(function (c) { return nomeFiltro(PG.usos, c); }).filter(Boolean);
    var tiposNomes = rawTipos.map(function (c) { return nomeFiltro(PG.tipos, c); }).filter(Boolean);
    var veioDoCatalogo = !!(buscaCatalogo || usosNomes.length || tiposNomes.length);

    var configuracao = resolverConfiguracaoProduto(prodEncontrado, rawO, quantidadeInicial);

    var produtoSelecionado = prodEncontrado ? prodEncontrado.slug : '';
    var mensagemInicial = '';
    var avisoContexto = null;

    if (veioDoCatalogo) {
      mensagemInicial = montarMensagemCatalogo(buscaCatalogo, usosNomes, tiposNomes);
      if (!produtoSelecionado) produtoSelecionado = 'outro';
    } else if (rawAssunto.toLowerCase() === 'amostra') {
      mensagemInicial = 'Gostaria de solicitar uma amostra dos papéis e acabamentos (Kraft, Couché e papelão onda E) para avaliar antes do pedido.';
      if (!produtoSelecionado) produtoSelecionado = 'outro';
      avisoContexto = {
        titulo: 'Pedido de amostra de papéis',
        texto: 'Preencha os seus dados de contato e o CEP de entrega para combinarmos o envio das amostras.'
      };
    } else if (rawAssunto) {
      mensagemInicial = 'Assunto: ' + rawAssunto + '.';
    }

    return {
      produtoSelecionado: produtoSelecionado,
      quantidadeInicial: quantidadeInicial,
      mensagemInicial: mensagemInicial,
      configuracao: configuracao,
      avisoContexto: avisoContexto,
      origem: {
        de: rawDe || null,
        assunto: rawAssunto || null,
        q: rawQ || null,
        o: rawO || null,
        uso: rawUsos,
        tipo: rawTipos
      }
    };
  }

  // ---------------------------------------------------------------- blocos de HTML
  function htmlCampo(op) {
    var ajudaId = op.id + '-ajuda';
    var erroId = op.id + '-erro';
    var rotExtra = op.opcional ? ' <span class="campo__opcional">(opcional)</span>' : '';
    var controle = '';
    var valorAttr = op.valor != null && op.valor !== '' ? ' value="' + esc(op.valor) + '"' : '';

    if (op.tipo === 'select') {
      controle =
        '<select class="entrada" id="' + op.id + '" name="' + op.nome + '" aria-describedby="' + ajudaId + '">' +
        op.opcoesHtml +
        '</select>';
    } else if (op.tipo === 'textarea') {
      controle =
        '<textarea class="entrada" id="' + op.id + '" name="' + op.nome + '" rows="' + (op.linhas || 4) + '"' +
        (op.placeholder ? ' placeholder="' + esc(op.placeholder) + '"' : '') +
        ' aria-describedby="' + ajudaId + '">' + esc(op.valor || '') + '</textarea>';
    } else {
      controle =
        '<input class="entrada" id="' + op.id + '" name="' + op.nome + '" type="' + (op.tipo || 'text') + '"' +
        valorAttr +
        (op.inputmode ? ' inputmode="' + op.inputmode + '"' : '') +
        (op.autocomplete ? ' autocomplete="' + op.autocomplete + '"' : '') +
        (op.placeholder ? ' placeholder="' + esc(op.placeholder) + '"' : '') +
        (op.maxlength ? ' maxlength="' + op.maxlength + '"' : '') +
        (op.min != null ? ' min="' + esc(op.min) + '"' : '') +
        (op.step != null ? ' step="' + esc(op.step) + '"' : '') +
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

  // Foto e nome do produto de origem (?de=<slug>), no topo da tela
  function htmlOrigemProduto(item) {
    var obj = item && (item.produtoObj || item.vitrineObj);
    if (!obj || !C().dadosDoProduto || !C().imagemFoto) return '';
    var d = C().dadosDoProduto(obj);
    var foto = C().imagemFoto(d.foto, {
      sizes: '(min-width: 640px) 160px, 96px', alt: '',
      ilustracao: d.ilustracao, ilustracaoLargura: d.ilustracaoLargura, ilustracaoAltura: d.ilustracaoAltura
    });
    if (!foto) return '';
    return '<div class="orcamento-origem" data-origem-produto>' +
      '<div class="orcamento-origem__midia">' + foto + '</div>' +
      '<p class="orcamento-origem__texto"><span class="orcamento-origem__legenda">Orçamento do produto</span>' +
      '<strong class="orcamento-origem__nome">' + esc(d.nome) + '</strong></p>' +
      '</div>';
  }

  function htmlConfiguracao(cfg) {
    if (!cfg) return '';
    var linhas = cfg.itens.map(function (it) {
      if (it.ehPeca) {
        return '<div class="orcamento-config__linha orcamento-config__peca"><dt>' + esc(it.rotulo) + '</dt><dd></dd></div>';
      }
      return '<div class="orcamento-config__linha"><dt>' + esc(it.atributo) + '</dt><dd>' + esc(it.valor) + '</dd></div>';
    });

    return (
      '<section class="orcamento-config" aria-labelledby="orc-config-titulo" data-bloco-config>' +
      ' <div class="orcamento-config__topo">' +
      '  <div class="orcamento-config__cabeca">' +
      '   <p class="pequeno orcamento-config__etiqueta">Configuração escolhida</p>' +
      '   <h2 class="orcamento-config__titulo" id="orc-config-titulo">' + esc(cfg.produtoNome) + '</h2>' +
      '  </div>' +
      (cfg.quantidade != null
        ? '<p class="orcamento-config__qtd"><span>Quantidade:</span> <strong>' + esc(U().numero(cfg.quantidade) + ' un.') + '</strong></p>'
        : '') +
      ' </div>' +
      ' <div class="orcamento-config__corpo">' +
      '  <dl class="orcamento-config__ficha" aria-label="Especificações trazidas do produto">' + linhas.join('') + '</dl>' +
      '  <p class="orcamento-config__motivo">' + ic('info') + '<span><strong>Motivo:</strong> ' + esc(cfg.motivo) + '</span></p>' +
      '  <p class="orcamento-config__aviso-troca" data-config-aviso-troca hidden>Você mudou o produto no formulário. Esta configuração refere-se à ' + esc(cfg.produtoNome) + '.</p>' +
      ' </div>' +
      ' <div class="orcamento-config__rodape">' +
      '  <a class="botao botao--texto orcamento-config__voltar" href="' + esc(cfg.hrefVoltar) + '">Voltar para o produto e ajustar opções</a>' +
      ' </div>' +
      '</section>'
    );
  }

  function htmlTextoApoio() {
    var emp = PG.empresa || {};
    return (
      '<aside class="orcamento__apoio" aria-label="Informações sobre o orçamento e atendimento">' +
      ' <div class="orcamento-apoio">' +
      '  <section class="orcamento-apoio__cartao orcamento-apoio__cartao--destaque" aria-labelledby="orc-apoio-titulo">' +
      '   <p class="pequeno orcamento-apoio__rotulo">Prazo de retorno</p>' +
      '   <h2 class="orcamento-apoio__titulo" id="orc-apoio-titulo">Resposta em até 1 dia útil</h2>' +
      '   <p class="orcamento-apoio__texto">A equipe analisa medidas, material e tiragem e envia a proposta por e-mail ou WhatsApp, em horário comercial (' + esc(emp.horario || 'segunda a sexta, 8h às 18h') + ').</p>' +
      '  </section>' +
      '  <section class="orcamento-apoio__cartao" aria-labelledby="orc-acelera-titulo">' +
      '   <h2 class="orcamento-apoio__titulo" id="orc-acelera-titulo">O que acelera o orçamento</h2>' +
      '   <p class="orcamento-apoio__texto">Se puder incluir esses dados na mensagem, conseguimos fechar o valor na primeira resposta:</p>' +
      '   <ul class="orcamento-apoio__lista">' +
      '    <li>' + ic('caixa') + '<span><strong>Medidas:</strong> comprimento, largura e altura da embalagem ou do produto que vai dentro.</span></li>' +
      '    <li>' + ic('calendario') + '<span><strong>Quantidade:</strong> volume do primeiro pedido e se há previsão de reposição mensal.</span></li>' +
      '    <li>' + ic('arquivo') + '<span><strong>Arte:</strong> se já tem o arquivo pronto (PDF ou AI), só o logo ou precisa da criação da arte por designer.</span></li>' +
      '   </ul>' +
      '  </section>' +
      '  <section class="orcamento-apoio__cartao" aria-labelledby="orc-whatsapp-titulo">' +
      '   <h2 class="orcamento-apoio__titulo" id="orc-whatsapp-titulo">Prefere falar direto</h2>' +
      '   <p class="orcamento-apoio__texto">Para tirar dúvidas rápidas sobre medidas, papéis ou frete para grandes volumes, chame a equipe no WhatsApp.</p>' +
      '   <div class="orcamento-apoio__contato">' +
      '    <a class="whatsapp-inline orcamento-apoio__whatsapp" href="' + esc(emp.whatsapp_link || '#') + '" target="_blank" rel="noopener">' +
            ic('whatsapp') + ' Falar no WhatsApp' +
            '<span class="visualmente-oculto"> (abre em nova aba)</span></a>' +
      (emp.whatsapp ? '    <p class="orcamento-apoio__telefone">' + esc(emp.whatsapp) + '</p>' : '') +
      '    <dl class="orcamento-apoio__dados">' +
      '     <div class="orcamento-apoio__dados-item"><dt>E-mail</dt><dd>' + esc(emp.email || '') + '</dd></div>' +
      '     <div class="orcamento-apoio__dados-item"><dt>Atendimento</dt><dd>' + esc(emp.horario || '') + '</dd></div>' +
      '    </dl>' +
      '   </div>' +
      '   <p class="orcamento-apoio__ficticio">Contatos fictícios, exibidos como exemplo neste protótipo.</p>' +
      '  </section>' +
      ' </div>' +
      '</aside>'
    );
  }

  function htmlConfirmacao(registro) {
    var linhas = [
      ['Empresa', registro.empresa],
      registro.cnpj ? ['CNPJ', registro.cnpj] : null,
      ['Nome', registro.nome],
      ['E-mail', registro.email],
      ['Telefone ou WhatsApp', registro.telefone],
      ['Produto', registro.produto_nome],
      ['Quantidade', U().numero(registro.quantidade) + ' ' + unidadeExtenso(registro.unidade, registro.quantidade)],
      registro.prazo_desejado ? ['Prazo desejado', formatarDataSegura(registro.prazo_desejado)] : null,
      ['CEP de entrega', registro.cep],
      registro.mensagem ? ['Mensagem', registro.mensagem] : null
    ].filter(Boolean);

    var configResumoHtml = '';
    if (registro.configuracao && registro.configuracao.itens && registro.configuracao.itens.length) {
      var pares = registro.configuracao.itens.filter(function (it) { return !it.ehPeca; }).map(function (it) {
        return '<div class="orcamento-confirmacao__linha"><dt>' + esc(it.atributoCompleto || it.atributo) + '</dt><dd>' + esc(it.valor) + '</dd></div>';
      }).join('');
      configResumoHtml =
        '<div class="orcamento-confirmacao__resumo">' +
        ' <h3 class="orcamento-confirmacao__resumo-titulo">Configuração enviada</h3>' +
        ' <dl class="orcamento-confirmacao__lista">' + pares + '</dl>' +
        (registro.configuracao.motivo ? ' <p class="pequeno suave">' + esc(registro.configuracao.motivo) + '</p>' : '') +
        '</div>';
    }

    return (
      '<section class="orcamento-confirmacao" aria-labelledby="orc-conf-titulo" data-confirmacao>' +
      ' <div class="orcamento-confirmacao__cabeca" tabindex="-1" data-confirmacao-foco>' +
      '  <div class="orcamento-confirmacao__marca">' +
      '   ' + C().caixaPG('pg-caixa--pequena') +
      '   <div>' +
      '    <p class="pequeno orcamento-confirmacao__rotulo">Pedido registrado</p>' +
      '    <h2 class="orcamento-confirmacao__titulo" id="orc-conf-titulo">Pedido de orçamento enviado</h2>' +
      '   </div>' +
      '  </div>' +
      '  <p class="orcamento-confirmacao__texto">Recebemos o seu pedido. Respondemos em até 1 dia útil, por e-mail ou WhatsApp.</p>' +
      '  <p class="orcamento-confirmacao__protocolo">Referência local: <strong>' + esc(registro.protocolo) + '</strong></p>' +
      ' </div>' +
      C().alerta(
        'info',
        'Aviso do protótipo',
        'Este é um protótipo com dados fictícios: nada foi enviado de verdade. O registro ficou salvo apenas neste navegador.'
      ) +
      ' <div class="orcamento-confirmacao__resumo">' +
      '  <h3 class="orcamento-confirmacao__resumo-titulo">Dados enviados</h3>' +
      '  <dl class="orcamento-confirmacao__lista">' +
      linhas.map(function (par) {
        return '<div class="orcamento-confirmacao__linha"><dt>' + esc(par[0]) + '</dt><dd>' + esc(par[1]) + '</dd></div>';
      }).join('') +
      '  </dl>' +
      ' </div>' +
      configResumoHtml +
      ' <div class="orcamento-confirmacao__acoes">' +
      '  <a class="botao botao--primario" href="#/produtos">Ver produtos</a>' +
      '  <button type="button" class="botao botao--secundario" data-novo-orcamento>Enviar outro orçamento</button>' +
      ' </div>' +
      '</section>'
    );
  }

  // ---------------------------------------------------------------- renderização principal
  function render(main, params, query) {
    var produtos = obterProdutos();
    var entrada = resolverEntrada(query, produtos);
    var hojeIso = diaHojeSP();
    var cepInicial = lerCepSalvo(query);
    var errosAtuais = [];

    var opcoesProdutoHtml =
      '<option value="">Selecione um produto</option>' +
      produtos.map(function (p) {
        var sel = p.slug === entrada.produtoSelecionado ? ' selected' : '';
        return '<option value="' + esc(p.slug) + '"' + sel + '>' + esc(p.nome) + '</option>';
      }).join('') +
      '<option value="outro"' + (entrada.produtoSelecionado === 'outro' ? ' selected' : '') + '>Outro produto ou formato sob medida</option>';

    var itemInicial = entrada.produtoSelecionado === 'outro'
      ? 'outro'
      : acharProduto(produtos, entrada.produtoSelecionado);

    var raiz = document.createElement('div');
    raiz.className = 'container orcamento';
    raiz.innerHTML =
      '<nav class="migalhas" aria-label="Você está em">' +
      ' <ol>' +
      '  <li><a href="#/">Início</a></li>' +
      '  <li><span aria-current="page">Pedir orçamento</span></li>' +
      ' </ol>' +
      '</nav>' +
      '<header class="orcamento__abertura">' +
      ' <div class="orcamento__abertura-texto">' +
      '  <h1 class="titulo-1">Pedir orçamento</h1>' +
      '  <p class="orcamento__subtitulo">Para quantidades maiores, outros formatos ou produtos sob orçamento.</p>' +
      ' </div>' +
      htmlOrigemProduto(entrada.origem.de ? acharProduto(produtos, entrada.origem.de) : null) +
      '</header>' +
      '<div class="orcamento__layout">' +
      ' <div class="orcamento__principal" data-area-principal>' +
      htmlConfiguracao(entrada.configuracao) +
      (entrada.avisoContexto
        ? '<div class="orcamento__contexto">' + C().alerta('info', entrada.avisoContexto.titulo, esc(entrada.avisoContexto.texto)) + '</div>'
        : '') +
      '  <form class="orcamento-form" novalidate data-orcamento-form>' +
      '   <div class="orcamento-erros-caixa" data-resumo-erros></div>' +
      '   <section class="orcamento-bloco" aria-labelledby="orc-sec-empresa">' +
      '    <div class="orcamento-bloco__topo">' +
      '     <h2 class="orcamento-bloco__titulo" id="orc-sec-empresa">Empresa e contato</h2>' +
      '     <p class="orcamento-bloco__nota">Usamos estes dados só para enviar a proposta e tirar dúvidas sobre o seu pedido.</p>' +
      '    </div>' +
      '    <div class="orcamento-grade orcamento-grade--2">' +
      htmlCampo({
        id: 'orc-empresa', nome: 'empresa', rotulo: 'Empresa',
        autocomplete: 'organization',
        ajuda: 'Nome da empresa, loja ou marca.'
      }) +
      htmlCampo({
        id: 'orc-cnpj', nome: 'cnpj', rotulo: 'CNPJ', opcional: true,
        inputmode: 'numeric', maxlength: '18', placeholder: '00.000.000/0001-00',
        ajuda: 'Só os 14 números; os pontos e o traço entram sozinhos.'
      }) +
      '    </div>' +
      htmlCampo({
        id: 'orc-nome', nome: 'nome', rotulo: 'Nome',
        autocomplete: 'name',
        ajuda: 'Nome de quem vai receber e acompanhar o orçamento.'
      }) +
      '    <div class="orcamento-grade orcamento-grade--2 orcamento-grade--fim">' +
      htmlCampo({
        id: 'orc-email', nome: 'email', tipo: 'email', inputmode: 'email', rotulo: 'E-mail',
        autocomplete: 'email', placeholder: 'nome@empresa.com.br',
        ajuda: 'Enviamos a proposta comercial para este endereço.'
      }) +
      htmlCampo({
        id: 'orc-telefone', nome: 'telefone', tipo: 'tel', inputmode: 'tel', rotulo: 'Telefone ou WhatsApp',
        autocomplete: 'tel', placeholder: '(11) 90000-0000', maxlength: '16',
        ajuda: 'DDD + número. Usamos se precisar alinhar detalhes ou responder pelo WhatsApp.'
      }) +
      '    </div>' +
      '   </section>' +
      '   <section class="orcamento-bloco" aria-labelledby="orc-sec-pedido">' +
      '    <div class="orcamento-bloco__topo">' +
      '     <h2 class="orcamento-bloco__titulo" id="orc-sec-pedido">Sobre o pedido</h2>' +
      '     <p class="orcamento-bloco__nota">Conte qual embalagem você precisa, a tiragem e onde vamos entregar.</p>' +
      '    </div>' +
      htmlCampo({
        id: 'orc-produto', nome: 'produto', tipo: 'select', rotulo: 'Produto',
        opcoesHtml: opcoesProdutoHtml,
        ajuda: 'Escolha uma das embalagens da linha ou outro formato sob medida.'
      }) +
      '    <p class="orcamento-produto-info" data-produto-info>' + descricaoReferenciaProduto(itemInicial) + '</p>' +
      '    <div class="orcamento-grade orcamento-grade--2">' +
      htmlCampo({
        id: 'orc-quantidade', nome: 'quantidade', tipo: 'number', inputmode: 'numeric', rotulo: 'Quantidade',
        min: '1', step: '1', valor: entrada.quantidadeInicial != null ? String(entrada.quantidadeInicial) : '',
        ajuda: textoAjudaQuantidade(itemInicial)
      }) +
      htmlCampo({
        id: 'orc-prazo', nome: 'prazo', tipo: 'date', rotulo: 'Prazo desejado', opcional: true,
        min: hojeIso,
        ajuda: 'Data em que gostaria de receber as embalagens, se tiver prazo fixo.'
      }) +
      '    </div>' +
      htmlCampo({
        id: 'orc-cep', nome: 'cep', rotulo: 'CEP de entrega',
        inputmode: 'numeric', autocomplete: 'postal-code', maxlength: '9', placeholder: '00000-000',
        valor: cepInicial,
        ajuda: 'Só os 8 números; o traço entra sozinho. Usamos para estimar o frete na proposta.'
      }) +
      htmlCampo({
        id: 'orc-mensagem', nome: 'mensagem', tipo: 'textarea', rotulo: 'Mensagem', opcional: true,
        linhas: 4, valor: entrada.mensagemInicial,
        placeholder: 'Medidas, tipo de papel, acabamento, cores de impressão ou detalhes da arte.',
        ajuda: 'Inclua medidas, acabamento ou observações sobre a arte e a entrega.'
      }) +
      '   </section>' +
      '   <div class="orcamento-envio">' +
      '    <div class="campo orcamento-aceite" data-campo="orc-aceite">' +
      '     <label class="escolha" for="orc-aceite">' +
      '      <input type="checkbox" id="orc-aceite" name="aceite" aria-describedby="orc-aceite-ajuda">' +
      '      <span class="escolha__texto">Autorizo a PG Embalagem a entrar em contato por e-mail ou WhatsApp sobre este orçamento.</span>' +
      '     </label>' +
      '     <p class="campo__ajuda" id="orc-aceite-ajuda">Usamos os seus dados apenas para responder a este pedido.</p>' +
      '     <p class="campo__erro" id="orc-aceite-erro">' + ic('erro') + '<span></span></p>' +
      '    </div>' +
      '    <button type="submit" class="botao botao--primario botao--bloco orcamento-envio__botao">Enviar pedido de orçamento</button>' +
      '    <p class="orcamento-envio__nota">Sem compromisso de compra. Respondemos em até 1 dia útil.</p>' +
      '   </div>' +
      '  </form>' +
      '  <div data-confirmacao-slot hidden></div>' +
      ' </div>' +
      htmlTextoApoio() +
      '</div>';

    main.appendChild(raiz);

    // Referências do DOM
    var formEl = raiz.querySelector('[data-orcamento-form]');
    var resumoErrosEl = raiz.querySelector('[data-resumo-erros]');
    var confirmacaoSlot = raiz.querySelector('[data-confirmacao-slot]');
    var blocoConfigEl = raiz.querySelector('[data-bloco-config]');
    var origemProdutoEl = raiz.querySelector('[data-origem-produto]');
    var avisoTrocaConfigEl = raiz.querySelector('[data-config-aviso-troca]');
    var produtoSelect = raiz.querySelector('#orc-produto');
    var produtoInfoEl = raiz.querySelector('[data-produto-info]');
    var qtdAjudaEl = raiz.querySelector('#orc-quantidade-ajuda');
    var cnpjInput = raiz.querySelector('#orc-cnpj');
    var telInput = raiz.querySelector('#orc-telefone');
    var cepInput = raiz.querySelector('#orc-cep');

    // Máscaras suaves (preservam edição livre)
    cnpjInput.addEventListener('input', function () {
      var fmt = formatarCnpj(cnpjInput.value);
      if (cnpjInput.value !== fmt) cnpjInput.value = fmt;
    });
    telInput.addEventListener('input', function () {
      var fmt = formatarTelefone(telInput.value);
      if (telInput.value !== fmt) telInput.value = fmt;
    });
    cepInput.addEventListener('input', function () {
      var fmt = formatarCep(cepInput.value);
      if (cepInput.value !== fmt) cepInput.value = fmt;
    });

    // Atualiza referência do produto e ajuda da quantidade ao trocar o select
    function atualizarReferenciaProduto() {
      var val = produtoSelect.value;
      var item = val === 'outro' ? 'outro' : acharProduto(produtos, val);
      produtoInfoEl.innerHTML = descricaoReferenciaProduto(item);
      if (qtdAjudaEl) qtdAjudaEl.textContent = textoAjudaQuantidade(item);
      if (avisoTrocaConfigEl && entrada.configuracao) {
        avisoTrocaConfigEl.hidden = val === entrada.configuracao.produtoSlug;
      }
    }
    produtoSelect.addEventListener('change', atualizarReferenciaProduto);

    // ---------------------------------------------------------------- validação
    var REGRAS_CAMPOS = [
      {
        id: 'orc-empresa',
        rotulo: 'Empresa',
        validar: function (el) {
          var v = String(el.value || '').trim();
          if (!v) return 'Digite o nome da empresa ou marca.';
          if (v.length < 2) return 'Digite pelo menos 2 caracteres no nome da empresa.';
          return null;
        }
      },
      {
        id: 'orc-cnpj',
        rotulo: 'CNPJ',
        validar: function (el) {
          var d = String(el.value || '').replace(/\D/g, '');
          if (!d) return null;
          if (d.length !== 14) return 'O CNPJ tem 14 números; faltam ' + (14 - d.length) + '.';
          return null;
        }
      },
      {
        id: 'orc-nome',
        rotulo: 'Nome',
        validar: function (el) {
          var v = String(el.value || '').trim();
          if (!v) return 'Digite o seu nome.';
          if (v.length < 2) return 'Digite pelo menos 2 letras no nome.';
          return null;
        }
      },
      {
        id: 'orc-email',
        rotulo: 'E-mail',
        validar: function (el) {
          var v = String(el.value || '').trim();
          if (!v) return 'Digite o seu e-mail para receber o orçamento.';
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) return 'Digite um e-mail válido, com @ e domínio (por exemplo, nome@empresa.com.br).';
          return null;
        }
      },
      {
        id: 'orc-telefone',
        rotulo: 'Telefone ou WhatsApp',
        validar: function (el) {
          var d = String(el.value || '').replace(/\D/g, '');
          if (!d) return 'Digite o telefone ou WhatsApp com DDD.';
          if (d.length < 10 || d.length > 11) return 'Digite o DDD e o número completo (10 ou 11 dígitos).';
          return null;
        }
      },
      {
        id: 'orc-produto',
        rotulo: 'Produto',
        validar: function (el) {
          return String(el.value || '').trim() ? null : 'Escolha o produto para o orçamento.';
        }
      },
      {
        id: 'orc-quantidade',
        rotulo: 'Quantidade',
        validar: function (el) {
          if (el.validity && el.validity.badInput) return 'Digite apenas números inteiros na quantidade.';
          var bruto = String(el.value || '').trim();
          if (!bruto) return 'Digite a quantidade desejada.';
          if (!/^\d+$/.test(bruto) || Number(bruto) < 1) return 'Digite um número inteiro maior que zero.';
          return null;
        }
      },
      {
        id: 'orc-prazo',
        rotulo: 'Prazo desejado',
        validar: function (el) {
          var v = String(el.value || '').trim();
          if (!v) return null;
          if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return 'Escolha uma data válida no formato dia/mês/ano.';
          if (v < diaHojeSP()) return 'Escolha uma data a partir de hoje.';
          return null;
        }
      },
      {
        id: 'orc-cep',
        rotulo: 'CEP de entrega',
        validar: function (el) {
          var d = String(el.value || '').replace(/\D/g, '');
          if (!d) return 'Digite o CEP de entrega (8 números).';
          if (d.length !== 8) return 'O CEP tem 8 números; faltam ' + (8 - d.length) + '.';
          return null;
        }
      },
      {
        id: 'orc-aceite',
        rotulo: 'Aceite de contato',
        validar: function (el) {
          return el.checked ? null : 'Marque a caixa para autorizar o contato sobre este orçamento.';
        }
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

    function renderizarResumoErros(erros, anunciarResumo) {
      errosAtuais = erros;
      if (!erros.length) {
        resumoErrosEl.innerHTML = '';
        return;
      }
      var titulo = erros.length === 1
        ? 'Confira 1 campo antes de enviar'
        : 'Confira ' + erros.length + ' campos antes de enviar';
      var itens = erros.map(function (e) {
        return '<li><a href="#' + esc(e.id) + '" data-ir-campo="' + esc(e.id) + '">' + esc(e.rotulo) + ': ' + esc(e.mensagem) + '</a></li>';
      }).join('');
      resumoErrosEl.innerHTML =
        '<div class="alerta alerta--erro orcamento-erros" role="alert" aria-labelledby="orc-erros-titulo">' +
        ' ' + ic('erro') +
        ' <div>' +
        '  <h2 class="alerta__titulo orcamento-erros__titulo" id="orc-erros-titulo">' + esc(titulo) + '</h2>' +
        '  <ul class="orcamento-erros__lista">' + itens + '</ul>' +
        ' </div>' +
        '</div>';
      if (anunciarResumo) {
        C().anunciar(
          erros.length === 1
            ? 'Há 1 erro no formulário. Foco no campo ' + erros[0].rotulo + ': ' + erros[0].mensagem
            : 'Há ' + erros.length + ' erros no formulário. Foco no primeiro campo com erro: ' + erros[0].rotulo + '.'
        );
      }
    }

    function validarFormularioCompleto() {
      var erros = [];
      REGRAS_CAMPOS.forEach(function (regra) {
        var el = raiz.querySelector('#' + regra.id);
        if (!el) return;
        var msg = regra.validar(el);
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
        if (!estavaComErro) return;
        var msg = regra.validar(el);
        aplicarErroCampo(regra, msg);
        if (msg) restantes.push({ id: regra.id, rotulo: regra.rotulo, mensagem: msg, el: el });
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

    function limparSeCorrigido(ev) {
      var alvo = ev.target;
      if (!alvo || !alvo.id) return;
      var regra = REGRAS_CAMPOS.filter(function (r) { return r.id === alvo.id; })[0];
      if (!regra) return;
      var campoEl = alvo.closest('.campo');
      if (campoEl && campoEl.classList.contains('campo--erro')) {
        var msg = regra.validar(alvo);
        if (!msg) {
          aplicarErroCampo(regra, null);
          revalidarAposCorrecao();
        }
      }
    }
    formEl.addEventListener('input', limparSeCorrigido);
    formEl.addEventListener('change', limparSeCorrigido);

    // ---------------------------------------------------------------- envio e confirmação
    function coletarRegistro(sequencia) {
      var ler = function (id) { var el = raiz.querySelector('#' + id); return el ? String(el.value || '').trim() : ''; };
      var slugProd = ler('orc-produto');
      var itemProd = slugProd === 'outro' ? null : acharProduto(produtos, slugProd);
      var nomeProd = itemProd ? itemProd.nome : 'Outro produto ou formato sob medida';
      var unidade = itemProd ? itemProd.unidade_plural : 'un.';
      var configAplicada = (entrada.configuracao && slugProd === entrada.configuracao.produtoSlug)
        ? {
          produto_codigo: entrada.configuracao.produtoCodigo,
          produto_slug: entrada.configuracao.produtoSlug,
          produto_nome: entrada.configuracao.produtoNome,
          opcoes: entrada.configuracao.codigos.slice(),
          itens: entrada.configuracao.itens.map(function (it) {
            return it.ehPeca ? { ehPeca: true, rotulo: it.rotulo } : {
              parte: it.parte,
              atributo: it.atributo,
              atributoCompleto: it.atributoCompleto,
              codigo: it.codigo,
              valor: it.valor
            };
          }),
          motivo: entrada.configuracao.motivo
        }
        : null;

      return {
        id: PG.Estado.novoId('orc'),
        protocolo: gerarProtocolo(sequencia),
        criado_em: new Date().toISOString(),
        empresa: ler('orc-empresa'),
        cnpj: formatarCnpj(ler('orc-cnpj')) || null,
        nome: ler('orc-nome'),
        email: ler('orc-email'),
        telefone: formatarTelefone(ler('orc-telefone')),
        produto_slug: slugProd,
        produto_nome: nomeProd,
        quantidade: Number(ler('orc-quantidade')),
        unidade: unidade,
        prazo_desejado: ler('orc-prazo') || null,
        cep: formatarCep(ler('orc-cep')),
        mensagem: ler('orc-mensagem'),
        aceite_contato: true,
        configuracao: configAplicada,
        origem: entrada.origem,
        prototipo: true
      };
    }

    formEl.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var erros = validarFormularioCompleto();
      if (erros.length) {
        renderizarResumoErros(erros, true);
        rolarEFocar(erros[0].el);
        return;
      }
      renderizarResumoErros([], false);

      var existentes = PG.Estado.ler('orcamentos', []);
      if (!Array.isArray(existentes)) existentes = [];
      var registro = coletarRegistro(existentes.length + 1);
      existentes.push(registro);
      PG.Estado.gravar('orcamentos', existentes);

      formEl.hidden = true;
      if (blocoConfigEl) blocoConfigEl.hidden = true;
      var contextoEl = raiz.querySelector('.orcamento__contexto');
      if (contextoEl) contextoEl.hidden = true;

      confirmacaoSlot.innerHTML = htmlConfirmacao(registro);
      confirmacaoSlot.hidden = false;

      C().anunciar('Pedido de orçamento recebido. Respondemos em até 1 dia útil, por e-mail ou WhatsApp.');
      var focoConf = confirmacaoSlot.querySelector('[data-confirmacao-foco]');
      rolarEFocar(focoConf);
    });

    confirmacaoSlot.addEventListener('click', function (ev) {
      if (!ev.target.closest('[data-novo-orcamento]')) return;
      ['orc-empresa', 'orc-cnpj', 'orc-nome', 'orc-email', 'orc-telefone', 'orc-produto', 'orc-quantidade', 'orc-prazo', 'orc-cep', 'orc-mensagem'].forEach(function (id) {
        var campo = raiz.querySelector('#' + id);
        if (campo) campo.value = '';
      });
      var aceite = raiz.querySelector('#orc-aceite');
      if (aceite) aceite.checked = false;
      REGRAS_CAMPOS.forEach(function (regra) { aplicarErroCampo(regra, null); });
      renderizarResumoErros([], false);
      atualizarReferenciaProduto();

      confirmacaoSlot.innerHTML = '';
      confirmacaoSlot.hidden = true;
      formEl.hidden = false;
      if (blocoConfigEl) blocoConfigEl.hidden = true;
      if (origemProdutoEl) origemProdutoEl.hidden = true;

      var primeiroCampo = raiz.querySelector('#orc-empresa');
      rolarEFocar(primeiroCampo);
      C().anunciar('Formulário pronto para um novo pedido de orçamento.');
    });

    return {
      titulo: 'Pedir orçamento',
      descricao: 'Peça um orçamento para quantidades maiores, formatos sob medida ou produtos sob orçamento na PG Embalagem.'
    };
  }

  PG.Rotas.registrar('/orcamento', {
    nome: 'orcamento',
    secaoNav: 'orcamento',
    titulo: 'Pedir orçamento',
    descricao: 'Peça um orçamento para quantidades maiores, formatos sob medida ou produtos sob orçamento na PG Embalagem.',
    render: render
  });
})();
