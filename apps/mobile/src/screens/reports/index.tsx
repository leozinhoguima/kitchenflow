import { PAYMENT_METHOD_LABELS, REALTIME_EVENTS, STATION_LABELS } from '@kitchenflow/shared';
import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { AccountDetailSheet } from '@/components/account-detail-sheet';
import { BarList, ColumnChart } from '@/components/charts';
import { ErrorBar } from '@/components/error-bar';
import { Screen } from '@/components/screen';
import { Skeleton } from '@/components/skeleton';
import { useLayout } from '@/hooks/use-layout';
import { useLiveData } from '@/hooks/use-live-data';
import { api } from '@/lib/api';
import { formatClock, formatPrice } from '@/lib/format';

const fmtMin = (v: number | null) => (v === null ? '–' : `${v.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} min`);

const REPORT_EVENTS = [
  REALTIME_EVENTS.orderCreated,
  REALTIME_EVENTS.orderUpdated,
  REALTIME_EVENTS.ordersChanged,
  REALTIME_EVENTS.tablesChanged,
];

const STATUS = {
  bom: { text: 'Bom', box: 'bg-ok-soft', color: 'text-green-300', icon: '✓' },
  atencao: { text: 'Atenção', box: 'bg-warn-soft', color: 'text-yellow-200', icon: '!' },
  ruim: { text: 'Crítico', box: 'bg-late-soft', color: 'text-red-300', icon: '✕' },
} as const;

export function ReportsScreen() {
  const { isWide } = useLayout();
  const { data: r, error, realtime } = useLiveData(api.reports, {
    events: REPORT_EVENTS,
    pollMs: 15_000,
    livePollMs: 60_000,
  });
  const closed = useLiveData(api.accounts, { events: [REALTIME_EVENTS.tablesChanged], pollMs: 15_000, livePollMs: 60_000 });
  const [detail, setDetail] = useState<string | null>(null);
  const b = r?.billing;

  const onTimeStatus = r ? (r.totals.onTimeRate >= 85 ? 'bom' : r.totals.onTimeRate >= 70 ? 'atencao' : 'ruim') : undefined;
  const half = isWide ? 'w-1/2' : 'w-full';

  return (
    <Screen title="Relatórios do dia" subtitle={r ? `Desde ${formatClock(r.since)} (Brasília) · ${realtime === 'live' ? 'atualiza a cada pedido' : 'atualiza a cada 15 s'}` : ' '}>
      <ErrorBar message={error ?? closed.error} />
      <ScrollView contentContainerClassName="px-2.5 pb-10">
        {/* Caixa do dia: só contas pagas */}
        <Text className="px-1.5 pb-1 pt-2 text-xs font-bold uppercase tracking-wider text-stone-400">Caixa do dia</Text>
        <View className="flex-row flex-wrap">
          <Kpi wide={isWide} label="Faturamento" value={b ? formatPrice(b.revenueCents) : null} hint={b ? `${b.accounts} ${b.accounts === 1 ? 'conta paga' : 'contas pagas'}` : ''} />
          <Kpi wide={isWide} label="Ticket médio" value={b ? (b.avgTicketCents === null ? '–' : formatPrice(b.avgTicketCents)) : null} hint="por conta" />
          <Kpi wide={isWide} label="Serviço" value={b ? formatPrice(b.serviceCents) : null} hint="taxa de 10% cobrada" />
          <Kpi
            wide={isWide}
            label="Descontos"
            value={b ? formatPrice(b.discountCents) : null}
            hint={b ? `em ${b.discountedAccounts} ${b.discountedAccounts === 1 ? 'conta' : 'contas'}` : ''}
          />
        </View>
        <View className="flex-row flex-wrap">
          <View className={`${half} p-1.5`}>
            <Panel title="Por forma de pagamento" subtitle="Quanto entrou em cada forma (o troco já descontado)">
              {b ? (
                <BarList
                  valueLabel="Valor"
                  data={b.byMethod.map((m) => ({
                    key: m.method,
                    label: PAYMENT_METHOD_LABELS[m.method],
                    value: m.amountCents,
                    display: formatPrice(m.amountCents),
                    detail: `${m.payments} ${m.payments === 1 ? 'pagamento' : 'pagamentos'}`,
                  }))}
                />
              ) : (
                <Skeleton className="h-40" />
              )}
            </Panel>
          </View>
          <View className={`${half} p-1.5`}>
            <Panel title="Contas fechadas" subtitle="As mais recentes primeiro. Toque para ver os detalhes.">
              {closed.data ? (
                closed.data.accounts.length === 0 ? (
                  <Text className="text-sm text-stone-500">Nenhuma conta fechada hoje.</Text>
                ) : (
                  <View>
                    {closed.data.accounts.slice(0, 15).map((a) => (
                      <Pressable
                        key={a.id}
                        onPress={() => setDetail(a.id)}
                        accessibilityRole="button"
                        accessibilityLabel={`Conta da mesa ${a.tableNumber}, ${formatPrice(a.totalCents)}`}
                        className="flex-row items-center border-b border-stone-800 py-2.5 active:opacity-60">
                        <Text className="w-16 text-sm font-semibold text-stone-100">Mesa {a.tableNumber}</Text>
                        <Text className="w-12 text-xs tabular-nums text-stone-400">{formatClock(a.closedAt)}</Text>
                        <Text className="flex-1 text-xs text-stone-400" numberOfLines={1}>
                          {a.methods.map((m) => PAYMENT_METHOD_LABELS[m]).join(' + ')}
                          {a.discountCents > 0 ? ' · desconto' : ''}
                        </Text>
                        <Text className="text-sm font-semibold tabular-nums text-stone-50">{formatPrice(a.totalCents)}</Text>
                        <Text className="ml-2 text-stone-500">›</Text>
                      </Pressable>
                    ))}
                  </View>
                )
              ) : (
                <Skeleton className="h-40" />
              )}
            </Panel>
          </View>
        </View>

        <Text className="px-1.5 pb-1 pt-4 text-xs font-bold uppercase tracking-wider text-stone-400">Cozinha</Text>
        {/* Indicadores */}
        <View className="flex-row flex-wrap">
          <Kpi wide={isWide} label="Pedidos" value={r ? String(r.totals.orders) : null} hint={r ? `${r.totals.active} na cozinha agora${r.totals.cancelled ? ` · ${r.totals.cancelled} cancelado${r.totals.cancelled > 1 ? 's' : ''}` : ''}` : ''} />
          <Kpi
            wide={isWide}
            label="No prazo"
            value={r ? `${r.totals.onTimeRate.toLocaleString('pt-BR')}%` : null}
            hint={r ? `${r.totals.late} de ${r.totals.finished} atrasaram` : ''}
            status={onTimeStatus}
          />
          <Kpi wide={isWide} label="Tempo médio total" value={r ? fmtMin(r.avgTotalMinutes) : null} hint="entrada até pronto" />
          <Kpi wide={isWide} label="Tempo de preparo" value={r ? fmtMin(r.avgCookMinutes) : null} hint="início até pronto" />
        </View>

        <View className="flex-row flex-wrap">
          <View className={`${half} p-1.5`}>
            <Panel title="Pedidos por hora" subtitle="Quantos pedidos entraram em cada hora">
              {r ? (
                <ColumnChart
                  valueLabel="Pedidos"
                  data={r.ordersPerHour.map((h) => ({ key: h.hour, label: `${h.hour.slice(11, 13)}h`, value: h.orders, display: `${h.orders} pedidos` }))}
                />
              ) : (
                <Skeleton className="h-52" />
              )}
            </Panel>
          </View>
          <View className={`${half} p-1.5`}>
            <Panel title="Atrasos por estação" subtitle="% de pedidos atrasados. Conta para a estação do item mais demorado.">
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
                <Skeleton className="h-52" />
              )}
            </Panel>
          </View>
          <View className="w-full p-1.5">
            <Panel title="Pratos mais pedidos" subtitle="Unidades vendidas hoje">
              {r ? (
                <BarList
                  valueLabel="Unidades"
                  data={r.topItems.slice(0, 10).map((t, i) => ({
                    key: t.menuItemId,
                    label: `${i + 1}. ${t.name}`,
                    value: t.quantity,
                    display: String(t.quantity),
                    detail: STATION_LABELS[t.station],
                  }))}
                />
              ) : (
                <Skeleton className="h-72" />
              )}
            </Panel>
          </View>
        </View>
      </ScrollView>
      <AccountDetailSheet accountId={detail} onClose={() => setDetail(null)} />
    </Screen>
  );
}

