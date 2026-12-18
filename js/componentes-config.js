/* Componentes sob demanda para configurador, entrega e vitrine (P40): acrescenta grupoOpcoes,
   campoQuantidade, campoCep, carrossel e barraFixa a PG.Componentes (núcleo em js/componentes.js). */
window.PG = window.PG || {};
(function () {
  'use strict';
  var C = PG.Componentes;
  var esc = C.esc;
  var icone = C.icone;
  var anunciar = C.anunciar;
  var drawer = C.drawer;
  var seq = 0; var novoId = function (p) { return (p || 'c') + '-cfg-' + (++seq); };
  var raf = window.requestAnimationFrame || function (f) { return setTimeout(f, 16); };

  // ---------------------------------------------------------------- grupo de opções: radiogroup de botões role="radio" (P21)
  // opcoes: [{ valor, nome, nomeCompleto, detalhe, preco, selos: [{texto, tipo}], indisponivel, motivo, acao: { texto, aoClicar },
  //             amostra: 'kraft' | 'couche' (amostra reta do papel antes do nome), letra: 'P' (letra em Michroma antes do nome) }]
  // op.compacto: 2 colunas no celular. As ações rápidas ficam FORA do radiogroup, num bloco irmão logo abaixo da grade.
  // O aviso de mudança do grupo entra logo abaixo da legenda: el.mostrarAviso(no) / el.limparAviso().
  function grupoOpcoes(op) {
    var id = op.id || novoId('grupo'), legId = id + '-legenda';
    var el = document.createElement('div');
    el.className = 'grupo-opcoes';
    el.innerHTML = '<div class="grupo-opcoes__legenda" id="' + legId + '">' + esc(op.legenda) +
      (op.seloLegenda ? ' <span class="selo">' + esc(op.seloLegenda) + '</span>' : '') +
      '<span class="grupo-opcoes__escolhido" data-escolhido></span></div>' +
      '<div class="grupo-opcoes__aviso" data-aviso></div>' +
      '<div class="grade-opcoes' + (op.compacto ? ' grade-opcoes--compacta' : '') + '" role="radiogroup" aria-labelledby="' + legId + '"' + (op.descricao ? ' aria-describedby="' + id + '-desc"' : '') + '></div>' +
      '<div class="grupo-opcoes__acoes" role="group" aria-label="Ações rápidas: ' + esc(op.legenda) + '" hidden></div>' +
      (op.descricao ? '<p class="campo__ajuda" id="' + id + '-desc">' + esc(op.descricao) + '</p>' : '');
    var grade = el.querySelector('[role="radiogroup"]');
    var acoes = el.querySelector('.grupo-opcoes__acoes'), avisoEl = el.querySelector('[data-aviso]');
    var estado = { valor: op.valor, opcoes: op.opcoes };
    var nomeDe = function (o) { return o.nomeCompleto || o.nome; };

    function conteudo(o) {
      var antes = o.amostra ? '<span class="amostra-papel amostra-papel--' + esc(o.amostra) + '" aria-hidden="true"></span>'
        : (o.letra ? '<span class="rotulo opcao__letra">' + esc(o.letra) + '</span>' : '');
      return '<span class="opcao__titulo">' + antes + '<span class="opcao__nome">' + esc(o.nome) + '</span></span>' +
        (o.detalhe ? '<span class="opcao__detalhe">' + esc(o.detalhe) + '</span>' : '') +
        (o.preco ? '<span class="opcao__preco">' + esc(o.preco) + '</span>' : '') +
        ((o.selos || []).length ? '<span class="opcao__selos">' + o.selos.map(function (s) { return '<span class="selo' + (s.tipo ? ' selo--' + s.tipo : '') + '">' + esc(s.texto) + '</span>'; }).join('') + '</span>' : '') +
        (o.indisponivel ? '<span class="opcao__motivo">' + icone('aviso') + '<span>' + esc(o.motivo || 'Indisponível com as escolhas atuais.') + '</span></span>' : '');
    }
    function criar(o) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'opcao'; b.setAttribute('role', 'radio'); b.setAttribute('data-valor', o.valor);
      preencher(b, o); return b;
    }
    function preencher(b, o) {
      b.setAttribute('aria-checked', String(o.valor === estado.valor));
      if (o.indisponivel) b.setAttribute('aria-disabled', 'true'); else b.removeAttribute('aria-disabled');
      var html = conteudo(o); if (b.__html !== html) { b.innerHTML = html; b.__html = html; }
    }
    // ações rápidas: bloco irmão da grade, cada botão com o nome completo (o que troca e qual opção passa a ser escolhida)
    function desenharAcoes() {
      var html = estado.opcoes.filter(function (o) { return o.indisponivel && o.acao; }).map(function (o) {
        return '<button type="button" class="botao botao--texto" data-acao-valor="' + esc(o.valor) + '">' + esc(o.acao.texto) + ' e escolher ' + esc(nomeDe(o)) + '</button>';
      }).join('');
      if (acoes.__html !== html) { acoes.innerHTML = html; acoes.__html = html; }
      acoes.hidden = !html;
    }
    function desenhar() {
      var btns = [].slice.call(grade.children);
      var mesmos = btns.length === estado.opcoes.length && btns.every(function (b, i) { return b.getAttribute('data-valor') === estado.opcoes[i].valor; });
      if (mesmos) estado.opcoes.forEach(function (o, i) { preencher(btns[i], o); });  // atualiza no lugar: sem salto nem perda de foco
      else { grade.innerHTML = ''; estado.opcoes.forEach(function (o) { grade.appendChild(criar(o)); }); }
      desenharAcoes();
      var botoes = [].slice.call(grade.querySelectorAll('.opcao'));
      var ativo = botoes.filter(function (b) { return b === document.activeElement; })[0];
      var marcado = botoes.filter(function (b) { return b.getAttribute('aria-checked') === 'true'; })[0];
      botoes.forEach(function (b) { b.tabIndex = -1; });
      (ativo || marcado || botoes[0]).tabIndex = 0;
      var atual = estado.opcoes.filter(function (o) { return o.valor === estado.valor; })[0];
      el.querySelector('[data-escolhido]').textContent = atual ? '· ' + nomeDe(atual) : '';
    }

    function escolher(valor, origem) {
      var o = estado.opcoes.filter(function (x) { return x.valor === valor; })[0];
      if (!o) return;
      if (o.indisponivel) { anunciar(nomeDe(o) + ': indisponível. ' + (o.motivo || '')); return; }
      if (valor === estado.valor) return;
      var antes = estado.valor;
      estado.valor = valor; desenhar();
      if (op.aoEscolher) op.aoEscolher(valor, origem, antes);
    }

    grade.addEventListener('click', function (ev) { var b = ev.target.closest('.opcao'); if (b) escolher(b.getAttribute('data-valor'), 'clique'); });
    acoes.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-acao-valor]'); if (!b) return;
      var o = estado.opcoes.filter(function (x) { return x.valor === b.getAttribute('data-acao-valor'); })[0];
      if (o && o.acao) o.acao.aoClicar(o);
    });
    grade.addEventListener('focusin', function (ev) {
      var b = ev.target.closest('.opcao'); if (!b) return;
      grade.querySelectorAll('.opcao').forEach(function (x) { x.tabIndex = x === b ? 0 : -1; });
    });
    grade.addEventListener('keydown', function (ev) {
      var b = ev.target.closest('.opcao'); if (!b) return;
      var todos = [].slice.call(grade.querySelectorAll('.opcao')), i = todos.indexOf(b), n = null;
      if (ev.key === 'ArrowRight' || ev.key === 'ArrowDown') n = todos[(i + 1) % todos.length];
      else if (ev.key === 'ArrowLeft' || ev.key === 'ArrowUp') n = todos[(i - 1 + todos.length) % todos.length];
      else if (ev.key === 'Home') n = todos[0]; else if (ev.key === 'End') n = todos[todos.length - 1];
      else if (ev.key === ' ' || ev.key === 'Enter') { ev.preventDefault(); escolher(b.getAttribute('data-valor'), 'teclado'); return; }
      if (!n) return;
      ev.preventDefault();
      n.focus();
      // como num rádio, a seta escolhe; uma opção indisponível recebe o foco (e lê o motivo) sem ser escolhida
      if (n.getAttribute('aria-disabled') !== 'true') escolher(n.getAttribute('data-valor'), 'teclado');
    });
    desenhar();
    el.atualizar = function (novas, valor) { estado.opcoes = novas; if (valor !== undefined) estado.valor = valor; desenhar(); };
    el.valor = function () { return estado.valor; };
    el.limparAviso = function () { avisoEl.innerHTML = ''; };
    // aviso logo abaixo da legenda; rola até ele só se estiver fora da área visível (sem animação se o usuário pediu menos movimento)
    el.mostrarAviso = function (no) {
      avisoEl.innerHTML = ''; avisoEl.appendChild(no);
      var reduz = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
      avisoEl.scrollIntoView({ block: 'nearest', behavior: reduz ? 'auto' : 'smooth' });
    };
    el.focar = function (valor) { var b = grade.querySelector('[data-valor="' + CSS.escape(valor) + '"]'); if (b) b.focus(); return !!b; };
    return el;
  }

  // ---------------------------------------------------------------- campo de quantidade (− e +, digitação, limites sempre visíveis)
  function campoQuantidade(op) {
    var id = op.id || novoId('qtd'), ajudaId = id + '-ajuda', erroId = id + '-erro';
    var rot = (op.rotulo || 'Quantidade');
    var el = document.createElement('div');
    el.className = 'campo';
    el.innerHTML = '<label class="campo__rotulo" for="' + id + '">' + esc(rot) + '</label>' +
      '<div class="quantidade-campo">' +
      ' <button type="button" class="botao-icone" data-menos aria-label="Diminuir ' + esc(rot.toLowerCase()) + '" aria-controls="' + id + '">' + icone('menos') + '</button>' +
      ' <input id="' + id + '" type="text" inputmode="numeric" autocomplete="off" aria-describedby="' + ajudaId + '">' +
      ' <button type="button" class="botao-icone" data-mais aria-label="Aumentar ' + esc(rot.toLowerCase()) + '" aria-controls="' + id + '">' + icone('mais') + '</button>' +
      '</div>' +
      '<p class="campo__ajuda" id="' + ajudaId + '"></p>' +
      '<p class="campo__erro" id="' + erroId + '">' + icone('erro') + '<span></span></p>';
    var inp = el.querySelector('input'), menos = el.querySelector('[data-menos]'), mais = el.querySelector('[data-mais]'), caixa = el.querySelector('.quantidade-campo');
    var cfg = { min: op.min, max: op.max, passo: op.passo || 1, valores: op.valores || null, ajuda: op.ajuda };
    var erroAtual = null;
    inp.value = op.valor;

    function passoDe(v, dir) {
      if (cfg.valores) {
        var maiores = cfg.valores.filter(function (x) { return dir > 0 ? x > v : x < v; });
        return maiores.length ? (dir > 0 ? maiores[0] : maiores[maiores.length - 1]) : (dir > 0 ? cfg.valores[cfg.valores.length - 1] : cfg.valores[0]);
      }
      var p = cfg.passo, alvo = v % p === 0 ? v + dir * p : (dir > 0 ? Math.ceil(v / p) * p : Math.floor(v / p) * p); // um múltiplo inválido vai para o múltiplo válido na direção do clique
      return Math.min(Math.max(alvo, cfg.min), cfg.max);
    }
    function erro(msg, acaoHtml) {
      erroAtual = msg;
      el.classList.toggle('campo--erro', !!msg);
      inp.setAttribute('aria-invalid', msg ? 'true' : 'false');
      inp.setAttribute('aria-describedby', ajudaId + (msg ? ' ' + erroId : ''));
      el.querySelector('#' + erroId + ' span').innerHTML = msg ? esc(msg) + (acaoHtml ? ' ' + acaoHtml : '') : '';
      if (msg) anunciar(msg);
      if (op.aoErro) op.aoErro(msg);
    }
    function validar(v) {
      if (!/^\d+$/.test(String(v).trim())) return { msg: 'Digite só números.' };
      v = Number(v);
      if (v > cfg.max) return { msg: op.mensagemAcima ? op.mensagemAcima(cfg.max, v) : 'O máximo é ' + cfg.max + ' unidades.', acao: op.acaoAcima ? op.acaoAcima(v) : null };
      if (v < cfg.min) return { msg: 'O mínimo é ' + cfg.min + ' unidades.' };
      if (cfg.valores && cfg.valores.indexOf(v) < 0) return { msg: 'Escolha uma destas quantidades: ' + cfg.valores.join(', ') + '.' };
      if (cfg.passo > 1 && v % cfg.passo !== 0) return { msg: 'Use múltiplos de ' + cfg.passo + ' (por exemplo ' + Math.floor(v / cfg.passo) * cfg.passo + ' ou ' + Math.ceil(v / cfg.passo) * cfg.passo + ').' };
      return null;
    }
    function extremos() {
      var v = Number(inp.value), travada = cfg.min === cfg.max;
      menos.setAttribute('aria-disabled', String(travada || v <= cfg.min));
      mais.setAttribute('aria-disabled', String(travada || v >= cfg.max));
      caixa.classList.toggle('quantidade-campo--travado', travada);
      inp.readOnly = travada;
    }
    function aplicarConfig() {
      el.querySelector('.campo__ajuda').innerHTML = cfg.ajuda || (cfg.valores ? 'Quantidades disponíveis: ' + cfg.valores.join(', ') + '.' : 'De ' + cfg.min + ' a ' + cfg.max + (cfg.passo > 1 ? ', em múltiplos de ' + cfg.passo : '') + '.');
      extremos();
    }
    function emitir(v, origem) {
      var r = validar(v); erro(r && r.msg, r && r.acao); extremos();
      if (!r && op.aoMudar) op.aoMudar(Number(v), origem);
    }
    menos.addEventListener('click', function () { if (menos.getAttribute('aria-disabled') === 'true') return; var v = passoDe(Number(inp.value) || cfg.min, -1); inp.value = v; anunciar(rot + ': ' + v); emitir(v, 'botao'); });
    mais.addEventListener('click', function () { if (mais.getAttribute('aria-disabled') === 'true') return; var v = passoDe(Number(inp.value) || cfg.min, 1); inp.value = v; anunciar(rot + ': ' + v); emitir(v, 'botao'); });
    var t = null;
    inp.addEventListener('input', function () { clearTimeout(t); t = setTimeout(function () { emitir(inp.value, 'digitacao'); }, 300); });
    inp.addEventListener('change', function () { clearTimeout(t); emitir(inp.value, 'digitacao'); });
    aplicarConfig();
    el.configurar = function (novo) { Object.assign(cfg, novo); aplicarConfig(); };
    el.definir = function (v) { inp.value = v; erro(null); extremos(); };
    el.valido = function () { return !erroAtual && !validar(inp.value); };
    el.input = inp;
    return el;
  }

  // ---------------------------------------------------------------- CEP com máscara (00000-000)
  function campoCep(op) {
    var id = op.id || novoId('cep'), ajudaId = id + '-ajuda', erroId = id + '-erro';
    var el = document.createElement('div'); el.className = 'campo';
    el.innerHTML = '<label class="campo__rotulo" for="' + id + '">' + esc(op.rotulo || 'CEP') + '</label>' +
      '<div class="linha-campo"><input class="entrada entrada--cep" id="' + id + '" type="text" inputmode="numeric" autocomplete="postal-code" maxlength="9" placeholder="00000-000" aria-describedby="' + ajudaId + '">' +
      (op.botao ? '<button type="button" class="botao botao--secundario" data-cep-ok>' + esc(op.botao) + '</button>' : '') + '</div>' +
      '<p class="campo__ajuda" id="' + ajudaId + '">' + esc(op.ajuda || 'Só os 8 números; o traço entra sozinho.') + '</p>' +
      '<p class="campo__erro" id="' + erroId + '">' + icone('erro') + '<span></span></p>';
    var inp = el.querySelector('input');
    if (op.valor) inp.value = op.valor;
    function erro(msg) {
      el.classList.toggle('campo--erro', !!msg); inp.setAttribute('aria-invalid', msg ? 'true' : 'false');
      inp.setAttribute('aria-describedby', ajudaId + (msg ? ' ' + erroId : '')); el.querySelector('#' + erroId + ' span').textContent = msg || '';
      if (msg) anunciar(msg);
    }
    function enviar(focar) {
      var d = inp.value.replace(/\D/g, '');
      // só Enter ou o clique no botão devolvem o foco ao campo com erro; o blur valida sem prender o teclado
      if (d.length !== 8) { erro('O CEP tem 8 números; ' + (d.length ? 'faltam ' + (8 - d.length) : 'digite os 8') + '.'); if (focar) inp.focus(); return; }
      erro(null); if (op.aoEnviar) op.aoEnviar(d.slice(0, 5) + '-' + d.slice(5));
    }
    inp.addEventListener('input', function () {
      var d = inp.value.replace(/\D/g, '').slice(0, 8);
      inp.value = d.length > 5 ? d.slice(0, 5) + '-' + d.slice(5) : d;
      if (d.length === 8 && el.classList.contains('campo--erro')) erro(null);
      if (d.length === 8 && !op.botao) enviar(false);  // sem botão (endereço do checkout): calcula ao completar
    });
    if (!op.botao) inp.addEventListener('blur', function () { if (inp.value) enviar(false); });
    var b = el.querySelector('[data-cep-ok]'); if (b) b.addEventListener('click', function () { enviar(true); });
    inp.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); enviar(true); } });
    el.erro = erro; el.input = inp;
    return el;
  }

  // ---------------------------------------------------------------- carrossel com "peek" (sem depender de arrastar)
  function carrossel(op) {
    var id = op.id || novoId('carrossel'), tag = op.tagTitulo || 'h2';
    var el = document.createElement('section');
    el.className = 'carrossel' + (op.viraGrade ? ' carrossel--vira-grade' : '');
    el.setAttribute('aria-labelledby', id + '-titulo');
    el.innerHTML = '<div class="carrossel__topo"><' + tag + ' class="titulo-3 carrossel__titulo" id="' + id + '-titulo">' + esc(op.titulo) + '</' + tag + '>' +
      '<div class="carrossel__botoes"><button type="button" class="botao-icone botao-icone--borda" data-ant aria-controls="' + id + '" aria-label="' + esc(op.titulo) + ': anteriores">' + icone('seta-esq') + '</button>' +
      '<button type="button" class="botao-icone botao-icone--borda" data-prox aria-controls="' + id + '" aria-label="' + esc(op.titulo) + ': próximos">' + icone('seta-dir') + '</button></div></div>' +
      '<ul class="carrossel__trilho" id="' + id + '" aria-label="' + esc(op.titulo) + '"></ul>';
    var trilho = el.querySelector('ul'), ant = el.querySelector('[data-ant]'), prox = el.querySelector('[data-prox]');
    (op.itens || []).forEach(function (h) { var li = document.createElement('li'); if (typeof h === 'string') li.innerHTML = h; else li.appendChild(h); trilho.appendChild(li); });
    function mover(dir, b) {
      if (b.getAttribute('aria-disabled') === 'true') return;
      var w = trilho.querySelector('li') ? trilho.querySelector('li').getBoundingClientRect().width + 12 : 200;
      trilho.scrollBy({ left: dir * w, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }
    ant.addEventListener('click', function () { mover(-1, ant); });
    prox.addEventListener('click', function () { mover(1, prox); });
    var pendente = false;
    function estadoBotoes() {
      pendente = false;
      var rola = trilho.scrollWidth > trilho.clientWidth + 4;
      if (rola) trilho.setAttribute('tabindex', '0'); else trilho.removeAttribute('tabindex'); // sem parada de Tab fantasma quando vira grade
      ant.setAttribute('aria-disabled', String(!rola || trilho.scrollLeft <= 4));
      prox.setAttribute('aria-disabled', String(!rola || trilho.scrollLeft + trilho.clientWidth >= trilho.scrollWidth - 4));
    }
    var agendar = function () { if (!pendente) { pendente = true; raf(estadoBotoes); } };
    trilho.addEventListener('scroll', agendar, { passive: true });
    var obs = window.ResizeObserver ? new ResizeObserver(agendar) : null; if (obs) obs.observe(trilho);
    trilho.addEventListener('focusin', function (ev) { if (ev.target !== trilho) ev.target.scrollIntoView({ block: 'nearest', inline: 'nearest' }); });
    setTimeout(agendar, 0);
    el.trilho = trilho; el.desligar = function () { if (obs) obs.disconnect(); };
    return el;
  }

  // ---------------------------------------------------------------- barra fixa inferior com resumo expansível (abaixo de 1024 px)
  function barraFixa(op) {
    op = op || {};
    var el = document.createElement('div');
    el.className = 'barra-fixa barra-fixa--so-celular';
    el.setAttribute('role', 'region'); el.setAttribute('aria-label', op.rotulo || 'Resumo do pedido');
    el.innerHTML = '<div class="container barra-fixa__linha"><div class="barra-fixa__resumo">' +
      '<span class="barra-fixa__total" data-total></span><span class="barra-fixa__info" data-info></span>' +
      '<button type="button" class="barra-fixa__abrir" aria-expanded="false" aria-haspopup="dialog" data-abrir-resumo>' + icone('seta-baixo') + ' Ver resumo</button></div>' +
      '<div data-acao></div></div>';
    var abrir = el.querySelector('[data-abrir-resumo]');
    abrir.addEventListener('click', function () {
      var tit = typeof op.tituloResumo === 'function' ? op.tituloResumo() : (op.tituloResumo || 'Resumo');
      drawer({
        titulo: tit, lado: 'baixo', gatilho: abrir,
        conteudo: op.detalhes ? op.detalhes() : '',
        rodape: op.rodapeResumo ? op.rodapeResumo() : null,
        aoAbrir: op.aoAbrirResumo,
        aoFechar: op.aoFecharResumo
      });
    });
    var ultima = null;
    var medir = function () {
      var h = el.isConnected && getComputedStyle(el).display !== 'none' ? el.offsetHeight : 0;
      if (h !== ultima) { ultima = h; document.documentElement.style.setProperty('--altura-barra-fixa', h + 'px'); }
    };
    var obs = window.ResizeObserver ? new ResizeObserver(medir) : null;
    el.atualizar = function (d) {
      el.querySelector('[data-total]').textContent = d.total || '';
      el.querySelector('[data-info]').textContent = d.info || '';
      var a = el.querySelector('[data-acao]');
      if (d.acao !== undefined) {
        if (typeof d.acao === 'string') { a.innerHTML = d.acao; }
        else if (d.acao && d.acao.parentNode !== a) { a.innerHTML = ''; a.appendChild(d.acao); }
        else if (!d.acao) { a.innerHTML = ''; }
      }
    };
    // montar e medir no mesmo quadro: o espaço da barra é reservado sem salto de layout
    el.montar = function (pai) { (pai || op.dentro || document.body).appendChild(el); medir(); if (obs) obs.observe(el); return el; };
    el.remover = function () { if (obs) obs.disconnect(); el.remove(); ultima = null; document.documentElement.style.setProperty('--altura-barra-fixa', '0px'); };
    if (op.dados) el.atualizar(op.dados);
    return el;
  }

  PG.Componentes.grupoOpcoes = grupoOpcoes;
  PG.Componentes.campoQuantidade = campoQuantidade;
  PG.Componentes.campoCep = campoCep;
  PG.Componentes.carrossel = carrossel;
  PG.Componentes.barraFixa = barraFixa;
})();
