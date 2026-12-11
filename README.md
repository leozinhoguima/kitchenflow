# KitchenFlow

**App de painel de cozinha (KDS) para restaurantes, no celular e no tablet.** Projeto de portfólio com dados fictícios.

Os pedidos entram numa fila; a cozinha marca **preparando** e **pronto**; cada pedido mostra um cronômetro que fica
**amarelo** perto do tempo-alvo e **vermelho** quando atrasa. A demonstração está sempre movimentada e não tem login.

| Cozinha no tablet | Retirada no tablet |
| --- | --- |
| ![Cozinha no tablet: três colunas com pedidos e cronômetros coloridos](docs/screens/cozinha-tablet.png) | ![Retirada no tablet: pedidos prontos com o número da mesa em destaque](docs/screens/retirada-tablet.png) |

| Salão no celular | Relatórios no celular |
| --- | --- |
| ![Salão no celular: escolha da mesa e itens do cardápio](docs/screens/salao-celular.png) | ![Relatórios no celular: indicadores e pedidos por hora](docs/screens/relatorios-celular.png) |

## Experimente

1. Instale o **Expo Go** (grátis) na [App Store](https://apps.apple.com/app/expo-go/id982107779) ou no
   [Google Play](https://play.google.com/store/apps/details?id=host.exp.exponent).
2. Abra este link no celular (ou gere um QR code com ele):
   `exp://u.expo.dev/a29de6d8-09e3-447c-9c74-f0bbaa0b9faf?channel-name=production&runtime-version=exposdk:58.0.0`
3. O app abre na Cozinha. Lance um pedido no Salão e veja ele chegar. No tablet, deite a tela.

API pública + Swagger: https://kitchenflow-api.vercel.app/api/docs

## O que tem

| Parte | Onde | O quê |
| --- | --- | --- |
| **App** | `apps/mobile` | Expo + Expo Router + NativeWind. Cinco abas: **Cozinha** (3 colunas no tablet, filtro por estação), **Salão** (lança pedidos por mesa, com observações), **Retirada** (balcão para os garçons: pedidos prontos em letras grandes, ficam amarelos com 4 min e vermelhos com 8 min de espera), **Relatórios** (tempo médio, % no prazo, atrasos por estação, pratos mais pedidos e pedidos por hora) e **Cardápio**. |
| **API** | `apps/api` | NestJS + TypeORM + PostgreSQL, documentada com Swagger. Roda como função na Vercel (região `gru1`, São Paulo). |
| **Compartilhado** | `packages/shared` | Tipos, rótulos e as regras de tempo usadas pela API e pelo app. |

Monorepo com npm workspaces. Banco Neon (PostgreSQL 17) na mesma região da API.

## Regras principais

- **Fluxo do pedido:** novo → preparando → pronto → entregue. Só anda para frente; uma mudança fora de ordem
  (ou dois aparelhos ao mesmo tempo) recebe `409` — o `UPDATE` é condicional ao status atual.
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
   "entregar" (a maioria no prazo, alguns no limite, alguns atrasados). Pedidos lançados por você no Salão só andam
   quando você mexe.
4. **Sem duplicar.** A geração roda numa transação com `SELECT … FOR UPDATE` na linha de estado da demo; várias
   instâncias ao mesmo tempo nunca criam o mesmo pedido.

As telas atualizam por **polling** (a cada 3–4 s; relatórios a cada 15 s), que pausa quando a aba não está aberta
ou o app vai para segundo plano. Cozinha e Retirada mantêm a tela acesa. Os cronômetros usam a
hora do servidor (`serverNow`) para não depender do relógio do aparelho.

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

**Testes da API:** `npm test` (regras de tempo, fluxo de status, gerador da demo).

## Publicar

| O quê | Como |
| --- | --- |
| **API** | Projeto Vercel com raiz `apps/api` e região `gru1`. Variável `DATABASE_URL` (string *pooled* do Neon). Migrações: `npm run migration:run:prod -w @kitchenflow/api` com `DATABASE_URL` apontando para a string *direta*. `CORS_ORIGIN` é opcional (sem ela a API aceita qualquer origem — é pública, sem login e sem cookies). |
| **App** | `cd apps/mobile && npx eas-cli update --channel production --environment production`. O Expo Go pega a versão nova pelo mesmo link/QR code. |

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
- **Nunca uma tela de "acordando o servidor":** as telas mostram o esqueleto do conteúdo enquanto carregam, e o banco
  fica na mesma região da API, então a primeira chamada depois de um tempo parado leva cerca de 2 s.

## Licença

Projeto de portfólio. Os dados (restaurante, pratos e pedidos) são fictícios.
