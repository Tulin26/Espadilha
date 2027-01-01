-- Economia do Espadilha: contos, cofre, mercado, palpites, conquistas e as compras da loja.
-- Rode depois de passe.sql e antes de ranking.sql.
--
-- O conto é o dinheiro de mentira da casa. Ele vem das fichas ganhas nos jogos e só serve aqui dentro:
-- não se compra, não se saca e não vale nada fora do site.
-- Tudo é calculado aqui no banco. O site só pede, e cada pedido leva um id: repetir não cobra nem paga duas vezes.

-- ---------- Tabelas ----------
alter table public.espadilha_perfis
  add column dinheiro    numeric not null default 0 check (dinheiro >= 0), -- contos na mão
  add column guardado    numeric not null default 0 check (guardado >= 0), -- contos no cofre, rendendo
  add column guardado_em timestamptz,                                      -- começo da hora que está correndo no cofre: ele paga 1 hora depois
  add column contado_em  timestamptz,                                      -- até que momento dessa hora o rendimento já foi contado
  add column rendido     numeric not null default 0,                       -- o que já foi contado nessa hora e ainda não caiu
  add column cofre_nivel integer not null default 1 check (cofre_nivel between 1 and 15), -- cada nível paga mais e faz mais contos renderem
  add column dividendos_em timestamptz not null default date_trunc('hour', now()); -- última hora cheia em que as ações já pagaram

-- Últimos movimentos do banco. O id vem do site e serve para reconhecer um pedido repetido.
create table public.espadilha_extrato (
  id      uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.espadilha_perfis(user_id) on delete cascade,
  texto   text not null,
  valor   numeric not null, -- contos que entraram (+) ou saíram (-) da mão da pessoa
  data    timestamptz not null default clock_timestamp()
);
create index espadilha_extrato_do_usuario on public.espadilha_extrato (user_id, data desc);

-- Empresas inventadas. "agito" é quanto o preço balança a cada minuto, e "dividendo" é quanto a ação paga por hora, em % do preço.
-- As mais calmas pagam mais. Todas ficam abaixo de 1%, a parte da corretora na venda: assim não compensa comprar um minuto
-- antes da hora cheia, receber e vender logo depois.
create table public.espadilha_acoes (
  id    text primary key,
  nome  text not null,
  frase text not null,
  base  numeric not null, -- preço para onde a ação tende a voltar com o tempo
  agito double precision not null,
  preco numeric not null,
  dividendo numeric not null check (dividendo > 0 and dividendo < 1)
);
insert into public.espadilha_acoes (id, nome, frase, base, agito, preco, dividendo) values
  ('PAOQ', 'Pão de Queijo S.A.', 'Sobe devagar, igual massa',       40,  0.003,  40,  0.95),
  ('BOTE', 'Boteco da Esquina',  'Movimento bom, fiado também',     60,  0.0045, 60,  0.92),
  ('CAJU', 'Cajuína do Norte',   'Refresca, mas depende do verão',  25,  0.0065, 25,  0.85),
  ('SAMB', 'Samba Discos',       'Dispara perto do Carnaval',       90,  0.009,  90,  0.75),
  ('JEGU', 'Jegue Elétrico',     'O futuro, quando pega no tranco', 120, 0.0125, 120, 0.6),
  ('FOGU', 'Foguete de Garrafa', 'Ou chega na Lua, ou molha todos', 15,  0.019,  15,  0.5);

create table public.espadilha_precos (
  acao    text not null references public.espadilha_acoes(id) on delete cascade,
  momento timestamptz not null,
  preco   numeric not null,
  primary key (acao, momento)
);

create table public.espadilha_posicoes (
  user_id    uuid not null references public.espadilha_perfis(user_id) on delete cascade,
  acao       text not null references public.espadilha_acoes(id),
  quantidade integer not null check (quantidade > 0),
  custo      numeric not null, -- quanto a pessoa pagou por essas ações
  primary key (user_id, acao)
);

-- Palpite: a ação vai estar mais cara ou mais barata daqui a pouco?
create table public.espadilha_palpites (
  id          uuid primary key,
  user_id     uuid not null references public.espadilha_perfis(user_id) on delete cascade,
  acao        text not null references public.espadilha_acoes(id),
  direcao     text not null check (direcao in ('sobe', 'desce')),
  valor       numeric not null check (valor >= 1),
  preco_antes numeric not null,
  vence_em    timestamptz not null,
  preco_final numeric, -- vazio até o prazo chegar
  retorno     numeric, -- vazio até ser pago
  criado_em   timestamptz not null default clock_timestamp()
);
create index espadilha_palpites_do_usuario on public.espadilha_palpites (user_id, criado_em desc);
create index espadilha_palpites_abertos on public.espadilha_palpites (vence_em) where preco_final is null;

-- Contagens de cada pessoa, usadas pelas conquistas. O histórico de apostas só guarda 200, por isso contamos à parte.
create table public.espadilha_contagens (
  user_id uuid not null references public.espadilha_perfis(user_id) on delete cascade,
  chave   text not null,
  valor   numeric not null default 0,
  primary key (user_id, chave)
);

create table public.espadilha_conquistas (
  id     text primary key,
  ordem  integer not null,
  grupo  text not null check (grupo in ('salao', 'jogos', 'online', 'banco')),
  nome   text not null,
  texto  text not null,
  chave  text not null, -- qual contagem ela olha
  meta   numeric not null,
  xp     integer not null,
  contos numeric not null
);
insert into public.espadilha_conquistas (id, ordem, grupo, nome, texto, chave, meta, xp, contos) values
  ('primeira',   1,  'salao',  'Primeira mão',        'Termine uma rodada de qualquer jogo',     'rodadas',            1,    20,  10),
  ('fregues',    2,  'salao',  'Freguês',             'Termine 50 rodadas',                      'rodadas',            50,   60,  40),
  ('da-casa',    3,  'salao',  'Já é da casa',        'Termine 250 rodadas',                     'rodadas',            250,  150, 120),
  ('lenda',      4,  'salao',  'Lenda do salão',      'Termine 1.000 rodadas',                   'rodadas',            1000, 400, 500),
  ('embalado',   5,  'salao',  'Embalado',            'Ganhe 3 rodadas seguidas',                'melhor-sequencia',   3,    40,  30),
  ('maos-fogo',  6,  'salao',  'Mãos de fogo',        'Ganhe 6 rodadas seguidas',                'melhor-sequencia',   6,    120, 150),
  ('tres-dias',  7,  'salao',  'Volte sempre',        'Pegue o presente 3 dias seguidos',        'dias',               3,    40,  30),
  ('mes-cheio',  8,  'salao',  'Mês cheio',           'Pegue o presente 30 dias seguidos',       'dias',               30,   300, 400),
  ('nivel-5',    9,  'salao',  'Subiu de turma',      'Chegue ao nível 5',                       'nivel',              5,    0,   80),
  ('nivel-15',   10, 'salao',  'Virou zap',           'Chegue ao nível 15',                      'nivel',              15,   0,   400),
  ('podio',      29, 'salao',  'Pódio',               'Termine uma semana entre os 3 primeiros', 'podios',             1,    100, 150),
  ('faxina',     11, 'jogos',  'Campo limpo',         'Ganhe 10 rodadas de Mines',               'vitorias-mines',      10,  60,  40),
  ('piloto',     12, 'jogos',  'Piloto de papel',     'Ganhe 10 voos no Aviãozinho',             'vitorias-aviaozinho', 10,  60,  40),
  ('vinte-um',   13, 'jogos',  'Conta de cabeça',     'Ganhe 10 rodadas de Blackjack',           'vitorias-blackjack',  10,  60,  40),
  ('blefe',      14, 'jogos',  'Cara de paisagem',    'Ganhe 10 mãos de Poker',                  'vitorias-poker',      10,  80,  60),
  ('truqueiro',  15, 'jogos',  'Truqueiro',           'Ganhe 5 partidas de Truco',               'vitorias-truco',      5,   80,  60),
  ('girador',    27, 'jogos',  'Três iguais',         'Ganhe 10 giros no Caça-níquel',           'vitorias-niquel',     10,  40,  30),
  ('croupier',   28, 'jogos',  'Bola na casa',        'Ganhe 10 giros na Roleta',                'vitorias-roleta',     10,  40,  30),
  ('bolinha',    35, 'jogos',  'Bolinha de ouro',     'Saia no lucro em 15 bolinhas do Plinko',  'vitorias-plinko',     15,  40,  30),
  ('zapeiro',    16, 'jogos',  'Dono do zap',         'Ganhe 25 partidas de Truco',              'vitorias-truco',      25,  250, 250),
  ('bate-pedra', 30, 'jogos',  'Bate-pedra',          'Ganhe 5 partidas de Dominó',              'vitorias-domino',     5,   70,  50),
  ('bingou',     31, 'jogos',  'Bingou!',             'Saia no lucro em 5 rodadas de Bingo',     'vitorias-bingo',      5,   50,  40),
  ('mesa-cheia', 17, 'online', 'Mesa de amigos',      'Termine uma rodada em uma mesa online',   'rodadas-online',      1,   40,  30),
  ('rei-online', 18, 'online', 'Ninguém me segura',   'Ganhe 15 rodadas em mesas online',        'vitorias-online',     15,  200, 200),
  ('bom-de-copo', 34, 'online', 'Amigo do peito',     'Deixe 5 brindes em botecos de amigos',    'brindes',             5,   60,  40),
  ('chama-o-povo', 36, 'online', 'Chama o povo',      'Traga 3 amigos novos com o seu link',     'convites',            3,   150, 150),
  ('cambio',     19, 'banco',  'Conta aberta',        'Troque fichas por contos',                'trocas',              1,   20,  10),
  ('cofre',      20, 'banco',  'Pé-de-meia',          'Tenha 300 contos no cofre',               'guardado',            300, 60,  40),
  ('cofre-cheio',21, 'banco',  'Cofre cheio',         'Tenha 5.000 contos no cofre',             'guardado',            5000, 250, 400),
  ('acionista',  22, 'banco',  'Acionista',           'Compre sua primeira ação',                'compras-de-acoes',    1,   20,  10),
  ('faro',       23, 'banco',  'Faro de mercado',     'Venda ações com lucro 5 vezes',           'lucros',              5,   120, 120),
  ('bola',       24, 'banco',  'Bola de cristal',     'Acerte 5 palpites no mercado',            'palpites-certos',     5,   100, 100),
  ('vitrine',    25, 'banco',  'Cliente da loja',     'Tenha 3 itens',                           'itens',               3,   40,  30),
  ('colecao',    26, 'banco',  'Colecionador',        'Tenha 12 itens',                          'itens',               12,  200, 250),
  ('dono-de-bar', 32, 'banco', 'Dono de bar',        'Compre a primeira peça do seu boteco',    'melhorias',           1,   30,  20),
  ('point',      33, 'banco',  'Point da cidade',     'Deixe todas as peças do boteco no nível 4', 'melhorias',         24,  400, 500);

