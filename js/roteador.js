/* Roteador por # com o que um leitor de tela precisa: ao trocar de rota, título e descrição próprios,
   foco no <h1> e anúncio da tela (R2-PERF-02, A11Y-02). Atualiza só o <main>. */
window.PG = window.PG || {};
(function () {
  'use strict';
  var rotas = [], primeira = true, atual = null;
  var cssCarregados = {}, scriptsEstado = {};

  function garantirCss(href) {
    if (!href || cssCarregados[href]) return;
    var links = document.querySelectorAll('link[rel="stylesheet"]');
    for (var i = 0; i < links.length; i++) {
      if (links[i].getAttribute('href') === href) { cssCarregados[href] = true; return; }
    }
    cssCarregados[href] = true;
    var link = document.createElement('link');
    link.rel = 'stylesheet'; link.href = href;
    document.head.appendChild(link);
  }

  function garantirScript(src, pronto) {
    if (!src) { pronto(); return; }
    var st = scriptsEstado[src];
    if (st) {
      if (st.estado === 'pronto') { pronto(); return; }
      if (st.estado === 'carregando') { st.fila.push(pronto); return; }
    }
    var existentes = document.querySelectorAll('script[src]');
    for (var i = 0; i < existentes.length; i++) {
      if (existentes[i].getAttribute('src') === src) {
        scriptsEstado[src] = { estado: 'pronto', fila: [] };
        pronto();
        return;
      }
    }
    st = scriptsEstado[src] = { estado: 'carregando', fila: [pronto] };
    var script = document.createElement('script');
    script.src = src;
    script.onload = function () {
      st.estado = 'pronto';
      st.fila.splice(0).forEach(function (fn) { fn(); });
    };
    script.onerror = function () { delete scriptsEstado[src]; };
    document.head.appendChild(script);
  }

  function carregarScriptsEmOrdem(lista, aoTerminar) {
    var i = 0;
    function proximo() {
      if (i >= lista.length) { aoTerminar(); return; }
      garantirScript(lista[i++], proximo);
    }
    proximo();
  }

  function registrar(padrao, def) {
    var nomes = [];
    var item = padrao === '*'
      ? { padrao: padrao, re: /(?!)/, nomes: nomes, def: def }
      : { padrao: padrao, re: new RegExp('^' + padrao.replace(/\//g, '\\/').replace(/:(\w+)/g, function (_, n) { nomes.push(n); return '([^/]+)'; }) + '\\/?$'), nomes: nomes, def: def };
    for (var i = 0; i < rotas.length; i++) {
      if (rotas[i].padrao === padrao) { rotas[i] = item; return; }
    }
    rotas.push(item);
  }

  function registrarPreguicoso(padrao, op) {
    var injetado = false;
    var cssLista = op.css ? [].concat(op.css) : [];
    var scriptLista = op.script ? [].concat(op.script) : [];
    registrar(padrao, {
      nome: op.nome, titulo: op.titulo, secaoNav: op.secaoNav,
      render: function (main) {
        var div = document.createElement('div');
        div.className = 'container secao';
        var h1 = document.createElement('h1'); h1.textContent = op.titulo || '';
        var p = document.createElement('p'); p.className = 'suave'; p.textContent = 'Carregando…';
        div.appendChild(h1); div.appendChild(p);
        main.appendChild(div);
        if (!injetado) {
          injetado = true;
          cssLista.forEach(garantirCss);
          if (scriptLista.length) {
            carregarScriptsEmOrdem(scriptLista, function () {
              var r = resolver();
              if (r.rota && r.rota.padrao === padrao) render();
            });
          }
        }
        // renderização temporária: não conta como primeira, não anuncia "carregada" e não move o foco
        return { temporario: true };
      }
    });
  }

  function lerHash() {
    var h = location.hash.replace(/^#/, '') || '/';
    var i = h.indexOf('?');
    var caminho = i >= 0 ? h.slice(0, i) : h, busca = i >= 0 ? h.slice(i + 1) : '';
    var query = {};
    new URLSearchParams(busca).forEach(function (v, k) {
      if (query[k] === undefined) query[k] = v;
      else query[k] = [].concat(query[k], v);
    });
    return { caminho: caminho || '/', query: query, busca: busca };
  }

  function definirMeta(titulo, descricao, tituloCompleto) {
    document.title = tituloCompleto || (titulo ? titulo + ' | PG Embalagem' : 'PG Embalagem · Embalagens personalizadas');
    var m = document.querySelector('meta[name="description"]');
    if (m) m.setAttribute('content', descricao || (PG.empresa && PG.empresa.meta_descricao) || '');
  }

  function anunciar(texto) {
    var el = document.getElementById('anuncio-rota');
    if (!el) return;
    el.textContent = '';
    setTimeout(function () { el.textContent = texto; }, 60);
  }

  function resolver() {
    var h = lerHash(), achou = null, params = {};
    for (var i = 0; i < rotas.length; i++) {
      var m = rotas[i].re.exec(h.caminho);
      if (m) { achou = rotas[i]; rotas[i].nomes.forEach(function (n, j) { params[n] = decodeURIComponent(m[j + 1]); }); break; }
    }
    if (!achou) achou = rotas.filter(function (r) { return r.padrao === '*'; })[0];
    return { rota: achou, params: params, query: h.query, caminho: h.caminho, busca: h.busca };
  }

  function render() {
    if (location.hash === '#conteudo') return; // o link "Pular para o conteúdo" não é rota
    var r = resolver();
    var main = document.getElementById('conteudo');
    var mesmoCaminho = atual && atual.caminho === r.caminho && atual.rota && r.rota && atual.rota.def === r.rota.def && r.rota.def.manterAoMudarQuery;
    atual = r;
    // Telas que mudam só a query (filtros, configuração) se atualizam sem redesenhar nem mover o foco.
    if (mesmoCaminho && r.rota.def.atualizar) { r.rota.def.atualizar(r.params, r.query); return; }

    document.body.setAttribute('data-rota', r.rota ? r.rota.def.nome || r.caminho : '404');
    document.body.classList.toggle('com-barra-fixa', !!(r.rota && r.rota.def.barraFixa));
    if (PG.App && PG.App.aoTrocarRota) PG.App.aoTrocarRota(r);
    main.innerHTML = '';
    var meta = (r.rota && r.rota.def.render(main, r.params, r.query)) || {};
    definirMeta(meta.titulo || (r.rota && r.rota.def.titulo), meta.descricao || (r.rota && r.rota.def.descricao), meta.tituloCompleto || (r.rota && r.rota.def.tituloCompleto));

    var h1 = main.querySelector('h1');
    if (h1) h1.setAttribute('tabindex', '-1');
    if (!meta.temporario) {
      if (!primeira) {
        window.scrollTo(0, 0);
        if (h1) h1.focus({ preventScroll: true });
        anunciar((meta.titulo || (h1 && h1.textContent) || 'Página') + ' carregada');
      }
      primeira = false;
    }
    if (meta.aposRender) meta.aposRender();
    if (!meta.temporario && PG.App && PG.App.aposRenderRota) PG.App.aposRenderRota(r, main);
  }

  function ir(destino, opcoes) {
    var novo = destino.charAt(0) === '#' ? destino : '#' + destino;
    if (opcoes && opcoes.substituir) { history.replaceState(null, '', novo); render(); }
    else if (location.hash === novo) render();
    else location.hash = novo;
  }

  // Monta "#/caminho?a=1&b=2" a partir de um objeto (valores vazios saem; arrays viram repetição)
  function montar(caminho, query) {
    var p = new URLSearchParams();
    Object.keys(query || {}).forEach(function (k) {
      var v = query[k];
      if (v == null || v === '' || (Array.isArray(v) && !v.length)) return;
      [].concat(v).forEach(function (x) { p.append(k, x); });
    });
    var s = p.toString();
    return '#' + caminho + (s ? '?' + s : '');
  }

  PG.Rotas = {
    registrar: registrar, registrarPreguicoso: registrarPreguicoso, ir: ir, montar: montar, anunciar: anunciar,
    atual: function () { return atual; },
    iniciar: function () { window.addEventListener('hashchange', render); render(); }
  };
})();
