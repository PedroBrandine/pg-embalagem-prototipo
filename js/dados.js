/* Camada de exibição e dados editoriais do protótipo. Parte do seed puro (dados-seed.js), copia e ajusta:
   - nomes próprios da PG no lugar dos nomes herdados do Printi (P6), inclusive nos textos de motivo;
   - quantidade livre só na caixa de correio (P8 revista);
   - textos editoriais (nome, uso, tipo, medidas, especificações, SEO, texto alternativo), as 5 categorias, as fotos e os 17 produtos de vitrine sob orçamento.
   O seed puro continua intacto para testes.html. Tudo aqui é FICTÍCIO. */
window.PG = window.PG || {};
(function () {
  'use strict';
  var cat = typeof structuredClone === 'function' ? structuredClone(PG.seed) : JSON.parse(JSON.stringify(PG.seed));

  // ---------------------------------------------------------------- nomes próprios (P6): códigos iguais, rótulos novos
  var NOME_FILA = { economico: 'Padrão', relampago: 'Expressa' };
  cat.filas.forEach(function (f) { f.nome = NOME_FILA[f.codigo] || f.nome; });
  cat.servicos_envio.forEach(function (s) { s.nome = NOME_FILA[s.codigo] || s.nome; });
  cat.producao_negada.forEach(function (n) {
    if (n.opcao === 'lam_brilho' && n.fila === 'relampago') n.motivo = 'A laminação brilho não é produzida na modalidade Expressa';
  });
  cat.servicos_adicionais = {
    checagem_pro: {
      nome: 'Revisão técnica do arquivo', tipo: 'prova',
      descricao: 'Um especialista confere o seu arquivo antes da prova e corrige pequenos detalhes técnicos.',
      inclui: ['Conferência de sangria, margem de segurança e resolução', 'Conversão de cores para impressão (CMYK)', 'Ajuste de fontes que não vieram convertidas', 'Aviso por e-mail com o que foi corrigido'],
      nao_inclui: ['Criar ou redesenhar a arte', 'Trocar textos ou imagens', 'Mudar o layout'],
      revisoes: 'Uma conferência por peça.', prazo_nota: 'Soma 3 dias úteis à produção.'
    },
    montagem_arte_n7: {
      nome: 'Criação da arte por designer', tipo: 'montagem_arte',
      descricao: 'Você manda o logo e as ideias; um designer monta a arte sobre a faca da embalagem e envia a prova.',
      inclui: ['Arte montada sobre a faca de cada peça', 'Uso do seu logo, cores e textos', 'Até 2 rodadas de ajuste na prova'],
      nao_inclui: ['Criação de logo ou identidade visual', 'Fotos ou ilustrações sob encomenda'],
      revisoes: 'Até 2 rodadas de ajuste.', prazo_nota: 'Soma 3 dias úteis à produção na caixa para envio e 4 na caixa para presente.'
    }
  };
  cat.produtos.forEach(function (p) { p.servicos.forEach(function (s) { delete s.nivel; }); });

  // ---------------------------------------------------------------- quantidade livre na caixa de correio (P8) e ajustes P49
  var cx = cat.produtos.filter(function (p) { return p.codigo === 'caixa_correios'; })[0];
  cx.qtd_livre = true; cx.qtd_min = 25; cx.qtd_max = 100; cx.qtd_multiplo = 5;

  // Pacote "Econômica" usa a combinação mais barata: P + Kraft 140 g + verso kraft + sem acabamento (P49)
  var pkEconomica = cx.pacotes.filter(function (pk) { return pk.codigo === 'economica'; })[0];
  if (pkEconomica) pkEconomica.opcoes = ['13.5x9x18cm', 'kraft_140_ondae', 'ondae_verso_kraft', 'sem'];

  // Gabaritos: cada um dos 6 SKUs da caixa recebe os 4 arquivos da faca do seu tamanho (P49)
  var ARQUIVOS_P = [
    ['pdf', 'unica', 'pdf-unica'],
    ['ai', 'horizontal', 'ai-horizontal'],
    ['ai', 'vertical', 'ai-vertical'],
    ['indd', 'unica', 'indd-unica']
  ];
  var ARQUIVOS_G = [
    ['pdf', 'unica', 'g-pdf-unica'],
    ['ai', 'horizontal', 'g-ai-horizontal'],
    ['ai', 'vertical', 'g-ai-vertical'],
    ['indd', 'unica', 'g-indd-unica']
  ];
  var gabsCaixa = [];
  ['CX-P-COU-K', 'CX-P-COU-B', 'CX-P-KRA-K', 'CX-P-KRA-B'].forEach(function (sku) {
    ARQUIVOS_P.forEach(function (a) {
      gabsCaixa.push({ sku: sku, formato: a[0], orientacao: a[1], escopo: 'variante', url_externa: 'https://exemplo.invalid/gabaritos/' + a[2] });
    });
  });
  ['CX-G-COU-K', 'CX-G-COU-B'].forEach(function (sku) {
    ARQUIVOS_G.forEach(function (a) {
      gabsCaixa.push({ sku: sku, formato: a[0], orientacao: a[1], escopo: 'variante', url_externa: 'https://exemplo.invalid/gabaritos/' + a[2] });
    });
  });
  cx.gabaritos = gabsCaixa;
  // E4-R1-CAT-01: a faca da caixa para presente (código caixa_tampa) é a mesma nas 4 variantes (250 × 180 mm); o conjunto (PDF e AI) e o Canva por peça valem para Couché e Kraft
  var ct = cat.produtos.filter(function (p) { return p.codigo === 'caixa_tampa'; })[0];
  if (ct) {
    var ja = {}; ct.gabaritos.forEach(function (g) { ja[g.sku + '|' + g.formato + '|' + g.escopo] = true; });
    var mais = [['TAMPA-KRA', 'pdf', 'conjunto'], ['TAMPA-KRA', 'ai', 'conjunto'], ['TAMPA-KRA', 'canva', 'variante'], ['FUNDO-KRA', 'canva', 'variante']];
    mais.forEach(function (m) {
      if (!ja[m.join('|')]) ct.gabaritos.push({ sku: m[0], formato: m[1], orientacao: 'unica', escopo: m[2], url_externa: 'https://exemplo.invalid/gabaritos/' + m[0] + '-' + m[1] });
    });
  }

  // Rótulos de exibição (termos claros no lugar de jargão gráfico) e rótulos curtos para chips e cartões
  var ATRIBUTOS = { enobrecimento: 'Acabamento', enob_tampa: 'Acabamento da tampa' };
  var OPCOES_ROTULO = {
    '13.5x9x18cm': '13,5 × 9 × 18 cm',
    '26x9x18cm': '26 × 9 × 18 cm',
    couche_250_ondae: 'Couché 250 g + Onda E',
    kraft_140_ondae: 'Kraft 140 g + Onda E',
    sem: 'Sem acabamento',
    sem_tampa: 'Sem acabamento'
  };
  var CURTOS = {
    '13.5x9x18cm': 'P · 13,5 × 9 × 18 cm',
    '26x9x18cm': 'G · 26 × 9 × 18 cm',
    couche_250_ondae: 'Couché 250 g',
    kraft_140_ondae: 'Kraft 140 g',
    ondae_verso_kraft: 'Verso kraft',
    ondae_verso_branco: 'Verso branco',
    tampa_couche: 'Couché', tampa_kraft: 'Kraft', fundo_couche: 'Couché', fundo_kraft: 'Kraft',
    sem_tampa: 'Sem acabamento', lam_tampa: 'Laminação'
  };
  cat.produtos.forEach(function (p) {
    p.partes.forEach(function (pt) {
      pt.atributos.forEach(function (a) {
        if (ATRIBUTOS[a.chave]) a.rotulo = ATRIBUTOS[a.chave];
        a.opcoes.forEach(function (o) {
          if (OPCOES_ROTULO[o.codigo]) o.rotulo = OPCOES_ROTULO[o.codigo];
          if (CURTOS[o.codigo]) o.rotulo_curto = CURTOS[o.codigo];
        });
      });
    });
  });

  // ---------------------------------------------------------------- editorial dos produtos configuráveis
  var EDITORIAL = {
    caixa_correios: {
      nome: 'Caixa para envio', uso: ['ecommerce'], tipo: 'caixa', compra: 'online',
      medida: '13,5 × 9 × 18 cm ou 26 × 9 × 18 cm',
      resumo: 'Caixa de papelão ondulado para envios de e-commerce, impressa por fora com a sua marca.',
      ilustracao: 'img/produto-caixa-correios.svg', ilustracao_alt: 'Caixa de papelão fechada, com a face externa impressa', ilustracao_w: 480, ilustracao_h: 360,
      seo_titulo: 'Caixa para envio personalizada', seo_descricao: 'Caixa de papelão para e-commerce em 2 tamanhos, Couché ou Kraft, impressa com a sua marca. A partir de 25 unidades, preço e prazo na hora.',
      especificacoes: [
        ['Medidas internas', 'P: 13,5 × 9 × 18 cm · G: 26 × 9 × 18 cm'], ['Material', 'Papelão onda E (1,5 mm)'],
        ['Papel externo', 'Couché 250 g ou Kraft 140 g'], ['Impressão', 'Externa, 4 cores (CMYK)'],
        ['Área impressa', 'P: 4 faces externas · G: 4 faces externas (dados de exemplo)'],
        ['Interior', 'Verso kraft ou verso branco, sem impressão'], ['Acabamento', 'Sem acabamento, laminação fosca ou laminação brilho'],
        ['Peso aproximado', 'P: 90 g · G: 160 g por caixa (dados de exemplo)']
      ],
      palavras_chave: ['correios', 'envio', 'papelão', 'ondulado', 'onda E', 'e-commerce'],
      combina: ['cinta_embalagem', 'etiqueta_adesiva', 'flyer_frente_verso'],
      categoria: 'embalagens', foto: 'caixa-correios', fotos: ['caixa-correios', 'caixa-correios-2', 'caixa-correios-3', 'caixa-correios-4'], destaque: true,
      caracteristicas: ['Papelão ondulado onda E', 'Impressão externa em 4 cores', '2 tamanhos: P e G', 'A partir de 25 unidades']
    },
    caixa_tampa: {
      nome: 'Caixa para presente', uso: ['presentes'], tipo: 'caixa', compra: 'online',
      medida: '25 × 18 cm (tampa e fundo)',
      resumo: 'Caixa de duas peças, tampa e fundo, para presentear com a sua marca. Cada peça tem papel e acabamento próprios.',
      ilustracao: 'img/produto-caixa-tampa.svg', ilustracao_alt: 'Caixa com a tampa levantada sobre o fundo', ilustracao_w: 480, ilustracao_h: 360,
      ilustracoes_pecas: { tampa: { src: 'img/peca-tampa.svg', alt: 'Tampa da caixa vista de cima', w: 240, h: 180 }, fundo: { src: 'img/peca-fundo.svg', alt: 'Fundo da caixa, aberto', w: 240, h: 180 } },
      seo_titulo: 'Caixa para presente personalizada', seo_descricao: 'Caixa para presente de duas peças, tampa e fundo: escolha papel e acabamento de cada uma. A partir de 25 unidades, com preço na hora.',
      especificacoes: [
        ['Peças', 'Tampa e fundo, vendidos juntos'], ['Área impressa', 'Tampa: 25 × 18 cm · Fundo: 25 × 18 cm'],
        ['Papel', 'Couché ou Kraft, escolhido por peça'], ['Impressão', 'Externa, 4 cores (CMYK)'], ['Acabamento', 'Laminação opcional só na tampa']
      ],
      palavras_chave: ['tampa', 'fundo', 'duas peças', 'presente', 'kit', 'caixa rígida', 'caixa com tampa'],
      combina: ['cinta_embalagem', 'caixa_doces', 'etiqueta_adesiva'],
      categoria: 'embalagens', foto: 'caixa-tampa', fotos: ['caixa-tampa', 'caixa-tampa-2', 'caixa-tampa-3'], destaque: true,
      caracteristicas: ['Tampa e fundo com papel próprio', 'Couché ou Kraft em cada peça', 'Laminação opcional na tampa', 'A partir de 25 unidades']
    }
  };
  // Mesma regra de precoEntrada em js/regras.js, sem depender do motor carregado na home/catálogo (P40)
  function calcularPrecoEntrada(p) {
    var qs = null;
    p.partes.forEach(function (pt) {
      var daParte = {};
      pt.variantes.forEach(function (v) { Object.keys(v.precos).forEach(function (q) { daParte[q] = true; }); });
      var lista = Object.keys(daParte).map(Number);
      qs = qs == null ? lista : qs.filter(function (q) { return lista.indexOf(q) >= 0; });
    });
    var q = Math.min.apply(null, qs);
    var totalCentavos = p.partes.reduce(function (s, pt) {
      return s + Math.min.apply(null, pt.variantes
        .filter(function (v) { return v.precos[q] != null; })
        .map(function (v) { return Math.round(v.precos[q] * 100); }));
    }, 0);
    return { quantidade_minima: q, preco_entrada: Math.round(totalCentavos) / 100 };
  }

  cat.produtos.forEach(function (p) {
    var e = EDITORIAL[p.codigo];
    var entrada = calcularPrecoEntrada(p);
    e.preco_entrada = entrada.preco_entrada;
    e.quantidade_minima = entrada.quantidade_minima;
    p.editorial = e; p.nome = e.nome; p.descricao_curta = e.resumo;
  });

  // ---------------------------------------------------------------- vitrine sob orçamento (fictícios)
  // Medidas, mínimos e características são dados de exemplo. Até as fotos de banco chegarem, cada item usa uma das ilustrações SVG genéricas.
  var ILU_CAIXA = { src: 'img/produto-caixa-correios.svg', alt: 'Ilustração de uma caixa de papel fechada' };
  var ILU_FITA = { src: 'img/produto-fita.svg', alt: 'Ilustração de uma fita de papel enrolada' };
  var ILU_ETIQ = { src: 'img/produto-adesivo.svg', alt: 'Ilustração de etiquetas adesivas em uma cartela' };
  var ILU_PAPEL = { src: 'img/produto-papel-seda.svg', alt: 'Ilustração de uma folha de papel impressa' };

  function item(o) {
    var ilu = o.ilu;
    return {
      codigo: o.slug.replace(/-/g, '_'), slug: o.slug, nome: o.nome, uso: o.uso, tipo: o.tipo, compra: 'orcamento',
      medida: o.medida, resumo: o.resumo,
      minimo_liso: o.liso == null ? null : o.liso, minimo_personalizado: o.minimo, unidade: 'unidade', unidade_plural: 'un.',
      palavras_chave: o.palavras,
      ilustracao: ilu.src, ilustracao_alt: ilu.alt, ilustracao_w: 480, ilustracao_h: 360,
      seo_titulo: o.seo, seo_descricao: o.descricao,
      categoria: o.categoria, foto: o.slug, fotos: [o.slug, o.slug + '-2'], destaque: !!o.destaque, caracteristicas: o.caracteristicas
    };
  }
  var VITRINE = [
    // Embalagens
    item({ slug: 'caixa-doces', nome: 'Caixa para doces e bombons', uso: ['alimentos', 'presentes'], tipo: 'caixa', categoria: 'embalagens', ilu: ILU_CAIXA,
      medida: '12 × 12 × 4 cm', minimo: 100, destaque: true,
      resumo: 'Caixa de papel cartão com a sua marca, para bombons, brigadeiros e doces finos.',
      palavras: ['doces', 'bombom', 'bombons', 'brigadeiro', 'chocolate', 'confeitaria', 'caixinha'],
      caracteristicas: ['Papel cartão com impressão em 4 cores', 'Berço e divisórias sob consulta', 'Verniz para proteger do manuseio', 'Orçamento a partir de 100 unidades'],
      seo: 'Caixa para doces e bombons personalizada', descricao: 'Caixa de papel cartão para doces, bombons e brigadeiros, impressa com a sua marca. Peça um orçamento a partir de 100 unidades.' }),
    item({ slug: 'caixa-delivery', nome: 'Caixa para delivery', uso: ['alimentos', 'ecommerce'], tipo: 'caixa', categoria: 'embalagens', ilu: ILU_CAIXA,
      medida: '20 × 20 × 8 cm', minimo: 100,
      resumo: 'Caixa de papel para entregar lanches, pizzas e refeições, com a sua marca por fora.',
      palavras: ['delivery', 'entrega', 'lanche', 'pizza', 'marmita', 'hamburguer', 'restaurante'],
      caracteristicas: ['Papel resistente para alimentos', 'Fechamento por encaixe, sem cola', 'Impressão externa com a sua marca', 'Orçamento a partir de 100 unidades'],
      seo: 'Caixa para delivery personalizada', descricao: 'Caixa de papel para delivery de lanches, pizzas e refeições, com a sua marca. Peça um orçamento a partir de 100 unidades.' }),
    item({ slug: 'cinta-embalagem', nome: 'Cinta para embalagem', uso: ['presentes', 'alimentos'], tipo: 'acessorio', categoria: 'embalagens', ilu: ILU_FITA,
      medida: '30 × 5 cm', minimo: 250,
      resumo: 'Faixa de papel que envolve a caixa ou o produto e leva o seu logo e as suas informações.',
      palavras: ['cinta', 'faixa', 'cintilho', 'lacre', 'envolver', 'fechamento'],
      caracteristicas: ['Papel couché ou kraft', 'Impressão em 1 ou 4 cores', 'Sob medida para a sua embalagem', 'Orçamento a partir de 250 unidades'],
      seo: 'Cinta para embalagem personalizada', descricao: 'Cinta de papel para envolver caixas e produtos, com o seu logo e as suas informações. Peça um orçamento a partir de 250 unidades.' }),
    // Rótulos
    item({ slug: 'rotulo-potes', nome: 'Rótulo para potes', uso: ['alimentos'], tipo: 'rotulo', categoria: 'rotulos', ilu: ILU_ETIQ,
      medida: '5 × 5 cm', minimo: 500, destaque: true,
      resumo: 'Rótulo adesivo para potes de geleia, conservas, mel e cosméticos, com a sua marca.',
      palavras: ['rótulo', 'rotulo', 'etiqueta', 'adesivo', 'pote', 'geleia', 'mel', 'conserva'],
      caracteristicas: ['Adesivo em papel ou vinil', 'Resistente à umidade com verniz', 'Corte reto ou redondo', 'Orçamento a partir de 500 unidades'],
      seo: 'Rótulo adesivo para potes personalizado', descricao: 'Rótulo adesivo para potes de geleia, conservas, mel e cosméticos, com a sua marca. Peça um orçamento a partir de 500 unidades.' }),
    item({ slug: 'rotulo-garrafas', nome: 'Rótulo para garrafas', uso: ['alimentos'], tipo: 'rotulo', categoria: 'rotulos', ilu: ILU_ETIQ,
      medida: '8 × 10 cm', minimo: 500,
      resumo: 'Rótulo adesivo para garrafas de cerveja, vinho, sucos e bebidas artesanais.',
      palavras: ['rótulo', 'rotulo', 'etiqueta', 'adesivo', 'garrafa', 'bebida', 'cerveja', 'vinho', 'suco'],
      caracteristicas: ['Adesivo em papel ou vinil', 'Aguenta gelo e condensação', 'Impressão em 4 cores', 'Orçamento a partir de 500 unidades'],
      seo: 'Rótulo adesivo para garrafas personalizado', descricao: 'Rótulo adesivo para garrafas de cerveja, vinho, sucos e bebidas artesanais, com a sua marca. Orçamento a partir de 500 unidades.' }),
    item({ slug: 'rotulo-cosmeticos', nome: 'Rótulo para cosméticos e velas', uso: ['presentes', 'ecommerce'], tipo: 'rotulo', categoria: 'rotulos', ilu: ILU_ETIQ,
      medida: '6 × 4 cm', minimo: 500,
      resumo: 'Rótulo adesivo para cosméticos, velas aromáticas e sabonetes artesanais.',
      palavras: ['rótulo', 'rotulo', 'etiqueta', 'adesivo', 'cosmético', 'cosmeticos', 'vela', 'sabonete', 'aromático'],
      caracteristicas: ['Adesivo em papel ou vinil', 'Verniz que protege da oleosidade', 'Acabamento fosco ou brilho', 'Orçamento a partir de 500 unidades'],
      seo: 'Rótulo para cosméticos e velas personalizado', descricao: 'Rótulo adesivo para cosméticos, velas aromáticas e sabonetes artesanais, com a sua marca. Orçamento a partir de 500 unidades.' }),
    // Etiquetas e tags
    item({ slug: 'tag-roupas', nome: 'Tag para roupas', uso: ['ecommerce', 'presentes'], tipo: 'etiqueta', categoria: 'etiquetas-tags', ilu: ILU_ETIQ,
      medida: '5 × 9 cm', minimo: 250, destaque: true,
      resumo: 'Tag de papel com furo e cordão, para pendurar em roupas, bolsas e acessórios.',
      palavras: ['tag', 'tags', 'etiqueta', 'roupa', 'moda', 'pendurar', 'cordão', 'loja'],
      caracteristicas: ['Papel cartão de 300 g', 'Furo para cordão já incluído', 'Frente e verso impressos', 'Orçamento a partir de 250 unidades'],
      seo: 'Tag para roupas personalizada', descricao: 'Tag de papel cartão com furo e cordão para roupas, bolsas e acessórios, impressa com a sua marca. Orçamento a partir de 250 unidades.' }),
    item({ slug: 'etiqueta-adesiva', nome: 'Etiqueta adesiva para produtos', uso: ['ecommerce', 'alimentos', 'presentes', 'industria'], tipo: 'etiqueta', categoria: 'etiquetas-tags', ilu: ILU_ETIQ,
      medida: '5 × 3 cm', minimo: 500,
      resumo: 'Etiqueta adesiva para identificar produtos, lacrar embalagens e informar lote ou validade.',
      palavras: ['etiqueta', 'adesivo', 'adesiva', 'selo', 'lacre', 'identificação', 'validade', 'lote'],
      caracteristicas: ['Adesivo em papel ou vinil', 'Em rolo ou em folha', 'Formatos retangular, redondo ou especial', 'Orçamento a partir de 500 unidades'],
      seo: 'Etiqueta adesiva para produtos personalizada', descricao: 'Etiqueta adesiva para identificar produtos e lacrar embalagens, em rolo ou folha, com a sua marca. Orçamento a partir de 500 unidades.' }),
    item({ slug: 'tag-preco', nome: 'Tag de preço', uso: ['presentes', 'ecommerce'], tipo: 'etiqueta', categoria: 'etiquetas-tags', ilu: ILU_ETIQ,
      medida: '3 × 6 cm', minimo: 250,
      resumo: 'Tag pequena de papel para marcar preço, tamanho e referência nos produtos da loja.',
      palavras: ['tag', 'tags', 'etiqueta', 'preço', 'preco', 'loja', 'referência', 'varejo'],
      caracteristicas: ['Papel cartão de 250 g', 'Espaço para escrever o preço à mão', 'Furo para cordão ou barbante', 'Orçamento a partir de 250 unidades'],
      seo: 'Tag de preço personalizada', descricao: 'Tag de papel para marcar preço, tamanho e referência dos produtos da sua loja, com a sua marca. Orçamento a partir de 250 unidades.' }),
    // Impressos
    item({ slug: 'flyer-frente', nome: 'Flyer só frente', uso: ['alimentos', 'presentes'], tipo: 'impresso', categoria: 'impressos', ilu: ILU_PAPEL,
      medida: 'A5 (14,8 × 21 cm)', minimo: 500,
      resumo: 'Folha de divulgação impressa só na frente, ideal para entregar na rua e no balcão.',
      palavras: ['flyer', 'panfleto', 'folheto', 'volante', 'divulgação', 'propaganda', 'a5'],
      caracteristicas: ['Papel couché de 115 g', 'Impressão colorida só na frente', 'Tamanho A5', 'Orçamento a partir de 500 unidades'],
      seo: 'Flyer só frente personalizado', descricao: 'Flyer A5 impresso só na frente, em papel couché, para divulgar a sua marca e as suas ofertas. Orçamento a partir de 500 unidades.' }),
    item({ slug: 'flyer-frente-verso', nome: 'Flyer frente e verso', uso: ['alimentos', 'presentes'], tipo: 'impresso', categoria: 'impressos', ilu: ILU_PAPEL,
      medida: 'A5 (14,8 × 21 cm)', minimo: 500, destaque: true,
      resumo: 'Folha de divulgação impressa nos dois lados, com espaço para ofertas, mapa e contatos.',
      palavras: ['flyer', 'panfleto', 'folheto', 'volante', 'divulgação', 'propaganda', 'a5', 'frente e verso'],
      caracteristicas: ['Papel couché de 115 g', 'Impressão colorida nos dois lados', 'Tamanho A5', 'Orçamento a partir de 500 unidades'],
      seo: 'Flyer frente e verso personalizado', descricao: 'Flyer A5 impresso frente e verso, em papel couché, com espaço para ofertas, mapa e contatos. Orçamento a partir de 500 unidades.' }),
    item({ slug: 'folder', nome: 'Folder dobrado', uso: ['industria', 'presentes'], tipo: 'impresso', categoria: 'impressos', ilu: ILU_PAPEL,
      medida: 'A4 dobrado em 3', minimo: 250,
      resumo: 'Folha A4 com duas dobras, para apresentar a empresa, os produtos e os serviços.',
      palavras: ['folder', 'folheto', 'dobrado', 'dobra', 'brochura', 'institucional', 'apresentação'],
      caracteristicas: ['Papel couché de 150 g', 'Duas dobras, em 3 partes', 'Impressão colorida nos dois lados', 'Orçamento a partir de 250 unidades'],
      seo: 'Folder dobrado personalizado', descricao: 'Folder A4 dobrado em 3, impresso nos dois lados, para apresentar a sua empresa e os seus produtos. Orçamento a partir de 250 unidades.' }),
    item({ slug: 'cardapio', nome: 'Cardápio', uso: ['alimentos'], tipo: 'impresso', categoria: 'impressos', ilu: ILU_PAPEL,
      medida: 'A4 (21 × 29,7 cm)', minimo: 50,
      resumo: 'Cardápio impresso para restaurantes, lanchonetes e cafés, com opção de laminação.',
      palavras: ['cardápio', 'cardapio', 'menu', 'restaurante', 'lanchonete', 'café', 'bar', 'laminado'],
      caracteristicas: ['Papel couché de 170 g', 'Laminação que limpa com pano', 'Impressão nos dois lados', 'Orçamento a partir de 50 unidades'],
      seo: 'Cardápio impresso personalizado', descricao: 'Cardápio A4 para restaurantes, lanchonetes e cafés, com opção de laminação que limpa fácil. Peça um orçamento a partir de 50 unidades.' }),
    item({ slug: 'marcador', nome: 'Marcador de página', uso: ['presentes'], tipo: 'impresso', categoria: 'impressos', ilu: ILU_PAPEL,
      medida: '5 × 15 cm', minimo: 250,
      resumo: 'Marcador de papel cartão para livrarias, escritores e brindes de eventos.',
      palavras: ['marcador', 'marca página', 'marca pagina', 'livro', 'livraria', 'brinde', 'leitura'],
      caracteristicas: ['Papel cartão de 300 g', 'Cantos retos ou arredondados', 'Frente e verso impressos', 'Orçamento a partir de 250 unidades'],
      seo: 'Marcador de página personalizado', descricao: 'Marcador de página em papel cartão para livrarias, escritores e brindes, impresso com a sua arte. Orçamento a partir de 250 unidades.' }),
    item({ slug: 'cartaz', nome: 'Cartaz e pôster', uso: ['presentes', 'alimentos'], tipo: 'impresso', categoria: 'impressos', ilu: ILU_PAPEL,
      medida: 'A3 (29,7 × 42 cm)', minimo: 10,
      resumo: 'Cartaz para vitrine, balcão e eventos, em papel couché de boa gramatura.',
      palavras: ['cartaz', 'pôster', 'poster', 'vitrine', 'promoção', 'evento', 'a3'],
      caracteristicas: ['Papel couché de 150 g', 'Impressão colorida de um lado', 'Tamanho A3', 'Orçamento a partir de 10 unidades'],
      seo: 'Cartaz e pôster personalizados', descricao: 'Cartaz e pôster A3 em papel couché para vitrine, balcão e eventos, impressos com a sua arte. Peça um orçamento a partir de 10 unidades.' }),
    // Papelaria corporativa
    item({ slug: 'envelope', nome: 'Envelope personalizado', uso: ['industria', 'presentes'], tipo: 'papelaria', categoria: 'papelaria', ilu: ILU_PAPEL,
      medida: '23 × 11 cm', minimo: 250,
      resumo: 'Envelope de papel com o logo da empresa, para cartas, convites e documentos.',
      palavras: ['envelope', 'carta', 'convite', 'documento', 'timbrado', 'correspondência'],
      caracteristicas: ['Papel offset de 90 g', 'Impressão em 1 ou 4 cores', 'Aba com cola ou com adesivo', 'Orçamento a partir de 250 unidades'],
      seo: 'Envelope personalizado com logo', descricao: 'Envelope de papel 23 × 11 cm com o logo da sua empresa, para cartas, convites e documentos. Orçamento a partir de 250 unidades.' }),
    item({ slug: 'pasta-bolsa', nome: 'Pasta com bolsa', uso: ['industria'], tipo: 'papelaria', categoria: 'papelaria', ilu: ILU_PAPEL,
      medida: 'A4 (21 × 29,7 cm)', minimo: 100,
      resumo: 'Pasta de papel cartão com bolsa interna, para propostas, contratos e kits de apresentação.',
      palavras: ['pasta', 'pasta com bolsa', 'proposta', 'contrato', 'apresentação', 'portfólio', 'corporativo'],
      caracteristicas: ['Papel cartão de 300 g', 'Bolsa interna para folhas A4', 'Laminação fosca opcional', 'Orçamento a partir de 100 unidades'],
      seo: 'Pasta com bolsa personalizada', descricao: 'Pasta A4 de papel cartão com bolsa interna para propostas, contratos e kits, com a sua marca. Orçamento a partir de 100 unidades.' })
  ];

  // As 5 categorias da loja, na ordem do menu. A foto é a vaga em img/fotos/ (PG.foto monta o caminho).
  var CATEGORIAS = [
    { slug: 'embalagens', nome: 'Embalagens', resumo: 'Caixas, cintas e embalagens de papel com a sua marca, para envio, delivery e presente.', foto: 'cat-embalagens' },
    { slug: 'rotulos', nome: 'Rótulos', resumo: 'Rótulos adesivos para potes, garrafas, cosméticos e velas.', foto: 'cat-rotulos' },
    { slug: 'etiquetas-tags', nome: 'Etiquetas e tags', resumo: 'Tags para roupas, etiquetas adesivas e tags de preço para a sua loja.', foto: 'cat-etiquetas' },
    { slug: 'impressos', nome: 'Impressos', resumo: 'Flyers, folders, cardápios, marcadores de página e cartazes.', foto: 'cat-impressos' },
    { slug: 'papelaria', nome: 'Papelaria corporativa', resumo: 'Envelopes e pastas com bolsa com o logo da sua empresa.', foto: 'cat-papelaria' }
  ];

  // Os 2 produtos online levam os mesmos campos novos também na raiz (a tela lê editorial; o seed continua intacto)
  cat.produtos.forEach(function (p) {
    var e = p.editorial;
    ['categoria', 'foto', 'fotos', 'destaque', 'caracteristicas'].forEach(function (k) { p[k] = e[k]; });
  });

  var USOS = [
    { codigo: 'ecommerce', nome: 'E-commerce', descricao: 'Caixas, etiquetas e tags para envio', seo_titulo: 'Embalagens para e-commerce', seo_descricao: 'Caixas de envio, etiquetas e tags com a sua marca para lojas virtuais. Compre online a partir de 25 unidades ou peça um orçamento.' },
    { codigo: 'alimentos', nome: 'Delivery e alimentos', descricao: 'Caixas, rótulos e cardápios', seo_titulo: 'Embalagens para delivery e alimentos', seo_descricao: 'Caixas para doces e delivery, rótulos e cardápios personalizados para padarias e restaurantes. Peça um orçamento para o seu volume.' },
    { codigo: 'industria', nome: 'Indústria', descricao: 'Identificação e papelaria em volume', seo_titulo: 'Embalagens e impressos para indústria', seo_descricao: 'Etiquetas, folders, envelopes e pastas em volume para fábricas e distribuidores, com prazo combinado e entrega para todo o Brasil.' },
    { codigo: 'presentes', nome: 'Lojas e presentes', descricao: 'Caixas para presente, tags e cintas', seo_titulo: 'Embalagens para lojas e presentes', seo_descricao: 'Caixas para presente, tags, cintas e rótulos com a sua marca para lojas, kits e presentes. Compre online ou peça um orçamento.' }
  ];
  var TIPOS = [
    { codigo: 'caixa', nome: 'Caixas' }, { codigo: 'acessorio', nome: 'Cintas' },
    { codigo: 'rotulo', nome: 'Rótulos' }, { codigo: 'etiqueta', nome: 'Etiquetas e tags' },
    { codigo: 'impresso', nome: 'Impressos' }, { codigo: 'papelaria', nome: 'Papelaria' }
  ];
  var COMPRAS = [
    { codigo: 'online', nome: 'Compra online', descricao: 'Preço e prazo na hora' },
    { codigo: 'orcamento', nome: 'Sob orçamento', descricao: 'Respondemos em até 1 dia útil' }
  ];

  // Busca: grupos de termos equivalentes, nos dois sentidos (CAT-02: grupos separados para não ampliar demais)
  var GRUPOS_SINONIMOS = [
    ['correios', 'envio', 'papelao', 'papelão', 'ondulado'],
    ['caixa', 'caixinha'],
    ['adesivo', 'etiqueta', 'selo', 'rotulo', 'lacre'],
    ['tag', 'etiqueta', 'pendente'],
    ['flyer', 'panfleto', 'folheto', 'volante'],
    ['folder', 'folheto', 'dobrado', 'brochura'],
    ['cardapio', 'menu'],
    ['cartaz', 'poster', 'pôster'],
    ['envelope', 'envelopes'],
    ['pasta', 'pasta com bolsa', 'portfolio'],
    ['doces', 'doce', 'bombom', 'bombons', 'brigadeiro'],
    ['delivery', 'entrega', 'tele-entrega'],
    ['cinta', 'faixa', 'cintilho'],
    ['marcador', 'marca pagina', 'marcador de pagina'],
    ['presente', 'presentes', 'kit', 'mimo'],
    ['tampa', 'caixa com tampa', 'caixa rigida']
  ];
  var SINONIMOS = {};
  GRUPOS_SINONIMOS.forEach(function (g) {
    g.forEach(function (t) { SINONIMOS[t] = (SINONIMOS[t] || []).concat(g.filter(function (x) { return x !== t; })); });
  });

  // Caminho das fotos de banco (JPG em 480, 960 e, no hero, 1600 px de largura)
  PG.foto = function (nome, largura) { return 'img/fotos/' + nome + '-' + (largura || 960) + '.jpg'; };
  PG.fotoSrcset = function (nome) { return PG.foto(nome, 480) + ' 480w, ' + PG.foto(nome, 960) + ' 960w'; };
  PG.categorias = CATEGORIAS;

  // Rótulo único das opções em toda a loja: o curto quando existe, senão o completo
  PG.rotuloExibicao = function (opcao) { return opcao ? (opcao.rotulo_curto || opcao.rotulo || opcao.codigo || '') : ''; };
  PG.catalogo = cat;
  PG.vitrine = VITRINE;
  PG.usos = USOS; PG.tipos = TIPOS; PG.compras = COMPRAS;
  PG.sinonimos = SINONIMOS;
  PG.empresa = {
    nome: 'PG Embalagem', cnpj: '00.000.000/0001-00', endereco: 'Rua Exemplo, 123 · São Paulo, SP',
    whatsapp: '(11) 90000-0000', whatsapp_link: 'https://wa.me/5511900000000', email: 'contato@exemplo.invalid',
    horario: 'Segunda a sexta, 8h às 18h', ficticio: true,
    meta_descricao: 'Embalagens personalizadas com a sua marca: caixas para envio e para presente, rótulos, etiquetas, impressos e papelaria corporativa.'
  };
  // o motor é criado na primeira vez que alguma tela precisa dele (não pesa no carregamento de quem não usa)
  var motor = null;
  Object.defineProperty(PG, 'regras', {
    configurable: true,
    get: function () {
      if (!motor && PG.Regras) motor = PG.Regras.criar(cat);
      return motor;
    }
  });
})();