create table public.espadilha_conquistas_pegas (
  user_id   uuid not null references public.espadilha_perfis(user_id) on delete cascade,
  conquista text not null references public.espadilha_conquistas(id),
  pego_em   timestamptz not null default now(),
  primary key (user_id, conquista)
);

-- ---------- Missões do dia ----------
-- Todo dia aparecem três missões, uma de cada grupo, iguais para todo mundo. O grupo 'bonus' é o prêmio de quem completa as três.
-- As contagens de hoje ficam à parte das outras, que somam desde o começo. "dia" diz a que dia o valor se refere.
create table public.espadilha_contagens_do_dia (
  user_id uuid not null references public.espadilha_perfis(user_id) on delete cascade,
  chave   text not null,
  dia     date not null,
  valor   numeric not null,
  primary key (user_id, chave)
);
create table public.espadilha_missoes (
  id     text primary key,
  grupo  text not null check (grupo in ('salao', 'jogo', 'banco', 'bonus')),
  ordem  integer not null, -- os dias passam por esta ordem e depois recomeçam
  texto  text not null,
  chave  text not null, -- qual contagem ela olha
  meta   numeric not null,
  xp     integer not null,
  contos numeric not null,
  pagina text, -- para onde o botão leva
  unique (grupo, ordem)
);
insert into public.espadilha_missoes (id, grupo, ordem, texto, chave, meta, xp, contos, pagina) values
  ('salao-5',      'salao', 0, 'Termine 5 rodadas de qualquer jogo',    'rodadas',             5,  15, 15, 'index.html#jogos'),
  ('salao-vence',  'salao', 1, 'Ganhe 3 rodadas de qualquer jogo',      'vitorias',            3,  20, 20, 'index.html#jogos'),
  ('salao-10',     'salao', 2, 'Termine 10 rodadas de qualquer jogo',   'rodadas',             10, 25, 25, 'index.html#jogos'),
  ('jogo-domino',  'jogo',  0, 'Ganhe 1 partida de Dominó',             'vitorias-domino',     1,  25, 35, 'domino.html'),
  ('jogo-mines',   'jogo',  1, 'Ganhe 2 rodadas de Mines',              'vitorias-mines',      2,  20, 25, 'mines.html'),
  ('jogo-poker',   'jogo',  2, 'Ganhe 2 mãos de Poker',                 'vitorias-poker',      2,  30, 35, 'poker.html'),
  ('jogo-bingo',   'jogo',  3, 'Jogue 2 rodadas de Bingo',              'rodadas-bingo',       2,  20, 25, 'bingo.html'),
  ('jogo-voo',     'jogo',  4, 'Ganhe 2 voos no Aviãozinho',            'vitorias-aviaozinho', 2,  20, 25, 'aviaozinho.html'),
  ('jogo-21',      'jogo',  5, 'Ganhe 2 rodadas de Blackjack',          'vitorias-blackjack',  2,  20, 25, 'blackjack.html'),
  ('jogo-roleta',  'jogo',  6, 'Ganhe 3 giros na Roleta',               'vitorias-roleta',     3,  20, 25, 'roleta.html'),
  ('jogo-niquel',  'jogo',  7, 'Gire o Caça-níquel 10 vezes',           'rodadas-niquel',      10, 20, 20, 'niquel.html'),
  ('jogo-truco',   'jogo',  8, 'Ganhe 1 partida de Truco',              'vitorias-truco',      1,  30, 40, 'truco.html'),
  ('jogo-plinko',  'jogo',  9, 'Solte 10 bolinhas no Plinko',           'rodadas-plinko',      10, 20, 20, 'plinko.html'),
  ('banco-cofre',  'banco', 0, 'Guarde 10 contos ou mais no cofre',     'depositos',           1,  15, 20, 'banco.html#cofre'),
  ('banco-online', 'banco', 1, 'Termine 1 rodada em uma mesa online',   'rodadas-online',      1,  25, 30, 'online.html'),
  ('banco-acao',   'banco', 2, 'Compre ações de qualquer empresa',      'compras-de-acoes',    1,  15, 20, 'banco.html#acoes'),
  ('banco-palpite', 'banco', 3, 'Acerte 1 palpite no mercado',           'palpites-certos',     1,  20, 25, 'banco.html#acoes'),
  ('todas',        'bonus', 0, 'Pegue o prêmio das 3 missões de hoje',  'missoes',             3,  30, 40, null);

create table public.espadilha_missoes_pegas (
  user_id uuid not null references public.espadilha_perfis(user_id) on delete cascade,
  dia     date not null,
  missao  text not null references public.espadilha_missoes(id),
  primary key (user_id, dia, missao)
);

-- ---------- Itens novos da loja ----------
-- Retrato, moldura, cadeira e acessórios aparecem nas mesas, e nas mesas online todo mundo vê.
-- Os acessórios têm três lugares: cabeca, rosto e pescoco. Dá para usar um em cada, por cima de qualquer retrato.
alter table public.espadilha_itens
  add column moeda     text not null default 'fichas' check (moeda in ('fichas', 'contos')),
  add column conquista text references public.espadilha_conquistas(id), -- ganha o item quem pegar esta conquista
  add column raro      boolean not null default false, -- só se compra no dia em que aparece na vitrine
  add column convite   boolean not null default false, -- presente de quem chama um amigo e do amigo (amigos.sql)
  drop constraint espadilha_itens_tipo_check,
  drop constraint espadilha_itens_check,
  add constraint espadilha_itens_tipo_check check (tipo in ('verso', 'mesa', 'aviao', 'retrato', 'moldura', 'cadeira', 'cabeca', 'rosto', 'pescoco')),
  -- A recarga grátis vai até 1.000 fichas. Acima disso, só dá para comprar jogando ou voltando todo dia.
  -- Os contos não precisam dessa regra, porque a recarga não vira conto.
  add constraint espadilha_itens_check check (
    preco = 0 or preco > 1000 or (moeda = 'contos' and preco > 0)
    or (preco is null and (dia is not null or etapa is not null or nivel is not null or conquista is not null or convite))
  );

