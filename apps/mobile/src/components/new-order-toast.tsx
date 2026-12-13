import { useEffect } from 'react';
import { Pressable, Text } from 'react-native';

const VISIBLE_MS = 5_000;

/** Aviso no topo da tela quando chegam pedidos novos. Some sozinho ou com um toque. */
export function NewOrderToast({ message, onHide }: { message: string | null; onHide: () => void }) {
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(onHide, VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [message, onHide]);

  if (!message) return null;
  return (
    <Pressable
      onPress={onHide}
      accessibilityRole="alert"
      accessibilityLiveRegion="assertive"
      className="absolute left-4 right-4 top-2 z-10 items-center self-center rounded-2xl border border-sky-400 bg-sky-950 px-4 py-3 shadow-lg">
      <Text className="text-base font-bold text-sky-100">🔔 {message}</Text>
    </Pressable>
  );
}
