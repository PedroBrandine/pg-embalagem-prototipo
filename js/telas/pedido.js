/* Tela de pedido confirmado (#/pedido/:numero): número, próximo passo, linha do tempo,
   itens, totais, dados de contato/entrega/pagamento simulado e estado vazio. */
(function () {
  'use strict';

  var C = function () { return PG.Componentes; };
  var U = function () { return PG.App.Util; };
  var R = function () { return PG.regras; };
  var esc = function (s) { return C().esc(s); };
  var ic = function (n) { return C().icone(n); };

  var fmtDiaSP = null;
  var fmtDataHoraSP = null;

  var NOMES_PAGAMENTO = {
    pix: 'Pix',
    cartao: 'Cartão de crédito',
    cartao_credito: 'Cartão de crédito',
    credito: 'Cartão de crédito',
    boleto: 'Boleto bancário',
    boleto_bancario: 'Boleto bancário'
  };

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

  function formatarDataHora(iso) {
    if (!iso) return '';
    try {
      var d = new Date(iso);
      if (isNaN(d.getTime())) return '';
      if (!fmtDataHoraSP) {
        fmtDataHoraSP = new Intl.DateTimeFormat('pt-BR', {
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
          timeZone: 'America/Sao_Paulo'
        });
      }
      return fmtDataHoraSP.format(d);
    } catch (e) {
      return '';
    }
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

  function textoDiasUteis(n) {
    return U().numero(n) + (n === 1 ? ' dia útil' : ' dias úteis');
  }

  function primeiroValor(obj, chaves) {
    if (!obj || typeof obj !== 'object') return '';
    for (var i = 0; i < chaves.length; i++) {
      var v = obj[chaves[i]];
      if (v != null && String(v).trim() !== '') return String(v).trim();
    }
    return '';
  }

  function ilustracaoDoProduto(codigo) {
    var lista = (PG.catalogo && PG.catalogo.produtos) || [];
    for (var i = 0; i < lista.length; i++) {
      if (lista[i].codigo === codigo && lista[i].editorial && lista[i].editorial.ilustracao) {
        return lista[i].editorial.ilustracao;
      }
    }
    return '';
  }

  // Produto do catálogo (online ou sob orçamento) a que o item do pedido se refere, para mostrar a foto
  function produtoDoItem(item) {
    var todos = ((PG.catalogo && PG.catalogo.produtos) || []).concat(PG.vitrine || []);
    for (var i = 0; i < todos.length; i++) {
      if ((item.produto_codigo && todos[i].codigo === item.produto_codigo) ||
          (item.produto_slug && todos[i].slug === item.produto_slug)) return todos[i];
    }
    return null;
  }

  // Foto do produto em quadro fixo; sem foto, cai na ilustração SVG antiga (ou deixa o quadro vazio)
  function htmlMidiaItem(item) {
    var p = produtoDoItem(item);
    var imagem = '';
    if (p && C().dadosDoProduto && C().imagemFoto) {
      var d = C().dadosDoProduto(p);
      imagem = C().imagemFoto(d.foto, {
        sizes: '96px', alt: '',
        ilustracao: d.ilustracao, ilustracaoLargura: d.ilustracaoLargura, ilustracaoAltura: d.ilustracaoAltura
      });
    }
    if (!imagem) {
      var ilu = ilustracaoDoProduto(item.produto_codigo);
      if (ilu) imagem = '<img class="foto foto--ilustracao" src="' + esc(ilu) + '" alt="" width="480" height="360" decoding="async">';
    }
    return '<div class="pedido-item__midia">' + imagem + '</div>';
  }

  function calcularDatas(pedido) {
    var itens = Array.isArray(pedido.itens) ? pedido.itens : [];
    var inicioMaisCedo = null;
    var fimProdMaisTarde = null;
    var primeiraEntrega = null;
    var ultimaEntrega = pedido.ultima_entrega || null;
    var corteRef = null;
    var remessas = 0;

    itens.forEach(function (it) {
      var e = it && it.entrega;
      if (!e) return;
      remessas++;
      if (e.inicio_producao) {
        if (!inicioMaisCedo || e.inicio_producao < inicioMaisCedo) inicioMaisCedo = e.inicio_producao;
        if (e.corte_arte) {
          var melhor = !corteRef ||
            e.inicio_producao < corteRef.dia ||
            (e.inicio_producao === corteRef.dia && e.corte_arte < corteRef.hora);
          if (melhor) corteRef = { hora: e.corte_arte, dia: e.inicio_producao, entrega: e.data_entrega || null };
        }
        if (typeof e.dias_producao === 'number' && R() && R().somarDiasUteis) {
          var fim = R().somarDiasUteis(e.inicio_producao, e.dias_producao);
          if (!fimProdMaisTarde || fim > fimProdMaisTarde) fimProdMaisTarde = fim;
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

    return {
      remessas: remessas || itens.length,
      horaCorte: horaCorte,
      diaCorte: diaCorte,
      corteFormatado: textoCorte(horaCorte, diaCorte),
      inicioMaisCedo: inicioMaisCedo,
      fimProdMaisTarde: fimProdMaisTarde,
      primeiraEntrega: primeiraEntrega,
      ultimaEntrega: ultimaEntrega,
      entregaDestaque: entregaDestaque
    };
  }

  // Pedidos antigos guardam "Tampa Couché": tira o nome da peça do começo, porque a peça já é o subtítulo
  function rotuloSemPeca(rotulo, peca) {
    rotulo = String(rotulo || '');
    if (peca && rotulo.indexOf(peca + ' ') === 0 && rotulo.length > peca.length + 1) return rotulo.slice(peca.length + 1);
    return rotulo;
  }

  function htmlFichaItem(item) {
    var ops = Array.isArray(item.opcoes) ? item.opcoes : [];
    if (!ops.length) return '';

    var partesVistas = {};
    var ordemPartes = [];
    ops.forEach(function (o) {
      var chave = o.parte_codigo || 'unico';
      if (!partesVistas[chave]) {
        partesVistas[chave] = { nome: o.parte_nome || '', lista: [] };
        ordemPartes.push(chave);
      }
      partesVistas[chave].lista.push(o);
    });
    var multi = ordemPartes.length > 1;

    var blocos = [];
    ordemPartes.forEach(function (chave) {
      var grupo = partesVistas[chave];
      if (multi) {
        var valores = grupo.lista.map(function (o) { return rotuloSemPeca(o.rotulo_exibicao || o.rotulo, grupo.nome); }).filter(Boolean).join(' · ');
        blocos.push(
          '<div class="pedido-item__espec">' +
          '<dt>' + esc(grupo.nome || chave) + '</dt>' +
          '<dd>' + esc(valores) + '</dd>' +
          '</div>'
        );
      } else {
        grupo.lista.forEach(function (o) {
          blocos.push(
            '<div class="pedido-item__espec">' +
            '<dt>' + esc(o.atributo || 'Opção') + '</dt>' +
            '<dd>' + esc(o.rotulo_exibicao || o.rotulo || o.codigo) + '</dd>' +
            '</div>'
          );
        });
      }
    });

    return '<dl class="pedido-item__ficha" aria-label="Configuração do item">' + blocos.join('') + '</dl>';
  }

  function htmlServicosItem(item) {
    var servs = Array.isArray(item.servicos) ? item.servicos : [];
    if (!servs.length) return '';
    return '<div class="pedido-item__servicos">' +
      '<p class="pedido-item__subrotulo">Serviços inclusos</p>' +
      '<ul class="pedido-item__lista-servicos">' +
      servs.map(function (s) {
        return '<li class="pedido-item__servico">' +
          '<span>' + esc(s.nome || s.codigo) + '</span>' +
          '<span class="preco">' + esc(U().moeda(Number(s.preco || 0))) + '</span>' +
          '</li>';
      }).join('') +
      '</ul></div>';
  }

  function htmlEntregaItem(item) {
    var e = item && item.entrega;
    if (!e) return '';
    var nomeMod = e.servico_nome || e.servico_codigo || 'Entrega';
    var dataHtml = e.data_entrega
      ? 'entrega prevista em <time class="data" datetime="' + esc(e.data_entrega) + '"><strong>' + esc(dataLongaSegura(e.data_entrega)) + '</strong></time>'
      : 'prazo confirmado após aprovação da arte';
    var prazoStr = typeof e.prazo_dias_uteis === 'number' ? ' (' + textoDiasUteis(e.prazo_dias_uteis) + ')' : '';
    var corteStr = e.corte_arte ? textoCorte(e.corte_arte, e.inicio_producao) : '';

    return '<div class="pedido-item__entrega">' +
      '<div class="pedido-item__entrega-info">' +
      ic('caminhao') +
      '<p class="pedido-item__entrega-texto">' +
      '<strong>' + esc(nomeMod) + '</strong> · ' + dataHtml + esc(prazoStr) +
      (corteStr ? '<span class="pedido-item__entrega-corte">Envie a arte até ' + esc(corteStr) + '.</span>' : '') +
      '</p>' +
      '</div>' +
      (e.preco_frete != null ? '<span class="pedido-item__entrega-valor preco">' + esc(U().moeda(Number(e.preco_frete))) + '</span>' : '') +
      '</div>';
  }

  function htmlItem(item) {
    var qtd = Number(item.quantidade || 0);
    var precoProd = Number(item.preco_produto || 0);
    var precoServ = Number(item.preco_servicos || 0);
    var subtotalItem = R()
      ? R().reais(R().centavos(precoProd) + R().centavos(precoServ))
      : (precoProd + precoServ);
    var unitStr = item.preco_unitario != null ? ' · ' + U().moeda(Number(item.preco_unitario)) + ' cada' : '';
    var qtdStr = U().numero(qtd) + (qtd === 1 ? ' unidade' : ' unidades');
    var fichaHtml = htmlFichaItem(item);
    var servicosHtml = htmlServicosItem(item);

    return '<li class="pedido-item">' +
      '<div class="pedido-item__cabeca">' +
      ' <div class="pedido-item__identidade">' +
      htmlMidiaItem(item) +
      '  <div class="pedido-item__info">' +
      '   <h3 class="pedido-item__nome">' + esc(item.produto_nome || item.produto_codigo || 'Produto') + '</h3>' +
      '   <p class="pequeno pedido-item__qtd">' + esc(qtdStr + unitStr) + '</p>' +
      '  </div>' +
      ' </div>' +
      ' <div class="pedido-item__preco-bloco">' +
      '  <span class="pedido-item__preco preco">' + esc(U().moeda(subtotalItem)) + '</span>' +
      (precoServ > 0
        ? '<p class="pequeno pedido-item__preco-detalhe">' + esc(U().moeda(precoProd)) + ' produto + ' + esc(U().moeda(precoServ)) + ' serviços</p>'
        : '') +
      ' </div>' +
      '</div>' +
      (fichaHtml || servicosHtml
        ? '<div class="pedido-item__corpo">' + fichaHtml + servicosHtml + '</div>'
        : '') +
      htmlEntregaItem(item) +
      '</li>';
  }

  function htmlTrilha(datas) {
    var dataArte = datas.corteFormatado
      ? 'Até ' + (datas.diaCorte
        ? '<time datetime="' + esc(datas.diaCorte) + '">' + esc(datas.corteFormatado) + '</time>'
        : esc(datas.corteFormatado))
      : 'Aguardando envio';

    var dataProva = datas.inicioMaisCedo
      ? 'Previsão: <time datetime="' + esc(datas.inicioMaisCedo) + '">' + esc(dataCurtaSegura(datas.inicioMaisCedo)) + '</time>'
      : 'Após envio da arte';

    var dataProducao = '';
    if (datas.inicioMaisCedo && datas.fimProdMaisTarde && datas.fimProdMaisTarde !== datas.inicioMaisCedo) {
      dataProducao = '<time datetime="' + esc(datas.inicioMaisCedo) + '">' + esc(dataCurtaSegura(datas.inicioMaisCedo)) + '</time>' +
        ' a <time datetime="' + esc(datas.fimProdMaisTarde) + '">' + esc(dataCurtaSegura(datas.fimProdMaisTarde)) + '</time>';
    } else if (datas.inicioMaisCedo) {
      dataProducao = 'A partir de <time datetime="' + esc(datas.inicioMaisCedo) + '">' + esc(dataCurtaSegura(datas.inicioMaisCedo)) + '</time>';
    } else {
      dataProducao = 'Após aprovação da prova';
    }

    var dataEnvio = '';
    if (datas.primeiraEntrega && datas.ultimaEntrega && datas.primeiraEntrega !== datas.ultimaEntrega) {
      dataEnvio = 'Entrega: <time datetime="' + esc(datas.primeiraEntrega) + '">' + esc(dataCurtaSegura(datas.primeiraEntrega)) + '</time>' +
        ' a <time datetime="' + esc(datas.ultimaEntrega) + '">' + esc(dataCurtaSegura(datas.ultimaEntrega)) + '</time>';
    } else if (datas.ultimaEntrega) {
      dataEnvio = 'Entrega prevista: <time datetime="' + esc(datas.ultimaEntrega) + '">' + esc(dataCurtaSegura(datas.ultimaEntrega)) + '</time>';
    } else {
      dataEnvio = 'Conforme modalidade escolhida';
    }

    var passos = [
      {
        num: '01',
        nome: 'Arte',
        atual: true,
        dataHtml: dataArte,
        desc: 'Envie o arquivo fechado ou o seu logo para conferência.'
      },
      {
        num: '02',
        nome: 'Prova digital',
        atual: false,
        dataHtml: dataProva,
        desc: 'Você confere o posicionamento da arte antes de imprimir.'
      },
      {
        num: '03',
        nome: 'Produção',
        atual: false,
        dataHtml: dataProducao,
        desc: 'Impressão, corte e acabamento das embalagens.'
      },
      {
        num: '04',
        nome: 'Envio',
        atual: false,
        dataHtml: dataEnvio,
        desc: 'Despacho e entrega no endereço informado.'
      }
    ];

    return '<ol class="pedido-trilha" aria-label="Etapas do pedido">' +
      passos.map(function (p) {
        return '<li class="pedido-trilha__passo"' + (p.atual ? ' aria-current="step"' : '') + '>' +
          '<div class="pedido-trilha__cabeca">' +
          ' <span class="pedido-trilha__marcador" aria-hidden="true">' + p.num + '</span>' +
          '</div>' +
          '<div class="pedido-trilha__conteudo">' +
          ' <div class="pedido-trilha__topo">' +
          '  <h3 class="pedido-trilha__nome">' + esc(p.nome) + '</h3>' +
          (p.atual ? '<span class="selo selo--info">Etapa atual</span>' : '') +
          ' </div>' +
          ' <p class="pedido-trilha__data">' + p.dataHtml + '</p>' +
          ' <p class="pequeno pedido-trilha__desc">' + esc(p.desc) + '</p>' +
          '</div>' +
          '</li>';
      }).join('') +
      '</ol>';
  }

  function htmlContato(contato) {
    var c = contato && typeof contato === 'object' ? contato : {};
    var linhas = [];
    var nome = primeiroValor(c, ['nome', 'nome_completo', 'responsavel', 'destinatario']);
    var email = primeiroValor(c, ['email', 'e_mail']);
    var telefone = primeiroValor(c, ['telefone', 'whatsapp', 'celular']);
    var empresa = primeiroValor(c, ['empresa', 'razao_social']);
    var doc = primeiroValor(c, ['documento', 'cpf_cnpj', 'cnpj', 'cpf']);

    if (nome) linhas.push(['Nome', nome]);
    if (empresa) linhas.push(['Empresa', empresa]);
    if (email) linhas.push(['E-mail', email]);
    if (telefone) linhas.push(['Telefone', telefone]);
    if (doc) linhas.push(['CPF ou CNPJ', doc]);

    if (!linhas.length) {
      return '<p class="pedido-dado__texto suave">Dados de contato não informados.</p>';
    }
    return '<dl class="pedido-dado__lista">' +
      linhas.map(function (par) {
        return '<div class="pedido-dado__linha"><dt>' + esc(par[0]) + '</dt><dd>' + esc(par[1]) + '</dd></div>';
      }).join('') +
      '</dl>';
  }

  function htmlEndereco(endereco, cepFallback) {
    if (typeof endereco === 'string' && endereco.trim()) {
      return '<p class="pedido-dado__texto">' + esc(endereco.trim()) + '</p>' +
        (cepFallback ? '<p class="pedido-dado__texto suave">CEP ' + esc(cepFallback) + '</p>' : '');
    }
    var e = endereco && typeof endereco === 'object' ? endereco : {};
    var rua = primeiroValor(e, ['logradouro', 'rua', 'endereco']);
    var num = primeiroValor(e, ['numero']);
    var comp = primeiroValor(e, ['complemento']);
    var bairro = primeiroValor(e, ['bairro']);
    var cidade = primeiroValor(e, ['cidade', 'localidade']);
    var uf = primeiroValor(e, ['uf', 'estado']);
    var cep = primeiroValor(e, ['cep']) || (cepFallback ? String(cepFallback) : '');
    var dest = primeiroValor(e, ['destinatario', 'recebedor']);
    var ref = primeiroValor(e, ['referencia']);

    var linhas = [];
    if (dest) linhas.push(dest);
    if (rua || num) {
      linhas.push([rua, num ? 'nº ' + num : ''].filter(Boolean).join(', ') + (comp ? ' · ' + comp : ''));
    } else if (comp) {
      linhas.push(comp);
    }
    if (bairro || cidade || uf) {
      var cidUf = [cidade, uf ? uf.toUpperCase() : ''].filter(Boolean).join(' - ');
      linhas.push([bairro, cidUf].filter(Boolean).join(' · '));
    }
    if (cep) linhas.push('CEP ' + cep);
    if (ref) linhas.push('Referência: ' + ref);

    if (!linhas.length) {
      return '<p class="pedido-dado__texto suave">Endereço de entrega não informado.</p>';
    }
    return '<p class="pedido-dado__texto">' + linhas.map(esc).join('<br>') + '</p>';
  }

  function htmlPagamento(pagamento) {
    var forma = '';
    var detalhe = '';

    if (typeof pagamento === 'string' && pagamento.trim()) {
      var chave = pagamento.trim().toLowerCase();
      forma = NOMES_PAGAMENTO[chave] || pagamento.trim();
    } else if (pagamento && typeof pagamento === 'object') {
      var rot = primeiroValor(pagamento, ['rotulo', 'nome', 'titulo', 'label']);
      var cod = primeiroValor(pagamento, ['metodo', 'forma', 'tipo', 'codigo']).toLowerCase();
      forma = rot || NOMES_PAGAMENTO[cod] || cod;
      var parcelas = pagamento.parcelas != null ? Number(pagamento.parcelas) : 0;
      var desc = primeiroValor(pagamento, ['descricao', 'detalhe', 'observacao', 'resumo']);
      var finalCartao = primeiroValor(pagamento, ['final', 'ultimos_digitos']);
      var partesDet = [];
      if (parcelas > 1) partesDet.push(parcelas + 'x');
      else if (parcelas === 1) partesDet.push('À vista');
      if (finalCartao) partesDet.push('final ' + finalCartao);
      if (desc) partesDet.push(desc);
      detalhe = partesDet.join(' · ');
    }

    if (!forma) forma = 'Pagamento simulado';

    return '<dl class="pedido-dado__lista">' +
      '<div class="pedido-dado__linha"><dt>Forma escolhida</dt><dd>' + esc(forma) + '</dd></div>' +
      (detalhe ? '<div class="pedido-dado__linha"><dt>Condição</dt><dd>' + esc(detalhe) + '</dd></div>' : '') +
      '<div class="pedido-dado__linha"><dt>Situação</dt><dd>Confirmado no protótipo</dd></div>' +
      '</dl>' +
      '<p class="pequeno pedido-dado__nota">Pagamento simulado: nenhuma cobrança real foi feita.</p>';
  }

  function htmlTotais(pedido, datas) {
    var t = pedido.totais || {};
    var produtos = Number(t.produtos || 0);
    var servicos = Number(t.servicos || 0);
    var freteTransporte = t.transporte != null ? Number(t.transporte) : Number(t.frete || 0);
    var taxa = Number(t.taxa_producao || 0);
    var total = Number(t.total || 0);
    var remTexto = datas.remessas === 1 ? '1 remessa' : U().numero(datas.remessas) + ' remessas';

    return '<aside class="pedido-totais" aria-labelledby="pedido-totais-titulo">' +
      '<h2 class="titulo-3 pedido-totais__titulo" id="pedido-totais-titulo">Resumo de valores</h2>' +
      '<dl class="pedido-totais__lista">' +
      ' <div class="pedido-totais__linha"><dt>Produtos</dt><dd class="preco">' + esc(U().moeda(produtos)) + '</dd></div>' +
      ' <div class="pedido-totais__linha"><dt>Serviços</dt><dd class="preco">' + esc(U().moeda(servicos)) + '</dd></div>' +
      ' <div class="pedido-totais__linha"><dt>Transporte</dt><dd class="preco">' + esc(U().moeda(freteTransporte)) + '</dd></div>' +
      ' <div class="pedido-totais__linha"><dt>Taxa de produção</dt><dd class="preco">' + esc(U().moeda(taxa)) + '</dd></div>' +
      '</dl>' +
      '<div class="pedido-totais__final">' +
      ' <span class="pedido-totais__final-rotulo">Total</span>' +
      ' <strong class="pedido-totais__final-valor preco">' + esc(U().moeda(total)) + '</strong>' +
      '</div>' +
      '<p class="pequeno pedido-totais__meta">' + esc(remTexto) + (pedido.cep ? ' · CEP ' + esc(pedido.cep) : '') + '</p>' +
      '<div class="pedido-totais__acoes">' +
      ' <a class="botao botao--secundario botao--bloco" href="#/produtos">Ver outros produtos</a>' +
      '</div>' +
      '</aside>';
  }

  function renderVazio(main, numero) {
    var detalhe = numero
      ? 'O pedido ' + esc(numero) + ' não está salvo neste navegador. Os pedidos deste protótipo ficam disponíveis apenas onde foram confirmados.'
      : 'Este endereço não traz um número de pedido válido.';

    main.innerHTML =
      '<div class="container pedido pedido--vazio">' +
      ' <nav class="migalhas" aria-label="Você está em">' +
      '  <ol><li><a href="#/">Início</a></li><li><span aria-current="page">Pedido</span></li></ol>' +
      ' </nav>' +
      ' <div class="vazio">' +
      C().caixaPG() +
      '  <h1 class="pedido__vazio-titulo">Não encontramos este pedido</h1>' +
      '  <p class="suave pedido__vazio-texto">' + detalhe + '</p>' +
      '  <div class="pedido__vazio-acoes">' +
      '   <a class="botao botao--primario" href="#/produtos">Ver produtos</a>' +
      '   <a class="botao botao--secundario" href="#/carrinho">Ir para o carrinho</a>' +
      '  </div>' +
      ' </div>' +
      '</div>';

    return {
      titulo: 'Pedido não encontrado',
      descricao: 'Não encontramos este pedido no protótipo da PG Embalagem.'
    };
  }

  function render(main, params) {
    var numero = params && params.numero ? String(params.numero).trim() : '';
    var pedido = (numero && PG.Carrinho && PG.Carrinho.pedido) ? PG.Carrinho.pedido(numero) : null;

    if (!pedido) return renderVazio(main, numero);

    var datas = calcularDatas(pedido);
    var email = primeiroValor(pedido.contato, ['email', 'e_mail']);
    var criadoFmt = formatarDataHora(pedido.criado_em);
    var hrefArte = '#/pedido/' + encodeURIComponent(pedido.numero) + '/arte';
    var itens = Array.isArray(pedido.itens) ? pedido.itens : [];
    var emp = PG.empresa || {};

    var tituloProximo = '';
    if (datas.corteFormatado && datas.entregaDestaque) {
      tituloProximo = 'Envie a arte até ' + datas.corteFormatado + ' para manter a entrega em ' + dataLongaSegura(datas.entregaDestaque);
    } else if (datas.corteFormatado) {
      tituloProximo = 'Envie a arte até ' + datas.corteFormatado + ' para liberar a produção';
    } else if (datas.entregaDestaque) {
      tituloProximo = 'Envie a arte para manter a entrega prevista em ' + dataLongaSegura(datas.entregaDestaque);
    } else {
      tituloProximo = 'Envie a arte para iniciarmos a conferência e a produção';
    }

    var apoioProximo = 'O prazo de produção conta depois da aprovação da arte.';
    if (datas.remessas > 1 && datas.primeiraEntrega && datas.ultimaEntrega && datas.primeiraEntrega !== datas.ultimaEntrega) {
      apoioProximo += ' Este pedido tem ' + U().numero(datas.remessas) + ' remessas, com entregas previstas entre ' +
        dataCurtaSegura(datas.primeiraEntrega) + ' e ' + dataCurtaSegura(datas.ultimaEntrega) + '.';
    }

    main.innerHTML =
      '<div class="container pedido">' +
      ' <div class="pedido__marca-print" aria-hidden="true">' +
      '  <strong>' + esc(emp.nome || 'PG Embalagem') + '</strong>' +
      '  <span>Resumo do pedido ' + esc(pedido.numero) + (emp.cnpj ? ' · CNPJ ' + esc(emp.cnpj) + ' (fictício)' : '') + '</span>' +
      ' </div>' +
      ' <nav class="migalhas" aria-label="Você está em">' +
      '  <ol>' +
      '   <li><a href="#/">Início</a></li>' +
      '   <li><span aria-current="page">Pedido ' + esc(pedido.numero) + '</span></li>' +
      '  </ol>' +
      ' </nav>' +
      ' <header class="pedido__topo">' +
      '  <div class="pedido__topo-texto">' +
      '   <h1 class="titulo-1 pedido__titulo">Pedido ' + esc(pedido.numero) + ' confirmado</h1>' +
      (email
        ? '<p class="pedido__resumo-email">Enviamos o resumo para <strong>' + esc(email) + '</strong>.</p>' +
          '<p class="pequeno pedido__nota-ficticio">Este e-mail é fictício e nenhuma mensagem é enviada de verdade neste protótipo.</p>'
        : '<p class="pedido__resumo-email">O resumo deste pedido está salvo neste navegador.</p>' +
          '<p class="pequeno pedido__nota-ficticio">Este é um protótipo com dados fictícios; nenhum e-mail é enviado de verdade.</p>') +
      (criadoFmt
        ? '<p class="pequeno pedido__data-registro">Confirmado em <time datetime="' + esc(pedido.criado_em) + '">' + esc(criadoFmt) + '</time></p>'
        : '') +
      '  </div>' +
      '  <div class="pedido__topo-acoes pedido__acoes-tela">' +
      '   <button type="button" class="botao botao--secundario botao--compacto" data-imprimir-pedido>' + ic('arquivo') + ' Imprimir resumo</button>' +
      '  </div>' +
      ' </header>' +
      ' <section class="pedido-proximo" aria-labelledby="pedido-proximo-titulo">' +
      '  <div class="pedido-proximo__corpo">' +
      '   <p class="pequeno pedido-proximo__rotulo">Próximo passo</p>' +
      '   <h2 class="pedido-proximo__titulo" id="pedido-proximo-titulo">' + esc(tituloProximo) + '</h2>' +
      '   <p class="pequeno pedido-proximo__apoio">' + esc(apoioProximo) + '</p>' +
      '  </div>' +
      '  <div class="pedido-proximo__acao">' +
      '   <a class="botao botao--primario pedido-proximo__botao" href="' + esc(hrefArte) + '">' + ic('upload') + ' Enviar a arte</a>' +
      '  </div>' +
      ' </section>' +
      ' <section class="pedido-trilha-secao" aria-labelledby="pedido-trilha-titulo">' +
      '  <h2 class="titulo-2 pedido-secao__titulo" id="pedido-trilha-titulo">Acompanhamento do pedido</h2>' +
      htmlTrilha(datas) +
      ' </section>' +
      ' <div class="pedido__grade">' +
      '  <div class="pedido__coluna-principal">' +
      '   <section aria-labelledby="pedido-itens-titulo">' +
      '    <h2 class="titulo-2 pedido-secao__titulo" id="pedido-itens-titulo">Itens do pedido</h2>' +
      '    <ul class="pedido-itens">' + itens.map(htmlItem).join('') + '</ul>' +
      '   </section>' +
      '   <section aria-labelledby="pedido-dados-titulo">' +
      '    <h2 class="titulo-2 pedido-secao__titulo" id="pedido-dados-titulo">Dados do pedido</h2>' +
      '    <div class="pedido-dados__grade">' +
      '     <article class="pedido-dado">' +
      '      <div class="pedido-dado__topo"><h3 class="pedido-dado__titulo">Contato</h3></div>' +
      htmlContato(pedido.contato) +
      '     </article>' +
      '     <article class="pedido-dado">' +
      '      <div class="pedido-dado__topo"><h3 class="pedido-dado__titulo">Endereço de entrega</h3></div>' +
      htmlEndereco(pedido.endereco, pedido.cep) +
      '     </article>' +
      '     <article class="pedido-dado">' +
      '      <div class="pedido-dado__topo"><h3 class="pedido-dado__titulo">Pagamento</h3><span class="selo selo--neutro">Simulado</span></div>' +
      htmlPagamento(pedido.pagamento) +
      '     </article>' +
      '    </div>' +
      '   </section>' +
      '  </div>' +
      '  <div class="pedido__coluna-totais">' +
      htmlTotais(pedido, datas) +
      '  </div>' +
      ' </div>' +
      '</div>';

    var btnImprimir = main.querySelector('[data-imprimir-pedido]');
    if (btnImprimir) {
      btnImprimir.addEventListener('click', function () {
        if (typeof window.print === 'function') window.print();
      });
    }

    return {
      titulo: 'Pedido ' + pedido.numero + ' confirmado',
      descricao: 'Resumo do pedido ' + pedido.numero + ' na PG Embalagem, com próximo passo para envio da arte e acompanhamento.'
    };
  }

  PG.Rotas.registrar('/pedido/:numero', {
    nome: 'pedido',
    titulo: 'Pedido confirmado',
    render: render
  });
})();
