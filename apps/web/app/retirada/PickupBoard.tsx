'use client';

import type { OrderDto } from '@kitchenflow/shared';
import Link from 'next/link';
import { Skeleton } from '@/components/Skeleton';
import { api, serverNow } from '@/lib/api';
import { usePolling, useTick } from '@/lib/use-polling';

const POLL_MS = 3000;
/** Acima disso o pedido "esfria" no balcão: chama atenção. */
const WAIT_WARN_S = 4 * 60;
const WAIT_LATE_S = 8 * 60;

function waitedSeconds(o: OrderDto, now: Date) {
  return Math.max(0, Math.floor((now.getTime() - Date.parse(o.readyAt ?? o.createdAt)) / 1000));
}

function formatWait(s: number) {
  if (s < 60) return 'agora';
  const m = Math.floor(s / 60);
  return `há ${m} min`;
}

const clock = (d: Date) =>
  d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: 'America/Sao_Paulo' });

export function PickupBoard() {
  useTick(1000);
  const now = serverNow();
  const { data, error } = usePolling(api.active, POLL_MS);
  // Sem dados ainda (mesmo com erro): mostra o formato da tela, nunca "nenhum pedido".
  const loading = data === null;

  const orders = data?.orders ?? [];
  const ready = orders
    .filter((o) => o.status === 'pronto')
    .sort((a, b) => (a.readyAt ?? '').localeCompare(b.readyAt ?? ''));
  const cooking = orders
    .filter((o) => o.status === 'preparando' || o.status === 'novo')
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  return (
    <main className="flex min-h-[calc(100vh-32px)] flex-col bg-stone-950 p-6 lg:p-10">
      <header className="mb-8 flex items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-amber-400">Balcão de retirada</p>
          <h1 className="text-4xl font-black tracking-tight lg:text-6xl">Prontos para servir</h1>
        </div>
        <div className="text-right">
          <p className="font-mono text-4xl font-bold tabular-nums lg:text-6xl" suppressHydrationWarning>
            {clock(now)}
          </p>
          <Link href="/" className="text-sm text-stone-500 hover:text-amber-400">
            ← voltar ao site
          </Link>
        </div>
      </header>

      {error ? (
        <p role="status" className="mb-4 rounded-lg border border-red-900 bg-red-950/60 px-4 py-2 text-red-200">
          {error} Tentando de novo…
        </p>
      ) : null}

      <div className="grid flex-1 gap-8 lg:grid-cols-[1fr_320px]">
        <section aria-label="Pedidos prontos" aria-live="polite">
          {loading ? (
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-56" />
              ))}
            </div>
          ) : ready.length === 0 ? (
            <div className="grid h-full min-h-64 place-items-center rounded-3xl border-2 border-dashed border-stone-800">
              <p className="text-2xl text-stone-500">Nenhum pedido aguardando retirada</p>
            </div>
          ) : (
            <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {ready.map((o) => {
                const waited = waitedSeconds(o, now);
                const tone =
                  waited >= WAIT_LATE_S
                    ? 'border-red-500 bg-red-950/40'
                    : waited >= WAIT_WARN_S
                      ? 'border-amber-400 bg-amber-950/30'
                      : 'border-emerald-500 bg-emerald-950/30';
                const fresh = waited < 20;
                const units = o.items.reduce((n, i) => n + i.quantity, 0);
                return (
                  <li key={o.id} className={`rounded-3xl border-4 p-6 transition ${tone} ${fresh ? 'animate-pulse' : ''}`}>
                    <div className="flex items-baseline justify-between">
                      <span className="text-2xl font-semibold text-stone-300">Mesa</span>
                      <span className="text-lg text-stone-400">#{o.number}</span>
                    </div>
                    <p className="text-8xl font-black leading-none tabular-nums">{o.tableNumber}</p>
                    <p className="mt-4 truncate text-lg text-stone-300" title={o.items.map((i) => `${i.quantity}× ${i.name}`).join(', ')}>
                      {units} {units === 1 ? 'item' : 'itens'} · {o.items.map((i) => i.name).join(', ')}
                    </p>
                    <p className="mt-2 text-xl font-bold" suppressHydrationWarning>
                      {waited >= WAIT_LATE_S ? '⚠ ' : ''}
                      Pronto {formatWait(waited)}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <aside aria-label="Pedidos em preparo" className="rounded-3xl bg-stone-900 p-6">
          <h2 className="mb-4 text-xl font-bold text-stone-300">Em preparo</h2>
          {loading ? (
            <div className="space-y-3">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-10" />
              ))}
            </div>
          ) : cooking.length === 0 ? (
            <p className="text-stone-500">Nada no fogo agora.</p>
          ) : (
            <ul className="space-y-2">
              {cooking.slice(0, 12).map((o) => (
                <li key={o.id} className="flex items-center justify-between rounded-xl bg-stone-800/70 px-4 py-2.5">
                  <span className="text-2xl font-bold tabular-nums">Mesa {o.tableNumber}</span>
                  <span className="text-sm text-stone-400">
                    #{o.number} · {o.status === 'novo' ? 'na fila' : 'no fogo'}
                  </span>
                </li>
              ))}
              {cooking.length > 12 ? <li className="text-sm text-stone-500">+ {cooking.length - 12} pedidos</li> : null}
            </ul>
          )}
        </aside>
      </div>
    </main>
  );
}
