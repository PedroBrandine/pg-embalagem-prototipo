/* Domínio do carrinho e do pedido (simula o que no site real é banco + Edge Function).
   - Item = retrato imutável da configuração no momento em que entrou (como loja.adicionar_item).
   - Modalidade de entrega POR ITEM (P9 revista); cada produto é uma remessa.
   - Cada mudança no carrinho gera nova revisão e nova chave de idempotência; confirmar o pedido com a mesma chave
     devolve o pedido já criado (reenviar, voltar ou outra aba não duplicam) e esvazia o carrinho na mesma operação. */
window.PG = window.PG || {};
(function () {
  'use strict';
  var R = function () { return PG.regras; };
  var VAZIO = function () { return { itens: [], revisao: 0, chave: PG.Estado.novoId('idem'), cep: null }; };

  function ler() { var c = PG.Estado.ler('carrinho', null); return c && Array.isArray(c.itens) ? c : VAZIO(); }
  function gravar(c, mudou) {
    if (mudou) { c.revisao = (c.revisao || 0) + 1; c.chave = PG.Estado.novoId('idem'); }
    PG.Estado.gravar('carrinho', c);
    return c;
  }

  // Retrato completo do item, com rótulos (o catálogo pode mudar depois) e preços daquele momento
  function criarRetrato(produtoCodigo, opcoes, quantidade, servicos) {
    var r = R(), p = r.produto(produtoCodigo);
    var cot = r.cotar(produtoCodigo, opcoes, quantidade);
    var serv = r.resumoServicos(produtoCodigo, servicos || []);
    return {
      id: PG.Estado.novoId('item'),
      produto_codigo: p.codigo, produto_slug: p.slug, produto_nome: p.nome,
      opcoes: opcoes.map(function (c) {
        var i = r.opcaoInfo(produtoCodigo, c);
        return { codigo: c, rotulo: i.opcao.rotulo, rotulo_exibicao: PG.rotuloExibicao ? PG.rotuloExibicao(i.opcao) : i.opcao.rotulo, atributo: i.atributo.rotulo, parte_codigo: i.parte.codigo, parte_nome: i.parte.nome };
      }),
      quantidade: cot.quantidade, variante_skus: cot.variante_skus, partes: cot.partes, origem_preco: cot.origem_preco,
      preco_produto: cot.preco_total, preco_unitario: cot.preco_unitario,
      servicos: serv.itens, preco_servicos: serv.preco_total, prazo_servicos: serv.prazo_dias,
      catalogo_versao: cot.catalogo_versao, peso_g: r.pesoItem(produtoCodigo, cot.variante_skus, cot.quantidade),
      superficies: r.superficiesDasVariantes(cot.variante_skus),
      modalidade: null, criado_em: new Date().toISOString()
    };
  }

  function codigos(item) { return item.opcoes.map(function (o) { return o.codigo; }); }
  function codServ(item) { return item.servicos.map(function (s) { return s.codigo; }); }

  function adicionar(produtoCodigo, opcoes, quantidade, servicos) {
    var c = ler(), item = criarRetrato(produtoCodigo, opcoes, quantidade, servicos);
    c.itens.push(item); gravar(c, true); return item;
  }
  function substituir(id, produtoCodigo, opcoes, quantidade, servicos) {
    var c = ler(), i = indice(c, id);
    if (i < 0) throw new PG.Regras.ErroRegra('item_inexistente', { id: id });
    var novo = criarRetrato(produtoCodigo, opcoes, quantidade, servicos);
    novo.id = id; novo.modalidade = c.itens[i].modalidade;
    c.itens[i] = novo; gravar(c, true); return novo;
  }
  function indice(c, id) { for (var i = 0; i < c.itens.length; i++) if (c.itens[i].id === id) return i; return -1; }
  function remover(id) {
    var c = ler(), i = indice(c, id); if (i < 0) return null;
    var item = c.itens.splice(i, 1)[0]; gravar(c, true); return { item: item, posicao: i };
  }
  function restaurar(removido) {
    var c = ler(); c.itens.splice(Math.min(removido.posicao, c.itens.length), 0, removido.item); gravar(c, true);
  }
  function alterarQuantidade(id, quantidade) {
    var c = ler(), i = indice(c, id); if (i < 0) return null;
    var it = c.itens[i];
    var novo = criarRetrato(it.produto_codigo, codigos(it), quantidade, codServ(it));
    novo.id = it.id; novo.modalidade = it.modalidade;
    c.itens[i] = novo; gravar(c, true); return novo;
  }
  function definirModalidade(id, codigo) {
    var c = ler(), i = indice(c, id); if (i < 0) return;
    c.itens[i].modalidade = codigo; gravar(c, true);
  }
  // Mudar o CEP muda frete e total: nova revisão e nova chave (E0-R2-CHK-02)
  function definirCep(cep) {
    var d = String(cep || '').replace(/\D/g, ''), norm = d.length === 8 ? d.slice(0, 5) + '-' + d.slice(5) : cep;
    var c = ler(); if (c.cep === norm) return; c.cep = norm; gravar(c, true);
  }
  function aceitarPrecoAtual(id) {
    var c = ler(), i = indice(c, id); if (i < 0) return;
    var it = c.itens[i], novo = criarRetrato(it.produto_codigo, codigos(it), it.quantidade, codServ(it));
    novo.id = it.id; novo.modalidade = it.modalidade; c.itens[i] = novo; gravar(c, true);
  }

  // Consolida o carrinho: recota cada item (produto e serviços), calcula entrega por item e os totais em centavos
  function resumo(opcoes) {
    opcoes = opcoes || {};
    var r = R(), c = ler(), cep = opcoes.cep || c.cep, agora = opcoes.agora || new Date();
    var cepOk = !!cep && String(cep).replace(/\D/g, '').length === 8;
    var bloqueios = [], tot = { produtos: 0, servicos: 0, transporte: 0, taxa: 0 }, diferenca = 0, ultima = null, menorCorte = null;
    if (!c.itens.length) bloqueios.push({ tipo: 'carrinho_vazio' });
    if (!cep) bloqueios.push({ tipo: 'sem_cep' }); else if (!cepOk) bloqueios.push({ tipo: 'cep_invalido' });
    var itens = c.itens.map(function (it) {
      var x = { item: it, preco_mudou: false, preco_atual: null, preco_servicos_atual: null, fretes: [], modalidade: null, aviso_modalidade: null, sem_entrega: false, erro: null };
      try {
        r.conferirPreco(it.produto_codigo, codigos(it), it.quantidade, it.preco_produto, codServ(it));
      } catch (e) {
        if (e.codigo === 'preco_mudou') { x.preco_mudou = true; x.preco_atual = e.detalhe.atual; }
        else { x.erro = e; bloqueios.push({ tipo: 'item_invalido', item: it.id, codigo: e.codigo }); }
      }
      if (!x.erro) {
        try {
          var sv = r.resumoServicos(it.produto_codigo, codServ(it));
          if (r.centavos(sv.preco_total) !== r.centavos(it.preco_servicos)) { x.preco_mudou = true; x.preco_servicos_atual = sv.preco_total; }
        } catch (e2) { x.erro = e2; bloqueios.push({ tipo: 'item_invalido', item: it.id, codigo: e2.codigo }); }
      }
      if (x.preco_mudou) bloqueios.push({ tipo: 'preco_mudou', item: it.id });
      // Com preço mudado, os totais usam o preço atual (a diferença fica exposta para o aviso)
      var pProd = r.centavos(it.preco_produto), pServ = r.centavos(it.preco_servicos);
      if (x.preco_mudou) {
        var nProd = x.preco_atual != null ? r.centavos(x.preco_atual) : pProd;
        var nServ = x.preco_servicos_atual != null ? r.centavos(x.preco_servicos_atual) : pServ;
        diferenca += (nProd - pProd) + (nServ - pServ); pProd = nProd; pServ = nServ;
      }
      tot.produtos += pProd; tot.servicos += pServ;
      if (cepOk && !x.erro) {
        try {
          x.fretes = r.frete({ skus: it.variante_skus, quantidade: it.quantidade, opcoes: codigos(it), cep: cep, agora: agora, servicos: codServ(it) });
          if (!x.fretes.length) { x.sem_entrega = true; bloqueios.push({ tipo: 'sem_entrega', item: it.id }); }
        } catch (e) { x.erro = e; bloqueios.push({ tipo: 'erro_frete', item: it.id, codigo: e.codigo }); }
        if (x.fretes.length) {
          var escolhida = x.fretes.filter(function (f) { return f.servico_codigo === it.modalidade; })[0];
          if (it.modalidade && !escolhida) x.aviso_modalidade = 'A modalidade escolhida não está disponível para este item; usamos a ' + x.fretes[0].servico_nome + '.';
          x.modalidade = escolhida || x.fretes[0];
          tot.transporte += r.centavos(x.modalidade.frete_transporte); tot.taxa += r.centavos(x.modalidade.taxa_fila);
          if (!ultima || x.modalidade.data_entrega > ultima) ultima = x.modalidade.data_entrega;
          if (!menorCorte || x.modalidade.corte_arte < menorCorte) menorCorte = x.modalidade.corte_arte;
        }
      }
      return x;
    });
    var frete = tot.transporte + tot.taxa, total = tot.produtos + tot.servicos + frete;
    return {
      itens: itens, cep: cep, cep_valido: cepOk, revisao: c.revisao, chave: c.chave,
      totais: { produtos: r.reais(tot.produtos), servicos: r.reais(tot.servicos), transporte: r.reais(tot.transporte), taxa_producao: r.reais(tot.taxa), frete: r.reais(frete), total: r.reais(total), diferenca_preco: r.reais(diferenca) },
      remessas: itens.filter(function (x) { return x.modalidade; }).length, ultima_entrega: ultima, menor_corte: menorCorte,
      pode_finalizar: bloqueios.length === 0, bloqueios: bloqueios
    };
  }

  // Confirmação atômica e idempotente: relê o estado no clique
  function confirmarPedido(dados, chaveVista) {
    dados = dados || {};
    var pedidos = PG.Estado.ler('pedidos', { porChave: {}, porNumero: {} });
    var chave = chaveVista || ler().chave;
    if (pedidos.porChave[chave]) return { pedido: pedidos.porNumero[pedidos.porChave[chave]], duplicado: true };
    var c = ler();
    if (c.chave !== chave) throw new PG.Regras.ErroRegra('carrinho_mudou', { esperado: chave, atual: c.chave });
    var res = resumo({ cep: dados.cep || c.cep, agora: dados.agora });
    if (!res.pode_finalizar) throw new PG.Regras.ErroRegra('carrinho_bloqueado', { bloqueios: res.bloqueios });
    var numero = String(10000 + Object.keys(pedidos.porNumero).length + 1);
    var pedido = {
      numero: numero, chave: chave, criado_em: new Date().toISOString(), contato: dados.contato, endereco: dados.endereco,
      pagamento: dados.pagamento, cep: res.cep, totais: res.totais, ultima_entrega: res.ultima_entrega, menor_corte: res.menor_corte,
      itens: res.itens.map(function (x) { return Object.assign({}, x.item, { entrega: x.modalidade }); }),
      artes: {}
    };
    pedidos.porChave[chave] = numero; pedidos.porNumero[numero] = pedido;
    PG.Estado.gravar('pedidos', pedidos);
    PG.Estado.gravar('carrinho', { itens: [], revisao: (c.revisao || 0) + 1, chave: PG.Estado.novoId('idem'), cep: res.cep });
    return { pedido: pedido, duplicado: false };
  }

  function pedido(numero) { return PG.Estado.ler('pedidos', { porChave: {}, porNumero: {} }).porNumero[numero] || null; }
  function salvarPedido(p) {
    var pedidos = PG.Estado.ler('pedidos', { porChave: {}, porNumero: {} });
    pedidos.porNumero[p.numero] = p; PG.Estado.gravar('pedidos', pedidos);
  }

  PG.Carrinho = {
    ler: ler, itens: function () { return ler().itens; }, criarRetrato: criarRetrato,
    adicionar: adicionar, substituir: substituir, remover: remover, restaurar: restaurar,
    alterarQuantidade: alterarQuantidade, definirModalidade: definirModalidade, definirCep: definirCep,
    aceitarPrecoAtual: aceitarPrecoAtual, resumo: resumo, confirmarPedido: confirmarPedido,
    pedido: pedido, salvarPedido: salvarPedido,
    // Só para o roteiro de testes: grava um item com preço "antigo" para exercitar o aviso de preço mudado
    simularPrecoAntigo: function (id, preco) { var c = ler(), i = indice(c, id); if (i >= 0) { c.itens[i].preco_produto = preco; gravar(c, true); } }
  };
})();