insert into public.espadilha_itens (id, tipo, nome, preco, moeda, conquista) values
  ('retrato-caio',       'retrato', 'Caio',                0,    'contos', null),
  ('retrato-bia',        'retrato', 'Bia',                 0,    'contos', null),
  ('retrato-davi',       'retrato', 'Davi',                0,    'contos', null),
  ('retrato-lia',        'retrato', 'Lia',                 0,    'contos', null),
  ('retrato-rosa',       'retrato', 'Rosa',                0,    'contos', null),
  ('retrato-gato',       'retrato', 'Gato de boteco',      120,  'contos', null),
  ('retrato-dj',         'retrato', 'DJ da laje',          220,  'contos', null),
  ('retrato-cangaceiro', 'retrato', 'Cangaceiro',          400,  'contos', null),
  ('retrato-astronauta', 'retrato', 'Astronauta',          800,  'contos', null),
  ('retrato-onca',       'retrato', 'Onça-pintada',        1500, 'contos', null),
  ('retrato-rainha',     'retrato', 'Rainha de copas',     2500, 'contos', null),
  ('retrato-robo',       'retrato', 'Robô da casa',        null, 'contos', 'colecao'),
  ('moldura-simples',    'moldura', 'Aro de latão',        0,    'contos', null),
  ('moldura-corda',      'moldura', 'Corda de rede',       80,   'contos', null),
  ('moldura-louro',      'moldura', 'Ramo de louro',       200,  'contos', null),
  ('moldura-neon',       'moldura', 'Letreiro de neon',    450,  'contos', null),
  ('moldura-fogo',       'moldura', 'Fogo de São João',    900,  'contos', null),
  ('moldura-coroa',      'moldura', 'Coroa de ouro',       3000, 'contos', null),
  ('moldura-zap',        'moldura', 'Moldura do zap',      null, 'contos', 'zapeiro'),
  ('cadeira-classica',   'cadeira', 'Couro da casa',       0,    'contos', null),
  ('cadeira-palhinha',   'cadeira', 'Palhinha',            150,  'contos', null),
  ('cadeira-praia',      'cadeira', 'Cadeira de praia',    300,  'contos', null),
  ('cadeira-gamer',      'cadeira', 'Cadeira gamer',       700,  'contos', null),
  ('cadeira-trono',      'cadeira', 'Trono',               2000, 'contos', null),
  ('cabeca-bone',        'cabeca',  'Boné da casa',        0,    'contos', null),
  ('cabeca-festa',       'cabeca',  'Chapéu de festa',     40,   'contos', null),
  ('cabeca-palha',       'cabeca',  'Chapéu de palha',     90,   'contos', null),
  ('cabeca-touca',       'cabeca',  'Gorro de lã',         110,  'contos', null),
  ('cabeca-gatinho',     'cabeca',  'Tiara de gatinho',    140,  'contos', null),
  ('cabeca-cartola',     'cabeca',  'Cartola',             350,  'contos', null),
  ('rosto-redondo',      'rosto',   'Óculos redondos',     0,    'contos', null),
  ('rosto-escuro',       'rosto',   'Óculos escuros',      120,  'contos', null),
  ('rosto-tapaolho',     'rosto',   'Tapa-olho',           160,  'contos', null),
  ('rosto-mascara',      'rosto',   'Máscara de carnaval', 260,  'contos', null),
  ('rosto-juliet',       'rosto',   'Lupa espelhada',      300,  'contos', null),
  ('pescoco-borboleta',  'pescoco', 'Gravata-borboleta',   80,   'contos', null),
  ('pescoco-cachecol',   'pescoco', 'Cachecol',            90,   'contos', null),
  ('pescoco-flores',     'pescoco', 'Colar de flores',     120,  'contos', null),
  ('pescoco-corrente',   'pescoco', 'Corrente de ouro',    400,  'contos', null);

-- Itens raros: um por dia, só na vitrine.
insert into public.espadilha_itens (id, tipo, nome, preco, moeda, raro) values
  ('retrato-capivara',   'retrato', 'Capivara',            1200, 'contos', true),
  ('retrato-tucano',     'retrato', 'Tucano',              1000, 'contos', true),
  ('moldura-diamante',   'moldura', 'Diamantes',           2200, 'contos', true),
  ('moldura-arcoiris',   'moldura', 'Arco-íris',           900,  'contos', true),
  ('cadeira-nuvem',      'cadeira', 'Nuvem',               1400, 'contos', true),
  ('cabeca-rei',         'cabeca',  'Coroa de rei',        1600, 'contos', true),
  ('rosto-coracao',      'rosto',   'Óculos de coração',   600,  'contos', true),
  ('pescoco-medalha',    'pescoco', 'Medalha de ouro',     700,  'contos', true);
insert into public.espadilha_itens (id, tipo, nome, moeda, convite) values
  ('moldura-amizade',    'moldura', 'Bons amigos',         'contos', true);

-- ---------- Foto da pessoa ----------
-- Só entra aqui a foto que a pessoa escolheu mostrar na mesa. A que é só para ela nunca sai do aparelho.
create table public.espadilha_fotos (
  user_id   uuid primary key references public.espadilha_perfis(user_id) on delete cascade,
  foto      text check (length(foto) <= 60000), -- JPEG de 200x200, em texto
  bloqueada boolean not null default false,     -- três pessoas denunciaram: não dá para mostrar outra
  mudou_em  timestamptz not null default now()
);

-- Quem denuncia deixa de ver as fotos daquela pessoa na hora.
create table public.espadilha_denuncias (
  dono      uuid not null references public.espadilha_perfis(user_id) on delete cascade,
  autor     uuid not null references public.espadilha_perfis(user_id) on delete cascade,
  criada_em timestamptz not null default now(),
  primary key (dono, autor)
);

-- Sem nenhuma regra de acesso, a RLS bloqueia tudo que vem do site. Só as funções abaixo mexem aqui.
alter table public.espadilha_extrato          enable row level security;
alter table public.espadilha_acoes            enable row level security;
alter table public.espadilha_precos           enable row level security;
alter table public.espadilha_posicoes         enable row level security;
alter table public.espadilha_palpites         enable row level security;
alter table public.espadilha_contagens        enable row level security;
alter table public.espadilha_conquistas       enable row level security;
alter table public.espadilha_conquistas_pegas enable row level security;
alter table public.espadilha_contagens_do_dia enable row level security;
alter table public.espadilha_missoes          enable row level security;
alter table public.espadilha_missoes_pegas    enable row level security;
revoke all on public.espadilha_contagens_do_dia, public.espadilha_missoes, public.espadilha_missoes_pegas from anon, authenticated;
alter table public.espadilha_fotos            enable row level security;
alter table public.espadilha_denuncias        enable row level security;
revoke all on public.espadilha_fotos, public.espadilha_denuncias from anon, authenticated;
revoke all on public.espadilha_extrato, public.espadilha_acoes, public.espadilha_precos, public.espadilha_posicoes,
  public.espadilha_palpites, public.espadilha_contagens, public.espadilha_conquistas, public.espadilha_conquistas_pegas
  from anon, authenticated;

-- ---------- Contagens ----------
-- Soma no total de sempre e no de hoje.
create function public.espadilha_contar(p_user uuid, p_chave text, p_quanto numeric default 1) returns void
language sql set search_path = ''
as $$
  insert into public.espadilha_contagens as c (user_id, chave, valor) values (p_user, p_chave, p_quanto)
  on conflict (user_id, chave) do update set valor = c.valor + excluded.valor;
  insert into public.espadilha_contagens_do_dia as c (user_id, chave, dia, valor) values (p_user, p_chave, public.espadilha_hoje(), p_quanto)
  on conflict (user_id, chave) do update set dia = excluded.dia, valor = excluded.valor + case when c.dia = excluded.dia then c.valor else 0 end;
$$;

-- Guarda só o maior valor já visto.
create function public.espadilha_recorde(p_user uuid, p_chave text, p_valor numeric) returns void
language sql set search_path = ''
as $$
  insert into public.espadilha_contagens as c (user_id, chave, valor) values (p_user, p_chave, p_valor)
  on conflict (user_id, chave) do update set valor = greatest(c.valor, excluded.valor);
$$;

-- Roda sozinho quando uma aposta é encerrada, junto com o gatilho do XP (passe.sql).
create function public.espadilha_contar_aposta() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  seguidas numeric;
begin
  perform public.espadilha_contar(new.user_id, 'rodadas');
  perform public.espadilha_contar(new.user_id, 'rodadas-' || new.jogo);
  if new.online then perform public.espadilha_contar(new.user_id, 'rodadas-online'); end if;

  if new.retorno > new.apostado then
    perform public.espadilha_contar(new.user_id, 'vitorias');
    perform public.espadilha_contar(new.user_id, 'vitorias-' || new.jogo);
    if new.online then perform public.espadilha_contar(new.user_id, 'vitorias-online'); end if;
    perform public.espadilha_contar(new.user_id, 'sequencia');
    select valor into seguidas from public.espadilha_contagens where user_id = new.user_id and chave = 'sequencia';
    perform public.espadilha_recorde(new.user_id, 'melhor-sequencia', seguidas);
  elsif new.retorno < new.apostado then -- empate não quebra a sequência
    update public.espadilha_contagens set valor = 0 where user_id = new.user_id and chave = 'sequencia';
  end if;
  return new;
end $$;

create trigger espadilha_contar_ao_inserir after insert on public.espadilha_apostas
  for each row when (new.situacao = 'encerrada') execute function public.espadilha_contar_aposta();
create trigger espadilha_contar_ao_encerrar after update on public.espadilha_apostas
  for each row when (old.situacao = 'aberta' and new.situacao = 'encerrada') execute function public.espadilha_contar_aposta();

-- Quem perde a sequência de dias não perde a conquista.
create function public.espadilha_contar_dias() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform public.espadilha_recorde(new.user_id, 'dias', new.dias_seguidos);
  return new;
end $$;
create trigger espadilha_contar_dias after update of dias_seguidos on public.espadilha_perfis
  for each row when (new.dias_seguidos > 0) execute function public.espadilha_contar_dias();

-- Quem já jogava começa com o que está no histórico, em vez de começar do zero.
insert into public.espadilha_contagens (user_id, chave, valor)
  select user_id, 'rodadas', count(*) from public.espadilha_apostas where situacao = 'encerrada' group by user_id
  union all
  select user_id, 'rodadas-online', count(*) from public.espadilha_apostas where situacao = 'encerrada' and online group by user_id
  union all
  select user_id, 'vitorias-' || jogo, count(*) from public.espadilha_apostas where situacao = 'encerrada' and retorno > apostado group by user_id, jogo
  union all
  select user_id, 'vitorias-online', count(*) from public.espadilha_apostas where situacao = 'encerrada' and retorno > apostado and online group by user_id
  union all
  select user_id, 'dias', dias_seguidos from public.espadilha_perfis where dias_seguidos > 0;

