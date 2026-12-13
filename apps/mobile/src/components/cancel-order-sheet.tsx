import { CANCEL_REASON_MAX, CANCEL_REASON_MIN, type OrderDto } from '@kitchenflow/shared';
import { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** Motivos comuns: um toque preenche o campo (dá para editar depois). */
const QUICK_REASONS = ['Cliente desistiu', 'Item em falta na cozinha', 'Pedido lançado em duplicidade', 'Erro no lançamento'];

interface Props {
  /** Pedido a cancelar; null fecha a janela. */
  order: OrderDto | null;
  onClose: () => void;
  /** Envia o cancelamento. Se der erro, a janela continua aberta com a mensagem. */
  onConfirm: (order: OrderDto, reason: string) => Promise<void>;
}

/** Pede a justificativa antes de cancelar (a regra de quem pode ser cancelado fica na API). */
export function CancelOrderSheet({ order, onClose, onConfirm }: Props) {
  const insets = useSafeAreaInsets();
  const [reason, setReason] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const trimmed = reason.trim();
  const valid = trimmed.length >= CANCEL_REASON_MIN && trimmed.length <= CANCEL_REASON_MAX;

  const close = () => {
    if (sending) return;
    setReason('');
    setError(null);
    onClose();
  };

  const confirm = async () => {
    if (!order || !valid || sending) return;
    setSending(true);
    setError(null);
    try {
      await onConfirm(order, trimmed);
      setReason('');
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSending(false);
    }
  };

  return (
    <Modal visible={order !== null} transparent animationType="slide" onRequestClose={close}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} className="flex-1">
        <Pressable className="flex-1 justify-end bg-black/60" onPress={close} accessibilityLabel="Fechar sem cancelar">
          <Pressable
            onPress={() => {}}
            className="w-full max-w-xl self-center rounded-t-3xl border border-stone-800 bg-stone-900 px-5 pt-4"
            style={{ paddingBottom: insets.bottom + 16 }}>
            <View className="mb-3 h-1 w-10 self-center rounded-full bg-stone-700" />
            <Text className="text-lg font-bold text-stone-50">
              Cancelar pedido {order ? `#${order.number} · Mesa ${order.tableNumber}` : ''}
            </Text>
            <Text className="mb-3 text-sm text-stone-400">O motivo fica registrado no histórico do pedido.</Text>

            <View className="mb-2 flex-row flex-wrap">
              {QUICK_REASONS.map((r) => (
                <Pressable
                  key={r}
                  onPress={() => setReason(r)}
                  accessibilityRole="button"
                  className={`mb-2 mr-2 rounded-full border px-3 py-1.5 active:opacity-70 ${
                    trimmed === r ? 'border-late bg-late-soft' : 'border-stone-700 bg-stone-800'
                  }`}>
                  <Text className="text-sm text-stone-200">{r}</Text>
                </Pressable>
              ))}
            </View>

            <TextInput
              value={reason}
              onChangeText={setReason}
              placeholder="Motivo do cancelamento"
              placeholderTextColor="#78716c"
              maxLength={CANCEL_REASON_MAX}
              multiline
              accessibilityLabel="Motivo do cancelamento"
              className="min-h-20 rounded-xl border border-stone-700 bg-stone-950 px-3 py-2 text-base text-stone-100"
              style={{ textAlignVertical: 'top' }}
            />
            <Text className="mb-3 mt-1 text-right text-xs text-stone-500">
              {trimmed.length < CANCEL_REASON_MIN
                ? `Mínimo de ${CANCEL_REASON_MIN} caracteres`
                : `${trimmed.length}/${CANCEL_REASON_MAX}`}
            </Text>

            {error ? <Text className="mb-3 text-sm text-red-300">{error}</Text> : null}

            <View className="flex-row">
              <Pressable
                onPress={close}
                accessibilityRole="button"
                className="mr-2 h-12 flex-1 items-center justify-center rounded-xl bg-stone-800 active:opacity-70">
                <Text className="text-base font-semibold text-stone-200">Voltar</Text>
              </Pressable>
              <Pressable
                onPress={confirm}
                disabled={!valid || sending}
                accessibilityRole="button"
                accessibilityState={{ disabled: !valid || sending }}
                className={`h-12 flex-1 items-center justify-center rounded-xl ${valid ? 'bg-late active:opacity-80' : 'bg-stone-700'}`}>
                {sending ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text className={`text-base font-bold ${valid ? 'text-white' : 'text-stone-400'}`}>Cancelar pedido</Text>
                )}
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}
