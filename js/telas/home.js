/* Página inicial (#/): hero em carrossel, vantagens, categorias, mais pedidos, faixa para empresas, segmentos, como funciona, sobre e contato. */
(function () {
  'use strict';

  var C = function () { return PG.Componentes; };
  var esc = function (s) { return C().esc(s); };
  var ic = function (n) { return C().icone(n); };

  var ANCORAS = { sobre: 'sobre', contato: 'contato' };

  var timerSecao = null;

  // Slides do hero. As fotos são de banco de imagens (provisórias); sem a foto, aparece a ilustração SVG.
  var SLIDES = [
    {
      foto: 'hero-caixas',
      alt: 'Caixas de papel personalizadas empilhadas',
      ilustracao: 'img/produto-caixa-correios.svg',
      titulo: 'Caixas com a sua marca',
      texto: 'Escolha o modelo, veja preço e prazo na hora e compre a partir de 25 unidades.',
      botao: 'Configurar caixa para envio',
      href: '#/produto/caixa-correios'
    },
    {
      foto: 'hero-presente',
      alt: 'Caixa de presente aberta, com papel de seda',
      ilustracao: 'img/produto-caixa-tampa.svg',
      titulo: 'Embalagens para presente',
      texto: 'Caixas para presente, cintas e outras embalagens de papel com a identidade da sua loja.',
      botao: 'Ver embalagens',
      href: '#/produtos?categoria=embalagens'
    },
    {
      foto: 'hero-impressos',
      alt: 'Impressos e etiquetas sobre uma mesa',
      ilustracao: 'img/produto-adesivo.svg',
      titulo: 'Rótulos, tags e impressos',
      texto: 'Rótulos, etiquetas, tags, flyers e cardápios sob orçamento, com resposta em até 1 dia útil.',
      botao: 'Ver impressos',
      href: '#/produtos?categoria=impressos'
    }
  ];

  // Gancho do admin (R3): título e foto do primeiro slide vêm de PG.lojaConfig.banner quando existem; sem nada gravado, o slide fica como acima.
  var SLIDE_ORIGINAL = Object.assign({}, SLIDES[0]);
  function aplicarBannerDaLoja() {
    var b = PG.lojaConfig && PG.lojaConfig.banner, s = Object.assign({}, SLIDE_ORIGINAL);
    if (b && b.titulo) s.titulo = b.titulo;
    if (b && b.foto && b.foto !== SLIDE_ORIGINAL.foto) { s.foto = b.foto; s.alt = s.titulo; }
    SLIDES[0] = s;
  }

  function comportamentoRolagem() {
    return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
  }

  function atualizarNav(query) {
    var secao = (query && query.secao) || 'home';
    document.querySelectorAll('[data-nav]').forEach(function (a) {
      if (a.getAttribute('data-nav') === secao) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
  }

  function irParaSecao(secao) {
    var id = secao && ANCORAS[secao];
    if (!id) return false;
    var alvo = document.getElementById(id);
    if (!alvo) return false;
    alvo.scrollIntoView({ behavior: comportamentoRolagem(), block: 'start' });
    var h2 = alvo.querySelector('h2');
    if (h2) {
      h2.setAttribute('tabindex', '-1');
      h2.focus({ preventScroll: true });
    }
    return true;
  }

  function agendarSecao(secao) {
    if (timerSecao) {
      clearTimeout(timerSecao);
      timerSecao = null;
    }
    if (!secao || !ANCORAS[secao]) return;
    timerSecao = setTimeout(function () {
      timerSecao = null;
      irParaSecao(secao);
    }, 0);
  }

  // ---------------------------------------------------------------- 1. hero em carrossel (sem rotação automática)
  function fotoHero(s, primeira) {
    var conjunto = PG.foto(s.foto, 960) + ' 960w, ' + PG.foto(s.foto, 1600) + ' 1600w';
    return '<img class="foto home-hero__foto" src="' + esc(PG.foto(s.foto, 1600)) + '" srcset="' + esc(conjunto) + '"' +
      ' sizes="(min-width: 900px) 66vw, 100vw" width="1600" height="700" alt="' + esc(s.alt) + '"' +
      (primeira ? ' fetchpriority="high"' : ' loading="lazy"') + ' decoding="async"' +
      ' data-foto data-ilustracao="' + esc(s.ilustracao) + '" data-ilustracao-alt="' + esc(s.alt) + '">';
  }

  function blocoHero() {
    aplicarBannerDaLoja();
    var n = SLIDES.length;
    return (
      '<section class="home-hero" aria-roledescription="carousel" aria-label="Destaques da PG Embalagem">' +
      ' <h1 class="visualmente-oculto">PG Embalagem: embalagens personalizadas de papel</h1>' +
      ' <div class="home-hero__palco">' +
      '  <div class="home-hero__slides">' +
          SLIDES.map(function (s, i) {
            return (
              '<div class="home-hero__slide"' + (i === 0 ? ' data-ativo' : ' inert') + ' role="group" aria-roledescription="slide" aria-label="' + (i + 1) + ' de ' + n + '">' +
              ' <div class="home-hero__midia">' + fotoHero(s, i === 0) + '</div>' +
              ' <div class="home-hero__painel sobre-escuro">' +
              '  <h2 class="home-hero__titulo">' + esc(s.titulo) + '</h2>' +
              '  <p class="home-hero__texto">' + esc(s.texto) + '</p>' +
              '  <p class="home-hero__acao"><a class="botao botao--primario" href="' + esc(s.href) + '">' + esc(s.botao) + '</a></p>' +
              ' </div>' +
              '</div>'
            );
          }).join('') +
      '  </div>' +
      '  <div class="home-hero__controles sobre-escuro" role="group" aria-label="Controles do carrossel">' +
      '   <div class="home-hero__barras">' +
          SLIDES.map(function (s, i) {
            return '<button type="button" class="home-hero__barra" data-hero-ir="' + i + '"' + (i === 0 ? ' aria-current="true"' : '') +
              ' aria-label="Slide ' + (i + 1) + ' de ' + n + ': ' + esc(s.titulo) + '"><span class="home-hero__barra-traco"></span></button>';
          }).join('') +
      '   </div>' +
      '   <div class="home-hero__setas">' +
      '    <button type="button" class="home-hero__seta" data-hero-ant aria-label="Slide anterior">' + ic('seta-esq') + '</button>' +
      '    <button type="button" class="home-hero__seta" data-hero-prox aria-label="Próximo slide">' + ic('seta-dir') + '</button>' +
      '   </div>' +
      '  </div>' +
      ' </div>' +
      '</section>'
    );
  }

  function ligarHero(raiz) {
    var sec = raiz.querySelector('.home-hero');
    if (!sec || sec.hasAttribute('data-ligado')) return;
    sec.setAttribute('data-ligado', '');
    var slides = [].slice.call(sec.querySelectorAll('.home-hero__slide'));
    var barras = [].slice.call(sec.querySelectorAll('[data-hero-ir]'));
    var n = slides.length, atual = 0;

    function ir(i, anunciar) {
      atual = (i + n) % n;
      slides.forEach(function (s, k) {
        if (k === atual) { s.setAttribute('data-ativo', ''); s.removeAttribute('inert'); }
        else { s.removeAttribute('data-ativo'); s.setAttribute('inert', ''); }
      });
      barras.forEach(function (b, k) {
        if (k === atual) b.setAttribute('aria-current', 'true');
        else b.removeAttribute('aria-current');
      });
      if (anunciar) C().anunciar('Slide ' + (atual + 1) + ' de ' + n + ': ' + SLIDES[atual].titulo);
    }

    sec.querySelector('[data-hero-ant]').addEventListener('click', function () { ir(atual - 1, true); });
    sec.querySelector('[data-hero-prox]').addEventListener('click', function () { ir(atual + 1, true); });
    barras.forEach(function (b) {
      b.addEventListener('click', function () { ir(Number(b.getAttribute('data-hero-ir')), true); });
    });
    sec.querySelector('.home-hero__controles').addEventListener('keydown', function (ev) {
      if (ev.key === 'ArrowLeft') { ev.preventDefault(); ir(atual - 1, true); }
      else if (ev.key === 'ArrowRight') { ev.preventDefault(); ir(atual + 1, true); }
    });

    // deslizar o dedo troca o slide (os botões continuam sendo o caminho principal)
    var x0 = null;
    var palco = sec.querySelector('.home-hero__slides');
    palco.addEventListener('touchstart', function (ev) { x0 = ev.touches.length === 1 ? ev.touches[0].clientX : null; }, { passive: true });
    palco.addEventListener('touchend', function (ev) {
      if (x0 === null) return;
      var dx = ev.changedTouches[0].clientX - x0;
      x0 = null;
      if (Math.abs(dx) > 48) ir(atual + (dx < 0 ? 1 : -1), true);
    }, { passive: true });
  }

  // ---------------------------------------------------------------- 3. compre por categoria
  function blocoCategorias() {
    return (
      '<section class="secao home-secao" aria-labelledby="titulo-categorias">' +
      ' <div class="container">' +
      '  <div class="home-topo-secao">' +
      '   <h2 id="titulo-categorias">Compre por categoria</h2>' +
      '   <a class="botao botao--texto" href="#/produtos">Ver todos os produtos</a>' +
      '  </div>' +
      '  <ul class="home-categorias">' +
          C().categorias().map(function (c) { return '<li>' + C().tileCategoria(c) + '</li>'; }).join('') +
      '  </ul>' +
      ' </div>' +
      '</section>'
    );
  }

  // ---------------------------------------------------------------- 4. mais pedidos
  function blocoMaisPedidos() {
    var todos = ((PG.catalogo && PG.catalogo.produtos) || []).concat(PG.vitrine || []);
    var destaques = todos.filter(function (p) { return !!p.destaque || !!(p.editorial && p.editorial.destaque); });
    // Gancho do admin (R3): a ordem escolhida em PG.lojaConfig.destaques vale exatamente (sem nada gravado, é a ordem de sempre)
    var ordem = PG.lojaConfig && PG.lojaConfig.destaques;
    if (ordem && ordem.length) {
      var pos = function (p) { var i = ordem.indexOf(p.slug); return i < 0 ? ordem.length : i; };
      destaques = destaques.map(function (p, i) { return { p: p, i: i }; })
        .sort(function (a, b) { return (pos(a.p) - pos(b.p)) || (a.i - b.i); })
        .map(function (x) { return x.p; });
    }
    if (!destaques.length) return '';
    return (
      '<section class="secao home-secao home-secao--justa" aria-label="Mais pedidos">' +
      ' <div class="container">' +
          C().trilhoCards('Mais pedidos', destaques, { nivelTitulo: 2 }) +
      '  <p class="home-ver-todos"><a class="botao botao--secundario" href="#/produtos">Ver todos os produtos</a></p>' +
      ' </div>' +
      '</section>'
    );
  }

  // ---------------------------------------------------------------- 5. faixa para empresas
  function blocoEmpresas() {
    var e = PG.empresa;
    var foto = C().imagemFoto('uso-industria', {
      largura: 960, altura: 720, sizes: '(min-width: 900px) 50vw, 100vw',
      alt: 'Caixas de papelão empilhadas em um estoque',
      ilustracao: 'img/uso-industria.svg', ilustracaoLargura: 240, ilustracaoAltura: 180
    });
    return (
      '<section class="home-empresas sobre-escuro" aria-labelledby="titulo-empresas">' +
      ' <div class="home-empresas__grade">' +
      '  <div class="home-empresas__foto">' + foto + '</div>' +
      '  <div class="home-empresas__texto">' +
      '   <h2 id="titulo-empresas">Fazemos todo tipo de embalagem personalizada de papel</h2>' +
      '   <p>Para empresas, com volume, medida e prazo combinados. Envie o que você precisa e responderemos o orçamento em até 1 dia útil.</p>' +
      '   <div class="home-empresas__acoes">' +
      '    <a class="botao botao--primario" href="#/orcamento">Pedir orçamento</a>' +
      '    <a class="botao botao--secundario" href="' + esc(e.whatsapp_link) + '" target="_blank" rel="noopener">' +
            ic('whatsapp') + ' Falar no WhatsApp<span class="visualmente-oculto"> (abre em nova aba)</span></a>' +
      '   </div>' +
      '  </div>' +
      ' </div>' +
      '</section>'
    );
  }

  // ---------------------------------------------------------------- 6. para o seu segmento (mesmo visual do tile de categoria)
  function tileUso(u) {
    var imagem = C().imagemFoto('uso-' + u.codigo, {
      largura: 960, altura: 720, sizes: '(min-width: 768px) 25vw, 50vw',
      ilustracao: 'img/uso-' + u.codigo + '.svg', ilustracaoLargura: 240, ilustracaoAltura: 180
    });
    return '<a class="tile-categoria" href="#/produtos?uso=' + encodeURIComponent(u.codigo) + '">' +
      '<span class="tile-categoria__foto">' + imagem + '</span>' +
      '<span class="tile-categoria__nome"><span>' + esc(u.nome) + '</span>' + ic('seta-dir') + '</span></a>';
  }

  function blocoSegmentos() {
    return (
      '<section class="secao home-secao" aria-labelledby="titulo-segmentos">' +
      ' <div class="container">' +
      '  <div class="home-topo-secao"><h2 id="titulo-segmentos">Para o seu segmento</h2></div>' +
      '  <ul class="home-segmentos">' +
          PG.usos.map(function (u) { return '<li>' + tileUso(u) + '</li>'; }).join('') +
      '  </ul>' +
      ' </div>' +
      '</section>'
    );
  }

  // ---------------------------------------------------------------- 8. sobre e contato (compactos)
  function blocoSobreContato() {
    var e = PG.empresa;
    return (
      '<div class="secao home-secao home-institucional">' +
      ' <div class="container home-institucional__grade">' +
      '  <section class="home-institucional__bloco" id="sobre" aria-labelledby="titulo-sobre">' +
      '   <h2 id="titulo-sobre">Sobre a PG Embalagem</h2>' +
      '   <p>A PG Embalagem é uma gráfica de embalagens com produção própria, voltada para pequenas marcas, lojas, empresas e operações de e-commerce.</p>' +
      '   <p>Nas caixas online a tiragem começa em <span class="numero">25 unidades</span>, com medidas claras e prova digital antes de imprimir.</p>' +
      '  </section>' +
      '  <section class="home-institucional__bloco" id="contato" aria-labelledby="titulo-contato">' +
      '   <h2 id="titulo-contato">Contato</h2>' +
      '   <p class="contato-whatsapp">' +
      '    <a class="whatsapp-inline" href="' + esc(e.whatsapp_link) + '" target="_blank" rel="noopener">' +
            ic('whatsapp') + ' WhatsApp ' + esc(e.whatsapp) + '<span class="visualmente-oculto"> (abre em nova aba)</span></a>' +
      '   </p>' +
      '   <dl class="contato-lista">' +
      '    <div class="contato-lista__item"><dt>E-mail</dt><dd>' + esc(e.email) + '</dd></div>' +
      '    <div class="contato-lista__item"><dt>Horário</dt><dd>' + esc(e.horario) + '</dd></div>' +
      '    <div class="contato-lista__item"><dt>Endereço</dt><dd>' + esc(e.endereco) + '</dd></div>' +
      '   </dl>' +
      '   <p class="pequeno suave contato-aviso">Dados de contato fictícios, exibidos como exemplo neste protótipo.</p>' +
      '  </section>' +
      ' </div>' +
      '</div>'
    );
  }

  function render(main, params, query) {
    main.innerHTML =
      blocoHero() +
      '<div class="home-vantagens">' + C().faixaVantagens() + '</div>' +
      blocoCategorias() +
      blocoMaisPedidos() +
      blocoEmpresas() +
      blocoSegmentos() +
      blocoSobreContato();

    var secao = query && query.secao;
    return {
      tituloCompleto: 'PG Embalagem · Embalagens personalizadas',
      descricao: PG.empresa.meta_descricao,
      aposRender: function () {
        ligarHero(main);
        atualizarNav(query);
        if (secao && ANCORAS[secao]) agendarSecao(secao);
      }
    };
  }

  function atualizar(params, query) {
    atualizarNav(query);
    var secao = query && query.secao;
    if (secao && ANCORAS[secao]) {
      agendarSecao(secao);
    } else {
      if (timerSecao) {
        clearTimeout(timerSecao);
        timerSecao = null;
      }
      window.scrollTo({ top: 0, behavior: comportamentoRolagem() });
    }
  }

  PG.Rotas.registrar('/', {
    nome: 'home',
    tituloCompleto: 'PG Embalagem · Embalagens personalizadas',
    descricao: PG.empresa.meta_descricao,
    whatsappFlutuante: true,
    manterAoMudarQuery: true,
    render: render,
    atualizar: atualizar
  });
})();
