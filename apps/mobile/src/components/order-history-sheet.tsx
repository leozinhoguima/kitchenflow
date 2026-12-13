import {
  ORDER_EVENT_ORIGIN_LABELS,
  ORDER_STATUS_LABELS,
  type OrderEventDto,
  type OrderHistoryResponse,
  type OrderStatus,
} from '@kitchenflow/shared';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '@/lib/api';
import { formatClock } from '@/lib/format';

const DOT: Record<OrderStatus, string> = {
  novo: 'bg-sky-500',
  preparando: 'bg-amber-500',
  pronto: 'bg-ok',
  entregue: 'bg-stone-400',
  cancelado: 'bg-late',
};

const EVENT_TEXT: Record<OrderStatus, string> = {
  novo: 'Pedido lançado',
  preparando: 'Começou o preparo',
  pronto: 'Ficou pronto',
  entregue: 'Entregue na mesa',
  cancelado: 'Pedido cancelado',
};

/** Tempo desde a etapa anterior: "40 s depois", "3 min depois", "1h05 depois". */
function gapLabel(prev: OrderEventDto | undefined, e: OrderEventDto): string | null {
  if (!prev) return null;
  const s = Math.max(0, Math.round((Date.parse(e.createdAt) - Date.parse(prev.createdAt)) / 1000));
  if (s < 60) return `${s} s depois`;
  const min = Math.round(s / 60);
  if (min < 60) return `${min} min depois`;
  return `${Math.floor(min / 60)}h${String(min % 60).padStart(2, '0')} depois`;
}

interface Props {
  /** Pedido aberto; null fecha a janela. */
  orderId: string | null;
  onClose: () => void;
}

/** Linha do tempo do pedido: cada mudança de status, com horário e quem fez. */
export function OrderHistorySheet({ orderId, onClose }: Props) {
  const insets = useSafeAreaInsets();
  // A resposta fica guardada com o ID do pedido: ao abrir outro pedido, a tela volta a "carregando" sozinha.
  const [result, setResult] = useState<{ id: string; data?: OrderHistoryResponse; error?: string } | null>(null);
  const current = result && result.id === orderId ? result : null;
  const data = current?.data ?? null;
  const error = current?.error ?? null;

  useEffect(() => {
    if (!orderId) return;
    let alive = true;
    api
      .orderHistory(orderId)
      .then((h) => alive && setResult({ id: orderId, data: h }))
      .catch((e: unknown) => alive && setResult({ id: orderId, error: e instanceof Error ? e.message : String(e) }));
    return () => {
      alive = false;
    };
  }, [orderId]);

  return (
    <Modal visible={orderId !== null} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable className="flex-1 justify-end bg-black/60" onPress={onClose} accessibilityLabel="Fechar histórico">
        {/* Pressable interno: toque dentro da janela não fecha */}
        <Pressable
          onPress={() => {}}
          className="max-h-[80%] w-full max-w-xl self-center rounded-t-3xl border border-stone-800 bg-stone-900 px-5 pt-4"
          style={{ paddingBottom: insets.bottom + 16 }}>
          <View className="mb-3 h-1 w-10 self-center rounded-full bg-stone-700" />
          <View className="mb-4 flex-row items-center">
            <View className="flex-1">
              <Text className="text-lg font-bold text-stone-50">
                {data ? `Pedido #${data.number} · Mesa ${data.tableNumber}` : 'Histórico do pedido'}
              </Text>
              {data ? <Text className="text-sm text-stone-400">Agora: {ORDER_STATUS_LABELS[data.status]}</Text> : null}
            </View>
            <Pressable onPress={onClose} accessibilityRole="button" className="rounded-lg bg-stone-800 px-3 py-2 active:opacity-70">
              <Text className="text-sm font-semibold text-stone-200">Fechar</Text>
            </Pressable>
          </View>

          {error ? (
            <Text className="py-6 text-center text-sm text-red-300">{error}</Text>
          ) : !data ? (
            <ActivityIndicator className="py-8" color="#a8a29e" />
          ) : (
            <ScrollView showsVerticalScrollIndicator={false}>
              {data.events.map((e, i) => {
                const last = i === data.events.length - 1;
                const gap = gapLabel(data.events[i - 1], e);
                return (
                  <View key={e.id} className="flex-row">
                    {/* Trilho da linha do tempo */}
                    <View className="mr-3 w-4 items-center">
                      <View className={`mt-1 h-3.5 w-3.5 rounded-full ${DOT[e.toStatus]}`} />
                      {!last ? <View className="w-0.5 flex-1 bg-stone-700" /> : null}
                    </View>
                    <View className={`flex-1 ${last ? 'pb-2' : 'pb-5'}`}>
                      <View className="flex-row items-baseline">
                        <Text className="flex-1 text-base font-semibold text-stone-100">{EVENT_TEXT[e.toStatus]}</Text>
                        <Text className="font-mono text-base text-stone-200">{formatClock(e.createdAt)}</Text>
                      </View>
                      <Text className="text-xs text-stone-400">
                        {ORDER_EVENT_ORIGIN_LABELS[e.origin]}
                        {gap ? ` · ${gap}` : ''}
                      </Text>
                      {e.reason ? <Text className="mt-1 text-sm text-amber-200">“{e.reason}”</Text> : null}
                    </View>
                  </View>
                );
              })}
            </ScrollView>
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
}