-- ---------- Conquistas ----------
-- Quanto a pessoa já andou em cada conquista e se já pegou o prêmio.
create function public.espadilha_progresso(p_user uuid) returns table (id text, valor numeric, pega boolean)
language sql stable set search_path = ''
as $$
  select c.id,
    case c.chave
      when 'nivel' then (select public.espadilha_nivel(f.xp) from public.espadilha_perfis f where f.user_id = p_user)
      when 'itens' then ( -- os que já vêm com a conta não contam
        select count(*) from public.espadilha_compras x join public.espadilha_itens i on i.id = x.item
        where x.user_id = p_user and i.preco is distinct from 0
      )
      else coalesce((select n.valor from public.espadilha_contagens n where n.user_id = p_user and n.chave = c.chave), 0)
    end,
    exists (select 1 from public.espadilha_conquistas_pegas g where g.user_id = p_user and g.conquista = c.id)
  from public.espadilha_conquistas c;
$$;

create function public.espadilha_conquistas_prontas(p_user uuid) returns integer
language sql stable set search_path = ''
as $$
  select count(*)::integer from public.espadilha_progresso(p_user) p
  join public.espadilha_conquistas c on c.id = p.id where p.valor >= c.meta and not p.pega;
$$;

create function public.espadilha_conquistas() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_agg(jsonb_build_object(
    'id', c.id, 'grupo', c.grupo, 'nome', c.nome, 'texto', c.texto, 'meta', c.meta, 'xp', c.xp, 'contos', c.contos,
    'valor', least(p.valor, c.meta), 'pega', p.pega,
    'item', (select jsonb_build_object('id', i.id, 'tipo', i.tipo, 'nome', i.nome) from public.espadilha_itens i where i.conquista = c.id)
  ) order by c.ordem)
  from public.espadilha_conquistas c join public.espadilha_progresso(auth.uid()) p on p.id = c.id;
$$;

-- Entrega o prêmio de uma conquista. Sem id, entrega todas as que estão prontas. Repetir o pedido não dá nada a mais.
create function public.espadilha_pegar_conquista(p_conquista text default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  eu uuid := auth.uid();
  mes date := public.espadilha_mes();
  novas text[];
  ganho_xp integer;
  ganho_contos numeric;
begin
  perform 1 from public.espadilha_perfis where user_id = eu for update;
  if not found then raise exception 'Entre na sua conta para jogar.'; end if;

  select array_agg(c.id), sum(c.xp), sum(c.contos) into novas, ganho_xp, ganho_contos
  from public.espadilha_conquistas c join public.espadilha_progresso(eu) p on p.id = c.id
  where p.valor >= c.meta and not p.pega and (p_conquista is null or c.id = p_conquista);

  if novas is not null then
    insert into public.espadilha_conquistas_pegas (user_id, conquista) select eu, unnest(novas);
    update public.espadilha_perfis set
      dinheiro = least(dinheiro + ganho_contos, 999999999999),
      xp = xp + ganho_xp,
      passe_xp = case when passe_mes = mes then passe_xp else 0 end + ganho_xp,
      passe_pego = case when passe_mes = mes then passe_pego else 0 end,
      passe_mes = mes
    where user_id = eu;
    insert into public.espadilha_compras (user_id, item)
      select eu, id from public.espadilha_itens where conquista = any(novas)
      on conflict do nothing;
    perform public.espadilha_anotar(null, eu, case when cardinality(novas) = 1
      then 'Conquista: ' || (select nome from public.espadilha_conquistas where id = novas[1])
      else cardinality(novas) || ' conquistas' end, ganho_contos);
  end if;
  return public.espadilha_carteira();
end $$;

-- ---------- Missões ----------
-- As missões de um dia: em cada grupo, uma por dia, na ordem da tabela.
create function public.espadilha_missoes_de(p_dia date) returns setof public.espadilha_missoes
language sql stable set search_path = ''
as $$
  select m.* from public.espadilha_missoes m
  where m.ordem = (p_dia - date '2026-01-01') % (select count(*) from public.espadilha_missoes g where g.grupo = m.grupo);
$$;

-- Quanto a pessoa já andou hoje em cada missão e se já pegou o prêmio.
create function public.espadilha_andamento(p_user uuid) returns table (id text, valor numeric, pega boolean)
language sql stable set search_path = ''
as $$
  select m.id,
    coalesce((select c.valor from public.espadilha_contagens_do_dia c
      where c.user_id = p_user and c.chave = m.chave and c.dia = public.espadilha_hoje()), 0),
    exists (select 1 from public.espadilha_missoes_pegas g where g.user_id = p_user and g.dia = public.espadilha_hoje() and g.missao = m.id)
  from public.espadilha_missoes_de(public.espadilha_hoje()) m;
$$;

create function public.espadilha_missoes_prontas(p_user uuid) returns integer
language sql stable set search_path = ''
as $$
  select count(*)::integer from public.espadilha_andamento(p_user) a
  join public.espadilha_missoes m on m.id = a.id where a.valor >= m.meta and not a.pega;
$$;

-- As missões de hoje e quantos segundos faltam para trocarem, à meia-noite de Brasília.
create function public.espadilha_missoes_do_dia() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'acaba_em', extract(epoch from ((public.espadilha_hoje() + 1)::timestamp at time zone 'America/Sao_Paulo') - now())::integer,
    'lista', (
      select jsonb_agg(jsonb_build_object(
        'id', m.id, 'grupo', m.grupo, 'texto', m.texto, 'meta', m.meta, 'xp', m.xp, 'contos', m.contos, 'pagina', m.pagina,
        'valor', least(a.valor, m.meta), 'pega', a.pega
      ) order by array_position(array['salao', 'jogo', 'banco', 'bonus'], m.grupo))
      from public.espadilha_missoes m join public.espadilha_andamento(auth.uid()) a on a.id = m.id
    )
  );
$$;

-- Entrega o prêmio de uma missão de hoje. Repetir o pedido não dá nada a mais.
create function public.espadilha_pegar_missao(p_missao text) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  eu uuid := auth.uid();
  hoje date := public.espadilha_hoje();
  mes date := public.espadilha_mes();
  missao public.espadilha_missoes;
begin
  perform 1 from public.espadilha_perfis where user_id = eu for update;
  if not found then raise exception 'Entre na sua conta para jogar.'; end if;

  select m.* into missao from public.espadilha_missoes m join public.espadilha_andamento(eu) a on a.id = m.id
    where m.id = p_missao and a.valor >= m.meta and not a.pega;
  if missao.id is not null then
    delete from public.espadilha_missoes_pegas where user_id = eu and dia < hoje; -- só o dia de hoje importa
    insert into public.espadilha_missoes_pegas (user_id, dia, missao) values (eu, hoje, missao.id);
    if missao.grupo <> 'bonus' then perform public.espadilha_contar(eu, 'missoes'); end if;
    update public.espadilha_perfis set
      dinheiro = least(dinheiro + missao.contos, 999999999999),
      xp = xp + missao.xp,
      passe_xp = case when passe_mes = mes then passe_xp else 0 end + missao.xp,
      passe_pego = case when passe_mes = mes then passe_pego else 0 end,
      passe_mes = mes
    where user_id = eu;
    perform public.espadilha_anotar(null, eu, 'Missão: ' || missao.texto, missao.contos);
  end if;
  return public.espadilha_carteira();
end $$;

-- ---------- Loja ----------
-- A vitrine de um dia: um item raro, pelo preço cheio, e dois da loja com 30% de desconto. É igual para todo mundo.
-- A ordem é embaralhada pelo id e anda um pouco por dia, então nada se repete antes de passarem todos.
create function public.espadilha_vitrine(p_dia date) returns table (item text, preco numeric)
language sql stable set search_path = ''
as $$
  select x.id, case when x.raro then x.preco else round(x.preco * 0.7) end
  from (
    select i.id, i.raro, i.preco, row_number() over (partition by i.raro order by md5(i.id) collate "C") - 1 as posicao, count(*) over (partition by i.raro) as total
    from public.espadilha_itens i where i.preco > 0
  ) x
  cross join lateral (select p_dia - date '2026-01-01' as n) d
  where case when x.raro then x.posicao = d.n % x.total else x.posicao in (d.n * 2 % x.total, (d.n * 2 + 1) % x.total) end;
$$;

-- Todos os itens, dizendo quais a pessoa já tem. "hoje" é o preço de quem está na vitrine, e "volta_em", em quantos dias o item raro aparece de novo.
create or replace function public.espadilha_loja() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_agg(jsonb_build_object(
    'id', i.id, 'tipo', i.tipo, 'nome', i.nome, 'preco', i.preco, 'moeda', i.moeda, 'dia', i.dia, 'etapa', i.etapa, 'nivel', i.nivel,
    'conquista', (select q.nome from public.espadilha_conquistas q where q.id = i.conquista),
    'convite', i.convite, 'raro', i.raro, 'hoje', v.preco,
    'acaba_em', case when v.item is not null then extract(epoch from ((public.espadilha_hoje() + 1)::timestamp at time zone 'America/Sao_Paulo') - now())::integer end,
    'volta_em', case when i.raro then (select min(n) from generate_series(1, 30) n where exists (select 1 from public.espadilha_vitrine(public.espadilha_hoje() + n) f where f.item = i.id)) end,
    'tem', i.preco is not distinct from 0 or c.item is not null
  ) order by i.preco nulls last, i.dia, i.etapa, i.nivel, i.id)
  from public.espadilha_itens i
  left join public.espadilha_vitrine(public.espadilha_hoje()) v on v.item = i.id
  left join public.espadilha_compras c on c.item = i.id and c.user_id = auth.uid();
