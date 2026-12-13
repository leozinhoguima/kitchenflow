import { REALTIME_EVENTS, type OrderDto } from '@kitchenflow/shared';
import { useKeepAwake } from 'expo-keep-awake';
import { useCallback, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { ErrorBar } from '@/components/error-bar';
import { Screen } from '@/components/screen';
import { Skeleton } from '@/components/skeleton';
import { useLayout } from '@/hooks/use-layout';
import { useNow } from '@/hooks/use-now';
import { useLiveData } from '@/hooks/use-live-data';
import { api } from '@/lib/api';

const POLL_MS = 3000;
const LIVE_POLL_MS = 30_000;
const ORDER_EVENTS = [REALTIME_EVENTS.orderCreated, REALTIME_EVENTS.orderUpdated, REALTIME_EVENTS.ordersChanged];
/** Acima disso o prato "esfria" no balcão: o cartão chama atenção. */
const WAIT_WARN_S = 4 * 60;
const WAIT_LATE_S = 8 * 60;

const TONES = {
  ok: { box: 'border-ok bg-ok-soft', text: 'text-green-300', label: 'Pronto' },
  warn: { box: 'border-warn bg-warn-soft', text: 'text-yellow-200', label: 'Esperando' },
  late: { box: 'border-late bg-late-soft', text: 'text-red-300', label: 'Esfriando' },
} as const;

const waitedSeconds = (o: OrderDto, now: Date) => Math.max(0, Math.floor((now.getTime() - Date.parse(o.readyAt ?? o.createdAt)) / 1000));
const formatWait = (s: number) => (s < 60 ? 'agora' : `há ${Math.floor(s / 60)} min`);
const clock = (d: Date) => d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });

/** Balcão de retirada: para deixar um tablet (ou TV) virado para os garçons. */
export function PickupScreen() {
  useKeepAwake();
  const { isWide, width } = useLayout();
  const now = useNow();
  const [delivering, setDelivering] = useState<Record<string, true>>({});
  const { data, error, refresh } = useLiveData(api.orders, { events: ORDER_EVENTS, pollMs: POLL_MS, livePollMs: LIVE_POLL_MS });
  const loading = data === null; // sem dados ainda: mostra o formato da tela, nunca "nenhum pedido"

  const orders = data?.orders ?? [];
  const ready = orders
    .filter((o) => o.status === 'pronto' && !delivering[o.id])
    .sort((a, b) => (a.readyAt ?? '').localeCompare(b.readyAt ?? ''));
  const cooking = orders
    .filter((o) => o.status === 'preparando' || o.status === 'novo')
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  const deliver = useCallback(
    async (o: OrderDto) => {
      setDelivering((d) => ({ ...d, [o.id]: true }));
      try {
        await api.updateStatus(o.id, 'entregue');
      } catch (e) {
        Alert.alert('Não foi possível atualizar', e instanceof Error ? e.message : String(e));
      } finally {
        await refresh();
        setDelivering(({ [o.id]: _, ...rest }) => rest);
      }
    },
    [refresh],
  );

  // Colunas dos cartões: 1 no celular, 2 no tablet em pé, 3 com tela bem larga.
  const cols = !isWide ? 1 : width >= 1180 ? 3 : 2;
  const cardWidth = `${100 / cols}%` as const;

  const readyCards = loading ? (
    [0, 1, 2].map((i) => (
      <View key={i} style={{ width: cardWidth }} className="p-1.5">
        <Skeleton className="h-48" />
      </View>
    ))
  ) : ready.length === 0 ? (
    <View className="w-full p-1.5">
      <View className="items-center rounded-3xl border-2 border-dashed border-stone-800 px-6 py-14">
        <Text className="text-center text-lg text-stone-500">Nenhum pedido aguardando retirada</Text>
      </View>
    </View>
  ) : (
    ready.map((o) => {
      const waited = waitedSeconds(o, now);
      const tone = TONES[waited >= WAIT_LATE_S ? 'late' : waited >= WAIT_WARN_S ? 'warn' : 'ok'];
      const units = o.items.reduce((n, i) => n + i.quantity, 0);
      return (
        <View key={o.id} style={{ width: cardWidth }} className="p-1.5">
          <View className={`rounded-3xl border-4 p-5 ${tone.box}`}>
            <View className="flex-row items-baseline justify-between">
              <Text className="text-xl font-semibold text-stone-300">Mesa</Text>
              <Text className="text-base text-stone-400">#{o.number}</Text>
            </View>
            <Text className="text-7xl font-black leading-tight text-stone-50">{o.tableNumber}</Text>
            <Text className="mt-1 text-base text-stone-300" numberOfLines={2}>
              {units} {units === 1 ? 'item' : 'itens'} · {o.items.map((i) => `${i.quantity}× ${i.name}`).join(', ')}
            </Text>
            <Text className={`mt-2 text-lg font-bold ${tone.text}`}>
              {waited >= WAIT_LATE_S ? '⚠ ' : ''}
              {tone.label} {formatWait(waited)}
            </Text>
            <Pressable
              onPress={() => deliver(o)}
              className="mt-4 items-center rounded-xl bg-stone-100 py-3 active:opacity-80"
              accessibilityRole="button"
              accessibilityLabel={`Marcar mesa ${o.tableNumber} como entregue`}>
              <Text className="text-base font-bold text-stone-900">Entregue na mesa</Text>
            </Pressable>
          </View>
        </View>
      );
    })
  );

  const cookingList = (
    <View className="rounded-3xl bg-stone-900 p-4">
      <Text className="mb-3 text-lg font-bold text-stone-300">Em preparo</Text>
      {loading ? (
        [0, 1, 2, 3].map((i) => <Skeleton key={i} className="mb-2 h-10" />)
      ) : cooking.length === 0 ? (
        <Text className="text-stone-500">Nada no fogo agora.</Text>
      ) : (
        <>
          {cooking.slice(0, 12).map((o) => (
            <View key={o.id} className="mb-2 flex-row items-center justify-between rounded-xl bg-stone-800 px-4 py-2.5">
              <Text className="text-xl font-bold text-stone-100">Mesa {o.tableNumber}</Text>
              <Text className="text-sm text-stone-400">
                #{o.number} · {o.status === 'novo' ? 'na fila' : 'no fogo'}
              </Text>
            </View>
          ))}
          {cooking.length > 12 ? <Text className="text-sm text-stone-500">+ {cooking.length - 12} pedidos</Text> : null}
        </>
      )}
    </View>
  );

  return (
    <Screen
      title="Retirada"
      subtitle={loading ? ' ' : `${ready.length} ${ready.length === 1 ? 'pedido pronto' : 'prontos'} para servir`}
      right={<Text className="text-3xl font-bold tabular-nums text-stone-50">{clock(now)}</Text>}>
      <ErrorBar message={error} />
      {isWide ? (
        <View className="flex-1 flex-row gap-3 px-3">
          <ScrollView className="flex-1" contentContainerClassName="flex-row flex-wrap pb-6">
            {readyCards}
          </ScrollView>
          <ScrollView style={{ width: 300, flexGrow: 0 }} contentContainerClassName="pb-6 pt-1.5">
            {cookingList}
          </ScrollView>
        </View>
      ) : (
        <ScrollView contentContainerClassName="px-2.5 pb-8">
          <View className="flex-row flex-wrap">{readyCards}</View>
          <View className="mt-3 px-1.5">{cookingList}</View>
        </ScrollView>
      )}
    </Screen>
  );
}
