# KitchenFlow · app (Expo)

App principal do KitchenFlow: abas **Cozinha**, **Salão** e **Cardápio**, para celular e tablet.
Veja o [README do projeto](../../README.md) para a visão geral.

```bash
npm run dev:mobile                 # na raiz do monorepo: abre o Expo (QR code para o Expo Go)
npm run typecheck && npm run lint  # aqui em apps/mobile
npm run export:site                # versão web do app para apps/web/public/app
```

- Estrutura: rotas em `src/app`, telas em `src/screens`, componentes em `src/components`, chamadas à API em `src/lib/api.ts`.
- API: `EXPO_PUBLIC_API_URL` (ver `.env.example`); sem ela, usa a API publicada na Vercel.
- Publicação: EAS Update no canal `production` (`runtimeVersion: exposdk:58.0.0`, para abrir no Expo Go).
