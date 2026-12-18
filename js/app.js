/* Moldura do protótipo: cabeçalho, rodapé, banner de cookies, contador do carrinho e rotas básicas.
   As telas de cada etapa registram as próprias rotas (componentes.js na E1, home.js na E2, etc.). */
window.PG = window.PG || {};
(function () {
  'use strict';
  var h = function (html) { var t = document.createElement('template'); t.innerHTML = html.trim(); return t.content; };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var icone = function (nome, rotulo) {
    return '<svg class="icone" width="24" height="24" ' + (rotulo ? 'role="img" aria-label="' + esc(rotulo) + '"' : 'aria-hidden="true" focusable="false"') + '><use href="#ico-' + nome + '"></use></svg>';
  };
  var moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  var dataLonga = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: '2-digit', month: 'long', timeZone: 'UTC' });
  var dataCurta = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'UTC' });

  var Util = {
    h: h, esc: esc, icone: icone,
    moeda: function (v) { return moeda.format(v); },
    data: function (iso) { return dataCurta.format(new Date(iso + 'T12:00:00Z')); },
    dataLonga: function (iso) { return dataLonga.format(new Date(iso + 'T12:00:00Z')); },
    numero: function (v) { return Number(v).toLocaleString('pt-BR'); }
  };

  // ---------------------------------------------------------------- carrinho (contador do cabeçalho)
  function itensNoCarrinho() { return (PG.Estado.ler('carrinho', { itens: [] }).itens || []).length; }
  function atualizarContador() {
    var n = itensNoCarrinho();
    document.querySelectorAll('[data-contador-carrinho]').forEach(function (el) { el.textContent = n; el.hidden = n === 0; });
    document.querySelectorAll('[data-link-carrinho]').forEach(function (el) {
      el.setAttribute('aria-label', n === 0 ? 'Carrinho vazio' : 'Carrinho com ' + n + (n === 1 ? ' item' : ' itens'));
    });
  }

  // ---------------------------------------------------------------- cabeçalho e rodapé
  function ligarPularLink() {
    document.addEventListener('click', function (ev) {
      var a = ev.target.closest('[data-pular]'); if (!a) return;
      ev.preventDefault();
      var main = document.getElementById('conteudo'), h1 = main.querySelector('h1');
      (h1 || main).focus();
    });
  }

  var C = function () { return PG.Componentes; };
  var enc = encodeURIComponent;
  var linkCategoria = function (slug) { return '#/produtos?categoria=' + enc(slug); };
  // todo produto, online ou sob orçamento, tem página de apresentação em #/produto/<slug>
  var hrefProduto = function (d) { return '#/produto/' + d.slug; };

  // Barra utilitária fina em azul-pg (rola junto com a página; só o cabeçalho principal fica fixo)
  function barraUtil() {
    var e = PG.empresa;
    return h(
      '<div class="barra-util sobre-escuro" data-barra-util>' +
      ' <div class="container barra-util__linha">' +
      '  <p class="barra-util__texto">Embalagens personalizadas de papel</p>' +
      '  <ul class="barra-util__lista">' +
      '   <li class="barra-util__empresas">Atendimento para empresas</li>' +
      '   <li><a href="' + esc(e.whatsapp_link) + '" target="_blank" rel="noopener">' + icone('whatsapp') + 'WhatsApp ' + esc(e.whatsapp) + '<span class="visualmente-oculto"> (abre em nova aba)</span></a></li>' +
      '  </ul>' +
      ' </div>' +
      '</div>'
    );
  }

  // Painel de uma categoria: lista dos produtos (links) e a foto da categoria
  function painelCategoria(c, id) {
    var itens = C().produtosDaCategoria(c.slug).map(function (p) {
      var d = C().dadosDoProduto(p);
      return '<li><a href="' + esc(hrefProduto(d)) + '">' + esc(d.nome) + (d.online ? '<span class="menu-cat__nota">compra online</span>' : '') + '</a></li>';
    }).join('');
    return '<div class="menu-cat__painel" id="' + id + '" hidden>' +
      '<div class="container menu-cat__corpo">' +
      ' <div class="menu-cat__coluna">' +
      '  <p class="menu-cat__titulo">' + esc(c.nome) + '</p>' +
      (c.resumo ? '  <p class="menu-cat__resumo">' + esc(c.resumo) + '</p>' : '') +
      (itens ? '  <ul class="menu-cat__produtos">' + itens + '</ul>' : '') +
      '  <a class="menu-cat__tudo" href="' + esc(linkCategoria(c.slug)) + '">Ver tudo em ' + esc(c.nome) + icone('seta-dir') + '</a>' +
      ' </div>' +
      ' <div class="menu-cat__foto" aria-hidden="true">' + C().imagemFoto(c.foto, { largura: 960, altura: 720, sizes: '280px' }) + '</div>' +
      '</div></div>';
  }

  // Painel de segmentos: os 4 usos, cada um com a foto (ou a ilustração de reserva)
  function painelSegmentos(id) {
    var itens = (PG.usos || []).map(function (u) {
      return '<li><a class="menu-cat__segmento" href="#/produtos?uso=' + enc(u.codigo) + '">' +
        '<span class="menu-cat__foto menu-cat__foto--segmento" aria-hidden="true">' +
        C().imagemFoto('uso-' + u.codigo, { largura: 960, altura: 720, sizes: '200px', ilustracao: 'img/uso-' + u.codigo + '.svg' }) + '</span>' +
        '<span class="menu-cat__segmento-texto"><b>' + esc(u.nome) + '</b>' + (u.descricao ? '<span>' + esc(u.descricao) + '</span>' : '') + '</span></a></li>';
    }).join('');
    return '<div class="menu-cat__painel" id="' + id + '" hidden>' +
      '<div class="container menu-cat__corpo menu-cat__corpo--segmentos">' +
      ' <div class="menu-cat__coluna">' +
      '  <p class="menu-cat__titulo">Segmentos</p>' +
      '  <ul class="menu-cat__segmentos">' + itens + '</ul>' +
      ' </div>' +
      '</div></div>';
  }

  function menuCategorias() {
    var botao = function (rotulo, id) {
      return '<button type="button" class="menu-cat__botao" aria-expanded="false" aria-controls="' + id + '" data-cat-botao>' + esc(rotulo) + icone('seta-baixo') + '</button>';
    };
    var cats = C().categorias().map(function (c) {
      var id = 'painel-cat-' + c.slug;
      return '<li class="menu-cat__item" data-cat-item data-cat="' + esc(c.slug) + '">' + botao(c.nome, id) + painelCategoria(c, id) + '</li>';
    }).join('');
    return '<nav class="menu-cat" aria-label="Categorias de produtos" data-menu-cat data-nav-completa>' +
      '<div class="container"><ul class="menu-cat__lista">' +
      '<li class="menu-cat__item"><a class="menu-cat__link" href="#/produtos" data-nav="produtos" data-cat-todos>Todos os produtos</a></li>' +
      cats +
      '<li class="menu-cat__item menu-cat__item--fim" data-cat-item data-cat-segmentos>' + botao('Segmentos', 'painel-cat-segmentos') + painelSegmentos('painel-cat-segmentos') + '</li>' +
      '</ul></div></nav>';
  }

  function cabecalho() {
    return h(
      '<a class="pular-link" href="#conteudo" data-pular>Pular para o conteúdo</a>' +
      '<header class="cabecalho" data-cabecalho>' +
      ' <div class="container cabecalho__barra">' +
      '  <a class="cabecalho__logo" href="#/" aria-label="PG Embalagem, página inicial">' +
      '   <img src="img/pg-logo.jpg" alt="" width="132" height="63"></a>' +
      '  <form class="busca" role="search" action="#/produtos" data-busca>' +
      '   <label class="visualmente-oculto" for="busca-cabecalho">Buscar produtos</label>' +
      '   <input class="busca__entrada" id="busca-cabecalho" name="q" type="search" placeholder="Qual embalagem você procura?" autocomplete="off" readonly aria-haspopup="dialog" aria-expanded="false">' +
      '   <button class="busca__botao" type="button" aria-label="Buscar" aria-haspopup="dialog" aria-expanded="false" data-busca-abrir>' + icone('busca') + '</button>' +
      '  </form>' +
      '  <div class="cabecalho__acoes">' +
      '   <a class="botao botao--secundario botao--compacto cabecalho__orcamento" href="#/orcamento" data-cta-cabecalho data-nav="orcamento">Pedir orçamento</a>' +
      '   <a class="botao-icone cabecalho__carrinho" href="#/carrinho" data-link-carrinho aria-label="Carrinho vazio">' + icone('carrinho') +
      '    <span class="contador" data-contador-carrinho aria-hidden="true" hidden>0</span></a>' +
      '   <button type="button" class="botao-icone cabecalho__menu" aria-expanded="false" aria-controls="menu-celular" data-abrir-menu aria-label="Abrir menu">' + icone('menu') + '</button>' +
      '  </div>' +
      ' </div>' +
      menuCategorias() +
      ' <div class="cabecalho__enxuto container" data-cabecalho-enxuto hidden></div>' +
      '</header>'
    );
  }

  function rodape() {
    var e = PG.empresa;
    var cats = C().categorias().map(function (c) {
      return '<li><a href="' + esc(linkCategoria(c.slug)) + '">' + esc(c.nome) + '</a></li>';
    }).join('');
    return h(
      '<footer class="rodape sobre-escuro">' +
      ' <div class="container rodape__grade">' +
      '  <div class="rodape__marca"><span class="placa-logo" data-provisorio title="Placa provisória até existir o logo negativo"><img src="img/pg-logo.jpg" alt="PG Embalagem" width="132" height="63" loading="lazy" decoding="async"></span>' +
      '   <p class="rodape__frase">Fazemos todo tipo de embalagem personalizada de papel.</p></div>' +
      '  <nav aria-label="Categorias"><h2 class="rodape__titulo">Categorias</h2><ul><li><a href="#/produtos">Todos os produtos</a></li>' + cats + '</ul></nav>' +
      '  <nav aria-label="Institucional"><h2 class="rodape__titulo">Institucional</h2><ul>' +
      '   <li><a href="#/?secao=sobre">Sobre</a></li><li><a href="#/orcamento">Orçamento para empresas</a></li><li><a href="#/?secao=contato">Contato</a></li><li><a href="#/roteiro">Roteiro de testes</a></li></ul></nav>' +
      '  <div><h2 class="rodape__titulo">Atendimento</h2><ul class="rodape__contato">' +
      '   <li><a href="' + e.whatsapp_link + '" rel="noopener" target="_blank">' + icone('whatsapp') + ' WhatsApp ' + esc(e.whatsapp) + '<span class="visualmente-oculto"> (abre em nova aba)</span></a></li>' +
      '   <li>' + esc(e.email) + '</li><li>' + esc(e.horario) + '</li></ul></div>' +
      ' </div>' +
      ' <div class="container rodape__base">' +
      '  <p class="pequeno"><b>Formas de pagamento:</b> Pix, boleto bancário e cartão de crédito.</p>' +
      '  <p class="pequeno">' + esc(e.nome) + ' · CNPJ ' + esc(e.cnpj) + ' · ' + esc(e.endereco) + '</p>' +
      '  <p class="pequeno">Fotos ilustrativas de banco de imagens (<a href="img/fotos/creditos.json" target="_blank" rel="noopener">créditos<span class="visualmente-oculto"> (abre em nova aba)</span></a>).</p>' +
      ' </div>' +
      ' <div class="faixa-ficticio"><div class="container">Protótipo com dados fictícios: preços, prazos e contatos são exemplos.<span data-links-equipe hidden> <a href="#/roteiro">Ver o roteiro de testes</a> · <a href="#/componentes">Componentes</a> · <a href="testes.html">Testes do motor</a></span></div></div>' +
      '</footer>'
    );
  }

  // ---------------------------------------------------------------- busca em tela cheia
  // O campo e o botão do cabeçalho são gatilhos: abrem o diálogo (também com a tecla "/"). O motor é PG.Busca (js/busca.js).
  var BUSCAS_FREQUENTES = ['caixa para envio', 'rótulo', 'tag', 'flyer', 'cardápio', 'envelope'];
  var LIMITE_BUSCA = 8, ATRASO_BUSCA = 150;
  var FOCAVEIS_BUSCA = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
  var buscaTela = null;          // { fechar } enquanto o diálogo está aberto
  var devolvendoFocoBusca = false;

  var hrefBusca = function (termo) { return PG.Rotas.montar('/produtos', termo ? { q: termo } : {}); };
  var limparTermo = function (t) { return String(t || '').replace(/\s+/g, ' ').trim(); };

  function chipsBusca(termos) {
    return '<ul class="chips">' + termos.map(function (t) {
      return '<li><button type="button" class="chip chip--busca" data-busca-termo="' + esc(t) + '">' + esc(t) + '</button></li>';
    }).join('') + '</ul>';
  }

  function htmlBuscaVazia() {
    var cats = C().categorias().map(function (c) {
      return '<li><a href="' + esc(linkCategoria(c.slug)) + '">' + esc(c.nome) + icone('seta-dir') + '</a></li>';
    }).join('');
    var destaques = PG.Busca ? PG.Busca.destaques() : [];
    return '<section class="busca-tela__bloco" aria-labelledby="busca-freq"><h2 class="busca-tela__titulo" id="busca-freq">Buscas frequentes</h2>' + chipsBusca(BUSCAS_FREQUENTES) + '</section>' +
      '<section class="busca-tela__bloco" aria-labelledby="busca-cats"><h2 class="busca-tela__titulo" id="busca-cats">Categorias</h2><ul class="busca-tela__categorias">' + cats + '</ul></section>' +
      (destaques.length ? '<div class="busca-tela__bloco">' + C().trilhoCards('Mais pedidos', destaques, { nivelTitulo: 2, nivelCard: 3 }) + '</div>' : '');
  }

  function htmlBuscaResultados(termo, lista) {
    var n = lista.length;
    var cards = lista.slice(0, LIMITE_BUSCA).map(function (p) {
      return '<li>' + C().cartaoFoto(p, { nivel: 3, sizes: '(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw' }) + '</li>';
    }).join('');
    return '<section class="busca-tela__bloco" aria-labelledby="busca-resumo">' +
      '<div class="busca-tela__resumo"><h2 class="busca-tela__titulo" id="busca-resumo">' + n + (n === 1 ? ' resultado' : ' resultados') + ' para “' + esc(termo) + '”</h2>' +
      '<a class="busca-tela__todos" href="' + esc(hrefBusca(termo)) + '">' + (n === 1 ? 'Ver o resultado na lista' : 'Ver todos os ' + n + ' resultados') + icone('seta-dir') + '</a></div>' +
      '<ul class="busca-tela__grade">' + cards + '</ul></section>';
  }

  function htmlBuscaSemResultado(termo) {
    return '<section class="busca-tela__bloco busca-tela__vazio" aria-labelledby="busca-nada">' +
      '<h2 class="busca-tela__titulo" id="busca-nada">Nada encontrado para “' + esc(termo) + '”</h2>' +
      '<p>Confira a grafia ou tente uma destas buscas:</p>' + chipsBusca(BUSCAS_FREQUENTES) +
      '<p class="busca-tela__orcamento">Não achou o que procura? Conte o que você precisa e respondemos em até 1 dia útil.</p>' +
      '<a class="botao botao--primario" href="' + esc(PG.Rotas.montar('/orcamento', { q: termo })) + '">Pedir orçamento</a></section>';
  }

  function htmlTelaBusca() {
    return '<div class="busca-tela" data-drawer-aberto data-busca-tela>' +
      '<div class="busca-tela__painel" role="dialog" aria-modal="true" aria-label="Buscar produtos" tabindex="-1">' +
      ' <div class="container busca-tela__topo">' +
      '  <form class="busca-tela__form" role="search" data-busca-form>' +
      '   <span class="busca-tela__icone" aria-hidden="true">' + icone('busca') + '</span>' +
      '   <label class="visualmente-oculto" for="busca-tela-campo">Buscar produtos</label>' +
      '   <input class="busca-tela__campo" id="busca-tela-campo" name="q" type="search" placeholder="O que você procura?" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search" data-busca-campo>' +
      '   <button type="button" class="botao botao--texto busca-tela__limpar" data-busca-limpar hidden>Limpar</button>' +
      '  </form>' +
      '  <button type="button" class="botao botao--texto busca-tela__fechar" data-busca-fechar>' + icone('fechar') + 'Fechar</button>' +
      ' </div>' +
      ' <div class="busca-tela__corpo"><div class="container" data-busca-conteudo></div></div>' +
      '</div></div>';
  }

  function abrirBusca(gatilho, termoInicial) {
    if (buscaTela) return;
    var campoCab = document.getElementById('busca-cabecalho');
    gatilho = gatilho || campoCab;
    fecharMenuCat();
    var raiz = h(htmlTelaBusca()).firstElementChild;
    var campo = raiz.querySelector('[data-busca-campo]'), limpar = raiz.querySelector('[data-busca-limpar]');
    var area = raiz.querySelector('[data-busca-conteudo]'), painel = raiz.querySelector('.busca-tela__painel');
    var timer = null, ultimo = null;

    // só esta tela fica viva: o resto da página fica inerte, e só ela devolve ao fechar
    var inertes = [].slice.call(document.body.children).filter(function (el) {
      return !el.hasAttribute('inert') && ['anuncio-rota', 'anuncio-geral', 'alerta-geral'].indexOf(el.id) < 0;
    });
    inertes.forEach(function (el) { el.setAttribute('inert', ''); });
    document.body.appendChild(raiz);
    document.documentElement.classList.add('com-camada');
    if (gatilho && gatilho.hasAttribute && gatilho.hasAttribute('aria-expanded')) gatilho.setAttribute('aria-expanded', 'true');

    function mostrar(forcar) {
      var termo = limparTermo(campo.value);
      limpar.hidden = !campo.value;
      if (!forcar && termo === ultimo) return;
      ultimo = termo;
      if (!termo) { area.innerHTML = htmlBuscaVazia(); if (C().ligarTrilhos) C().ligarTrilhos(area); return; }
      var lista = PG.Busca ? PG.Busca.buscar(termo) : [];
      if (!lista.length) {
        area.innerHTML = htmlBuscaSemResultado(termo);
        C().anunciar('Nada encontrado para ' + termo + '.');
        return;
      }
      area.innerHTML = htmlBuscaResultados(termo, lista);
      C().anunciar(lista.length + (lista.length === 1 ? ' resultado' : ' resultados') + ' para ' + termo + '.');
    }

    function fechar(devolverFoco) {
      if (!raiz.isConnected) return;
      clearTimeout(timer);
      raiz.remove();
      inertes.forEach(function (el) { el.removeAttribute('inert'); });
      if (!document.querySelector('.camada')) document.documentElement.classList.remove('com-camada');
      if (gatilho && gatilho.hasAttribute && gatilho.hasAttribute('aria-expanded')) gatilho.setAttribute('aria-expanded', 'false');
      buscaTela = null;
      if (devolverFoco !== false && gatilho && gatilho.isConnected && gatilho.focus) {
        devolvendoFocoBusca = true; gatilho.focus(); devolvendoFocoBusca = false;  // devolver o foco ao campo não reabre a busca
      }
    }
    raiz.__fechar = function (silencioso) { fechar(!silencioso); };   // mesmo contrato das camadas: aoTrocarRota fecha sem mexer no foco
    buscaTela = { fechar: fechar };

    campo.addEventListener('input', function () {
      limpar.hidden = !campo.value;
      clearTimeout(timer);
      timer = setTimeout(function () { mostrar(false); }, ATRASO_BUSCA);
    });
    raiz.querySelector('[data-busca-form]').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var termo = limparTermo(campo.value);
      fechar(false);
      PG.Rotas.ir(hrefBusca(termo));
    });
    raiz.addEventListener('click', function (ev) {
      var alvo = ev.target;
      if (alvo.closest('[data-busca-fechar]')) { fechar(true); return; }
      if (alvo.closest('[data-busca-limpar]')) { campo.value = ''; mostrar(true); campo.focus(); return; }
      var chip = alvo.closest('[data-busca-termo]');
      if (chip) { campo.value = chip.getAttribute('data-busca-termo'); clearTimeout(timer); mostrar(true); campo.focus(); return; }
      var a = alvo.closest('a[href]');
      // link para a tela atual não troca de rota: fecha devolvendo o foco ao gatilho; os demais deixam o roteador mover o foco
      if (a) fechar(a.getAttribute('href') === (location.hash || '#/'));
    });
    raiz.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); fechar(true); return; }
      if (ev.key !== 'Tab') return;
      var f = [].slice.call(raiz.querySelectorAll(FOCAVEIS_BUSCA)).filter(function (el) { return el.offsetParent !== null; });
      if (!f.length) { ev.preventDefault(); return; }
      var atual = document.activeElement;
      if (ev.shiftKey && (atual === f[0] || atual === painel)) { ev.preventDefault(); f[f.length - 1].focus(); }
      else if (!ev.shiftKey && atual === f[f.length - 1]) { ev.preventDefault(); f[0].focus(); }
    });

    campo.value = termoInicial == null ? (campoCab ? campoCab.value : '') : termoInicial;
    mostrar(true);
    campo.focus();
    campo.select();
  }

  function ligarBusca() {
    var f = document.querySelector('[data-busca]');
    if (!f) return;
    var campo = f.elements.q, botao = f.querySelector('[data-busca-abrir]');
    campo.addEventListener('click', function () { abrirBusca(campo); });
    // Tab até o campo abre; o foco que volta ao campo ao fechar, ou o da janela que reaparece (sem elemento anterior), não abre
    campo.addEventListener('focus', function (ev) { if (!devolvendoFocoBusca && ev.relatedTarget) abrirBusca(campo); });
    botao.addEventListener('click', function () { abrirBusca(botao); });
    f.addEventListener('submit', function (ev) { ev.preventDefault(); abrirBusca(campo); });
    document.addEventListener('keydown', function (ev) {
      if (ev.key !== '/' || ev.defaultPrevented || buscaTela || f.hidden) return;
      if ((ev.ctrlKey || ev.altKey || ev.metaKey) && !(ev.getModifierState && ev.getModifierState('AltGraph'))) return;
      if (document.documentElement.classList.contains('com-camada')) return;
      var t = ev.target;
      if (t && t.closest && t.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]')) return;
      ev.preventDefault();
      abrirBusca(campo);
    });
  }
  function sincronizarBusca(r) {
    var campo = document.getElementById('busca-cabecalho');
    if (!campo) return;
    var def = (r.rota && r.rota.def) || {};
    var q = def.nome === 'produtos' ? [].concat(r.query.q || '')[0] : '';
    if (document.activeElement !== campo) campo.value = q || '';
  }

  // ---------------------------------------------------------------- menu de categorias (desktop): painel no clique, no foco e no hover
  var fecharMenuCat = function () {};
  function ligarMenuCategorias() {
    var nav = document.querySelector('[data-menu-cat]');
    if (!nav) return;
    var itens = [].slice.call(nav.querySelectorAll('[data-cat-item]'));
    var botoes = itens.map(function (li) { return li.querySelector('[data-cat-botao]'); });
    var estado = { aberto: -1, fixo: false, devolvendo: false }, timer = null;
    var painelDe = function (b) { return document.getElementById(b.getAttribute('aria-controls')); };
    var comHover = function () { return window.matchMedia && matchMedia('(hover: hover)').matches; };

    function fechar(devolverFoco) {
      clearTimeout(timer);
      var anterior = botoes[estado.aberto];
      botoes.forEach(function (b) { b.setAttribute('aria-expanded', 'false'); painelDe(b).hidden = true; });
      estado.aberto = -1; estado.fixo = false;
      if (devolverFoco && anterior) { estado.devolvendo = true; anterior.focus(); estado.devolvendo = false; } // devolver o foco não reabre o painel
    }
    function abrir(i, fixo) {
      clearTimeout(timer);
      botoes.forEach(function (b, j) { b.setAttribute('aria-expanded', String(j === i)); painelDe(b).hidden = j !== i; });
      estado.aberto = i; estado.fixo = !!fixo;
    }
    fecharMenuCat = function () { fechar(false); };

    itens.forEach(function (li, i) {
      var b = botoes[i];
      b.addEventListener('click', function () {
        if (estado.aberto === i && estado.fixo) fechar(); else abrir(i, true);
      });
      b.addEventListener('keydown', function (ev) {
        if (ev.key !== 'ArrowDown') return;
        ev.preventDefault();
        abrir(i, true);
        var primeiro = painelDe(b).querySelector('a[href]');
        if (primeiro) primeiro.focus();
      });
      li.addEventListener('mouseenter', function () {
        if (!comHover()) return;
        clearTimeout(timer);
        timer = setTimeout(function () { abrir(i, estado.aberto === i ? estado.fixo : false); }, 100);
      });
    });
    nav.addEventListener('mouseleave', function () {
      clearTimeout(timer);
      if (estado.fixo || estado.aberto < 0) return;
      timer = setTimeout(function () { fechar(); }, 200);
    });
    nav.addEventListener('focusin', function (ev) {
      if (estado.devolvendo) return;
      var alvo = ev.target, li = alvo.closest('[data-cat-item]');
      if (!li) { fechar(); return; }            // foco em "Todos os produtos"
      var i = itens.indexOf(li);
      if (alvo === botoes[i] && alvo.matches(':focus-visible')) abrir(i, false);
    });
    nav.addEventListener('focusout', function (ev) {
      if (ev.relatedTarget && !nav.contains(ev.relatedTarget)) fechar();
    });
    nav.addEventListener('click', function (ev) {
      if (ev.target.closest('.menu-cat__painel a[href], [data-cat-todos]')) fechar();
    });
    document.addEventListener('click', function (ev) { if (estado.aberto >= 0 && !nav.contains(ev.target)) fechar(); });
    document.addEventListener('keydown', function (ev) {
      if (ev.key !== 'Escape' || estado.aberto < 0) return;
      ev.preventDefault();
      fechar(nav.contains(document.activeElement));
    });
  }

  function marcarCategoriaAtual(r) {
    var def = (r.rota && r.rota.def) || {};
    var cat = def.nome === 'produtos' && r.query ? [].concat(r.query.categoria || [])[0] : '';
    document.querySelectorAll('[data-menu-cat] [data-cat]').forEach(function (li) {
      var b = li.querySelector('[data-cat-botao]');
      if (li.getAttribute('data-cat') === cat) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    var todos = document.querySelector('[data-cat-todos]');
    if (todos && cat) todos.removeAttribute('aria-current');
  }

  // ---------------------------------------------------------------- banner de cookies (rec. 10; P19: nunca cobre o primário nem o foco)
  function cookies() {
    if (PG.Estado.ler('cookies', null) || document.querySelector('[data-cookies]')) return;
    var el = h(
      '<section class="cookies" role="region" aria-labelledby="cookies-titulo" data-cookies>' +
      ' <div class="container cookies__caixa">' +
      '  <div><h2 id="cookies-titulo" class="cookies__titulo">Cookies</h2>' +
      '   <p class="pequeno">Usamos cookies essenciais para o carrinho funcionar e, se você aceitar, cookies de medição para melhorar o site.</p></div>' +
      '  <div class="cookies__acoes"><button type="button" class="botao botao--secundario" data-cookie="rejeitar">Rejeitar opcionais</button>' +
      '   <button type="button" class="botao botao--secundario" data-cookie="aceitar">Aceitar todos</button></div>' +
      ' </div>' +
      '</section>'
    );
    document.body.appendChild(el);
    var caixa = document.querySelector('[data-cookies]');
    var ultimoFoco = (document.activeElement && document.activeElement !== document.body && document.activeElement !== document.documentElement && !caixa.contains(document.activeElement))
      ? document.activeElement
      : null;
    function aoFocar(ev) {
      var alvo = ev.target;
      if (alvo && alvo.nodeType === 1 && alvo !== document.body && alvo !== document.documentElement && !caixa.contains(alvo)) {
        ultimoFoco = alvo;
      }
    }
    document.addEventListener('focusin', aoFocar);
    var medir = function () { document.documentElement.style.setProperty('--altura-cookies', caixa.isConnected ? caixa.offsetHeight + 'px' : '0px'); };
    var obs = window.ResizeObserver ? new ResizeObserver(medir) : null;
    if (obs) obs.observe(caixa); medir();
    caixa.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-cookie]'); if (!b) return;
      PG.Estado.gravar('cookies', { escolha: b.getAttribute('data-cookie'), em: new Date().toISOString() });
      document.removeEventListener('focusin', aoFocar);
      if (obs) obs.disconnect();
      caixa.remove();
      document.documentElement.style.setProperty('--altura-cookies', '0px');
      var destino = (ultimoFoco && ultimoFoco.isConnected && ultimoFoco !== document.body && ultimoFoco !== document.documentElement && typeof ultimoFoco.focus === 'function')
        ? ultimoFoco
        : document.getElementById('conteudo');
      if (destino) destino.focus({ preventScroll: true });
      PG.Rotas.anunciar(b.getAttribute('data-cookie') === 'aceitar' ? 'Cookies aceitos' : 'Cookies opcionais rejeitados');
    });
  }

  // ---------------------------------------------------------------- menu do celular (drawer; E1 define o componente)
  function conteudoMenuCelular() {
    var cats = C().categorias().map(function (c) {
      return '<li><a href="' + esc(linkCategoria(c.slug)) + '">' + esc(c.nome) + '</a></li>';
    }).join('');
    var usos = (PG.usos || []).map(function (u) {
      return '<li><a href="#/produtos?uso=' + enc(u.codigo) + '">' + esc(u.nome) + '</a></li>';
    }).join('');
    return '<nav aria-label="Principal (celular)">' +
      '<ul class="menu-celular"><li><a href="#/produtos" data-nav="produtos">Todos os produtos</a></li>' + cats + '</ul>' +
      '<h3 class="menu-celular__grupo">Segmentos</h3><ul class="menu-celular">' + usos + '</ul>' +
      '<h3 class="menu-celular__grupo">Mais</h3><ul class="menu-celular">' +
      '<li><a href="#/orcamento" data-nav="orcamento">Pedir orçamento</a></li><li><a href="#/carrinho">Carrinho</a></li>' +
      '<li><a href="#/?secao=sobre">Sobre</a></li><li><a href="#/?secao=contato">Contato</a></li></ul></nav>';
  }

  function ligarMenu() {
    var botao = document.querySelector('[data-abrir-menu]');
    if (!botao) return;
    botao.addEventListener('click', function () {
      if (!PG.Componentes || !PG.Componentes.drawer) return;
      PG.Componentes.drawer({
        id: 'menu-celular', titulo: 'Menu', lado: 'direita', gatilho: botao,
        conteudo: conteudoMenuCelular(),
        fecharAoClicarLink: true,
        aoAbrir: function (raiz) {
          // Link para a rota atual não troca de tela: fecha o menu devolvendo o foco ao botão "Abrir menu"
          raiz.addEventListener('click', function (ev) {
            var a = ev.target.closest('a[href]');
            if (!a || a.getAttribute('href') !== (location.hash || '#/') || !raiz.__fechar) return;
            raiz.__fechar();
          }, true);
          var r = PG.Rotas.atual() || {};
          var def = (r.rota && r.rota.def) || {};
          var secao = def.secaoNav || (r.query && r.query.secao) || def.nome;
          raiz.querySelectorAll('[data-nav]').forEach(function (a) {
            if (a.getAttribute('data-nav') === secao) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
          });
        }
      });
    });
  }

  // ---------------------------------------------------------------- variações da moldura por rota (P14, P20)
  var aoSair = [];
  var obsFab = null;

  function definirFabVisivel(visivel) {
    var fab = document.querySelector('[data-whatsapp-flutuante]');
    if (!fab) return;
    fab.hidden = !visivel;
    document.documentElement.style.setProperty('--altura-fab', visivel ? 'calc(var(--alvo-toque) + var(--space-8))' : '0px');
  }

  function desligarObsFab() {
    if (obsFab) { obsFab.disconnect(); obsFab = null; }
  }

  function aoTrocarRota(r) {
    aoSair.splice(0).forEach(function (f) { try { f(); } catch (e) { /* segue */ } });
    desligarObsFab();
    var def = (r.rota && r.rota.def) || {};
    var enxuto = !!def.cabecalhoEnxuto;
    ['[data-nav-completa]', '[data-cta-cabecalho]', '[data-abrir-menu]', '[data-link-carrinho]', '[data-busca]', '[data-barra-util]'].forEach(function (s) { document.querySelector(s).hidden = enxuto; });
    fecharMenuCat();
    sincronizarBusca(r);
    var secao = def.secaoNav || (r.query && r.query.secao) || def.nome;
    document.querySelectorAll('[data-nav]').forEach(function (a) {
      if (a.getAttribute('data-nav') === secao) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    marcarCategoriaAtual(r);
    var linksEquipe = document.querySelector('[data-links-equipe]');
    if (linksEquipe) linksEquipe.hidden = ['roteiro', 'componentes'].indexOf(def.nome) < 0;
    var ex = document.querySelector('[data-cabecalho-enxuto]');
    ex.hidden = !enxuto;
    if (enxuto && def.cabecalhoEnxuto.html) ex.innerHTML = def.cabecalhoEnxuto.html; else ex.innerHTML = '';
    var esperaHero = (def.nome === 'home' || r.caminho === '/') && !!window.IntersectionObserver;
    definirFabVisivel(!!def.whatsappFlutuante && !esperaHero);
    document.querySelectorAll('[data-drawer-aberto]').forEach(function (d) { if (d.__fechar) d.__fechar(true); });
  }

  function aposRenderRota(r, main) {
    desligarObsFab();
    var def = (r.rota && r.rota.def) || {};
    if (!def.whatsappFlutuante) { definirFabVisivel(false); return; }
    if ((def.nome === 'home' || r.caminho === '/') && window.IntersectionObserver) {
      var hero = main && main.firstElementChild;
      if (!hero) { definirFabVisivel(true); return; }
      obsFab = new IntersectionObserver(function (entradas) {
        definirFabVisivel(!entradas[0].isIntersecting);
      }, { threshold: 0 });
      obsFab.observe(hero);
      return;
    }
    definirFabVisivel(true);
  }

  function whatsappFlutuante() {
    document.body.appendChild(h(
      '<aside aria-label="Atendimento rápido"><a class="whatsapp-flutuante" href="' + PG.empresa.whatsapp_link + '" target="_blank" rel="noopener" data-whatsapp-flutuante hidden>' +
      icone('whatsapp') + '<span class="whatsapp-flutuante__texto">Falar no WhatsApp</span><span class="visualmente-oculto"> (abre em nova aba)</span></a></aside>'
    ));
  }

  // ---------------------------------------------------------------- rotas da fundação (as telas reais registram suas próprias rotas)
  PG.Rotas.registrarPreguicoso('/', {
    nome: 'home',
    tituloCompleto: 'PG Embalagem · Embalagens personalizadas',
    whatsappFlutuante: true,
    css: ['css/home.css'],
    script: ['js/telas/home.js']
  });
  PG.Rotas.registrarPreguicoso('/produtos', {
    nome: 'produtos',
    secaoNav: 'produtos',
    titulo: 'Embalagens personalizadas',
    css: ['css/catalogo.css'],
    script: ['js/telas/catalogo.js']
  });
  PG.Rotas.registrarPreguicoso('/produto/:slug', {
    nome: 'produto', secaoNav: 'produtos', titulo: 'Produto',
    css: ['css/componentes-config.css', 'css/produto-entrega.css', 'css/produto-extras.css', 'css/produto.css', 'css/produto-orcamento.css'],
    script: ['js/regras.js', 'js/componentes-config.js', 'js/telas/produto-entrega.js', 'js/telas/produto-extras.js', 'js/telas/produto-orcamento.js', 'js/telas/produto.js']
  });
  // E5a: carrinho, checkout e pedido confirmado (cada tela registra a própria rota ao carregar)
  PG.Rotas.registrarPreguicoso('/carrinho', {
    nome: 'carrinho', titulo: 'Carrinho',
    css: ['css/componentes-config.css', 'css/carrinho.css'],
    script: ['js/regras.js', 'js/carrinho.js', 'js/componentes-config.js', 'js/telas/carrinho.js']
  });
  PG.Rotas.registrarPreguicoso('/checkout', {
    nome: 'checkout', titulo: 'Finalizar pedido',
    css: ['css/componentes-config.css', 'css/checkout.css'],
    script: ['js/regras.js', 'js/carrinho.js', 'js/componentes-config.js', 'js/telas/checkout.js']
  });
  PG.Rotas.registrarPreguicoso('/pedido/:numero', {
    nome: 'pedido', titulo: 'Pedido confirmado',
    css: ['css/pedido.css'],
    script: ['js/regras.js', 'js/carrinho.js', 'js/telas/pedido.js']
  });
  // E5b: arte e prova do pedido, e pedido de orçamento B2B
  PG.Rotas.registrarPreguicoso('/pedido/:numero/arte', {
    nome: 'arte', titulo: 'Arte do pedido',
    css: ['css/componentes-config.css', 'css/arte-previa.css', 'css/arte.css'],
    script: ['js/regras.js', 'js/carrinho.js', 'js/componentes-config.js', 'js/telas/arte-previa.js', 'js/telas/arte.js']
  });
  PG.Rotas.registrarPreguicoso('/orcamento', {
    nome: 'orcamento', secaoNav: 'orcamento', titulo: 'Pedir orçamento',
    css: ['css/orcamento.css'],
    script: ['js/regras.js', 'js/telas/orcamento.js']
  });
  // tela 10: roteiro de testes (cenários com link direto)
  PG.Rotas.registrarPreguicoso('/roteiro', {
    nome: 'roteiro', titulo: 'Roteiro de testes',
    css: ['css/roteiro.css'],
    script: ['js/regras.js', 'js/carrinho.js', 'js/telas/roteiro.js']
  });
  PG.Rotas.registrarPreguicoso('/componentes', {
    nome: 'componentes',
    titulo: 'Componentes',
    css: ['css/componentes-config.css', 'css/vitrine.css'],
    script: ['js/regras.js', 'js/carrinho.js', 'js/componentes-config.js', 'js/telas/vitrine.js']
  });
  // R3: admin do catálogo (acesso só pelo endereço; nenhum link da loja aponta para cá). Cada tela registra a própria rota ao carregar.
  PG.Rotas.registrarPreguicoso('/admin', {
    nome: 'admin', titulo: 'Produtos · Catálogo',
    css: ['css/admin.css'],
    script: ['js/telas/admin-comum.js', 'js/telas/admin-lista.js']
  });
  PG.Rotas.registrarPreguicoso('/admin/novo', {
    nome: 'admin-novo', titulo: 'Novo produto · Catálogo',
    css: ['css/admin.css'],
    script: ['js/telas/admin-comum.js', 'js/telas/admin-lista.js']
  });
  PG.Rotas.registrarPreguicoso('/admin/produto/:slug', {
    nome: 'admin-produto', titulo: 'Editar produto · Catálogo',
    css: ['css/admin.css', 'css/componentes-config.css', 'css/admin-editor.css'],
    script: ['js/telas/admin-comum.js', 'js/regras.js', 'js/telas/admin-editor.js']
  });
  PG.Rotas.registrarPreguicoso('/admin/precos', {
    nome: 'admin-precos', titulo: 'Preços · Catálogo',
    css: ['css/admin.css', 'css/admin-loja.css'],
    script: ['js/telas/admin-comum.js', 'js/telas/admin-precos.js']
  });
  PG.Rotas.registrarPreguicoso('/admin/loja', {
    nome: 'admin-loja', titulo: 'Loja · Catálogo',
    css: ['css/admin.css', 'css/admin-loja.css'],
    script: ['js/telas/admin-comum.js', 'js/telas/admin-loja.js']
  });
  PG.Rotas.registrar('*', { nome: '404', titulo: 'Página não encontrada',
    render: function (m) {
      m.appendChild(h('<div class="container secao"><h1>Página não encontrada</h1><p>O endereço não existe ou mudou.</p><p><a class="botao botao--primario" href="#/produtos">Ver produtos</a></p></div>'));
      return { titulo: 'Página não encontrada', descricao: 'Esta página não existe.' };
    } });

  function avisoArmazenamento() {
    if (document.querySelector('[data-aviso-armazenamento]')) return;
    document.getElementById('moldura-topo').appendChild(h('<div class="container" data-aviso-armazenamento><div class="alerta alerta--aviso" role="status"><p>Este navegador bloqueou o armazenamento local. O protótipo funciona, mas o carrinho se perde ao recarregar a página.</p></div></div>'));
  }

  PG.App = {
    Util: Util, aoTrocarRota: aoTrocarRota, aposRenderRota: aposRenderRota, atualizarContador: atualizarContador,
    abrirBusca: function (termo) { abrirBusca(document.getElementById('busca-cabecalho'), termo); },
    aoSairDaRota: function (f) { aoSair.push(f); }, mostrarCookies: function () { cookies(); var b = document.querySelector('[data-cookies] h2'); if (b) { b.setAttribute('tabindex', '-1'); b.focus(); } },
    iniciar: function () {
      var raiz = document.getElementById('moldura-topo');
      raiz.appendChild(cabecalho());
      raiz.insertBefore(barraUtil(), raiz.querySelector('[data-cabecalho]')); // depois do "Pular para o conteúdo", que continua o primeiro foco
      document.getElementById('moldura-rodape').appendChild(rodape());
      whatsappFlutuante();
      ligarMenu();
      ligarBusca();
      ligarMenuCategorias();
      ligarPularLink();
      atualizarContador();
      PG.Estado.aoMudar(function (k, v, deOutraAba) {
        if (k === 'carrinho') atualizarContador();
        if (k === '__armazenamento') avisoArmazenamento();
        if (deOutraAba && (k === 'carrinho' || k === 'pedidos')) PG.Rotas.anunciar('O carrinho foi atualizado em outra aba.');
      });
      // Alturas reais do cabeçalho e da barra fixa, também no zoom de 200% (scroll-padding e foco não encoberto)
      if (window.ResizeObserver) {
        var cab = document.querySelector('[data-cabecalho]');
        new ResizeObserver(function () { document.documentElement.style.setProperty('--altura-cabecalho', cab.offsetHeight + 'px'); }).observe(cab);
      }
      if (!PG.Estado.persistente) avisoArmazenamento();
      PG.Rotas.iniciar();
      cookies();
    }
  };
})();
document.addEventListener('DOMContentLoaded', function () { PG.App.iniciar(); });
