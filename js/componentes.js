/* Componentes [NOVO] com comportamento (etapas E1). Contratos de acessibilidade do plano v2:
   foco preso e devolvido em camadas, com pilha (rec. 14); radiogroup com tabulação itinerante e opção indisponível
   alcançável (P16, P21); erro que não apaga a ajuda e oferece a saída (rec. 7 e 20); carrossel sem depender de arrastar. */
window.PG = window.PG || {};
(function () {
  'use strict';
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var icone = function (n) { return '<svg class="icone" width="24" height="24" aria-hidden="true" focusable="false"><use href="#ico-' + n + '"></use></svg>'; };
  // caixa isométrica da PG (símbolo #pg-caixa do sprite); classe opcional: 'pg-caixa--pequena' | 'pg-caixa--grande'
  var caixaPG = function (classe) { return '<svg class="pg-caixa' + (classe ? ' ' + classe : '') + '" width="64" height="64" aria-hidden="true" focusable="false"><use href="#pg-caixa"></use></svg>'; };
  var seq = 0; var novoId = function (p) { return (p || 'c') + '-' + (++seq); };
  var FOCAVEIS = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

  function anunciar(texto, urgente) {
    var el = document.getElementById(urgente ? 'alerta-geral' : 'anuncio-geral'); if (!el) return;
    el.textContent = ''; setTimeout(function () { el.textContent = texto; }, 50);
  }

  // ---------------------------------------------------------------- camada (modal centralizado ou drawer à direita / de baixo), com pilha
  var pilha = [];
  function camada(op) {
    var gatilho = op.gatilho || document.activeElement;
    var id = op.id || novoId('camada'), tituloId = id + '-titulo';
    var raiz = document.createElement('div');
    raiz.className = 'camada camada--' + (op.lado || 'centro');
    raiz.setAttribute('data-drawer-aberto', '');
    raiz.innerHTML =
      '<div class="camada__fundo" data-fechar-camada></div>' +
      '<div class="painel" role="dialog" aria-modal="true" aria-labelledby="' + tituloId + '" id="' + id + '" tabindex="-1">' +
      ' <div class="painel__topo"><h2 class="painel__titulo" id="' + tituloId + '">' + esc(op.titulo) + '</h2>' +
      '  <button type="button" class="botao-icone painel__fechar" data-fechar-camada aria-label="Fechar ' + esc(op.titulo.toLowerCase()) + '">' + icone('fechar') + '</button></div>' +
      ' <div class="painel__corpo"></div>' + (op.rodape ? '<div class="painel__rodape"></div>' : '') +
      '</div>';
    var corpo = raiz.querySelector('.painel__corpo'), painel = raiz.querySelector('.painel');
    if (typeof op.conteudo === 'string') corpo.innerHTML = op.conteudo; else if (op.conteudo) corpo.appendChild(op.conteudo);
    if (op.rodape) { var r = raiz.querySelector('.painel__rodape'); if (typeof op.rodape === 'string') r.innerHTML = op.rodape; else r.appendChild(op.rodape); }

    // só esta camada fica viva: o que ela torna inerte é dela, e só ela devolve ao fechar
    var inertes = [].slice.call(document.body.children).filter(function (el) {
      return el !== raiz && !el.hasAttribute('inert') && ['anuncio-rota', 'anuncio-geral', 'alerta-geral'].indexOf(el.id) < 0;
    });
    inertes.forEach(function (el) { el.setAttribute('inert', ''); });
    document.body.appendChild(raiz);
    pilha.push(raiz);
    document.documentElement.classList.add('com-camada');
    if (gatilho && gatilho.setAttribute && gatilho.hasAttribute('aria-expanded')) gatilho.setAttribute('aria-expanded', 'true');

    function fechar(silencioso) {
      if (!raiz.isConnected) return;
      raiz.remove();
      pilha.splice(pilha.indexOf(raiz), 1);
      inertes.forEach(function (el) { el.removeAttribute('inert'); });
      if (!pilha.length) document.documentElement.classList.remove('com-camada');
      if (gatilho && gatilho.setAttribute && gatilho.hasAttribute('aria-expanded')) gatilho.setAttribute('aria-expanded', 'false');
      if (!silencioso && gatilho && gatilho.isConnected && gatilho.focus) gatilho.focus();
      if (op.aoFechar) op.aoFechar();
    }
    raiz.__fechar = fechar;
    raiz.addEventListener('click', function (ev) {
      if (ev.target.closest('[data-fechar-camada]')) { fechar(); return; }
      if (op.fecharAoClicarLink && ev.target.closest('a[href]')) fechar(true);
    });
    raiz.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); fechar(); return; }
      if (ev.key !== 'Tab') return;
      var f = [].slice.call(raiz.querySelectorAll(FOCAVEIS)).filter(function (el) { return el.offsetParent !== null; });
      if (!f.length) { ev.preventDefault(); return; }
      var atual = document.activeElement;
      if (ev.shiftKey && (atual === f[0] || atual === painel)) { ev.preventDefault(); f[f.length - 1].focus(); }
      else if (!ev.shiftKey && atual === f[f.length - 1]) { ev.preventDefault(); f[0].focus(); }
    });
    var primeiro = op.focoInicial ? raiz.querySelector(op.focoInicial) : null;
    (primeiro || painel).focus();
    if (op.aoAbrir) op.aoAbrir(raiz);
    return { el: raiz, corpo: corpo, fechar: fechar };
  }
  var drawer = function (op) { op.lado = op.lado || 'direita'; return camada(op); };
  var modal = function (op) { op.lado = 'centro'; return camada(op); };

  // ---------------------------------------------------------------- alerta (HTML)
  var ICONE_ALERTA = { info: 'info', sucesso: 'sucesso', aviso: 'aviso', erro: 'erro' };
  function alerta(tipo, titulo, texto, acoesHtml, atributos) {
    return '<div class="alerta alerta--' + tipo + '" ' + (atributos || '') + '>' + icone(ICONE_ALERTA[tipo]) +
      '<div>' + (titulo ? '<p class="alerta__titulo">' + esc(titulo) + '</p>' : '') + '<p>' + texto + '</p>' +
      (acoesHtml ? '<div class="alerta__acoes">' + acoesHtml + '</div>' : '') + '</div></div>';
  }

  // ---------------------------------------------------------------- aviso de mudança automática com "Desfazer" (rec. 1 e 16)
  function avisoMudanca(op) {
    var el = document.createElement('div');
    el.className = 'mudanca';
    el.innerHTML = icone('aviso') + '<span>' + op.texto + '</span>' +
      (op.aoDesfazer ? '<button type="button" class="botao botao--texto" data-desfazer>' + icone('desfazer') + ' Desfazer</button>' : '');
    var b = el.querySelector('[data-desfazer]');
    if (b) b.addEventListener('click', function () {
      op.aoDesfazer();
      el.remove();
      anunciar('Mudança desfeita.');
      var f = op.focoDepois && op.focoDepois(); if (f) f.focus();
    });
    anunciar(op.anuncio || el.textContent.replace('Desfazer', '').trim());
    return el;
  }

  // ---------------------------------------------------------------- textos compartilhados
  var Formatos = {
    // "Canva · Fundo", "PDF do conjunto", "AI horizontal · Caixa": sem concordância de gênero que quebre
    gabarito: function (x, multi) {
      var fmt = x.formato === 'canva' ? 'Canva' : x.formato.toUpperCase();
      var ori = x.orientacao && x.orientacao !== 'unica' ? ' ' + x.orientacao : '';
      var dono = x.escopo === 'conjunto' ? 'conjunto (tampa e fundo)' : (multi ? x.parte_nome : '');
      return { texto: fmt + ori + (dono ? ' · ' + dono : ''), externo: x.formato === 'canva', icone: x.formato === 'canva' ? 'externo' : 'download', verbo: x.formato === 'canva' ? 'Abrir' : 'Baixar' };
    }
  };

  PG.Componentes = {
    anunciar: anunciar, camada: camada, drawer: drawer, modal: modal, alerta: alerta, avisoMudanca: avisoMudanca,
    icone: icone, caixaPG: caixaPG, esc: esc
  };
  PG.Formatos = Formatos;

  // ================================================================ varejo fotográfico (redesenho do piloto)
  // Contrato de dados: PG.categorias, PG.foto(nome, largura), PG.fotoSrcset(nome) e os campos categoria/foto/destaque dos produtos.
  // Tudo aqui tolera a ausência deles: sem foto, aparece a ilustração SVG do produto num quadro superficie-alt; nunca uma imagem quebrada.
  var CATEGORIAS_FIXAS = [
    { slug: 'embalagens', nome: 'Embalagens', resumo: 'Caixas, cintas e embalagens personalizadas de papel', foto: 'cat-embalagens' },
    { slug: 'rotulos', nome: 'Rótulos', resumo: 'Rótulos para potes, garrafas, cosméticos e velas', foto: 'cat-rotulos' },
    { slug: 'etiquetas-tags', nome: 'Etiquetas e tags', resumo: 'Tags para roupas, etiquetas adesivas e tags de preço', foto: 'cat-etiquetas' },
    { slug: 'impressos', nome: 'Impressos', resumo: 'Flyers, folders, cardápios, marcadores e cartazes', foto: 'cat-impressos' },
    { slug: 'papelaria', nome: 'Papelaria corporativa', resumo: 'Envelopes e pastas com a identidade da empresa', foto: 'cat-papelaria' }
  ];
  var moedaBR = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  var numeroBR = function (v) { return Number(v).toLocaleString('pt-BR'); };

  function categorias() { return (PG.categorias && PG.categorias.length) ? PG.categorias : CATEGORIAS_FIXAS; }
  function categoriaPorSlug(slug) {
    return categorias().filter(function (c) { return c.slug === slug; })[0] || null;
  }
  function categoriaDe(p) { return p.categoria || (p.editorial && p.editorial.categoria) || ''; }
  // produtos da categoria: os online primeiro (como vêm de PG.catalogo), depois os sob orçamento (PG.vitrine)
  function produtosDaCategoria(slug) {
    var todos = ((PG.catalogo && PG.catalogo.produtos) || []).concat(PG.vitrine || []);
    return todos.filter(function (p) { return categoriaDe(p) === slug; });
  }

  // Lê o produto (online, com .editorial, ou da vitrine, plano) num formato único
  function dadosDoProduto(p) {
    var ed = p.editorial || p;
    var online = !!p.editorial || p.compra === 'online';
    var minimo = p.minimo_personalizado != null ? p.minimo_personalizado : (p.minimo != null ? p.minimo : null);
    return {
      slug: p.slug, nome: p.nome || ed.nome || '', online: online,
      categoria: categoriaDe(p), foto: p.foto || ed.foto || '',
      ilustracao: ed.ilustracao || p.ilustracao || '', ilustracaoLargura: ed.ilustracao_w || 480, ilustracaoAltura: ed.ilustracao_h || 360,
      precoEntrada: ed.preco_entrada, quantidadeMinima: ed.quantidade_minima,
      minimo: minimo, unidade: p.unidade_plural || 'un.',
      foto2: (p.fotos || ed.fotos || [])[1] || ''
    };
  }

  // <img> de foto com 960 px, srcset, sizes, width, height, lazy e async. Sem foto (ou sem PG.foto), usa a ilustração SVG; sem nenhuma, devolve ''.
  // opções: sizes, largura/altura (proporção da foto, padrão 960×960), alt (padrão ''), ilustracao, ilustracaoLargura, ilustracaoAltura, ilustracaoAlt, prioritaria
  function imagemFoto(nome, op) {
    op = op || {};
    var larg = op.largura || 960, alt = op.altura || larg;
    var textoAlt = ' alt="' + esc(op.alt || '') + '"';
    var carga = op.prioritaria ? ' fetchpriority="high"' : ' loading="lazy"';
    if (nome && typeof PG.foto === 'function') {
      var conjunto = typeof PG.fotoSrcset === 'function' ? PG.fotoSrcset(nome) : '';
      return '<img class="foto" src="' + esc(PG.foto(nome, 960)) + '"' +
        (conjunto ? ' srcset="' + esc(conjunto) + '" sizes="' + esc(op.sizes || '100vw') + '"' : '') +
        ' width="' + larg + '" height="' + alt + '"' + textoAlt + carga + ' decoding="async" data-foto' +
        (op.ilustracao ? ' data-ilustracao="' + esc(op.ilustracao) + '" data-ilustracao-alt="' + esc(op.ilustracaoAlt || op.alt || '') + '"' : '') + '>';
    }
    if (op.ilustracao) {
      return '<img class="foto foto--ilustracao" src="' + esc(op.ilustracao) + '" width="' + (op.ilustracaoLargura || 480) + '" height="' + (op.ilustracaoAltura || 360) + '"' +
        ' alt="' + esc(op.ilustracaoAlt || op.alt || '') + '"' + carga + ' decoding="async">';
    }
    return '';
  }
  // Foto que não carrega (arquivo ainda não existe, rede): troca pela ilustração SVG, ou some e deixa o quadro superficie-alt.
  document.addEventListener('error', function (ev) {
    var img = ev.target;
    if (!img || img.tagName !== 'IMG' || !img.hasAttribute('data-foto')) return;
    img.removeAttribute('data-foto'); // evita laço se a ilustração também falhar
    img.removeAttribute('srcset'); img.removeAttribute('sizes');
    var ilustracao = img.getAttribute('data-ilustracao');
    if (ilustracao) {
      img.classList.add('foto--ilustracao');
      img.alt = img.getAttribute('data-ilustracao-alt') || '';
      img.src = ilustracao;
    } else {
      img.hidden = true;
    }
  }, true);

  // Segunda foto do card que falha (ainda não baixada, rede): some sem quebrar. Se a primeira falha, a segunda também some.
  document.addEventListener('error', function (ev) {
    var img = ev.target;
    if (!img || img.tagName !== 'IMG') return;
    var troca = img.classList.contains('foto--troca') ? img : null;
    if (!troca && img.closest) {
      var midia = img.closest('.cartao-foto__midia');
      troca = midia && midia.querySelector('.foto--troca');
    }
    if (troca) { troca.hidden = true; troca.removeAttribute('srcset'); }
  }, true);

  // ---------------------------------------------------------------- .cartao-foto: card de produto do varejo (P43: um único link por card)
  // produto: item de PG.catalogo.produtos (online) ou de PG.vitrine (sob orçamento). opções: { nivel: 3, prioritaria: false, sizes: '...' }
  var SIZES_CARTAO = '(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw';
  function cartaoFoto(produto, op) {
    op = op || {};
    var d = dadosDoProduto(produto), tag = 'h' + (op.nivel || 3);
    // todo produto, online ou sob orçamento, abre a página de apresentação (#/produto/<slug>)
    var href = '#/produto/' + d.slug;
    var cat = categoriaPorSlug(d.categoria);
    var preco;
    if (d.online) {
      preco = d.precoEntrada != null
        ? 'a partir de <strong>' + esc(moedaBR.format(d.precoEntrada)) + '</strong>' + (d.quantidadeMinima != null ? ' / ' + numeroBR(d.quantidadeMinima) + ' un.' : '')
        : 'Compra online · preço na hora';
    } else {
      preco = 'Sob orçamento' + (d.minimo != null ? ' · mín. ' + numeroBR(d.minimo) + ' ' + esc(d.unidade) : '');
    }
    var imagem = imagemFoto(d.foto, {
      sizes: op.sizes || SIZES_CARTAO, prioritaria: op.prioritaria,
      ilustracao: d.ilustracao, ilustracaoLargura: d.ilustracaoLargura, ilustracaoAltura: d.ilustracaoAltura
    });
    // segunda foto (hover swap): empilhada sobre a primeira; decorativa (alt vazio), some sozinha se não carregar
    var segunda = '';
    if (d.foto2 && imagem.indexOf('data-foto') > -1) {
      segunda = imagemFoto(d.foto2, { sizes: op.sizes || SIZES_CARTAO }).replace('class="foto"', 'class="foto foto--troca"');
    }
    return '<article class="cartao-foto cartao-foto--' + (d.online ? 'online' : 'orcamento') + (segunda ? ' cartao-foto--troca' : '') + '">' +
      '<div class="cartao-foto__midia">' + imagem + segunda + (cat ? '<span class="selo cartao-foto__selo">' + esc(cat.nome) + '</span>' : '') + '</div>' +
      '<div class="cartao-foto__corpo">' +
      '<' + tag + ' class="cartao-foto__titulo"><a class="cartao-foto__link" href="' + esc(href) + '">' + esc(d.nome) +
      '<span class="visualmente-oculto">' + (d.online ? ': configurar e ver preço' : ': ver detalhes e pedir orçamento') + '</span></a></' + tag + '>' +
      '<p class="cartao-foto__preco">' + preco + '</p>' +
      '</div></article>';
  }

  // ---------------------------------------------------------------- .trilho-cards: carrossel horizontal de cartao-foto (rolagem nativa + scroll-snap)
  // Devolve HTML. Os botões e as setas do teclado se ligam sozinhos quando o HTML entra na página (ou chame PG.Componentes.ligarTrilhos(raiz)).
  function trilhoCards(titulo, produtos, op) {
    op = op || {};
    if (!produtos || !produtos.length) return '';
    var id = novoId('trilho'), tag = 'h' + (op.nivelTitulo || 2), rotulo = titulo || 'Produtos';
    return '<section class="trilho-cards" aria-labelledby="' + id + '-titulo">' +
      '<div class="trilho-cards__topo">' +
      (titulo ? '<' + tag + ' class="trilho-cards__titulo" id="' + id + '-titulo">' + esc(titulo) + '</' + tag + '>'
        : '<p class="visualmente-oculto" id="' + id + '-titulo">' + esc(rotulo) + '</p>') +
      '<div class="trilho-cards__botoes">' +
      '<button type="button" class="botao-icone botao-icone--borda" data-trilho-ant aria-controls="' + id + '" aria-label="' + esc(rotulo) + ': anteriores">' + icone('seta-esq') + '</button>' +
      '<button type="button" class="botao-icone botao-icone--borda" data-trilho-prox aria-controls="' + id + '" aria-label="' + esc(rotulo) + ': próximos">' + icone('seta-dir') + '</button>' +
      '</div></div>' +
      '<ul class="trilho-cards__lista" id="' + id + '">' +
      produtos.map(function (p) { return '<li class="trilho-cards__item">' + cartaoFoto(p, { nivel: op.nivelCard || (op.nivelTitulo || 2) + 1 }) + '</li>'; }).join('') +
      '</ul></section>';
  }

  function ligarTrilho(sec) {
    if (sec.hasAttribute('data-ligado')) return;
    sec.setAttribute('data-ligado', '');
    var lista = sec.querySelector('.trilho-cards__lista'), ant = sec.querySelector('[data-trilho-ant]'), prox = sec.querySelector('[data-trilho-prox]');
    if (!lista || !ant || !prox) return;
    var reduzido = function () { return window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches; };
    function passo() {
      var li = lista.querySelector('li');
      var gap = parseFloat(getComputedStyle(lista).columnGap) || 0;
      var largura = li ? li.getBoundingClientRect().width + gap : lista.clientWidth;
      var visiveis = Math.max(1, Math.floor(lista.clientWidth / largura));
      return largura * visiveis;
    }
    function mover(dir, b) {
      if (b.getAttribute('aria-disabled') === 'true') return;
      lista.scrollBy({ left: dir * passo(), behavior: reduzido() ? 'auto' : 'smooth' });
    }
    ant.addEventListener('click', function () { mover(-1, ant); });
    prox.addEventListener('click', function () { mover(1, prox); });
    var pendente = false;
    function estado() {
      pendente = false;
      var rola = lista.scrollWidth > lista.clientWidth + 4;
      sec.toggleAttribute('data-sem-rolagem', !rola);
      ant.setAttribute('aria-disabled', String(!rola || lista.scrollLeft <= 4));
      prox.setAttribute('aria-disabled', String(!rola || lista.scrollLeft + lista.clientWidth >= lista.scrollWidth - 4));
    }
    var agendar = function () { if (!pendente) { pendente = true; requestAnimationFrame(estado); } };
    lista.addEventListener('scroll', agendar, { passive: true });
    if (window.ResizeObserver) new ResizeObserver(agendar).observe(lista);
    // setas do teclado: do card em foco para o vizinho (o foco leva a rolagem junto)
    lista.addEventListener('keydown', function (ev) {
      if (ev.key !== 'ArrowRight' && ev.key !== 'ArrowLeft') return;
      var links = [].slice.call(lista.querySelectorAll('.cartao-foto__link'));
      var i = links.indexOf(document.activeElement);
      if (i < 0) return;
      var alvo = links[i + (ev.key === 'ArrowRight' ? 1 : -1)];
      if (!alvo) return;
      ev.preventDefault();
      alvo.focus();
    });
    lista.addEventListener('focusin', function (ev) {
      var cartao = ev.target.closest && ev.target.closest('.trilho-cards__item');
      if (cartao) cartao.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: reduzido() ? 'auto' : 'smooth' });
    });
    agendar();
  }
  function ligarTrilhos(raiz) {
    [].forEach.call((raiz || document).querySelectorAll('.trilho-cards:not([data-ligado])'), ligarTrilho);
  }
  if (window.MutationObserver) {
    var trilhosPendentes = false;
    new MutationObserver(function () {
      if (trilhosPendentes) return;
      trilhosPendentes = true;
      requestAnimationFrame(function () { trilhosPendentes = false; ligarTrilhos(); });
    }).observe(document.documentElement, { childList: true, subtree: true });
  }

  // ---------------------------------------------------------------- .faixa-vantagens: 4 itens com ícone e duas linhas (sem desconto inventado)
  var VANTAGENS = [
    { icone: 'carrinho', titulo: 'Preço na hora', texto: 'Caixas online a partir de 25 un.' },
    { icone: 'arquivo', titulo: 'Prova digital', texto: 'Você aprova antes de imprimir' },
    { icone: 'caminhao', titulo: 'Entrega para todo o Brasil', texto: 'Frete e prazo pelo CEP' },
    { icone: 'calendario', titulo: 'Atendimento para empresas', texto: 'Orçamento em até 1 dia útil' }
  ];
  function faixaVantagens() {
    return '<section class="faixa-vantagens" aria-label="Vantagens da PG Embalagem"><div class="container"><ul class="faixa-vantagens__lista">' +
      VANTAGENS.map(function (v) {
        return '<li class="faixa-vantagens__item">' + icone(v.icone) +
          '<div><p class="faixa-vantagens__titulo">' + esc(v.titulo) + '</p><p class="faixa-vantagens__texto">' + esc(v.texto) + '</p></div></li>';
      }).join('') + '</ul></div></section>';
  }

  // ---------------------------------------------------------------- .tile-categoria: foto 4:3 com o nome numa faixa sólida azul-pg na base
  // categoria: item de PG.categorias ({ slug, nome, resumo, foto }) ou só o slug
  function tileCategoria(categoria) {
    var c = typeof categoria === 'string' ? (categoriaPorSlug(categoria) || { slug: categoria, nome: categoria }) : categoria;
    var imagem = imagemFoto(c.foto, { largura: 960, altura: 720, sizes: '(min-width: 1024px) 20vw, (min-width: 640px) 33vw, 50vw' });
    return '<a class="tile-categoria" href="#/produtos?categoria=' + encodeURIComponent(c.slug) + '">' +
      '<span class="tile-categoria__foto">' + imagem + '</span>' +
      '<span class="tile-categoria__nome"><span>' + esc(c.nome) + '</span>' + icone('seta-dir') + '</span></a>';
  }

  PG.Componentes.cartaoFoto = cartaoFoto;
  PG.Componentes.trilhoCards = trilhoCards;
  PG.Componentes.ligarTrilhos = ligarTrilhos;
  PG.Componentes.faixaVantagens = faixaVantagens;
  PG.Componentes.tileCategoria = tileCategoria;
  PG.Componentes.imagemFoto = imagemFoto;
  PG.Componentes.categorias = categorias;
  PG.Componentes.categoriaPorSlug = categoriaPorSlug;
  PG.Componentes.produtosDaCategoria = produtosDaCategoria;
  PG.Componentes.dadosDoProduto = dadosDoProduto;
})();
