import { Text, View } from 'react-native';

export function DemoBanner() {
  return (
    <View className="bg-brand px-4 py-1">
      <Text className="text-center text-xs font-semibold text-stone-950">Ambiente de demonstração · dados fictícios</Text>
    </View>
  );
}
