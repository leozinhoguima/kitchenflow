import {
  canCancel,
  computeTiming,
  elapsedSecondsFor,
  NEXT_STATUS,
  STATION_LABELS,
  TIMING_LABELS,
  type OrderDto,
  type OrderStatus,
  type Station,
  type Timing,
} from '@kitchenflow/shared';
import { memo, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { formatClock, formatTimer } from '@/lib/format';

const TIMING_STYLE: Record<Timing, { border: string; badge: string; text: string }> = {
  no_prazo: { border: 'border-stone-700', badge: 'bg-ok', text: 'text-stone-950' },
  atencao: { border: 'border-warn', badge: 'bg-warn', text: 'text-stone-950' },
  atrasado: { border: 'border-late', badge: 'bg-late', text: 'text-white' },
};

/** Ação principal da Cozinha. Pronto não tem: quem marca a entrega é o garçom, na Retirada. */
const ACTION_LABEL: Record<OrderStatus, string> = {
  novo: 'Começar preparo',
  preparando: 'Marcar como pronto',
  pronto: '',
  entregue: '',
  cancelado: '',
};

const VISITOR_BADGE_A11Y = 'Seu pedido: lançado por você no Salão. A demonstração não mexe nele por 15 minutos.';

/** Abaixo desta largura (coluna de tablet em pé, ~250 px) o card empilha cabeçalho e botões. */
const NARROW_CARD = 320;

const ACTION_STYLE: Record<OrderStatus, string> = {
  novo: 'bg-sky-600',
  preparando: 'bg-ok',
  pronto: '',
  entregue: '',
  cancelado: '',
};

interface Props {
  order: OrderDto;
  now: Date;
  /** Estação filtrada: os itens dela ficam em destaque. */
  station: Station | null;
  busy: boolean;
  onAdvance: (order: OrderDto, next: OrderStatus) => void;
  /** Toque no cabeçalho: abre a linha do tempo do pedido. */
  onOpenHistory: (order: OrderDto) => void;
  /** Abre a janela de cancelamento (só aparece para pedido novo ou em preparo). */
  onCancel: (order: OrderDto) => void;
}

function OrderCardBase({ order, now, station, busy, onAdvance, onOpenHistory, onCancel }: Props) {
  const elapsed = elapsedSecondsFor(order, now);
  const timing = computeTiming(elapsed, order.targetMinutes);
  const style = TIMING_STYLE[timing];
  const next = NEXT_STATUS[order.status];
  const isLate = timing === 'atrasado';
  const [narrow, setNarrow] = useState(false);
  const cancellable = canCancel(order.status);

  return (
    <View
      className={`mb-3 rounded-2xl border-2 bg-stone-900 ${style.border}`}
      onLayout={(e) => setNarrow(e.nativeEvent.layout.width < NARROW_CARD)}>
      {/* Cabeçalho: número, mesa e cronômetro */}
      <Pressable
        onPress={() => onOpenHistory(order)}
        accessibilityRole="button"
        accessibilityHint="Abre o histórico do pedido"
        className={`px-4 pt-3 active:opacity-70 ${narrow ? '' : 'flex-row items-center justify-between'}`}>
        <View className={narrow ? '' : 'mr-3 flex-1'}>
          <View className="flex-row flex-wrap items-center">
            <Text className="mr-2 text-lg font-bold text-stone-50">Mesa {order.tableNumber}</Text>
            {order.source === 'salao' ? (
              <View className="rounded-md bg-sky-900 px-1.5 py-0.5" accessible accessibilityLabel={VISITOR_BADGE_A11Y}>
                <Text className="text-[10px] font-bold uppercase text-sky-200">Seu pedido</Text>
              </View>
            ) : null}
          </View>
          <Text className="text-xs text-stone-400" numberOfLines={1}>
            #{order.number} · entrou {formatClock(order.createdAt)} · <Text className="text-sky-300">histórico ›</Text>
          </Text>
        </View>
        <View
          className={`rounded-xl px-3 py-1.5 ${style.badge} ${narrow ? 'mt-2 flex-row items-center justify-between' : 'items-end'}`} accessibilityLabel={`${TIMING_LABELS[timing]}, ${formatTimer(elapsed)}`}>
          <Text className={`font-mono text-xl font-bold ${style.text}`} style={{ fontVariant: ['tabular-nums'] }}>
            {formatTimer(elapsed)}
          </Text>
          <Text className={`text-[10px] font-semibold uppercase ${style.text}`}>
            {order.status === 'pronto' ? 'pronto' : TIMING_LABELS[timing]} · alvo {order.targetMinutes} min
          </Text>
        </View>
      </Pressable>

      {/* Itens */}
      <View className="px-4 pt-3">
        {order.items.map((item) => {
          const dim = station !== null && item.station !== station;
          return (
            <View key={item.id} className={`mb-1.5 ${dim ? 'opacity-35' : ''}`}>
              <View className="flex-row items-baseline">
                <Text className="w-8 text-base font-bold text-brand">{item.quantity}×</Text>
                <Text className="flex-1 text-base font-medium text-stone-100">{item.name}</Text>
                <Text className="ml-2 text-[11px] uppercase text-stone-500">{STATION_LABELS[item.station]}</Text>
              </View>
              {item.notes ? <Text className="ml-8 text-sm font-semibold text-amber-300">↳ {item.notes}</Text> : null}
            </View>
          );
        })}
      </View>

      {order.notes ? (
        <View className="mx-4 mt-2 rounded-lg bg-amber-950/60 px-3 py-2">
          <Text className="text-sm text-amber-200">📝 {order.notes}</Text>
        </View>
      ) : null}

      {/* Pronto: só informa; a entrega é marcada na Retirada (o link discreto serve a quem testa só no tablet). */}
      {order.status === 'pronto' ? (
        <View className="m-3 mt-3 flex-row items-center rounded-xl bg-stone-800 px-3 py-2.5">
          <Text className="flex-1 text-sm text-stone-300">Pronto · aguardando retirada no balcão</Text>
          {busy ? (
            <ActivityIndicator color="#a8a29e" />
          ) : (
            <Pressable
              onPress={() => onAdvance(order, 'entregue')}
              accessibilityRole="button"
              accessibilityLabel={`Marcar pedido da mesa ${order.tableNumber} como entregue`}
              hitSlop={8}
              className="ml-2 active:opacity-60">
              <Text className="text-xs text-stone-400 underline">marcar entregue</Text>
            </Pressable>
          )}
        </View>
      ) : null}

      {/* Ação */}
      {next && order.status !== 'pronto' ? (
        <View className={`m-3 mt-3 ${narrow ? '' : 'flex-row'}`}>
          {cancellable && !narrow ? (
            <Pressable
              disabled={busy}
              onPress={() => onCancel(order)}
              accessibilityRole="button"
              accessibilityLabel={`Cancelar pedido da mesa ${order.tableNumber}`}
              className={`mr-2 h-12 items-center justify-center rounded-xl border border-stone-700 px-4 active:opacity-70 ${busy ? 'opacity-60' : ''}`}>
              <Text className="text-sm font-semibold text-stone-300">Cancelar</Text>
            </Pressable>
          ) : null}
          <Pressable
            disabled={busy}
            onPress={() => onAdvance(order, next)}
            accessibilityRole="button"
            className={`h-12 items-center justify-center rounded-xl active:opacity-80 ${narrow ? '' : 'flex-1'} ${ACTION_STYLE[order.status]} ${busy ? 'opacity-60' : ''}`}>
            {busy ? (
              <ActivityIndicator color="#0c0a09" />
            ) : (
              <Text className="text-base font-bold text-white">
                {ACTION_LABEL[order.status]}
              </Text>
            )}
          </Pressable>
          {cancellable && narrow ? (
            <Pressable
              disabled={busy}
              onPress={() => onCancel(order)}
              accessibilityRole="button"
              accessibilityLabel={`Cancelar pedido da mesa ${order.tableNumber}`}
              className={`mt-2 h-10 items-center justify-center rounded-xl border border-stone-700 active:opacity-70 ${busy ? 'opacity-60' : ''}`}>
              <Text className="text-sm font-semibold text-stone-300">Cancelar pedido</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      {isLate && order.status !== 'pronto' ? (
        <Text className="-mt-1 mb-3 text-center text-xs font-semibold text-red-300">Passou do tempo-alvo</Text>
      ) : null}
    </View>
  );
}

export const OrderCard = memo(OrderCardBase);
