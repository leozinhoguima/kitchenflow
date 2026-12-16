import { Modal, Pressable, Text, View } from 'react-native';

interface Props {
  visible: boolean;
  title: string;
  message?: string;
  confirmLabel: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

/** Pergunta de sim/não dentro do app (o Alert do sistema vira janela do navegador na versão web). */
export function ConfirmDialog({ visible, title, message, confirmLabel, cancelLabel = 'Cancelar', onConfirm, onCancel }: Props) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <Pressable className="flex-1 items-center justify-center bg-black/60 px-6" onPress={onCancel} accessibilityLabel={cancelLabel}>
        <Pressable onPress={() => {}} className="w-full max-w-sm rounded-2xl border border-stone-700 bg-stone-900 p-5">
          <Text className="text-lg font-bold text-stone-50">{title}</Text>
          {message ? <Text className="mt-1 text-sm text-stone-400">{message}</Text> : null}
          <View className="mt-5 flex-row">
            <Pressable
              onPress={onCancel}
              accessibilityRole="button"
              className="mr-2 h-12 flex-1 items-center justify-center rounded-xl bg-stone-800 active:opacity-70">
              <Text className="text-base font-semibold text-stone-200">{cancelLabel}</Text>
            </Pressable>
            <Pressable
              onPress={onConfirm}
              accessibilityRole="button"
              className="h-12 flex-1 items-center justify-center rounded-xl bg-brand active:opacity-80">
              <Text className="text-base font-bold text-stone-950">{confirmLabel}</Text>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
