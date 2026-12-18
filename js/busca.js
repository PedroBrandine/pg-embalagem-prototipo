/* Motor de busca da busca em tela cheia do cabeçalho: PG.Busca.buscar(termo).
   Repete a lógica do catálogo (js/telas/catalogo.js): normalização com singular, sinônimos de uma palavra e de frase,
   palavras vazias, casar pelo início de palavra e pontuação pelo nome. Assim o "Ver todos os resultados" mostra a mesma lista.
   Não depende de DOM: roda em Node para os testes. */
window.PG = window.PG || {};
(function () {
  'use strict';
  var PALAVRAS_VAZIAS = ['para', 'de', 'da', 'do', 'das', 'dos', 'com', 'e', 'a', 'o', 'as', 'os', 'em', 'no', 'na', 'um', 'uma', 'por'];
  var PALAVRAS_GERAIS = 'embalagem embalagens personalizada personalizado';
  var itensCache = null, sinCache = null;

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

  function nomeDe(lista, codigo) {
    for (var i = 0; i < (lista || []).length; i++) { if (lista[i].codigo === codigo) return lista[i].nome; }
    return '';
  }

  function nomeCategoria(slug) {
    var lista = PG.categorias || [];
    for (var i = 0; i < lista.length; i++) { if (lista[i].slug === slug) return lista[i].nome; }
    return '';
  }

  function registrar(dados, extras, bruto, ordem) {
    var usosTexto = (dados.uso || []).map(function (u) { return u + ' ' + nomeDe(PG.usos, u); }).join(' ');
    var indiceBusca = normalizar([
      dados.nome, (dados.palavras_chave || []).join(' '), dados.medida, dados.tipo, nomeDe(PG.tipos, dados.tipo),
      nomeCategoria(dados.categoria), usosTexto, extras, PALAVRAS_GERAIS
    ].join(' '));
    return { bruto: bruto, ordem: ordem, destaque: !!dados.destaque, indiceBusca: indiceBusca, indiceNome: normalizar(dados.nome) };
  }

  function itens() {
    if (itensCache) return itensCache;
    var lista = [];
    (PG.catalogo && PG.catalogo.produtos || []).forEach(function (produto) {
      var d = produto.editorial || {};
      var extras = (d.especificacoes || []).map(function (par) { return par.join(' '); });
      (produto.partes || []).forEach(function (parte) {
        (parte.atributos || []).forEach(function (atr) {
          (atr.opcoes || []).forEach(function (opc) { if (opc.rotulo) extras.push(opc.rotulo); });
        });
      });
      lista.push(registrar(d, extras.join(' '), produto, lista.length));
    });
    (PG.vitrine || []).forEach(function (item) { lista.push(registrar(item, '', item, lista.length)); });
    return (itensCache = lista);
  }

  function comecaPalavra(indice, termo) { return (' ' + indice).indexOf(' ' + termo) >= 0; }

  // -1 quando o item não casa; senão, quantos termos da consulta casaram no nome (maior = mais relevante)
  function pontuar(item, termo) {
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
      var alternativas = grupos[i], achouNome = false, achou = false;
      for (var j = 0; j < alternativas.length; j++) {
        if (comecaPalavra(item.indiceNome, alternativas[j])) { achouNome = achou = true; break; }
        if (comecaPalavra(item.indiceBusca, alternativas[j])) achou = true;
      }
      if (!achou) return -1;
      if (achouNome) noNome++;
    }
    return noNome;
  }

  // Produtos (online e sob orçamento) que casam com o termo, do mais ao menos relevante. Termo vazio: lista vazia.
  function buscar(termo) {
    if (!normalizar(termo)) return [];
    var achados = [];
    itens().forEach(function (item) {
      var p = pontuar(item, termo);
      if (p >= 0) achados.push({ item: item, p: p });
    });
    achados.sort(function (a, b) { return b.p - a.p || (b.item.destaque - a.item.destaque) || a.item.ordem - b.item.ordem; });
    return achados.map(function (x) { return x.item.bruto; });
  }

  // Os mais pedidos: produtos marcados com destaque, na ordem do catálogo
  function destaques() {
    return itens().filter(function (i) { return i.destaque; }).map(function (i) { return i.bruto; });
  }

  PG.Busca = { buscar: buscar, destaques: destaques, normalizar: normalizar };
})();
