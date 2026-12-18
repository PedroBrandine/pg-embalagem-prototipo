/* Admin do catálogo, telas "Produtos" (#/admin) e "Novo produto" (#/admin/novo).
   Usa só PG.Admin (js/admin-dados.js) e PG.AdminUI (js/telas/admin-comum.js). */
(function () {
  'use strict';
  var U = function () { return PG.AdminUI; };
  var A = function () { return PG.Admin; };
  var esc = function (s) { return U().esc(s); };
  var D = document;

  function um(v) { return Array.isArray(v) ? (v[0] == null ? '' : String(v[0])) : (v == null ? '' : String(v)); }
  function norm(t) { return String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim(); }

  // ================================================================ Produtos
  var FILTROS_VAZIOS = { q: '', categoria: '', venda: '', status: '' };
  var STATUS_OPCOES = [['', 'Todos os status'], ['publicado', 'Publicado'], ['alterado', 'Alterações não publicadas'], ['rascunho', 'Rascunho'], ['arquivado', 'Arquivado']];
  var VENDA_OPCOES = [['', 'Todas as vendas'], ['online', 'Compra online'], ['orcamento', 'Sob orçamento']];

  function lerFiltros(query) {
    return { q: um(query && query.q), categoria: um(query && query.categoria), venda: um(query && query.venda), status: um(query && query.status) };
  }
  function temFiltro(f) { return !!(f.q || f.categoria || f.venda || f.status); }
  function aplicarFiltros(linhas, f) {
    var termo = norm(f.q);
    return linhas.filter(function (l) {
      if (termo && norm(l.nome).indexOf(termo) < 0) return false;
      if (f.categoria && l.categoria !== f.categoria) return false;
      if (f.venda && l.venda !== f.venda) return false;
      if (f.status && l.status !== f.status) return false;
      return true;
    });
  }
  function opcoes(lista, atual) {
    return lista.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (o[0] === atual ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('');
  }

  function celulaFoto(l) {
    var img = '';
    if (l.foto && PG.Componentes && PG.Componentes.imagemFoto) {
      img = PG.Componentes.imagemFoto(l.foto, { sizes: '48px', largura: 48, altura: 48, alt: '', ilustracao: l.ilustracao, ilustracaoLargura: 48, ilustracaoAltura: 48 });
    } else if (l.ilustracao) {
      img = '<img class="foto foto--ilustracao" src="' + esc(l.ilustracao) + '" alt="" width="48" height="48">';
    }
    return '<span class="admin-miniatura">' + img + '</span>';
  }

  function linhaHtml(l, nomesCat, perfil) {
    var href = '#/admin/produto/' + encodeURIComponent(l.slug);
    var acoes = '<a class="botao botao--secundario botao--compacto" href="' + href + '">Editar<span class="visualmente-oculto"> ' + esc(l.nome) + '</span></a>' +
      '<button type="button" class="botao botao--texto" data-duplicar="' + esc(l.slug) + '">Duplicar<span class="visualmente-oculto"> ' + esc(l.nome) + '</span></button>';
    if (perfil === 'dono') {
      acoes += l.status === 'arquivado'
        ? '<button type="button" class="botao botao--texto" data-desarquivar="' + esc(l.slug) + '">Desarquivar<span class="visualmente-oculto"> ' + esc(l.nome) + '</span></button>'
        : '<button type="button" class="botao botao--texto" data-arquivar="' + esc(l.slug) + '" data-nome="' + esc(l.nome) + '">Arquivar<span class="visualmente-oculto"> ' + esc(l.nome) + '</span></button>';
    }
    var quando = l.atualizado_em
      ? '<time datetime="' + esc(l.atualizado_em) + '">' + esc(U().data(l.atualizado_em)) + '</time>' + (l.atualizado_por ? '<span class="admin-tabela__por">' + esc(l.atualizado_por) + '</span>' : '')
      : '<span class="suave">Catálogo original</span>';
    return '<tr role="row" data-slug="' + esc(l.slug) + '">' +
      '<td role="cell" class="admin-tabela__foto">' + celulaFoto(l) + '</td>' +
      '<th role="rowheader" scope="row" class="admin-tabela__nome"><a href="' + href + '">' + esc(l.nome) + '</a>' + (l.em_revisao ? ' ' + U().seloRevisao() : '') + '</th>' +
      '<td role="cell" data-rotulo="Categoria">' + esc(nomesCat[l.categoria] || l.categoria) + '</td>' +
      '<td role="cell" data-rotulo="Venda">' + U().seloVenda(l.venda) + '</td>' +
      '<td role="cell" data-rotulo="Status">' + U().selo(l.status) + '</td>' +
      '<td role="cell" data-rotulo="Atualizado" class="admin-tabela__quando">' + quando + '</td>' +
      '<td role="cell" class="admin-tabela__acoes"><div class="admin-acoes">' + acoes + '</div></td>' +
      '</tr>';
  }

  function tabelaHtml(linhas, nomesCat, perfil) {
    return '<div class="admin-tabela-rolagem" role="region" aria-label="Lista de produtos" tabindex="0">' +
      '<table class="admin-tabela" role="table"><caption class="visualmente-oculto">Produtos do catálogo</caption>' +
      '<thead><tr role="row"><th role="columnheader" scope="col"><span class="visualmente-oculto">Foto</span></th>' +
      '<th role="columnheader" scope="col">Nome</th><th role="columnheader" scope="col">Categoria</th><th role="columnheader" scope="col">Venda</th>' +
      '<th role="columnheader" scope="col">Status</th><th role="columnheader" scope="col">Atualizado</th><th role="columnheader" scope="col">Ações</th></tr></thead>' +
      '<tbody role="rowgroup">' + linhas.map(function (l) { return linhaHtml(l, nomesCat, perfil); }).join('') + '</tbody></table></div>';
  }

  function resumoTexto(todas, vistas) {
    var alt = todas.filter(function (l) { return l.status === 'alterado'; }).length;
    var rasc = todas.filter(function (l) { return l.status === 'rascunho'; }).length;
    var arq = todas.filter(function (l) { return l.status === 'arquivado'; }).length;
    var base = vistas.length === todas.length ? todas.length + (todas.length === 1 ? ' produto' : ' produtos') : 'Mostrando ' + vistas.length + ' de ' + todas.length + ' produtos';
    var extra = [];
    if (alt) extra.push(alt + (alt === 1 ? ' com alterações não publicadas' : ' com alterações não publicadas'));
    if (rasc) extra.push(rasc + (rasc === 1 ? ' rascunho' : ' rascunhos'));
    if (arq) extra.push(arq + (arq === 1 ? ' arquivado' : ' arquivados'));
    return base + (extra.length ? ' · ' + extra.join(' · ') : '');
  }

  function renderLista(main, params, query) {
    U().entrarModo();
    if (!A().perfil()) return U().telaPerfil(main);
    var filtros = lerFiltros(query);
    var raiz = U().h('<div class="container admin-corpo">' +
      '<div class="admin-topo"><h1>Produtos</h1><a class="botao botao--primario" href="#/admin/novo">Novo produto</a></div>' +
      '<p class="admin-resumo" data-resumo role="status"></p>' +
      '<div data-aviso></div>' +
      '<form class="admin-filtros" role="search" aria-label="Filtrar produtos" data-filtros novalidate>' +
      ' <div class="campo"><label class="campo__rotulo" for="f-q">Buscar por nome</label><input class="entrada" type="search" id="f-q" name="q" autocomplete="off"></div>' +
      ' <div class="campo"><label class="campo__rotulo" for="f-categoria">Categoria</label><select class="entrada" id="f-categoria" name="categoria"></select></div>' +
      ' <div class="campo"><label class="campo__rotulo" for="f-venda">Venda</label><select class="entrada" id="f-venda" name="venda"></select></div>' +
      ' <div class="campo"><label class="campo__rotulo" for="f-status">Status</label><select class="entrada" id="f-status" name="status"></select></div>' +
      ' <div class="admin-filtros__limpar"><button type="button" class="botao botao--texto" data-limpar hidden>Limpar filtros</button></div>' +
      '</form>' +
      '<div data-area></div></div>');
    main.appendChild(U().barra('produtos'));
    main.appendChild(raiz);

    var form = raiz.querySelector('[data-filtros]'), area = raiz.querySelector('[data-area]'), resumo = raiz.querySelector('[data-resumo]');
    var aviso = raiz.querySelector('[data-aviso]'), limpar = raiz.querySelector('[data-limpar]');
    var campoQ = form.elements.q, selCat = form.elements.categoria, selVenda = form.elements.venda, selStatus = form.elements.status;
    var cats = A().loja().categorias, nomesCat = {};
    cats.forEach(function (c) { nomesCat[c.slug] = c.nome; });
    selCat.innerHTML = opcoes([['', 'Todas as categorias']].concat(cats.map(function (c) { return [c.slug, c.nome + (c.visivel === false ? ' (oculta)' : '')]; })), filtros.categoria);
    selVenda.innerHTML = opcoes(VENDA_OPCOES, filtros.venda);
    selStatus.innerHTML = opcoes(STATUS_OPCOES, filtros.status);
    campoQ.value = filtros.q;

    var ativo = true;
    function desenhar(f, anunciarResultado) {
      var todas = A().listar(), vistas = aplicarFiltros(todas, f), perfil = A().perfil();
      resumo.textContent = resumoTexto(todas, vistas);
      limpar.hidden = !temFiltro(f);
      if (!vistas.length) {
        area.innerHTML = '<div class="vazio vazio--pequeno"><h2 class="vazio__titulo">Nenhum produto com esses filtros.</h2>' +
          '<button type="button" class="botao botao--secundario" data-limpar-vazio>Limpar filtros</button></div>';
      } else {
        area.innerHTML = tabelaHtml(vistas, nomesCat, perfil);
      }
    }
    function filtrosDoForm() { return { q: campoQ.value.trim(), categoria: selCat.value, venda: selVenda.value, status: selStatus.value }; }
    function irPara(f) { PG.Rotas.ir(PG.Rotas.montar('/admin', f), { substituir: true }); }
    function limparTudo() { irPara(FILTROS_VAZIOS); campoQ.focus(); }

    form.addEventListener('submit', function (ev) { ev.preventDefault(); });
    var timer = null;
    campoQ.addEventListener('input', function () { clearTimeout(timer); timer = setTimeout(function () { irPara(filtrosDoForm()); }, 200); });
    [selCat, selVenda, selStatus].forEach(function (s) { s.addEventListener('change', function () { irPara(filtrosDoForm()); }); });
    limpar.addEventListener('click', limparTudo);

    raiz.addEventListener('click', function (ev) {
      var b;
      if (ev.target.closest('[data-limpar-vazio]')) { limparTudo(); return; }
      if ((b = ev.target.closest('[data-duplicar]'))) {
        var origem = A().obter(b.getAttribute('data-duplicar')), novoSlug = A().duplicar(b.getAttribute('data-duplicar'));
        if (!novoSlug) { aviso.innerHTML = PG.Componentes.alerta('erro', 'Não foi possível duplicar', 'Confira o espaço do navegador e tente de novo.'); return; }
        var cp = A().obter(novoSlug);
        desenhar(lerFiltros(PG.Rotas.atual() && PG.Rotas.atual().query));
        aviso.innerHTML = PG.Componentes.alerta('sucesso', 'Cópia criada como rascunho',
          esc(cp.rascunho.nome) + ' ainda não aparece na loja. ' + (cp.rascunho.compra === 'online' ? 'A cópia traz toda a estrutura de ' + esc(origem.rascunho.nome) + ': troque nomes, opções e preços e publique.' : 'Edite e publique quando estiver pronta.'),
          '<a class="botao botao--secundario botao--compacto" href="#/admin/produto/' + encodeURIComponent(novoSlug) + '">Abrir a cópia para editar</a>');
        U().anunciar('Cópia criada como rascunho: ' + cp.rascunho.nome + '.');
        return;
      }
      if ((b = ev.target.closest('[data-arquivar]'))) {
        var slug = b.getAttribute('data-arquivar'), nome = b.getAttribute('data-nome');
        U().confirmar({ titulo: 'Arquivar este produto?', texto: '“' + nome + '” some da loja. Pedidos antigos continuam mostrando o nome. Você pode desarquivar quando quiser.', rotulo: 'Arquivar' }).then(function (sim) {
          if (!sim || !ativo) return;
          var r = A().arquivar(slug);
          if (!r.ok) { aviso.innerHTML = PG.Componentes.alerta('erro', 'Não foi possível arquivar', esc(r.erro)); return; }
          aviso.innerHTML = '';
          desenhar(lerFiltros(PG.Rotas.atual() && PG.Rotas.atual().query));
          U().anunciar('Produto arquivado: ' + nome + '.');
        });
        return;
      }
      if ((b = ev.target.closest('[data-desarquivar]'))) {
        var r2 = A().desarquivar(b.getAttribute('data-desarquivar'));
        if (!r2.ok) { aviso.innerHTML = PG.Componentes.alerta('erro', 'Não foi possível desarquivar', esc(r2.erro)); return; }
        aviso.innerHTML = '';
        desenhar(lerFiltros(PG.Rotas.atual() && PG.Rotas.atual().query));
        U().anunciar('Produto desarquivado.');
      }
    });

    desenhar(filtros);
    renderLista.atualizar = function (q) {
      var f = lerFiltros(q);
      if (D.activeElement !== campoQ) campoQ.value = f.q;
      selCat.value = f.categoria; selVenda.value = f.venda; selStatus.value = f.status;
      desenhar(f);
    };
    if (PG.App && PG.App.aoSairDaRota) PG.App.aoSairDaRota(function () { ativo = false; clearTimeout(timer); renderLista.atualizar = null; });
    return { titulo: 'Produtos · Catálogo', descricao: 'Lista dos produtos do catálogo: filtre, edite, duplique e arquive.' };
  }

  // sem lista ativa (por exemplo, logo depois de escolher o perfil) a mesma rota se desenha por inteiro
  function redesenhar(p, q) {
    var main = D.getElementById('conteudo');
    main.innerHTML = '';
    var meta = renderLista(main, p, q);
    var h1 = main.querySelector('h1');
    if (h1) { h1.setAttribute('tabindex', '-1'); h1.focus({ preventScroll: true }); }
    if (meta && meta.titulo) D.title = meta.titulo + ' | PG Embalagem';
  }

  PG.Rotas.registrar('/admin', {
    nome: 'admin', titulo: 'Produtos · Catálogo', manterAoMudarQuery: true,
    render: renderLista,
    atualizar: function (p, q) { if (renderLista.atualizar) renderLista.atualizar(q); else redesenhar(p, q); }
  });

  // ================================================================ Novo produto (só a vitrine)
  function renderNovo(main) {
    U().entrarModo();
    if (!A().perfil()) return U().telaPerfil(main);
    var cats = A().loja().categorias;
    var raiz = U().h('<div class="container admin-corpo">' +
      '<nav class="migalhas" aria-label="Você está em"><ol><li><a href="#/admin">Produtos</a></li><li><span aria-current="page">Novo produto</span></li></ol></nav>' +
      '<h1>Novo produto</h1>' +
      '<p class="admin-intro">O produto nasce sob orçamento, só com a vitrine. Depois, no editor, dá para completar os textos e ligar a compra online. Ele só aparece na loja quando for publicado.</p>' +
      '<div data-resumo></div>' +
      '<form class="admin-formulario" data-form novalidate>' +
      ' <div class="campo"><label class="campo__rotulo" for="n-nome">Nome do produto</label><input class="entrada" type="text" id="n-nome" name="nome" autocomplete="off" aria-required="true" maxlength="80"></div>' +
      ' <div class="campo"><label class="campo__rotulo" for="n-categoria">Categoria</label><select class="entrada" id="n-categoria" name="categoria" aria-required="true"><option value="">Escolha a categoria</option>' +
        cats.map(function (c) { return '<option value="' + esc(c.slug) + '">' + esc(c.nome) + (c.visivel === false ? ' (oculta)' : '') + '</option>'; }).join('') + '</select></div>' +
      ' <div class="campo"><label class="campo__rotulo" for="n-resumo">Resumo</label><textarea class="entrada" id="n-resumo" name="resumo" rows="3" maxlength="160" aria-required="true" aria-describedby="n-resumo-aj"></textarea>' +
      '  <p class="campo__ajuda" id="n-resumo-aj"><span data-contador>0</span> de 160 caracteres. Aparece nos cartões e na busca.</p></div>' +
      ' <div class="campo"><label class="campo__rotulo" for="n-medida">Medida</label><input class="entrada" type="text" id="n-medida" name="medida" autocomplete="off" aria-required="true" aria-describedby="n-medida-aj" maxlength="60">' +
      '  <p class="campo__ajuda" id="n-medida-aj">Exemplo: 12 × 12 × 4 cm ou A5 (14,8 × 21 cm).</p></div>' +
      ' <div class="campo"><label class="campo__rotulo" for="n-minimo">Quantidade mínima para orçamento</label><input class="entrada entrada--curta" type="number" id="n-minimo" name="minimo" inputmode="numeric" min="1" step="1" aria-required="true"></div>' +
      ' <fieldset class="admin-fieldset"><legend class="campo__rotulo">Foto de capa</legend>' +
      '  <div class="admin-foto-escolhida" data-foto-area><p class="campo__ajuda" data-foto-vazio>Nenhuma foto escolhida.</p>' +
      '   <div class="admin-foto-escolhida__previa" data-foto-previa hidden><img alt="" width="96" height="96" data-foto-img><p class="pequeno" data-foto-nome></p></div></div>' +
      '  <div class="campo"><button type="button" class="botao botao--secundario" id="n-foto" data-escolher-foto>Escolher da biblioteca</button></div>' +
      '  <div class="campo"><label class="campo__rotulo" for="n-alt">Texto alternativo da foto</label><input class="entrada" type="text" id="n-alt" name="alt" autocomplete="off" aria-required="true" aria-describedby="n-alt-aj" maxlength="140">' +
      '   <p class="campo__ajuda" id="n-alt-aj">Descreva o que aparece na foto, para quem não enxerga a imagem. Exemplo: “Caixa de papelão kraft aberta, com doces dentro”.</p></div>' +
      ' </fieldset>' +
      ' <div class="admin-acoes-form"><button type="submit" class="botao botao--primario">Criar produto</button><a class="botao botao--secundario" href="#/admin">Cancelar</a></div>' +
      '</form></div>');
    main.appendChild(U().barra('produtos'));
    main.appendChild(raiz);

    var form = raiz.querySelector('[data-form]'), resumo = raiz.querySelector('[data-resumo]');
    var foto = '', bloqueado = false;
    var campos = { nome: form.elements.nome, categoria: form.elements.categoria, resumo: form.elements.resumo, medida: form.elements.medida, minimo: form.elements.minimo, alt: form.elements.alt, foto: form.querySelector('#n-foto') };
    var cont = form.querySelector('[data-contador]');
    campos.resumo.addEventListener('input', function () { cont.textContent = campos.resumo.value.length; });
    Object.keys(campos).forEach(function (k) {
      campos[k].addEventListener('input', function () { U().campoSemErro(campos[k]); });
      campos[k].addEventListener('change', function () { U().campoSemErro(campos[k]); });
    });

    form.querySelector('[data-escolher-foto]').addEventListener('click', function () {
      U().escolherFoto({ titulo: 'Escolher foto de capa', aoEscolher: function (arquivo) {
        foto = arquivo;
        form.querySelector('[data-foto-vazio]').hidden = true;
        var prev = form.querySelector('[data-foto-previa]'); prev.hidden = false;
        form.querySelector('[data-foto-img]').src = PG.foto(arquivo, 480);
        form.querySelector('[data-foto-nome]').textContent = arquivo;
        U().campoSemErro(campos.foto);
        campos.foto.textContent = 'Trocar foto';
        campos.foto.focus();
      } });
    });

    var ROTULOS = { nome: 'o nome do produto', categoria: 'a categoria', resumo: 'o resumo', medida: 'a medida', minimo: 'a quantidade mínima (um número de 1 em diante)', alt: 'o texto alternativo da foto' };
    function erroDeCampo(chave, msg) { return { campo: chave, mensagem: msg, alvo: campos[chave].id }; }

    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      if (bloqueado) return;
      var erros = [];
      ['nome', 'categoria', 'resumo', 'medida'].forEach(function (k) { if (!campos[k].value.trim()) erros.push(erroDeCampo(k, 'Informe ' + ROTULOS[k] + '.')); });
      var minimo = Number(campos.minimo.value);
      if (!campos.minimo.value.trim() || !isFinite(minimo) || minimo < 1 || Math.floor(minimo) !== minimo) erros.push(erroDeCampo('minimo', 'Informe ' + ROTULOS.minimo + '.'));
      if (!foto) erros.push(erroDeCampo('foto', 'Escolha uma foto da biblioteca.'));
      if (!campos.alt.value.trim()) erros.push(erroDeCampo('alt', 'Escreva ' + ROTULOS.alt + '.'));
      mostrarErros(erros);
      if (erros.length) return;
      var r = A().novo({
        nome: campos.nome.value, categoria: campos.categoria.value, resumo: campos.resumo.value, medida: campos.medida.value, minimo: minimo,
        fotos: [{ arquivo: foto, alt: campos.alt.value.trim() }]
      });
      if (!r.ok) {
        var es = (r.erros || []).map(function (e) { return erroDeCampo(e.campo === 'fotos' ? 'foto' : e.campo, e.mensagem); }).filter(function (e) { return campos[e.campo]; });
        if (!es.length) es = [{ mensagem: r.erro }];
        mostrarErros(es);
        return;
      }
      bloqueado = true;
      U().anunciar('Produto criado como rascunho.');
      PG.Rotas.ir('#/admin/produto/' + encodeURIComponent(r.slug));
    });

    function mostrarErros(erros) {
      Object.keys(campos).forEach(function (k) { U().campoSemErro(campos[k]); });
      erros.forEach(function (e) { if (e.campo && campos[e.campo]) U().campoComErro(campos[e.campo], e.mensagem); });
      resumo.innerHTML = U().resumoErros(erros);
      var r = resumo.querySelector('[data-resumo-erros]');
      if (r) { r.scrollIntoView({ block: 'center' }); r.focus(); }
    }
    return { titulo: 'Novo produto · Catálogo', descricao: 'Cadastre um produto novo só com a vitrine; ele nasce como rascunho sob orçamento.' };
  }

  PG.Rotas.registrar('/admin/novo', { nome: 'admin-novo', titulo: 'Novo produto · Catálogo', render: renderNovo });
})();
