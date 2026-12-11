# KitchenFlow

**Painel de cozinha (KDS) para restaurantes, no celular e no tablet.** Projeto de portfólio com dados fictícios.

Os pedidos entram numa fila; a cozinha marca **preparando** e **pronto**; cada pedido mostra um cronômetro que fica
**amarelo** perto do tempo-alvo e **vermelho** quando atrasa. A demonstração está sempre movimentada e não tem login.

| Cozinha no tablet | Salão no celular |
| --- | --- |
| ![Cozinha no tablet: três colunas com pedidos e cronômetros coloridos](apps/web/public/screens/cozinha-tablet.png) | ![Salão no celular: escolha da mesa e itens do cardápio](apps/web/public/screens/salao-celular.png) |

## Links

- **App no celular (Expo Go):** instale o Expo Go e abra
  `exp://u.expo.dev/a29de6d8-09e3-447c-9c74-f0bbaa0b9faf?channel-name=production&runtime-version=exposdk:58.0.0`
  (o QR code está na página do projeto).
- **API + Swagger:** https://kitchenflow-api.vercel.app/api/docs
- **Site de apresentação** (`apps/web`): roda local com `npm run dev:web`; ver [Publicar](#publicar).

## O que tem

| Parte | Onde | O quê |
| --- | --- | --- |
| **App** | `apps/mobile` | Expo + Expo Router + NativeWind. Abas **Cozinha** (3 colunas no tablet, filtro por estação), **Salão** (lança pedidos por mesa, com observações) e **Cardápio**. |
| **Site** | `apps/web` | Next.js + Tailwind. Página do projeto com QR code e o app rodando numa moldura de celular, **painel de retirada** estilo TV (`/retirada`) e **relatórios** (`/relatorios`). |
| **API** | `apps/api` | NestJS + TypeORM + PostgreSQL, documentada com Swagger. Roda como função na Vercel (região `gru1`, São Paulo). |
| **Compartilhado** | `packages/shared` | Tipos, rótulos e as regras de tempo usadas pela API, pelo app e pelo site. |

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

As telas atualizam por **polling** (a cada 3–4 s), que pausa quando a tela não está visível. Os cronômetros usam a
hora do servidor (`serverNow`) para não depender do relógio do aparelho.

## Rodar local

Requisitos: Node 24 e Docker.

```bash
npm install
docker compose up -d --build      # banco (porta 5433), API (3001) e site (3000)
```

- Site: http://localhost:3000 · API: http://localhost:3001/api/docs
- As migrações rodam sozinhas quando o container da API sobe.

**App no celular** (com o Expo Go, na mesma rede Wi-Fi):

```bash
npm run dev:mobile                # mostra um QR code no terminal
```

Por padrão o app usa a API publicada. Para usar a API do Docker, crie `apps/mobile/.env` com
`EXPO_PUBLIC_API_URL=http://<IP-do-seu-computador>:3001`.

**Sem Docker para a API/site:** `npm run db:up`, copie `.env.example` para `apps/api/.env`, rode
`npm run db:migrate` e depois `npm run dev:api` e `npm run dev:web`.

**Testes da API:** `npm test -w @kitchenflow/api` (regras de tempo, fluxo de status, gerador da demo).

## Publicar

| O quê | Como |
| --- | --- |
| **API** | Projeto Vercel com raiz `apps/api` e região `gru1`. Variável `DATABASE_URL` (string *pooled* do Neon). Migrações: `npm run migration:run:prod -w @kitchenflow/api` com `DATABASE_URL` apontando para a string *direta*. `CORS_ORIGIN` é opcional (sem ela a API aceita qualquer site — é pública, sem login e sem cookies). |
| **App** | `cd apps/mobile && npx eas-cli update --channel production --environment production`. O Expo Go pega a versão nova pelo mesmo link/QR code. |
| **Versão web do app (moldura no site)** | `npm run export:site -w @kitchenflow/mobile` gera `apps/web/public/app`. |
| **Site** | Projeto Vercel com raiz `apps/web` e `NEXT_PUBLIC_API_URL=https://kitchenflow-api.vercel.app`. As páginas são estáticas (CDN); os dados ao vivo chegam depois, com o formato da tela já desenhado. |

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
- **Uma só versão do React** no monorepo (`overrides` na raiz), para o app e o site não carregarem cópias diferentes.
- **Nunca uma tela de "acordando o servidor":** as telas mostram o esqueleto do conteúdo enquanto carregam, e o banco
  fica na mesma região da API, então a primeira chamada depois de um tempo parado leva cerca de 2 s.

## Licença

Projeto de portfólio. Os dados (restaurante, pratos e pedidos) são fictícios.
