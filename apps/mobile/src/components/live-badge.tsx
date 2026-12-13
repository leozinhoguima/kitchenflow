import { Text, View } from 'react-native';
import { useRealtimeStatus } from '@/hooks/use-live-data';

/**
 * "Ao vivo" com o tempo real conectado; "Reconectando…" se a conexão caiu (enquanto isso, o app consulta a API).
 * Sem tempo real no servidor (API na Vercel) não mostra nada: a atualização periódica é o modo normal.
 */
export function LiveBadge() {
  const status = useRealtimeStatus();
  if (status !== 'live' && status !== 'reconnecting') return null;
  const live = status === 'live';
  return (
    <View
      accessibilityLabel={live ? 'Atualização em tempo real ativa' : 'Reconectando ao tempo real'}
      className={`ml-3 flex-row items-center rounded-full border px-2.5 py-1 ${live ? 'border-ok/40 bg-ok-soft' : 'border-warn/40 bg-warn-soft'}`}>
      <View className={`mr-1.5 h-2 w-2 rounded-full ${live ? 'bg-ok' : 'bg-warn'}`} />
      <Text className={`text-xs font-semibold ${live ? 'text-green-300' : 'text-yellow-200'}`}>{live ? 'Ao vivo' : 'Reconectando…'}</Text>
    </View>
  );
}