function Kpi({ label, value, hint, status, wide }: { label: string; value: string | null; hint: string; status?: keyof typeof STATUS; wide: boolean }) {
  const s = status ? STATUS[status] : null;
  return (
    <View className={`${wide ? 'w-1/4' : 'w-1/2'} p-1.5`}>
      <View className="flex-1 rounded-2xl border border-stone-800 bg-stone-900 p-4">
        <View className="flex-row items-center justify-between">
          <Text className="flex-1 text-sm text-stone-400" numberOfLines={1}>
            {label}
          </Text>
          {s ? (
            <View className={`rounded-full px-2 py-0.5 ${s.box}`}>
              <Text className={`text-xs font-semibold ${s.color}`}>
                {s.icon} {s.text}
              </Text>
            </View>
          ) : null}
        </View>
        {value === null ? <Skeleton className="mt-2 h-8 w-20" /> : (
          // No celular o cartão é estreito: valores em reais (ex.: R$ 14.425,64) não podem quebrar linha.
          <Text className={`mt-1 font-bold tabular-nums text-stone-50 ${wide ? 'text-2xl' : 'text-xl'}`} numberOfLines={1}>
            {value}
          </Text>
        )}
        <Text className="mt-1 text-xs text-stone-500" numberOfLines={2}>
          {hint}
        </Text>
      </View>
    </View>
  );
}

function Panel({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <View className="rounded-2xl border border-stone-800 bg-stone-900 p-4">
      <Text className="text-lg font-semibold text-stone-50">{title}</Text>
      <Text className="mb-4 text-sm text-stone-400">{subtitle}</Text>
      {children}
    </View>
  );
}
