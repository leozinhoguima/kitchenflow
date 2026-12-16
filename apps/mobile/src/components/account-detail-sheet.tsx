import { PAYMENT_METHOD_LABELS, SERVICE_FEE_PERCENT } from '@kitchenflow/shared';
import { useCallback } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AccountConsumption } from '@/components/account-consumption';
import { Skeleton } from '@/components/skeleton';
import { useLiveData } from '@/hooks/use-live-data';
import { api } from '@/lib/api';
import { formatClock, formatPrice } from '@/lib/format';

/** Detalhes de uma conta paga: itens, serviço, desconto com motivo, total e pagamentos. */
export function AccountDetailSheet({ accountId, onClose }: { accountId: string | null; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const fetcher = useCallback(() => (accountId ? api.account(accountId) : Promise.resolve(null)), [accountId]);
  const { data: a, error } = useLiveData(fetcher, { events: [], pollMs: 300_000, livePollMs: 300_000, key: accountId ?? '' }); // conta paga não muda
  const account = a && a.id === accountId ? a : null;

  return (
    <Modal visible={accountId !== null} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable className="flex-1 justify-end bg-black/60" onPress={onClose} accessibilityLabel="Fechar detalhes da conta">
        <Pressable
          onPress={() => {}}
          className="max-h-[90%] w-full max-w-xl self-center rounded-t-3xl border border-stone-800 bg-stone-900 px-5 pt-4"
          style={{ paddingBottom: insets.bottom + 12 }}>
          <View className="mb-3 h-1 w-10 self-center rounded-full bg-stone-700" />
          {error ? <Text className="mb-3 text-sm text-red-300">{error}</Text> : null}
          {!account ? (
            <View>
              <Skeleton className="mb-3 h-7 w-48" />
              <Skeleton className="mb-2 h-24 w-full" />
              <Skeleton className="h-24 w-full" />
            </View>
          ) : (
            <ScrollView>
              <Text className="text-lg font-bold text-stone-50">Conta da mesa {account.tableNumber}</Text>
              <Text className="mb-3 text-sm text-stone-400">
                Aberta às {formatClock(account.openedAt)} · paga às {account.closedAt ? formatClock(account.closedAt) : '–'}
              </Text>

              <AccountConsumption account={account} compact />

              <View className="mt-2 rounded-xl border border-stone-800 bg-stone-950/60 px-3 py-2">
                {account.discountCents > 0 ? (
                  <>
                    <Row label="Desconto" value={`− ${formatPrice(account.discountCents)}`} tone="text-red-300" />
                    {account.discountReason ? <Text className="mb-1 text-xs text-stone-400">Motivo: {account.discountReason}</Text> : null}
                  </>
                ) : null}
                <Row
                  label={account.serviceFee ? `Serviço ${SERVICE_FEE_PERCENT}%` : 'Serviço (não cobrado)'}
                  value={formatPrice(account.serviceCents)}
                />
                <View className="my-1 h-px bg-stone-800" />
                <Row label="Total" value={formatPrice(account.totalCents)} bold />
              </View>

              <Text className="mb-2 mt-4 text-xs font-bold uppercase tracking-wider text-stone-400">Pagamentos</Text>
              {account.payments.map((p) => (
                <View key={p.id} className="mb-2 rounded-xl border border-stone-800 bg-stone-950/60 px-3 py-2">
                  <Row label={PAYMENT_METHOD_LABELS[p.method]} value={formatPrice(p.amountCents)} />
                  {p.receivedCents !== null ? (
                    <Text className="text-xs text-stone-400">
                      Recebido {formatPrice(p.receivedCents)} · troco {formatPrice(p.changeCents ?? 0)}
                    </Text>
                  ) : null}
                </View>
              ))}
            </ScrollView>
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function Row({ label, value, bold, tone }: { label: string; value: string; bold?: boolean; tone?: string }) {
  return (
    <View className="flex-row items-center justify-between py-0.5">
      <Text className={`text-sm ${bold ? 'font-bold text-stone-50' : 'text-stone-300'}`}>{label}</Text>
      <Text className={`tabular-nums ${bold ? 'text-base font-bold text-stone-50' : `text-sm ${tone ?? 'text-stone-200'}`}`}>{value}</Text>
    </View>
  );
}
