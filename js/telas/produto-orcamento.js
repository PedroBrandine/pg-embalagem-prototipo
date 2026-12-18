/* Página de apresentação dos produtos sob orçamento (#/produto/:slug quando o slug é de um item de PG.vitrine).
   Delegada por js/telas/produto.js: PG.ProdutoOrcamento.achar(slug) e .render(main, item, query) -> { titulo, descricao }.
   Reaproveita as classes do topo de varejo de css/produto.css e a tabela de css/produto-extras.css. */
window.PG = window.PG || {};
(function () {
  'use strict';

  var D = document;
  var C = function () { return PG.Componentes; };
  var esc = function (s) { return C().esc(s); };
  var ic = function (n) { return C().icone(n); };

  function numero(v) { return Number(v).toLocaleString('pt-BR'); }
  function fmtMed(t) { return String(t || '').replace(/\s+x\s+/g, ' × '); }

  function achar(slug) {
    var lista = PG.vitrine || [];
    for (var i = 0; i < lista.length; i++) if (lista[i].slug === slug) return lista[i];
    return null;
  }

  function fotosDoItem(item) {
    if (item.fotos && item.fotos.length) return item.fotos.slice();
    return item.foto ? [item.foto] : [];
  }

  function categoriaDoItem(item) {
    var c = C().categoriaPorSlug ? C().categoriaPorSlug(item.categoria) : null;
    return c ? { slug: c.slug, nome: c.nome } : null;
  }

  // ---------------------------------------------------------------- galeria (foto grande 1:1 + miniaturas)
  function htmlGaleria(item) {
    var fotos = fotosDoItem(item), total = fotos.length, paineis = '', minis = '';
    var ilu = {
      ilustracao: item.ilustracao, ilustracaoLargura: item.ilustracao_w || 480, ilustracaoAltura: item.ilustracao_h || 360,
      ilustracaoAlt: item.ilustracao_alt || item.nome
    };
    if (!total) {
      var sem = C().imagemFoto('', { sizes: '(min-width: 1024px) 50vw, 100vw', largura: 960, altura: 960, alt: item.nome, prioritaria: true,
        ilustracao: ilu.ilustracao, ilustracaoLargura: ilu.ilustracaoLargura, ilustracaoAltura: ilu.ilustracaoAltura, ilustracaoAlt: ilu.ilustracaoAlt });
      return '<div class="produto__galeria-varejo"><div class="produto__palco"><div class="produto__painel">' + sem + '</div></div></div>';
    }
    fotos.forEach(function (f, i) {
      var op = { sizes: '(min-width: 1024px) 50vw, 100vw', largura: 960, altura: 960, alt: item.nome + (total > 1 ? ', foto ' + (i + 1) + ' de ' + total : '') };
      var opMini = { sizes: '80px', largura: 480, altura: 480, alt: '' };
      if (i === 0) {
        op.prioritaria = true;
        [op, opMini].forEach(function (o) {
          o.ilustracao = ilu.ilustracao; o.ilustracaoLargura = ilu.ilustracaoLargura; o.ilustracaoAltura = ilu.ilustracaoAltura; o.ilustracaoAlt = ilu.ilustracaoAlt;
        });
      }
      paineis += '<div class="produto__painel"' + (i === 0 ? '' : ' hidden') + ' data-painel="' + i + '">' + C().imagemFoto(f, op) + '</div>';
      minis += '<button type="button" class="produto__mini" data-mini="' + i + '" aria-pressed="' + (i === 0) + '" aria-label="Foto ' + (i + 1) + ' de ' + total + '"' +
        (i === 0 ? '' : ' tabindex="-1"') + '>' + C().imagemFoto(f, opMini) + '</button>';
    });
    return '<div class="produto__galeria-varejo" data-galeria-orcamento>' +
      '<div class="produto__palco">' + paineis + '</div>' +
      (total > 1 ? '<div class="produto__minis" role="group" aria-label="Fotos de ' + esc(item.nome) + '">' + minis + '</div>' : '') + '</div>';
  }

  function ligarGaleria(raiz) {
    if (!raiz || !raiz.querySelector('.produto__minis')) return;
    var todas = function () { return [].slice.call(raiz.querySelectorAll('.produto__mini')); };
    var visiveis = function () { return todas().filter(function (b) { return !b.hidden; }); };
    function escolher(btn, foco) {
      var alvo = btn.getAttribute('data-mini');
      todas().forEach(function (b) { var on = b === btn; b.setAttribute('aria-pressed', String(on)); b.tabIndex = on ? 0 : -1; });
      [].forEach.call(raiz.querySelectorAll('.produto__painel'), function (p) { p.hidden = p.getAttribute('data-painel') !== alvo; });
      if (foco) btn.focus();
    }
    function renumerar() {
      var v = visiveis();
      v.forEach(function (b, i) { b.setAttribute('aria-label', 'Foto ' + (i + 1) + ' de ' + v.length); });
      if (v.length < 2) { var m = raiz.querySelector('.produto__minis'); if (m) m.hidden = true; }
    }
    raiz.addEventListener('click', function (ev) {
      var b = ev.target.closest('.produto__mini'); if (b && raiz.contains(b)) escolher(b, false);
    });
    raiz.addEventListener('keydown', function (ev) {
      var b = ev.target.closest && ev.target.closest('.produto__mini'); if (!b) return;
      var vis = visiveis(), i = vis.indexOf(b), n = vis.length, novo = -1;
      if (ev.key === 'ArrowRight' || ev.key === 'ArrowDown') novo = (i + 1) % n;
      else if (ev.key === 'ArrowLeft' || ev.key === 'ArrowUp') novo = (i - 1 + n) % n;
      else if (ev.key === 'Home') novo = 0;
      else if (ev.key === 'End') novo = n - 1;
      if (novo < 0) return;
      ev.preventDefault(); escolher(vis[novo], true);
    });
    // foto que ainda não existe: some a miniatura e o painel (a primeira cai na ilustração do produto)
    raiz.addEventListener('error', function (ev) {
      var img = ev.target; if (!img || img.tagName !== 'IMG') return;
      var mini = img.closest('.produto__mini'); if (!mini || mini.getAttribute('data-mini') === '0') return;
      if (!img.hidden && img.hasAttribute('data-foto')) return; // o tratamento global ainda vai agir
      var pos = mini.getAttribute('data-mini'), painel = raiz.querySelector('.produto__painel[data-painel="' + pos + '"]');
      var eraAtiva = mini.getAttribute('aria-pressed') === 'true';
      mini.hidden = true; if (painel) painel.hidden = true;
      renumerar();
      if (eraAtiva) escolher(visiveis()[0], false);
    }, true);
  }

  // ---------------------------------------------------------------- blocos da página
  function htmlCaracteristicas(item) {
    var lista = item.caracteristicas || [];
    if (!lista.length) return '';
    return '<ul class="produto__caracteristicas">' + lista.map(function (t) {
      return '<li>' + ic('check') + '<span>' + esc(t) + '</span></li>';
    }).join('') + '</ul>';
  }

  function htmlComoFunciona() {
    var passos = [
      { icone: 'arquivo', titulo: 'Você pede', texto: 'Conte o que precisa: medida, quantidade e, se já tiver, a sua arte.' },
      { icone: 'calendario', titulo: 'Nós respondemos em até 1 dia útil', texto: 'Você recebe preço, prazo e as opções de papel e acabamento.' },
      { icone: 'check', titulo: 'Você aprova a prova digital', texto: 'Só depois da sua aprovação o pedido segue para a impressão.' }
    ];
    return '<section class="orcamento-como" aria-labelledby="orc-como-titulo">' +
      '<h2 class="orcamento-como__titulo" id="orc-como-titulo">Como funciona o orçamento</h2>' +
      '<ol class="orcamento-como__lista">' + passos.map(function (p) {
        return '<li class="orcamento-como__passo">' + ic(p.icone) + '<div><h3 class="orcamento-como__passo-titulo">' + esc(p.titulo) + '</h3>' +
          '<p class="orcamento-como__passo-texto">' + esc(p.texto) + '</p></div></li>';
      }).join('') + '</ol></section>';
  }

  function linhasEspecificacoes(item) {
    var lista = item.especificacoes || (item.editorial && item.editorial.especificacoes);
    if (lista && lista.length) {
      return lista.map(function (p) { return Array.isArray(p) ? [p[0], p[1]] : [p.rotulo || p.nome, p.valor]; });
    }
    var un = item.unidade_plural || 'un.', linhas = [];
    if (item.medida) linhas.push(['Medida principal', fmtMed(item.medida)]);
    if (item.minimo_personalizado != null) linhas.push(['Quantidade mínima personalizada', numero(item.minimo_personalizado) + ' ' + un]);
    if (item.minimo_liso != null) linhas.push(['Quantidade mínima lisa', numero(item.minimo_liso) + ' ' + un]);
    linhas.push(['Unidade de venda', item.unidade || 'unidade']);
    return linhas;
  }

  function htmlEspecificacoes(item) {
    var linhas = linhasEspecificacoes(item);
    return '<section class="orcamento-espec" aria-labelledby="orc-espec-titulo">' +
      '<h2 class="orcamento-espec__titulo" id="orc-espec-titulo">Especificações</h2>' +
      '<table class="produto-especificacoes"><caption class="visualmente-oculto">Especificações de ' + esc(item.nome) + '</caption><tbody>' +
      linhas.map(function (p) { return '<tr><th scope="row">' + esc(p[0]) + '</th><td>' + esc(p[1]) + '</td></tr>'; }).join('') +
      '</tbody></table></section>';
  }

  function maisProdutos(item, cat) {
    var vistos = {}, saida = [];
    vistos[item.slug] = true;
    function juntar(lista) {
      (lista || []).forEach(function (p) {
        if (saida.length >= 4 || vistos[p.slug]) return;
        vistos[p.slug] = true; saida.push(p);
      });
    }
    var daCategoria = (cat && C().produtosDaCategoria) ? C().produtosDaCategoria(cat.slug) : [];
    // os sob orçamento da mesma categoria primeiro; depois os online dela
    juntar(daCategoria.filter(function (p) { return !p.editorial; }));
    juntar(daCategoria.filter(function (p) { return !!p.editorial; }));
    if (saida.length < 4) {
      var todos = ((PG.catalogo && PG.catalogo.produtos) || []).concat(PG.vitrine || []);
      juntar(todos.filter(function (p) { return p.destaque || (p.editorial && p.editorial.destaque); }));
    }
    return saida;
  }

  function htmlMais(item, cat) {
    var lista = maisProdutos(item, cat);
    if (!lista.length || !C().cartaoFoto) return '';
    return '<section class="orcamento-mais" aria-labelledby="orc-mais-titulo">' +
      '<h2 class="orcamento-mais__titulo" id="orc-mais-titulo">' + (cat ? 'Mais produtos de ' + esc(cat.nome) : 'Mais produtos') + '</h2>' +
      '<ul class="orcamento-mais__grade">' + lista.map(function (p) {
        return '<li class="orcamento-mais__item">' + C().cartaoFoto(p, { nivel: 3 }) + '</li>';
      }).join('') + '</ul></section>';
  }

  // ---------------------------------------------------------------- ciclo da rota
  function render(main, item, query) {
    void query;
    D.body.classList.remove('com-barra-fixa');
    var cat = categoriaDoItem(item), un = item.unidade_plural || 'un.';
    var migalhas = '<nav class="migalhas produto__migalhas" aria-label="Você está em"><ol><li><a href="#/">Início</a></li>' +
      (cat ? '<li><a href="#/produtos?categoria=' + encodeURIComponent(cat.slug) + '">' + esc(cat.nome) + '</a></li>' : '<li><a href="#/produtos">Produtos</a></li>') +
      '<li><span aria-current="page">' + esc(item.nome) + '</span></li></ol></nav>';
    var preco = item.minimo_personalizado != null
      ? '<p class="orcamento-preco__linha"><span class="orcamento-preco__rotulo">A partir de</span> <strong class="orcamento-preco__valor">' +
        esc(numero(item.minimo_personalizado) + ' ' + un) + '</strong></p>' : '';
    var medida = item.medida
      ? '<p class="orcamento-preco__medida"><span class="suave">Medida principal:</span> <strong>' + esc(fmtMed(item.medida)) + '</strong></p>' : '';
    var wa = (PG.empresa && PG.empresa.whatsapp_link) || '';

    main.innerHTML =
      '<div class="container produto produto--orcamento">' +
      '<div class="produto__topo">' + migalhas +
      '<div class="produto__topo-galeria">' + htmlGaleria(item) + '</div>' +
      '<div class="produto__ficha">' +
      '<h1 class="produto__titulo">' + esc(item.nome) + '</h1>' +
      '<p class="orcamento-selo"><span class="selo selo--neutro">Sob orçamento</span></p>' +
      '<div class="orcamento-preco">' + preco + medida + '</div>' +
      '<p class="produto__resumo-texto">' + esc(item.resumo || '') + '</p>' +
      htmlCaracteristicas(item) +
      '<div class="produto__cta orcamento-acoes">' +
      '<a class="botao botao--primario botao--bloco" href="#/orcamento?de=' + encodeURIComponent(item.slug) + '">Pedir orçamento deste produto</a>' +
      (wa ? '<a class="botao botao--secundario botao--bloco" href="' + esc(wa) + '" target="_blank" rel="noopener">' + ic('whatsapp') + 'Falar no WhatsApp<span class="visualmente-oculto"> (abre em nova aba)</span></a>' : '') +
      '</div>' +
      '<p class="orcamento-nota pequeno suave">Respondemos em até 1 dia útil com preço, prazo e prova digital.</p>' +
      '</div></div>' +
      htmlComoFunciona() + htmlEspecificacoes(item) + htmlMais(item, cat) +
      '</div>';

    ligarGaleria(main.querySelector('[data-galeria-orcamento]'));
    return { titulo: item.seo_titulo || item.nome, descricao: item.seo_descricao || item.resumo || '' };
  }

  PG.ProdutoOrcamento = { achar: achar, render: render };
})();
