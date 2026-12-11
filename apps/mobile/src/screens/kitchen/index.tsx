import { ORDER_STATUS_LABELS, type OrderDto, type OrderStatus, type Station } from '@kitchenflow/shared';
import { useKeepAwake } from 'expo-keep-awake';
import { useCallback, useMemo, useState } from 'react';
import { Alert, FlatList, ScrollView, Text, View } from 'react-native';
import { Chip } from '@/components/chip';
import { ErrorBar } from '@/components/error-bar';
import { Screen } from '@/components/screen';
import { CardSkeleton } from '@/components/skeleton';
import { StationFilter } from '@/components/station-filter';
import { useLayout } from '@/hooks/use-layout';
import { useNow } from '@/hooks/use-now';
import { usePolling } from '@/hooks/use-polling';
import { api } from '@/lib/api';
import { OrderCard } from './order-card';

const COLUMNS: OrderStatus[] = ['novo', 'preparando', 'pronto'];
const POLL_MS = 4000;

const EMPTY_TEXT: Record<OrderStatus, string> = {
  novo: 'Nenhum pedido novo. Eles chegam sozinhos a cada minuto ou pelo Salão.',
  preparando: 'Nada em preparo agora.',
  pronto: 'Nenhum pedido esperando o garçom.',
  entregue: '',
};

export function KitchenScreen() {
  useKeepAwake(); // a tela da cozinha não apaga sozinha
  const { isWide } = useLayout();
  const now = useNow();
  const [station, setStation] = useState<Station | null>(null);
  const [tab, setTab] = useState<OrderStatus>('novo');
  /** Mudanças feitas aqui que ainda não voltaram da API (a tela responde na hora). */
  const [pending, setPending] = useState<Record<string, OrderStatus>>({});

  const { data, error, loading, refresh } = usePolling(() => api.orders({ station }), POLL_MS, station ?? 'todas');

  const columns = useMemo(() => {
    const groups: Record<OrderStatus, OrderDto[]> = { novo: [], preparando: [], pronto: [], entregue: [] };
    for (const o of data?.orders ?? []) {
      const status = pending[o.id] ?? o.status;
      if (status === 'entregue') continue;
      groups[status].push(status === o.status ? o : { ...o, status, readyAt: status === 'pronto' ? now.toISOString() : o.readyAt });
    }
    groups.pronto.sort((a, b) => (a.readyAt ?? '').localeCompare(b.readyAt ?? ''));
    return groups;
    // `now` fica de fora de propósito: só serve de horário provisório na mudança otimista.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, pending]);

  const advance = useCallback(
    async (order: OrderDto, next: OrderStatus) => {
      setPending((p) => ({ ...p, [order.id]: next }));
      try {
        await api.updateStatus(order.id, next);
        await refresh();
      } catch (e) {
        Alert.alert('Não foi possível atualizar', e instanceof Error ? e.message : String(e));
        await refresh();
      } finally {
        setPending((p) => {
          const { [order.id]: _, ...rest } = p;
          return rest;
        });
      }
    },
    [refresh],
  );

  const renderCard = (o: OrderDto) => (
    <OrderCard key={o.id} order={o} now={now} station={station} busy={pending[o.id] !== undefined} onAdvance={advance} />
  );

  const total = COLUMNS.reduce((n, s) => n + columns[s].length, 0);
  const late = COLUMNS.slice(0, 2).reduce(
    (n, s) => n + columns[s].filter((o) => (now.getTime() - Date.parse(o.createdAt)) / 60000 > o.targetMinutes).length,
    0,
  );

  return (
    <Screen
      title="Cozinha"
      subtitle={loading ? ' ' : `${total} pedidos na fila${late ? ` · ${late} atrasado${late > 1 ? 's' : ''}` : ''}`}>
      <StationFilter value={station} onChange={setStation} />
      <ErrorBar message={error} />

      {isWide ? (
        // Tablet: as três colunas lado a lado
        <View className="flex-1 flex-row px-2">
          {COLUMNS.map((status) => (
            <View key={status} className="flex-1 px-2">
              <ColumnHeader status={status} count={columns[status].length} />
              <ScrollView className="flex-1" contentContainerClassName="pb-6" showsVerticalScrollIndicator={false}>
                {loading ? <Placeholder /> : columns[status].length ? columns[status].map(renderCard) : <Empty status={status} />}
              </ScrollView>
            </View>
          ))}
        </View>
      ) : (
        // Celular: uma coluna por vez, escolhida nas abas
        <View className="flex-1">
          <View className="flex-row px-4 pb-2">
            {COLUMNS.map((status) => (
              <Chip
                key={status}
                label={ORDER_STATUS_LABELS[status]}
                count={loading ? undefined : columns[status].length}
                active={tab === status}
                onPress={() => setTab(status)}
              />
            ))}
          </View>
          {loading ? (
            <View className="px-4">
              <Placeholder />
            </View>
          ) : (
            <FlatList
              data={columns[tab]}
              keyExtractor={(o) => o.id}
              renderItem={({ item }) => renderCard(item)}
              extraData={now}
              contentContainerClassName="px-4 pb-6"
              ListEmptyComponent={<Empty status={tab} />}
            />
          )}
        </View>
      )}
    </Screen>
  );
}

const COLUMN_DOT: Record<OrderStatus, string> = { novo: 'bg-sky-500', preparando: 'bg-amber-500', pronto: 'bg-ok', entregue: '' };

function ColumnHeader({ status, count }: { status: OrderStatus; count: number }) {
  return (
    <View className="mb-2 flex-row items-center rounded-xl bg-stone-900 px-3 py-2">
      <View className={`mr-2 h-2.5 w-2.5 rounded-full ${COLUMN_DOT[status]}`} />
      <Text className="flex-1 text-base font-bold text-stone-100">{ORDER_STATUS_LABELS[status]}</Text>
      <Text className="text-base font-bold text-stone-400">{count}</Text>
    </View>
  );
}

function Placeholder() {
  return (
    <>
      <CardSkeleton />
      <CardSkeleton />
    </>
  );
}

function Empty({ status }: { status: OrderStatus }) {
  return (
    <View className="items-center rounded-2xl border border-dashed border-stone-800 px-4 py-8">
      <Text className="text-center text-sm text-stone-500">{EMPTY_TEXT[status]}</Text>
    </View>
  );
}
