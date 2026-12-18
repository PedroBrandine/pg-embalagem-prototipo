/* Admin do catálogo: ferramentas comuns a todas as telas (lista, editor, preços, loja). Carregue antes da tela (js/app.js já faz isso).
   Depende de js/admin-dados.js (PG.Admin) e de js/componentes.js (modal, alerta, ícones).

   PG.AdminUI
     barra(ativo)            -> HTMLElement. Barra do admin (logo + "Catálogo", Produtos · Preços · Loja, perfil e "Ver loja"), com "Pular para o conteúdo".
                                ativo: 'produtos' | 'precos' | 'loja' | '' (marca o link com aria-current). Coloque como primeiro filho do <main>.
     entrarModo()            -> põe body.modo-admin (css/admin.css esconde cabeçalho, rodapé, WhatsApp e cookies da loja) e tira ao sair da rota.
                                Toda tela do admin chama no início do render. sairModo() tira na mão.
     seletorPerfil()         -> HTMLElement: "Perfil" + select Dono/Equipe. Ao trocar: grava, dispara o evento 'pg:admin-perfil' no document e redesenha a rota.
     telaPerfil(main)        -> desenha a escolha de perfil dentro de main e devolve { titulo, descricao } (retorne isto do render).
                                Uso: if (!PG.Admin.perfil()) return PG.AdminUI.telaPerfil(main);
     selo(status)            -> HTML do selo de status ('publicado' | 'alterado' | 'rascunho' | 'arquivado'); sempre com texto.
     seloVenda(venda)        -> HTML do selo 'online' | 'orcamento'. seloRevisao() -> selo "Em revisão".
     formatarPreco(n)        -> '1.234,56' (sem R$; vazio para null). moeda(n) -> 'R$ 1.234,56'. lerPreco(texto) -> número ou null.
     data(iso)               -> '18/12/2026 14:35'. nomeCategoria(slug) -> nome. esc(texto), icone(nome), h(html) -> primeiro elemento.
     pode(acao)              -> bool pelo perfil: 'precos' | 'publicar' | 'arquivar' | 'loja' | 'restaurar' (só o Dono).
     confirmar({ titulo, texto, rotulo, perigo }) -> Promise<boolean>. Modal de confirmação (Esc e Cancelar devolvem false).
     escolherFoto({ titulo, envio, aoEscolher(arquivo) }) -> abre a biblioteca de fotos (e, com envio:true, o envio de arquivo, já reduzido a 960 px).
     anunciar(texto)         -> aviso para leitor de tela (região aria-live geral da loja).
     resumoErros(lista)      -> HTML de um alerta de erro com links para os campos: lista = [{ campo, mensagem, alvo? }]; alvo = id do elemento.
     campoComErro(el, msg)   -> liga o erro ao campo (classe campo--erro, aria-invalid, aria-describedby) dentro de um .campo; campoSemErro(el) limpa. */
