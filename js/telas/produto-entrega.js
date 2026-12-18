/* Bloco de entrega da tela de produto (#/produto/<slug>).
   Expõe PG.ProdutoEntrega.criar({ aoMudar, modalidadeInicial }) -> { el, atualizar(estado), resultado(), focarCep() }.
   Não registra rota: é montado pelo módulo principal da tela de produto. */
window.PG = window.PG || {};
(function () {
  'use strict';

  var C = function () { return PG.Componentes; };
  var U = function () { return PG.App.Util; };
  var R = function () { return PG.regras; };
  var esc = function (s) { return C().esc(s); };

  var AVISO_VOLTA_PADRAO = 'A Expressa não vale para a nova configuração. A entrega volta para Padrão.';
  var seq = 0;
  var fmtDiaSP = null;
  var fmtDataAnuncio = null;

  function normalizarCep(valor) {
    var d = String(valor == null ? '' : valor).replace(/\D/g, '');
    return d.length === 8 ? d.slice(0, 5) + '-' + d.slice(5) : null;
  }

  function normalizarTexto(valor) {
    return String(valor == null ? '' : valor)
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim();
  }

  function acharModalidade(opcoes, alvo) {
    if (!alvo || !opcoes || !opcoes.length) return null;
    var exata = opcoes.filter(function (o) { return o.codigo === alvo; })[0];
    if (exata) return exata;
    var norm = normalizarTexto(alvo);
    return opcoes.filter(function (o) {
      return normalizarTexto(o.codigo) === norm || normalizarTexto(o.nome) === norm;
    })[0] || null;
  }

  function lerCepCarrinho() {
    var c = null;
    if (PG.Carrinho && PG.Carrinho.ler) c = PG.Carrinho.ler();
    else if (PG.Estado && PG.Estado.ler) c = PG.Estado.ler('carrinho', null);
    return c ? normalizarCep(c.cep) : null;
  }

  // A rota do produto não carrega carrinho.js: grava o CEP direto no estado, na mesma chave e campo do carrinho
  function gravarCepSemCarrinho(cep) {
    if (!PG.Estado || !PG.Estado.ler || !PG.Estado.gravar) return;
    var c = PG.Estado.ler('carrinho', null);
    if (!c || !Array.isArray(c.itens)) c = { itens: [], revisao: 0, chave: PG.Estado.novoId('idem'), cep: null };
    if (c.cep === cep) return;
    c.cep = cep;
    c.revisao = (c.revisao || 0) + 1;
    c.chave = PG.Estado.novoId('idem');
    PG.Estado.gravar('carrinho', c);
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

  function dataParaAnuncio(iso) {
    if (!fmtDataAnuncio) {
      fmtDataAnuncio = new Intl.DateTimeFormat('pt-BR', {
        day: 'numeric',
        month: 'long',
        timeZone: 'UTC'
      });
    }
    return fmtDataAnuncio.format(new Date(iso + 'T12:00:00Z'));
  }

  function textoCorteCurto(inicioProducao, corteArte, agora) {
    var hoje = diaEmSP(agora);
    var quando = inicioProducao === hoje ? 'de hoje' : 'do próximo dia útil';
    return 'até ' + corteArte + ' ' + quando;
  }

  function fraseAnuncioOpcao(op) {
    return 'Frete ' + op.nome + ' ' + U().moeda(op.preco) + ', entrega em ' + dataParaAnuncio(op.data_entrega) + '.';
  }

  function textoDiasUteis(n) {
    return n + (n === 1 ? ' dia útil' : ' dias úteis');
  }

  function codigoProduto(estado) {
    if (!estado) return null;
    return estado.codigo || (estado.item && estado.item.codigo) || null;
  }

  function slugProduto(estado) {
    if (estado && estado.item && estado.item.slug) return estado.item.slug;
    var cod = codigoProduto(estado);
    if (!cod || !R()) return '';
    try {
      return R().produto(cod).slug || '';
    } catch (e) {
      return '';
    }
  }

  function detectarVetoExpressa(estado) {
    var cod = codigoProduto(estado);
    var opcoes = (estado && Array.isArray(estado.opcoes)) ? estado.opcoes : [];
    if (!cod || !opcoes.length || !R() || !R().filasVetadas) return null;
    var vetadas;
    try {
      vetadas = R().filasVetadas(cod, opcoes);
    } catch (e) {
      return null;
    }
    if (!vetadas || !vetadas.length) return null;
    var alvo = vetadas.filter(function (v) { return v.fila === 'relampago'; })[0] || vetadas[0];
    var info = null;
    if (alvo.opcao && R().opcaoInfo) {
      try {
        info = R().opcaoInfo(cod, alvo.opcao);
      } catch (e) {
        info = null;
      }
    }
    var nomeOpcao = info && info.opcao
      ? (info.opcao.rotulo_curto || info.opcao.rotulo)
      : (alvo.opcao || 'esta opção');
    var motivo = alvo.motivo ? String(alvo.motivo).replace(/\.$/, '') : 'Indisponível para esta configuração';
    return {
      fila_nome: alvo.fila_nome || 'Expressa',
      opcao: alvo.opcao || '',
      opcao_nome: nomeOpcao,
      motivo: motivo
    };
  }

  function criar(op) {
    op = op || {};
    var aoMudar = typeof op.aoMudar === 'function' ? op.aoMudar : null;
    var modalidadeInicial = op.modalidadeInicial ? String(op.modalidadeInicial).trim() : null;
    var idBase = 'produto-entrega-' + (++seq);
    var tituloId = idBase + '-titulo';
    var legendaId = idBase + '-legenda';

    var cepAtual = lerCepCarrinho();
    var estadoAtual = null;
    var codigoEscolhido = modalidadeInicial;
    var voltouParaPadrao = false;
    var resAtual = null;
    var detalhesAtuais = [];
    var ultimaAssinatura = JSON.stringify(null);
    var inicializado = false;

    var el = document.createElement('section');
    el.className = 'produto-entrega';
    el.setAttribute('aria-labelledby', tituloId);
    el.innerHTML =
      '<h2 class="titulo-2 produto-entrega__titulo" id="' + tituloId + '">Entrega</h2>' +
      '<div class="produto-entrega__veto" data-entrega-veto hidden></div>' +
      '<div class="produto-entrega__cep" data-entrega-cep></div>' +
      '<div class="produto-entrega__resultado" data-entrega-resultado></div>';

    var vetoEl = el.querySelector('[data-entrega-veto]');
    var cepBox = el.querySelector('[data-entrega-cep]');
    var resEl = el.querySelector('[data-entrega-resultado]');

    var campoCep = C().campoCep({
      id: idBase + '-cep',
      rotulo: 'CEP de entrega',
      botao: 'Calcular frete',
      ajuda: 'Só os 8 números; o traço entra sozinho. Exemplo: 01310-100.',
      valor: cepAtual || '',
      aoEnviar: function (cep) {
        cepAtual = normalizarCep(cep);
        if (cepAtual) {
          if (PG.Carrinho && PG.Carrinho.definirCep) PG.Carrinho.definirCep(cepAtual);
          else gravarCepSemCarrinho(cepAtual);
        }
        recalcular({ anunciarResultado: true, forcarCallback: true });
      }
    });
    cepBox.appendChild(campoCep);

    function focarCep() {
      var inp = campoCep && campoCep.input ? campoCep.input : el.querySelector('input');
      if (!inp) return;
      var reduz = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (typeof inp.scrollIntoView === 'function') {
        inp.scrollIntoView({ block: 'center', behavior: reduz ? 'auto' : 'smooth' });
      }
      try {
        inp.focus({ preventScroll: true });
      } catch (e) {
        inp.focus();
      }
    }

    function renderizarVeto(veto, voltou) {
      if (!veto && !voltou) {
        if (!vetoEl.hidden || vetoEl.innerHTML) {
          vetoEl.innerHTML = '';
          vetoEl.__html = '';
          vetoEl.hidden = true;
        }
        return;
      }
      var titulo = veto ? ('A ' + veto.fila_nome + ' não está disponível com ' + veto.opcao_nome) : '';
      var texto = voltou
        ? esc(AVISO_VOLTA_PADRAO)
        : 'Motivo: ' + esc(veto.motivo) + '. A entrega Padrão continua disponível.';
      var html = C().alerta('aviso', titulo, texto);
      if (vetoEl.__html !== html) {
        vetoEl.innerHTML = html;
        vetoEl.__html = html;
      }
      vetoEl.hidden = false;
    }

    function conteudoOpcao(item) {
      return '<span class="entrega-opcao__grade">' +
        ' <span class="entrega-opcao__corpo">' +
        '  <span class="opcao__nome">' + esc(item.publico.nome) + '</span>' +
        '  <span class="entrega-opcao__meta">' +
        '   <span class="entrega-opcao__entrega">Entrega prevista em <time class="entrega-opcao__data" datetime="' + esc(item.publico.data_entrega) + '">' + esc(U().dataLonga(item.publico.data_entrega)) + '</time></span>' +
        '   <span class="entrega-opcao__corte">Envie a arte ' + esc(item.publico.corte_texto) + '</span>' +
        '  </span>' +
        ' </span>' +
        ' <span class="entrega-opcao__valores">' +
        '  <strong class="entrega-opcao__preco preco">' + esc(U().moeda(item.publico.preco)) + '</strong>' +
        '  <span class="entrega-opcao__prazo pequeno suave">' + esc(textoDiasUteis(item.publico.dias_uteis)) + '</span>' +
        ' </span>' +
        '</span>';
    }

    function criarBotaoOpcao(item, marcada) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'opcao';
      b.setAttribute('role', 'radio');
      b.setAttribute('data-modalidade', item.publico.codigo);
      b.setAttribute('aria-checked', String(marcada));
      b.tabIndex = marcada ? 0 : -1;
      var html = conteudoOpcao(item);
      b.innerHTML = html;
      b.__html = html;
      return b;
    }

    function selecionarModalidade(codigo, porInteracao) {
      if (!resAtual || !resAtual.opcoes.length) return;
      var achada = acharModalidade(resAtual.opcoes, codigo);
      if (!achada) return;
      if (resAtual.escolhida && resAtual.escolhida.codigo === achada.codigo) return;
      codigoEscolhido = achada.codigo;
      voltouParaPadrao = false;
      resAtual.escolhida = achada;
      renderizarVeto(detectarVetoExpressa(estadoAtual), false);
      atualizarMarcacaoRadios();
      notificarMudanca(true);
      if (porInteracao) {
        C().anunciar(fraseAnuncioOpcao(achada));
      }
    }

    function atualizarMarcacaoRadios() {
      var grupo = resEl.querySelector('[role="radiogroup"]');
      if (!grupo || !resAtual) return;
      var botoes = [].slice.call(grupo.querySelectorAll('.opcao'));
      var ativa = botoes.filter(function (b) { return b === document.activeElement; })[0];
      var codMarcado = resAtual.escolhida ? resAtual.escolhida.codigo : null;
      var marcada = null;
      botoes.forEach(function (b) {
        var eh = b.getAttribute('data-modalidade') === codMarcado;
        b.setAttribute('aria-checked', String(eh));
        b.tabIndex = -1;
        if (eh) marcada = b;
      });
      var alvoTab = ativa || marcada || botoes[0];
      if (alvoTab) alvoTab.tabIndex = 0;
    }

    function ligarRadiogroup(grupo) {
      grupo.addEventListener('click', function (ev) {
        var b = ev.target.closest('.opcao');
        if (b) selecionarModalidade(b.getAttribute('data-modalidade'), true);
      });
      grupo.addEventListener('focusin', function (ev) {
        var b = ev.target.closest('.opcao');
        if (!b) return;
        grupo.querySelectorAll('.opcao').forEach(function (x) {
          x.tabIndex = x === b ? 0 : -1;
        });
      });
      grupo.addEventListener('keydown', function (ev) {
        var b = ev.target.closest('.opcao');
        if (!b) return;
        var todos = [].slice.call(grupo.querySelectorAll('.opcao'));
        var i = todos.indexOf(b);
        var proximo = null;
        if (ev.key === 'ArrowDown' || ev.key === 'ArrowRight') proximo = todos[(i + 1) % todos.length];
        else if (ev.key === 'ArrowUp' || ev.key === 'ArrowLeft') proximo = todos[(i - 1 + todos.length) % todos.length];
        else if (ev.key === 'Home') proximo = todos[0];
        else if (ev.key === 'End') proximo = todos[todos.length - 1];
        else if (ev.key === ' ' || ev.key === 'Enter') {
          ev.preventDefault();
          selecionarModalidade(b.getAttribute('data-modalidade'), true);
          return;
        }
        if (!proximo) return;
        ev.preventDefault();
        proximo.focus();
        selecionarModalidade(proximo.getAttribute('data-modalidade'), true);
      });
    }

    function renderizarOpcoes(detalhes, escolhida) {
      var grupo = resEl.querySelector('[role="radiogroup"]');
      var codMarcado = escolhida ? escolhida.codigo : null;
      var extraServ = detalhes.length ? (detalhes[0].publico.dias_extra_servicos || 0) : 0;
      var notaTexto = extraServ > 0
        ? 'O prazo já inclui +' + textoDiasUteis(extraServ) + ' dos serviços escolhidos e conta depois da aprovação da arte.'
        : 'O prazo conta depois da aprovação da arte.';

      var reutilizar = false;
      if (grupo) {
        var btns = [].slice.call(grupo.querySelectorAll('.opcao'));
        reutilizar = btns.length === detalhes.length && btns.every(function (b, idx) {
          return b.getAttribute('data-modalidade') === detalhes[idx].publico.codigo;
        });
      }

      if (reutilizar) {
        var botoes = [].slice.call(grupo.querySelectorAll('.opcao'));
        detalhes.forEach(function (item, idx) {
          var b = botoes[idx];
          var html = conteudoOpcao(item);
          if (b.__html !== html) {
            b.innerHTML = html;
            b.__html = html;
          }
        });
        atualizarMarcacaoRadios();
        var notaEl = resEl.querySelector('[data-entrega-nota]');
        if (notaEl && notaEl.textContent !== notaTexto) notaEl.textContent = notaTexto;
        return;
      }

      resEl.innerHTML = '';
      var sub = document.createElement('p');
      sub.className = 'visualmente-oculto';
      sub.id = legendaId;
      sub.textContent = detalhes.length === 1 ? 'Modalidade disponível' : 'Escolha a modalidade de entrega';
      resEl.appendChild(sub);

      var novoGrupo = document.createElement('div');
      novoGrupo.className = 'produto-entrega__lista';
      novoGrupo.setAttribute('role', 'radiogroup');
      novoGrupo.setAttribute('aria-labelledby', legendaId);
      detalhes.forEach(function (item) {
        novoGrupo.appendChild(criarBotaoOpcao(item, item.publico.codigo === codMarcado));
      });
      ligarRadiogroup(novoGrupo);
      resEl.appendChild(novoGrupo);

      var nota = document.createElement('p');
      nota.className = 'produto-entrega__nota pequeno suave';
      nota.setAttribute('data-entrega-nota', '');
      nota.textContent = notaTexto;
      resEl.appendChild(nota);
    }

    function renderizarEspera(incompleta) {
      var texto = incompleta
        ? 'Complete a configuração para ver o preço e a data de cada modalidade.'
        : 'Informe o CEP para ver o preço e a data de cada modalidade.';
      var html = '<div class="vazio vazio--pequeno produto-entrega__espera">' +
        C().icone('caminhao') +
        '<p class="produto-entrega__instrucao pequeno suave">' + esc(texto) + '</p>' +
        '</div>';
      if (resEl.__html !== html || resEl.querySelector('[role="radiogroup"]')) {
        resEl.innerHTML = html;
        resEl.__html = html;
      }
    }

    function renderizarSemEntrega(slug) {
      var href = slug ? '#/orcamento?de=' + encodeURIComponent(slug) : '#/orcamento';
      var html = '<div class="vazio vazio--pequeno produto-entrega__vazio">' +
        C().caixaPG('pg-caixa--pequena') +
        '<h3 class="vazio__titulo">Não entregamos neste CEP com esta quantidade</h3>' +
        '<p class="pequeno suave">Peça um orçamento para combinarmos o frete e o prazo para o seu endereço.</p>' +
        '<a class="botao botao--secundario" href="' + esc(href) + '">Pedir orçamento</a>' +
        '</div>';
      if (resEl.__html !== html || resEl.querySelector('[role="radiogroup"]')) {
        resEl.innerHTML = html;
        resEl.__html = html;
      }
    }

    function notificarMudanca(forcar) {
      var ass = JSON.stringify(resAtual);
      var mudou = ass !== ultimaAssinatura;
      ultimaAssinatura = ass;
      if ((mudou || forcar) && aoMudar) aoMudar(resAtual);
      return mudou;
    }

    function anunciarCalculo(res) {
      if (!res) return;
      if (res.sem_entrega) {
        C().anunciar('Não entregamos neste CEP com esta quantidade.');
        return;
      }
      if (!res.opcoes.length) {
        C().anunciar('Complete a configuração para calcular o frete.');
        return;
      }
      var escOp = res.escolhida || res.opcoes[0];
      C().anunciar(fraseAnuncioOpcao(escOp));
    }

    function recalcular(opts) {
      opts = opts || {};
      var veto = detectarVetoExpressa(estadoAtual);
      var expressaVetada = veto ? { opcao: veto.opcao, motivo: veto.motivo } : null;

      var skus = estadoAtual && Array.isArray(estadoAtual.skus) ? estadoAtual.skus : [];
      var configInvalida = !estadoAtual || !!estadoAtual.erro || !skus.length;

      if (configInvalida) {
        if (!veto) voltouParaPadrao = false;
        renderizarVeto(veto, voltouParaPadrao);
        detalhesAtuais = [];
        resAtual = {
          cep: cepAtual,
          opcoes: [],
          escolhida: null,
          sem_entrega: false,
          expressa_vetada: expressaVetada
        };
        renderizarEspera(true);
        var mudouInv = notificarMudanca(!!opts.forcarCallback);
        if (opts.anunciarResultado && (mudouInv || opts.forcarCallback)) anunciarCalculo(resAtual);
        return;
      }

      if (!cepAtual) {
        if (!veto) voltouParaPadrao = false;
        renderizarVeto(veto, voltouParaPadrao);
        detalhesAtuais = [];
        resAtual = null;
        renderizarEspera(false);
        notificarMudanca(false);
        return;
      }

      var agora = estadoAtual.agora || new Date();
      var lista = null;
      try {
        lista = R().frete({
          skus: skus,
          quantidade: estadoAtual.quantidade,
          opcoes: estadoAtual.opcoes || [],
          servicos: estadoAtual.servicos || [],
          cep: cepAtual,
          agora: agora
        });
      } catch (e) {
        if (e && e.codigo === 'cep_invalido') {
          if (!veto) voltouParaPadrao = false;
          renderizarVeto(veto, voltouParaPadrao);
          detalhesAtuais = [];
          resAtual = null;
          campoCep.erro('O CEP tem 8 números; digite os 8.');
          renderizarEspera(false);
          notificarMudanca(false);
          return;
        }
        if (e && (e.codigo === 'variante_inexistente' || e.codigo === 'quantidade_invalida')) {
          if (!veto) voltouParaPadrao = false;
          renderizarVeto(veto, voltouParaPadrao);
          detalhesAtuais = [];
          resAtual = {
            cep: cepAtual,
            opcoes: [],
            escolhida: null,
            sem_entrega: false,
            expressa_vetada: expressaVetada
          };
          renderizarEspera(true);
          notificarMudanca(!!opts.forcarCallback);
          return;
        }
        lista = [];
      }

      if (!lista || !lista.length) {
        if (!veto) voltouParaPadrao = false;
        renderizarVeto(veto, voltouParaPadrao);
        detalhesAtuais = [];
        resAtual = {
          cep: cepAtual,
          opcoes: [],
          escolhida: null,
          sem_entrega: true,
          expressa_vetada: expressaVetada
        };
        renderizarSemEntrega(slugProduto(estadoAtual));
        var mudouVazio = notificarMudanca(!!opts.forcarCallback);
        if (opts.anunciarResultado && (mudouVazio || opts.forcarCallback)) anunciarCalculo(resAtual);
        return;
      }

      detalhesAtuais = lista.map(function (f) {
        return {
          publico: {
            codigo: f.servico_codigo,
            nome: f.servico_nome,
            preco: f.preco_frete,
            data_entrega: f.data_entrega,
            corte_arte: f.corte_arte,
            corte_texto: textoCorteCurto(f.inicio_producao, f.corte_arte, agora),
            dias_uteis: f.prazo_dias_uteis,
            dias_extra_servicos: f.dias_extra_servicos || 0
          }
        };
      });

      var opcoesPublicas = detalhesAtuais.map(function (d) { return d.publico; });
      var escolhida = null;
      if (codigoEscolhido) {
        escolhida = acharModalidade(opcoesPublicas, codigoEscolhido);
        if (escolhida) {
          codigoEscolhido = escolhida.codigo;
          if (!veto) voltouParaPadrao = false;
        } else {
          escolhida = acharModalidade(opcoesPublicas, 'economico') || acharModalidade(opcoesPublicas, 'padrao') || opcoesPublicas[0];
          codigoEscolhido = escolhida ? escolhida.codigo : null;
          voltouParaPadrao = true;
        }
      } else {
        escolhida = opcoesPublicas[0] || null;
        codigoEscolhido = escolhida ? escolhida.codigo : null;
        if (!veto) voltouParaPadrao = false;
      }

      renderizarVeto(veto, voltouParaPadrao);

      resAtual = {
        cep: cepAtual,
        opcoes: opcoesPublicas,
        escolhida: escolhida,
        sem_entrega: false,
        expressa_vetada: expressaVetada
      };

      resEl.__html = null;
      renderizarOpcoes(detalhesAtuais, escolhida);
      var mudouOk = notificarMudanca(!!opts.forcarCallback);
      if (opts.anunciarResultado && (mudouOk || opts.forcarCallback)) anunciarCalculo(resAtual);
    }

    // Estado visual inicial antes do primeiro atualizar(estado)
    renderizarEspera(false);

    return {
      el: el,
      atualizar: function (estado) {
        estadoAtual = estado || null;
        var deveAnunciar = inicializado && !!cepAtual;
        recalcular({ anunciarResultado: deveAnunciar, forcarCallback: false });
        inicializado = true;
      },
      resultado: function () {
        return resAtual;
      },
      focarCep: focarCep
    };
  }

  PG.ProdutoEntrega = { criar: criar };
})();
