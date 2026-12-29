# Espadilha

Simulador de cassino para estudo, com cinco jogos: Mines, Aviãozinho, Blackjack, Poker e Truco paulista.

**As fichas são fictícias.** Não existe depósito, saque, Pix, cartão nem prêmio. O site é só diversão, para maiores de 18 anos.

## Como rodar

Você só precisa do [Node.js](https://nodejs.org) 20 ou mais novo. Não há nada para instalar com `npm install`.

```
npm start
```

Abra http://localhost:3000. Para parar, aperte `Ctrl + C`.

Abrir o `index.html` com dois cliques não funciona: o navegador só carrega os módulos JavaScript e a criptografia da senha por um endereço como `localhost`.

Para rodar os testes das regras:

```
npm test
```

## Como usar

1. Crie uma conta. Pode ser um e-mail inventado, nada é enviado.
2. Você recebe 1.000 fichas.
3. Escolha um jogo, defina a aposta e jogue. Cada jogo tem um botão "Como jogar".
4. Na Carteira ficam o saldo, o histórico e a recarga grátis até 1.000 fichas.

## Decisão técnica

Usei HTML, CSS e JavaScript puro, sem framework. Os jogos rodam no navegador, então não era preciso um servidor de verdade, e o código fica mais fácil de explicar. O `servidor.js` só entrega os arquivos.

As contas ficam no `localStorage`, a memória do próprio navegador. É simples e gratuito, mas tem limites:

- a conta criada em um navegador não aparece em outro;
- limpar os dados do navegador apaga as contas;
- quem abrir as ferramentas do navegador consegue mudar o próprio saldo.

Isso é aceitável porque as fichas não valem nada. Para ter contas em qualquer aparelho, seria preciso um banco de dados. Os arquivos a trocar são `js/armazenamento.js`, `js/contas.js` e `js/banco.js`.

## Organização

```
*.html              uma página para cada tela
css/                base (tudo), inicio (página inicial) e jogos
js/regras/          regras dos jogos, sem mexer na tela
js/telas/           uma por página: lê os cliques e mostra o resultado
js/contas.js        cadastro, login e sair
js/banco.js         saldo, apostas e histórico
js/armazenamento.js único arquivo que usa o localStorage
js/layout.js        topo, menu e rodapé
js/desenhos.js      cartas e ilustrações
testes/             testes das regras
servidor.js         servidor local
```

A ideia principal é separar **regra** de **tela**. As funções de `js/regras/` recebem o estado do jogo e devolvem o novo estado. Como não dependem da página, dá para testar com `node --test`.

O caminho de uma aposta é sempre o mesmo:

1. a tela chama `apostar()`, que confere o saldo e desconta as fichas;
2. as regras calculam o que aconteceu;
3. a tela chama `pagar()`, que soma o prêmio e registra no histórico.

Se você sair no meio de uma rodada, ela aparece como "Não terminou" e a aposta não volta.

## Regras dos jogos

| Jogo | Como funciona aqui |
| --- | --- |
| Mines | Tabuleiro 5x5 e quantidade de minas à escolha. Cada casa segura aumenta o multiplicador. |
| Aviãozinho | O multiplicador sobe até o avião sumir. Dá para retirar na mão ou marcar uma retirada automática. |
| Blackjack | 6 baralhos. A banca para em 17, e blackjack paga 3 para 2. Dá para pedir, parar e dobrar. |
| Poker | Texas Hold'em contra três adversários do computador, com blinds e potes paralelos. |
| Truco paulista | Você contra o Seu Nonato, até 12 pontos, com truco, seis, nove, doze, mão de 11 e mão de ferro. A vitória paga 2x. |

Em Mines e Aviãozinho, o retorno médio é de 97%: a cada 100 fichas apostadas, voltam cerca de 97. Os 3% são a vantagem da casa, e é por isso que, jogando bastante, o jogador tende a perder.

Os sorteios usam `crypto.getRandomValues`, mais imprevisível que o `Math.random`.

## Senhas

A senha nunca é guardada. O site salva só o resultado de um cálculo de mão única (PBKDF2 com SHA-256 e 600.000 repetições), com um texto aleatório diferente para cada conta, o "sal". No login, o cálculo é refeito e comparado.

Mesmo assim, este é um projeto de estudo: não use uma senha que você usa em outros sites.

## Aviso sobre a lei

A [Medida Provisória 1.394/2026](https://www.planalto.gov.br/ccivil_03/_ato2023-2026/2026/mpv/mpv1394.htm) proíbe explorar, oferecer e anunciar apostas de quota fixa no Brasil, inclusive jogos on-line. Ela trata de apostas com valor em risco, e aqui não há dinheiro nem prêmio. Essa é uma leitura do texto, não um parecer jurídico. Antes de publicar o site, confira se a regra mudou, e nunca acrescente pagamento ou prêmio.

Nome, logo, cores e desenhos foram feitos para este projeto. Ele não tem ligação com nenhuma casa de apostas.