$$;

-- Põe em uso um item que a pessoa já tem e tira o outro do mesmo tipo.
create or replace function public.espadilha_usar(p_item text) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  eu uuid := auth.uid();
  escolhido public.espadilha_itens;
begin
  select * into escolhido from public.espadilha_itens where id = p_item;
  if escolhido.id is null then raise exception 'Este item não existe.'; end if;
  if escolhido.preco = 0 then -- os que vêm com a conta entram na lista quando são escolhidos
    insert into public.espadilha_compras (user_id, item) values (eu, p_item) on conflict do nothing;
  end if;
  if not exists (select 1 from public.espadilha_compras where user_id = eu and item = p_item) then
    raise exception 'Você ainda não tem este item.';
  end if;

  update public.espadilha_compras c set em_uso = (c.item = p_item)
    from public.espadilha_itens i
    where i.id = c.item and i.tipo = escolhido.tipo and c.user_id = eu;
  return public.espadilha_carteira();
end $$;

-- Tira o acessório de um lugar do corpo. Os outros itens não se tiram, só se trocam.
create function public.espadilha_tirar(p_tipo text) returns jsonb
language plpgsql security definer set search_path = ''
as $$
begin
  if p_tipo is null or p_tipo not in ('cabeca', 'rosto', 'pescoco') then raise exception 'Este item não pode ser tirado, só trocado.'; end if;
  update public.espadilha_compras c set em_uso = false
    from public.espadilha_itens i
    where i.id = c.item and i.tipo = p_tipo and c.user_id = auth.uid() and c.em_uso;
  return public.espadilha_carteira();
end $$;

-- Compra com fichas ou contos e já põe em uso. Repetir o pedido não cobra de novo.
-- p_preco é o que a tela mostrou: se a vitrine trocou enquanto a pessoa pensava, a compra para e nada é cobrado.
create function public.espadilha_comprar(p_item text, p_preco numeric default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  eu uuid := auth.uid();
  perfil public.espadilha_perfis;
  escolhido public.espadilha_itens;
  de_hoje numeric;
begin
  select * into perfil from public.espadilha_perfis where user_id = eu for update;
  if perfil.user_id is null then raise exception 'Entre na sua conta para jogar.'; end if;
  select * into escolhido from public.espadilha_itens where id = p_item;

  if escolhido.preco > 0 and not exists (select 1 from public.espadilha_compras where user_id = eu and item = p_item) then
    select v.preco into de_hoje from public.espadilha_vitrine(public.espadilha_hoje()) v where v.item = p_item;
    if escolhido.raro and de_hoje is null then raise exception 'Este item é raro e só se compra no dia em que aparece na vitrine.'; end if;
    escolhido.preco := coalesce(de_hoje, escolhido.preco);
    if p_preco < escolhido.preco then raise exception 'A vitrine acabou de trocar, e o preço deste item mudou. Nada foi cobrado.'; end if;

    if escolhido.moeda = 'contos' then
      if escolhido.preco > perfil.dinheiro then raise exception 'Você não tem contos suficientes na mão para este item.'; end if;
      update public.espadilha_perfis set dinheiro = dinheiro - escolhido.preco where user_id = eu;
      perform public.espadilha_anotar(null, eu, 'Loja: ' || escolhido.nome, -escolhido.preco);
    else
      if escolhido.preco > perfil.saldo then raise exception 'Você não tem fichas suficientes para este item.'; end if;
      update public.espadilha_perfis set saldo = saldo - escolhido.preco where user_id = eu;
    end if;
    insert into public.espadilha_compras (user_id, item) values (eu, p_item);
  end if;
  return public.espadilha_usar(p_item); -- recusa item que não existe ou que não se vende
end $$;

-- O que cada lugar da mesa online em que a pessoa está mostra: retrato, moldura, cadeira, acessórios e a foto, se a pessoa quis mostrar.
create function public.espadilha_rostos() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_object_agg(p->>'lugar', (
    select coalesce(jsonb_object_agg(i.tipo, i.id), '{}'::jsonb)
    from public.espadilha_compras c join public.espadilha_itens i on i.id = c.item
    where c.user_id = (p->>'id')::uuid and c.em_uso and i.tipo not in ('verso', 'mesa', 'aviao')
  ) || coalesce((
    select jsonb_build_object('foto', f.foto) from public.espadilha_fotos f
    where f.user_id = (p->>'id')::uuid and f.foto is not null
      and not exists (select 1 from public.espadilha_denuncias d where d.dono = f.user_id and d.autor = l.user_id)
  ), '{}'::jsonb)), '{}'::jsonb)
  from public.espadilha_lugares l join public.espadilha_mesas m on m.id = l.mesa_id
  cross join jsonb_array_elements(m.estado->'pessoas') p
  where l.user_id = auth.uid();
$$;

-- A foto que a pessoa mostra na mesa. O site busca uma vez por aparelho, quando ela entra na conta.
create function public.espadilha_minha_foto() returns text
language sql stable security definer set search_path = ''
as $$ select foto from public.espadilha_fotos where user_id = auth.uid() $$;

