'use client';

import { STATION_LABELS } from '@kitchenflow/shared';
import { BarList, ColumnChart } from '@/components/charts';
import { Skeleton } from '@/components/Skeleton';
import { api } from '@/lib/api';
import { usePolling } from '@/lib/use-polling';

const fmtMin = (v: number | null) => (v === null ? '–' : `${v.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} min`);
const timeSP = (iso: string) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });

export function Reports() {
  const { data: r, error } = usePolling(api.reports, 15_000);

  return (
    <main className="mx-auto max-w-6xl px-6 py-10">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Relatórios do dia</h1>
          <p className="mt-1 text-stone-400">
            {r ? (
              <>
                Dados desde {timeSP(r.since)} (horário de Brasília) · atualiza a cada 15 s
              </>
            ) : (
              <span className="inline-block h-5 w-72 animate-pulse rounded bg-stone-800 align-middle" />
            )}
          </p>
        </div>
      </div>

      {error ? (
        <p role="status" className="mb-6 rounded-lg border border-red-900 bg-red-950/60 px-4 py-2 text-red-200">
          {error} Tentando de novo…
        </p>
      ) : null}

      {/* Indicadores */}
      <section aria-label="Indicadores" className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Kpi label="Pedidos" value={r ? String(r.totals.orders) : null} hint={r ? `${r.totals.active} na cozinha agora` : ''} />
        <Kpi
          label="No prazo"
          value={r ? `${r.totals.onTimeRate.toLocaleString('pt-BR')}%` : null}
          hint={r ? `${r.totals.late} de ${r.totals.finished} prontos atrasaram` : ''}
          status={r ? (r.totals.onTimeRate >= 85 ? 'bom' : r.totals.onTimeRate >= 70 ? 'atencao' : 'ruim') : undefined}
        />
        <Kpi label="Tempo médio total" value={r ? fmtMin(r.avgTotalMinutes) : null} hint="da entrada até ficar pronto" />
        <Kpi label="Tempo médio de preparo" value={r ? fmtMin(r.avgCookMinutes) : null} hint="do início do preparo até pronto" />
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Panel title="Pedidos por hora" subtitle="Quantos pedidos entraram em cada hora">
          {r ? (
            <ColumnChart
              valueLabel="Pedidos"
              data={r.ordersPerHour.map((h) => ({
                key: h.hour,
                label: `${h.hour.slice(11, 13)}h`,
                value: h.orders,
                display: `${h.orders} pedidos`,
              }))}
            />
          ) : (
            <Skeleton className="h-60" />
          )}
        </Panel>

        <Panel
          title="Atrasos por estação"
          subtitle="% de pedidos atrasados. O atraso conta para a estação do item mais demorado do pedido.">
          {r ? (
            <BarList
              valueLabel="Atrasados"
              max={100}
              data={r.delaysByStation.map((s) => ({
                key: s.station,
                label: STATION_LABELS[s.station],
                value: s.lateRate,
                display: `${s.lateRate.toLocaleString('pt-BR')}%`,
                detail: `${s.late} de ${s.finished}`,
              }))}
            />
          ) : (
            <Skeleton className="h-60" />
          )}
        </Panel>

        <Panel title="Pratos mais pedidos" subtitle="Unidades vendidas hoje" className="lg:col-span-2">
          {r ? (
            <div className="grid gap-x-10 gap-y-2.5 md:grid-cols-2">
              {[r.topItems.slice(0, 5), r.topItems.slice(5, 10)].map((part, col) => (
                <BarList
                  key={col}
                  valueLabel="Unidades"
                  max={r.topItems[0]?.quantity ?? 1}
                  data={part.map((t, i) => ({
                    key: t.menuItemId,
                    label: `${col * 5 + i + 1}. ${t.name}`,
                    value: t.quantity,
                    display: `${t.quantity}`,
                    detail: STATION_LABELS[t.station],
                  }))}
                />
              ))}
            </div>
          ) : (
            <Skeleton className="h-60" />
          )}
        </Panel>
      </div>
    </main>
  );
}

const STATUS = {
  bom: { text: 'Bom', cls: 'bg-emerald-950 text-emerald-300', icon: '✓' },
  atencao: { text: 'Atenção', cls: 'bg-amber-950 text-amber-300', icon: '!' },
  ruim: { text: 'Crítico', cls: 'bg-red-950 text-red-300', icon: '✕' },
} as const;

function Kpi({ label, value, hint, status }: { label: string; value: string | null; hint: string; status?: keyof typeof STATUS }) {
  return (
    <div className="rounded-2xl border border-stone-800 bg-stone-900 p-5">
      <div className="flex items-center justify-between">
        <p className="text-sm text-stone-400">{label}</p>
        {status ? (
          <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS[status].cls}`}>
            {STATUS[status].icon} {STATUS[status].text}
          </span>
        ) : null}
      </div>
      {value === null ? <Skeleton className="mt-2 h-9 w-24" /> : <p className="mt-1 text-3xl font-bold tabular-nums">{value}</p>}
      <p className="mt-1 text-xs text-stone-500">{hint}</p>
    </div>
  );
}

function Panel({ title, subtitle, children, className = '' }: { title: string; subtitle: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={`rounded-2xl border border-stone-800 bg-stone-900 p-6 ${className}`}>
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="mb-5 text-sm text-stone-400">{subtitle}</p>
      {children}
    </section>
  );
}
