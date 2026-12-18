/* Tela do catálogo (#/produtos): página da categoria, filtros, busca com sinônimos, ordenação e URL sem mover o foco. */
(function () {
  'use strict';

  var D = document;
  var C = function () { return PG.Componentes; };
  var U = function () { return PG.App.Util; };
  var esc = function (s) { return C().esc(s); };
  var ic = function (n) { return C().icone(n); };
  var on = function (e, ev, fn) { e.addEventListener(ev, fn); };
  var ga = function (e, a) { return e.getAttribute(a); };
  var qs = function (r, s) { return r.querySelector(s); };
  var qa = function (r, s) { return r.querySelectorAll(s); };
  var btn = function (classe, attrs, texto) {
    return '<button type="button" class="' + classe + '" ' + attrs + '>' + texto + '</button>';
  };
  var botao = function (mod, attrs, texto) { return btn('botao botao--' + mod, attrs, texto); };

  var TITULO_GERAL = 'Todos os produtos';
  var DESCRICAO_GERAL = 'Embalagens, rótulos, etiquetas, tags, impressos e papelaria personalizados de papel, com a sua marca. Compre online ou peça um orçamento.';
  var INTRODUCAO = 'Fazemos todo tipo de embalagem personalizada de papel. Compre online com preço na hora ou peça um orçamento.';
  var TEXTO_LIMPAR = 'Limpar filtros';
  var PALAVRAS_VAZIAS = ['para', 'de', 'da', 'do', 'das', 'dos', 'com', 'e', 'a', 'o', 'as', 'os', 'em', 'no', 'na', 'um', 'uma', 'por'];
  var PALAVRAS_GERAIS = 'embalagem embalagens personalizada personalizado';
  var GRUPOS = [
    ['categoria', 'Categoria'],
    ['uso', 'Segmento'],
    ['compra', 'Compra']
  ];
  var ORDENS = [['pedidos', 'Mais pedidos'], ['nome', 'Nome (A–Z)']];
  var ORDEM_RELEVANCIA = ['relevancia', 'Mais relevantes'];

  var itensCache, sinCache, raiz, drawer, ultimaAssinatura, ultimoTopo;
  var est = { categoria: [], uso: [], compra: [], q: '', ordem: '' };
  var el = function (chave) { return qs(raiz, '[data-' + chave + ']'); };

  // Opções de cada grupo de filtro: [{ codigo, nome }]
  function opcoesDe(grupo) {
    if (grupo === 'categoria') {
      return (PG.categorias || []).map(function (c) { return { codigo: c.slug, nome: c.nome }; });
    }
    return PG[grupo === 'uso' ? 'usos' : 'compras'] || [];
  }

  function singularizar(palavra) {
    if (palavra.length < 4) return palavra;
    if (/ns$/.test(palavra)) return palavra.slice(0, -2) + 'm';
    if (/oes$/.test(palavra)) return palavra.slice(0, -3) + 'ao';
    if (/eis$/.test(palavra)) return palavra.slice(0, -3) + 'el';
    if (/[rz]es$/.test(palavra)) return palavra.slice(0, -2);
    return /s$/.test(palavra) && !/[sxz]$/.test(palavra.slice(0, -1)) ? palavra.slice(0, -1) : palavra;
  }

  function normalizar(texto) {
    var limpo = String(texto == null ? '' : texto).toLowerCase().normalize('NFD')
      .replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
    return limpo ? limpo.split(' ').map(singularizar).join(' ') : '';
  }

  function mapaSinonimos() {
    if (sinCache) return sinCache;
    var mapa = {}, frases = [], origem = PG.sinonimos || {};
    Object.keys(origem).forEach(function (chave) {
      var k = normalizar(chave);
      if (!k) return;
      var lista = mapa[k] || (mapa[k] = []);
      (origem[chave] || []).forEach(function (valor) {
        var norm = normalizar(valor);
        if (norm && norm !== k && lista.indexOf(norm) < 0) lista.push(norm);
      });
      if (k.indexOf(' ') >= 0 && frases.indexOf(k) < 0) frases.push(k);
    });
    frases.sort(function (a, b) { return b.length - a.length; });
    return (sinCache = { mapa: mapa, frases: frases });
  }

  function achar(lista, codigo) {
    for (var i = 0; i < (lista || []).length; i++) {
      if (lista[i].codigo === codigo) return lista[i];
    }
    return null;
  }

  function nomeDe(lista, codigo) {
    var item = achar(lista, codigo);
    return item ? item.nome : '';
  }

  function categoriaDoSlug(slug) {
    var lista = PG.categorias || [];
    for (var i = 0; i < lista.length; i++) {
      if (lista[i].slug === slug) return lista[i];
    }
    return null;
  }

  // bruto: o produto como o PG.Componentes.cartaoFoto espera (online, com .editorial, ou item da vitrine)
  function registrarItem(dados, online, href, extras, bruto, ordem) {
    var usosTexto = (dados.uso || []).map(function (u) { return u + ' ' + nomeDe(PG.usos, u); }).join(' ');
    var palavras = (dados.palavras_chave || []).join(' ');
    var categoria = categoriaDoSlug(dados.categoria);
    var indiceBusca = normalizar([
      dados.nome,
      palavras,
      dados.medida,
      dados.tipo,
      nomeDe(PG.tipos, dados.tipo),
      categoria ? categoria.nome : '',
      usosTexto,
      extras,
      PALAVRAS_GERAIS
    ].join(' '));
    return {
      online: online,
      dados: dados,
      bruto: bruto,
      href: href,
      ordem: ordem,
      destaque: !!dados.destaque,
      indiceBusca: indiceBusca,
      indiceNome: normalizar(dados.nome)
    };
  }

  function itens() {
    if (itensCache) return itensCache;
    var lista = [];
    (PG.catalogo && PG.catalogo.produtos || []).forEach(function (produto) {
      var d = produto.editorial || {};
      var extras = (d.especificacoes || []).map(function (par) { return par.join(' '); });
      (produto.partes || []).forEach(function (parte) {
        (parte.atributos || []).forEach(function (atr) {
          (atr.opcoes || []).forEach(function (opc) {
            if (opc.rotulo) extras.push(opc.rotulo);
          });
        });
      });
      lista.push(registrarItem(d, true, '#/produto/' + produto.slug, extras.join(' '), produto, lista.length));
    });
    (PG.vitrine || []).forEach(function (item) {
      lista.push(registrarItem(item, false, '#/orcamento?de=' + item.slug, '', item, lista.length));
    });
    return (itensCache = lista);
  }

  function lerEstado(query) {
    query = query || {};
    var unico = function (v) { return String((Array.isArray(v) ? v[0] : v) || '').trim(); };
    var ordem = unico(query.ordem);
    var estado = { q: unico(query.q), ordem: ordem === 'nome' || ordem === 'pedidos' || ordem === 'relevancia' ? ordem : '' };
    GRUPOS.forEach(function (g) {
      var validos = opcoesDe(g[0]).map(function (x) { return x.codigo; });
      var vistos = {};
      estado[g[0]] = (query[g[0]] == null ? [] : [].concat(query[g[0]])).filter(function (x) {
        return validos.indexOf(x) >= 0 && !vistos[x] && (vistos[x] = true);
      });
    });
    return estado;
  }

  function comecaPalavra(indice, termo) {
    return (' ' + indice).indexOf(' ' + termo) >= 0;
  }

  // Devolve -1 quando o item não casa; senão, quantos termos da consulta casaram no nome (maior = mais relevante).
  function pontuarBusca(item, termo) {
    var consulta = normalizar(termo);
    if (!consulta) return 0;
    var sin = mapaSinonimos();
    var restante = ' ' + consulta + ' ';
    var grupos = [];
    sin.frases.forEach(function (frase) {
      var alvo = ' ' + frase + ' ';
      if (restante.indexOf(alvo) >= 0) {
        grupos.push([frase].concat(sin.mapa[frase] || []));
        restante = restante.split(alvo).join(' ');
      }
    });
    restante.trim().split(' ').forEach(function (palavra) {
      if (palavra.length < 2 || PALAVRAS_VAZIAS.indexOf(palavra) >= 0) return;
      grupos.push([palavra].concat(sin.mapa[palavra] || []));
    });
    var noNome = 0;
    for (var i = 0; i < grupos.length; i++) {
      var alternativas = grupos[i];
      var achouNome = false, achou = false;
      for (var j = 0; j < alternativas.length; j++) {
        if (comecaPalavra(item.indiceNome, alternativas[j])) { achouNome = achou = true; break; }
        if (comecaPalavra(item.indiceBusca, alternativas[j])) achou = true;
      }
      if (!achou) return -1;
      if (achouNome) noNome++;
    }
    return noNome;
  }

  function casaBusca(item, termo) {
    return pontuarBusca(item, termo) >= 0;
  }

  // Valores do item em cada grupo de filtro (um item pode estar em mais de um segmento)
  function valoresDe(item, grupo) {
    var d = item.dados;
    if (grupo === 'categoria') return d.categoria ? [d.categoria] : [];
    if (grupo === 'uso') return d.uso || [];
    return [d.compra || (item.online ? 'online' : 'orcamento')];
  }

  // Passa nos filtros de grupo (a busca fica de fora); "ignorar" tira um grupo da conta, para contar as opções dele
  function passaFiltros(item, e, ignorar) {
    for (var i = 0; i < GRUPOS.length; i++) {
      var g = GRUPOS[i][0];
      var escolhidos = e[g] || [];
      if (g === ignorar || !escolhidos.length) continue;
      if (!valoresDe(item, g).some(function (v) { return escolhidos.indexOf(v) >= 0; })) return false;
    }
    return true;
  }

  function modoOrdem(e) {
    return e.ordem || (e.q ? 'relevancia' : 'pedidos');
  }

  function filtrar(e) {
    var achados = [];
    itens().forEach(function (item) {
      if (!passaFiltros(item, e)) return;
      var p = e.q ? pontuarBusca(item, e.q) : 0;
      if (p < 0) return;
      achados.push({ item: item, p: p });
    });
    var modo = modoOrdem(e);
    achados.sort(function (a, b) {
      if (modo === 'nome') {
        return a.item.dados.nome.localeCompare(b.item.dados.nome, 'pt-BR') || a.item.ordem - b.item.ordem;
      }
      if (modo === 'relevancia') {
        return b.p - a.p || (b.item.destaque - a.item.destaque) || a.item.ordem - b.item.ordem;
      }
      return (b.item.destaque - a.item.destaque) || b.p - a.p || a.item.ordem - b.item.ordem;
    });
    return achados.map(function (x) { return x.item; });
  }

  // Quantos produtos cada opção traz, com os outros filtros e a busca aplicados: { grupo: { codigo: n } }
  function contagens(e) {
    var saida = {};
    var casaQ = itens().map(function (item) { return !e.q || pontuarBusca(item, e.q) >= 0; });
    GRUPOS.forEach(function (g) {
      var mapa = saida[g[0]] = {};
      opcoesDe(g[0]).forEach(function (opc) { mapa[opc.codigo] = 0; });
      itens().forEach(function (item, i) {
        if (!casaQ[i] || !passaFiltros(item, e, g[0])) return;
        valoresDe(item, g[0]).forEach(function (v) { if (v in mapa) mapa[v]++; });
      });
    });
    return saida;
  }

  function contarFiltros(e) {
    return e.categoria.length + e.uso.length + e.compra.length;
  }

  function pluralProdutos(n, sufixo) {
    return (n === 1 ? '1 produto' : n + ' produtos') + (sufixo || '');
  }

  function assinaturaResultado(lista, termo) {
    return (termo || '') + '|' + lista.map(function (item) { return item.href; }).join(',');
  }

  // Título, descrição e h1 da tela. Uma categoria só vira a página da categoria; um segmento puro mantém o texto dele.
  function metaDe(e) {
    var cat = e.categoria.length === 1 ? categoriaDoSlug(e.categoria[0]) : null;
    if (cat) {
      return {
        cat: cat, uso: null, h1: cat.nome,
        titulo: cat.seo_titulo || cat.nome,
        descricao: cat.seo_descricao || cat.resumo
      };
    }
    var usoPuro = e.uso.length === 1 && !e.categoria.length && !e.compra.length && !e.q;
    var uso = usoPuro ? achar(PG.usos, e.uso[0]) : null;
    return uso
      ? { cat: null, uso: uso, h1: 'Embalagens para ' + uso.nome.toLowerCase(), titulo: uso.seo_titulo, descricao: uso.seo_descricao }
      : { cat: null, uso: null, h1: TITULO_GERAL, titulo: TITULO_GERAL, descricao: DESCRICAO_GERAL };
  }

  function htmlMigalhas(meta) {
    var atual = meta.cat ? meta.cat.nome : (meta.uso ? meta.uso.nome : '');
    return '<ol><li><a href="#/">Início</a></li>' +
      (atual
        ? '<li><a href="#/produtos">Produtos</a></li><li><span aria-current="page">' + esc(atual) + '</span></li>'
        : '<li><span aria-current="page">Produtos</span></li>') +
      '</ol>';
  }

  // Topo da tela: faixa-título com a foto da categoria, ou o título geral com as categorias como atalho
  function htmlTopo(meta) {
    if (meta.cat) {
      return '<div class="catalogo__faixa">' +
        '<div class="catalogo__faixa-foto">' +
        C().imagemFoto(meta.cat.foto, { largura: 960, altura: 720, sizes: '(min-width: 1200px) 1168px, 100vw', prioritaria: true }) +
        '</div>' +
        '<div class="catalogo__painel sobre-escuro">' +
        '<h1 data-titulo>' + esc(meta.h1) + '</h1>' +
        '<p class="catalogo__painel-resumo">' + esc(meta.cat.resumo || '') + '</p>' +
        '</div></div>';
    }
    return '<h1 data-titulo>' + esc(meta.h1) + '</h1>' +
      '<p class="catalogo__introducao">' + esc(INTRODUCAO) + '</p>' +
      '<nav aria-label="Categorias de produtos"><ul class="catalogo__atalhos">' +
      (PG.categorias || []).map(function (c) {
        return '<li><a class="catalogo__atalho" href="' + esc(PG.Rotas.montar('/produtos', { categoria: c.slug })) + '">' +
          '<span class="catalogo__atalho-foto">' +
          C().imagemFoto(c.foto, { largura: 960, altura: 720, sizes: '(min-width: 1024px) 20vw, 33vw' }) +
          '</span>' +
          '<span class="catalogo__atalho-nome">' + esc(c.nome) + '</span></a></li>';
      }).join('') +
      '</ul></nav>';
  }

  function htmlGrupos(e) {
    return GRUPOS.map(function (g) {
      return '<fieldset class="catalogo__grupo"><legend class="catalogo__grupo-titulo">' + g[1] + '</legend>' +
        '<div class="catalogo__grupo-opcoes">' +
        opcoesDe(g[0]).map(function (opc) {
          var marcado = e[g[0]].indexOf(opc.codigo) >= 0;
          return btn(
            'catalogo__opcao',
            'aria-pressed="' + marcado + '" data-filtro-grupo="' + g[0] + '" data-filtro-valor="' + esc(opc.codigo) + '" data-nome="' + esc(opc.nome) + '"',
            '<span class="catalogo__opcao-nome">' + esc(opc.nome) + '</span><span class="catalogo__opcao-qtd" data-qtd></span>'
          );
        }).join('') +
        '</div></fieldset>';
    }).join('');
  }

  function htmlChips(e) {
    var chips = [];
    GRUPOS.forEach(function (g) {
      e[g[0]].forEach(function (codigo) {
        var nome = nomeDe(opcoesDe(g[0]), codigo);
        if (!nome) return;
        chips.push(
          '<li>' + btn(
            'chip chip--removivel',
            'data-remover="' + g[0] + ':' + esc(codigo) + '"',
            esc(nome) + ic('fechar') + '<span class="visualmente-oculto">: remover filtro</span>'
          ) + '</li>'
        );
      });
    });
    if (e.q) {
      chips.push(
        '<li>' + btn(
          'chip chip--removivel',
          'data-remover="busca"',
          '<b>Busca</b> ' + esc(e.q) + ic('fechar') + '<span class="visualmente-oculto">: remover filtro</span>'
        ) + '</li>'
      );
    }
    return chips.length ? '<ul class="chips" aria-label="Filtros ativos">' + chips.join('') + '</ul>' : '';
  }

  function htmlOpcoesOrdem(e) {
    var lista = (e.q ? [ORDEM_RELEVANCIA] : []).concat(ORDENS);
    var atual = modoOrdem(e);
    return lista.map(function (o) {
      return '<option value="' + o[0] + '"' + (o[0] === atual ? ' selected' : '') + '>' + o[1] + '</option>';
    }).join('');
  }

  function htmlCard(item) {
    return '<li class="catalogo__item">' + C().cartaoFoto(item.bruto, { nivel: 3 }) + '</li>';
  }

  function htmlLista(lista, e) {
    if (!lista.length) {
      var nFiltros = contarFiltros(e);
      var msg = e.q
        ? 'Não encontramos produtos para "' + esc(e.q) + '"' + (nFiltros ? ' com os filtros escolhidos.' : '.')
        : 'Nenhum produto combina todos os filtros escolhidos ao mesmo tempo.';
      var tituloVazio = nFiltros ? 'Nenhum produto com esses filtros' : 'Nenhum produto encontrado';
      var textoBotao = e.q
        ? (nFiltros ? 'Limpar busca e filtros' : 'Limpar busca')
        : TEXTO_LIMPAR;
      var attrBotao = e.q ? 'data-limpar-tudo' : 'data-limpar-filtros-vazio';
      var href = PG.Rotas.montar('/orcamento', { q: e.q, uso: e.uso });
      return '<div class="vazio">' + C().caixaPG() +
        '<h2 class="vazio__titulo">' + tituloVazio + '</h2>' +
        '<p class="suave catalogo__vazio-texto">' + msg + '</p>' +
        '<div class="catalogo__vazio-acoes">' +
        botao('primario', attrBotao, textoBotao) +
        '<a class="botao botao--secundario" href="' + esc(href) + '">Pedir orçamento do que você precisa</a>' +
        '</div></div>';
    }
    return '<h2 class="visualmente-oculto">Produtos</h2><ul class="catalogo__grade">' + lista.map(htmlCard).join('') + '</ul>';
  }

  function aplicarUrl(novo) {
    var query = {};
    GRUPOS.forEach(function (g) {
      if (novo[g[0]].length) query[g[0]] = novo[g[0]];
    });
    if (novo.q) query.q = novo.q;
    if (novo.ordem) query.ordem = novo.ordem;
    var destino = PG.Rotas.montar('/produtos', query);
    if (location.hash === destino) {
      sincronizar(novo, true);
      return;
    }
    PG.Rotas.ir(destino, { substituir: true });
  }

  function mudarBusca(valor) {
    aplicarUrl(Object.assign({}, est, { q: valor }));
  }

  function mudarOrdem(valor) {
    aplicarUrl(Object.assign({}, est, { ordem: valor === (est.q ? 'relevancia' : 'pedidos') ? '' : valor }));
  }

  function alternarFiltro(grupo, valor) {
    var lista = est[grupo].slice();
    var pos = lista.indexOf(valor);
    var proximo = Object.assign({}, est);
    if (pos >= 0) lista.splice(pos, 1);
    else lista.push(valor);
    proximo[grupo] = lista;
    aplicarUrl(proximo);
  }

  function limpar(comBusca, focarLista) {
    aplicarUrl({ categoria: [], uso: [], compra: [], q: comBusca ? '' : est.q, ordem: est.ordem });
    if (focarLista && raiz && !drawer) el('lista').focus({ preventScroll: true });
  }

  // Estado dos botões de filtro (marcado e contagem) na lateral e no drawer
  function syncBotoes(escopo, e) {
    var cont = contagens(e);
    qa(escopo, '[data-filtro-grupo]').forEach(function (b) {
      var grupo = ga(b, 'data-filtro-grupo');
      var valor = ga(b, 'data-filtro-valor');
      var n = (cont[grupo] || {})[valor] || 0;
      b.setAttribute('aria-pressed', String((e[grupo] || []).indexOf(valor) >= 0));
      b.setAttribute('aria-label', ga(b, 'data-nome') + ', ' + pluralProdutos(n));
      qs(b, '[data-qtd]').textContent = String(n);
    });
  }

  function syncDrawer(n, nFiltros) {
    if (!drawer || !drawer.el || !drawer.el.isConnected) return;
    syncBotoes(drawer.el, est);
    var aviso = qs(drawer.el, '[data-drawer-aviso]');
    var btnLimpar = qs(drawer.el, '[data-drawer-limpar]');
    var btnVer = qs(drawer.el, '[data-ver-resultados]');
    if (n > 0) {
      aviso.hidden = true;
      aviso.innerHTML = '';
      btnLimpar.hidden = !nFiltros;
      btnVer.textContent = 'Ver ' + pluralProdutos(n);
      btnVer.setAttribute('data-fechar-camada', '');
    } else {
      var msgAviso = est.q
        ? 'Nenhum produto para "' + esc(est.q) + '" com esses filtros'
        : 'Nenhum produto com esses filtros';
      aviso.innerHTML = C().alerta('aviso', '', msgAviso);
      aviso.hidden = false;
      btnLimpar.hidden = true;
      btnVer.textContent = est.q ? 'Limpar busca e filtros' : TEXTO_LIMPAR;
      btnVer.removeAttribute('data-fechar-camada');
    }
  }

  function sincronizar(e, anunciar) {
    est = e;
    if (!raiz) return;
    var lista = filtrar(e);
    var n = lista.length;
    var nFiltros = contarFiltros(e);
    var meta = metaDe(e);
    var chipsHtml = htmlChips(e);
    var assinatura = assinaturaResultado(lista, e.q);
    var ordem = el('ordem');
    var assinaturaTopo = meta.cat ? 'cat:' + meta.cat.slug : 'geral:' + meta.h1;

    if (anunciar) {
      D.title = meta.titulo + ' | PG Embalagem';
      var md = qs(D, 'meta[name="description"]');
      if (md) md.setAttribute('content', meta.descricao);
    }

    if (assinaturaTopo !== ultimoTopo) {
      el('topo').innerHTML = htmlTopo(meta);
      ultimoTopo = assinaturaTopo;
    }
    el('migalhas').innerHTML = htmlMigalhas(meta);
    syncBotoes(el('filtros'), e);
    el('filtros-rodape').hidden = !nFiltros;
    qs(raiz, '.catalogo__barra [data-limpar-filtros]').hidden = !nFiltros;
    el('abrir-filtros').textContent = nFiltros ? 'Filtrar (' + nFiltros + ')' : 'Filtrar';
    el('chips').innerHTML = chipsHtml;
    el('chips').hidden = !chipsHtml;
    ordem.innerHTML = htmlOpcoesOrdem(e);
    syncDrawer(n, nFiltros);
    el('lista').innerHTML = htmlLista(lista, e);
    el('contagem').textContent = n ? pluralProdutos(n) : 'Nenhum produto';

    if (anunciar && assinatura !== ultimaAssinatura) {
      var textoAnuncio = (n ? pluralProdutos(n, n === 1 ? ' encontrado' : ' encontrados') : 'Nenhum produto encontrado') +
        (e.q ? ' para ' + e.q : '');
      C().anunciar(textoAnuncio);
    }
    ultimaAssinatura = assinatura;
  }

  function abrirDrawer(gatilho) {
    var rodape = D.createElement('div');
    rodape.className = 'catalogo__drawer-rodape';
    rodape.innerHTML =
      '<div class="catalogo__drawer-aviso" data-drawer-aviso hidden></div>' +
      '<div class="catalogo__drawer-acoes">' +
      botao('texto', 'data-drawer-limpar hidden', TEXTO_LIMPAR) +
      botao('primario catalogo__drawer-principal', 'data-ver-resultados', '') +
      '</div>';

    drawer = C().drawer({
      id: 'drawer-filtros-catalogo',
      titulo: 'Filtrar produtos',
      lado: 'direita',
      gatilho: gatilho,
      conteudo: htmlGrupos(est),
      rodape: rodape,
      aoFechar: function () { drawer = null; }
    });
    syncDrawer(filtrar(est).length, contarFiltros(est));

    on(drawer.el, 'click', function (ev) {
      var botaoFiltro = ev.target.closest('[data-filtro-grupo]');
      if (botaoFiltro) {
        alternarFiltro(ga(botaoFiltro, 'data-filtro-grupo'), ga(botaoFiltro, 'data-filtro-valor'));
        return;
      }
      if (ev.target.closest('[data-drawer-limpar]')) {
        limpar(false, false);
        var primeiro = drawer && qs(drawer.el, '[data-filtro-grupo]');
        if (primeiro) primeiro.focus();
        return;
      }
      if (ev.target.closest('[data-ver-resultados]') && filtrar(est).length === 0) {
        limpar(Boolean(est.q), false);
        var foco = drawer && qs(drawer.el, '[data-filtro-grupo]');
        if (foco) foco.focus();
      }
    });
  }

  function render(main, params, query) {
    raiz = main;
    ultimoTopo = null;
    est = lerEstado(query);
    var meta = metaDe(est);

    main.innerHTML =
      '<div class="container catalogo">' +
      '<nav class="migalhas" aria-label="Você está em" data-migalhas></nav>' +
      '<header class="catalogo__topo" data-topo></header>' +
      '<div class="catalogo__layout">' +
      '<aside class="catalogo__filtros" aria-label="Filtros de produtos" tabindex="-1" data-filtros>' +
      '<a class="catalogo__pular" href="#catalogo-lista" data-pular-lista>Ir para a lista de produtos</a>' +
      '<h2 class="catalogo__filtros-titulo">Filtros</h2>' +
      htmlGrupos(est) +
      '<div class="catalogo__filtros-rodape" data-filtros-rodape hidden>' +
      botao('texto', 'data-limpar-filtros', TEXTO_LIMPAR) +
      '</div></aside>' +
      '<div class="catalogo__resultados">' +
      '<div class="catalogo__barra">' +
      '<p class="catalogo__contagem" data-contagem></p>' +
      botao('secundario catalogo__abrir-filtros', 'aria-expanded="false" aria-haspopup="dialog" data-abrir-filtros', 'Filtrar') +
      '<div class="catalogo__ordem">' +
      '<label class="catalogo__ordem-rotulo" for="catalogo-ordem">Ordenar por</label>' +
      '<select class="entrada catalogo__ordem-campo" id="catalogo-ordem" data-ordem></select>' +
      '</div>' +
      botao('texto catalogo__barra-limpar', 'data-limpar-filtros hidden', TEXTO_LIMPAR) +
      '</div>' +
      '<div class="catalogo__chips" data-chips hidden></div>' +
      '<div id="catalogo-lista" tabindex="-1" data-lista></div>' +
      '</div></div></div>';

    sincronizar(est, false);

    on(el('ordem'), 'change', function (ev) { mudarOrdem(ev.target.value); });

    on(main, 'click', function (ev) {
      var alvo = ev.target, b;
      if (alvo.closest('[data-pular-lista]')) {
        ev.preventDefault();
        var listaEl = el('lista');
        listaEl.scrollIntoView();
        listaEl.focus({ preventScroll: true });
        return;
      }
      if ((b = alvo.closest('[data-filtro-grupo]'))) {
        alternarFiltro(ga(b, 'data-filtro-grupo'), ga(b, 'data-filtro-valor'));
        return;
      }
      if ((b = alvo.closest('[data-abrir-filtros]'))) {
        abrirDrawer(b);
        return;
      }
      if ((b = alvo.closest('[data-chips] [data-remover]'))) {
        var botoes = [].slice.call(qa(el('chips'), '[data-remover]'));
        var pos = botoes.indexOf(b);
        var chave = ga(b, 'data-remover');
        if (chave === 'busca') {
          mudarBusca('');
        } else {
          var partes = chave.split(':');
          alternarFiltro(partes[0], partes[1]);
        }
        var restantes = qa(el('chips'), '[data-remover]');
        if (restantes.length) (restantes[pos] || restantes[restantes.length - 1]).focus();
        else el('abrir-filtros').focus();
        return;
      }
      if ((b = alvo.closest('[data-limpar-filtros]'))) {
        var naLateral = !!b.closest('[data-filtros]');
        limpar(false, false);
        if (naLateral) {
          var primeiro = qs(el('filtros'), '[data-filtro-grupo]');
          if (primeiro) primeiro.focus();
        } else {
          el('abrir-filtros').focus();
        }
        return;
      }
      if (alvo.closest('[data-limpar-filtros-vazio]')) {
        limpar(false, true);
        return;
      }
      if (alvo.closest('[data-limpar-tudo]')) {
        limpar(true, true);
      }
    });

    var mq = window.matchMedia && window.matchMedia('(min-width: 1024px)');
    function aoCruzar(ev) {
      if (ev.matches && drawer && drawer.el && drawer.el.isConnected) {
        drawer.fechar(true);
        if (raiz) el('filtros').focus();
      }
    }
    if (mq && mq.addEventListener) mq.addEventListener('change', aoCruzar);

    PG.App.aoSairDaRota(function () {
      if (mq && mq.removeEventListener) mq.removeEventListener('change', aoCruzar);
      drawer = raiz = ultimaAssinatura = ultimoTopo = null;
    });

    return { titulo: meta.titulo, descricao: meta.descricao };
  }

  PG.Rotas.registrar('/produtos', {
    nome: 'produtos',
    secaoNav: 'produtos',
    titulo: TITULO_GERAL,
    descricao: DESCRICAO_GERAL,
    manterAoMudarQuery: true,
    render: render,
    atualizar: function (p, q) { sincronizar(lerEstado(q), true); }
  });
})();