window.PG = window.PG || {};
(function () {
  'use strict';
  var C = function () { return PG.Componentes; };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var icone = function (n) { return C() && C().icone ? C().icone(n) : ''; };
  function h(html) { var t = document.createElement('template'); t.innerHTML = String(html).trim(); return t.content.firstElementChild; }

  // ---------------------------------------------------------------- modo admin
  function entrarModo() {
    document.body.classList.add('modo-admin');
    if (PG.App && PG.App.aoSairDaRota) PG.App.aoSairDaRota(sairModo);
  }
  function sairModo() { document.body.classList.remove('modo-admin'); }

  // ---------------------------------------------------------------- formatação
  var nf = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  var nfMoeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  var fmtData = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });
  function formatarPreco(n) { return n == null || n === '' || !isFinite(Number(n)) ? '' : nf.format(Number(n)); }
  function moeda(n) { return n == null || !isFinite(Number(n)) ? '' : nfMoeda.format(Number(n)).replace(/ /g, ' '); }
  function lerPreco(t) { return PG.Admin && PG.Admin.precos ? PG.Admin.precos.lerPreco(t) : null; }
  function data(iso) { if (!iso) return ''; var d = new Date(iso); return isNaN(d) ? '' : fmtData.format(d).replace(',', ''); }
  function nomeCategoria(slug) {
    var c = PG.Admin ? PG.Admin.loja().categorias.filter(function (x) { return x.slug === slug; })[0] : null;
    return c ? c.nome : slug;
  }
  function anunciar(t) { if (C() && C().anunciar) C().anunciar(t); }

  // ---------------------------------------------------------------- selos (sempre com texto, nunca só cor)
  var STATUS = {
    publicado: ['selo--sucesso', 'Publicado'],
    alterado: ['selo--aviso', 'Alterações não publicadas'],
    rascunho: ['selo--neutro', 'Rascunho'],
    arquivado: ['selo--neutro selo--arquivado', 'Arquivado']
  };
  function selo(status) { var s = STATUS[status] || STATUS.rascunho; return '<span class="selo ' + s[0] + '">' + s[1] + '</span>'; }
  function seloVenda(v) { return v === 'online' ? '<span class="selo selo--info">Compra online</span>' : '<span class="selo selo--neutro">Sob orçamento</span>'; }
  function seloRevisao() { return '<span class="selo selo--info">Em revisão</span>'; }

  // ---------------------------------------------------------------- perfil
  function pode(acao) {
    var p = PG.Admin && PG.Admin.perfil();
    if (acao === 'editar') return !!p;
    return p === 'dono';
  }
  function seletorPerfil() {
    var atual = PG.Admin.perfil() || 'dono';
    var el = h('<div class="admin-perfil"><label class="admin-perfil__rotulo" for="admin-perfil-sel">Perfil</label>' +
      '<select class="entrada admin-perfil__select" id="admin-perfil-sel"><option value="dono">Dono</option><option value="equipe">Equipe</option></select></div>');
    var sel = el.querySelector('select');
    sel.value = atual;
    sel.addEventListener('change', function () {
      PG.Admin.definirPerfil(sel.value);
      anunciar('Perfil alterado para ' + PG.Admin.rotuloPerfil(sel.value) + '.');
      document.dispatchEvent(new CustomEvent('pg:admin-perfil', { detail: { perfil: sel.value } }));
      PG.Rotas.ir(location.hash || '#/admin');
    });
    return el;
  }

  var LINKS = [['produtos', 'Produtos', '#/admin'], ['precos', 'Preços', '#/admin/precos'], ['loja', 'Loja', '#/admin/loja']];
  function barra(ativo) {
    var el = h(
      '<header class="admin-barra">' +
      '<a class="pular-link" href="#conteudo" data-pular>Pular para o conteúdo</a>' +
      '<div class="admin-barra__linha">' +
      ' <a class="admin-barra__marca" href="#/admin"><img src="img/pg-logo.jpg" alt="PG Embalagem" width="88" height="42"><span class="admin-barra__nome">Catálogo</span></a>' +
      ' <nav class="admin-barra__nav" aria-label="Admin do catálogo"><ul>' +
      LINKS.map(function (l) { return '<li><a href="' + l[2] + '"' + (l[0] === ativo ? ' aria-current="page"' : '') + '>' + l[1] + '</a></li>'; }).join('') +
      ' </ul></nav>' +
      ' <div class="admin-barra__lado"><span data-seletor-perfil></span>' +
      '  <a class="admin-barra__loja" href="#/">Ver loja</a></div>' +
      '</div></header>'
    );
    el.querySelector('[data-seletor-perfil]').replaceWith(seletorPerfil());
    return el;
  }

  function telaPerfil(main) {
    main.innerHTML = '';
    main.appendChild(h(
      '<div class="container admin-corpo admin-perfil-tela">' +
      ' <a class="admin-perfil-tela__marca" href="#/" aria-label="PG Embalagem, voltar para a loja"><img src="img/pg-logo.jpg" alt="" width="132" height="63"></a>' +
      ' <h1>Catálogo da PG Embalagem</h1>' +
      ' <p class="admin-perfil-tela__texto">Escolha como você vai usar o catálogo.</p>' +
      ' <div class="admin-perfil-tela__grade">' +
      '  <section class="admin-cartao" aria-labelledby="perfil-dono"><h2 class="admin-cartao__titulo" id="perfil-dono">Dono</h2>' +
      '   <p>Faz tudo: edita produtos, preços e a loja, publica e arquiva.</p>' +
      '   <button type="button" class="botao botao--primario" data-perfil="dono">Entrar como Dono</button></section>' +
      '  <section class="admin-cartao" aria-labelledby="perfil-equipe"><h2 class="admin-cartao__titulo" id="perfil-equipe">Equipe</h2>' +
      '   <p>Edita vitrine, fotos e textos e envia para revisão. Não altera preços e não publica.</p>' +
      '   <button type="button" class="botao botao--secundario" data-perfil="equipe">Entrar como Equipe</button></section>' +
      ' </div>' +
      C().alerta('info', 'Nota do protótipo', 'No site de verdade, cada pessoa entra com login e senha e o perfil vem da conta. Aqui você escolhe direto, só para testar.') +
      ' <p><a href="#/">Voltar para a loja</a></p>' +
      '</div>'
    ));
    main.querySelector('.admin-perfil-tela').addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-perfil]'); if (!b) return;
      PG.Admin.definirPerfil(b.getAttribute('data-perfil'));
      anunciar('Entrou como ' + PG.Admin.rotuloPerfil() + '.');
      PG.Rotas.ir(location.hash || '#/admin');
    });
    return { titulo: 'Entrar no catálogo', descricao: 'Escolha o perfil para editar o catálogo da loja.' };
  }

  // ---------------------------------------------------------------- confirmação (modal)
  function confirmar(op) {
    return new Promise(function (resolve) {
      var feito = false;
      function fim(v) { if (!feito) { feito = true; resolve(v); } }
      var rodape = document.createElement('div');
      rodape.style.display = 'contents';
      rodape.innerHTML = '<button type="button" class="botao botao--secundario" data-cancelar>Cancelar</button>' +
        '<button type="button" class="botao botao--primario' + (op.perigo ? ' botao--perigo' : '') + '" data-ok>' + esc(op.rotulo || 'Confirmar') + '</button>';
      var m = C().modal({ titulo: op.titulo, conteudo: '<p>' + esc(op.texto) + '</p>', rodape: rodape, focoInicial: '[data-cancelar]', aoFechar: function () { fim(false); } });
      rodape.querySelector('[data-cancelar]').addEventListener('click', function () { m.fechar(); });
      rodape.querySelector('[data-ok]').addEventListener('click', function () { fim(true); m.fechar(true); });
    });
  }

  // ---------------------------------------------------------------- escolha de foto (biblioteca e envio)
  function escolherFoto(op) {
    op = op || {};
    var lib = PG.Admin.fotos.biblioteca(), grupos = [], porGrupo = {};
    lib.forEach(function (f) { if (!porGrupo[f.grupo]) { porGrupo[f.grupo] = []; grupos.push(f.grupo); } porGrupo[f.grupo].push(f); });
    var corpo = document.createElement('div');
    var idNome = 'foto-' + Math.random().toString(36).slice(2, 7);
    corpo.innerHTML =
      (op.envio ? '<div class="campo"><label class="campo__rotulo" for="' + idNome + '-arq">Enviar uma foto do computador</label>' +
        '<input class="entrada" type="file" id="' + idNome + '-arq" accept="image/*" aria-describedby="' + idNome + '-ajuda">' +
        '<p class="campo__ajuda" id="' + idNome + '-ajuda">A foto é reduzida para no máximo 960 px antes de ser guardada neste navegador.</p>' +
        '<p class="campo__erro" id="' + idNome + '-erro" role="alert"></p></div><h3 class="admin-fotos__grupo">Ou escolha da biblioteca</h3>' : '') +
      '<form class="admin-fotos" data-fotos>' +
      grupos.map(function (g) {
        return '<fieldset class="admin-fotos__conjunto"><legend class="admin-fotos__grupo">' + esc(g) + '</legend><div class="admin-fotos__grade">' +
          porGrupo[g].map(function (f) {
            return '<label class="admin-foto-opcao"><input type="radio" name="foto" value="' + esc(f.nome) + '" class="visualmente-oculto">' +
              '<span class="admin-foto-opcao__quadro"><img src="' + esc(f.miniatura) + '" alt="" width="120" height="120" loading="lazy" decoding="async"></span>' +
              '<span class="admin-foto-opcao__nome">' + esc(f.nome) + '</span></label>';
          }).join('') + '</div></fieldset>';
      }).join('') + '</form>';
    var rodape = document.createElement('div');
    rodape.style.display = 'contents';
    rodape.innerHTML = '<button type="button" class="botao botao--secundario" data-cancelar>Cancelar</button><button type="button" class="botao botao--primario" data-usar disabled>Usar esta foto</button>';
    var m = C().modal({ titulo: op.titulo || 'Escolher foto', conteudo: corpo, rodape: rodape });
    m.el.querySelector('.painel').classList.add('painel--larga');
    var usar = rodape.querySelector('[data-usar]');
    corpo.addEventListener('change', function (ev) { if (ev.target.name === 'foto') usar.disabled = false; });
    rodape.querySelector('[data-cancelar]').addEventListener('click', function () { m.fechar(); });
    usar.addEventListener('click', function () {
      var r = corpo.querySelector('input[name="foto"]:checked'); if (!r) return;
      m.fechar(true);
      if (op.aoEscolher) op.aoEscolher(r.value);
    });
    if (op.envio) {
      var arq = corpo.querySelector('input[type="file"]'), erro = corpo.querySelector('#' + idNome + '-erro');
      arq.addEventListener('change', function () {
        erro.textContent = '';
        if (!arq.files || !arq.files[0]) return;
        PG.Admin.fotos.reduzir(arq.files[0]).then(function (url) { m.fechar(true); if (op.aoEscolher) op.aoEscolher(url); })
          .catch(function (e) { erro.textContent = e.message; });
      });
    }
    return m;
  }

  // ---------------------------------------------------------------- erros de formulário
  function resumoErros(lista) {
    if (!lista || !lista.length) return '';
    return '<div class="alerta alerta--erro admin-resumo-erros" role="alert" tabindex="-1" data-resumo-erros>' + icone('erro') +
      '<div><p class="alerta__titulo">Revise ' + (lista.length === 1 ? 'este campo' : 'estes ' + lista.length + ' campos') + ' antes de continuar</p><ul>' +
      lista.map(function (e) { return '<li>' + (e.alvo ? '<a href="#" data-ir-campo="' + esc(e.alvo) + '">' + esc(e.mensagem) + '</a>' : esc(e.mensagem)) + '</li>'; }).join('') +
      '</ul></div></div>';
  }
  function campoComErro(el, msg) {
    var campo = el.closest('.campo'); if (!campo) return;
    campo.classList.add('campo--erro');
    var id = el.id + '-erro', p = campo.querySelector('#' + id);
    if (!p) { p = document.createElement('p'); p.className = 'campo__erro'; p.id = id; campo.appendChild(p); }
    p.innerHTML = icone('erro') + '<span></span>'; p.lastChild.textContent = msg;
    el.setAttribute('aria-invalid', 'true');
    var d = (el.getAttribute('aria-describedby') || '').split(' ').filter(Boolean);
    if (d.indexOf(id) < 0) d.push(id);
    el.setAttribute('aria-describedby', d.join(' '));
  }
  function campoSemErro(el) {
    var campo = el.closest('.campo'); if (!campo) return;
    campo.classList.remove('campo--erro');
    var id = el.id + '-erro', p = campo.querySelector('#' + id);
    if (p) p.remove();
    el.removeAttribute('aria-invalid');
    var d = (el.getAttribute('aria-describedby') || '').split(' ').filter(function (x) { return x && x !== id; });
    if (d.length) el.setAttribute('aria-describedby', d.join(' ')); else el.removeAttribute('aria-describedby');
  }
  // links do resumo de erros levam ao campo
  document.addEventListener('click', function (ev) {
    var a = ev.target.closest && ev.target.closest('[data-ir-campo]'); if (!a) return;
    ev.preventDefault();
    var alvo = document.getElementById(a.getAttribute('data-ir-campo'));
    if (alvo) { alvo.scrollIntoView({ block: 'center' }); alvo.focus(); }
  });

  PG.AdminUI = {
    esc: esc, icone: icone, h: h, barra: barra, entrarModo: entrarModo, sairModo: sairModo, seletorPerfil: seletorPerfil, telaPerfil: telaPerfil,
    selo: selo, seloVenda: seloVenda, seloRevisao: seloRevisao, formatarPreco: formatarPreco, moeda: moeda, lerPreco: lerPreco, data: data,
    nomeCategoria: nomeCategoria, pode: pode, confirmar: confirmar, escolherFoto: escolherFoto, anunciar: anunciar,
    resumoErros: resumoErros, campoComErro: campoComErro, campoSemErro: campoSemErro
  };
})();
