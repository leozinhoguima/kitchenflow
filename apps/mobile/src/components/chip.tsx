import { Pressable, Text } from 'react-native';

export function Chip({ label, active, onPress, count }: { label: string; active: boolean; onPress: () => void; count?: number }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      className={`mr-2 flex-row items-center rounded-full border px-3.5 py-1.5 active:opacity-70 ${
        active ? 'border-brand bg-brand' : 'border-stone-700 bg-stone-900'
      }`}>
      <Text className={`text-sm font-semibold ${active ? 'text-stone-950' : 'text-stone-200'}`}>{label}</Text>
      {count !== undefined ? (
        <Text className={`ml-1.5 text-xs font-bold ${active ? 'text-stone-800' : 'text-stone-400'}`}>{count}</Text>
      ) : null}
    </Pressable>
  );
}
