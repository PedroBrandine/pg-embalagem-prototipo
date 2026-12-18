/* Admin do catálogo, tela "Preços" (#/admin/precos): o caminho da planilha em 4 passos e o reajuste em massa.
   Nada vai direto para a loja: tudo grava no rascunho dos produtos e só vale depois de publicar.
   Usa só PG.Admin (js/admin-dados.js) e PG.AdminUI (js/telas/admin-comum.js). Estilos em css/admin-loja.css. */
(function () {
  'use strict';
  var U = function () { return PG.AdminUI; };
  var A = function () { return PG.Admin; };
  var esc = function (s) { return U().esc(s); };
  var D = document;

  var LIMITE_VARIACAO = 30;    // % acima da qual a linha pede conferência
  var LIMITE_LINHAS = 200;     // linhas mostradas na tabela de diferenças (todas são aplicadas)
  var EXPLICA_EQUIPE = 'Alterar preços muda o valor que o cliente paga, então só o perfil Dono aplica. Você pode baixar o modelo e conferir a planilha; para aplicar, peça ao Dono ou troque o perfil no alto da página.';

  function plural(n, um, varios) { return n + ' ' + (n === 1 ? um : varios); }
  function numero(n) { return Number(n).toLocaleString('pt-BR'); }
  function pct(v) { return (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(1).replace('.', ',') + '%'; }
  function precoOuTraco(v) { return v == null ? 'Sem preço' : U().moeda(v); }

  // ---------------------------------------------------------------- tabelas
  function celulaVariacao(d) {
    if (d.de == null) return '<span class="selo selo--info">Preço novo</span>';
    if (d.para == null) return '<span class="selo selo--neutro">Preço removido</span>';
    if (Math.abs(d.variacao) > LIMITE_VARIACAO) {
      return '<span class="precos-variacao precos-variacao--alta">' + pct(d.variacao) + '</span> <span class="selo selo--aviso">Acima de ' + LIMITE_VARIACAO + '%: confira</span>';
    }
    return '<span class="precos-variacao">' + pct(d.variacao) + '</span>';
  }
  function tabelaDiferencas(difs, legenda) {
    var vistas = difs.slice(0, LIMITE_LINHAS);
    var linhas = vistas.map(function (d) {
      var alta = d.de != null && d.para != null && Math.abs(d.variacao) > LIMITE_VARIACAO;
      return '<tr role="row"' + (alta ? ' class="precos-linha--alta"' : '') + '>' +
        '<th role="rowheader" scope="row" class="precos-produto">' + esc(d.produto_nome || d.produto) + '</th>' +
        '<td role="cell" data-rotulo="SKU"><span class="precos-sku">' + esc(d.sku) + '</span></td>' +
        '<td role="cell" data-rotulo="Quantidade" class="precos-num">' + numero(d.quantidade) + '</td>' +
        '<td role="cell" data-rotulo="Preço atual" class="precos-num">' + esc(precoOuTraco(d.de)) + '</td>' +
        '<td role="cell" data-rotulo="Preço novo" class="precos-num">' + esc(precoOuTraco(d.para)) + '</td>' +
        '<td role="cell" data-rotulo="Variação" class="precos-var-celula">' + celulaVariacao(d) + '</td></tr>';
    }).join('');
    return '<div class="admin-tabela-rolagem" role="region" aria-label="' + esc(legenda) + '" tabindex="0">' +
      '<table class="admin-tabela admin-tabela--simples precos-tabela" role="table"><caption class="visualmente-oculto">' + esc(legenda) + '</caption>' +
      '<thead><tr role="row"><th role="columnheader" scope="col">Produto</th><th role="columnheader" scope="col">SKU</th>' +
      '<th role="columnheader" scope="col" class="precos-num">Quantidade</th><th role="columnheader" scope="col" class="precos-num">Preço atual</th>' +
      '<th role="columnheader" scope="col" class="precos-num">Preço novo</th><th role="columnheader" scope="col">Variação</th></tr></thead>' +
      '<tbody role="rowgroup">' + linhas + '</tbody></table></div>' +
      (difs.length > vistas.length ? '<p class="campo__ajuda precos-corte">Mostrando as primeiras ' + vistas.length + ' de ' + numero(difs.length) + ' linhas. Todas serão aplicadas.</p>' : '');
  }
  function tabelaErros(erros) {
    return '<div class="admin-tabela-rolagem" role="region" aria-label="Linhas com erro" tabindex="0">' +
      '<table class="admin-tabela admin-tabela--simples" role="table"><caption class="visualmente-oculto">Linhas da planilha com erro</caption>' +
      '<thead><tr role="row"><th role="columnheader" scope="col">Linha</th><th role="columnheader" scope="col">O que corrigir</th></tr></thead><tbody role="rowgroup">' +
      erros.map(function (e) {
        return '<tr role="row"><th role="rowheader" scope="row" class="precos-num">' + esc(e.linha) + '</th><td role="cell">' + esc(e.mensagem) + '</td></tr>';
      }).join('') + '</tbody></table></div>';
  }
  function resumoDiferencas(difs) {
    var prods = {}, altas = 0, removidas = 0, novas = 0;
    difs.forEach(function (d) {
      prods[d.produto] = true;
      if (d.de == null) novas++; else if (d.para == null) removidas++; else if (Math.abs(d.variacao) > LIMITE_VARIACAO) altas++;
    });
    var n = Object.keys(prods).length;
    var t = plural(difs.length, 'preço muda', 'preços mudam') + ' em ' + plural(n, 'produto', 'produtos') + '.';
    if (altas) t += ' ' + plural(altas, 'variação passa', 'variações passam') + ' de ' + LIMITE_VARIACAO + '%: confira antes de aplicar.';
    if (novas) t += ' ' + plural(novas, 'preço é novo', 'preços são novos') + '.';
    if (removidas) t += ' ' + plural(removidas, 'preço será removido', 'preços serão removidos') + ' (a quantidade deixa de ser vendida).';
    return { texto: t, produtos: n, altas: altas };
  }

  // resultado de uma aplicação: "X produtos com preços novos em rascunho" e um link para cada editor
  function resultadoHtml(r, difs) {
    var cont = {};
    (difs || []).forEach(function (d) { cont[d.produto] = (cont[d.produto] || 0) + 1; });
    var itens = r.produtos.map(function (slug) {
      var o = A().obter(slug), nome = o && o.rascunho ? o.rascunho.nome : slug;
      return '<li><span class="precos-resultado__nome">' + esc(nome) + '</span> <span class="suave">(' + plural(cont[slug] || 0, 'alteração', 'alterações') + ')</span> ' +
        '<a class="botao botao--secundario botao--compacto" href="#/admin/produto/' + encodeURIComponent(slug) + '?aba=publicar">Revisar e publicar<span class="visualmente-oculto"> ' + esc(nome) + '</span></a></li>';
    }).join('');
    return PG.Componentes.alerta('sucesso', plural(r.produtos.length, 'produto com preços novos em rascunho', 'produtos com preços novos em rascunho'),
      plural(r.alteradas, 'preço gravado', 'preços gravados') + '. A loja continua mostrando os preços atuais até você publicar cada produto.' +
      '<ul class="precos-resultado">' + itens + '</ul>', '', 'role="status"');
  }

  function produtosOnline() {
    return A().listar().filter(function (l) { return l.venda === 'online' && l.status !== 'arquivado'; });
  }

  // ================================================================ tela
  function renderPrecos(main) {
    U().entrarModo();
    if (!A().perfil()) return U().telaPerfil(main);
    var dono = U().pode('precos');
    var online = produtosOnline();
    var csvModelo = A().precos.modeloCsv();
    var nLinhasModelo = Math.max(0, csvModelo.split('\r\n').length - 2);

    var raiz = U().h('<div class="container admin-corpo">' +
      '<div class="admin-topo"><h1>Preços</h1></div>' +
      '<p class="admin-intro">Atualize os preços de vários produtos de uma vez, por planilha ou por reajuste em percentual. Nada vai para a loja na hora: os preços novos entram no rascunho de cada produto e só valem depois de publicar.</p>' +
      (dono ? '' : PG.Componentes.alerta('info', 'Perfil Equipe: só consulta', esc(EXPLICA_EQUIPE))) +

      // passo 1
      '<section class="admin-cartao admin-passo" aria-labelledby="passo-1"><h2 class="admin-passo__titulo" id="passo-1">1. Baixar o modelo</h2>' +
      ' <p>O arquivo tem uma linha para cada variante e quantidade dos ' + plural(online.length, 'produto', 'produtos') + ' de compra online, com o preço atual do rascunho. Abra no Excel ou no Google Planilhas e altere só a coluna <strong>preco</strong>. Deixe o preço vazio para tirar aquela quantidade da venda.</p>' +
      ' <p class="campo__ajuda">Colunas: produto, sku, variante, quantidade, preco. Separador ponto e vírgula, preço com vírgula, acentos corretos no Excel.</p>' +
      ' <p><button type="button" class="botao botao--secundario" data-baixar>' + U().icone('download') + ' Baixar modelo CSV</button> <span class="suave" data-baixar-info>' + plural(nLinhasModelo, 'linha', 'linhas') + '</span></p>' +
      '</section>' +

      // passo 2
      '<section class="admin-cartao admin-passo" aria-labelledby="passo-2"><h2 class="admin-passo__titulo" id="passo-2">2. Colar ou enviar a planilha</h2>' +
      ' <div class="campo"><label class="campo__rotulo" for="pr-texto">Planilha colada</label>' +
      '  <textarea class="entrada precos-texto" id="pr-texto" rows="7" spellcheck="false" autocomplete="off" aria-describedby="pr-texto-aj"></textarea>' +
      '  <p class="campo__ajuda" id="pr-texto-aj">Copie as células no Excel ou no Google Planilhas e cole aqui. Aceita CSV com ponto e vírgula ou vírgula, e colunas coladas da planilha. Preços como 1.234,56, 1234.56 ou R$ 1.234,56.</p></div>' +
      ' <div class="campo"><label class="campo__rotulo" for="pr-arquivo">Ou envie um arquivo .csv</label>' +
      '  <input class="entrada" type="file" id="pr-arquivo" accept=".csv,.txt,text/csv,text/plain" aria-describedby="pr-arquivo-aj">' +
      '  <p class="campo__ajuda" id="pr-arquivo-aj">O arquivo é lido neste navegador e conferido no passo 3. Nada é enviado para a internet.</p></div>' +
      ' <p><button type="button" class="botao botao--secundario" data-conferir>Conferir a planilha</button></p>' +
      '</section>' +

      // passo 3
      '<section class="admin-cartao admin-passo" aria-labelledby="passo-3"><h2 class="admin-passo__titulo" id="passo-3">3. Conferir</h2>' +
      ' <div data-conferencia aria-live="polite"><p class="suave">Depois de colar ou enviar a planilha, as diferenças aparecem aqui antes de qualquer mudança.</p></div>' +
      '</section>' +

      // passo 4
      '<section class="admin-cartao admin-passo" aria-labelledby="passo-4"><h2 class="admin-passo__titulo" id="passo-4">4. Aplicar</h2>' +
      ' <p data-aplicar-texto>Confira a planilha no passo 3 para liberar este passo.</p>' +
      ' <p><button type="button" class="botao botao--primario" data-aplicar disabled aria-describedby="pr-aplicar-nota">Aplicar no rascunho</button></p>' +
      ' <p class="campo__ajuda" id="pr-aplicar-nota">' + (dono ? 'Os preços entram no rascunho dos produtos. Para a loja mostrar os preços novos, publique cada produto.' : esc(EXPLICA_EQUIPE)) + '</p>' +
      ' <div data-resultado-planilha aria-live="polite"></div>' +
      '</section>' +

      // reajuste
      '<section class="admin-cartao admin-passo" aria-labelledby="passo-rj"><h2 class="admin-passo__titulo" id="passo-rj">Reajuste em massa</h2>' +
      ' <p>Aumente ou reduza todos os preços dos produtos escolhidos por um percentual. Veja a prévia antes de aplicar.</p>' +
      ' <form class="precos-reajuste" data-reajuste novalidate>' +
      '  <div class="campo"><label class="campo__rotulo" for="rj-escopo">Produtos</label><select class="entrada" id="rj-escopo" name="escopo"></select></div>' +
      '  <div class="campo"><label class="campo__rotulo" for="rj-pct">Percentual</label><input class="entrada entrada--curta" type="text" id="rj-pct" name="pct" inputmode="decimal" autocomplete="off" aria-describedby="rj-pct-aj">' +
      '   <p class="campo__ajuda" id="rj-pct-aj">Use vírgula. Exemplos: 8 aumenta 8%; −5 reduz 5%.</p></div>' +
      '  <div class="campo"><label class="campo__rotulo" for="rj-arred">Arredondamento</label><select class="entrada" id="rj-arred" name="arred">' +
      '   <option value="0.01">Centavos (R$ 0,01)</option><option value="0.1">De 10 em 10 centavos (R$ 0,10)</option><option value="1">Real inteiro (R$ 1,00)</option></select></div>' +
      '  <div class="precos-reajuste__acao"><button type="submit" class="botao botao--secundario">Ver prévia do reajuste</button></div>' +
      ' </form>' +
      ' <div data-previa-reajuste aria-live="polite"></div>' +
      '</section>' +
      '</div>');
    main.appendChild(U().barra('precos'));
    main.appendChild(raiz);

    var estado = { difs: null };

    // ------------------------------------------------ passo 1
    raiz.querySelector('[data-baixar]').addEventListener('click', function () {
      var csv = '\ufeff' + A().precos.modeloCsv();   // BOM: o Excel abre com os acentos certos
      var url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
      var a = D.createElement('a'); a.href = url; a.download = 'modelo-precos-pg-embalagem.csv';
      D.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
      U().anunciar('Modelo CSV baixado com ' + plural(nLinhasModelo, 'linha', 'linhas') + '.');
    });

    // ------------------------------------------------ passos 2 a 4
    var texto = raiz.querySelector('#pr-texto'), arquivo = raiz.querySelector('#pr-arquivo');
    var conf = raiz.querySelector('[data-conferencia]'), btnAplicar = raiz.querySelector('[data-aplicar]'), txtAplicar = raiz.querySelector('[data-aplicar-texto]');
    var resPlanilha = raiz.querySelector('[data-resultado-planilha]');

    function limparConferencia() {
      estado.difs = null;
      btnAplicar.disabled = true;
      txtAplicar.textContent = 'Confira a planilha no passo 3 para liberar este passo.';
    }
    function conferir() {
      U().campoSemErro(texto);
      resPlanilha.innerHTML = '';
      if (!texto.value.trim()) {
        U().campoComErro(texto, 'Cole a planilha ou envie um arquivo .csv.');
        conf.innerHTML = '<p class="suave">Depois de colar ou enviar a planilha, as diferenças aparecem aqui antes de qualquer mudança.</p>';
        limparConferencia(); texto.focus();
        return;
      }
      var r = A().precos.ler(texto.value), html = '', htmlErros = '';
      var lidas = r.linhas.length;
      if (r.erros.length) {
        htmlErros = '<div class="alerta alerta--erro" role="alert">' + U().icone('erro') + '<div><p class="alerta__titulo">' + plural(r.erros.length, 'linha com erro', 'linhas com erro') +
          '</p><p>' + (r.diferencas.length ? 'As linhas com erro ficam de fora. As demais podem ser aplicadas.' : 'Corrija a planilha e confira de novo.') + '</p></div></div>' +
          '<h3 class="admin-subtitulo">Linhas com erro</h3>' + tabelaErros(r.erros);
      }
      if (r.diferencas.length) {
        var res = resumoDiferencas(r.diferencas);
        html += '<p class="precos-resumo' + (res.altas ? ' precos-resumo--alta' : '') + '"><strong>' + esc(res.texto) + '</strong> ' + plural(lidas, 'linha lida', 'linhas lidas') + '.</p>' +
          '<h3 class="admin-subtitulo">Diferenças encontradas</h3>' + tabelaDiferencas(r.diferencas, 'Diferenças entre os preços atuais e a planilha');
        estado.difs = r.diferencas;
        btnAplicar.disabled = !dono;
        txtAplicar.textContent = plural(r.diferencas.length, 'alteração pronta', 'alterações prontas') + ' para ir ao rascunho de ' + plural(res.produtos, 'produto', 'produtos') + '.' +
          (r.erros.length ? ' As linhas com erro não entram.' : '');
        btnAplicar.textContent = 'Aplicar ' + plural(r.diferencas.length, 'alteração', 'alterações') + ' no rascunho';
        U().anunciar(res.texto);
      } else {
        if (!r.erros.length) html += '<div class="alerta alerta--info">' + U().icone('info') + '<div><p class="alerta__titulo">Nenhum preço muda</p><p>A planilha tem ' + plural(lidas, 'linha', 'linhas') + ' e todas já batem com os preços atuais.</p></div></div>';
        limparConferencia();
        btnAplicar.textContent = 'Aplicar no rascunho';
        U().anunciar(r.erros.length ? plural(r.erros.length, 'linha com erro', 'linhas com erro') + ' na planilha.' : 'Nenhum preço muda.');
      }
      html += htmlErros;
      conf.innerHTML = html;
    }
    raiz.querySelector('[data-conferir]').addEventListener('click', conferir);
    texto.addEventListener('input', function () { U().campoSemErro(texto); });

    arquivo.addEventListener('change', function () {
      var f = arquivo.files && arquivo.files[0]; if (!f) return;
      U().campoSemErro(arquivo);
      function ler(codificacao, cb) { var fr = new FileReader(); fr.onload = function () { cb(String(fr.result)); }; fr.onerror = function () { U().campoComErro(arquivo, 'Não foi possível ler o arquivo.'); }; fr.readAsText(f, codificacao); }
      ler('utf-8', function (t) {
        // CSV salvo pelo Excel em português costuma vir em Windows-1252: se há caractere inválido, lê de novo nessa codificação
        if (t.indexOf('\ufffd') >= 0) { ler('windows-1252', function (t2) { texto.value = t2; conferir(); }); return; }
        texto.value = t; conferir();
      });
    });

    btnAplicar.addEventListener('click', function () {
      if (!estado.difs || !dono) return;
      var difs = estado.difs;
      var r = A().precos.aplicar(difs);
      if (!r.ok) { resPlanilha.innerHTML = PG.Componentes.alerta('erro', 'Não foi possível aplicar', esc(r.erro), '', 'role="alert"'); return; }
      resPlanilha.innerHTML = resultadoHtml(r, difs);
      limparConferencia();
      txtAplicar.textContent = 'Planilha aplicada ao rascunho.';
      btnAplicar.textContent = 'Aplicar no rascunho';
      conf.innerHTML = '<p class="suave">Planilha aplicada ao rascunho. Cole ou envie outra para conferir de novo.</p>';
      U().anunciar(plural(r.produtos.length, 'produto com preços novos em rascunho', 'produtos com preços novos em rascunho') + '.');
    });

    // ------------------------------------------------ reajuste
    var form = raiz.querySelector('[data-reajuste]'), previa = raiz.querySelector('[data-previa-reajuste]');
    var selEscopo = form.elements.escopo, campoPct = form.elements.pct, selArred = form.elements.arred;
    var porCat = {};
    online.forEach(function (l) { (porCat[l.categoria] = porCat[l.categoria] || []).push(l.slug); });
    selEscopo.innerHTML = '<option value="todos">Todos os produtos de compra online (' + online.length + ')</option>' +
      A().loja().categorias.filter(function (c) { return porCat[c.slug]; }).map(function (c) {
        return '<option value="cat:' + esc(c.slug) + '">Categoria ' + esc(c.nome) + ' (' + porCat[c.slug].length + ')</option>';
      }).join('');
    var reajuste = null;   // { slugs, pct, arred }

    function slugsDoEscopo() {
      var v = selEscopo.value;
      return v === 'todos' ? online.map(function (l) { return l.slug; }) : (porCat[v.replace(/^cat:/, '')] || []);
    }
    function nomesDe(slugs) { return slugs.map(function (s) { var o = A().obter(s); return o && o.rascunho ? o.rascunho.nome : s; }); }
    function invalidarPrevia() { reajuste = null; previa.innerHTML = ''; }
    [selEscopo, campoPct, selArred].forEach(function (el) {
      el.addEventListener('input', invalidarPrevia); el.addEventListener('change', invalidarPrevia);
    });
    campoPct.addEventListener('input', function () { U().campoSemErro(campoPct); });

    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      U().campoSemErro(campoPct);
      var bruto = campoPct.value.replace(/[\s ]/g, '').replace('−', '-').replace(',', '.').replace(/%$/, '');
      var valor = /^[+-]?\d+(\.\d+)?$/.test(bruto) ? Number(bruto) : NaN;
      var slugs = slugsDoEscopo();
      if (!isFinite(valor)) { U().campoComErro(campoPct, 'Informe o percentual, por exemplo 8 ou −5,5.'); campoPct.focus(); invalidarPrevia(); return; }
      if (!slugs.length) { previa.innerHTML = PG.Componentes.alerta('aviso', 'Nenhum produto escolhido', 'Não há produtos de compra online neste grupo.', '', 'role="alert"'); return; }
      var s = A().precos.simularReajuste(slugs, valor, Number(selArred.value));
      if (!s.ok) { U().campoComErro(campoPct, s.erro); campoPct.focus(); invalidarPrevia(); return; }
      reajuste = { slugs: slugs, pct: valor, arred: Number(selArred.value), difs: s.diferencas };
      if (!s.diferencas.length) {
        previa.innerHTML = PG.Componentes.alerta('info', 'O reajuste não muda nenhum preço', 'Com este percentual e este arredondamento, todos os preços ficam como estão.');
        return;
      }
      var res = resumoDiferencas(s.diferencas);
      previa.innerHTML = '<p class="precos-resumo' + (res.altas ? ' precos-resumo--alta' : '') + '"><strong>Prévia de ' + esc(pct(valor)) + ' em ' + esc(nomesDe(slugs).join(', ')) + ': ' + esc(res.texto) + '</strong></p>' +
        tabelaDiferencas(s.diferencas, 'Prévia do reajuste de ' + pct(valor)) +
        '<p class="precos-previa__acao"><button type="button" class="botao botao--secundario" data-aplicar-reajuste' + (dono ? '' : ' disabled aria-describedby="rj-nota"') + '>Aplicar ' + plural(s.diferencas.length, 'alteração', 'alterações') + ' no rascunho</button></p>' +
        '<p class="campo__ajuda" id="rj-nota">' + (dono ? 'Os preços entram no rascunho. Para a loja mostrar os preços novos, publique cada produto.' : esc(EXPLICA_EQUIPE)) + '</p>' +
        '<div data-resultado-reajuste aria-live="polite"></div>';
      U().anunciar('Prévia pronta: ' + res.texto);
    });
    previa.addEventListener('click', function (ev) {
      if (!ev.target.closest('[data-aplicar-reajuste]') || !reajuste || !dono) return;
      var cfg = reajuste;
      var r = A().precos.reajustar(cfg.slugs, cfg.pct, cfg.arred);
      var alvo = previa.querySelector('[data-resultado-reajuste]');
      if (!r.ok) { alvo.innerHTML = PG.Componentes.alerta('erro', 'Não foi possível aplicar o reajuste', esc(r.erro), '', 'role="alert"'); return; }
      reajuste = null;
      previa.innerHTML = '<div data-resultado-reajuste aria-live="polite">' + resultadoHtml(r, r.diferencas) + '</div>';
      U().anunciar(plural(r.produtos.length, 'produto com preços novos em rascunho', 'produtos com preços novos em rascunho') + '.');
    });

    return { titulo: 'Preços · Catálogo', descricao: 'Atualize preços por planilha ou por reajuste em percentual; as mudanças vão para o rascunho dos produtos.' };
  }

  PG.Rotas.registrar('/admin/precos', { nome: 'admin-precos', titulo: 'Preços · Catálogo', render: renderPrecos });
})();
