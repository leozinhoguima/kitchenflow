import Image from 'next/image';
import Link from 'next/link';
import { AppQrCode } from '@/components/AppQrCode';
import { PhoneFrame } from '@/components/PhoneFrame';
import { LiveStrip } from '@/components/LiveStrip';
import { API_URL } from '@/lib/api';

const FEATURES = [
  { title: 'Cozinha', text: 'Colunas Novo → Preparando → Pronto, cronômetro em cada pedido, filtro por estação. O cartão fica amarelo perto do tempo-alvo e vermelho quando atrasa.' },
  { title: 'Salão', text: 'O garçom escolhe a mesa, monta o pedido pelo cardápio com observações por item e envia direto para a cozinha.' },
  { title: 'Cardápio', text: '24 itens fictícios em 5 estações (chapa, fritura, saladas, bebidas e sobremesas), cada um com seu tempo-alvo de preparo.' },
  { title: 'Painel de retirada', text: 'Tela estilo TV para o balcão: pedidos prontos em letras grandes, com o tempo que estão esperando o garçom.' },
  { title: 'Relatórios', text: 'Tempo médio de preparo, % no prazo, atrasos por estação, pratos mais pedidos e pedidos por hora.' },
  { title: 'Tempo real', text: 'Atualização por consulta a cada poucos segundos (polling), que pausa quando a tela não está visível.' },
];

const HOW = [
  { title: 'Pedidos chegam sozinhos', text: 'Não existe cron nem servidor ligado. A cada chamada, a API calcula quais pedidos "deveriam" ter chegado desde a última vez e cria todos de uma vez, cerca de um por minuto.' },
  { title: 'Cozinha virtual', text: 'Os pedidos da demo avançam sozinhos num ritmo planejado: a maioria no prazo, alguns no limite e alguns atrasados. Pedidos lançados por você só andam quando você move.' },
  { title: 'Reset diário', text: 'Na primeira chamada de cada dia (horário de Brasília), os dados são recriados do mesmo jeito, com 3 horas de histórico para os relatórios.' },
  { title: 'Sem duplicar', text: 'A geração usa uma trava no banco: chamadas simultâneas de várias instâncias nunca criam pedidos repetidos. Tudo é determinístico.' },
];

const STACK = [
  ['App', 'Expo (React Native) · Expo Router · NativeWind'],
  ['Site', 'Next.js · Tailwind CSS'],
  ['API', 'NestJS como Vercel Function · Swagger'],
  ['Banco', 'PostgreSQL no Neon · TypeORM com migrations'],
  ['Infra', 'Vercel e Neon em São Paulo · Docker Compose para rodar local'],
  ['Código', 'Monorepo com npm workspaces · tipos e regras compartilhados'],
];

