/* Vitrine #/componentes: todos os componentes [NOVO] com os estados, para a revisão do DS e a aprovação do dono (P27). */
(function () {
  'use strict';
  var C = function () { return PG.Componentes; };
  var U = function () { return PG.App.Util; };
  var esc = function (s) { return C().esc(s); };
  var ic = function (n) { return C().icone(n); };
  var NOVO = '<span class="marca-novo">NOVO</span>';

  function lum(hex) {
    var m = hex.replace('#', ''); if (m.length === 3) m = m.split('').map(function (c) { return c + c; }).join('');
    var c = [0, 2, 4].map(function (i) { var x = parseInt(m.slice(i, i + 2), 16) / 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  }
  function razao(a, b) { var x = lum(a), y = lum(b); return ((Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)).toFixed(1).replace('.', ','); }
  function valorVar(nome) {
    var v = getComputedStyle(document.documentElement).getPropertyValue('--' + nome).trim();
    if (/^#/.test(v)) return v.toUpperCase();
    var t = document.createElement('div'); t.style.color = v; document.body.appendChild(t);
    var rgb = getComputedStyle(t).color.match(/\d+/g); t.remove();
    return rgb ? '#' + rgb.slice(0, 3).map(function (n) { return ('0' + Number(n).toString(16)).slice(-2); }).join('').toUpperCase() : v;
  }

  var CORES_DS = ['azul-pg', 'azul-pg-700', 'azul-pg-100', 'kraft', 'kraft-escuro', 'kraft-100', 'superficie', 'superficie-alt', 'tinta', 'tinta-suave', 'linha', 'sucesso', 'erro'];
  var CORES_NOVAS = ['aviso', 'aviso-100', 'aviso-borda', 'sucesso-100', 'sucesso-borda', 'erro-100', 'erro-borda', 'info-borda', 'borda-controle', 'texto-sobre-escuro-suave', 'borda-sobre-escuro', 'desab-superficie', 'desab-borda', 'desab-texto'];

  function paleta(nomes, novo) {
    return '<ul class="paleta">' + nomes.map(function (n) {
      var v = valorVar(n);
      return '<li class="cor"><div class="cor__amostra cor--' + n + '"><span>' + (novo ? 'NOVO' : 'DS') + '</span></div>' +
        '<div class="cor__info"><code>--' + n + '</code><br>' + v + '<br>' +
        'sobre branco ' + razao(v, '#FFFFFF') + ':1 · com tinta ' + razao(v, '#0F1B2D') + ':1</div></li>';
    }).join('') + '</ul>';
  }

  function secao(id, titulo, texto, corpo, novo) {
    return '<section class="vitrine-secao" id="sec-' + id + '" aria-labelledby="t-' + id + '"><div class="container">' +
      '<h2 id="t-' + id + '">' + esc(titulo) + (novo ? NOVO : '') + '</h2>' + (texto ? '<p class="suave">' + texto + '</p>' : '') + corpo + '</div></section>';
  }
  function amostra(rotulo, html, escuro) {
    return '<div class="vitrine-amostra' + (escuro ? ' sobre-escuro' : '') + '"><span class="rotulo vitrine-amostra__rotulo">' + esc(rotulo) + '</span>' + html + '</div>';
  }

  var SECOES = [['cores', 'Cores'], ['tipografia', 'Tipografia'], ['botoes', 'Botões'], ['campos', 'Campos'], ['quantidade', 'Quantidade'], ['alertas', 'Alertas e avisos'],
    ['opcoes', 'Cartões de opção'], ['pacotes', 'Pacotes e carrossel'], ['produtos', 'Produtos e catálogo'], ['chips', 'Chips e filtros'], ['navegacao', 'Migalhas, vazio e carregando'],
    ['camadas', 'Modal e drawer'], ['barra', 'Barra fixa'], ['marca', 'Logo e WhatsApp'], ['cookies', 'Cookies']];

  function render(main) {
    var html =
      '<div class="container"><nav class="migalhas" aria-label="Você está em"><ol><li><a href="#/">Início</a></li><li><span aria-current="page">Componentes</span></li></ol></nav>' +
      '<div class="vitrine-abertura sobre-escuro">' +
      '<div class="vitrine-abertura__texto"><p class="rotulo rotulo--claro">Sistema de componentes</p>' +
      '<h1>Componentes da PG Embalagem</h1>' +
      '<p class="vitrine-intro">Tudo o que o design system ainda não tinha e o protótipo precisou criar. Os marcados com ' + NOVO + ' aguardam a revisão do especialista de design system e a <strong>sua aprovação</strong> antes de entrar no design system. As fichas técnicas de cada componente ficam com a equipe do projeto.</p></div>' +
      '<div class="vitrine-abertura__caixa" aria-hidden="true">' + C().caixaPG('pg-caixa--grande') + '</div></div></div>' +
      '<nav class="vitrine-nav" aria-label="Seções da vitrine"><div class="container"><ul>' + SECOES.map(function (s) { return '<li><a href="#/componentes?secao=' + s[0] + '">' + s[1] + '</a></li>'; }).join('') + '</ul></div></nav>';

    html += secao('cores', 'Cores', 'As 13 cores do design system e os tokens novos de estado, borda de controle, fundo escuro e desabilitado. O contraste é calculado aqui mesmo, a partir das variáveis em uso.',
      '<div class="proporcao" aria-hidden="true"><span class="proporcao__neutros"></span><span class="proporcao__azul"></span><span class="proporcao__kraft"></span></div>' +
      '<ul class="legenda-proporcao"><li><span class="legenda-proporcao__cor legenda-proporcao__cor--neutros" aria-hidden="true"></span>Neutros 60%</li>' +
      '<li><span class="legenda-proporcao__cor legenda-proporcao__cor--azul" aria-hidden="true"></span>Azul PG 30%</li>' +
      '<li><span class="legenda-proporcao__cor legenda-proporcao__cor--kraft" aria-hidden="true"></span>Kraft 10%</li></ul>' +
      '<p class="pequeno suave espaco-topo-2">O kraft é tempero: detalhe, ícone e ilustração. Nunca texto sobre fundo claro (use kraft-escuro).</p>' +
      '<h3 class="vitrine-subtitulo">Do design system</h3>' + paleta(CORES_DS, false) + '<h3 class="vitrine-subtitulo">Novos ' + NOVO + '</h3>' + paleta(CORES_NOVAS, true));

    html += secao('tipografia', 'Tipografia', 'Michroma só em títulos curtos de destaque, rótulos e números de passo; Inter em todo o resto. Abaixo de 768 px os títulos diminuem mantendo o degrau entre eles.',
      '<div class="tipo-amostra">' +
      '<div><code>display</code><span class="display tipo-destaque">Embalagem com a sua marca</span></div>' +
      '<div><code>titulo-1</code><span class="titulo-1 tipo-destaque">Caixa para envio</span></div>' +
      '<div><code>titulo-2</code><span class="titulo-2 tipo-destaque">Escolha o papel</span></div>' +
      '<div><code>titulo-3</code><span class="titulo-3 tipo-destaque">Prazo e entrega</span></div>' +
      '<div><code>corpo</code><span>Caixa kraft 26 x 9 x 18 cm, papelão onda E, impressa por fora em 4 cores.</span></div>' +
      '<div><code>pequeno</code><span class="pequeno suave">O prazo conta a partir da aprovação da arte.</span></div>' +
      '<div><code>rotulo</code><span class="rotulo">Como funciona</span></div>' +
      '<div><code>números</code><span class="preco titulo-3">R$ 1.234,50 · 25 · 50 · 100 un.</span></div></div>');

    var botoesClaros = '<div class="linha-amostras">' +
      '<button class="botao botao--primario" type="button">Adicionar ao carrinho</button>' +
      '<button class="botao botao--secundario" type="button">Pedir orçamento</button>' +
      '<button class="botao botao--texto" type="button">Ver detalhes</button>' +
      '<button class="botao botao--primario botao--compacto" type="button">' + ic('carrinho') + ' Compacto</button>' +
      '<button class="botao-icone botao-icone--borda" type="button" aria-label="Editar item">' + ic('editar') + '</button>' +
      '<button class="botao botao--primario" type="button" aria-disabled="true">Indisponível</button>' +
      '<button class="botao botao--primario" type="button" aria-busy="true"><span class="botao__giro" aria-hidden="true"></span> Enviando…</button></div>';
    var botoesEscuros = '<div class="linha-amostras">' +
      '<button class="botao botao--primario" type="button">Ver produtos</button>' +
      '<button class="botao botao--secundario" type="button">Falar no WhatsApp</button>' +
      '<button class="botao botao--texto" type="button">Como funciona</button></div>';
    html += secao('botoes', 'Botões', 'Um só primário por tela. Sobre o azul da marca, o primário fica claro e o secundário ganha borda branca; nunca texto branco sobre kraft. Indisponível usa borda tracejada, além da cor.',
      amostra('Sobre fundo claro', botoesClaros) + amostra('Sobre azul-pg', botoesEscuros, true), true);

    html += secao('campos', 'Campos', 'Rótulo sempre visível, ajuda permanente e erro que soma à ajuda, sem apagá-la. Bordas de campo com 4,6:1 de contraste.',
      '<div class="grade-2"><div>' +
      '<div class="campo"><label class="campo__rotulo" for="v-nome">Nome da empresa</label><input class="entrada" id="v-nome" type="text" autocomplete="organization" aria-describedby="v-nome-ajuda"><p class="campo__ajuda" id="v-nome-ajuda">Como aparece na nota fiscal.</p></div>' +
      '<div class="campo campo--erro"><label class="campo__rotulo" for="v-email">E-mail</label><input class="entrada" id="v-email" type="email" value="contato@" aria-invalid="true" aria-describedby="v-email-ajuda v-email-erro"><p class="campo__ajuda" id="v-email-ajuda">Enviamos a prova da arte para este e-mail.</p><p class="campo__erro" id="v-email-erro">' + ic('erro') + '<span>Falta o domínio depois do @ (por exemplo, @empresa.com.br).</span></p></div>' +
      '<div class="campo"><label class="campo__rotulo" for="v-desab">Cidade <span class="campo__opcional">(preenchida pelo CEP)</span></label><input class="entrada" id="v-desab" type="text" value="São Paulo" disabled></div>' +
      '<div class="campo"><label class="campo__rotulo" for="v-sel">Como conheceu a PG</label><select class="entrada" id="v-sel"><option>Busca no Google</option><option>Indicação</option><option>Instagram</option></select></div>' +
      '</div><div><div data-cep></div><div data-cep-resultado aria-live="polite"></div>' +
      '<fieldset class="campo grupo-pagamento"><legend class="campo__rotulo">Pagamento</legend>' +
      '<label class="escolha"><input type="radio" name="v-pag" checked><span class="escolha__texto">Pix<small>Confirmação imediata. A produção começa depois que você aprova a arte.</small></span></label>' +
      '<label class="escolha"><input type="radio" name="v-pag"><span class="escolha__texto">Boleto<small>Compensa em até 2 dias úteis; a produção começa depois da compensação e da aprovação da arte.</small></span></label>' +
      '<label class="escolha"><input type="radio" name="v-pag" disabled><span class="escolha__texto">Cartão<small>Indisponível no protótipo.</small></span></label></fieldset>' +
      '<label class="escolha"><input type="checkbox" checked><span class="escolha__texto">Quero receber a prova da arte também pelo WhatsApp</span></label>' +
      '</div></div>', true);

    html += secao('quantidade', 'Quantidade', 'Botões − e + com nome próprio, digitação livre e os limites sempre na ajuda (rec. 7). Abaixo, o campo da caixa para envio (25 a 100, múltiplo de 5), o da caixa com tampa (só 25 ou 50) e o travado (brilho + caixa G = exatamente 50). Experimente digitar 77 ou 130.',
      '<div class="grade-2"><div data-qtd-livre></div><div data-qtd-tabela></div><div data-qtd-travada></div></div>', true);

    html += secao('alertas', 'Alertas e avisos', 'Ícone, cor de fundo e borda: o significado nunca depende só da cor. O aviso de mudança automática aparece no ponto da causa, com "Desfazer" (rec. 1).',
      C().alerta('info', 'O prazo conta depois da aprovação da arte', 'Você envia a arte depois de confirmar o pedido.') +
      C().alerta('sucesso', 'Item adicionado ao carrinho', 'Caixa para envio, 50 unidades.', '<a class="botao botao--texto" href="#/carrinho">Ver carrinho</a>') +
      C().alerta('aviso', 'A laminação brilho não sai na modalidade Expressa', 'Com ela, só a entrega Padrão fica disponível.') +
      C().alerta('erro', 'Não entregamos neste CEP', 'Confira os números ou peça um orçamento para combinarmos a entrega.', '<a class="botao botao--texto" href="#/orcamento">Pedir orçamento</a>') +
      amostra('Mudança automática', '<p>Quantidade: <strong data-qtd-demo>100</strong> unidades</p><button type="button" class="botao botao--secundario" data-simular-mudanca>Escolher a caixa G (aceita no máximo 50)</button><div data-mudanca-alvo></div>'), true);

    html += secao('opcoes', 'Cartões de opção', 'Um grupo é um radiogroup: Tab entra no grupo, as setas escolhem. Uma opção indisponível continua alcançável pelas setas (lê o motivo) mas não é escolhida, e oferece a ação que resolve num clique só. Os dados vêm do motor de regras: experimente trocar o papel, escolher a caixa G ou mudar a quantidade.',
      '<div class="grupo-bloco"><div data-grupo-tamanho></div></div>' +
      '<div class="grupo-bloco"><div data-grupo-papel></div></div>' +
      '<div class="grupo-bloco"><div data-grupo-enob></div></div>' +
      '<div data-opcoes-qtd></div>', true);

    html += secao('pacotes', 'Pacotes e carrossel', 'No celular, os pacotes viram um carrossel com a ponta do próximo à mostra ("peek"), com botões anterior e próximo: funciona sem arrastar. A partir de 1024 px vira grade.',
      '<div data-pacotes></div>', true);

    var cxEnvio = PG.catalogo.produtos.filter(function (p) { return p.codigo === 'caixa_correios'; })[0];
    var cxEd = cxEnvio && cxEnvio.editorial;
    var fita = PG.vitrine.filter(function (v) { return v.codigo === 'fita_personalizada'; })[0];
    var cardOnline = cxEnvio && cxEd
      ? '<li><article class="cartao-produto cartao-produto--online">' +
        '<div class="cartao-produto__midia"><img src="' + esc(cxEd.ilustracao) + '" alt="' + esc(cxEd.ilustracao_alt) + '" width="' + (cxEd.ilustracao_w || 480) + '" height="' + (cxEd.ilustracao_h || 360) + '" decoding="async"></div>' +
        '<div class="cartao-produto__corpo">' +
        '<p class="selo selo--info cartao-produto__selo">Compra online · preço na hora</p>' +
        '<h3 class="cartao-produto__titulo"><a class="cartao-produto__link" href="#/produto/' + esc(cxEnvio.slug) + '">' + esc(cxEnvio.nome) + '<span class="visualmente-oculto">: configurar e ver preço</span></a></h3>' +
        '<p class="cartao-produto__medida">' + esc(cxEd.medida) + '</p>' +
        '<p class="cartao-produto__espec">2 tamanhos · Couché ou Kraft</p>' +
        '<p class="cartao-produto__preco">a partir de <strong>' + esc(U().moeda(cxEd.preco_entrada)) + '</strong> · mín. ' + esc(U().numero(cxEd.quantidade_minima)) + ' un.</p>' +
        '<span class="botao botao--primario botao--bloco cartao-produto__acao" aria-hidden="true">Configurar e ver preço</span>' +
        '</div></article></li>'
      : '';
    var cardOrcamento = fita
      ? '<li><article class="cartao-produto cartao-produto--orcamento">' +
        '<div class="cartao-produto__midia"><img src="' + esc(fita.ilustracao) + '" alt="' + esc(fita.ilustracao_alt) + '" width="' + (fita.ilustracao_w || 480) + '" height="' + (fita.ilustracao_h || 360) + '" decoding="async"></div>' +
        '<div class="cartao-produto__corpo">' +
        '<p class="selo selo--neutro cartao-produto__selo">Sob orçamento</p>' +
        '<h3 class="cartao-produto__titulo"><a class="cartao-produto__link" href="#/orcamento?de=' + esc(fita.slug) + '">' + esc(fita.nome) + '<span class="visualmente-oculto">: pedir orçamento</span></a></h3>' +
        '<p class="cartao-produto__medida">' + esc(fita.medida) + '</p>' +
        '<p class="cartao-produto__espec">' + esc(fita.resumo) + '</p>' +
        '<p class="cartao-produto__preco">Personalizado a partir de <strong>' + esc(U().numero(fita.minimo_personalizado) + ' ' + fita.unidade_plural) + '</strong>' +
        (fita.minimo_liso != null ? ' · liso a partir de ' + esc(U().numero(fita.minimo_liso) + ' ' + fita.unidade_plural) : '') + '</p>' +
        '<span class="botao botao--secundario botao--bloco cartao-produto__acao" aria-hidden="true">Pedir orçamento</span>' +
        '</div></article></li>'
      : '';
    var buscaCatalogo =
      '<p class="pequeno suave vitrine-nota">Exemplo estático do formulário de busca. Procura pelo nome do produto, por sinônimos (como "caixinha", "embalagem" ou "durex") e pelas especificações de material e medida.</p>' +
      '<form class="vitrine-busca" role="search" aria-label="Buscar no catálogo" data-busca-demo>' +
      '<label class="campo__rotulo" for="v-busca">Buscar no catálogo</label>' +
      '<div class="vitrine-busca__linha">' +
      '<div class="vitrine-busca__campo"><span class="vitrine-busca__icone" aria-hidden="true">' + ic('busca') + '</span>' +
      '<input class="entrada vitrine-busca__entrada" id="v-busca" type="search" value="caixinha" placeholder="Ex.: caixa, sacola, fita, kraft" aria-describedby="v-busca-ajuda"></div>' +
      '<button type="button" class="botao botao--secundario botao--compacto vitrine-busca__limpar" data-busca-limpar>Limpar busca</button>' +
      '</div>' +
      '<p class="campo__ajuda" id="v-busca-ajuda">Procura também por sinônimos e especificações.</p></form>';
    var chipsRemoviveis =
      '<p class="pequeno suave vitrine-nota">Cada filtro ativo aparece acima da grade como chip removível: o chip inteiro é um botão de 44 px para retirar um filtro por vez.</p>' +
      '<ul class="chips" aria-label="Filtros ativos de exemplo" data-chips-demo>' +
      '<li><button type="button" class="chip chip--removivel" data-remover="uso:ecommerce" data-chip-nome="E-commerce">E-commerce' + ic('fechar') + '<span class="visualmente-oculto">: remover filtro</span></button></li>' +
      '<li><button type="button" class="chip chip--removivel" data-remover="compra:online" data-chip-nome="Compra online">Compra online' + ic('fechar') + '<span class="visualmente-oculto">: remover filtro</span></button></li>' +
      '</ul>';
    var vazioCatalogo =
      '<div class="vazio">' + C().caixaPG() +
      '<h3 class="vazio__titulo">Nenhum produto com esses filtros</h3>' +
      '<p class="suave">Retire um filtro, busque por outro termo ou peça sob orçamento o modelo que você precisa.</p>' +
      '<div class="vazio__acoes">' +
      '<button type="button" class="botao botao--primario" data-vazio-limpar>Limpar filtros</button>' +
      '<a class="botao botao--secundario" href="#/orcamento">Pedir orçamento do que você precisa</a>' +
      '</div></div>';

    html += secao('produtos', 'Produtos e catálogo', 'Componentes da página inicial e do catálogo: card único de produto (compra online e sob orçamento), busca por sinônimos e especificações, chips removíveis de filtros ativos e estado vazio com saída direta.',
      amostra('Card de produto',
        '<p class="pequeno suave vitrine-nota">Um só link focável por card (no título, cobrindo o card inteiro); a ação no rodapé é visual. Selo azul indica compra online; selo neutro indica sob orçamento.</p>' +
        '<ul class="vitrine-produtos-grade">' + cardOnline + cardOrcamento + '</ul>') +
      amostra('Busca do catálogo', buscaCatalogo) +
      amostra('Filtros ativos em chips removíveis', chipsRemoviveis) +
      amostra('Estado vazio do catálogo', vazioCatalogo), true);

    html += secao('chips', 'Chips e filtros', 'Chips mostram a configuração escolhida (resumo, carrinho). Filtros são botões que ligam e desligam, com estado anunciado (aria-pressed) e um ✓ além da cor.',
      amostra('Chips da configuração', '<ul class="chips"><li class="chip"><b>Tamanho</b> G · 26 x 9 x 18 cm</li><li class="chip"><b>Papel</b> Couché 250g + Onda E</li><li class="chip"><b>Interior</b> Verso branco</li><li class="chip"><b>Acabamento</b> Laminação fosca</li></ul>') +
      amostra('Filtros do catálogo', '<div class="linha-amostras" data-filtros><button type="button" class="filtro" aria-pressed="true">E-commerce</button><button type="button" class="filtro" aria-pressed="false">Lojas e presentes</button><button type="button" class="filtro" aria-pressed="false">Compra online</button><button type="button" class="filtro" aria-pressed="false">Sob orçamento</button></div>') +
      amostra('Selos', '<div class="linha-amostras"><span class="selo">Mín. 50 un.</span><span class="selo selo--info">Compra online · preço na hora</span><span class="selo selo--neutro">Sob orçamento</span><span class="selo selo--sucesso">Economize 25%</span><span class="selo selo--aviso">Só entrega Padrão</span></div>'), true);

    html += secao('navegacao', 'Migalhas, vazio e carregando', '',
      amostra('Migalhas', '<nav class="migalhas" aria-label="Exemplo de migalhas"><ol><li><a href="#/">Início</a></li><li><a href="#/produtos">Produtos</a></li><li><span aria-current="page">Caixa para envio</span></li></ol></nav>') +
      amostra('Estado vazio', '<div class="vazio">' + C().caixaPG() + '<h3 class="vazio__titulo">O seu carrinho está vazio</h3><p class="suave">Escolha uma embalagem e configure do seu jeito.</p><a class="botao botao--primario" href="#/produtos">Ver produtos</a></div>') +
      amostra('Carregando (esqueleto)', '<div class="amostra-esqueleto" aria-hidden="true"><span class="esqueleto esq-titulo"></span><span class="esqueleto esq-linha"></span><span class="esqueleto esq-curta"></span><span class="esqueleto esq-botao"></span></div><p class="visualmente-oculto">Carregando o conteúdo.</p>'), true);

    html += secao('camadas', 'Modal e drawer', 'Abrem com foco no painel, prendem o Tab dentro, deixam o resto inerte, fecham com Esc ou no X e devolvem o foco a quem abriu (rec. 14). Ficam acima do banner de cookies.',
      '<div class="linha-amostras"><button type="button" class="botao botao--secundario" data-abrir-modal>Abrir "Saiba mais" (modal)</button>' +
      '<button type="button" class="botao botao--secundario" data-abrir-drawer>Abrir gabaritos (drawer)</button>' +
      '<button type="button" class="botao botao--secundario" data-abrir-baixo aria-expanded="false">Abrir resumo (drawer de baixo)</button></div>', true);

    html += secao('barra', 'Barra fixa inferior', 'Abaixo de 1024 px (celular e tablet), o total e o botão principal ficam numa barra fixa; "Ver resumo" abre o detalhe. A página reserva o espaço da barra, e o banner de cookies fica acima dela, nunca por cima.',
      '<button type="button" class="botao botao--secundario" data-alternar-barra aria-pressed="false">Mostrar a barra fixa de exemplo</button><p class="pequeno suave espaco-topo-2">No desktop (1024 px ou mais) a barra não aparece: o resumo fica numa coluna ao lado.</p>', true);

    html += secao('marca', 'Logo e WhatsApp', 'O logo atual some sobre o azul-pg; até existir a versão negativa, o rodapé usa uma placa clara com a área de proteção. O WhatsApp flutua só na home e no catálogo; nas outras telas fica no conteúdo, com as cores da marca.',
      '<div class="grade-2">' + amostra('Logo sobre fundo claro (mín. 120 px)', '<img src="img/pg-logo.jpg" alt="PG Embalagem" width="132" height="63">') +
      amostra('Placa provisória sobre azul-pg [PROVISÓRIO]', '<span class="placa-logo"><img src="img/pg-logo.jpg" alt="PG Embalagem" width="132" height="63"></span>', true) + '</div>' +
      amostra('WhatsApp no conteúdo', '<a class="whatsapp-inline" href="' + PG.empresa.whatsapp_link + '" target="_blank" rel="noopener">' + ic('whatsapp') + ' Falar no WhatsApp<span class="visualmente-oculto"> (abre em nova aba)</span></a>'), true);

    html += secao('cookies', 'Banner de cookies', '"Rejeitar opcionais" no mesmo nível de "Aceitar todos" (rec. 10). Abaixo de 1024 px ele fica acima da barra fixa e empurra o WhatsApp, sem cobrir o botão principal.',
      '<button type="button" class="botao botao--secundario" data-reabrir-cookies>Mostrar o banner de novo</button>', true);

    main.innerHTML = html;
    ligar(main);
    return { titulo: 'Componentes', descricao: 'Vitrine dos componentes do protótipo da PG Embalagem, com estados e contraste.', aposRender: function () { rolarParaSecao(); } };
  }

  function rolarParaSecao() {
    var q = PG.Rotas.atual().query; if (!q.secao) return;
    var alvo = document.getElementById('sec-' + q.secao);
    if (alvo) { alvo.scrollIntoView(); var h = alvo.querySelector('h2'); if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); } }
  }

  function ligar(main) {
    var R = PG.regras;
    // CEP
    var cepRes = main.querySelector('[data-cep-resultado]');
    main.querySelector('[data-cep]').appendChild(C().campoCep({
      id: 'v-cep', rotulo: 'CEP de entrega', botao: 'Calcular frete',
      ajuda: 'Só os 8 números; o traço entra sozinho. Exemplo: 01310-100.',
      aoEnviar: function (cep) {
        var lista = R.frete({ skus: ['CX-P-COU-K'], quantidade: 50, opcoes: ['13.5x9x18cm', 'couche_250_ondae', 'ondae_verso_kraft', 'sem'], cep: cep });
        if (!lista.length) {
          cepRes.innerHTML = C().alerta('erro', 'Não entregamos neste CEP', 'Confira os números ou peça um orçamento.');
          return;
        }
        cepRes.innerHTML = '<ul class="resultado-frete">' + lista.map(function (f) {
          return '<li><span><strong>' + esc(f.servico_nome) + '</strong><br><span class="pequeno suave">entrega em ' +
            U().data(f.data_entrega) + ' · envie a arte até ' + esc(f.corte_arte) + '</span></span>' +
            '<strong class="preco">' + U().moeda(f.preco_frete) + '</strong></li>';
        }).join('') + '</ul>';
      }
    }));
    // quantidades
    var fl = R.faixaEfetiva('caixa_correios', R.opcoesPadrao('caixa_correios'));
    main.querySelector('[data-qtd-livre]').appendChild(C().campoQuantidade({
      id: 'v-q1', rotulo: 'Quantidade (caixa para envio)', valor: 50, min: fl.minimo, max: fl.maximo, passo: fl.multiplo,
      mensagemAcima: function (m) { return 'Online vendemos até ' + m + ' unidades.'; },
      acaoAcima: function (v) { return '<a href="#/orcamento?de=caixa-correios&qtd=' + v + '">Pedir orçamento para ' + v + ' unidades</a>'; }
    }));
    var ft = R.faixaEfetiva('caixa_tampa', R.opcoesPadrao('caixa_tampa')), slugTampa = R.produto('caixa_tampa').slug;
    main.querySelector('[data-qtd-tabela]').appendChild(C().campoQuantidade({ id: 'v-q2', rotulo: 'Quantidade (caixa com tampa)', valor: 25, min: ft.minimo, max: ft.maximo, valores: ft.quantidades_tabeladas,
      mensagemAcima: function (m) { return 'Online vendemos até ' + m + ' unidades.'; },
      acaoAcima: function (v) { return '<a href="#/orcamento?de=' + slugTampa + '&amp;qtd=' + v + '">Pedir orçamento para ' + v + ' unidades</a>'; }
    }));
    var fx = R.faixaEfetiva('caixa_correios', ['26x9x18cm', 'couche_250_ondae', 'ondae_verso_kraft', 'lam_brilho']);
    main.querySelector('[data-qtd-travada]').appendChild(C().campoQuantidade({ id: 'v-q3', rotulo: 'Quantidade (brilho + caixa G)', valor: 50, min: fx.minimo, max: fx.maximo, passo: 5,
      ajuda: 'Com laminação brilho e caixa G, só 50 unidades: o brilho exige no mínimo 50 e a caixa G aceita no máximo 50.' }));

    // mudança automática com Desfazer
    var bm = main.querySelector('[data-simular-mudanca]');
    bm.addEventListener('click', function () {
      var alvo = main.querySelector('[data-qtd-demo]'), antes = alvo.textContent;
      alvo.textContent = '50';
      var caixa = main.querySelector('[data-mudanca-alvo]'); caixa.innerHTML = '';
      caixa.appendChild(C().avisoMudanca({ texto: 'A caixa G aceita no máximo 50 unidades, então mudamos de ' + antes + ' para 50.', aoDesfazer: function () { alvo.textContent = antes; }, focoDepois: function () { return bm; } }));
    });

    // grupos de opções a partir do motor de regras (Tamanho, Papel, Acabamento + Quantidade)
    var config = ['13.5x9x18cm', 'kraft_140_ondae', 'ondae_verso_kraft', 'sem'], qtd = 100;
    var prod = R.produto('caixa_correios');
    var info = function (c) { return R.opcaoInfo('caixa_correios', c); };
    var ajustes = {};
    prod.ajustes.forEach(function (aj) { ajustes[aj.opcao] = aj; });
    var grupos = {};
    function limparAvisos() {
      Object.keys(grupos).forEach(function (k) { grupos[k].limparAviso(); });
    }
    // o aviso entra logo abaixo da legenda do grupo afetado
    function mostrarAviso(chave, op) {
      limparAvisos();
      grupos[chave].mostrarAviso(C().avisoMudanca(op));
    }
    function textoAjuste(motivo, antes, depois) {
      var m = (motivo || 'Esta escolha exige outra quantidade').replace(/\.$/, '');
      if (/^(Caixa|Laminação)\s/.test(m)) m = 'A ' + m.charAt(0).toLowerCase() + m.slice(1);
      return m + ', então mudamos de ' + antes + ' para ' + depois + '.';
    }
    function precoAjuste(codigo) {
      var aj = ajustes[codigo];
      if (!aj) return null;
      return aj.tipo === 'percentual'
        ? '+' + String(aj.valor).replace('.', ',') + '% no preço'
        : '+ ' + U().moeda(aj.valor) + ' por unidade';
    }
    function opcoesDe(chave) {
      var a = prod.partes[0].atributos.filter(function (x) { return x.chave === chave; })[0];
      return a.opcoes.map(function (o) {
        var av = R.avaliarOpcao('caixa_correios', config, qtd, o.codigo);
        var selos = [];
        var regra = prod.regras_quantidade.filter(function (r) { return r.opcao === o.codigo; })[0];
        if (regra && regra.minimo) selos.push({ texto: 'Mín. ' + regra.minimo + ' un.' });
        if (regra && regra.maximo) selos.push({ texto: 'Máx. ' + regra.maximo + ' un.' });
        if (o.prazo_extra_du) selos.push({ texto: '+' + o.prazo_extra_du + ' dia útil', tipo: 'info' });
        var vet = R.filasVetadas('caixa_correios', [o.codigo]); if (vet.length) selos.push({ texto: 'Só entrega Padrão', tipo: 'aviso' });
        var ind = av.estado.indexOf('indisponivel') === 0;
        var detalhe = av.estado === 'ajusta_quantidade' ? 'Ajusta a quantidade para ' + av.quantidade_nova + ' un.' : null;
        var item = {
          valor: o.codigo, nome: o.rotulo_curto || o.rotulo, detalhe: detalhe, preco: precoAjuste(o.codigo),
          selos: selos, indisponivel: ind, motivo: av.motivo,
          acao: ind && av.acao_rapida ? { texto: av.acao_rapida.texto, aoClicar: function () { aplicarAcaoRapida(chave, o.codigo, av.acao_rapida); } } : null
        };
        // cara de embalagem: amostra reta do papel; letra P/G em Michroma antes das medidas
        if (chave === 'papel') item.amostra = /^kraft/.test(o.codigo) ? 'kraft' : 'couche';
        if (chave === 'tamanho' && o.rotulo_curto && o.rotulo_curto.indexOf(' · ') > 0) {
          item.letra = o.rotulo_curto.split(' · ')[0]; item.nome = o.rotulo; item.nomeCompleto = o.rotulo_curto;
        }
        return item;
      });
    }
    function atual(chave) { return config.filter(function (c) { return info(c).atributo.chave === chave; })[0]; }
    var faixaOp = R.faixaEfetiva('caixa_correios', config);
    // a ajuda diz o limite e qual opção escolhida o causa (motivo_minimo / motivo_maximo da faixa efetiva)
    function ajudaFaixa(f) {
      var motivos = [f.motivo_minimo, f.motivo_maximo].filter(Boolean).map(function (m) { return esc(m.replace(/\.$/, '')); });
      var base = f.travada ? 'Com esta combinação, só ' + f.minimo + ' unidades.'
        : 'De ' + f.minimo + ' a ' + f.maximo + (f.multiplo > 1 ? ', em múltiplos de ' + f.multiplo : '') + '.';
      return base + (motivos.length ? ' ' + motivos.join('. ') + '.' : '');
    }
    var campoQtdOp = C().campoQuantidade({
      id: 'v-opcoes-qtd', rotulo: 'Quantidade', valor: qtd,
      min: faixaOp.minimo, max: faixaOp.maximo, passo: faixaOp.multiplo, ajuda: ajudaFaixa(faixaOp),
      mensagemAcima: function (m) { return 'Com esta configuração vendemos online até ' + m + ' unidades.'; },
      acaoAcima: function (v) { return '<a href="#/orcamento?de=' + prod.slug + '&amp;qtd=' + v + '">Pedir orçamento para ' + v + ' unidades</a>'; },
      aoMudar: function (v) { qtd = v; limparAvisos(); redesenharGrupos(); }
    });
    function redesenharGrupos() {
      grupos.tamanho.atualizar(opcoesDe('tamanho'), atual('tamanho'));
      grupos.papel.atualizar(opcoesDe('papel'), atual('papel'));
      grupos.enobrecimento.atualizar(opcoesDe('enobrecimento'), atual('enobrecimento'));
    }
    function redesenharTudo() {
      var f = R.faixaEfetiva('caixa_correios', config);
      campoQtdOp.configurar({ min: f.minimo, max: f.maximo, passo: f.multiplo, ajuda: ajudaFaixa(f) });
      campoQtdOp.definir(qtd);
      redesenharGrupos();
    }
    function escolher(chave, novo) {
      var av = R.avaliarOpcao('caixa_correios', config, qtd, novo);
      var configAntes = config.slice(), qtdAntes = qtd;
      limparAvisos();
      config = config.filter(function (c) { return info(c).atributo !== info(novo).atributo; }).concat([novo]);
      if (av.estado === 'ajusta_quantidade' && av.quantidade_nova != null) {
        qtd = av.quantidade_nova;
        redesenharTudo();
        mostrarAviso(chave, {
          texto: esc(textoAjuste(av.motivo, qtdAntes, qtd)),
          aoDesfazer: function () { config = configAntes; qtd = qtdAntes; redesenharTudo(); },
          focoDepois: function () { grupos[chave].focar(novo); return null; }
        });
        return;
      }
      redesenharTudo();
    }
    function aplicarAcaoRapida(chave, codigoOpcao, acao) {
      var configAntes = config.slice(), qtdAntes = qtd;
      (acao.trocas || []).forEach(function (t) {
        config = config.filter(function (c) { return info(c).atributo !== info(t.por).atributo; }).concat([t.por]);
      });
      config = config.filter(function (c) { return info(c).atributo !== info(codigoOpcao).atributo; }).concat([codigoOpcao]);
      if (acao.quantidade_nova != null) qtd = acao.quantidade_nova;
      redesenharTudo();
      var partes = (acao.trocas || []).map(function (t) {
        var ti = info(t.por);
        return 'o ' + ti.atributo.rotulo.toLowerCase() + ' para ' + (ti.opcao.rotulo_curto || ti.opcao.rotulo);
      });
      var escolhidoNome = info(codigoOpcao).opcao.rotulo_curto || info(codigoOpcao).opcao.rotulo;
      var texto = 'Trocamos ' + partes.join(', ') + ' e escolhemos ' + escolhidoNome +
        (acao.quantidade_nova != null ? ', mudando a quantidade de ' + qtdAntes + ' para ' + qtd : '') + '.';
      grupos[chave].focar(codigoOpcao);
      mostrarAviso(chave, {
        texto: esc(texto),
        aoDesfazer: function () { config = configAntes; qtd = qtdAntes; redesenharTudo(); },
        focoDepois: function () { grupos[chave].focar(codigoOpcao); return null; }
      });
    }
    grupos.tamanho = C().grupoOpcoes({ id: 'v-tamanho', legenda: 'Tamanho', compacto: true, opcoes: opcoesDe('tamanho'), valor: atual('tamanho'), aoEscolher: function (v) { escolher('tamanho', v); } });
    grupos.papel = C().grupoOpcoes({ id: 'v-papel', legenda: 'Papel', compacto: true, opcoes: opcoesDe('papel'), valor: atual('papel'), aoEscolher: function (v) { escolher('papel', v); } });
    grupos.enobrecimento = C().grupoOpcoes({ id: 'v-enob', legenda: 'Acabamento', descricao: 'Impacto no preço, mínimo e restrições aparecem no cartão antes da escolha.', opcoes: opcoesDe('enobrecimento'), valor: atual('enobrecimento'), aoEscolher: function (v) { escolher('enobrecimento', v); } });
    main.querySelector('[data-grupo-tamanho]').appendChild(grupos.tamanho);
    main.querySelector('[data-grupo-papel]').appendChild(grupos.papel);
    main.querySelector('[data-grupo-enob]').appendChild(grupos.enobrecimento);
    main.querySelector('[data-opcoes-qtd]').appendChild(campoQtdOp);

    // pacotes em carrossel
    var p = R.produto('caixa_correios');
    var itens = p.pacotes.map(function (pk, i) {
      var c = R.precoPacote('caixa_correios', pk.codigo);
      return '<button type="button" class="pacote" aria-pressed="' + (i === 0) + '" data-pacote="' + pk.codigo + '"><span class="pacote__nome">' + esc(pk.nome) + '</span>' +
        '<span class="pacote__itens">' + pk.opcoes.map(function (o) { return '<span class="pacote__item">' + esc(info(o).opcao.rotulo_curto || info(o).opcao.rotulo) + '</span>'; }).join('') + '</span>' +
        '<span class="pacote__preco">' + U().moeda(c.preco_total) + '<small>' + c.quantidade + ' unidades · ' + U().moeda(c.preco_unitario) + ' cada</small></span></button>';
    }).concat(['<button type="button" class="pacote" aria-pressed="false" data-pacote="livre"><span class="pacote__nome">Montar do meu jeito</span><span class="pacote__itens">Escolha cada opção abaixo.</span><span class="pacote__preco">a partir de ' + U().moeda(R.precoEntrada('caixa_correios').preco_entrada) + '<small>25 unidades</small></span></button>']);
    var car = C().carrossel({ titulo: 'Pacotes prontos', itens: itens, viraGrade: true, tagTitulo: 'h3' });
    main.querySelector('[data-pacotes]').appendChild(car);
    car.addEventListener('click', function (ev) {
      var b = ev.target.closest('.pacote'); if (!b) return;
      car.querySelectorAll('.pacote').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
      C().anunciar('Pacote ' + b.querySelector('.pacote__nome').textContent + ' escolhido.');
    });

    // busca e chips de exemplo (seção Produtos e catálogo)
    var formBusca = main.querySelector('[data-busca-demo]');
    if (formBusca) {
      formBusca.addEventListener('submit', function (ev) { ev.preventDefault(); });
      var campoBusca = formBusca.querySelector('#v-busca');
      var limparBusca = formBusca.querySelector('[data-busca-limpar]');
      if (limparBusca && campoBusca) {
        limparBusca.addEventListener('click', function () {
          campoBusca.value = '';
          campoBusca.focus();
          C().anunciar('Busca limpa.');
        });
      }
    }
    var chipsDemo = main.querySelector('[data-chips-demo]');
    if (chipsDemo) {
      chipsDemo.addEventListener('click', function (ev) {
        var b = ev.target.closest('.chip--removivel'); if (!b) return;
        C().anunciar('Exemplo estático: no catálogo remove o filtro ' + b.getAttribute('data-chip-nome') + '.');
      });
    }
    var vazioLimpar = main.querySelector('[data-vazio-limpar]');
    if (vazioLimpar) {
      vazioLimpar.addEventListener('click', function () {
        C().anunciar('Exemplo estático: no catálogo limpa todos os filtros ativos.');
      });
    }

    // filtros
    main.querySelector('[data-filtros]').addEventListener('click', function (ev) { var b = ev.target.closest('.filtro'); if (b) b.setAttribute('aria-pressed', String(b.getAttribute('aria-pressed') !== 'true')); });

    // modal e drawers
    var sv = PG.catalogo.servicos_adicionais.checagem_pro;
    main.querySelector('[data-abrir-modal]').addEventListener('click', function (ev) {
      C().modal({ titulo: sv.nome, gatilho: ev.currentTarget, conteudo: '<p>' + esc(sv.descricao) + '</p><h3 class="titulo-3">Inclui</h3><ul>' + sv.inclui.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul><h3 class="titulo-3">Não inclui</h3><ul>' + sv.nao_inclui.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul><p class="pequeno suave">' + esc(sv.revisoes + ' ' + sv.prazo_nota) + '</p>',
        rodape: '<button type="button" class="botao botao--secundario" data-fechar-camada>Fechar</button><button type="button" class="botao botao--primario" data-fechar-camada>Incluir no pedido por ' + U().moeda(15) + '</button>' });
    });
    main.querySelector('[data-abrir-drawer]').addEventListener('click', function (ev) {
      var g = R.gabaritosDisponiveis(['TAMPA-COU', 'FUNDO-COU']);
      C().drawer({ titulo: 'Gabaritos da caixa com tampa', gatilho: ev.currentTarget,
        conteudo: '<p class="suave">Baixe a faca para montar a arte. O pacote do conjunto traz as duas peças.</p><ul class="lista-acoes">' + g.map(function (x) {
          var f = PG.Formatos.gabarito(x, true);
          var attrs = f.externo ? ' target="_blank" rel="noopener"' : ' download';
          var sufixo = f.externo ? '<span class="visualmente-oculto"> (abre em nova aba)</span>' : '';
          return '<li><a class="botao botao--secundario botao--bloco" href="' + esc(x.url_externa) + '"' + attrs + '>' + ic(f.icone) + ' ' + esc(f.verbo + ' ' + f.texto) + sufixo + '</a></li>';
        }).join('') + '</ul>' +
        '<div class="vazio vazio--pequeno espaco-topo-4">' + C().caixaPG('pg-caixa--pequena') + '<h3 class="vazio__titulo">Caixa Kraft sem gabarito</h3>' +
        '<p class="suave">A faca desta caixa ainda não está no site.</p>' +
        '<a class="whatsapp-inline" href="' + PG.empresa.whatsapp_link + '" target="_blank" rel="noopener">' + ic('whatsapp') + ' Pedir a faca pelo WhatsApp<span class="visualmente-oculto"> (abre em nova aba)</span></a></div>' });
    });
    main.querySelector('[data-abrir-baixo]').addEventListener('click', function (ev) {
      C().drawer({ titulo: 'Resumo da configuração', lado: 'baixo', gatilho: ev.currentTarget, conteudo: '<ul class="chips"><li class="chip"><b>Tamanho</b> P</li><li class="chip"><b>Papel</b> Couché</li><li class="chip"><b>Quantidade</b> 50</li></ul><p class="espaco-topo-4"><strong>' + U().moeda(520) + '</strong> · entrega prevista em ' + U().dataLonga('2027-01-05') + '</p>' });
    });

    // barra fixa
    var barra = null, bb = main.querySelector('[data-alternar-barra]');
    bb.addEventListener('click', function () {
      if (barra) { barra.remover(); barra = null; bb.setAttribute('aria-pressed', 'false'); bb.textContent = 'Mostrar a barra fixa de exemplo'; return; }
      barra = C().barraFixa({
        rotulo: 'Resumo do pedido (exemplo)',
        dados: {
          total: U().moeda(572),
          info: '50 un. · ' + U().moeda(11.44) + ' cada · + frete',
          acao: '<button type="button" class="botao botao--primario">Adicionar ao carrinho</button>'
        },
        detalhes: function () {
          return '<ul class="chips"><li class="chip"><b>Tamanho</b> P</li><li class="chip"><b>Acabamento</b> Laminação fosca</li></ul>' +
            '<p class="espaco-topo-4"><strong>Total ' + U().moeda(572) + '</strong></p>' +
            '<p class="pequeno suave">Prazo contado depois da aprovação da arte.</p>' +
            '<p class="pequeno suave">Frete calculado pelo CEP.</p>';
        },
        rodapeResumo: function () {
          return '<button type="button" class="botao botao--primario" data-fechar-camada>Adicionar ao carrinho</button>';
        }
      });
      barra.montar();
      bb.setAttribute('aria-pressed', 'true'); bb.textContent = 'Esconder a barra fixa de exemplo';
    });
    PG.App.aoSairDaRota(function () { if (barra) barra.remover(); });

    // altura real da barra de seções (usada no scroll-margin-top das seções a partir de 768 px)
    var navSecoes = main.querySelector('.vitrine-nav');
    if (navSecoes && window.ResizeObserver) {
      var obsNav = new ResizeObserver(function () { document.documentElement.style.setProperty('--altura-vitrine-nav', navSecoes.offsetHeight + 'px'); });
      obsNav.observe(navSecoes);
      PG.App.aoSairDaRota(function () { obsNav.disconnect(); document.documentElement.style.removeProperty('--altura-vitrine-nav'); });
    }

    // cookies de novo
    main.querySelector('[data-reabrir-cookies]').addEventListener('click', function () { PG.Estado.apagar('cookies'); PG.App.mostrarCookies(); });
  }

  PG.Rotas.registrar('/componentes', { nome: 'componentes', titulo: 'Componentes', descricao: 'Vitrine dos componentes do protótipo.', render: render,
    manterAoMudarQuery: true, atualizar: function () { rolarParaSecao(); } });
})();
