import { useEffect, useState } from 'react';
import { Animated, View } from 'react-native';

/** Bloco cinza pulsando: mostra o formato da tela enquanto os dados chegam (sem mensagem de "carregando"). */
export function Skeleton({ className = '' }: { className?: string }) {
  const [opacity] = useState(() => new Animated.Value(0.4));
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 0.9, duration: 700, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.4, duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);
  return (
    <Animated.View style={{ opacity }}>
      <View className={`rounded-xl bg-stone-800 ${className}`} />
    </Animated.View>
  );
}

export function CardSkeleton() {
  return (
    <View className="mb-3 rounded-2xl border border-stone-800 bg-stone-900 p-4">
      <Skeleton className="mb-3 h-5 w-32" />
      <Skeleton className="mb-2 h-4 w-48" />
      <Skeleton className="mb-4 h-4 w-40" />
      <Skeleton className="h-10 w-full" />
    </View>
  );
}