export default function Home() {
  return (
    <main>
      {/* Hero */}
      <section className="mx-auto max-w-6xl px-6 pt-16 lg:pt-24">
        <p className="text-sm font-semibold uppercase tracking-[0.2em] text-amber-400">Projeto de portfólio</p>
        <h1 className="mt-3 max-w-3xl text-4xl font-black tracking-tight lg:text-6xl">
          Painel de cozinha para restaurantes, no celular e no tablet.
        </h1>
        <p className="mt-5 max-w-2xl text-lg text-stone-300">
          O KitchenFlow organiza a fila de pedidos da cozinha: cada pedido mostra um cronômetro e muda de cor quando se
          aproxima do tempo-alvo. A demonstração está sempre movimentada, sem login: quem abre o link já entra direto.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <a href="#celular" className="rounded-xl bg-amber-500 px-5 py-3 font-semibold text-stone-950 hover:bg-amber-400">
            Abrir o app no celular
          </a>
          <a href="#experimente" className="rounded-xl border border-stone-700 px-5 py-3 font-semibold hover:border-amber-400">
            Experimentar no navegador
          </a>
          <Link href="/retirada" className="rounded-xl border border-stone-700 px-5 py-3 font-semibold hover:border-amber-400">
            Painel de retirada
          </Link>
          <Link href="/relatorios" className="rounded-xl border border-stone-700 px-5 py-3 font-semibold hover:border-amber-400">
            Relatórios
          </Link>
        </div>
        <LiveStrip />
      </section>

      {/* Telas */}
      <section className="mx-auto mt-20 max-w-6xl px-6">
        <h2 className="text-2xl font-bold">As telas do app</h2>
        <div className="mt-6 grid items-end gap-6 lg:grid-cols-[2fr_1fr]">
          <figure>
            <Image src="/screens/cozinha-tablet.png" alt="Tela da Cozinha no tablet: três colunas com os pedidos e cronômetros coloridos" width={1600} height={1000} className="rounded-2xl border border-stone-800" priority />
            <figcaption className="mt-2 text-sm text-stone-500">Cozinha no tablet: as três colunas lado a lado.</figcaption>
          </figure>
          <figure>
            <Image src="/screens/salao-celular.png" alt="Tela do Salão no celular: escolha da mesa e itens do cardápio" width={780} height={1480} className="mx-auto max-h-[560px] w-auto rounded-2xl border border-stone-800" />
            <figcaption className="mt-2 text-sm text-stone-500">Salão no celular: o garçom lança o pedido.</figcaption>
          </figure>
        </div>
        <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <li key={f.title} className="rounded-2xl border border-stone-800 bg-stone-900 p-5">
              <h3 className="font-semibold text-amber-400">{f.title}</h3>
              <p className="mt-1 text-sm text-stone-300">{f.text}</p>
            </li>
          ))}
        </ul>
      </section>

      {/* Como abrir no celular */}
      <section id="celular" className="mx-auto mt-20 max-w-6xl scroll-mt-8 px-6">
        <div className="grid items-center gap-10 rounded-3xl border border-stone-800 bg-stone-900 p-8 md:grid-cols-[auto_1fr] lg:p-12">
          <AppQrCode />
          <div>
            <h2 className="text-2xl font-bold">Abra o app no seu celular</h2>
            <ol className="mt-4 space-y-3 text-stone-300">
              <li>
                <strong className="text-stone-100">1.</strong> Instale o <strong>Expo Go</strong> (grátis) na{' '}
                <a className="text-amber-400 underline" href="https://apps.apple.com/app/expo-go/id982107779" target="_blank" rel="noreferrer">App Store</a> ou no{' '}
                <a className="text-amber-400 underline" href="https://play.google.com/store/apps/details?id=host.exp.exponent" target="_blank" rel="noreferrer">Google Play</a>.
              </li>
              <li>
                <strong className="text-stone-100">2.</strong> No iPhone, aponte a câmera para o QR code. No Android, abra o Expo Go e toque em
                &quot;Scan QR code&quot;.
              </li>
              <li>
                <strong className="text-stone-100">3.</strong> Pronto: o app abre na Cozinha. Para ver um pedido seu chegando, vá ao Salão, escolha uma
                mesa e envie. No tablet, deite a tela para ver as três colunas.
              </li>
            </ol>
            <p className="mt-4 text-sm text-stone-500">Sem cadastro e sem login. Todos os dados são fictícios.</p>
          </div>
        </div>
      </section>

      {/* App de verdade, rodando no navegador */}
      <section id="experimente" className="mx-auto mt-20 max-w-6xl scroll-mt-8 px-6">
        <div className="grid items-center gap-10 md:grid-cols-[1fr_auto]">
          <div>
            <h2 className="text-2xl font-bold">Ou experimente aqui mesmo</h2>
            <p className="mt-3 max-w-xl text-stone-300">
              Este é o mesmo app, rodando no navegador. Toque nas abas para ir da Cozinha ao Salão e ao Cardápio. Lance um
              pedido no Salão e veja ele chegar na Cozinha, no{' '}
              <a className="text-amber-400 underline" href="/retirada">painel de retirada</a> e nos{' '}
              <a className="text-amber-400 underline" href="/relatorios">relatórios</a>.
            </p>
            <p className="mt-3 max-w-xl text-sm text-stone-500">
              No celular, o Expo Go dá a experiência nativa completa: abas do sistema e tela sempre acesa na cozinha.
            </p>
            <a href="/app" target="_blank" rel="noreferrer" className="mt-6 inline-block rounded-xl border border-stone-700 px-5 py-3 font-semibold hover:border-amber-400">
              Abrir em tela cheia ↗
            </a>
          </div>
          <PhoneFrame />
        </div>
      </section>

      {/* Como funciona */}
      <section className="mx-auto mt-20 max-w-6xl px-6">
        <h2 className="text-2xl font-bold">Como a demonstração fica sempre viva</h2>
        <p className="mt-2 max-w-3xl text-stone-400">
          A API roda como função serverless na Vercel, então não existe um servidor ligado o tempo todo para criar pedidos. A
          solução é calcular tudo &quot;sob demanda&quot;, com base no horário.
        </p>
        <ul className="mt-6 grid gap-4 sm:grid-cols-2">
          {HOW.map((h) => (
            <li key={h.title} className="rounded-2xl border border-stone-800 p-5">
              <h3 className="font-semibold">{h.title}</h3>
              <p className="mt-1 text-sm text-stone-300">{h.text}</p>
            </li>
          ))}
        </ul>
      </section>

      {/* Tecnologias */}
      <section className="mx-auto mt-20 max-w-6xl px-6">
        <h2 className="text-2xl font-bold">Tecnologias</h2>
        <dl className="mt-6 grid gap-x-10 gap-y-3 sm:grid-cols-2">
          {STACK.map(([k, v]) => (
            <div key={k} className="flex gap-4 border-b border-stone-800 pb-3">
              <dt className="w-16 shrink-0 text-sm font-semibold text-amber-400">{k}</dt>
              <dd className="text-sm text-stone-300">{v}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-6 text-sm text-stone-400">
          A documentação da API está aberta no{' '}
          <a href={`${API_URL}/api/docs`} target="_blank" rel="noreferrer" className="text-amber-400 underline">
            Swagger
          </a>
          .
        </p>
      </section>
    </main>
  );
}
