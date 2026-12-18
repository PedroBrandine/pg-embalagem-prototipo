/* Motor de regras do protótipo: espelho, em JavaScript, das funções do banco (04-banco/schema_v2.sql),
   descritas em 03-modelo-de-dados/contrato-das-funcoes.md. Mesmos códigos de erro.
   Além do espelho, funções de tela (marcadas "TELA") que o banco não tem: faixaEfetiva, avaliarOpcao,
   superficiesDasVariantes, resumoServicos. Elas só combinam as funções-espelho; não mudam regra nenhuma.
   Uso: var r = PG.Regras.criar(catalogo)  // PG.seed (testes) ou PG.catalogo (tela, com os ajustes de dados.js)
   No site real estas contas são do servidor; aqui servem só para o protótipo funcionar sem banco. */
window.PG = window.PG || {};
(function () {
  'use strict';

  function ErroRegra(codigo, detalhe) {
    this.name = 'ErroRegra'; this.codigo = codigo; this.detalhe = detalhe || {};
    this.message = codigo + (detalhe ? ' ' + JSON.stringify(detalhe) : '');
  }
  ErroRegra.prototype = Object.create(Error.prototype);

  // ---------------------------------------------------------------- dinheiro em centavos, sem erro de ponto flutuante
  var cent = function (v) { return Math.round(v * 100); };
  var reais = function (c) { return Math.round(c) / 100; };
  var tetoCentavos = function (v) { return Math.ceil(v * 100 - 1e-7); };          // arredonda PARA CIMA no centavo
  var arred4 = function (v) { return Math.round(v * 10000) / 10000; };

  // ---------------------------------------------------------------- calendário no fuso de São Paulo (criado só quando preciso)
  var fmtSP = null;
  function partesSP(data) {
    if (!fmtSP) fmtSP = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
    var p = {}; fmtSP.formatToParts(data).forEach(function (x) { p[x.type] = x.value; });
    var hora = p.hour === '24' ? '00' : p.hour;
    return { dia: p.year + '-' + p.month + '-' + p.day, minutos: Number(hora) * 60 + Number(p.minute) };
  }
  function somaDia(iso, n) { var d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  function diaSemana(iso) { return new Date(iso + 'T12:00:00Z').getUTCDay(); } // 0 domingo, 6 sábado
  var oculto = function (obj, nome, valor) { Object.defineProperty(obj, nome, { value: valor, enumerable: false, configurable: true, writable: true }); };

  function criar(cat) {
    var feriados = {}; (cat.feriados || []).forEach(function (f) { feriados[f.data] = f; });
    var ehDiaUtil = function (iso) { var w = diaSemana(iso); return w !== 0 && w !== 6 && !feriados[iso]; };

    // ---------------------------------------------------------------- índices (não enumeráveis, para o catálogo continuar clonável)
    var produtos = {}, porSlug = {}, produtoDoSku = {};
    cat.produtos.forEach(function (p) {
      produtos[p.codigo] = p; porSlug[p.slug] = p;
      oculto(p, '_opcao', {}); oculto(p, '_variante', {});
      p.partes.forEach(function (pt) {
        pt.atributos.forEach(function (a) {
          a.opcoes.forEach(function (o) { p._opcao[o.codigo] = { parte: pt, atributo: a, opcao: o }; });
        });
        pt.variantes.forEach(function (v) { p._variante[v.sku] = { parte: pt, variante: v }; produtoDoSku[v.sku] = p; });
      });
    });

    function produto(codigo) {
      var p = produtos[codigo];
      if (!p) throw new ErroRegra('produto_indisponivel', { produto: codigo });
      return p;
    }

    // ---------------------------------------------------------------- validação e resolução das variantes
    function validarOpcoes(p, opcoes) {
      var porAtributo = {};
      opcoes.forEach(function (c) {
        var info = p._opcao[c];
        if (!info) throw new ErroRegra('opcao_invalida', { opcao: c });
        var k = info.parte.codigo + '.' + info.atributo.chave;
        if (porAtributo[k]) throw new ErroRegra('opcao_duplicada', { atributo: k, opcoes: [porAtributo[k], c] });
        porAtributo[k] = c;
      });
      return porAtributo;
    }

    function resolverVariantes(p, opcoes) {
      var porAtributo = validarOpcoes(p, opcoes);
      return p.partes.map(function (pt) {
        var escolhidas = pt.atributos.map(function (a) { return porAtributo[pt.codigo + '.' + a.chave]; });
        if (escolhidas.every(function (x) { return !x; })) throw new ErroRegra('configuracao_invalida', { parte: pt.codigo, motivo: 'parte sem opção' });
        pt.atributos.forEach(function (a, i) {
          if (!escolhidas[i]) throw new ErroRegra('opcao_obrigatoria_ausente', { parte: pt.codigo, atributo: a.chave });
        });
        var estruturais = pt.atributos.filter(function (a) { return a.papel === 'estrutural'; })
          .map(function (a) { return porAtributo[pt.codigo + '.' + a.chave]; });
        var achadas = pt.variantes.filter(function (v) { return estruturais.every(function (c) { return v.opcoes.indexOf(c) >= 0; }); });
        if (achadas.length === 0) throw new ErroRegra('configuracao_invalida', { parte: pt.codigo, opcoes: estruturais });
        if (achadas.length > 1) throw new ErroRegra('configuracao_ambigua', { parte: pt.codigo });
        return { parte: pt, variante: achadas[0] };
      });
    }

    function acharParteAtributo(p, parteCodigo, atributoChave) {
      var pt = p.partes.filter(function (x) { return x.codigo === parteCodigo; })[0];
      if (!pt) throw new ErroRegra('configuracao_invalida', { parte: parteCodigo, motivo: 'parte inexistente' });
      var a = pt.atributos.filter(function (x) { return x.chave === atributoChave; })[0];
      if (!a) throw new ErroRegra('configuracao_invalida', { atributo: atributoChave, motivo: 'atributo inexistente' });
      return { pt: pt, a: a };
    }

    // Cascata: opções de um atributo estrutural que ainda têm variante compatível com as OUTRAS escolhas estruturais da parte
    function opcoesValidas(produtoCodigo, parteCodigo, atributoChave, escolhas) {
      var p = produto(produtoCodigo), x = acharParteAtributo(p, parteCodigo, atributoChave), pt = x.pt, a = x.a;
      if (a.papel !== 'estrutural') return a.opcoes.map(function (o) { return o.codigo; });
      var outras = (escolhas || []).filter(function (c) {
        var i = p._opcao[c]; return i && i.parte === pt && i.atributo !== a && i.atributo.papel === 'estrutural';
      });
      return a.opcoes.filter(function (o) {
        return pt.variantes.some(function (v) {
          return v.opcoes.indexOf(o.codigo) >= 0 && outras.every(function (c) { return v.opcoes.indexOf(c) >= 0; });
        });
      }).map(function (o) { return o.codigo; });
    }

    function incompatibilidades(produtoCodigo, opcoes) {
      var p = produto(produtoCodigo);
      return p.incompativeis.filter(function (r) { return opcoes.indexOf(r.a) >= 0 && opcoes.indexOf(r.b) >= 0; });
    }

    function faixaQuantidade(produtoCodigo, opcoes) {
      var p = produto(produtoCodigo);
      var f = { minimo: null, maximo: null, opcao_minimo: null, opcao_maximo: null, motivo_minimo: null, motivo_maximo: null };
      p.regras_quantidade.forEach(function (r) {
        if (opcoes.indexOf(r.opcao) < 0) return;
        if (r.minimo != null && (f.minimo == null || r.minimo > f.minimo)) { f.minimo = r.minimo; f.opcao_minimo = r.opcao; f.motivo_minimo = r.motivo; }
        if (r.maximo != null && (f.maximo == null || r.maximo < f.maximo)) { f.maximo = r.maximo; f.opcao_maximo = r.opcao; f.motivo_maximo = r.motivo; }
      });
      return f;
    }

    function quantidadesTabeladas(produtoCodigo, opcoes) {
      var p = produto(produtoCodigo);
      var vs = resolverVariantes(p, opcoes);
      var comuns = null;
      vs.forEach(function (x) {
        var qs = Object.keys(x.variante.precos).map(Number);
        comuns = comuns == null ? qs : comuns.filter(function (q) { return qs.indexOf(q) >= 0; });
      });
      return (comuns || []).sort(function (a, b) { return a - b; });
    }

    // ---------------------------------------------------------------- cotação
    function precoDaParte(p, variante, q) {
      var tab = variante.precos;
      if (tab[q] != null) return { centavos: cent(tab[q]), origem: 'tabela' };
      var det = { quantidade: q, minimo: p.qtd_min, maximo: p.qtd_max, multiplo: p.qtd_multiplo };
      if (!p.qtd_livre) { det.motivo = 'somente_tabela'; throw new ErroRegra('quantidade_indisponivel', det); }
      if (q < p.qtd_min) { det.motivo = 'abaixo_do_minimo'; throw new ErroRegra('quantidade_indisponivel', det); }
      if (q > p.qtd_max) { det.motivo = 'acima_do_maximo'; throw new ErroRegra('quantidade_indisponivel', det); }
      if (p.qtd_multiplo && q % p.qtd_multiplo !== 0) { det.motivo = 'multiplo_invalido'; throw new ErroRegra('quantidade_indisponivel', det); }
      var qs = Object.keys(tab).map(Number).sort(function (a, b) { return a - b; });
      var lo = null, hi = null;
      qs.forEach(function (x) { if (x < q) lo = x; if (x > q && hi == null) hi = x; });
      if (lo == null || hi == null) { det.motivo = 'sem_extrapolacao'; throw new ErroRegra('quantidade_indisponivel', det); }
      var v = tab[lo] + (tab[hi] - tab[lo]) * (q - lo) / (hi - lo);
      return { centavos: tetoCentavos(v), origem: 'interpolado' };
    }

    function cotar(produtoCodigo, opcoes, quantidade) {
      var q = Number(quantidade);
      if (!Number.isInteger(q) || q <= 0) throw new ErroRegra('quantidade_invalida', { quantidade: quantidade });
      var p = produto(produtoCodigo);
      var vs = resolverVariantes(p, opcoes);
      var inc = incompatibilidades(produtoCodigo, opcoes);
      if (inc.length) throw new ErroRegra('opcoes_incompativeis', { par: [inc[0].a, inc[0].b], motivo: inc[0].motivo });
      var f = faixaQuantidade(produtoCodigo, opcoes);
      if (f.minimo != null && f.maximo != null && f.minimo > f.maximo)
        throw new ErroRegra('faixa_quantidade_vazia', { minimo: f.minimo, maximo: f.maximo, opcao_minimo: f.opcao_minimo, opcao_maximo: f.opcao_maximo });
      if (f.minimo != null && q < f.minimo) throw new ErroRegra('quantidade_abaixo_do_minimo', { limite: f.minimo, opcao: f.opcao_minimo, motivo: f.motivo_minimo });
      if (f.maximo != null && q > f.maximo) throw new ErroRegra('quantidade_acima_do_maximo', { limite: f.maximo, opcao: f.opcao_maximo, motivo: f.motivo_maximo });

      var origem = 'tabela', base = 0, aj = 0;
      var partes = vs.map(function (x) {
        var pr = precoDaParte(p, x.variante, q);
        if (pr.origem === 'interpolado') origem = 'interpolado';
        var ajustes = 0;
        p.ajustes.forEach(function (a) {
          if (opcoes.indexOf(a.opcao) < 0 || p._opcao[a.opcao].parte !== x.parte) return;
          ajustes += a.tipo === 'percentual' ? Math.round(pr.centavos * a.valor / 100) : cent(a.valor * q);
        });
        base += pr.centavos; aj += ajustes;
        return { parte_codigo: x.parte.codigo, parte_nome: x.parte.nome, variante_sku: x.variante.sku,
          preco_base: reais(pr.centavos), ajustes: reais(ajustes), preco: reais(pr.centavos + ajustes), origem_preco: pr.origem };
      });
      var total = base + aj;
      return {
        produto_codigo: p.codigo, catalogo_versao: cat.catalogo_versao, quantidade: q,
        opcoes: opcoes.slice().sort(), variante_skus: vs.map(function (x) { return x.variante.sku; }),
        partes: partes, origem_preco: origem,
        preco_base: reais(base), ajustes: reais(aj), preco_total: reais(total), preco_unitario: arred4(total / 100 / q)
      };
    }

    function cotarQuantidades(produtoCodigo, opcoes) {
      var f = faixaQuantidade(produtoCodigo, opcoes);
      if (f.minimo != null && f.maximo != null && f.minimo > f.maximo) return [];
      var lista = quantidadesTabeladas(produtoCodigo, opcoes).filter(function (q) {
        return (f.minimo == null || q >= f.minimo) && (f.maximo == null || q <= f.maximo);
      }).map(function (q) { return cotar(produtoCodigo, opcoes, q); });
      lista.forEach(function (c, i) {
        c.desconto_pct = i === 0 ? null : Math.round((1 - c.preco_unitario / lista[0].preco_unitario) * 100);
      });
      return lista;
    }

    function precoPacote(produtoCodigo, pacoteCodigo, quantidade) {
      var p = produto(produtoCodigo);
      var pk = p.pacotes.filter(function (x) { return x.codigo === pacoteCodigo; })[0];
      if (!pk) throw new ErroRegra('pacote_inexistente', { pacote: pacoteCodigo });
      var q = quantidade || pk.quantidade_padrao;
      if (!q) {
        var lista = cotarQuantidades(produtoCodigo, pk.opcoes);
        if (!lista.length) throw new ErroRegra('quantidade_indisponivel', { pacote: pacoteCodigo });
        return lista[0];
      }
      return cotar(produtoCodigo, pk.opcoes, q);
    }

    // ---------------------------------------------------------------- TELA: faixa efetiva e avaliação de cada opção (P8, P18)
    // Combina limites do produto (qtd_livre), quantidades tabeladas e regras por opção. Serve ao configurador e ao carrinho.
    function faixaEfetiva(produtoCodigo, opcoes) {
      var p = produto(produtoCodigo);
      var tab = quantidadesTabeladas(produtoCodigo, opcoes);
      var f = faixaQuantidade(produtoCodigo, opcoes);
      var minBase = p.qtd_livre ? Math.max(p.qtd_min, tab[0] || p.qtd_min) : tab[0];
      var maxBase = p.qtd_livre ? Math.min(p.qtd_max, tab[tab.length - 1] || p.qtd_max) : tab[tab.length - 1];
      var r = {
        qtd_livre: !!p.qtd_livre, multiplo: p.qtd_livre ? (p.qtd_multiplo || 1) : null,
        minimo: minBase, maximo: maxBase, origem_minimo: 'produto', origem_maximo: 'produto',
        opcao_minimo: null, opcao_maximo: null, motivo_minimo: null, motivo_maximo: null
      };
      if (f.minimo != null && f.minimo > r.minimo) { r.minimo = f.minimo; r.origem_minimo = 'opcao'; r.opcao_minimo = f.opcao_minimo; r.motivo_minimo = f.motivo_minimo; }
      if (f.maximo != null && f.maximo < r.maximo) { r.maximo = f.maximo; r.origem_maximo = 'opcao'; r.opcao_maximo = f.opcao_maximo; r.motivo_maximo = f.motivo_maximo; }
      r.quantidades_tabeladas = tab.filter(function (q) { return q >= r.minimo && q <= r.maximo; });
      r.vazia = r.minimo > r.maximo || (!r.qtd_livre && r.quantidades_tabeladas.length === 0);
      r.travada = !r.vazia && r.minimo === r.maximo;
      return r;
    }

    // A quantidade válida mais próxima dentro da faixa (para o ajuste automático com "Desfazer")
    function quantidadeMaisProxima(faixa, q) {
      if (faixa.vazia) return null;
      if (!faixa.qtd_livre) {
        var t = faixa.quantidades_tabeladas;
        return t.reduce(function (m, x) { return Math.abs(x - q) < Math.abs(m - q) ? x : m; }, t[0]);
      }
      var v = Math.min(Math.max(q, faixa.minimo), faixa.maximo);
      var mult = faixa.multiplo || 1;
      v = Math.round(v / mult) * mult;
      if (v < faixa.minimo) v += mult; if (v > faixa.maximo) v -= mult;
      return v;
    }

    function rotulo(p, c) { var i = p._opcao[c]; return i ? (i.opcao.rotulo_curto || i.opcao.rotulo) : c; }
    function trocar(p, escolhas, nova) {
      var i = p._opcao[nova];
      return escolhas.filter(function (c) { var j = p._opcao[c]; return !(j && j.parte === i.parte && j.atributo === i.atributo); }).concat([nova]);
    }

    // Classifica um cartão de opção: disponivel | ajusta_quantidade | indisponivel_cascata | indisponivel_incompativel | indisponivel_faixa_vazia.
    // A ação rápida junta TODAS as trocas necessárias (cascata + incompatibilidades) e a quantidade que vale depois delas (E0-R2-CAT-01).
    function avaliarOpcao(produtoCodigo, escolhas, quantidade, candidata) {
      var p = produto(produtoCodigo), info = p._opcao[candidata];
      if (!info) throw new ErroRegra('opcao_invalida', { opcao: candidata });
      var multi = p.partes.length > 1;
      var peca = function (pt) { return multi ? ' (peça: ' + pt.nome + ')' : ''; };
      var novas = trocar(p, escolhas, candidata);
      var r = { opcao: candidata, estado: 'disponivel', motivo: null, motivos: [], causador: null, causador_parte: null, acao_rapida: null, quantidade_nova: null };
      var trocas = [], tipo = null;

      // 1a. cascata: escolhe a variante com a opção candidata que mais se parece com a configuração atual
      if (info.atributo.papel === 'estrutural' && opcoesValidas(produtoCodigo, info.parte.codigo, info.atributo.chave, novas).indexOf(candidata) < 0) {
        var estrut = info.parte.atributos.filter(function (a) { return a.papel === 'estrutural'; });
        var atuais = estrut.map(function (a) { return novas.filter(function (c) { return p._opcao[c].atributo === a; })[0]; });
        var melhor = null, menor = 1e9;
        info.parte.variantes.forEach(function (v) {
          if (v.opcoes.indexOf(candidata) < 0) return;
          var dif = atuais.filter(function (c) { return v.opcoes.indexOf(c) < 0; }).length;
          if (dif < menor) { menor = dif; melhor = v; }
        });
        if (melhor) atuais.forEach(function (c, k) {
          if (melhor.opcoes.indexOf(c) < 0) {
            var nova = melhor.opcoes.filter(function (o) { return p._opcao[o].atributo === estrut[k]; })[0];
            trocas.push({ trocar: c, por: nova });
            r.motivos.push(rotulo(p, candidata) + ' não é feito com ' + rotulo(p, c) + peca(p._opcao[c].parte) + '.');
          }
        });
        tipo = 'indisponivel_cascata';
      }
      var aplicar = function (lista) { var x = novas.slice(); lista.forEach(function (t) { x = trocar(p, x, t.por); }); return x; };
      var depois = aplicar(trocas);

      // 1b. incompatibilidades (na parte ou entre peças), nos dois sentidos, depois das trocas da cascata
      p.incompativeis.forEach(function (x) {
        var outra = x.a === candidata ? x.b : x.b === candidata ? x.a : null;
        if (!outra || depois.indexOf(outra) < 0) return;
        var oi = p._opcao[outra];
        var alt = oi.atributo.opcoes.filter(function (o) {
          if (o.codigo === outra) return false;
          var teste = trocar(p, depois, o.codigo);
          if (p.incompativeis.some(function (y) { return teste.indexOf(y.a) >= 0 && teste.indexOf(y.b) >= 0; })) return false;
          return oi.atributo.papel !== 'estrutural' || opcoesValidas(produtoCodigo, oi.parte.codigo, oi.atributo.chave, teste).indexOf(o.codigo) >= 0;
        })[0];
        trocas.push({ trocar: outra, por: alt ? alt.codigo : null });
        r.motivos.push(x.motivo + (multi && oi.parte !== info.parte ? peca(oi.parte) : '') + '.');
        if (!tipo) tipo = 'indisponivel_incompativel';
      });

      if (trocas.length) {
        r.estado = tipo; r.causador = trocas[0].trocar; r.causador_parte = p._opcao[trocas[0].trocar].parte.codigo; r.motivo = r.motivos.join(' ');
        if (trocas.every(function (t) { return t.por; })) {
          var final = aplicar(trocas), fx = faixaEfetiva(produtoCodigo, final), q0 = Number(quantidade);
          if (!fx.vazia) {
            var qn = q0 && !(q0 >= fx.minimo && q0 <= fx.maximo && (fx.qtd_livre ? q0 % (fx.multiplo || 1) === 0 : fx.quantidades_tabeladas.indexOf(q0) >= 0)) ? quantidadeMaisProxima(fx, q0) : null;
            var partesTexto = trocas.map(function (t) { var ti = p._opcao[t.trocar]; return ti.atributo.rotulo.toLowerCase() + (multi ? ' (' + ti.parte.nome + ')' : '') + ' para ' + rotulo(p, t.por); });
            r.acao_rapida = { trocas: trocas, trocar: trocas[0].trocar, por: trocas[0].por, quantidade_nova: qn,
              texto: 'Trocar ' + partesTexto.join(' e ') + (qn ? ' (quantidade vai para ' + qn + ')' : '') };
          }
        }
        return r;
      }
      // 3. faixa vazia
      var faixa = faixaEfetiva(produtoCodigo, novas);
      if (faixa.vazia) {
        r.estado = 'indisponivel_faixa_vazia';
        r.causador = faixa.opcao_maximo !== candidata ? faixa.opcao_maximo : faixa.opcao_minimo;
        if (r.causador) r.causador_parte = p._opcao[r.causador].parte.codigo;
        r.motivo = 'Não há quantidade possível com esta escolha: ' + [faixa.motivo_minimo, faixa.motivo_maximo].filter(Boolean).join('; ').toLowerCase() + '.';
        return r;
      }
      // 2. teto ou mínimo com faixa válida: escolhe e ajusta a quantidade
      var q = Number(quantidade);
      var dentro = q >= faixa.minimo && q <= faixa.maximo && (faixa.qtd_livre ? q % (faixa.multiplo || 1) === 0 : faixa.quantidades_tabeladas.indexOf(q) >= 0);
      if (q && !dentro) {
        var acima = q > faixa.maximo;
        r.estado = 'ajusta_quantidade';
        r.quantidade_nova = quantidadeMaisProxima(faixa, q);
        r.causador = acima ? faixa.opcao_maximo : faixa.opcao_minimo;
        if (r.causador) r.causador_parte = p._opcao[r.causador].parte.codigo;
        r.motivo = (acima ? faixa.motivo_maximo : faixa.motivo_minimo) || 'Quantidade ajustada para a faixa disponível';
      }
      return r;
    }

    // ---------------------------------------------------------------- produção, prazo e frete
    function producaoDisponivel(produtoCodigo, opcoes) {
      var porFila = {};
      cat.tipos_producao.filter(function (t) { return t.produto === produtoCodigo; })
        .sort(function (a, b) { return a.prioridade - b.prioridade; })
        .forEach(function (t) {
          if (porFila[t.fila]) return;
          var negada = cat.producao_negada.some(function (n) { return opcoes.indexOf(n.opcao) >= 0 && n.linha === t.linha && (n.fila == null || n.fila === t.fila); });
          if (!negada) porFila[t.fila] = t.linha;
        });
      return cat.filas.filter(function (f) { return porFila[f.codigo]; })
        .map(function (f) { return { fila: f.codigo, linha: porFila[f.codigo], corte_arte: f.corte_arte }; });
    }

    // Filas que uma escolha tira (para avisar ANTES do frete: "não está disponível na Expressa")
    function filasVetadas(produtoCodigo, opcoes) {
      var todas = producaoDisponivel(produtoCodigo, []).map(function (x) { return x.fila; });
      var restam = producaoDisponivel(produtoCodigo, opcoes).map(function (x) { return x.fila; });
      return todas.filter(function (f) { return restam.indexOf(f) < 0; }).map(function (f) {
        var n = cat.producao_negada.filter(function (x) { return (x.fila == null || x.fila === f) && opcoes.indexOf(x.opcao) >= 0; })[0];
        var fila = cat.filas.filter(function (x) { return x.codigo === f; })[0];
        return { fila: f, fila_nome: fila ? fila.nome : f, opcao: n && n.opcao, motivo: n && n.motivo };
      });
    }

    function inicioProducao(agora, corte) {
      var sp = partesSP(agora instanceof Date ? agora : new Date(agora));
      var hm = corte.split(':').map(Number), limite = hm[0] * 60 + hm[1];
      var dia = sp.dia;
      if (ehDiaUtil(dia) && sp.minutos <= limite) return dia;
      do { dia = somaDia(dia, 1); } while (!ehDiaUtil(dia));
      return dia;
    }

    function somarDiasUteis(inicio, dias) {
      var dia = inicio, n = 0;
      while (n < dias) { dia = somaDia(dia, 1); if (ehDiaUtil(dia)) n++; }
      return dia;
    }

    function frete(args) {
      var skus = args.skus || [], q = Number(args.quantidade), opcoes = args.opcoes || [];
      var cepNum = String(args.cep == null ? '' : args.cep).replace(/\D/g, '');
      if (cepNum.length !== 8) throw new ErroRegra('cep_invalido', { cep: args.cep });
      if (!Number.isInteger(q) || q <= 0) throw new ErroRegra('quantidade_invalida', { quantidade: args.quantidade });
      if (!skus.length) throw new ErroRegra('variante_inexistente', { motivo: 'lista vazia' });
      var p = produtoDoSku[skus[0]];
      skus.forEach(function (s) {
        if (!produtoDoSku[s]) throw new ErroRegra('variante_inexistente', { sku: s });
        if (produtoDoSku[s] !== p) throw new ErroRegra('variante_inexistente', { motivo: 'variantes de produtos diferentes' });
      });
      var pesoUnit = 0;
      skus.forEach(function (s) {
        if (p.logistica[s] == null) throw new ErroRegra('logistica_nao_cadastrada', { sku: s });
        pesoUnit += p.logistica[s];
      });
      var peso = pesoUnit * q;
      var producao = producaoDisponivel(p.codigo, opcoes);
      if (!producao.length) throw new ErroRegra('sem_producao_disponivel', { produto: p.codigo });
      var comPrazo = producao.map(function (pr) {
        var faixa = cat.prazos_producao.filter(function (x) {
          return x.produto === p.codigo && x.fila === pr.fila && q >= x.de && (x.ate == null || q <= x.ate);
        })[0];
        return { pr: pr, faixa: faixa };
      }).filter(function (x) { return x.faixa; });
      if (!comPrazo.length) throw new ErroRegra('prazo_nao_cadastrado', { produto: p.codigo, quantidade: q });

      var extraOpcoes = opcoes.reduce(function (s, c) { var i = p._opcao[c]; return s + (i ? i.opcao.prazo_extra_du || 0 : 0); }, 0);
      var extraServicos = args.prazoServicosDu != null ? Number(args.prazoServicosDu) : prazoServicos(p.codigo, args.servicos || []);
      var cepInt = Number(cepNum), agora = args.agora || new Date();
      var linhas = [];
      cat.servicos_envio.filter(function (s) { return s.origem === 'tabela'; }).forEach(function (s) {
        var x = comPrazo.filter(function (c) { return c.pr.fila === s.fila; })[0];
        if (!x) return;
        var regra = cat.regras_frete.filter(function (r) {
          return r.servico === s.codigo && cepInt >= r.cep[0] && cepInt < r.cep[1] && peso >= r.peso[0] && peso < r.peso[1];
        })[0];
        if (!regra) return;
        var diasProd = x.faixa.dias_uteis + extraOpcoes + extraServicos;
        var total = diasProd + regra.prazo_transporte_du;
        var inicio = inicioProducao(agora, x.pr.corte_arte);
        linhas.push({
          servico_codigo: s.codigo, servico_nome: s.nome, fila_codigo: x.pr.fila, linha_codigo: x.pr.linha,
          taxa_fila: x.faixa.taxa, frete_transporte: regra.preco, preco_frete: reais(cent(x.faixa.taxa) + cent(regra.preco)),
          dias_producao: diasProd, dias_producao_base: x.faixa.dias_uteis, dias_extra_opcoes: extraOpcoes, dias_extra_servicos: extraServicos,
          dias_transporte: regra.prazo_transporte_du, prazo_dias_uteis: total,
          corte_arte: x.pr.corte_arte, inicio_producao: inicio, data_entrega: somarDiasUteis(inicio, total),
          transportadora: regra.transportadora, peso_g: peso
        });
      });
      return linhas.sort(function (a, b) { return a.preco_frete - b.preco_frete || a.prazo_dias_uteis - b.prazo_dias_uteis; });
    }

    // ---------------------------------------------------------------- gabaritos, superfícies e serviços
    var ORDEM_ORIENT = { unica: 0, horizontal: 1, vertical: 2 }, ORDEM_FORMATO = { pdf: 0, ai: 1, indd: 2, canva: 3 };
    function gabaritosDisponiveis(skus) {
      var linhas = [];
      skus.forEach(function (s, ordemSku) {
        var p = produtoDoSku[s]; if (!p) return;
        p.gabaritos.filter(function (g) { return g.sku === s; }).forEach(function (g) {
          linhas.push({ variante_sku: s, parte_codigo: p._variante[s].parte.codigo, parte_nome: p._variante[s].parte.nome,
            escopo: g.escopo, formato: g.formato, orientacao: g.orientacao, url_externa: g.url_externa || null, _o: ordemSku });
        });
      });
      return linhas.sort(function (a, b) {
        return a._o - b._o || (a.escopo === b.escopo ? 0 : a.escopo === 'conjunto' ? -1 : 1) ||
          (ORDEM_ORIENT[a.orientacao] - ORDEM_ORIENT[b.orientacao]) || (ORDEM_FORMATO[a.formato] - ORDEM_FORMATO[b.formato]);
      }).map(function (x) { delete x._o; return x; });
    }

    function superficiesDasVariantes(skus) {
      var linhas = [];
      skus.forEach(function (s) {
        var p = produtoDoSku[s]; if (!p) return;
        var pt = p._variante[s].parte, multi = p.partes.length > 1;
        (p.superficies[s] || []).forEach(function (x) {
          linhas.push({ parte_codigo: pt.codigo, parte_nome: pt.nome, variante_sku: s, chave: x[0],
            rotulo: (multi ? pt.nome + ' — ' : '') + x[1], largura_mm: x[2], altura_mm: x[3],
            sangria_mm: x[4] != null ? x[4] : 3, margem_seguranca_mm: x[5] != null ? x[5] : 3, dpi_minimo: x[6] != null ? x[6] : 300 });
        });
      });
      return linhas;
    }

    function servicosDoProduto(produtoCodigo) { return produto(produtoCodigo).servicos.slice(); }

    function validarServicos(produtoCodigo, servicos) {
      var ofertados = servicosDoProduto(produtoCodigo).map(function (s) { return s.codigo; }), vistos = {};
      (servicos || []).forEach(function (s) {
        if (ofertados.indexOf(s) < 0) throw new ErroRegra('servico_indisponivel', { servico: s });
        if (vistos[s]) throw new ErroRegra('servico_duplicado', { servico: s });
        vistos[s] = true;
      });
    }

    function prazoServicos(produtoCodigo, servicos) {
      return servicosDoProduto(produtoCodigo).filter(function (s) { return (servicos || []).indexOf(s.codigo) >= 0; })
        .reduce(function (t, s) { return t + s.prazo_dias; }, 0);
    }

    // TELA: serviços escolhidos com nome, descrição e soma em centavos
    function resumoServicos(produtoCodigo, servicos) {
      validarServicos(produtoCodigo, servicos);
      var lista = servicosDoProduto(produtoCodigo).filter(function (s) { return (servicos || []).indexOf(s.codigo) >= 0; }).map(function (s) {
        var d = (cat.servicos_adicionais || {})[s.codigo] || {};
        return { codigo: s.codigo, nome: d.nome || s.codigo, descricao: d.descricao || '', preco: s.preco, prazo_dias: s.prazo_dias };
      });
      var c = lista.reduce(function (t, s) { return t + cent(s.preco); }, 0);
      return { itens: lista, preco_total: reais(c), prazo_dias: lista.reduce(function (t, s) { return t + s.prazo_dias; }, 0) };
    }

    // Recota e compara com o preço que o cliente viu (como loja.adicionar_item): erro preco_mudou se divergir
    function conferirPreco(produtoCodigo, opcoes, quantidade, precoEsperado, servicos) {
      validarServicos(produtoCodigo, servicos);
      var c = cotar(produtoCodigo, opcoes, quantidade);
      if (cent(c.preco_total) !== cent(precoEsperado))
        throw new ErroRegra('preco_mudou', { esperado: precoEsperado, atual: c.preco_total });
      return c;
    }

    function pesoItem(produtoCodigo, skus, quantidade) {
      var p = produto(produtoCodigo), t = 0;
      for (var i = 0; i < skus.length; i++) { if (p.logistica[skus[i]] == null) return null; t += p.logistica[skus[i]]; }
      return t * quantidade;
    }

    // "A partir de": variante mais barata de cada parte, na menor quantidade comum (como api.produtos)
    function precoEntrada(produtoCodigo) {
      var p = produto(produtoCodigo), qs = null;
      p.partes.forEach(function (pt) {
        var daParte = {};
        pt.variantes.forEach(function (v) { Object.keys(v.precos).forEach(function (q) { daParte[q] = true; }); });
        var lista = Object.keys(daParte).map(Number);
        qs = qs == null ? lista : qs.filter(function (q) { return lista.indexOf(q) >= 0; });
      });
      var q = Math.min.apply(null, qs);
      var total = p.partes.reduce(function (s, pt) {
        return s + Math.min.apply(null, pt.variantes.filter(function (v) { return v.precos[q] != null; }).map(function (v) { return cent(v.precos[q]); }));
      }, 0);
      return { quantidade_minima: q, preco_entrada: reais(total), preco_unitario_entrada: arred4(total / 100 / q) };
    }

    // Configuração padrão: a opção padrão de cada atributo
    function opcoesPadrao(produtoCodigo) {
      var p = produto(produtoCodigo), r = [];
      p.partes.forEach(function (pt) { pt.atributos.forEach(function (a) {
        var o = a.opcoes.filter(function (x) { return x.padrao; })[0] || a.opcoes[0]; r.push(o.codigo);
      }); });
      return r;
    }

    return {
      catalogo: cat, produto: produto, produtoPorSlug: function (s) { return porSlug[s] || null; },
      opcaoInfo: function (pc, c) { return produto(pc)._opcao[c] || null; },
      resolverVariantes: function (pc, o) { return resolverVariantes(produto(pc), o); },
      opcoesValidas: opcoesValidas, incompatibilidades: incompatibilidades, faixaQuantidade: faixaQuantidade,
      quantidadesTabeladas: quantidadesTabeladas, cotar: cotar, cotarQuantidades: cotarQuantidades, precoPacote: precoPacote,
      faixaEfetiva: faixaEfetiva, quantidadeMaisProxima: quantidadeMaisProxima, avaliarOpcao: avaliarOpcao, opcoesPadrao: opcoesPadrao,
      producaoDisponivel: producaoDisponivel, filasVetadas: filasVetadas, inicioProducao: inicioProducao,
      somarDiasUteis: somarDiasUteis, ehDiaUtil: ehDiaUtil, frete: frete, gabaritosDisponiveis: gabaritosDisponiveis,
      superficiesDasVariantes: superficiesDasVariantes,
      servicosDoProduto: servicosDoProduto, validarServicos: validarServicos, prazoServicos: prazoServicos, resumoServicos: resumoServicos,
      conferirPreco: conferirPreco, pesoItem: pesoItem, precoEntrada: precoEntrada,
      centavos: cent, reais: reais
    };
  }

  PG.Regras = { criar: criar, ErroRegra: ErroRegra };
})();
