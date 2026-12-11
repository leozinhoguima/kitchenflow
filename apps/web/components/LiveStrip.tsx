'use client';

import { api } from '@/lib/api';
import { usePolling } from '@/lib/use-polling';

/** Números ao vivo da cozinha da demo (também "aquece" a API antes de o visitante abrir o app). */
export function LiveStrip() {
  const { data: r } = usePolling(api.reports, 10_000);
  const items = r
    ? [
        { label: 'pedidos na cozinha agora', value: r.totals.active },
        { label: 'pedidos hoje', value: r.totals.orders },
        { label: 'no prazo', value: `${r.totals.onTimeRate.toLocaleString('pt-BR')}%` },
        { label: 'tempo médio até ficar pronto', value: r.avgTotalMinutes === null ? '–' : `${r.avgTotalMinutes.toLocaleString('pt-BR')} min` },
      ]
    : null;
  return (
    <div className="mt-10 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-stone-800 bg-stone-800 md:grid-cols-4">
      {(items ?? [0, 1, 2, 3].map(() => null)).map((it, i) => (
        <div key={i} className="bg-stone-900 px-5 py-4">
          {it ? (
            <>
              <p className="text-2xl font-bold tabular-nums">{it.value}</p>
              <p className="text-xs text-stone-400">{it.label}</p>
            </>
          ) : (
            <>
              <div className="mb-1.5 h-7 w-16 animate-pulse rounded bg-stone-800" />
              <div className="h-3 w-28 animate-pulse rounded bg-stone-800" />
            </>
          )}
        </div>
      ))}
      <p className="col-span-full flex items-center gap-2 bg-stone-900 px-5 py-2 text-xs text-stone-500">
        <span aria-hidden className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" /> ao vivo, direto da API na Vercel
      </p>
    </div>
  );
}
