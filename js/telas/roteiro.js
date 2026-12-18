/* Tela de roteiro de testes (#/roteiro): cenários com 1 clique para conferir
   configurador, entrega, carrinho, checkout, envio de arte, orçamento e ferramentas. */
(function () {
  'use strict';

  var C = function () { return PG.Componentes; };
  var U = function () { return PG.App.Util; };
  var esc = function (s) { return C().esc(s); };
  var ic = function (n) { return C().icone(n); };

  var DADOS_PEDIDO_EXEMPLO = {
    cep: '01310-100',
    contato: {
      nome: 'Maria Exemplo',
      email: 'maria@exemplo.invalid',
      telefone: '(11) 90000-0000'
    },
    endereco: {
      cep: '01310-100',
      rua: 'Avenida Paulista',
      numero: '1000',
      complemento: 'Sala 10',
      bairro: 'Bela Vista',
      cidade: 'São Paulo',
      uf: 'SP'
    },
    pagamento: {
      codigo: 'pix',
      metodo: 'pix',
      nome: 'Pix',
      simulado: true
    }
  };

  function prefereMenosMovimento() {
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function esvaziarCarrinho() {
    if (!PG.Carrinho) return;
    PG.Carrinho.itens().slice().forEach(function (it) {
      PG.Carrinho.remover(it.id);
    });
  }

  function contarDadosSalvos() {
    var car = PG.Estado.ler('carrinho', null);
    var itens = (car && Array.isArray(car.itens)) ? car.itens.length : 0;
    var peds = PG.Estado.ler('pedidos', null);
    var pedidos = (peds && peds.porNumero) ? Object.keys(peds.porNumero).length : 0;
    var orcs = PG.Estado.ler('orcamentos', null);
    var orcamentos = Array.isArray(orcs) ? orcs.length : 0;
    return { itens: itens, pedidos: pedidos, orcamentos: orcamentos };
  }

  // ---------------------------------------------------------------- grupos e cenários do roteiro
  var GRUPOS = [
    {
      id: 'configurador',
      titulo: 'Configurador',
      nota: 'Regras de quantidade, combinações indisponíveis, bloqueios de produção e leitura de links.',
      cenarios: [
        {
          id: 'cfg-brilho-minimo',
          titulo: 'Brilho sobe o mínimo para 50',
          acontece: 'A caixa abre com 25 unidades. Ao escolher Laminação brilho, a quantidade sobe sozinha para 50 e aparece um aviso com botão Desfazer.',
          passo: 'escolha Laminação brilho.',
          href: '#/produto/caixa-correios?o=13.5x9x18cm,couche_250_ondae,ondae_verso_kraft,sem&q=25'
        },
        {
          id: 'cfg-brilho-kraft',
          titulo: 'Brilho × Kraft',
          acontece: 'A caixa abre em papel Kraft. A Laminação brilho aparece indisponível, explica que não é aplicada em Kraft e oferece a troca para Couché em um clique.',
          href: '#/produto/caixa-correios?o=13.5x9x18cm,kraft_140_ondae,ondae_verso_kraft,sem&q=50'
        },
        {
          id: 'cfg-caixa-g-desfazer',
          titulo: 'Caixa G reduz 100 para 50, com Desfazer',
          acontece: 'A caixa abre com 100 unidades no tamanho P. Ao trocar para o tamanho G, a quantidade cai para 50 (limite da caixa G) e mostra o botão Desfazer.',
          passo: 'escolha o tamanho G.',
          href: '#/produto/caixa-correios?q=100'
        },
        {
          id: 'cfg-brilho-caixa-g',
          titulo: 'Brilho + Caixa G = exatamente 50 (quantidade travada)',
          acontece: 'O brilho exige no mínimo 50 e a caixa G aceita no máximo 50. O campo de quantidade abre travado em 50 unidades e mostra o motivo.',
          href: '#/produto/caixa-correios?o=26x9x18cm,couche_250_ondae,ondae_verso_kraft,lam_brilho&q=50'
        },
        {
          id: 'cfg-caixa-g-kraft',
          titulo: 'Caixa G × Kraft (sem variante)',
          acontece: 'Não há caixa G em papel Kraft. O cartão de Kraft aparece indisponível com o motivo e a ação rápida para voltar ao tamanho P com Kraft.',
          passo: 'escolha Kraft.',
          href: '#/produto/caixa-correios?o=26x9x18cm,couche_250_ondae,ondae_verso_kraft,sem&q=50'
        },
        {
          id: 'cfg-brilho-tira-expressa',
          titulo: 'Brilho tira a Expressa',
          acontece: 'A laminação brilho não entra na produção Expressa. Ao calcular o frete, só a modalidade Padrão aparece, com aviso explicando o motivo.',
          href: '#/produto/caixa-correios?o=13.5x9x18cm,couche_250_ondae,ondae_verso_kraft,lam_brilho&q=50'
        },
        {
          id: 'cfg-tampa-fundo-kraft',
          titulo: 'Laminação na tampa × fundo Kraft',
          acontece: 'Na caixa de duas peças, escolher Fundo Kraft desabilita a Laminação na tampa, mantendo o motivo visível e o atalho para trocar de volta.',
          passo: 'escolha Fundo Kraft.',
          href: '#/produto/caixa-tampa'
        },
        {
          id: 'cfg-multiplo-invalido',
          titulo: 'Quantidade livre com múltiplo inválido',
          acontece: 'A caixa para envio aceita de 25 a 100 em múltiplos de 5. Ao digitar 77, o campo mostra o erro, mantém os limites visíveis e sugere 75 ou 80.',
          passo: 'digite 77.',
          href: '#/produto/caixa-correios'
        },
        {
          id: 'cfg-acima-teto',
          titulo: 'Acima do teto → orçamento',
          acontece: 'Acima de 100 unidades a compra passa para orçamento. O campo avisa o limite e oferece um link direto levando a configuração e a quantidade 130.',
          passo: 'digite 130.',
          href: '#/produto/caixa-correios'
        },
        {
          id: 'cfg-link-invalido',
          titulo: 'Link de configuração inválido',
          acontece: 'Um endereço com opção inexistente e quantidade fora da regra não quebra a tela: aparece um aviso no topo e o produto abre no padrão.',
          href: '#/produto/caixa-correios?o=xyz&q=33'
        }
      ]
    },
    {
      id: 'entrega',
      titulo: 'Entrega',
      nota: 'Faixas de CEP, áreas sem entrega e cálculo de datas com feriados e recesso operacional.',
      cenarios: [
        {
          id: 'ent-cep-sem-entrega',
          titulo: 'CEP sem entrega',
          acontece: 'O CEP fica fora da tabela de envio do protótipo. A tela avisa que não há entrega disponível e direciona para pedir orçamento.',
          passo: 'calcule o frete com o CEP 00000-001.',
          href: '#/produto/caixa-correios'
        },
        {
          id: 'ent-sp-poa-recesso',
          titulo: 'São Paulo e Porto Alegre com o recesso de fim de ano',
          acontece: 'Os dois CEPs ficam em faixas diferentes de preço e prazo de transporte. As datas previstas pulam fins de semana, feriados e o recesso de fim de ano.',
          passo: 'compare os CEPs 01310-100 e 90010-000.',
          href: '#/produto/caixa-correios'
        }
      ]
    },
    {
      id: 'carrinho-checkout',
      titulo: 'Carrinho e checkout',
      nota: 'Estes botões montam o carrinho automaticamente e levam direto à tela certa.',
      cenarios: [
        {
          id: 'car-expressa-padrao',
          titulo: 'Carrinho com um item Expressa e outro só Padrão',
          acontece: 'Adiciona duas caixas para envio com CEP 01310-100: a primeira vai na modalidade Expressa e a segunda (com brilho) só aceita Padrão.',
          preparar: function () {
            esvaziarCarrinho();
            var item1 = PG.Carrinho.adicionar('caixa_correios', ['13.5x9x18cm', 'couche_250_ondae', 'ondae_verso_kraft', 'sem'], 50, []);
            PG.Carrinho.adicionar('caixa_correios', ['13.5x9x18cm', 'couche_250_ondae', 'ondae_verso_kraft', 'lam_brilho'], 50, []);
            PG.Carrinho.definirCep('01310-100');
            PG.Carrinho.definirModalidade(item1.id, 'relampago');
            PG.Rotas.ir('#/carrinho');
          }
        },
        {
          id: 'car-editar-item',
          titulo: 'Editar um item',
          acontece: 'Coloca uma caixa no carrinho e abre o configurador em modo de edição para ajustar as opções e salvar no mesmo item.',
          preparar: function () {
            esvaziarCarrinho();
            var item = PG.Carrinho.adicionar('caixa_correios', ['13.5x9x18cm', 'couche_250_ondae', 'ondae_verso_kraft', 'lam_fosca'], 50, []);
            PG.Rotas.ir('#/produto/caixa-correios?editar=' + encodeURIComponent(item.id));
          }
        },
        {
          id: 'chk-preco-mudou',
          titulo: 'Preço mudou no checkout',
          acontece: 'Monta um item com valor antigo de R$ 480,00 (o atual é R$ 520,00). O checkout avisa a diferença e bloqueia a confirmação até aceitar o novo preço.',
          preparar: function () {
            esvaziarCarrinho();
            var item = PG.Carrinho.adicionar('caixa_correios', ['13.5x9x18cm', 'couche_250_ondae', 'ondae_verso_kraft', 'sem'], 50, []);
            PG.Carrinho.definirCep('01310-100');
            PG.Carrinho.simularPrecoAntigo(item.id, 480);
            PG.Rotas.ir('#/checkout');
          }
        },
        {
          id: 'chk-vazio',
          titulo: 'Checkout vazio',
          acontece: 'Remove todos os itens do carrinho e abre o checkout. A tela mostra o estado vazio e convida a escolher um produto.',
          preparar: function () {
            esvaziarCarrinho();
            PG.Rotas.ir('#/checkout');
          }
        },
        {
          id: 'chk-reenviar-sem-duplicar',
          titulo: 'Reenviar sem duplicar',
          acontece: 'Confirme um pedido, volte com o botão do navegador e confirme de novo: abre o mesmo pedido, sem criar um segundo registro.',
          preparar: function () {
            esvaziarCarrinho();
            PG.Carrinho.adicionar('caixa_correios', ['13.5x9x18cm', 'couche_250_ondae', 'ondae_verso_kraft', 'sem'], 50, []);
            PG.Carrinho.definirCep('01310-100');
            PG.Rotas.ir('#/checkout');
          }
        }
      ]
    },
    {
      id: 'arte-orcamento',
      titulo: 'Arte e orçamento',
      nota: 'Envio de arquivo ou briefing por peça depois do pedido e orçamento com dados vindos do produto.',
      cenarios: [
        {
          id: 'art-enviar-pedido',
          titulo: 'Enviar a arte de um pedido',
          acontece: 'Confirma um pedido de exemplo com uma caixa para envio e uma caixa com tampa (3 peças no total) e abre direto a tela de envio da arte.',
          preparar: function () {
            esvaziarCarrinho();
            PG.Carrinho.adicionar('caixa_correios', ['13.5x9x18cm', 'couche_250_ondae', 'ondae_verso_kraft', 'sem'], 50, []);
            PG.Carrinho.adicionar('caixa_tampa', ['tampa_couche', 'sem_tampa', 'fundo_couche'], 25, []);
            PG.Carrinho.definirCep('01310-100');
            var resultado = PG.Carrinho.confirmarPedido(DADOS_PEDIDO_EXEMPLO);
            PG.Rotas.ir('#/pedido/' + encodeURIComponent(resultado.pedido.numero) + '/arte');
          }
        },
        {
          id: 'orc-vindo-produto',
          titulo: 'Pedir orçamento vindo do produto',
          acontece: 'Abre o formulário de orçamento com a caixa para envio já selecionada, a configuração escolhida na ficha e a quantidade de 130 unidades.',
          href: '#/orcamento?de=caixa-correios&q=130&o=13.5x9x18cm,couche_250_ondae,ondae_verso_kraft,sem'
        }
      ]
    },
    {
      id: 'ferramentas',
      titulo: 'Ferramentas',
      nota: 'Apoio técnico para conferir componentes visuais e validar todas as regras do motor.',
      cenarios: [
        {
          id: 'fer-componentes',
          titulo: 'Vitrine do design system',
          acontece: 'Mostra cores, tipografia, botões, campos, alertas, cartões de opção e demais componentes usados no protótipo.',
          href: '#/componentes'
        },
        {
          id: 'fer-testes-motor',
          titulo: 'Testes do motor',
          acontece: 'Abre a página de testes automáticos que verifica preços, incompatibilidades, faixas de quantidade, frete e feriados.',
          href: 'testes.html'
        }
      ]
    }
  ];

  // Mapa rápido de cenários com ação "Preparar e abrir"
  var ACOES_PREPARAR = {};
  var TOTAL_CENARIOS = 0;
  GRUPOS.forEach(function (g) {
    g.cenarios.forEach(function (c) {
      TOTAL_CENARIOS++;
      c._numero = pad2(TOTAL_CENARIOS);
      if (typeof c.preparar === 'function') ACOES_PREPARAR[c.id] = c.preparar;
    });
  });

  // ---------------------------------------------------------------- montagem do HTML
  function htmlCartao(c) {
    var ehPreparar = typeof c.preparar === 'function';
    var modoTexto = ehPreparar ? 'Monta estado e abre' : 'Abre direto por link';
    var acaoHtml = ehPreparar
      ? '<button type="button" class="botao botao--secundario botao--compacto roteiro-card__acao" data-preparar="' + esc(c.id) + '">' +
        'Preparar e abrir<span class="visualmente-oculto">: ' + esc(c.titulo) + '</span>' + ic('seta-dir') +
        '</button>'
      : '<a class="botao botao--secundario botao--compacto roteiro-card__acao" href="' + esc(c.href) + '">' +
        'Abrir cenário<span class="visualmente-oculto">: ' + esc(c.titulo) + '</span>' + ic('seta-dir') +
        '</a>';

    return (
      '<li class="roteiro-grade__item">' +
      ' <article class="roteiro-card">' +
      '  <div class="roteiro-card__cabeca">' +
      '   <span class="roteiro-card__num" aria-hidden="true">' + esc(c._numero) + '</span>' +
      '   <h3 class="roteiro-card__titulo"><span class="visualmente-oculto">Cenário ' + esc(c._numero) + ': </span>' + esc(c.titulo) + '</h3>' +
      '  </div>' +
      '  <div class="roteiro-card__corpo">' +
      '   <div>' +
      '    <p class="roteiro-card__rotulo">O que acontece</p>' +
      '    <p class="roteiro-card__texto">' + esc(c.acontece) + '</p>' +
      '   </div>' +
      (c.passo
        ? '   <p class="roteiro-card__passo"><strong>Depois de abrir:</strong> ' + esc(c.passo) + '</p>'
        : '') +
      '  </div>' +
      '  <div class="roteiro-card__rodape">' +
      '   <span class="roteiro-card__modo">' + esc(modoTexto) + '</span>' +
      '   ' + acaoHtml +
      '  </div>' +
      ' </article>' +
      '</li>'
    );
  }

  function htmlGrupo(g, indice) {
    var tituloId = 'roteiro-grupo-' + g.id;
    return (
      '<section class="roteiro-grupo" id="sec-' + esc(g.id) + '" aria-labelledby="' + esc(tituloId) + '">' +
      ' <div class="roteiro-grupo__topo">' +
      '  <div class="roteiro-grupo__cabeca">' +
      '   <span class="roteiro-grupo__num" aria-hidden="true">' + pad2(indice + 1) + '</span>' +
      '   <h2 class="roteiro-grupo__titulo" id="' + esc(tituloId) + '" tabindex="-1">' + esc(g.titulo) + '</h2>' +
      '  </div>' +
      '  <p class="roteiro-grupo__nota">' + esc(g.nota) + '</p>' +
      ' </div>' +
      ' <ol class="roteiro-grade">' +
      g.cenarios.map(htmlCartao).join('') +
      ' </ol>' +
      '</section>'
    );
  }

  function render(main) {
    var raiz = document.createElement('div');
    raiz.className = 'container roteiro';
    raiz.innerHTML =
      '<nav class="migalhas" aria-label="Você está em">' +
      ' <ol>' +
      '  <li><a href="#/">Início</a></li>' +
      '  <li><span aria-current="page">Roteiro de testes</span></li>' +
      ' </ol>' +
      '</nav>' +
      '<header class="roteiro-topo">' +
      ' <div class="roteiro-topo__texto">' +
      '  <p class="rotulo roteiro-topo__rotulo">Verificação do protótipo</p>' +
      '  <h1>Roteiro de testes</h1>' +
      '  <p class="roteiro-topo__subtitulo">Cada cenário abre a tela já no ponto certo. Os dados são fictícios.</p>' +
      ' </div>' +
      ' <div class="roteiro-topo__lateral">' +
      '  <div class="roteiro-topo__marca" aria-hidden="true">' + C().caixaPG('pg-caixa--pequena') + '</div>' +
      '  <div class="roteiro-topo__resumo">' +
      '   <p class="roteiro-topo__resumo-titulo">Cobertura</p>' +
      '   <p class="roteiro-topo__contagem">' + esc(U().numero(TOTAL_CENARIOS)) + ' cenários em ' + esc(U().numero(GRUPOS.length)) + ' grupos</p>' +
      '  </div>' +
      ' </div>' +
      '</header>' +
      '<nav class="roteiro-indice" aria-label="Ir para um grupo de testes">' +
      ' <ul class="roteiro-indice__lista">' +
      GRUPOS.map(function (g, i) {
        return (
          '<li><button type="button" class="roteiro-indice__botao" data-ir-grupo="' + esc(g.id) + '">' +
          '<span class="roteiro-indice__num" aria-hidden="true">' + pad2(i + 1) + '</span>' +
          '<span>' + esc(g.titulo) + '</span>' +
          '<span class="roteiro-indice__qtd">(' + esc(U().numero(g.cenarios.length)) + ')</span>' +
          '</button></li>'
        );
      }).join('') +
      ' </ul>' +
      '</nav>' +
      GRUPOS.map(htmlGrupo).join('') +
      '<section class="roteiro-limpeza" aria-labelledby="roteiro-limpeza-titulo">' +
      ' <div class="roteiro-limpeza__layout">' +
      '  <div class="roteiro-limpeza__info">' +
      '   <h2 class="roteiro-limpeza__titulo" id="roteiro-limpeza-titulo">Dados salvos neste navegador</h2>' +
      '   <p class="roteiro-limpeza__texto">Os testes guardam carrinho, pedidos e orçamentos apenas neste navegador. Limpe tudo quando quiser recomeçar do zero.</p>' +
      '   <dl class="roteiro-limpeza__dados" aria-label="Quantidade de dados salvos">' +
      '    <div class="roteiro-limpeza__dado"><dt>Itens no carrinho:</dt><dd data-contagem-itens>0</dd></div>' +
      '    <div class="roteiro-limpeza__dado"><dt>Pedidos:</dt><dd data-contagem-pedidos>0</dd></div>' +
      '    <div class="roteiro-limpeza__dado"><dt>Orçamentos:</dt><dd data-contagem-orcamentos>0</dd></div>' +
      '   </dl>' +
      '  </div>' +
      '  <div class="roteiro-limpeza__acoes">' +
      '   <button type="button" class="botao botao--secundario" data-limpar-prototipo>' + ic('lixeira') + ' Limpar dados do protótipo</button>' +
      '   <p class="roteiro-limpeza__status" data-status-limpeza></p>' +
      '  </div>' +
      ' </div>' +
      '</section>';

    main.appendChild(raiz);

    var elItens = raiz.querySelector('[data-contagem-itens]');
    var elPedidos = raiz.querySelector('[data-contagem-pedidos]');
    var elOrcamentos = raiz.querySelector('[data-contagem-orcamentos]');
    var elStatus = raiz.querySelector('[data-status-limpeza]');

    function atualizarContagens() {
      var d = contarDadosSalvos();
      elItens.textContent = U().numero(d.itens);
      elPedidos.textContent = U().numero(d.pedidos);
      elOrcamentos.textContent = U().numero(d.orcamentos);
    }

    atualizarContagens();

    var desligarEstado = PG.Estado.aoMudar(function (chave) {
      if (!raiz.isConnected) return;
      if (chave === 'carrinho' || chave === 'pedidos' || chave === 'orcamentos') {
        atualizarContagens();
      }
    });
    if (PG.App && PG.App.aoSairDaRota) {
      PG.App.aoSairDaRota(function () { desligarEstado(); });
    }

    // Delegação de cliques: atalhos de grupo, cenários "Preparar e abrir" e limpeza de dados
    raiz.addEventListener('click', function (ev) {
      var btnGrupo = ev.target.closest('[data-ir-grupo]');
      if (btnGrupo) {
        var grupoId = btnGrupo.getAttribute('data-ir-grupo');
        var sec = raiz.querySelector('#sec-' + grupoId);
        var titulo = raiz.querySelector('#roteiro-grupo-' + grupoId);
        if (sec && typeof sec.scrollIntoView === 'function') {
          sec.scrollIntoView({ behavior: prefereMenosMovimento() ? 'auto' : 'smooth', block: 'start' });
        }
        if (titulo) {
          try { titulo.focus({ preventScroll: true }); }
          catch (e) { titulo.focus(); }
        }
        return;
      }

      var btnPreparar = ev.target.closest('[data-preparar]');
      if (btnPreparar) {
        var idCenario = btnPreparar.getAttribute('data-preparar');
        var fn = ACOES_PREPARAR[idCenario];
        if (typeof fn === 'function') {
          try {
            fn();
          } catch (erro) {
            elStatus.textContent = 'Não foi possível preparar este cenário agora.';
            elStatus.classList.add('roteiro-limpeza__status--erro');
            C().anunciar('Não foi possível preparar este cenário agora.', true);
          }
        }
        return;
      }

      var btnLimpar = ev.target.closest('[data-limpar-prototipo]');
      if (btnLimpar) {
        PG.Estado.apagar('carrinho');
        PG.Estado.apagar('pedidos');
        PG.Estado.apagar('orcamentos');
        atualizarContagens();
        elStatus.classList.remove('roteiro-limpeza__status--erro');
        elStatus.textContent = 'Dados do protótipo apagados.';
        C().anunciar('Dados do protótipo apagados');
      }
    });

    return {
      titulo: 'Roteiro de testes',
      descricao: 'Cenários prontos para testar configurador, frete, carrinho, checkout, arte e orçamento no protótipo da PG Embalagem.'
    };
  }

  PG.Rotas.registrar('/roteiro', {
    nome: 'roteiro',
    titulo: 'Roteiro de testes',
    descricao: 'Cenários prontos para testar configurador, frete, carrinho, checkout, arte e orçamento no protótipo da PG Embalagem.',
    render: render
  });
})();
