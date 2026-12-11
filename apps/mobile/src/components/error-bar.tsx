import { Text, View } from 'react-native';

/** Aviso discreto quando uma atualização falha: os dados anteriores continuam na tela. */
export function ErrorBar({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <View className="mx-4 mb-2 rounded-lg border border-late/40 bg-late-soft px-3 py-2">
      <Text className="text-sm text-red-200">{message} Tentando de novo…</Text>
    </View>
  );
}
