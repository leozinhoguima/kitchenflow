# KitchenFlow

**App de painel de cozinha (KDS) para restaurantes, no celular, no tablet e no navegador.** Projeto de portfólio com dados fictícios.

Os pedidos entram numa fila; a cozinha marca **preparando** e **pronto**; cada pedido mostra um cronômetro que fica
**amarelo** perto do tempo-alvo e **vermelho** quando atrasa. A demonstração está sempre movimentada e não tem login.

### [▶ Abrir o app no navegador](https://kitchenflow-kds.vercel.app)

Funciona direto no navegador do computador, sem instalar nada. No celular, use o QR code em [Experimente](#experimente).

![No Salão, um pedido é lançado na mesa 12 e aparece no consumo da mesa; ao fechar a conta surge o aviso de 2 itens ainda em preparo, avisando que a mesa será liberada quando tudo for entregue; a conta é fechada com serviço de 10%, dividida por 2 e paga metade no Pix e metade em dinheiro com troco; a mesa fica violeta, paga e aguardando a entrega, e a conta aparece nos Relatórios](docs/kitchenflow-demo.gif)

| Cozinha no tablet | Salão no tablet | Retirada no tablet |
| --- | --- | --- |
| ![Cozinha no tablet: três colunas com pedidos e cronômetros coloridos; na coluna Novo, um pedido com o selo Seu pedido; na coluna Pronto, o pedido aguarda a retirada no balcão](docs/screens/cozinha-tablet.png) | ![Salão no tablet: mapa de mesas com quatro cores e a mesa 22 paga, aguardando a entrega dos pedidos](docs/screens/salao-tablet.png) | ![Retirada no tablet: pedidos prontos com o número da mesa em destaque](docs/screens/retirada-tablet.png) |

| Cozinha no celular | Salão no celular | Fechar conta | Relatórios no celular |
| --- | --- | --- | --- |
| ![Cozinha no celular: aba Pronto com os pedidos aguardando a retirada no balcão e o link marcar entregue](docs/screens/cozinha-celular.png) | ![Salão no celular: mapa de mesas por cor, com a legenda livre, ocupada, fechando e paga aguardando, e a faixa com o consumo da mesa](docs/screens/salao-celular.png) | ![Fechar conta no celular: serviço de 10%, conta dividida por 2 e um pagamento em Pix lançado](docs/screens/fechar-conta-celular.png) | ![Relatórios no celular: caixa do dia com faturamento, ticket médio, serviço, descontos e formas de pagamento](docs/screens/relatorios-celular.png) |

| Cardápio no celular | Gerenciar disponibilidade |
| --- | --- |
| ![Cardápio no celular: itens com descrição e preço, um deles esgotado](docs/screens/cardapio-celular.png) | ![Cardápio no modo Gerenciar: um interruptor por item, desligado no esgotado](docs/screens/cardapio-gerenciar-celular.png) |

## Experimente

**No computador:** abra https://kitchenflow-kds.vercel.app e clique em **Abrir o app no navegador**.

**No celular:**

<img src="docs/expo-go-qr.png" alt="QR code para abrir o KitchenFlow no Expo Go" width="180" align="right">

1. Instale o **Expo Go** (grátis) na [App Store](https://apps.apple.com/app/expo-go/id982107779) ou no
   [Google Play](https://play.google.com/store/apps/details?id=host.exp.exponent).
2. Leia o QR code ao lado (no iPhone, com a câmera; no Android, com "Scan QR code" no Expo Go) ou abra este link no
   celular: `exp://u.expo.dev/a29de6d8-09e3-447c-9c74-f0bbaa0b9faf?channel-name=production&runtime-version=exposdk:58.0.0`
3. O app abre na Cozinha. Lance um pedido no Salão e veja ele chegar (com aviso no topo e vibração). No tablet, deite a tela.
4. Na Cozinha, toque no cabeçalho de um card para ver o **histórico** do pedido, ou use **Cancelar** (com justificativa).
   Na aba Cardápio, toque em **Gerenciar**, desligue um item e veja ele bloqueado no Salão.
5. No Salão, escolha uma mesa laranja (ocupada) para ver o **consumo da mesa** e toque em **Fechar conta**:
   serviço de 10 %, desconto com motivo, divisão por pessoa e pagamento misto com troco. A conta paga aparece nos Relatórios.
   Se ainda houver pedido na cozinha, a mesa fica violeta (**paga · aguardando entrega**) até a Retirada entregar tudo.
   Seus pedidos aparecem na Cozinha com o selo **Seu pedido**: a demonstração não mexe neles por 15 minutos.

API pública + Swagger: https://kitchenflow-api.vercel.app/api/docs

## O que tem

| Parte | Onde | O quê |
| --- | --- | --- |
| **App** | `apps/mobile` | Expo + Expo Router + NativeWind, no celular, no tablet e no navegador (Expo web). Cinco abas: **Cozinha** (3 colunas no tablet, filtro por estação, histórico e cancelamento de pedidos, aviso de pedido novo), **Salão** (mapa de mesas livre/ocupada/fechando/paga aguardando a entrega, consumo da mesa, lançamento de pedidos com observações e **fechamento de conta** com serviço, desconto, divisão e pagamento misto; itens esgotados ficam bloqueados), **Retirada** (balcão para os garçons: pedidos prontos em letras grandes, ficam amarelos com 4 min e vermelhos com 8 min de espera), **Relatórios** (tempo médio, % no prazo, atrasos por estação, cancelados, pratos mais pedidos, pedidos por hora e **caixa do dia**: faturamento, ticket médio, serviço, descontos, formas de pagamento e contas fechadas com detalhes) e **Cardápio** (marca itens como disponíveis ou esgotados). Selo **Ao vivo** quando conectado ao tempo real. |
| **API** | `apps/api` | NestJS + TypeORM + PostgreSQL, documentada com Swagger. Socket.IO para tempo real quando roda como processo contínuo. Roda como função na Vercel (região `gru1`, São Paulo). |
| **Compartilhado** | `packages/shared` | Tipos, rótulos e as regras de tempo usadas pela API e pelo app. |

Monorepo com npm workspaces. Banco Neon (PostgreSQL 17) na mesma região da API.

## Regras principais

- **Fluxo do pedido:** novo → preparando → pronto → entregue (ou cancelado, veja abaixo). Só anda para frente; uma mudança fora de ordem
  (ou dois aparelhos ao mesmo tempo) recebe `409` — o `UPDATE` é condicional ao status atual.
- **Histórico do pedido:** cada etapa (criação e cada mudança de status) vira uma linha em `order_events`, com
  status anterior, status novo, horário e origem (`app` ou `demo`). O evento é gravado na mesma transação
  (ou no mesmo comando SQL, na cozinha virtual) que muda o pedido, então os dois nunca ficam diferentes.
  Consulta: `GET /api/orders/:id/history`; no app, toque no cabeçalho do card na Cozinha.
- **Entrega:** a cozinha marca **pronto**; quem marca **entregue** é o garçom, na aba **Retirada** (balcão). Na
  Cozinha, a coluna Pronto só informa "aguardando retirada no balcão", com um link discreto **marcar entregue** para
  quem testa num aparelho só.
- **Cancelamento:** só pedidos `novo` ou `preparando` (depois de pronto, a comida já foi feita).
  `POST /api/orders/:id/cancel` com `{ "reason": "..." }` — justificativa obrigatória, de 5 a 200 caracteres.
  Pronto, entregue ou já cancelado recebe `409`. O motivo fica no pedido e no histórico; o banco recusa pedido
  cancelado sem horário ou motivo. Cancelados saem da fila e das contas dos relatórios, que mostram quantos foram.
  No app: botão **Cancelar** no card da Cozinha, com motivos rápidos.
- **Disponibilidade do cardápio:** item esgotado continua no cardápio (`available: false`), mas não entra em
  pedidos novos. `PATCH /api/menu/:id/availability` com `{ "available": false | true }`. Pedido com item esgotado
  recebe `409` com os nomes dos itens; a conferência acontece na mesma transação que grava o pedido, com trava de
  leitura nas linhas do cardápio. Pedidos que já estão na cozinha não mudam. A demonstração também não gera pedidos
  com item esgotado, e o reset diário volta tudo para disponível. No app: na aba Cardápio, o botão **Gerenciar**
  mostra um interruptor por item (desligado = esgotado); no Salão o item esgotado fica riscado e, se esgotar com o pedido montado, o envio fica bloqueado com aviso.
- **Conta da mesa:** a mesa passa por livre → ocupada → fechando → (paga · aguardando entrega) → livre. A conta abre sozinha no primeiro pedido
  de uma mesa livre e os pedidos seguintes entram nela. O banco garante uma só conta ativa por mesa (índice único
  parcial). `POST /api/accounts/:id/request-bill` deixa a mesa **fechando**: ela recusa pedidos novos com `409` até
  `POST /api/accounts/:id/reopen`. `POST /api/accounts/:id/pay` com
  `{ "serviceFee": true, "discount": { "type": "valor" | "percentual", "value": 10, "reason": "..." }, "payments": [{ "method": "pix", "amountCents": 2409 }, { "method": "dinheiro", "amountCents": 2409, "receivedCents": 3000 }] }`.
  A API recalcula tudo e recusa pagamento menor que o total. Regras do cálculo: pedidos cancelados ficam fora; o
  desconto (R$ ou %, motivo obrigatório de 5 a 200 caracteres) sai do consumo; o serviço de 10 % é calculado sobre o
  consumo **já com desconto**; troco só no dinheiro. Os preços ficam copiados em cada item do pedido, então mudar o
  cardápio não muda contas antigas. Consultas: `GET /api/tables`, `GET /api/tables/:n/account`, `GET /api/accounts`
  (pagas, mais recentes primeiro) e `GET /api/accounts/:id`.
- **Paga · aguardando entrega:** a conta pode ser paga a qualquer momento, mas a mesa só volta a ficar livre quando
  todos os pedidos da conta estiverem entregues ou cancelados. Se ainda houver pedido novo, em preparo ou pronto, o
  pagamento deixa a conta em `aguardando` (já conta no caixa do dia, pelo horário do pagamento). Nesse estado a mesa
  recusa pedidos novos com `409`, não reabre e não abre outra conta (o índice único inclui `aguardando`). Quando o
  último pedido é entregue ou cancelado, a conta vira `paga` e grava `released_at` **na mesma transação** que muda o
  pedido (também na cozinha virtual), e o evento `tables.changed` avisa os aparelhos.
- **Tempo-alvo do pedido** = o maior tempo-alvo entre os itens. Verde até 80 %, amarelo de 80 % a 100 %, vermelho acima.
  O cronômetro para quando o pedido fica pronto.
- **Relatórios:** um pedido atrasou se `pronto − entrada > alvo`. O atraso conta para a estação do item mais demorado.
- **Fuso:** `America/Sao_Paulo`.

## Como a demonstração fica sempre viva (sem cron e sem servidor ligado)

A API é serverless: não existe processo ligado para "criar pedidos a cada minuto". Por isso tudo é **sob demanda**:

1. **Pedidos chegam sozinhos.** Em cada chamada, a API calcula quais pedidos *deveriam* ter chegado desde a última
   vez (intervalos de 45 a 120 s) e cria todos de uma vez. Um gerador pseudoaleatório com semente no dia e no
   horário torna tudo **determinístico**: a mesma hora sempre gera o mesmo pedido.
2. **Reset diário.** A primeira chamada de cada dia (horário de Brasília) recria o cardápio e 3 horas de histórico,
   sempre do mesmo jeito.
3. **Cozinha virtual.** Cada pedido da demo já nasce com os horários planejados de "começar", "ficar pronto" e
   "entregar" (a maioria no prazo, alguns no limite, alguns atrasados).
   A demo também **abre, fecha e paga contas**, então o caixa do dia acompanha o volume da cozinha: parte dos pedidos
   entra numa mesa já ocupada (rodada de bebida ou sobremesa); de 8 a 20 min depois da última entrega a mesa pede a
   conta (fica azul) e de 2 a 5 min depois paga, ou seja, de 10 a 25 min depois da última entrega. O pagamento varia:
   serviço de 10 % na maioria das contas, desconto raro e sempre com motivo, conta dividida em partes iguais (2 a 4
   pessoas), pagamento misto, Pix, débito, crédito e dinheiro com troco.
   **Seus pedidos são seus:** o que você lança no Salão (selo **Seu pedido** na Cozinha) só anda quando você mexe, e
   uma mesa da demo em que você lançar um pedido passa a ser sua. Para a fila não travar, depois de **15 min sem
   nenhuma mudança** a demo assume: o pedido parado ganha horários a partir de agora e a cozinha virtual leva até a
   entrega; a conta sua sem pedido pendente e parada há 15 min é fechada pela demo.
4. **Sem duplicar.** A geração roda numa transação com `SELECT … FOR UPDATE` na linha de estado da demo; várias
   instâncias ao mesmo tempo nunca criam o mesmo pedido.

## Atualização em tempo real (Socket.IO, com polling de reserva)

Quando a API roda como processo contínuo (Docker ou `npm run dev:api`), ela abre um servidor **Socket.IO** em
`/socket.io` e avisa os aparelhos conectados a cada mudança:

| Evento | Quando |
| --- | --- |
| `order.created` | pedido lançado pelo Salão |
| `order.updated` | pedido avançou ou foi cancelado |
| `orders.changed` | a demonstração criou ou avançou pedidos (um aviso por rodada) |
| `menu.updated` | item ficou esgotado ou disponível |
| `tables.changed` | conta aberta, fechando, reaberta ou paga (pelo Salão ou pela demonstração) |

- **O aviso não traz os dados, só dispara uma nova consulta.** O que aparece na tela é sempre o estado da API, então
  aviso repetido, fora de ordem ou perdido não deixa a tela errada. Avisos em sequência viram uma consulta só
  (250 ms), e uma resposta antiga que chega depois de uma mais nova é descartada.
- **Queda e volta da conexão:** o app tenta reconectar sozinho (de 1 s até 30 s entre tentativas). Enquanto isso,
  volta a consultar a API no intervalo normal e mostra **Reconectando…**; ao reconectar, consulta na hora e
  recupera o que perdeu. Em segundo plano a conexão é fechada e reaberta ao voltar.
- **Cozinha:** aviso no topo da tela (e vibração no celular) quando chega pedido novo, com ou sem tempo real.
- **Demo sem consultas:** com alguém conectado, a API faz a demo andar sozinha a cada 5 s.
- **Na Vercel** a função serverless não mantém conexões abertas: o gateway não é registrado, a conexão falha e o app
  segue só com **polling** (a cada 3–4 s; relatórios a cada 15 s; cardápio a cada 15 s), sem nenhum aviso na tela.
  Com o selo **Ao vivo** o polling continua, bem espaçado (30–60 s), como rede de segurança.

O polling pausa quando a aba não está aberta ou o app vai para segundo plano. Cozinha e Retirada mantêm a tela
acesa. Os cronômetros usam a hora do servidor (`serverNow`) para não depender do relógio do aparelho.

## Rodar local

Requisitos: Node 24 e Docker.

```bash
npm install
docker compose up -d --build      # banco (porta 5433) e API (3001)
```

- API: http://localhost:3001/api/docs. As migrações rodam sozinhas quando o container da API sobe.

**App no celular** (com o Expo Go, na mesma rede Wi-Fi):

```bash
npm run dev:mobile                # mostra um QR code no terminal
```

Por padrão o app usa a API publicada. Para usar a API do Docker, crie `apps/mobile/.env` com
`EXPO_PUBLIC_API_URL=http://<IP-do-seu-computador>:3001`.

**API sem Docker:** `npm run db:up`, copie `.env.example` para `apps/api/.env`, rode `npm run db:migrate` e
depois `npm run dev:api`.

**Testes da API:** `npm test`. Os testes unitários cobrem regras de tempo, fluxo de status, regra de cancelamento,
gerador da demo (incluindo itens esgotados), detecção de pedido novo, validação das entradas e o ticker do tempo real.
Os de integração (`*.int.spec.ts`) cobrem histórico (com o preenchimento dos pedidos antigos pela migration),
cancelamento, disponibilidade do cardápio, contas das mesas (incluindo a mesa paga aguardando a entrega), a demo
assumindo pedidos e contas parados do visitante e os eventos Socket.IO (servidor e cliente de verdade). Eles rodam contra
o Postgres do Docker (`npm run db:up`), num banco separado `kitchenflow_test` criado sozinho, um arquivo por vez; sem
o banco no ar, eles são pulados. Para outro endereço, use `TEST_DATABASE_URL`.

## Publicar

| O quê | Como |
| --- | --- |
| **API** | Projeto Vercel com raiz `apps/api` e região `gru1`. Variável `DATABASE_URL` (string *pooled* do Neon). Migrações: `npm run migration:run:prod -w @kitchenflow/api` com `DATABASE_URL` apontando para a string *direta*. `CORS_ORIGIN` é opcional (sem ela a API aceita qualquer origem — é pública, sem login e sem cookies). |
| **App web** | Projeto Vercel `kitchenflow-app` (endereço `kitchenflow-kds.vercel.app`) com raiz `apps/mobile`; o `apps/mobile/vercel.json` define o build (`expo export -p web`), a pasta `dist` e manda todo endereço para o `index.html`. Monta sozinho a cada junção na `main` que mude o app ou o `packages/shared`. |
| **App** | `cd apps/mobile && npx eas-cli update --channel production --environment production`. O Expo Go pega a versão nova pelo mesmo link/QR code (às vezes só na segunda abertura). |

- **Ordem com migration nova:** rode as migrações no Neon **antes** de juntar na `main`. A junção publica a API
  sozinha, e o código novo já consulta as colunas novas.
- **Builds pulados:** a Vercel só monta a API quando mudam `apps/api`, `packages` ou os `package*.json` da raiz
  (regra *Ignored Build Step* com `git diff`). Commit só do app aparece como "Canceled by Ignored Build Step", e isso é
  normal. Por isso o `.vercelignore` **não** pode listar `.git`: sem ela o `git diff` falha e todo deploy dá erro.
- **Testar no aparelho antes:** para mudança que só aparece no celular, publique numa branch separada
  (`npx eas-cli update --branch teste-iphone --environment production`) e abra a atualização pelo link
  `exp://u.expo.dev/<id-do-projeto>/group/<id-da-atualização>`. O link oficial não muda.

## Decisões técnicas e lições

- **NestJS 12 na Vercel precisa de ESM.** O Nest 12 só é publicado como ESM; localmente o Node 24 escondia o
  problema (`require` de ESM), mas na Vercel dava `ERR_REQUIRE_ESM`. A API usa `"type": "module"`, imports com `.js`
  e o tipo `Relation<>` do TypeORM nas relações circulares.
- **Entrada da função:** a Vercel detecta o NestJS pelo `src/main.ts`, que precisa importar `@nestjs/core` e chamar
  `app.listen` diretamente.
- **TypeORM sem globs:** entidades e migrações importadas explicitamente, porque o bundle da função não tem a árvore de
  arquivos original. Pool pequeno (2 conexões) na Vercel.
- **Expo Go em vez de build nativo:** o app só usa módulos que já vêm no Expo Go, então dá para publicar por
  EAS Update (`runtimeVersion: exposdk:58.0.0`) e qualquer pessoa abre pelo QR code, sem loja.
- **Gráficos sem biblioteca:** os relatórios usam só `View`s (colunas e barras), com toque para ver o valor e a
  opção "Ver como tabela" — nada de dependência nativa extra, então tudo continua rodando no Expo Go.
- **Socket.IO opcional:** a Vercel não mantém WebSocket, então o tempo real funciona onde a API é um processo
  contínuo e o app cai para o polling sozinho no resto. Os avisos só disparam consultas, o que mantém uma única
  fonte de verdade (a API) nos dois modos.
- **Barra de abas flutuante no iPhone:** o iOS só abre espaço para ela no primeiro `ScrollView` da tela (no Salão,
  a fileira de mesas), e o `SafeAreaView` do safe-area-context não conta a altura da barra. O botão de enviar ficava
  escondido. As abas usam `disableAutomaticContentInsets` e a moldura das telas (`components/screen.tsx`) reserva o
  espaço com o `SafeAreaView` de `react-native-screens/experimental`, que conta a barra.
- **Histórico, cancelamento e disponibilidade no banco:** o evento do histórico é gravado no mesmo comando ou
  transação que muda o pedido; `CHECK`s no Postgres recusam pedido cancelado sem motivo; a conferência de item
  esgotado trava as linhas do cardápio (`FOR SHARE`) durante a criação do pedido.
- **Versão web para o currículo:** o mesmo código do app vira site com `expo export -p web`. No endereço principal
  aparece primeiro uma apresentação (`components/web-welcome.tsx`) com o botão **Abrir o app no navegador** e o QR code
  do Expo Go; links diretos para uma aba (ex.: `/salao`) entram direto. No computador, o Cardápio e o Salão limitam a
  largura das listas e as mesas quebram em linhas, porque com mouse não dá para rolar uma fileira para o lado.
- **Nunca uma tela de "acordando o servidor":** as telas mostram o esqueleto do conteúdo enquanto carregam, e o banco
  fica na mesma região da API, então a primeira chamada depois de um tempo parado leva cerca de 2 s.
- **Dinheiro sem `Intl`:** os valores em R$ passam por `formatBRL` (em `packages/shared`), que monta "R$ 1.234,56"
  na mão: no celular, o motor JavaScript pode ignorar o formato pt-BR e mostrar "R$ 67.98".
- **Endereço errado:** `/cozinha` leva para a Cozinha, e qualquer outro endereço que não existe mostra uma página
  "Página não encontrada" no tema do app, com um botão de volta para a Cozinha (`app/+not-found.tsx`).

## Próximos passos

- **Pronto por estação:** hoje o pedido inteiro fica pronto de uma vez. A ideia é cada estação marcar a sua parte
  (por exemplo, o bar entrega as bebidas antes da chapa terminar), com a Retirada mostrando o que já pode ir para a
  mesa. Ainda não implementado.

## Licença

Projeto de portfólio. Os dados (restaurante, pratos e pedidos) são fictícios.
