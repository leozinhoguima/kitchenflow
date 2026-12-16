import { ORDER_STATUS_LABELS, type AccountDto, type OrderStatus } from '@kitchenflow/shared';
import { Text, View } from 'react-native';
import { formatClock, formatPrice } from '@/lib/format';

/** Cor do selo de status, nas mesmas cores das colunas da Cozinha. */
const STATUS_BADGE: Record<OrderStatus, { box: string; text: string }> = {
  novo: { box: 'bg-sky-950', text: 'text-sky-300' },
  preparando: { box: 'bg-brand/20', text: 'text-amber-300' },
  pronto: { box: 'bg-ok-soft', text: 'text-green-300' },
  entregue: { box: 'bg-stone-800', text: 'text-stone-300' },
  cancelado: { box: 'bg-late-soft', text: 'text-red-300' },
};

/**
 * Consumo da mesa: cada pedido com o status na cozinha, os itens e os valores.
 * Pedido cancelado aparece riscado e não entra no subtotal.
 */
export function AccountConsumption({ account, compact = false }: { account: Pick<AccountDto, 'orders' | 'subtotalCents'>; compact?: boolean }) {
  if (account.orders.length === 0) {
    return <Text className="text-sm text-stone-500">Nenhum pedido ainda.</Text>;
  }
  return (
    <View>
      {account.orders.map((o) => {
        const cancelled = o.status === 'cancelado';
        const badge = STATUS_BADGE[o.status];
        return (
          <View key={o.id} className={`${compact ? 'mb-2' : 'mb-3'} rounded-xl border border-stone-800 bg-stone-950/60 px-3 py-2`}>
            <View className="mb-1 flex-row items-center">
              <Text className={`flex-1 text-xs text-stone-400 ${cancelled ? 'line-through' : ''}`}>
                Pedido #{o.number} · {formatClock(o.createdAt)}
              </Text>
              <View className={`rounded-md px-1.5 py-0.5 ${badge.box}`}>
                <Text className={`text-[11px] font-bold uppercase ${badge.text}`}>{ORDER_STATUS_LABELS[o.status]}</Text>
              </View>
            </View>
            {o.items.map((i) => (
              <View key={i.id} className="flex-row items-baseline py-0.5">
                <Text className={`flex-1 pr-2 text-sm ${cancelled ? 'text-stone-500 line-through' : 'text-stone-100'}`}>
                  <Text className={`font-bold ${cancelled ? 'text-stone-500' : 'text-brand'}`}>{i.quantity}× </Text>
                  {i.name}
                  <Text className="text-xs text-stone-500"> · {formatPrice(i.unitPriceCents)}</Text>
                </Text>
                <Text className={`text-sm tabular-nums ${cancelled ? 'text-stone-500 line-through' : 'text-stone-200'}`}>
                  {formatPrice(i.quantity * i.unitPriceCents)}
                </Text>
              </View>
            ))}
            {cancelled && o.cancelReason ? <Text className="mt-0.5 text-xs text-red-300">Cancelado: {o.cancelReason}</Text> : null}
          </View>
        );
      })}
      <View className="flex-row items-baseline justify-between border-t border-stone-800 pt-2">
        <Text className="text-sm font-semibold text-stone-300">Subtotal</Text>
        <Text className="text-lg font-bold tabular-nums text-stone-50">{formatPrice(account.subtotalCents)}</Text>
      </View>
    </View>
  );
}
