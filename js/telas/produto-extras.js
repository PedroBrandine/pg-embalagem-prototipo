/* Blocos de apoio da tela de produto (E3-C): PG.ProdutoExtras.
   Expõe: condicoes, servicos, botaoGabaritos, especificacoes, combina, avisoArte.
   Não registra rota nem mexe fora do próprio elemento (exceto abrir drawers via PG.Componentes). */
window.PG = window.PG || {};
(function () {
  'use strict';

  var D = document;
  var C = function () { return PG.Componentes; };
  var U = function () { return PG.App.Util; };
  var R = function () { return PG.regras; };
  var esc = function (s) { return C().esc(s); };
  var ic = function (n) { return C().icone(n); };

  var ESPEC_CONFIG = {
    caixa_correios: '2 tamanhos · Couché (Kraft só no P)',
    caixa_tampa: '2 peças · tampa e fundo'
  };

  var seqId = 0;
  function novoId(prefixo) {
    seqId += 1;
    return (prefixo || 'pe') + '-' + seqId;
  }

  function resolverItem(estado) {
    if (estado && estado.item) return estado.item;
    if (estado && estado.codigo && R()) {
      try { return R().produto(estado.codigo); } catch (e) { return null; }
    }
    return null;
  }

  function pluralDiasUteis(n) {
    return n === 1 ? '1 dia útil' : U().numero(n) + ' dias úteis';
  }

  function rotuloOpcaoCurto(codigoProduto, codigoOpcao) {
    var info = R() && R().opcaoInfo ? R().opcaoInfo(codigoProduto, codigoOpcao) : null;
    if (!info || !info.opcao) return codigoOpcao;
    return info.opcao.rotulo_curto || info.opcao.rotulo || codigoOpcao;
  }

  function nomeOpcaoAcabamento(codigoProduto, codigoOpcao) {
    var info = R() && R().opcaoInfo ? R().opcaoInfo(codigoProduto, codigoOpcao) : null;
    if (!info || !info.opcao) return codigoOpcao;
    var nome = info.opcao.rotulo || info.opcao.rotulo_curto || codigoOpcao;
    return nome.replace(/\s+externa$/i, '').toLowerCase();
  }

  // ---------------------------------------------------------------- 1. Condições do topo
  function prazosPorFila(codigoProduto) {
    var cat = PG.catalogo || {};
    var filas = (cat.filas || []).slice().sort(function (a, b) {
      return (a.ordem || 0) - (b.ordem || 0);
    });
    var prazos = cat.prazos_producao || [];
    var resultado = [];

    filas.forEach(function (fila) {
      var faixas = prazos.filter(function (x) {
        return x.produto === codigoProduto && x.fila === fila.codigo;
      });
      if (!faixas.length) return;
      var dias = faixas.map(function (x) { return x.dias_uteis; });
      var minDias = Math.min.apply(null, dias);
      resultado.push({
        codigo: fila.codigo,
        nome: fila.nome,
        texto: 'a partir de ' + pluralDiasUteis(minDias)
      });
    });

    return resultado;
  }

  function maiorMinimoAcabamento(item, minimoBase) {
    var regras = (item && item.regras_quantidade) || [];
    var maior = null;
    regras.forEach(function (r) {
      if (r.minimo == null) return;
      if (minimoBase != null && r.minimo <= minimoBase) return;
      if (!maior || r.minimo > maior.minimo) maior = r;
    });
    return maior;
  }

  function tetosPorOpcao(item) {
    var regras = (item && item.regras_quantidade) || [];
    return regras.filter(function (r) { return r.maximo != null; });
  }

  function nomeOpcaoTeto(codigoProduto, codigoOpcao) {
    var info = R() && R().opcaoInfo ? R().opcaoInfo(codigoProduto, codigoOpcao) : null;
    if (!info || !info.opcao) return codigoOpcao;
    if (info.atributo && info.atributo.chave === 'tamanho' && info.opcao.rotulo_curto && info.opcao.rotulo_curto.indexOf(' · ') > 0) {
      var letra = info.opcao.rotulo_curto.split(' · ')[0];
      return (info.parte && info.parte.nome ? info.parte.nome + ' ' : '') + letra;
    }
    return info.opcao.rotulo_curto || info.opcao.rotulo || codigoOpcao;
  }

  function condicoes(estado) {
    var item = resolverItem(estado);
    var codigo = (estado && estado.codigo) || (item && item.codigo);
    var ed = (item && item.editorial) || {};
    var entrada = R() && codigo ? R().precoEntrada(codigo) : null;
    var minBase = ed.quantidade_minima != null ? ed.quantidade_minima : (entrada ? entrada.quantidade_minima : 25);
    var precoBase = ed.preco_entrada != null ? ed.preco_entrada : (entrada ? entrada.preco_entrada : null);
    var minAcab = maiorMinimoAcabamento(item, minBase);
    var tetos = tetosPorOpcao(item);
    var prazos = codigo ? prazosPorFila(codigo) : [];

    var itens = [];
    itens.push({
      rotulo: 'Mínimo',
      valor: esc(U().numero(minBase) + ' un.'),
      destaque: false
    });

    if (minAcab) {
      itens.push({
        rotulo: 'Com ' + nomeOpcaoAcabamento(codigo, minAcab.opcao),
        valor: esc('mín. ' + U().numero(minAcab.minimo) + ' un.'),
        destaque: false
      });
    }

    if (tetos.length) {
      itens.push({
        rotulo: 'Limite',
        valor: esc(tetos.map(function (r) {
          return nomeOpcaoTeto(codigo, r.opcao) + ': até ' + U().numero(r.maximo) + ' un.';
        }).join(' · ')),
        destaque: false
      });
    }

    prazos.forEach(function (p) {
      itens.push({
        rotulo: 'Prazo ' + p.nome,
        valor: esc(p.texto),
        destaque: false
      });
    });

    if (precoBase != null) {
      itens.push({
        rotulo: 'A partir de',
        valor: esc(U().moeda(precoBase)),
        destaque: true
      });
    }

    var classeGrade = itens.length >= 5 ? ' produto-condicoes__lista--grade3' : ' produto-condicoes__lista--grade4';
    var el = D.createElement('section');
    el.className = 'produto-condicoes';
    el.setAttribute('aria-label', 'Condições deste produto');
    el.innerHTML =
      '<dl class="produto-condicoes__lista' + classeGrade + '">' +
      itens.map(function (it) {
        return '<div class="produto-condicoes__item' + (it.destaque ? ' produto-condicoes__item--destaque' : '') + '">' +
          '<dt class="rotulo produto-condicoes__rotulo">' + esc(it.rotulo) + '</dt>' +
          '<dd class="produto-condicoes__valor">' + it.valor + '</dd>' +
          '</div>';
      }).join('') +
      '</dl>' +
      '<p class="pequeno suave produto-condicoes__nota">Prazo de produção contado depois da aprovação da arte.</p>';

    return el;
  }

  // ---------------------------------------------------------------- 2. Serviços opcionais
  function mesmaLista(a, b) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    var sa = a.slice().sort();
    var sb = b.slice().sort();
    for (var i = 0; i < sa.length; i++) {
      if (sa[i] !== sb[i]) return false;
    }
    return true;
  }

  function nomeOpcaoParaAviso(codigoProduto, codigoOpcao) {
    if (!codigoOpcao) return '';
    var info = null;
    if (R() && R().opcaoInfo) {
      try { info = R().opcaoInfo(codigoProduto, codigoOpcao); } catch (e) { info = null; }
    }
    if (!info || !info.opcao) return String(codigoOpcao);
    var nome = info.opcao.rotulo_curto || info.opcao.rotulo || codigoOpcao;
    return String(nome).replace(/\s+externa$/i, '');
  }

  function detalhesServico(codigoServico) {
    var mapa = (PG.catalogo && PG.catalogo.servicos_adicionais) || {};
    return mapa[codigoServico] || { nome: codigoServico, descricao: '', inclui: [], nao_inclui: [] };
  }

  function validarUmServico(codigoProduto, codigoServico, opcoes) {
    if (!R() || typeof R().validarServicos !== 'function') {
      return { disponivel: true, motivo: null, opcao: null };
    }
    try {
      R().validarServicos(codigoProduto, [codigoServico], opcoes);
      return { disponivel: true, motivo: null, opcao: null };
    } catch (err) {
      var det = (err && err.detalhe) || {};
      var motivo = det.motivo ||
        'Este serviço não está disponível para a configuração atual.';
      var opcao = det.opcao || det.causador || null;
      return { disponivel: false, motivo: motivo, opcao: opcao };
    }
  }

  function causaIndisponibilidade(codigoProduto, status, opcoesAntes, opcoesDepois, qtdAntes, qtdDepois) {
    if (status && status.opcao) {
      return nomeOpcaoParaAviso(codigoProduto, status.opcao);
    }
    var adicionadas = opcoesDepois.filter(function (c) {
      return opcoesAntes.indexOf(c) < 0;
    });
    if (adicionadas.length === 1) {
      return nomeOpcaoParaAviso(codigoProduto, adicionadas[0]);
    }
    if (adicionadas.length === 2) {
      return nomeOpcaoParaAviso(codigoProduto, adicionadas[0]) + ' e ' +
        nomeOpcaoParaAviso(codigoProduto, adicionadas[1]);
    }
    if (adicionadas.length > 2) {
      return 'a configuração atual';
    }
    if (qtdDepois != null && qtdAntes != null && qtdDepois !== qtdAntes) {
      return U().numero(qtdDepois) + ' unidades';
    }
    return 'a configuração atual';
  }

  function montarTextoSaidaServicos(codigoProduto, removidos, cards, opcoesAntes, opcoesDepois, qtdAntes, qtdDepois) {
    var itens = removidos.map(function (cod) {
      var dados = detalhesServico(cod);
      var ref = cards[cod];
      return {
        nome: dados.nome || cod,
        causa: causaIndisponibilidade(
          codigoProduto,
          ref && ref.status,
          opcoesAntes,
          opcoesDepois,
          qtdAntes,
          qtdDepois
        )
      };
    });

    if (itens.length === 1) {
      return itens[0].nome + ' saiu do pedido: não vale com ' + itens[0].causa + '.';
    }

    var mesmaCausa = itens.every(function (it) { return it.causa === itens[0].causa; });
    if (mesmaCausa) {
      var nomes = itens.map(function (it) { return it.nome; });
      var listaNomes = nomes.slice(0, -1).join(', ') + ' e ' + nomes[nomes.length - 1];
      return listaNomes + ' saíram do pedido: não valem com ' + itens[0].causa + '.';
    }

    return itens.map(function (it) {
      return it.nome + ' saiu do pedido: não vale com ' + it.causa + '.';
    }).join(' ');
  }

  function htmlDrawerServico(servico, dados, status) {
    var html = '';
    if (!status.disponivel) {
      html += C().alerta('aviso', 'Indisponível nesta configuração', esc(status.motivo));
    }
    html +=
      '<dl class="servico-drawer__resumo">' +
      '<div><dt class="rotulo">Valor</dt><dd>' + esc(U().moeda(servico.preco)) + '</dd></div>' +
      '<div><dt class="rotulo">Prazo adicional</dt><dd>+' + esc(pluralDiasUteis(servico.prazo_dias)) + '</dd></div>' +
      '</dl>';
    if (dados.descricao) {
      html += '<p>' + esc(dados.descricao) + '</p>';
    }
    if (dados.inclui && dados.inclui.length) {
      html += '<h3 class="servico-drawer__titulo">O que inclui</h3><ul class="servico-drawer__lista">' +
        dados.inclui.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') +
        '</ul>';
    }
    if (dados.nao_inclui && dados.nao_inclui.length) {
      html += '<h3 class="servico-drawer__titulo">Não inclui</h3><ul class="servico-drawer__lista">' +
        dados.nao_inclui.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') +
        '</ul>';
    }
    var notas = [];
    if (dados.revisoes) notas.push(dados.revisoes);
    notas.push('Soma ' + pluralDiasUteis(servico.prazo_dias) + ' à produção, contados depois da aprovação da arte.');
    html += '<p class="pequeno suave servico-drawer__nota">' + esc(notas.join(' ')) + '</p>';
    return html;
  }

  function servicos(estado, aoMudar) {
    var estadoAtual = estado || {};
    var codigoProduto = estadoAtual.codigo || (estadoAtual.item && estadoAtual.item.codigo) || '';
    var opcoesAnteriores = Array.isArray(estadoAtual.opcoes) ? estadoAtual.opcoes.slice() : [];
    var quantidadeAnterior = estadoAtual.quantidade;
    var ofertados = codigoProduto && R() ? R().servicosDoProduto(codigoProduto) : [];
    var selecionadosInicial = Array.isArray(estadoAtual.servicos) ? estadoAtual.servicos.slice() : [];
    var cards = {};
    var ultimoAvisoServicos = [];
    var drawerAtivo = null;
    var codigoDrawerAtivo = null;

    var raiz = D.createElement('fieldset');
    raiz.className = 'produto-servicos';

    var legenda = D.createElement('legend');
    legenda.className = 'produto-servicos__legenda';
    legenda.textContent = 'Serviços opcionais';
    raiz.appendChild(legenda);

    var ajuda = D.createElement('p');
    ajuda.className = 'pequeno produto-servicos__ajuda';
    ajuda.textContent = 'Opcional. O prazo do serviço soma aos dias úteis de produção, depois da aprovação da arte.';
    raiz.appendChild(ajuda);

    var avisoEl = D.createElement('div');
    avisoEl.className = 'produto-servicos__aviso';
    avisoEl.setAttribute('data-servicos-aviso', '');
    raiz.appendChild(avisoEl);

    var listaEl = D.createElement('div');
    listaEl.className = 'produto-servicos__lista';
    raiz.appendChild(listaEl);

    function limparAviso() {
      ultimoAvisoServicos = [];
      avisoEl.innerHTML = '';
    }

    function mostrarAviso(texto) {
      avisoEl.innerHTML = '';
      avisoEl.appendChild(C().avisoMudanca({
        texto: esc(texto),
        anuncio: texto
      }));
      C().anunciar(texto);
    }

    function lerMarcados() {
      var codigos = [];
      ofertados.forEach(function (s) {
        var ref = cards[s.codigo];
        if (ref && ref.input.checked && !ref.input.disabled) codigos.push(s.codigo);
      });
      return codigos;
    }

    function notificar() {
      if (typeof aoMudar === 'function') aoMudar(lerMarcados());
    }

    function aplicarEstadoCard(ref, marcado, status) {
      var disponivel = status.disponivel;
      ref.status = status;
      ref.input.disabled = !disponivel;
      ref.input.checked = disponivel && marcado;
      ref.card.classList.toggle('servico-cartao--marcado', ref.input.checked);
      ref.card.classList.toggle('servico-cartao--indisponivel', !disponivel);

      if (!disponivel) {
        ref.motivoEl.innerHTML = ic('aviso') + '<span>' + esc(status.motivo) + '</span>';
        ref.motivoEl.hidden = false;
        ref.input.setAttribute('aria-describedby', ref.prazoId + ' ' + ref.motivoId);
      } else {
        ref.motivoEl.innerHTML = '';
        ref.motivoEl.hidden = true;
        ref.input.setAttribute('aria-describedby', ref.prazoId);
      }
    }

    function abrirDrawerServico(servico, ref, gatilho) {
      var dados = detalhesServico(servico.codigo);
      var botaoFechar = '<button type="button" class="botao botao--secundario" data-fechar-camada>Fechar</button>';
      var botaoAcao = '';
      if (ref.status.disponivel) {
        var textoAcao = ref.input.checked
          ? 'Remover do pedido'
          : 'Incluir no pedido (' + esc(U().moeda(servico.preco)) + ')';
        botaoAcao = '<button type="button" class="botao botao--secundario" data-alternar-servico>' + textoAcao + '</button>';
      }

      codigoDrawerAtivo = servico.codigo;
      drawerAtivo = C().drawer({
        id: novoId('drawer-servico'),
        titulo: dados.nome,
        lado: 'direita',
        gatilho: gatilho,
        conteudo: htmlDrawerServico(servico, dados, ref.status),
        rodape: botaoFechar + botaoAcao,
        aoFechar: function () {
          drawerAtivo = null;
          codigoDrawerAtivo = null;
        }
      });

      var btnAlt = drawerAtivo.el.querySelector('[data-alternar-servico]');
      if (btnAlt) {
        btnAlt.addEventListener('click', function () {
          if (ref.input.disabled) return;
          limparAviso();
          ref.input.checked = !ref.input.checked;
          ref.card.classList.toggle('servico-cartao--marcado', ref.input.checked);
          notificar();
          C().anunciar(dados.nome + (ref.input.checked ? ' incluído no pedido.' : ' removido do pedido.'));
          if (drawerAtivo) drawerAtivo.fechar();
        });
      }
    }

    function montarLista(codProd, listaServicos, selecionados, opcoes) {
      codigoProduto = codProd;
      ofertados = listaServicos;
      cards = {};
      limparAviso();
      listaEl.innerHTML = '';
      raiz.hidden = !ofertados.length;

      ofertados.forEach(function (s) {
        var dados = detalhesServico(s.codigo);
        var inputId = novoId('srv-chk');
        var prazoId = novoId('srv-prz');
        var motivoId = novoId('srv-mot');

        var card = D.createElement('div');
        card.className = 'servico-cartao';
        card.setAttribute('data-servico', s.codigo);
        card.innerHTML =
          '<label class="escolha servico-cartao__escolha" for="' + inputId + '">' +
          ' <input type="checkbox" id="' + inputId + '" value="' + esc(s.codigo) + '">' +
          ' <span class="escolha__texto">' +
          '  <span class="servico-cartao__cabeca">' +
          '   <span class="servico-cartao__nome">' + esc(dados.nome) + '</span>' +
          '   <strong class="servico-cartao__preco">+ ' + esc(U().moeda(s.preco)) + '</strong>' +
          '  </span>' +
          '  <span class="selo selo--info servico-cartao__prazo" id="' + prazoId + '">+' + esc(pluralDiasUteis(s.prazo_dias)) + '</span>' +
          ' </span>' +
          '</label>' +
          '<p class="servico-cartao__motivo" id="' + motivoId + '" hidden></p>' +
          '<div class="servico-cartao__acoes">' +
          ' <button type="button" class="botao botao--texto servico-cartao__saiba" aria-haspopup="dialog" aria-expanded="false" data-saiba-mais>' +
          'Ver o que inclui<span class="visualmente-oculto">: ' + esc(dados.nome) + '</span></button>' +
          '</div>';

        var input = card.querySelector('input[type="checkbox"]');
        var motivoEl = card.querySelector('.servico-cartao__motivo');
        var btnSaiba = card.querySelector('[data-saiba-mais]');

        var ref = {
          servico: s,
          card: card,
          input: input,
          motivoEl: motivoEl,
          btnSaiba: btnSaiba,
          prazoId: prazoId,
          motivoId: motivoId,
          status: { disponivel: true, motivo: null, opcao: null }
        };
        cards[s.codigo] = ref;

        var status = validarUmServico(codigoProduto, s.codigo, opcoes);
        aplicarEstadoCard(ref, selecionados.indexOf(s.codigo) >= 0, status);

        input.addEventListener('change', function () {
          limparAviso();
          ref.card.classList.toggle('servico-cartao--marcado', ref.input.checked);
          notificar();
        });

        btnSaiba.addEventListener('click', function () {
          abrirDrawerServico(s, ref, btnSaiba);
        });

        listaEl.appendChild(card);
      });
    }

    montarLista(codigoProduto, ofertados, selecionadosInicial, opcoesAnteriores);

    function atualizar(novoEstado) {
      estadoAtual = novoEstado || {};
      var novoCodigo = estadoAtual.codigo || (estadoAtual.item && estadoAtual.item.codigo) || codigoProduto;
      var opcoesAntes = opcoesAnteriores.slice();
      var qtdAntes = quantidadeAnterior;
      var opcoesNovas = Array.isArray(estadoAtual.opcoes) ? estadoAtual.opcoes.slice() : [];
      var qtdNova = estadoAtual.quantidade;
      var novaLista = novoCodigo && R() ? R().servicosDoProduto(novoCodigo) : [];
      var marcadosAntes = lerMarcados();
      var selecionados = Array.isArray(estadoAtual.servicos) ? estadoAtual.servicos : marcadosAntes;

      opcoesAnteriores = opcoesNovas;
      quantidadeAnterior = qtdNova;

      if (novoCodigo !== codigoProduto) {
        montarLista(novoCodigo, novaLista, selecionados, opcoesNovas);
        return;
      }

      ofertados.forEach(function (s) {
        var ref = cards[s.codigo];
        if (!ref) return;
        var status = validarUmServico(codigoProduto, s.codigo, opcoesNovas);
        aplicarEstadoCard(ref, selecionados.indexOf(s.codigo) >= 0, status);
      });

      var marcadosDepois = lerMarcados();
      var candidatosAntes = marcadosAntes.slice();
      selecionados.forEach(function (cod) {
        if (candidatosAntes.indexOf(cod) < 0) candidatosAntes.push(cod);
      });
      var removidos = candidatosAntes.filter(function (cod) {
        var ref = cards[cod];
        return marcadosDepois.indexOf(cod) < 0 && ref && !ref.status.disponivel;
      });

      if (removidos.length) {
        ultimoAvisoServicos = removidos.slice();
        var textoAviso = montarTextoSaidaServicos(
          codigoProduto,
          removidos,
          cards,
          opcoesAntes,
          opcoesNovas,
          qtdAntes,
          qtdNova
        );
        if (typeof aoMudar === 'function') aoMudar(marcadosDepois);
        mostrarAviso(textoAviso);
      } else if (ultimoAvisoServicos.length) {
        var algumVoltou = ultimoAvisoServicos.some(function (cod) {
          return cards[cod] && cards[cod].status && cards[cod].status.disponivel;
        });
        if (algumVoltou || !mesmaLista(opcoesAntes, opcoesNovas)) {
          limparAviso();
        }
      }

      if (drawerAtivo && drawerAtivo.el && drawerAtivo.el.isConnected && codigoDrawerAtivo && cards[codigoDrawerAtivo]) {
        var refAtiva = cards[codigoDrawerAtivo];
        drawerAtivo.corpo.innerHTML = htmlDrawerServico(refAtiva.servico, detalhesServico(codigoDrawerAtivo), refAtiva.status);
        var btnAltAtivo = drawerAtivo.el.querySelector('[data-alternar-servico]');
        if (btnAltAtivo) {
          btnAltAtivo.hidden = !refAtiva.status.disponivel;
          if (refAtiva.status.disponivel) {
            btnAltAtivo.textContent = refAtiva.input.checked
              ? 'Remover do pedido'
              : 'Incluir no pedido (' + U().moeda(refAtiva.servico.preco) + ')';
          }
        }
      }
    }

    return { el: raiz, atualizar: atualizar };
  }

  // ---------------------------------------------------------------- 3. Botão e drawer de gabaritos
  function legendaFacaAtual(estado, item, superf) {
    var codigo = (estado && estado.codigo) || (item && item.codigo);
    var opcoes = (estado && Array.isArray(estado.opcoes)) ? estado.opcoes : [];
    var tamanho = '';
    if (codigo && opcoes.length && R()) {
      for (var i = 0; i < opcoes.length; i++) {
        var info = R().opcaoInfo(codigo, opcoes[i]);
        if (info && info.atributo && info.atributo.chave === 'tamanho') {
          tamanho = rotuloOpcaoCurto(codigo, opcoes[i]);
          break;
        }
      }
    }
    if (!tamanho && item && item.editorial && item.editorial.medida) {
      tamanho = item.editorial.medida;
    }

    var area = '';
    if (superf && superf.length === 1) {
      area = 'Área impressa ' + U().numero(superf[0].largura_mm) + ' × ' + U().numero(superf[0].altura_mm) + ' mm';
    } else if (superf && superf.length > 1) {
      var mesma = superf.every(function (s) {
        return s.largura_mm === superf[0].largura_mm && s.altura_mm === superf[0].altura_mm;
      });
      if (mesma) {
        area = 'Área impressa ' + U().numero(superf[0].largura_mm) + ' × ' + U().numero(superf[0].altura_mm) + ' mm por peça';
      } else {
        area = 'Área impressa: ' + superf.map(function (s) {
          return s.parte_nome + ' ' + U().numero(s.largura_mm) + ' × ' + U().numero(s.altura_mm) + ' mm';
        }).join(', ');
      }
    }

    return [tamanho, area].filter(Boolean).join(' · ');
  }

  function textoFormatoGabarito(g) {
    var fmt = g.formato === 'canva' ? 'Canva' : String(g.formato || '').toUpperCase();
    var ori = g.orientacao && g.orientacao !== 'unica' ? ' ' + g.orientacao : '';
    return fmt + ori;
  }

  function textoPecaGabarito(g) {
    if (g.escopo === 'conjunto') return 'Conjunto (tampa e fundo)';
    return g.parte_nome || g.parte_codigo || 'Peça';
  }

  function montarConteudoGabaritos(estado) {
    var skus = (estado && Array.isArray(estado.skus)) ? estado.skus.filter(Boolean) : [];
    if (!skus.length) {
      return '<div class="vazio vazio--pequeno produto-gabaritos__vazio">' +
        C().caixaPG('pg-caixa--pequena') +
        '<h3 class="vazio__titulo">Escolha o tamanho para ver o gabarito</h3>' +
        '<p class="suave">Selecione as opções do produto para carregar as medidas e os arquivos da faca.</p>' +
        '</div>' +
        '<p class="pequeno suave produto-gabaritos__nota">Feche o arquivo em CMYK e envie depois do pedido.</p>';
    }

    var item = resolverItem(estado);
    var multi = item && item.partes ? item.partes.length > 1 : skus.length > 1;
    var gabs = R() ? R().gabaritosDisponiveis(skus) : [];
    var superf = R() ? R().superficiesDasVariantes(skus) : [];
    var contexto = legendaFacaAtual(estado, item, superf);

    var html = '';
    if (contexto) {
      html += '<div class="produto-gabaritos__contexto">' +
        '<p class="rotulo produto-gabaritos__contexto-rotulo">Faca da configuração atual</p>' +
        '<p class="produto-gabaritos__contexto-valor">' + esc(contexto) + '</p>' +
        '</div>';
    }

    if (superf.length) {
      html += '<h3 class="produto-gabaritos__subtitulo">Medidas da área de impressão</h3>' +
        '<ul class="produto-gabaritos__superficies">' +
        superf.map(function (s) {
          return '<li class="produto-gabaritos__superficie">' +
            '<div class="produto-gabaritos__superficie-topo">' +
            '<span class="produto-gabaritos__superficie-nome">' + esc(s.rotulo) + '</span>' +
            '<span class="produto-gabaritos__superficie-medida">' + esc(U().numero(s.largura_mm) + ' × ' + U().numero(s.altura_mm) + ' mm') + '</span>' +
            '</div>' +
            '<p class="produto-gabaritos__superficie-spec">' +
            'Sangria ' + esc(U().numero(s.sangria_mm)) + ' mm · margem de segurança ' + esc(U().numero(s.margem_seguranca_mm)) + ' mm · mínimo ' + esc(U().numero(s.dpi_minimo)) + ' dpi' +
            '</p></li>';
        }).join('') +
        '</ul>';
    }

    if (gabs.length) {
      html += '<h3 class="produto-gabaritos__subtitulo">Arquivos da faca</h3>' +
        '<ul class="gabarito-lista">' +
        gabs.map(function (g) {
          var fmt = PG.Formatos && PG.Formatos.gabarito ? PG.Formatos.gabarito(g, multi) : { verbo: 'Baixar', icone: 'download' };
          var peca = multi ? textoPecaGabarito(g) : '';
          var formato = textoFormatoGabarito(g);
          var verbo = fmt.verbo || 'Baixar';
          return '<li class="gabarito-item">' +
            '<div class="gabarito-item__info">' +
            (peca ? '<span class="gabarito-item__peca">' + esc(peca) + '</span>' : '') +
            '<span class="gabarito-item__formato">' + esc(formato) + '</span>' +
            '</div>' +
            '<a class="botao botao--secundario botao--compacto gabarito-item__link" href="' + esc(g.url_externa || '#') + '" target="_blank" rel="noopener">' +
            esc(verbo) + ' ' + ic(fmt.icone || 'externo') +
            '<span class="visualmente-oculto"> ' + esc(formato) + (peca ? ' · ' + esc(peca) : '') + ' (abre em nova aba)</span>' +
            '</a>' +
            '</li>';
        }).join('') +
        '</ul>';
    } else {
      var emp = PG.empresa || {};
      html += '<div class="vazio vazio--pequeno produto-gabaritos__vazio">' +
        C().caixaPG('pg-caixa--pequena') +
        '<h3 class="vazio__titulo">Arquivo desta variação sob solicitação</h3>' +
        '<p class="suave">Use as medidas acima ou peça o arquivo pronto da faca pelo WhatsApp.</p>' +
        (emp.whatsapp_link
          ? '<a class="whatsapp-inline" href="' + esc(emp.whatsapp_link) + '" target="_blank" rel="noopener">' +
            ic('whatsapp') + ' Pedir a faca pelo WhatsApp<span class="visualmente-oculto"> (abre em nova aba)</span></a>'
          : '') +
        '</div>';
    }

    html += '<p class="pequeno suave produto-gabaritos__nota">Feche o arquivo em CMYK e envie depois do pedido.</p>';
    return html;
  }

  function botaoGabaritos(estado) {
    var estadoAtual = estado || {};
    var drawerAberto = null;

    var btn = D.createElement('button');
    btn.type = 'button';
    btn.className = 'botao botao--secundario produto-gabaritos__botao';
    btn.setAttribute('aria-haspopup', 'dialog');
    btn.setAttribute('aria-expanded', 'false');
    btn.innerHTML = ic('download') + ' Baixar gabarito (faca)';

    btn.addEventListener('click', function () {
      var item = resolverItem(estadoAtual);
      var titulo = item && item.nome ? 'Gabaritos · ' + item.nome : 'Gabaritos (faca)';
      drawerAberto = C().drawer({
        id: novoId('drawer-gabaritos'),
        titulo: titulo,
        lado: 'direita',
        gatilho: btn,
        conteudo: montarConteudoGabaritos(estadoAtual),
        aoFechar: function () { drawerAberto = null; }
      });
    });

    function atualizar(novoEstado) {
      estadoAtual = novoEstado || {};
      if (drawerAberto && drawerAberto.el && drawerAberto.el.isConnected) {
        drawerAberto.corpo.innerHTML = montarConteudoGabaritos(estadoAtual);
      }
    }

    return { el: btn, atualizar: atualizar };
  }

  // ---------------------------------------------------------------- 4. Tabela de especificações
  function especificacoes(item) {
    var lista = (item && item.editorial && item.editorial.especificacoes) || [];
    var tabela = D.createElement('table');
    tabela.className = 'produto-especificacoes';
    tabela.innerHTML =
      '<caption class="produto-especificacoes__legenda">Especificações</caption>' +
      '<tbody>' +
      lista.map(function (par) {
        return '<tr><th scope="row">' + esc(par[0]) + '</th><td>' + esc(par[1]) + '</td></tr>';
      }).join('') +
      '</tbody>';
    return tabela;
  }

  // ---------------------------------------------------------------- 5. Também combina com (contrato P43)
  // o produto como está nos dados (o card de foto lê os campos originais: slug, nome, foto, categoria)
  function produtoBrutoCombina(codigo) {
    var todos = ((PG.catalogo && PG.catalogo.produtos) || []).concat(PG.vitrine || []);
    for (var i = 0; i < todos.length; i++) if (todos[i].codigo === codigo) return todos[i];
    return null;
  }

  function buscarItemCombina(codigo) {
    var produtos = (PG.catalogo && PG.catalogo.produtos) || [];
    for (var i = 0; i < produtos.length; i++) {
      if (produtos[i].codigo === codigo) {
        var p = produtos[i];
        var d = p.editorial || {};
        return {
          online: true,
          dados: d,
          espec: ESPEC_CONFIG[p.codigo] || d.resumo || '',
          href: '#/produto/' + p.slug
        };
      }
    }
    var vitrine = PG.vitrine || [];
    for (var j = 0; j < vitrine.length; j++) {
      if (vitrine[j].codigo === codigo) {
        var v = vitrine[j];
        return {
          online: false,
          dados: v,
          espec: v.resumo || '',
          href: '#/orcamento?de=' + v.slug
        };
      }
    }
    return null;
  }

  function htmlCardP43(item) {
    var d = item.dados;
    var prefixo = 'cartao-produto';
    var un = esc(d.unidade_plural || 'un.');
    var preco = item.online
      ? 'a partir de <strong>' + esc(U().moeda(d.preco_entrada)) + '</strong> · mín. ' + U().numero(d.quantidade_minima) + ' un.'
      : 'Personalizado a partir de ' + U().numero(d.minimo_personalizado) + ' ' + un +
        (d.minimo_liso != null ? ' · liso a partir de ' + U().numero(d.minimo_liso) + ' ' + un : '');
    var seloClasse = item.online ? 'selo selo--info' : 'selo selo--neutro';
    var seloTexto = item.online ? 'Compra online · preço na hora' : 'Sob orçamento';
    var acaoClasse = item.online ? 'botao--primario' : 'botao--secundario';
    var acaoTexto = item.online ? 'Configurar e ver preço' : 'Pedir orçamento';
    var acaoOculta = item.online ? ': configurar e ver preço' : ': pedir orçamento';

    return '<li class="produto-combina__item">' +
      '<article class="' + prefixo + ' ' + prefixo + '--' + (item.online ? 'online' : 'orcamento') + '">' +
      '<div class="' + prefixo + '__midia">' +
      '<img src="' + esc(d.ilustracao) + '" alt="' + esc(d.ilustracao_alt) + '" width="' + (d.ilustracao_w || 480) + '" height="' + (d.ilustracao_h || 360) + '" decoding="async">' +
      '</div>' +
      '<div class="' + prefixo + '__corpo">' +
      '<p class="' + seloClasse + ' ' + prefixo + '__selo">' + seloTexto + '</p>' +
      '<h3 class="' + prefixo + '__titulo"><a class="' + prefixo + '__link" href="' + esc(item.href) + '">' +
      esc(d.nome) + '<span class="visualmente-oculto">' + acaoOculta + '</span></a></h3>' +
      '<p class="' + prefixo + '__medida">' + esc(d.medida) + '</p>' +
      '<p class="' + prefixo + '__espec">' + esc(item.espec) + '</p>' +
      '<p class="' + prefixo + '__preco">' + preco + '</p>' +
      '<span class="botao ' + acaoClasse + ' botao--bloco ' + prefixo + '__acao" aria-hidden="true">' + acaoTexto + '</span>' +
      '</div></article></li>';
  }

  function combina(item) {
    var codigos = (item && item.editorial && item.editorial.combina) || [];
    if (!codigos.length) return null;

    var encontrados = [];
    codigos.forEach(function (c) {
      var achado = buscarItemCombina(c);
      if (achado) encontrados.push(achado);
    });
    if (!encontrados.length) return null;

    var tituloId = novoId('combina-titulo');
    var secao = D.createElement('section');
    secao.className = 'produto-combina';
    secao.setAttribute('aria-labelledby', tituloId);
    secao.innerHTML =
      '<h2 class="produto-combina__titulo" id="' + tituloId + '">Também combina com</h2>' +
      '<ul class="produto-combina__grade">' +
      (PG.Componentes && PG.Componentes.cartaoFoto
        ? codigos.map(produtoBrutoCombina).filter(Boolean).map(function (p) { return '<li>' + PG.Componentes.cartaoFoto(p) + '</li>'; }).join('')
        : encontrados.map(htmlCardP43).join('')) +
      '</ul>';
    return secao;
  }

  // ---------------------------------------------------------------- 6. Aviso da arte
  function avisoArte() {
    var html = C().alerta(
      'info',
      '',
      'Você envia a arte depois do pedido. Revisamos o arquivo e mandamos a prova digital para você aprovar antes de imprimir.',
      ''
    );
    var tmp = D.createElement('div');
    tmp.innerHTML = html;
    var el = tmp.firstElementChild;
    if (el) el.classList.add('produto-aviso-arte');
    return el;
  }

  PG.ProdutoExtras = {
    condicoes: condicoes,
    servicos: servicos,
    botaoGabaritos: botaoGabaritos,
    especificacoes: especificacoes,
    combina: combina,
    avisoArte: avisoArte
  };
})();