-- Passa a mostrar a foto na mesa ou, com null, deixa de mostrar e apaga do banco.
create function public.espadilha_mostrar_foto(p_foto text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  eu uuid := auth.uid();
begin
  if not exists (select 1 from public.espadilha_perfis where user_id = eu) then raise exception 'Entre na sua conta para jogar.'; end if;
  if p_foto is null then
    update public.espadilha_fotos set foto = null, mudou_em = now() where user_id = eu;
    return;
  end if;
  -- Só um JPEG pequeno, do jeito que o site prepara. Nada de endereço de fora nem outro tipo de arquivo.
  if length(p_foto) > 60000 or p_foto !~ '^data:image/jpeg;base64,/9j/[A-Za-z0-9+/]+={0,2}$' then
    raise exception 'Esta foto não serve. Escolha outra.';
  end if;
  if exists (select 1 from public.espadilha_fotos where user_id = eu and bloqueada) then
    raise exception 'Suas fotos foram denunciadas por outros jogadores. Você ainda pode usar uma só para você.';
  end if;
  insert into public.espadilha_fotos (user_id, foto) values (eu, p_foto)
    on conflict (user_id) do update set foto = excluded.foto, mudou_em = now();
end $$;

-- Denuncia a foto de quem está em um lugar da mesma mesa. Quem denuncia deixa de ver, e com três denúncias a foto sai para todos.
create function public.espadilha_denunciar_foto(p_lugar integer) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  eu uuid := auth.uid();
  dono_da_foto uuid;
begin
  select (p->>'id')::uuid into dono_da_foto
    from public.espadilha_lugares l join public.espadilha_mesas m on m.id = l.mesa_id
    cross join jsonb_array_elements(m.estado->'pessoas') p
    where l.user_id = eu and (p->>'lugar')::integer = p_lugar;
  if dono_da_foto is null then raise exception 'Esta pessoa já saiu da mesa.'; end if;
  if dono_da_foto = eu then raise exception 'Esta foto é sua. Para tirar, vá até a loja.'; end if;

  perform 1 from public.espadilha_fotos where user_id = dono_da_foto and foto is not null for update; -- uma denúncia por vez
  if found then
    insert into public.espadilha_denuncias (dono, autor) values (dono_da_foto, eu) on conflict do nothing;
    if (select count(*) from public.espadilha_denuncias where dono = dono_da_foto) >= 3 then
      update public.espadilha_fotos set foto = null, bloqueada = true, mudou_em = now() where user_id = dono_da_foto;
    end if;
  end if;
  return public.espadilha_rostos();
end $$;

-- ---------- Banco: contas de apoio ----------
-- Anota no extrato e guarda só os últimos 60 movimentos.
create function public.espadilha_anotar(p_id uuid, p_user uuid, p_texto text, p_valor numeric) returns void
language plpgsql set search_path = ''
as $$
begin
  insert into public.espadilha_extrato (id, user_id, texto, valor) values (coalesce(p_id, gen_random_uuid()), p_user, p_texto, p_valor);
  delete from public.espadilha_extrato where user_id = p_user and id in (
    select id from public.espadilha_extrato where user_id = p_user order by data desc offset 60
  );
end $$;

-- Níveis do cofre. Cabe qualquer valor, mas só uma parte rende: sem esse limite, os juros sobre juros fariam o número crescer sem fim.
-- Ampliar custa contos, e é isso que dá uso para eles.
create function public.espadilha_limite_do_cofre(p_nivel integer) returns integer
language sql immutable set search_path = ''
as $$ select (array[2000, 3500, 6000, 10000, 16000, 25000, 40000, 60000, 100000, 150000, 250000, 400000, 600000, 1000000, 2000000])[p_nivel] $$;

-- Preço para chegar em cada nível. Vazio quando o nível não existe.
create function public.espadilha_custo_do_cofre(p_nivel integer) returns integer
language sql immutable set search_path = ''
as $$ select (array[0, 1500, 3500, 7000, 14000, 28000, 50000, 90000, 150000, 250000, 500000, 800000, 1200000, 2500000, 7000000])[p_nivel] $$;

-- Quanto cada nível paga, em % por hora. O CDI do jogo é 3% por hora, e cada nível paga um pouco mais: de 101% dele no primeiro a 105% do nono em diante.
create function public.espadilha_taxa_do_cofre(p_nivel integer) returns numeric
language sql immutable set search_path = ''
as $$ select round((array[101, 101.5, 102, 102.5, 103, 103.5, 104, 104.5, 105, 105, 105, 105, 105, 105, 105])[p_nivel] * 3 / 100.0, 3) $$;

-- Quanto o cofre paga pelas horas que passaram.
create function public.espadilha_rendimento(p_guardado numeric, p_taxa numeric, p_limite numeric, p_horas numeric default 1) returns numeric
language sql immutable set search_path = ''
as $$ select round(least(p_guardado, p_limite) * p_taxa / 100 * p_horas, 2) $$;

-- Quanto o cofre rendeu na hora que está correndo, até um momento: o que já foi contado mais o que passou desde então.
create function public.espadilha_rendido_ate(p_perfil public.espadilha_perfis, p_momento timestamptz) returns numeric
language sql immutable set search_path = ''
as $$
  select p_perfil.rendido + public.espadilha_rendimento(p_perfil.guardado, public.espadilha_taxa_do_cofre(p_perfil.cofre_nivel),
    public.espadilha_limite_do_cofre(p_perfil.cofre_nivel), extract(epoch from p_momento - p_perfil.contado_em) / 3600)
$$;

-- Quanto o cofre paga quando a hora que está correndo acabar.
create function public.espadilha_proximo_do_cofre(p_perfil public.espadilha_perfis) returns numeric
language sql immutable set search_path = ''
as $$
  select case when p_perfil.guardado > 0 then public.espadilha_rendido_ate(p_perfil, p_perfil.guardado_em + interval '1 hour') else 0 end
$$;

-- Dividendo de uma ação em uma hora, em contos. Arredonda para baixo, mas paga pelo menos 1 centavo.
create function public.espadilha_dividendo(p_preco numeric, p_taxa numeric) returns numeric
language sql immutable set search_path = ''
as $$ select greatest(trunc(p_preco * p_taxa / 100, 2), 0.01) $$;

-- Quanto as ações da pessoa pagam em uma hora cheia, com o preço daquela hora. Toda ação paga.
-- O que impede o número de crescer sem fim é o limite de 100.000 ações de cada empresa.
create function public.espadilha_dividendos(p_user uuid, p_hora timestamptz) returns numeric
language sql stable set search_path = ''
as $$
  select coalesce(sum(o.quantidade * public.espadilha_dividendo(x.preco, a.dividendo)), 0)
  from public.espadilha_posicoes o
    join public.espadilha_acoes a on a.id = o.acao
    -- Os preços ficam guardados por um dia. Para uma hora mais antiga, vale o primeiro que ainda existe.
    cross join lateral (select coalesce(
      (select p.preco from public.espadilha_precos p where p.acao = a.id and p.momento <= p_hora order by p.momento desc limit 1),
      (select p.preco from public.espadilha_precos p where p.acao = a.id order by p.momento limit 1), a.preco) as preco) x
  where o.user_id = p_user;
$$;

-- Horário de agora, arredondado para o começo do minuto.
create function public.espadilha_pregao() returns timestamptz
language sql volatile set search_path = ''
as $$ select date_trunc('minute', clock_timestamp()) $$;

-- Anda com os preços até agora. Não precisa de tarefa agendada: quem abre o banco faz o mercado andar,
-- e o sorteio acontece nesta hora, dentro do servidor. Ninguém consegue saber o próximo preço antes.
create function public.espadilha_mover_precos() returns void
language plpgsql set search_path = ''
as $$
declare
  passo constant interval := '1 minute';
  agora timestamptz := public.espadilha_pregao();
  ultimo timestamptz;
  acao record;
  momento timestamptz;
  novo double precision;
begin
  select max(p.momento) into ultimo from public.espadilha_precos p;
  if ultimo >= agora then return; end if;

  perform pg_advisory_xact_lock(hashtext('espadilha_precos')); -- um de cada vez
  select max(p.momento) into ultimo from public.espadilha_precos p; -- outra pessoa pode ter andado enquanto esperávamos
  if ultimo >= agora then return; end if;
  -- Ficou muito tempo parado: refaz só o último dia, que é o que aparece no gráfico.
  ultimo := greatest(coalesce(ultimo, '-infinity'), agora - interval '1 day');

  for acao in select * from public.espadilha_acoes loop
    novo := acao.preco;
    momento := ultimo + passo;
    while momento <= agora loop
      -- Sorteio com distribuição normal, mais um empurrãozinho de volta para o preço de base.
      novo := novo * exp(acao.agito * sqrt(-2 * ln(1 - random())) * cos(2 * pi() * random()) + 0.0004 * ln(acao.base / novo));
      novo := least(greatest(novo, acao.base / 8), acao.base * 8);
      insert into public.espadilha_precos (acao, momento, preco) values (acao.id, momento, round(novo::numeric, 2));
      momento := momento + passo;
    end loop;
    update public.espadilha_acoes set preco = round(novo::numeric, 2) where id = acao.id;
  end loop;

  -- Fecha os palpites que venceram. Quem apostou recebe quando abrir o banco.
  update public.espadilha_palpites p set preco_final = (
    select x.preco from public.espadilha_precos x where x.acao = p.acao and x.momento >= p.vence_em order by x.momento limit 1
  ) where p.preco_final is null and p.vence_em <= agora;
  delete from public.espadilha_precos p where p.momento < agora - interval '25 hours';
end $$;

-- Todo pedido do banco começa por aqui: anda com o mercado, trava a conta, rende o cofre, paga os dividendos e os palpites vencidos.
create function public.espadilha_abrir_banco() returns public.espadilha_perfis
language plpgsql set search_path = ''
as $$
declare
  eu uuid := auth.uid();
  agora timestamptz;
  horas integer;
  hora_cheia timestamptz;
  dividendos numeric;
  perfil public.espadilha_perfis;
  rendeu numeric := 0;
  volta numeric;
  p record;
begin
  perform public.espadilha_mover_precos(); -- sempre antes de travar a conta, para dois pedidos não travarem um ao outro
  select * into perfil from public.espadilha_perfis where user_id = eu for update;
  if perfil.user_id is null then raise exception 'Entre na sua conta para jogar.'; end if;

  agora := clock_timestamp(); -- depois da trava: outro pedido pode ter mexido no cofre enquanto este esperava
  if perfil.guardado > 0 then -- paga as horas inteiras que passaram; os minutos que sobram ficam para a próxima
    horas := floor(extract(epoch from agora - perfil.guardado_em) / 3600);
    if horas > 0 then
      rendeu := public.espadilha_proximo_do_cofre(perfil); -- a primeira hora pode ter tido depósitos no meio
      for i in 2 .. least(horas, 8760) loop -- o que rendeu fica no cofre e também rende
        rendeu := rendeu + public.espadilha_rendimento(perfil.guardado + rendeu, public.espadilha_taxa_do_cofre(perfil.cofre_nivel), public.espadilha_limite_do_cofre(perfil.cofre_nivel));
      end loop;
      perfil.guardado_em := perfil.guardado_em + horas * interval '1 hour';
      perfil.contado_em := perfil.guardado_em;
      perfil.rendido := 0;
    end if;
    if rendeu > 0 then
      perfil.guardado := perfil.guardado + rendeu;
      perform public.espadilha_recorde(eu, 'guardado', perfil.guardado);
      perform public.espadilha_anotar(null, eu, 'O cofre rendeu ' || horas || case when horas = 1 then ' hora' else ' horas' end || ' (ficou no cofre)', rendeu);
    end if;
  else
    perfil.guardado_em := agora;
    perfil.contado_em := agora;
    perfil.rendido := 0;
  end if;

  -- Dividendos: recebe quem tem a ação na hora cheia. As ações não mudaram desde a última vez, porque comprar e vender também passam por aqui.
  hora_cheia := date_trunc('hour', agora);
  if perfil.dividendos_em < hora_cheia then
    horas := extract(epoch from hora_cheia - perfil.dividendos_em) / 3600;
    select sum(public.espadilha_dividendos(eu, h)) into dividendos
      from generate_series(greatest(perfil.dividendos_em + interval '1 hour', hora_cheia - interval '8759 hours'), hora_cheia, interval '1 hour') h;
    if dividendos > 0 then
      perfil.dinheiro := least(perfil.dinheiro + dividendos, 999999999999);
      perform public.espadilha_anotar(null, eu, 'Dividendos de ' || horas || case when horas = 1 then ' hora: ' else ' horas: ' end
        || (select string_agg(o.acao, ', ' order by o.acao) from public.espadilha_posicoes o where o.user_id = eu), dividendos);
    end if;
    perfil.dividendos_em := hora_cheia;
  end if;

  for p in select * from public.espadilha_palpites where user_id = eu and preco_final is not null and retorno is null order by criado_em loop
    volta := case
      when p.preco_final = p.preco_antes then p.valor
      when (p.preco_final > p.preco_antes) = (p.direcao = 'sobe') then round(p.valor * 1.9, 2)
      else 0
    end;
    update public.espadilha_palpites set retorno = volta where id = p.id;
    if volta > p.valor then perform public.espadilha_contar(eu, 'palpites-certos'); end if;
    if volta > 0 then
      perfil.dinheiro := perfil.dinheiro + volta;
      perform public.espadilha_anotar(null, eu, 'Palpite em ' || p.acao || case when volta = p.valor then ': empatou' else ': acertou' end, volta);
    end if;
  end loop;

  update public.espadilha_perfis set guardado = perfil.guardado, guardado_em = perfil.guardado_em, contado_em = perfil.contado_em, rendido = perfil.rendido,
    dinheiro = perfil.dinheiro, dividendos_em = perfil.dividendos_em where user_id = eu;
  return perfil;
end $$;

-- Reconhece um pedido repetido.
create function public.espadilha_ja_feito(p_id uuid) returns boolean
language sql stable set search_path = ''
as $$ select exists (select 1 from public.espadilha_extrato where id = p_id and user_id = auth.uid()) $$;

-- Tudo que a página do banco mostra. Usada só pelas funções abaixo, depois de abrir o banco.
create function public.espadilha_ver_banco() returns jsonb
language sql volatile set search_path = ''
as $$
  select jsonb_build_object(
    'saldo', f.saldo, 'dinheiro', f.dinheiro, 'guardado', f.guardado,
    'taxa', public.espadilha_taxa_do_cofre(f.cofre_nivel), -- em % por hora
    'rende', public.espadilha_proximo_do_cofre(f), -- quanto cai no cofre no próximo pagamento
    'paga_em', greatest(extract(epoch from f.guardado_em + interval '1 hour' - clock_timestamp())::integer, 0), -- segundos até o cofre pagar
    'proximo', extract(epoch from public.espadilha_pregao() + interval '1 minute' - clock_timestamp())::integer, -- segundos até o preço mudar
    'dividendos', public.espadilha_dividendos(f.user_id, clock_timestamp()), -- quanto as ações pagariam agora
    'dividendos_em', extract(epoch from date_trunc('hour', clock_timestamp()) + interval '1 hour' - clock_timestamp())::integer, -- segundos até a hora cheia
    'cofre', jsonb_build_object( -- "proximo" e "custo" ficam vazios no último nível
      'nivel', f.cofre_nivel, 'limite', public.espadilha_limite_do_cofre(f.cofre_nivel),
      'proximo', public.espadilha_limite_do_cofre(f.cofre_nivel + 1), 'custo', public.espadilha_custo_do_cofre(f.cofre_nivel + 1)
    ),
    'conquistas', public.espadilha_conquistas_prontas(f.user_id),
    'missoes', public.espadilha_missoes_prontas(f.user_id),
    'acoes', (
      select jsonb_agg(jsonb_build_object(
        'id', a.id, 'nome', a.nome, 'frase', a.frase, 'preco', a.preco,
        'quantidade', coalesce(o.quantidade, 0), 'custo', coalesce(o.custo, 0),
        'taxa', a.dividendo, 'dividendo', public.espadilha_dividendo(a.preco, a.dividendo),
        'serie', ( -- as últimas 24 horas, de 15 em 15 minutos, e o preço de agora
          select jsonb_agg(x.preco order by x.momento) from public.espadilha_precos x
          where x.acao = a.id and x.momento >= public.espadilha_pregao() - interval '1 day'
            and (extract(epoch from public.espadilha_pregao() - x.momento)::integer % 900) = 0
        ),
        'hora', ( -- a última hora, minuto a minuto
          select jsonb_agg(x.preco order by x.momento) from public.espadilha_precos x
          where x.acao = a.id and x.momento >= public.espadilha_pregao() - interval '1 hour'
        )
      ) order by a.agito)
      from public.espadilha_acoes a left join public.espadilha_posicoes o on o.acao = a.id and o.user_id = f.user_id
    ),
    'palpites', coalesce((
      select jsonb_agg(jsonb_build_object(
        'acao', p.acao, 'direcao', p.direcao, 'valor', p.valor, 'antes', p.preco_antes, 'final', p.preco_final, 'retorno', p.retorno,
        'falta', greatest(extract(epoch from p.vence_em - clock_timestamp())::integer, 0)
      ) order by p.criado_em desc)
      from (select * from public.espadilha_palpites where user_id = f.user_id order by criado_em desc limit 8) p
    ), '[]'::jsonb),
    'extrato', coalesce((
      select jsonb_agg(jsonb_build_object('texto', e.texto, 'valor', e.valor, 'data', e.data) order by e.data desc)
      from (select * from public.espadilha_extrato where user_id = f.user_id order by data desc limit 30) e
    ), '[]'::jsonb)
  )
  from public.espadilha_perfis f where f.user_id = auth.uid();
$$;

-- ---------- Banco: funções que o site chama ----------
create function public.espadilha_banco() returns jsonb
language plpgsql security definer set search_path = ''
as $$
begin
  perform public.espadilha_abrir_banco();
  return public.espadilha_ver_banco();
end $$;

-- Câmbio: 10 fichas valem 1 conto, na ida e na volta. p_fichas positivo vende fichas; negativo compra de volta.
-- Só sai o que passar de 1.000 fichas. A recarga grátis vai até esse valor: sem isso, ela viraria contos sem fim.
create function public.espadilha_trocar(p_id uuid, p_fichas integer) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  perfil public.espadilha_perfis := public.espadilha_abrir_banco();
  contos numeric := round(p_fichas / 10.0, 2);
begin
  if public.espadilha_ja_feito(p_id) then return public.espadilha_ver_banco(); end if;
  if p_fichas is null or p_fichas = 0 or p_fichas % 10 <> 0 then raise exception 'Troque de 10 em 10 fichas.'; end if;
  if p_fichas > 0 and perfil.saldo - p_fichas < 1000 then raise exception 'Só dá para trocar o que passar de 1.000 fichas.'; end if;
  if -contos > perfil.dinheiro then raise exception 'Você não tem contos suficientes na mão.'; end if;
  if perfil.saldo - p_fichas > 999999999999 then raise exception 'Seu saldo de fichas já está no máximo.'; end if;

  update public.espadilha_perfis set saldo = saldo - p_fichas, dinheiro = dinheiro + contos where user_id = perfil.user_id;
  perform public.espadilha_anotar(p_id, perfil.user_id, case when p_fichas > 0 then 'Trocou fichas por contos' else 'Trocou contos por fichas' end, contos);
  if p_fichas > 0 then perform public.espadilha_contar(perfil.user_id, 'trocas'); end if;
  return public.espadilha_ver_banco();
end $$;

-- Cofre: p_valor positivo guarda, negativo tira.
-- A taxa não muda aqui: ela depende só do nível do cofre.
create function public.espadilha_guardar(p_id uuid, p_valor numeric) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  perfil public.espadilha_perfis := public.espadilha_abrir_banco();
  agora timestamptz := clock_timestamp();
  valor numeric := round(p_valor, 2);
  novo_rendido numeric; -- o que o cofre rendeu nos minutos desta hora que ainda não acabou
begin
  if public.espadilha_ja_feito(p_id) then return public.espadilha_ver_banco(); end if;
  if valor is null or valor = 0 then raise exception 'Digite um valor em contos.'; end if;
  if valor > perfil.dinheiro then raise exception 'Você não tem contos suficientes na mão.'; end if;
  if -valor > perfil.guardado then raise exception 'Não tem tudo isso no cofre.'; end if;

  -- A contagem da hora continua a mesma. Os minutos que passaram ficam contados com o valor antigo, e os que faltam rendem com o novo:
  -- assim ninguém perde por mexer no meio da hora nem ganha a hora toda guardando no último minuto.
  novo_rendido := case when perfil.guardado > 0 then public.espadilha_rendido_ate(perfil, agora) else 0 end;
  if -valor = perfil.guardado then -- tirou tudo: leva junto o que já rendeu, e a próxima hora começa no próximo depósito
    if novo_rendido > 0 then perform public.espadilha_anotar(null, perfil.user_id, 'O cofre rendeu até agora', novo_rendido); end if;
    perfil.guardado := perfil.guardado + novo_rendido;
    valor := -perfil.guardado;
    novo_rendido := 0;
  end if;

  update public.espadilha_perfis set
    dinheiro = dinheiro - valor,
    guardado = perfil.guardado + valor,
    contado_em = agora,
    rendido = novo_rendido
  where user_id = perfil.user_id;
  perform public.espadilha_anotar(p_id, perfil.user_id, case when valor > 0 then 'Guardou no cofre' else 'Tirou do cofre' end, -valor);
  perform public.espadilha_recorde(perfil.user_id, 'guardado', perfil.guardado + valor);
  if valor >= 10 then perform public.espadilha_contar(perfil.user_id, 'depositos'); end if;
  return public.espadilha_ver_banco();
end $$;

-- Sobe o cofre um nível, que paga mais e faz mais contos renderem. Gasta primeiro os contos da mão e completa com os do cofre.
-- A contagem da hora continua: os minutos que passaram contam com a taxa do nível antigo, e os que faltam, com a do novo.
create function public.espadilha_ampliar_cofre(p_id uuid) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  perfil public.espadilha_perfis := public.espadilha_abrir_banco();
  agora timestamptz := clock_timestamp();
  custo numeric := public.espadilha_custo_do_cofre(perfil.cofre_nivel + 1);
  do_cofre numeric := greatest(custo - perfil.dinheiro, 0);
  novo_rendido numeric := case when perfil.guardado > 0 then public.espadilha_rendido_ate(perfil, agora) else 0 end;
begin
  if public.espadilha_ja_feito(p_id) then return public.espadilha_ver_banco(); end if;
  if custo is null then raise exception 'O cofre já está no último nível.'; end if;
  if do_cofre > perfil.guardado then raise exception 'Você não tem contos suficientes para ampliar o cofre.'; end if;

  perfil.guardado := perfil.guardado - do_cofre;
  if perfil.guardado = 0 then -- gastou tudo: fica o que já tinha rendido nesta hora
    perfil.guardado := novo_rendido;
    novo_rendido := 0;
  end if;
  update public.espadilha_perfis set
    dinheiro = dinheiro - (custo - do_cofre),
    guardado = perfil.guardado,
    contado_em = agora,
    rendido = novo_rendido,
    cofre_nivel = cofre_nivel + 1
  where user_id = perfil.user_id;
  perform public.espadilha_anotar(p_id, perfil.user_id, 'Ampliou o cofre para o nível ' || perfil.cofre_nivel + 1, -custo);
  return public.espadilha_ver_banco();
end $$;

-- Mercado: p_quantidade positiva compra, negativa vende. Na venda, a corretora fica com 1%.
create function public.espadilha_negociar(p_id uuid, p_acao text, p_quantidade integer) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  perfil public.espadilha_perfis := public.espadilha_abrir_banco();
  empresa public.espadilha_acoes;
  posicao public.espadilha_posicoes;
  total numeric;
  custo_vendido numeric;
begin
  if public.espadilha_ja_feito(p_id) then return public.espadilha_ver_banco(); end if;
  select * into empresa from public.espadilha_acoes where id = p_acao;
  if empresa.id is null then raise exception 'Esta ação não existe.'; end if;
  if p_quantidade is null or p_quantidade = 0 then raise exception 'Escolha pelo menos 1 ação.'; end if;
  select * into posicao from public.espadilha_posicoes o where o.user_id = perfil.user_id and o.acao = p_acao;

  if p_quantidade > 0 then
    total := round(empresa.preco * p_quantidade, 2);
    if total > perfil.dinheiro then raise exception 'Você não tem contos suficientes na mão.'; end if;
    if coalesce(posicao.quantidade, 0)::bigint + p_quantidade > 100000 then raise exception 'O limite é 100.000 ações de cada empresa.'; end if;
    insert into public.espadilha_posicoes as o (user_id, acao, quantidade, custo) values (perfil.user_id, p_acao, p_quantidade, total)
      on conflict (user_id, acao) do update set quantidade = o.quantidade + excluded.quantidade, custo = o.custo + excluded.custo;
    update public.espadilha_perfis set dinheiro = dinheiro - total where user_id = perfil.user_id;
    perform public.espadilha_anotar(p_id, perfil.user_id, 'Comprou ' || p_quantidade || ' ' || p_acao, -total);
    perform public.espadilha_contar(perfil.user_id, 'compras-de-acoes');
  else
    if -p_quantidade > coalesce(posicao.quantidade, 0) then raise exception 'Você não tem tantas ações desta empresa.'; end if;
    total := round(empresa.preco * -p_quantidade * 0.99, 2);
    custo_vendido := round(posicao.custo * -p_quantidade / posicao.quantidade, 2);
    if -p_quantidade = posicao.quantidade then
      delete from public.espadilha_posicoes o where o.user_id = perfil.user_id and o.acao = p_acao;
    else
      update public.espadilha_posicoes o set quantidade = o.quantidade + p_quantidade, custo = o.custo - custo_vendido
        where o.user_id = perfil.user_id and o.acao = p_acao;
    end if;
    update public.espadilha_perfis set dinheiro = least(dinheiro + total, 999999999999) where user_id = perfil.user_id;
    perform public.espadilha_anotar(p_id, perfil.user_id, 'Vendeu ' || -p_quantidade || ' ' || p_acao, total);
    if total > custo_vendido then perform public.espadilha_contar(perfil.user_id, 'lucros'); end if;
  end if;
  return public.espadilha_ver_banco();
end $$;

-- Palpite: acertou, recebe 1,9 vez o valor; preço igual devolve. Vale o segundo preço depois deste, de 1 a 2 minutos.
create function public.espadilha_palpitar(p_id uuid, p_acao text, p_direcao text, p_valor numeric) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  perfil public.espadilha_perfis := public.espadilha_abrir_banco();
  empresa public.espadilha_acoes;
  valor numeric := round(p_valor, 2);
begin
  if public.espadilha_ja_feito(p_id) then return public.espadilha_ver_banco(); end if;
  select * into empresa from public.espadilha_acoes where id = p_acao;
  if empresa.id is null then raise exception 'Esta ação não existe.'; end if;
  if p_direcao is null or p_direcao not in ('sobe', 'desce') then raise exception 'Escolha se o preço sobe ou desce.'; end if;
  if valor is null or valor < 1 or valor > 500 then raise exception 'O palpite vai de 1 a 500 contos.'; end if;
  if valor > perfil.dinheiro then raise exception 'Você não tem contos suficientes na mão.'; end if;
  if (select count(*) from public.espadilha_palpites where user_id = perfil.user_id and retorno is null) >= 5 then
    raise exception 'Você já tem 5 palpites abertos. Espere um deles fechar.';
  end if;

  insert into public.espadilha_palpites (id, user_id, acao, direcao, valor, preco_antes, vence_em)
    values (p_id, perfil.user_id, p_acao, p_direcao, valor, empresa.preco, public.espadilha_pregao() + interval '2 minutes');
  update public.espadilha_perfis set dinheiro = dinheiro - valor where user_id = perfil.user_id;
  perform public.espadilha_anotar(p_id, perfil.user_id, 'Palpite: ' || p_acao || ' ' || p_direcao, -valor);
  delete from public.espadilha_palpites where user_id = perfil.user_id and retorno is not null and id in (
    select id from public.espadilha_palpites where user_id = perfil.user_id order by criado_em desc offset 30
  );
  return public.espadilha_ver_banco();
end $$;

-- ---------- Quem pode chamar ----------
revoke execute on function public.espadilha_contar(uuid, text, numeric), public.espadilha_recorde(uuid, text, numeric),
  public.espadilha_contar_aposta(), public.espadilha_contar_dias(), public.espadilha_vitrine(date), public.espadilha_progresso(uuid), public.espadilha_conquistas_prontas(uuid),
  public.espadilha_anotar(uuid, uuid, text, numeric), public.espadilha_rendimento(numeric, numeric, numeric, numeric), public.espadilha_pregao(),
  public.espadilha_limite_do_cofre(integer), public.espadilha_custo_do_cofre(integer), public.espadilha_taxa_do_cofre(integer), public.espadilha_rendido_ate(public.espadilha_perfis, timestamptz),
  public.espadilha_missoes_de(date), public.espadilha_andamento(uuid), public.espadilha_missoes_prontas(uuid),
  public.espadilha_proximo_do_cofre(public.espadilha_perfis),
  public.espadilha_dividendo(numeric, numeric), public.espadilha_dividendos(uuid, timestamptz),
  public.espadilha_mover_precos(), public.espadilha_abrir_banco(), public.espadilha_ja_feito(uuid), public.espadilha_ver_banco()
  from public, anon, authenticated;
revoke execute on function public.espadilha_loja(), public.espadilha_usar(text), public.espadilha_comprar(text, numeric), public.espadilha_rostos(),
  public.espadilha_tirar(text), public.espadilha_minha_foto(), public.espadilha_mostrar_foto(text), public.espadilha_denunciar_foto(integer),
  public.espadilha_missoes_do_dia(), public.espadilha_pegar_missao(text), public.espadilha_ampliar_cofre(uuid),
  public.espadilha_conquistas(), public.espadilha_pegar_conquista(text), public.espadilha_banco(), public.espadilha_trocar(uuid, integer),
  public.espadilha_guardar(uuid, numeric), public.espadilha_negociar(uuid, text, integer), public.espadilha_palpitar(uuid, text, text, numeric)
  from public, anon;
grant execute on function public.espadilha_loja(), public.espadilha_usar(text), public.espadilha_comprar(text, numeric), public.espadilha_rostos(),
  public.espadilha_tirar(text), public.espadilha_minha_foto(), public.espadilha_mostrar_foto(text), public.espadilha_denunciar_foto(integer),
  public.espadilha_missoes_do_dia(), public.espadilha_pegar_missao(text), public.espadilha_ampliar_cofre(uuid),
  public.espadilha_conquistas(), public.espadilha_pegar_conquista(text), public.espadilha_banco(), public.espadilha_trocar(uuid, integer),
  public.espadilha_guardar(uuid, numeric), public.espadilha_negociar(uuid, text, integer), public.espadilha_palpitar(uuid, text, text, numeric)
  to authenticated;
