/* Admin do catálogo, tela "Loja" (#/admin/loja): categorias, página inicial (Mais pedidos e banner), prazos gerais e aviso de frete.
   Vale na hora ao salvar (não há rascunho da loja). Só o perfil Dono salva; a Equipe vê tudo, sem editar.
   Usa só PG.Admin (js/admin-dados.js) e PG.AdminUI (js/telas/admin-comum.js). Estilos em css/admin-loja.css. */
(function () {
  'use strict';
  var U = function () { return PG.AdminUI; };
  var A = function () { return PG.Admin; };
  var esc = function (s) { return U().esc(s); };
  var D = document;

  var EXPLICA_EQUIPE = 'Estas configurações valem na loja assim que são salvas, para todos os clientes. Por isso só o perfil Dono salva. Você pode consultar tudo aqui; para mudar, peça ao Dono ou troque o perfil no alto da página.';
  var TEXTO_FRETE = 'Frete: configurado pela equipe técnica nesta versão.';

  function plural(n, um, varios) { return n + ' ' + (n === 1 ? um : varios); }
  function copia(o) { return JSON.parse(JSON.stringify(o)); }
  function hora() { var d = new Date(); return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); }
  function srcFoto(nome) { return nome ? PG.foto(nome, 480) : ''; }

  function renderLoja(main) {
    U().entrarModo();
    if (!A().perfil()) return U().telaPerfil(main);
    var dono = U().pode('loja');
    var base = A().loja();
    var cfg = {
      categorias: base.categorias.map(function (c) { return { slug: c.slug, nome: c.nome, resumo: c.resumo || '', foto: c.foto || '', visivel: c.visivel !== false, produtos: c.produtos || 0 }; }),
      destaques: base.destaques.slice(),
      banner: { foto: base.banner.foto || '', titulo: base.banner.titulo || '' },
      feriados: base.feriados.map(function (f) { return { data: f.data, nome: f.nome, tipo: f.tipo }; }),
      corte: copia(base.corte)
    };
    var limite = base.limite_destaques || 8;
    var filas = base.filas;
    var sujo = false;

    var raiz = U().h('<div class="container admin-corpo">' +
      '<div class="admin-topo"><h1>Loja</h1></div>' +
      '<p class="admin-intro">Organize as categorias, a página inicial e os prazos gerais. Ao salvar, as mudanças valem na loja na mesma hora.</p>' +
      (dono ? '' : PG.Componentes.alerta('info', 'Perfil Equipe: só consulta', esc(EXPLICA_EQUIPE))) +
      '<div data-resumo></div>' +
      '<form class="loja-form" data-form novalidate>' +
      ' <fieldset class="loja-tudo"' + (dono ? '' : ' disabled') + '>' +
      '  <legend class="visualmente-oculto">Configurações da loja</legend>' +

      '  <section class="admin-cartao loja-secao" aria-labelledby="loja-cats"><h2 class="admin-passo__titulo" id="loja-cats">Categorias</h2>' +
      '   <p class="admin-intro">Nome, resumo e foto aparecem no menu e na página inicial. A ordem abaixo é a ordem do menu. Uma categoria com produtos pode ser ocultada, mas não excluída.</p>' +
      '   <ol class="loja-lista" data-categorias></ol></section>' +

      '  <section class="admin-cartao loja-secao" aria-labelledby="loja-home"><h2 class="admin-passo__titulo" id="loja-home">Página inicial</h2>' +
      '   <h3 class="admin-subtitulo" id="loja-mp">Mais pedidos</h3>' +
      '   <p class="admin-intro">Escolha até ' + limite + ' produtos e ponha na ordem em que aparecem. Só entram produtos publicados.</p>' +
      '   <p class="loja-contagem" data-contagem role="status"></p>' +
      '   <ol class="loja-lista loja-lista--compacta" data-destaques aria-labelledby="loja-mp"></ol>' +
      '   <div class="loja-adicionar" data-adicionar></div>' +
      '   <h3 class="admin-subtitulo" id="loja-bn">Banner principal</h3>' +
      '   <p class="admin-intro">Título e foto do primeiro destaque da página inicial.</p>' +
      '   <div class="loja-banner" data-banner></div></section>' +

      '  <section class="admin-cartao loja-secao" aria-labelledby="loja-prazos"><h2 class="admin-passo__titulo" id="loja-prazos">Prazos gerais</h2>' +
      '   <p class="admin-intro">Valem para a data de entrega que a loja mostra ao cliente.</p>' +
      '   <h3 class="admin-subtitulo">Horário de corte do dia útil</h3>' +
      '   <p class="admin-intro">Arte aprovada até este horário começa a produzir no mesmo dia útil. Depois, começa no dia útil seguinte.</p>' +
      '   <div class="loja-cortes" data-cortes></div>' +
      '   <h3 class="admin-subtitulo" id="loja-fer">Feriados e recessos</h3>' +
      '   <p class="admin-intro">Nestes dias a produção não conta como dia útil.</p>' +
      '   <ul class="loja-lista loja-lista--compacta" data-feriados aria-labelledby="loja-fer"></ul>' +
      '   <p><button type="button" class="botao botao--secundario" data-add-feriado>' + U().icone('mais') + ' Adicionar feriado</button></p></section>' +

      '  <section class="admin-cartao loja-secao" aria-labelledby="loja-frete"><h2 class="admin-passo__titulo" id="loja-frete">Frete</h2>' +
      '   <p class="loja-frete">' + esc(TEXTO_FRETE) + '</p></section>' +
      ' </fieldset>' +

      ' <div class="loja-barra' + (dono ? '' : ' loja-barra--leitura') + '">' +
      '  <button type="submit" class="botao botao--primario" data-salvar' + (dono ? '' : ' disabled aria-describedby="loja-estado"') + '>Salvar configurações da loja</button>' +
      '  <p class="loja-barra__estado" id="loja-estado" role="status" data-estado>' + (dono ? 'Nenhuma alteração.' : 'Só o perfil Dono salva. O motivo está no aviso no topo da página.') + '</p>' +
      ' </div>' +
      '</form></div>');
    main.appendChild(U().barra('loja'));
    main.appendChild(raiz);

    var form = raiz.querySelector('[data-form]'), resumo = raiz.querySelector('[data-resumo]'), estadoEl = raiz.querySelector('[data-estado]');
    var elCats = raiz.querySelector('[data-categorias]'), elDest = raiz.querySelector('[data-destaques]'), elAdd = raiz.querySelector('[data-adicionar]');
    var elBanner = raiz.querySelector('[data-banner]'), elCortes = raiz.querySelector('[data-cortes]'), elFer = raiz.querySelector('[data-feriados]');
    var elContagem = raiz.querySelector('[data-contagem]');

    function marcarSujo() {
      if (!dono) return;
      sujo = true;
      estadoEl.textContent = 'Há alterações não salvas.';
      estadoEl.classList.add('loja-barra__estado--pendente');
    }
    function foco(sel) { if (!sel) return; var el = raiz.querySelector(sel); if (el) el.focus(); }
    // depois de mover um item, o foco acompanha o item: no mesmo botão, ou no oposto quando o item chegou à ponta da lista
    function focarMover(grupo, usado, oposto, j) {
      var el = raiz.querySelector('[data-' + grupo + '-' + usado + '="' + j + '"]');
      if (!el || el.disabled) el = raiz.querySelector('[data-' + grupo + '-' + oposto + '="' + j + '"]');
      if (el) el.focus();
    }

    // produtos que podem ir para o "Mais pedidos": os publicados e não arquivados
    var prods = {};
    A().listar().forEach(function (l) { prods[l.slug] = l; });
    function elegivel(l) { return l.status === 'publicado' || l.status === 'alterado'; }

    // ------------------------------------------------ categorias
    function desenharCategorias(focoSel) {
      elCats.innerHTML = cfg.categorias.map(function (c, i) {
        var n = i + 1, id = 'cat-' + i, nome = c.nome || c.slug;
        return '<li class="loja-item" data-i="' + i + '">' +
          '<div class="loja-item__cab"><h3 class="loja-item__titulo"><span data-titulo-cat>' + esc(n + '. ' + nome) + '</span></h3>' +
          ' <span class="loja-item__selos">' + (c.produtos ? '<span class="selo selo--neutro">' + plural(c.produtos, 'produto', 'produtos') + '</span>' : '') +
          (c.visivel ? '' : ' <span class="selo selo--aviso">Oculta</span>') + '</span>' +
          ' <div class="loja-item__ordem">' +
          '  <button type="button" class="botao botao--secundario botao--compacto" data-cat-subir="' + i + '"' + (i === 0 ? ' disabled' : '') + '>Subir<span class="visualmente-oculto"> ' + esc(nome) + ' no menu</span></button>' +
          '  <button type="button" class="botao botao--secundario botao--compacto" data-cat-descer="' + i + '"' + (i === cfg.categorias.length - 1 ? ' disabled' : '') + '>Descer<span class="visualmente-oculto"> ' + esc(nome) + ' no menu</span></button>' +
          ' </div></div>' +
          '<div class="loja-item__corpo">' +
          ' <div class="loja-foto"><span class="loja-foto__quadro">' + (c.foto ? '<img src="' + esc(srcFoto(c.foto)) + '" alt="" width="96" height="96">' : '<span class="loja-foto__vazio">Sem foto</span>') + '</span>' +
          '  <div><p class="loja-foto__nome" id="' + id + '-fnome">Foto: ' + esc(c.foto || 'nenhuma') + '</p>' +
          '  <button type="button" class="botao botao--secundario botao--compacto" data-cat-foto="' + i + '" aria-describedby="' + id + '-fnome">Trocar foto<span class="visualmente-oculto"> de ' + esc(nome) + '</span></button></div></div>' +
          ' <div class="loja-item__campos">' +
          '  <div class="campo"><label class="campo__rotulo" for="' + id + '-nome">Nome</label><input class="entrada" type="text" id="' + id + '-nome" data-cat-nome="' + i + '" value="' + esc(c.nome) + '" maxlength="40" autocomplete="off"></div>' +
          '  <div class="campo"><label class="campo__rotulo" for="' + id + '-resumo">Resumo</label><textarea class="entrada" id="' + id + '-resumo" data-cat-resumo="' + i + '" rows="2" maxlength="160">' + esc(c.resumo) + '</textarea></div>' +
          '  <label class="escolha"><input type="checkbox" data-cat-visivel="' + i + '"' + (c.visivel ? ' checked' : '') + '><span class="escolha__texto">Visível no menu e nos filtros da loja</span></label>' +
          (c.produtos ? '  <p class="campo__ajuda">Tem ' + plural(c.produtos, 'produto', 'produtos') + ': pode ser ocultada, mas não excluída.</p>' : '') +
          ' </div></div></li>';
      }).join('');
      foco(focoSel);
    }
    elCats.addEventListener('click', function (ev) {
      var b, i;
      if ((b = ev.target.closest('[data-cat-subir]')) || (b = ev.target.closest('[data-cat-descer]'))) {
        var sobe = b.hasAttribute('data-cat-subir');
        i = Number(b.getAttribute(sobe ? 'data-cat-subir' : 'data-cat-descer'));
        var j = sobe ? i - 1 : i + 1;
        if (j < 0 || j >= cfg.categorias.length) return;
        var t = cfg.categorias[i]; cfg.categorias[i] = cfg.categorias[j]; cfg.categorias[j] = t;
        marcarSujo();
        desenharCategorias();
        focarMover('cat', sobe ? 'subir' : 'descer', sobe ? 'descer' : 'subir', j);
        U().anunciar(cfg.categorias[j].nome + ' agora é a categoria ' + (j + 1) + ' do menu.');
        return;
      }
      if ((b = ev.target.closest('[data-cat-foto]'))) {
        i = Number(b.getAttribute('data-cat-foto'));
        U().escolherFoto({ titulo: 'Foto da categoria ' + cfg.categorias[i].nome, aoEscolher: function (arq) {
          cfg.categorias[i].foto = arq; marcarSujo(); desenharCategorias('[data-cat-foto="' + i + '"]');
        } });
      }
    });
    elCats.addEventListener('input', function (ev) {
      var el = ev.target, i;
      if (el.hasAttribute('data-cat-nome')) {
        i = Number(el.getAttribute('data-cat-nome')); cfg.categorias[i].nome = el.value; marcarSujo();
        var t = el.closest('.loja-item').querySelector('[data-titulo-cat]'); if (t) t.textContent = (i + 1) + '. ' + (el.value.trim() || cfg.categorias[i].slug);
        U().campoSemErro(el);
      } else if (el.hasAttribute('data-cat-resumo')) { i = Number(el.getAttribute('data-cat-resumo')); cfg.categorias[i].resumo = el.value; marcarSujo(); }
    });
    elCats.addEventListener('change', function (ev) {
      var el = ev.target;
      if (el.hasAttribute('data-cat-visivel')) {
        var i = Number(el.getAttribute('data-cat-visivel'));
        cfg.categorias[i].visivel = el.checked; marcarSujo(); desenharCategorias('[data-cat-visivel="' + i + '"]');
        U().anunciar(cfg.categorias[i].nome + (el.checked ? ' visível na loja.' : ' oculta da loja.'));
      }
    });

    // ------------------------------------------------ mais pedidos
    function desenharDestaques(focoSel) {
      elDest.innerHTML = cfg.destaques.map(function (slug, i) {
        var l = prods[slug], nome = l ? l.nome : slug, ok = l && elegivel(l);
        var foto = l && l.foto ? '<img src="' + esc(srcFoto(l.foto)) + '" alt="" width="48" height="48">' : '';
        return '<li class="loja-item loja-item--linha" data-i="' + i + '">' +
          '<span class="loja-miniatura">' + foto + '</span>' +
          '<span class="loja-item__nome"><strong>' + (i + 1) + '. ' + esc(nome) + '</strong>' +
          (ok ? '' : ' <span class="selo selo--aviso">Não está publicado: remova para salvar</span>') + '</span>' +
          '<span class="loja-item__ordem">' +
          '<button type="button" class="botao botao--secundario botao--compacto" data-ds-subir="' + i + '"' + (i === 0 ? ' disabled' : '') + '>Subir<span class="visualmente-oculto"> ' + esc(nome) + '</span></button>' +
          '<button type="button" class="botao botao--secundario botao--compacto" data-ds-descer="' + i + '"' + (i === cfg.destaques.length - 1 ? ' disabled' : '') + '>Descer<span class="visualmente-oculto"> ' + esc(nome) + '</span></button>' +
          '<button type="button" class="botao botao--texto" data-ds-remover="' + i + '">Remover<span class="visualmente-oculto"> ' + esc(nome) + ' do Mais pedidos</span></button>' +
          '</span></li>';
      }).join('');
      if (!cfg.destaques.length) elDest.innerHTML = '<li class="loja-vazio">Nenhum produto escolhido. A seção "Mais pedidos" some da página inicial.</li>';
      elContagem.textContent = cfg.destaques.length + ' de ' + limite + ' produtos escolhidos.';
      var cheio = cfg.destaques.length >= limite;
      var livres = Object.keys(prods).map(function (s) { return prods[s]; }).filter(function (l) { return elegivel(l) && cfg.destaques.indexOf(l.slug) < 0; });
      elAdd.innerHTML = '<div class="campo"><label class="campo__rotulo" for="ds-add">Adicionar produto</label>' +
        '<select class="entrada" id="ds-add"' + (cheio || !livres.length ? ' disabled' : '') + ' aria-describedby="ds-add-aj"><option value="">Escolha um produto</option>' +
        livres.map(function (l) { return '<option value="' + esc(l.slug) + '">' + esc(l.nome) + '</option>'; }).join('') + '</select>' +
        '<p class="campo__ajuda" id="ds-add-aj">' + (cheio ? 'A lista está cheia. Remova um produto para adicionar outro.' : livres.length ? 'O produto entra no fim da lista.' : 'Todos os produtos publicados já estão na lista.') + '</p></div>' +
        '<button type="button" class="botao botao--secundario" data-ds-adicionar' + (cheio || !livres.length ? ' disabled' : '') + '>Adicionar à lista</button>';
      foco(focoSel);
    }
    elDest.addEventListener('click', function (ev) {
      var b, i, j, t;
      if ((b = ev.target.closest('[data-ds-subir]')) || (b = ev.target.closest('[data-ds-descer]'))) {
        var sobe = b.hasAttribute('data-ds-subir');
        i = Number(b.getAttribute(sobe ? 'data-ds-subir' : 'data-ds-descer')); j = sobe ? i - 1 : i + 1;
        if (j < 0 || j >= cfg.destaques.length) return;
        t = cfg.destaques[i]; cfg.destaques[i] = cfg.destaques[j]; cfg.destaques[j] = t;
        marcarSujo();
        desenharDestaques();
        focarMover('ds', sobe ? 'subir' : 'descer', sobe ? 'descer' : 'subir', j);
        var p = prods[cfg.destaques[j]];
        U().anunciar((p ? p.nome : cfg.destaques[j]) + ' agora é o número ' + (j + 1) + ' do Mais pedidos.');
        return;
      }
      if ((b = ev.target.closest('[data-ds-remover]'))) {
        i = Number(b.getAttribute('data-ds-remover'));
        var removido = prods[cfg.destaques[i]] ? prods[cfg.destaques[i]].nome : cfg.destaques[i];
        cfg.destaques.splice(i, 1); marcarSujo();
        desenharDestaques(cfg.destaques.length ? '[data-ds-remover="' + Math.min(i, cfg.destaques.length - 1) + '"]' : '#ds-add');
        U().anunciar(removido + ' saiu do Mais pedidos.');
      }
    });
    elAdd.addEventListener('click', function (ev) {
      if (!ev.target.closest('[data-ds-adicionar]')) return;
      var sel = elAdd.querySelector('#ds-add');
      if (!sel.value) { U().campoComErro(sel, 'Escolha um produto para adicionar.'); sel.focus(); return; }
      if (cfg.destaques.length >= limite) return;
      cfg.destaques.push(sel.value); marcarSujo();
      var nome = prods[sel.value] ? prods[sel.value].nome : sel.value;
      desenharDestaques('#ds-add');
      U().anunciar(nome + ' entrou no Mais pedidos, na posição ' + cfg.destaques.length + '.');
    });
    elAdd.addEventListener('change', function (ev) { if (ev.target.id === 'ds-add') U().campoSemErro(ev.target); });

    // ------------------------------------------------ banner
    function desenharBanner(focoSel) {
      var b = cfg.banner;
      elBanner.innerHTML = '<div class="campo"><label class="campo__rotulo" for="bn-titulo">Título do banner</label>' +
        '<input class="entrada" type="text" id="bn-titulo" value="' + esc(b.titulo) + '" maxlength="60" autocomplete="off"></div>' +
        '<div class="loja-foto loja-foto--larga"><span class="loja-foto__quadro loja-foto__quadro--larga">' + (b.foto ? '<img src="' + esc(srcFoto(b.foto)) + '" alt="" width="240" height="105">' : '<span class="loja-foto__vazio">Sem foto</span>') + '</span>' +
        '<div><p class="loja-foto__nome" id="bn-fnome">Foto: ' + esc(b.foto || 'nenhuma') + '</p>' +
        '<button type="button" class="botao botao--secundario botao--compacto" id="bn-foto" aria-describedby="bn-fnome">Trocar foto do banner</button></div></div>';
      foco(focoSel);
    }
    elBanner.addEventListener('input', function (ev) { if (ev.target.id === 'bn-titulo') { cfg.banner.titulo = ev.target.value; marcarSujo(); U().campoSemErro(ev.target); } });
    elBanner.addEventListener('click', function (ev) {
      if (!ev.target.closest('#bn-foto')) return;
      U().escolherFoto({ titulo: 'Foto do banner principal', aoEscolher: function (arq) { cfg.banner.foto = arq; marcarSujo(); desenharBanner('#bn-foto'); } });
    });

    // ------------------------------------------------ prazos: corte e feriados
    function desenharCortes() {
      elCortes.innerHTML = filas.map(function (f) {
        return '<div class="campo"><label class="campo__rotulo" for="corte-' + esc(f.codigo) + '">Corte de ' + esc(f.nome) + '</label>' +
          '<input class="entrada entrada--curta" type="time" id="corte-' + esc(f.codigo) + '" data-corte="' + esc(f.codigo) + '" value="' + esc(cfg.corte[f.codigo] || '') + '"></div>';
      }).join('');
    }
    elCortes.addEventListener('input', function (ev) {
      var c = ev.target.getAttribute('data-corte'); if (!c) return;
      cfg.corte[c] = ev.target.value; marcarSujo(); U().campoSemErro(ev.target);
    });

    function desenharFeriados(focoSel) {
      elFer.innerHTML = cfg.feriados.map(function (f, i) {
        var n = i + 1;
        return '<li class="loja-item loja-item--feriado" data-i="' + i + '">' +
          '<div class="campo"><label class="campo__rotulo" for="fer-data-' + i + '">Data do feriado ' + n + '</label><input class="entrada entrada--data" type="date" id="fer-data-' + i + '" data-fer-data="' + i + '" value="' + esc(f.data) + '"></div>' +
          '<div class="campo"><label class="campo__rotulo" for="fer-nome-' + i + '">Nome do feriado ' + n + '</label><input class="entrada" type="text" id="fer-nome-' + i + '" data-fer-nome="' + i + '" value="' + esc(f.nome) + '" maxlength="60" autocomplete="off"></div>' +
          '<div class="loja-item__ordem"><button type="button" class="botao botao--texto" data-fer-remover="' + i + '">Remover<span class="visualmente-oculto"> feriado ' + n + (f.nome ? ': ' + esc(f.nome) : '') + '</span></button></div></li>';
      }).join('');
      if (!cfg.feriados.length) elFer.innerHTML = '<li class="loja-vazio">Nenhum feriado cadastrado.</li>';
      foco(focoSel);
    }
    elFer.addEventListener('input', function (ev) {
      var el = ev.target, i;
      if (el.hasAttribute('data-fer-data')) { i = Number(el.getAttribute('data-fer-data')); cfg.feriados[i].data = el.value; marcarSujo(); U().campoSemErro(el); }
      else if (el.hasAttribute('data-fer-nome')) { i = Number(el.getAttribute('data-fer-nome')); cfg.feriados[i].nome = el.value; marcarSujo(); U().campoSemErro(el); }
    });
    elFer.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-fer-remover]'); if (!b) return;
      var i = Number(b.getAttribute('data-fer-remover'));
      cfg.feriados.splice(i, 1); marcarSujo();
      desenharFeriados(cfg.feriados.length ? '[data-fer-remover="' + Math.min(i, cfg.feriados.length - 1) + '"]' : '[data-add-feriado]');
      U().anunciar('Feriado removido da lista.');
    });
    raiz.querySelector('[data-add-feriado]').addEventListener('click', function () {
      cfg.feriados.push({ data: '', nome: '', tipo: 'recesso_operacional' }); marcarSujo();
      desenharFeriados('#fer-data-' + (cfg.feriados.length - 1));
    });

    // ------------------------------------------------ salvar
    function limparErros() {
      raiz.querySelectorAll('[aria-invalid="true"]').forEach(function (el) { U().campoSemErro(el); });
      resumo.innerHTML = '';
    }
    function alvoDoErro(campo) {
      var m;
      if ((m = /^categorias\.(\d+)\.nome$/.exec(campo))) return 'cat-' + m[1] + '-nome';
      if ((m = /^feriados\.(\d+)\.data$/.exec(campo))) return 'fer-data-' + m[1];
      if ((m = /^feriados\.(\d+)\.nome$/.exec(campo))) return 'fer-nome-' + m[1];
      if ((m = /^corte\.(.+)$/.exec(campo))) return 'corte-' + m[1];
      if (campo === 'banner.titulo') return 'bn-titulo';
      if (campo === 'destaques') return 'ds-add';
      return '';
    }
    function mostrarErros(erros) {
      var lista = erros.map(function (e) { return { campo: e.campo, mensagem: e.mensagem, alvo: alvoDoErro(e.campo) }; });
      lista.forEach(function (e) { var el = e.alvo && D.getElementById(e.alvo); if (el) U().campoComErro(el, e.mensagem); });
      resumo.innerHTML = U().resumoErros(lista);
      var r = resumo.querySelector('[data-resumo-erros]');
      if (r) { r.scrollIntoView({ block: 'center' }); r.focus(); }
    }

    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      if (!dono) return;
      limparErros();
      var erros = [];
      cfg.categorias.forEach(function (c, i) { if (!c.nome.trim()) erros.push({ campo: 'categorias.' + i + '.nome', mensagem: 'Informe o nome da categoria ' + (i + 1) + '.' }); });
      if (!cfg.banner.titulo.trim()) erros.push({ campo: 'banner.titulo', mensagem: 'Informe o título do banner.' });
      cfg.feriados.forEach(function (f, i) {
        if (!f.data) erros.push({ campo: 'feriados.' + i + '.data', mensagem: 'Informe a data do feriado ' + (i + 1) + '.' });
        if (!f.nome.trim()) erros.push({ campo: 'feriados.' + i + '.nome', mensagem: 'Informe o nome do feriado ' + (i + 1) + '.' });
      });
      filas.forEach(function (f) { if (!cfg.corte[f.codigo]) erros.push({ campo: 'corte.' + f.codigo, mensagem: 'Informe o horário de corte de ' + f.nome + '.' }); });
      if (erros.length) { mostrarErros(erros); return; }
      var r = A().salvarLoja({
        categorias: cfg.categorias.map(function (c) { return { slug: c.slug, nome: c.nome, resumo: c.resumo, foto: c.foto, visivel: c.visivel }; }),
        destaques: cfg.destaques.slice(), banner: copia(cfg.banner), feriados: copia(cfg.feriados), corte: copia(cfg.corte)
      });
      if (!r.ok) { mostrarErros(r.erros && r.erros.length ? r.erros : [{ campo: '', mensagem: r.erro }]); return; }
      sujo = false;
      estadoEl.classList.remove('loja-barra__estado--pendente');
      estadoEl.innerHTML = 'Configurações salvas às ' + hora() + '. Já valem na loja. <button type="button" class="botao botao--texto" data-ver-loja>Ver a loja com as mudanças</button>';
      U().anunciar('Configurações da loja salvas.');
    });
    estadoEl.addEventListener('click', function (ev) { if (ev.target.closest('[data-ver-loja]')) A().irParaLoja('#/'); });

    desenharCategorias(); desenharDestaques(); desenharBanner(); desenharCortes(); desenharFeriados();
    return { titulo: 'Loja · Catálogo', descricao: 'Configure categorias, página inicial, feriados e horário de corte da loja.' };
  }

  PG.Rotas.registrar('/admin/loja', { nome: 'admin-loja', titulo: 'Loja · Catálogo', render: renderLoja });
})();
