/* Seed puro: espelho fiel de 04-banco/seed_exemplo_v2.sql (códigos, rótulos e números iguais).
   NÃO editar para efeito de tela: os rótulos exibidos e as regras do protótipo ficam em dados.js.
   testes.html roda contra este objeto, para manter a paridade com 04-banco/testes_v2.sql. */
window.PG = window.PG || {};
PG.seed = {
  catalogo_versao: 1,

  produtos: [
    {
      codigo: 'caixa_correios', slug: 'caixa-correios', nome: 'Caixa para Correios',
      descricao_curta: 'Caixa de papelão personalizada para envios.',
      categoria: 'embalagens',
      qtd_livre: false, qtd_min: null, qtd_max: null, qtd_multiplo: null,
      partes: [
        {
          codigo: 'caixa', nome: 'Caixa', ordem: 1,
          atributos: [
            { chave: 'tamanho', rotulo: 'Tamanho', ordem: 1, papel: 'estrutural', opcoes: [
              { codigo: '13.5x9x18cm', rotulo: '13,5 x 9 x 18 cm', ordem: 1, padrao: true, prazo_extra_du: 0 },
              { codigo: '26x9x18cm', rotulo: '26 x 9 x 18 cm', ordem: 2, padrao: false, prazo_extra_du: 0 } ] },
            { chave: 'papel', rotulo: 'Papel', ordem: 2, papel: 'estrutural', opcoes: [
              { codigo: 'couche_250_ondae', rotulo: 'Couché 250g + Onda E', ordem: 1, padrao: true, prazo_extra_du: 0 },
              { codigo: 'kraft_140_ondae', rotulo: 'Kraft 140g + Onda E', ordem: 2, padrao: false, prazo_extra_du: 0 } ] },
            { chave: 'interior', rotulo: 'Interior', ordem: 3, papel: 'estrutural', opcoes: [
              { codigo: 'ondae_verso_kraft', rotulo: 'Onda E (verso Kraft)', ordem: 1, padrao: true, prazo_extra_du: 0 },
              { codigo: 'ondae_verso_branco', rotulo: 'Onda E (verso Branco)', ordem: 2, padrao: false, prazo_extra_du: 0 } ] },
            { chave: 'enobrecimento', rotulo: 'Enobrecimento', ordem: 4, papel: 'adicional', opcoes: [
              { codigo: 'sem', rotulo: 'Sem enobrecimento', ordem: 1, padrao: true, prazo_extra_du: 0 },
              { codigo: 'lam_fosca', rotulo: 'Laminação fosca externa', ordem: 2, padrao: false, prazo_extra_du: 1 },
              { codigo: 'lam_brilho', rotulo: 'Laminação brilho externa', ordem: 3, padrao: false, prazo_extra_du: 1 } ] }
          ],
          variantes: [
            { sku: 'CX-P-COU-K', opcoes: ['13.5x9x18cm', 'couche_250_ondae', 'ondae_verso_kraft'], precos: { 25: 300, 50: 520, 100: 900 } },
            { sku: 'CX-P-COU-B', opcoes: ['13.5x9x18cm', 'couche_250_ondae', 'ondae_verso_branco'], precos: { 25: 320, 50: 550, 100: 950 } },
            { sku: 'CX-P-KRA-K', opcoes: ['13.5x9x18cm', 'kraft_140_ondae', 'ondae_verso_kraft'], precos: { 25: 280, 50: 490, 100: 860 } },
            { sku: 'CX-P-KRA-B', opcoes: ['13.5x9x18cm', 'kraft_140_ondae', 'ondae_verso_branco'], precos: { 25: 300, 50: 520, 100: 910 } },
            { sku: 'CX-G-COU-K', opcoes: ['26x9x18cm', 'couche_250_ondae', 'ondae_verso_kraft'], precos: { 25: 380, 50: 660, 100: 1150 } },
            { sku: 'CX-G-COU-B', opcoes: ['26x9x18cm', 'couche_250_ondae', 'ondae_verso_branco'], precos: { 25: 400, 50: 690, 100: 1200 } }
          ]
        }
      ],
      ajustes: [
        { opcao: 'lam_fosca', tipo: 'percentual', valor: 10.0 },
        { opcao: 'lam_brilho', tipo: 'por_unidade', valor: 0.5 }
      ],
      incompativeis: [
        { a: 'lam_brilho', b: 'kraft_140_ondae', motivo: 'Laminação brilho não é aplicada em papel Kraft' }
      ],
      pacotes: [
        { codigo: 'economica', nome: 'Econômica', ordem: 1, quantidade_padrao: null,
          opcoes: ['13.5x9x18cm', 'couche_250_ondae', 'ondae_verso_kraft', 'sem'] },
        { codigo: 'recomendada', nome: 'Recomendada', ordem: 2, quantidade_padrao: null,
          opcoes: ['26x9x18cm', 'couche_250_ondae', 'ondae_verso_branco', 'lam_fosca'] }
      ],
      regras_quantidade: [
        { opcao: 'lam_brilho', minimo: 50, maximo: null, motivo: 'Laminação brilho exige no mínimo 50 unidades' },
        { opcao: '26x9x18cm', minimo: null, maximo: 50, motivo: 'Caixa G aceita no máximo 50 unidades' }
      ],
      logistica: { // por variante: peso unitário em gramas
        'CX-P-COU-K': 120, 'CX-P-COU-B': 120, 'CX-P-KRA-K': 120, 'CX-P-KRA-B': 120, 'CX-G-COU-K': 180, 'CX-G-COU-B': 180
      },
      superficies: { // por variante: [chave, rótulo, largura_mm, altura_mm] (sangria 3, margem 3 e 300 dpi são os padrões do schema)
        'CX-P-COU-K': [['externa', 'Face externa', 300, 200]], 'CX-P-COU-B': [['externa', 'Face externa', 300, 200]],
        'CX-P-KRA-K': [['externa', 'Face externa', 300, 200]], 'CX-P-KRA-B': [['externa', 'Face externa', 300, 200]],
        'CX-G-COU-K': [['externa', 'Face externa', 500, 300]], 'CX-G-COU-B': [['externa', 'Face externa', 500, 300]]
      },
      gabaritos: [ // url_externa igual ao seed SQL; a ordem exibida é feita por regras.gabaritosDisponiveis
        { sku: 'CX-P-COU-K', formato: 'pdf', orientacao: 'unica', escopo: 'variante', url_externa: 'https://exemplo.invalid/gabaritos/pdf-unica' },
        { sku: 'CX-P-COU-K', formato: 'ai', orientacao: 'horizontal', escopo: 'variante', url_externa: 'https://exemplo.invalid/gabaritos/ai-horizontal' },
        { sku: 'CX-P-COU-K', formato: 'ai', orientacao: 'vertical', escopo: 'variante', url_externa: 'https://exemplo.invalid/gabaritos/ai-vertical' },
        { sku: 'CX-P-COU-K', formato: 'indd', orientacao: 'unica', escopo: 'variante', url_externa: 'https://exemplo.invalid/gabaritos/indd-unica' }
      ],
      servicos: [
        { codigo: 'checagem_pro', preco: 15.00, prazo_dias: 3, nivel: null },
        { codigo: 'montagem_arte_n7', preco: 149.99, prazo_dias: 3, nivel: 'Nível 7 - Embalagem' }
      ]
    },
    {
      codigo: 'caixa_tampa', slug: 'caixa-tampa', nome: 'Caixa com Tampa e Fundo',
      descricao_curta: 'Caixa de duas peças: tampa e fundo.',
      categoria: 'embalagens',
      qtd_livre: false, qtd_min: null, qtd_max: null, qtd_multiplo: null,
      partes: [
        {
          codigo: 'tampa', nome: 'Tampa', ordem: 1,
          atributos: [
            { chave: 'papel_tampa', rotulo: 'Papel da tampa', ordem: 1, papel: 'estrutural', opcoes: [
              { codigo: 'tampa_couche', rotulo: 'Tampa Couché', ordem: 1, padrao: true, prazo_extra_du: 0 },
              { codigo: 'tampa_kraft', rotulo: 'Tampa Kraft', ordem: 2, padrao: false, prazo_extra_du: 0 } ] },
            { chave: 'enob_tampa', rotulo: 'Enobrecimento da tampa', ordem: 2, papel: 'adicional', opcoes: [
              { codigo: 'sem_tampa', rotulo: 'Sem enobrecimento', ordem: 1, padrao: true, prazo_extra_du: 0 },
              { codigo: 'lam_tampa', rotulo: 'Laminação na tampa', ordem: 2, padrao: false, prazo_extra_du: 0 } ] }
          ],
          variantes: [
            { sku: 'TAMPA-COU', opcoes: ['tampa_couche'], precos: { 25: 100, 50: 180 } },
            { sku: 'TAMPA-KRA', opcoes: ['tampa_kraft'], precos: { 25: 90, 50: 160 } }
          ]
        },
        {
          codigo: 'fundo', nome: 'Fundo', ordem: 2,
          atributos: [
            { chave: 'papel_fundo', rotulo: 'Papel do fundo', ordem: 1, papel: 'estrutural', opcoes: [
              { codigo: 'fundo_couche', rotulo: 'Fundo Couché', ordem: 1, padrao: true, prazo_extra_du: 0 },
              { codigo: 'fundo_kraft', rotulo: 'Fundo Kraft', ordem: 2, padrao: false, prazo_extra_du: 0 } ] }
          ],
          variantes: [
            { sku: 'FUNDO-COU', opcoes: ['fundo_couche'], precos: { 25: 150, 50: 270 } },
            { sku: 'FUNDO-KRA', opcoes: ['fundo_kraft'], precos: { 25: 130, 50: 240 } }
          ]
        }
      ],
      ajustes: [ { opcao: 'lam_tampa', tipo: 'percentual', valor: 10 } ],
      incompativeis: [ { a: 'lam_tampa', b: 'fundo_kraft', motivo: 'Laminação na tampa não combina com fundo Kraft' } ],
      pacotes: [ { codigo: 'padrao', nome: 'Padrão', ordem: 1, quantidade_padrao: null,
        opcoes: ['tampa_couche', 'sem_tampa', 'fundo_couche'] } ],
      regras_quantidade: [],
      logistica: { 'TAMPA-COU': 60, 'TAMPA-KRA': 60, 'FUNDO-COU': 60, 'FUNDO-KRA': 60 },
      superficies: {
        'TAMPA-COU': [['externa', 'Face externa', 250, 180]], 'TAMPA-KRA': [['externa', 'Face externa', 250, 180]],
        'FUNDO-COU': [['externa', 'Face externa', 250, 180]], 'FUNDO-KRA': [['externa', 'Face externa', 250, 180]]
      },
      gabaritos: [
        { sku: 'TAMPA-COU', formato: 'pdf', orientacao: 'unica', escopo: 'conjunto', url_externa: 'https://exemplo.invalid/gabaritos/TAMPA-COU-pdf' },
        { sku: 'TAMPA-COU', formato: 'ai', orientacao: 'unica', escopo: 'conjunto', url_externa: 'https://exemplo.invalid/gabaritos/TAMPA-COU-ai' },
        { sku: 'TAMPA-COU', formato: 'canva', orientacao: 'unica', escopo: 'variante', url_externa: 'https://exemplo.invalid/gabaritos/TAMPA-COU-canva' },
        { sku: 'FUNDO-COU', formato: 'canva', orientacao: 'unica', escopo: 'variante', url_externa: 'https://exemplo.invalid/gabaritos/FUNDO-COU-canva' }
      ],
      servicos: [ { codigo: 'montagem_arte_n7', preco: 199.99, prazo_dias: 4, nivel: 'Nível 7 - Embalagem' } ]
    }
  ],

  servicos_adicionais: {
    checagem_pro: { nome: 'Checagem Pro', descricao: 'Revisão da arte e pequenos ajustes técnicos.', tipo: 'prova' },
    montagem_arte_n7: { nome: 'Montagem de arte (nível 7)', descricao: 'Montagem da arte por um designer.', tipo: 'montagem_arte' }
  },

  // Produção: filas, linhas, tipos de produção por produto, negações e prazos (iguais para os 2 produtos)
  filas: [
    { codigo: 'economico', nome: 'Econômico', corte_arte: '18:00', ordem: 1 },
    { codigo: 'relampago', nome: 'Relâmpago', corte_arte: '16:00', ordem: 2 }
  ],
  linhas: [ { codigo: 'padrao', nome: 'Linha padrão' }, { codigo: 'uv', nome: 'Linha UV' } ],
  tipos_producao: [ // por produto: [fila, linha, prioridade]
    { produto: 'caixa_correios', fila: 'economico', linha: 'padrao', prioridade: 0 },
    { produto: 'caixa_correios', fila: 'relampago', linha: 'padrao', prioridade: 0 },
    { produto: 'caixa_tampa', fila: 'economico', linha: 'padrao', prioridade: 0 },
    { produto: 'caixa_tampa', fila: 'relampago', linha: 'padrao', prioridade: 0 }
  ],
  producao_negada: [
    { opcao: 'lam_brilho', linha: 'padrao', fila: 'relampago', motivo: 'Laminação brilho não é feita na produção Relâmpago' }
  ],
  prazos_producao: [ // por produto, fila e faixa de quantidade (ate null = sem teto)
    { produto: 'caixa_correios', fila: 'economico', de: 1, ate: null, dias_uteis: 6, taxa: 36.00 },
    { produto: 'caixa_correios', fila: 'relampago', de: 1, ate: 100, dias_uteis: 4, taxa: 89.00 },
    { produto: 'caixa_correios', fila: 'relampago', de: 101, ate: 500, dias_uteis: 4, taxa: 200.00 },
    { produto: 'caixa_tampa', fila: 'economico', de: 1, ate: null, dias_uteis: 6, taxa: 36.00 },
    { produto: 'caixa_tampa', fila: 'relampago', de: 1, ate: 100, dias_uteis: 4, taxa: 89.00 },
    { produto: 'caixa_tampa', fila: 'relampago', de: 101, ate: 500, dias_uteis: 4, taxa: 200.00 }
  ],

  // Frete: serviços de envio (origem tabela) e regras por faixa de CEP (como inteiro de 8 dígitos) e de peso (g)
  servicos_envio: [
    { codigo: 'economico', nome: 'Econômico', origem: 'tabela', fila: 'economico' },
    { codigo: 'relampago', nome: 'Relâmpago', origem: 'tabela', fila: 'relampago' }
  ],
  regras_frete: [ // faixas meio-abertas [de, ate)
    { servico: 'economico', cep: [1000000, 6000000], peso: [0, 1000000], preco: 11.98, prazo_transporte_du: 5, transportadora: 'Transportadora A' },
    { servico: 'economico', cep: [6000000, 100000000], peso: [0, 1000000], preco: 16.38, prazo_transporte_du: 7, transportadora: 'Transportadora A' },
    { servico: 'relampago', cep: [1000000, 6000000], peso: [0, 1000000], preco: 13.31, prazo_transporte_du: 2, transportadora: 'Transportadora B' },
    { servico: 'relampago', cep: [6000000, 100000000], peso: [0, 1000000], preco: 21.91, prazo_transporte_du: 5, transportadora: 'Transportadora B' }
  ],

  feriados: [
    { data: '2026-12-24', nome: 'Recesso de Natal', tipo: 'recesso_operacional' },
    { data: '2026-12-25', nome: 'Natal', tipo: 'nacional' },
    { data: '2026-12-31', nome: 'Recesso de Ano Novo', tipo: 'recesso_operacional' },
    { data: '2027-01-01', nome: 'Confraternização Universal', tipo: 'nacional' }
  ]
};
