# Espadilha

Simulador de cassino para estudo, com dez jogos: Mines, Aviãozinho, Caça-níquel, Roleta, Plinko, Blackjack, Poker, Truco paulista, Dominó e Bingo. Os cinco últimos também têm mesas online, com outras pessoas e robôs.

**As fichas são fictícias.** Não existe depósito, saque, Pix, cartão nem prêmio. O site é só diversão, para maiores de 18 anos.

**Site no ar:** https://espadilha.vercel.app

## Como rodar

Você só precisa do [Node.js](https://nodejs.org) 20 ou mais novo. Não há nada para instalar com `npm install`.

```
npm start
```

Abra http://localhost:3000. Para parar, aperte `Ctrl + C`.

Abrir o `index.html` com dois cliques não funciona: o navegador só carrega os módulos JavaScript por um endereço como `localhost`.

O site local usa o mesmo banco do site publicado, então as contas são as mesmas nos dois.

Para rodar os testes das regras:

```
npm test
```

## Como usar

1. Crie uma conta com e-mail e senha.
2. Você recebe 1.000 fichas.
3. Escolha um jogo, defina a aposta e jogue. Cada jogo tem um botão "Como jogar".
4. Para jogar com amigos, abra Mesas online, crie uma mesa e toque em Convidar: o convite vai pelo WhatsApp com uma imagem e o código de quatro letras. Na mesa, o botão do balão manda reações, como "Truco!" e "Chora!".
5. Na Carteira ficam o saldo, o histórico e a recarga grátis até 1.000 fichas.
6. Volte todo dia para pegar o presente e monte seu lugar na mesa na Loja, com retratos, acessórios, molduras, cadeiras, versos de carta, toalhas e aviões. A vitrine do dia troca três itens à meia-noite.
7. Cada rodada dá XP: ele sobe seu nível e avança o passe do mês, que entrega fichas e itens de graça.
8. No Banco, troque fichas por contos (dinheiro de mentira), guarde no cofre, que rende por hora, e invista em ações inventadas.
9. Faça as três Missões do dia e complete as Conquistas para ganhar XP, contos e itens.
10. O XP da semana também vale no Ranking, que dá contos para os dez primeiros.
11. Em Amigos, veja quem está no site, sente na mesma mesa e chame gente nova: os dois ganham um presente.
12. O botão de alto-falante, em cada jogo e no rodapé, liga e desliga o som e a vibração.

## Instalar no celular

O site também é um aplicativo (PWA): instala de graça pelo navegador, sem loja, e abre em tela cheia com o próprio ícone.

- **Android:** abra o site no Chrome e toque em "Instalar o aplicativo", na página inicial.
- **iPhone:** abra no Safari, toque em Compartilhar e em "Adicionar à Tela de Início".

O aplicativo mostra sempre a versão publicada, então não é preciso atualizar nada. Ele precisa de internet, porque as fichas ficam no banco.

Como funciona por dentro: `manifest.webmanifest` diz o nome e os ícones, `js/instalar.js` cuida do botão e `sw.js` mostra `sem-internet.html` quando não há conexão. Em `css/celular.css` ficam os ajustes das telas de jogo: em pé, os controles ficam presos embaixo; deitado, ficam ao lado da mesa.

## Decisão técnica

Usei HTML, CSS e JavaScript puro, sem framework, para o código ficar fácil de explicar. Os jogos contra o computador rodam no navegador, e as mesas online rodam no servidor. As contas e as fichas ficam no Supabase, um banco de dados PostgreSQL com login pronto, então a mesma conta funciona em qualquer aparelho.

```mermaid
flowchart LR
    P["Jogador"] --> S["Site na Vercel"]
    S -->|login| A["Supabase Auth"]
    S -->|cadastro| C["Função espadilha-cadastro"]
    C --> A
    S -->|apostar, pagar, presente, loja, banco| F["Funções do banco"]
    F --> T[("Perfis, apostas, compras e ações")]
    S -->|entrar na mesa e jogar| E["Função espadilha-mesa"]
    E --> M[("Mesas online")]
    E --> T
```

O banco protege as fichas assim:

- cada pessoa só enxerga a própria carteira (RLS, a regra de acesso por linha);
- o site não grava direto nas tabelas, só chama as funções de `supabase/banco.sql`, `supabase/loja.sql`, `supabase/passe.sql`, `supabase/economia.sql`, `supabase/ranking.sql`, `supabase/boteco.sql`, `supabase/amigos.sql` e `supabase/carteira.sql`;
- as funções conferem o saldo, recusam prêmio maior do que o jogo poderia pagar e não cobram nem pagam duas vezes se a internet falhar e o pedido for repetido.

**Limite conhecido:** nos jogos contra o computador, que rodam no navegador, quem entende de programação consegue inventar uma vitória dentro do prêmio máximo. Nas mesas online isso não acontece, porque o sorteio é no servidor. Aqui é aceitável porque as fichas não valem nada.

O projeto do Supabase é dividido com o site Canto do Cupim, por causa do limite de projetos grátis. As tabelas daqui começam com `espadilha_`, e a lista de logins é a mesma nos dois.

## Mesas online

| Jogo | Lugares | Como fica |
| --- | --- | --- |
| Poker | 2 a 6 | Todos contra todos. A próxima mão começa sozinha. |
| Blackjack | 1 a 5 | Todos contra a banca, um de cada vez. |
| Truco | 2 ou 4 | Um contra um, ou duplas em lugares alternados. |
| Dominó | 2 ou 4 | Um contra um, ou duplas em lugares alternados. |
| Bingo | 2 a 6 | Todos ouvem as mesmas bolas, e cada um marca as suas cartelas, de 1 a 3. |

Quem cria a mesa escolhe se os lugares vazios ficam com robôs e se ela aparece na lista ou só abre pelo código.

Como funciona por dentro:

1. O navegador manda a jogada para a função `espadilha-mesa`, que roda no Supabase.
2. A função confere o login e a vez, aplica as mesmas regras de `js/regras/` e grava a mesa e as fichas de uma vez só.
3. Cada pessoa recebe só o que pode ver. O baralho, as bolas que faltam, as pedras e as cartas dos outros nunca saem do servidor.
4. Os navegadores perguntam ao banco, a cada 1,2 segundo, se a mesa mudou.

Cada pessoa tem 25 segundos para jogar. Quem perde a vez duas vezes seguidas sai da mesa, e quem sai no meio perde a aposta. No poker a mão é abandonada, e a parte da aposta que ninguém tinha pagado volta para quem saiu; nos outros jogos, um robô termina no lugar.

Um robô só joga enquanto alguém está com a mesa aberta, porque são os navegadores que avisam o servidor de que o tempo passou. O servidor confere a hora antes de aceitar.

**Reações:** são nove frases prontas, para ninguém escrever ofensa, e cada pessoa manda uma a cada 2 segundos. Elas não passam pela função da mesa: o navegador chama `espadilha_reagir`, e os outros recebem na próxima pergunta ao banco. O balão fica em `js/reacoes.js`, por cima da mesa, que é redesenhada a cada jogada. Para criar uma frase, acrescente nesse arquivo e em `supabase/amigos.sql`; um teste confere se as duas listas são iguais.

## Presente do dia e loja

O presente vale 200 fichas no primeiro dia e sobe 200 a cada dia seguido: 400, 600, 800 e assim por diante. No dia 7 e no dia 30 vem também um item que não está à venda. Quem pula um dia volta ao dia 1.

Os itens da loja só mudam o visual, e nenhum aumenta a chance de ganhar. Retratos, acessórios, molduras e cadeiras custam contos e aparecem para todos nas mesas online. Versos, toalhas e aviões custam fichas e mudam só a tela de quem comprou. Os preços em fichas ficam acima de 1.000 fichas porque a recarga grátis vai até esse valor: sem isso, daria para comprar tudo só recarregando.

Como funciona por dentro:

- o dia vem do relógio do banco, no horário de Brasília, então mudar a hora do celular não adianta;
- cada compra confere o saldo e grava o item na mesma operação, e repetir o pedido não cobra nem paga duas vezes;
- cada verso, toalha ou avião é uma classe de `css/itens.css` com variáveis de cor e estampa. As classes em uso ficam no `<body>`;
- os desenhos dos versos e das toalhas são arquivos SVG em `img/itens/`, com o mesmo nome do item. As estampas dos aviões ficam em `js/desenhos.js`;
- os retratos, as molduras e as cadeiras são desenhados em `js/retratos.js`, e os acessórios em `js/acessorios.js`.

**Vitrine do dia:** são três itens, iguais para todos, que trocam à meia-noite de Brasília: um raro, pelo preço cheio, e dois da loja com 30% de desconto. Item raro só se compra no dia dele, e a loja diz em quantos dias volta. A lista sai de uma conta com a data (`espadilha_vitrine`), sem tarefa agendada, e nada se repete antes de passarem todos. A compra leva o preço que a tela mostrou: se a vitrine trocou nesse meio-tempo, o banco recusa em vez de cobrar mais. Para criar um raro, ponha `true` na coluna `raro`.

**Acessórios:** a pessoa pode usar um na cabeça, um no rosto e um no pescoço, sobre qualquer retrato, e trocar tudo em “Monte seu personagem”, no alto da loja. O boné e os óculos redondos são grátis. Todos são desenhados com as medidas de um rosto de pessoa, e a tabela `ENCAIXES` leva o desenho para o lugar certo no gato, na onça, na capivara, no tucano, no robô e no astronauta. Eles também valem na foto da pessoa.

Para criar um verso ou uma toalha, acrescente uma linha na tabela `espadilha_itens`, uma classe com o mesmo nome em `css/itens.css` e o desenho em `img/itens/`. Para um retrato, moldura, cadeira ou acessório, bastam a linha na tabela e o desenho no arquivo dele.

**Foto da pessoa:** dá para usar a própria foto no lugar do retrato, com moldura, cadeira e acessórios. A pessoa arrasta e aproxima a foto até o rosto ficar no pontilhado (`js/ajuste-foto.js`), e é isso que põe o chapéu e os óculos no lugar certo. O botão “Ajustar foto” abre a mesma janela depois. A foto é recortada e diminuída no aparelho, o que também apaga os dados escondidos no arquivo, como o lugar onde foi tirada. A pessoa escolhe quem vê:

- **Só eu:** fica no navegador (`localStorage`) e nunca é enviada. Os outros veem o retrato;
- **Todos na mesa:** vai para a tabela `espadilha_fotos` e aparece só para quem está na mesma mesa online. Voltar para o retrato apaga a foto do banco.

Tocar na foto de alguém na mesa abre a opção de denunciar. Quem denuncia deixa de ver as fotos daquela pessoa, e com três denúncias de pessoas diferentes a foto é apagada e a pessoa não pode mostrar outra. Para liberar alguém denunciado sem motivo, rode no SQL Editor, trocando `ID`:

```sql
delete from espadilha_denuncias where dono = 'ID';
update espadilha_fotos set bloqueada = false where user_id = 'ID';
```

## Meu Boteco

Cada pessoa tem um bar vazio e compra seis peças com os contos que estão na mão: letreiro, balcão, mesas, música, diversão e luzes. Cada peça tem quatro níveis, e deixar tudo no máximo custa 26.670 contos. O boteco só muda o visual.

- **Visita:** quem tem conta abre o bar dos outros pelo link ou pelo código. O bar mostra só o primeiro nome do dono, que é o mesmo do ranking: quem esconde o nome lá aparece como "Jogador" aqui também.
- **Brinde:** a visita pode deixar um por dia em cada bar. O dono ganha 5 contos, e só os dez primeiros brindes do dia pagam, para ninguém viver de contas falsas. Quem brinda não gasta nada.
- **Por dentro:** preços, visitas e brindes ficam em `supabase/boteco.sql`. O desenho é um SVG só, montado em `js/boteco.js` conforme o nível de cada peça, e a mesma cena entra na imagem do convite. Para criar um nível, são precisos a linha na tabela `espadilha_pecas` e o desenho.

## Amigos e presente do convite

Cada pessoa tem um código de oito letras e números, o mesmo do boteco. Ele vai em todo link que ela manda (`?de=CODIGO`), e quem abre o link escolhe se aceita. Também dá para digitar o código ou tocar em "+ Amigo" ao lado do nome de alguém na mesa online; nesse caso, a pessoa precisa aceitar.

- **O que um vê do outro:** primeiro nome, nível, retrato, se está no site e em que mesa online está. O botão para sentar junto só aparece em mesa que está na lista para todos.
- **Sair da lista:** vale para os dois, e a pessoa não é avisada. Quem foi tirado não consegue se adicionar de novo; só quem tirou pode recomeçar.
- **Presente:** quem cria a conta pelo link de um amigo e termina 5 rodadas ganha 50 contos e a moldura "Bons amigos", e quem chamou ganha o mesmo. Só vale para conta com menos de 3 dias, uma vez por conta, e cada pessoa ganha por até 10 convidados. O limite existe porque o cadastro não confirma o e-mail, e alguém poderia criar contas falsas.
- **Por dentro:** tudo fica em `supabase/amigos.sql`. `js/chegada.js` guarda o código do link até a pessoa entrar e faz a pergunta.

## Banco e mercado

A moeda do banco é o **conto**, também de mentira. Tudo fica salvo na conta da pessoa e aparece no extrato.

- **Câmbio:** 10 fichas valem 1 conto, na ida e na volta. Na ida, só dá para trocar o que passar de 1.000 fichas, porque a recarga grátis vai até esse valor: sem isso, daria para fazer contos sem fim.
- **Cofre (CDB):** rende por hora, mesmo com o jogo fechado: as horas que passaram são somadas quando a pessoa abre o banco. A taxa depende só do nível do cofre: o CDI do jogo é 3% por hora, e cada nível paga um pouco mais do que ele, de 101% a 105%. Guardar ou tirar não muda a taxa. Cabe qualquer valor, mas só rende o que está dentro do limite do nível do cofre, para os juros não crescerem sem fim. O que rende cai no próprio cofre e também rende. Guardar ou tirar no meio da hora não recomeça a contagem: os minutos que passaram contam com o valor antigo, e os que faltam, com o novo. Só esvaziar o cofre encerra a hora.
- **Níveis do cofre:** ampliar custa contos, e é o que dá uso para eles. O custo é sempre o dobro do que rende no nível novo. O pagamento sai da mão e, se faltar, do próprio cofre, sem recomeçar a hora.

  | Nível | Paga | Rende até | Custa |
  | --- | --- | --- | --- |
  | 1 | 101% do CDI (3,03% por hora) | 2.000 | grátis |
  | 2 | 101,5% do CDI (3,045% por hora) | 3.500 | 7.000 |
  | 3 | 102% do CDI (3,06% por hora) | 6.000 | 12.000 |
  | 4 | 102,5% do CDI (3,075% por hora) | 10.000 | 20.000 |
  | 5 | 103% do CDI (3,09% por hora) | 16.000 | 32.000 |
  | 6 | 103,5% do CDI (3,105% por hora) | 25.000 | 50.000 |
  | 7 | 104% do CDI (3,12% por hora) | 40.000 | 80.000 |
  | 8 | 104,5% do CDI (3,135% por hora) | 60.000 | 120.000 |
  | 9 | 105% do CDI (3,15% por hora) | 100.000 | 200.000 |
  | 10 | 105% do CDI (3,15% por hora) | 150.000 | 300.000 |
  | 11 | 105% do CDI (3,15% por hora) | 250.000 | 500.000 |
  | 12 | 105% do CDI (3,15% por hora) | 400.000 | 800.000 |
  | 13 | 105% do CDI (3,15% por hora) | 600.000 | 1.200.000 |
  | 14 | 105% do CDI (3,15% por hora) | 1.000.000 | 2.000.000 |
  | 15 | 105% do CDI (3,15% por hora) | 2.000.000 | 4.000.000 |

- **Ações:** seis empresas inventadas. O preço é sorteado no servidor a cada minuto, igual para todo mundo, e tende a voltar devagar ao valor de partida. Na venda, a corretora fica com 1%.
- **Dividendos:** como na bolsa, cada empresa paga um valor por ação para quem tem a ação na data marcada. Aqui a data marcada é toda hora cheia, e o valor é uma parte do preço daquele momento: Pão de Queijo 0,95%, Boteco 0,92%, Cajuína 0,85%, Samba Discos 0,75%, Jegue 0,6% e Foguete 0,5%. Uma ação de 12 contos a 0,92% paga 0,11. O dinheiro cai na mão, e as horas com o jogo fechado são somadas ao abrir o banco. Todas as ações pagam o valor cheio, e o limite é ter 100.000 ações de cada empresa. A aba Ações mostra quanto todas pagam juntas e quanto vem de cada empresa. As taxas ficam abaixo do 1% da corretora de propósito: assim não compensa comprar um minuto antes, receber e vender. Na bolsa de verdade o preço cai depois do pagamento; aqui não, para ficar simples.
- **Palpite:** de 1 a 500 contos em "sobe" ou "desce". Fecha entre 1 e 2 minutos depois, e quem acerta recebe 1,9 vez o valor. Em média voltam 95 de cada 100 contos.

Não há tarefa agendada: quem abre o banco faz o mercado andar até a hora atual. As contas de verdade ficam em `supabase/economia.sql`. `js/regras/economia.js` repete só o que a tela mostra antes de confirmar, e um teste confere se os números são os mesmos.

## Missões do dia

Todo dia aparecem três, iguais para todos: uma do salão, uma de um jogo e uma do banco ou das mesas online. Cada uma paga contos e XP, e quem pega as três ganha um prêmio a mais. Elas trocam à meia-noite de Brasília, e o prêmio de uma missão pronta só pode ser pego no mesmo dia.

As missões ficam na tabela `espadilha_missoes`, no `supabase/economia.sql`, e passam em rodízio pela coluna `ordem`. Para criar uma, acrescente uma linha com a próxima ordem do grupo. Quem conta é o mesmo gatilho das conquistas, em `espadilha_contagens_do_dia`. A tela é `js/missoes.js`, usada na página inicial e na das conquistas.

## Conquistas

São 36, em quatro grupos: salão, cada jogo, mesas online e banco. Elas dão XP e contos, e duas dão um item que não está à venda. Um gatilho do banco conta as rodadas e vitórias, então o progresso não depende da tela. Para criar uma, acrescente uma linha em `espadilha_conquistas`, no `supabase/economia.sql`.

## Ranking da semana

Soma o XP ganho de segunda a domingo, no horário de Brasília. Como o XP não depende do valor da aposta, ninguém sobe por apostar alto. Quem fez pelo menos 100 XP ganha contos: 500 no 1º lugar, 300 no 2º, 200 no 3º e 100 do 4º ao 10º. O prêmio aparece na segunda-feira e pode ser pego até o domingo seguinte. No empate, fica na frente quem chegou primeiro.

Os outros veem o primeiro nome, o nível e o retrato, com os itens em uso. A foto nunca aparece no ranking, e dá para trocar o nome por "Jogador" no fim da página.

Tudo é feito no banco, em `supabase/ranking.sql`: um gatilho soma o XP na tabela `espadilha_semanas`, e as funções de lá montam a lista e pagam uma vez só. Os valores ficam nas primeiras funções do arquivo.

## Convite para os amigos

`js/convite.js` desenha a imagem do convite no próprio aparelho, com o nome de quem chama, o jogo e o código da mesa. No celular, ela vai pelo menu de compartilhar. Onde esse menu não aceita imagem, como em muitos computadores, o botão abre o WhatsApp com o texto e o link, e a imagem pode ser baixada. O link mostra a prévia `img/app/convite.png`, escolhida nas etiquetas `og:` de `index.html`, `online.html` e `boteco.html`. Se o endereço do site mudar, troque também nessas etiquetas.

## Nível e passe do mês

Cada rodada terminada dá XP: 25 no Truco, 20 no Dominó, 10 no Poker, 8 no Bingo, 3 na Roleta e 1 no Caça-níquel e no Plinko, que são mais rápidos, e 5 nos outros jogos. Vale ganhar ou perder, com qualquer aposta, para ninguém precisar apostar alto para subir.

- **Nível:** nunca zera. Cada nível pede 100 XP a mais que o anterior (100, 200, 300...). Aparece no topo e ao lado do nome nas mesas online. Cada nível novo dá 200 fichas vezes o número do nível (400 no 2, 600 no 3), e os níveis 5, 10, 15 e 20 dão também um item.
- **Rank:** uma faixa de níveis com nome e cor: Bronze (1 a 4), Prata (5 a 9), Ouro (10 a 14), Platina (15 a 19), Diamante (20 a 29) e Lenda (30 em diante). Fica em `js/regras/nivel.js`, e as cores em `css/festa.css`. Para criar outro, são precisos uma linha no arquivo e uma classe de cor.
- **Passe:** 20 etapas de 100 XP, de graça. Cada etapa entrega de 300 a 2.200 fichas, e as etapas 5, 10, 15 e 20 trazem um item exclusivo. No dia 1º de cada mês ele recomeça.

Quem soma o XP é um gatilho (trigger) do banco: ele roda sozinho quando uma aposta é encerrada, então vale do mesmo jeito para os jogos contra o computador e para as mesas online. Os valores ficam nas primeiras funções de `supabase/passe.sql`.

Nas mesas de cartas, `js/crupie.js` desenha o crupiê (dealer) e anima a entrega. A tela só desenha as cartas no lugar final e chama `entregar(palco)`: cada carta nova sai do baralho, voa e vira. Para mudar a velocidade, mexa nos tempos do começo do arquivo.

As cadeiras ficam em `js/cadeiras.js`, e os retratos e as molduras em `js/retratos.js`: `cadeira()` desenha quem está do outro lado da mesa, de frente, e `encosto()` desenha quem está do lado de cá, de costas. Para sinalizar a vez, a tela só põe a classe `na-vez` no lugar da pessoa; o CSS (`css/jogos.css`, bloco "Salão, mesa e cadeiras") deixa a cadeira dourada e mostra a placa. A mesa é o `::before` do palco e usa a toalha escolhida na loja.

Quando a pessoa sobe de nível, `js/festa.js` mostra a faixa com a carta virando. Quando ela ganha um item, o mesmo arquivo abre a janela que revela o prêmio. As animações são só CSS (`css/festa.css`) e ficam paradas para quem pede menos movimento no aparelho.

No fim de cada rodada, a tela do jogo chama `festejarRodada(apostado, recebido)`, também em `js/festa.js`: ela toca o som, vibra e, em quem ganhou, solta papel picado com o lucro. Receber só a aposta de volta não é comemorado. Os sons são feitos na hora pelo navegador, com as notas escritas em `js/som.js`, sem nenhum arquivo de áudio. O iPhone não deixa sites vibrarem, então lá só o som funciona.

## Organização

```
*.html              uma página para cada tela
css/                base (tudo), inicio, jogos, loja, passe, banco, missoes, conquistas, ranking, boteco, amigos, festa (comemorações), itens (visual dos itens) e celular (jogos em tela pequena)
img/app/            ícones do aplicativo e a prévia do link
img/itens/          desenhos dos versos de carta e das toalhas
js/regras/          regras dos jogos, sem mexer na tela
js/telas/           uma por página: lê os cliques e mostra o resultado
js/config.js        endereço e chave pública do Supabase
js/supabase.js      conexão com o Supabase
js/contas.js        cadastro, login e sair
js/banco.js         saldo, apostas, histórico, presente, compras, contos e conquistas
js/presente.js      janela do presente do dia
js/festa.js         fim de rodada, subida de nível e janela do prêmio
js/som.js           sons, vibração e o botão de desligar
js/missoes.js       missões do dia
js/telas/passe.js   nível e passe do mês
js/telas/banco.js   abas do banco: troca, cofre e extrato
js/telas/mercado.js ações: lista, gráfico, compra, venda e palpite
js/telas/conquistas.js  conquistas e prêmios
js/telas/ranking.js ranking da semana
js/telas/boteco.js  o boteco da pessoa e a visita ao dos amigos
js/telas/amigos.js  amigos, pedidos e presente do convite
js/telas/sozinho.js mesa contra robôs no navegador, usada por dominó e bingo
js/convite.js       convite com imagem
js/chegada.js       quem chega pelo link de um amigo
js/reacoes.js       frases e balões das mesas online
js/mesas.js         conversa com as mesas online
js/armazenamento.js lembranças do navegador (últimos voos, visual em uso e foto)
js/layout.js        topo, menu e rodapé
js/instalar.js      botão de instalar o aplicativo
js/desenhos.js      cartas e ilustrações
js/icones.js        ícones do menu
js/crupie.js        o dealer e a entrega das cartas
js/cadeiras.js      as cadeiras e a placa da vez
js/retratos.js      retratos, molduras e desenhos das cadeiras
js/ajuste-foto.js   janela que encaixa a foto da pessoa na moldura
js/acessorios.js    chapéus, óculos e o que vai no pescoço, no retrato e na foto
js/boteco.js        o desenho do bar, peça por peça
js/pedras.js        pedras de dominó e a linha na mesa
js/cartela.js       bolas e cartelas do bingo
js/mao-poker.js     no poker, a placa com a sua mão, as cartas acesas e a lista de mãos
js/tracos.js        naipes e estrela usados nos desenhos
supabase/banco.sql  tabelas, segurança e funções da carteira
supabase/mesas.sql  tabelas e funções das mesas online
supabase/loja.sql   presente do dia, itens e compras
supabase/passe.sql  XP, nível e passe do mês
supabase/economia.sql  banco, mercado, missões, conquistas e itens em contos
supabase/ranking.sql   ranking da semana
supabase/boteco.sql    peças do boteco, visitas e brindes
supabase/amigos.sql    amigos, reações e presente do convite
supabase/atualiza.sql  a última mudança dos outros arquivos, para o banco que já está no ar
supabase/carteira.sql  função que junta tudo que as páginas mostram
supabase/functions/ funções do servidor: mesas e cadastro
testes/             testes das regras
servidor.js         servidor local
manifest.webmanifest  nome e ícones do aplicativo
sw.js               aviso de sem internet no aplicativo
```

As mesas online usam três arquivos: `js/regras/mesa.js` (lugares, vez, tempo, robôs e fichas), `js/telas/online.js` (lista e moldura da mesa) e `js/telas/online-jogos.js` (desenho de cada jogo). O dominó e o bingo contra robôs usam o mesmo `mesa.js`, só que dentro do navegador.

A ideia principal é separar **regra** de **tela**. As funções de `js/regras/` recebem o estado do jogo e devolvem o novo estado. Como não dependem da página, dá para testar com `node --test`.

Contra o computador, o caminho de uma aposta é sempre o mesmo:

1. a tela chama `apostar()`, e o banco confere o saldo e desconta as fichas;
2. as regras calculam o que aconteceu;
3. a tela chama `pagar()`, e o banco soma o prêmio e registra no histórico.

Se você sair no meio de uma rodada, ela aparece como "Não terminou" e a aposta não volta.

## Regras dos jogos

| Jogo | Como funciona aqui |
| --- | --- |
| Mines | Tabuleiro 5x5 e quantidade de minas à escolha. Cada casa segura aumenta o multiplicador. |
| Aviãozinho | O multiplicador sobe até o avião sumir. Dá para retirar na mão ou marcar uma retirada automática. |
| Caça-níquel | Três colunas e cinco linhas: três deitadas e duas inclinadas. Três iguais pagam de 1 a 50 vezes a aposta, e o zap completa qualquer figura. |
| Roleta | Números de 0 a 36, com um zero só. Número paga 36x, dúzia paga 3x, e cor, par ou ímpar e metade pagam 2x. |
| Plinko | A bolinha bate em 12 fileiras de pinos e cai em uma de 13 casas. São três riscos: as pontas pagam 10, 25 ou 150 vezes, e o meio devolve de 0,5 a 0,2 da aposta. Dá para ter cinco bolinhas caindo ao mesmo tempo. |
| Blackjack | 6 baralhos. A banca para em 17, e blackjack paga 3 para 2. Dá para pedir, parar e dobrar. |
| Poker | Texas Hold'em contra três adversários do computador ou online, com blinds e potes paralelos. |
| Truco paulista | Você contra o Seu Nonato, ou online em até duas duplas. Vai até 12 pontos, com truco, seis, nove, doze, mão de 11 e mão de ferro. A vitória paga 2x. |
| Dominó | Você contra o Seu Nonato ou em dupla com um robô, e online. Sete pedras para cada um, até 5 pontos: batida simples ou jogo fechado vale 1, de carroça 2, lá e lô 3 e cruzada 4. De dois, quem não tem pedra compra do monte; de quatro, passa. A vitória paga 2x. |
| Bingo | 75 bolas e de 1 a 3 cartelas. Cada um toca nos números que saem para marcar, e quem deixa passar come bronha: só conta o que foi marcado. Todo o dinheiro das cartelas vira prêmio: 30% para a primeira linha, coluna ou diagonal (a quina) e 70% para a cartela cheia. Quem completa antes da próxima bola divide. Se ninguém encher a cartela até a última bola, o dinheiro do bingo volta. |

No Dominó e no Bingo, a casa não fica com nada. Em Mines, Aviãozinho, Caça-níquel, Roleta e Plinko, o retorno médio é de cerca de 97%: a cada 100 fichas apostadas, voltam cerca de 97. Os 3% são a vantagem da casa, e é por isso que, jogando bastante, o jogador tende a perder.

Os sorteios usam `crypto.getRandomValues`, mais imprevisível que o `Math.random`.

## Senhas

Quem cuida das senhas é o Supabase. Ela viaja por uma conexão segura (https), e lá fica guardado só o resultado de um cálculo de mão única (bcrypt), nunca a senha. As tabelas do Espadilha não têm senha nenhuma.

O cadastro passa pela função `espadilha-cadastro`, que confere os dados de novo no servidor e libera a conta na hora, sem confirmar o e-mail. Ela aceita até 100 contas novas por hora, para um programa não criar contas sem parar. Como o e-mail não é confirmado, ter uma conta não prova que a pessoa é dona do endereço.

Mesmo assim, este é um projeto de estudo: não use uma senha que você usa em outros sites.

## Publicação

O código fica no GitHub, e cada `git push` na `main` atualiza o site na Vercel sozinho. Antes, rode `npm run versao`, que carimba a versão em `js/versao.js`: é por ela que o aplicativo aberto no celular percebe que saiu coisa nova e se atualiza. Nos jogos, para não perder uma rodada, ele só avisa. O rodapé mostra de quando é a versão. O banco já está criado. Se você mudar algo em `js/regras/` que as mesas ou o cadastro usam, publique as funções de novo (passo 2), porque o servidor tem as próprias cópias. Para recriar em outro projeto do Supabase:

1. rode os arquivos `banco.sql`, `mesas.sql`, `loja.sql`, `passe.sql`, `economia.sql`, `ranking.sql`, `boteco.sql`, `amigos.sql` e `carteira.sql` da pasta `supabase/`, nesta ordem, no SQL Editor. O `atualiza.sql` é só para um banco que já existia antes da última mudança;
2. publique as funções com `npx supabase functions deploy --use-api --project-ref CODIGO_DO_PROJETO`;
3. troque o endereço e a chave pública em `js/config.js`.

## Aviso sobre a lei

A [Medida Provisória 1.394/2026](https://www.planalto.gov.br/ccivil_03/_ato2023-2026/2026/mpv/mpv1394.htm) proíbe explorar, oferecer e anunciar apostas de quota fixa no Brasil, inclusive jogos on-line. Ela trata de apostas com valor em risco, e aqui não há dinheiro nem prêmio. Essa é uma leitura do texto, não um parecer jurídico. Antes de publicar o site, confira se a regra mudou, e nunca acrescente pagamento ou prêmio.

Nome, logo, cores e desenhos foram feitos para este projeto. Ele não tem ligação com nenhuma casa de apostas.
