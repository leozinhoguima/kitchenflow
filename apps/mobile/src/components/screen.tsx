import type { ReactNode } from 'react';
import { Platform, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { DemoBanner } from './demo-banner';
import { LiveBadge } from './live-badge';

/** Moldura comum das telas: faixa de demonstração, título e conteúdo. */
export function Screen({ title, subtitle, right, children }: { title: string; subtitle?: string; right?: ReactNode; children: ReactNode }) {
  return (
    <SafeAreaView edges={['top', 'left', 'right', 'bottom']} className="flex-1 bg-stone-950">
      <DemoBanner />
      {/* Na versão web as abas ficam no topo: abre espaço para elas */}
      <View className={`flex-row items-center justify-between px-4 pb-2 ${Platform.OS === 'web' ? 'pt-14' : 'pt-3'}`}>
        <View className="flex-1">
          <Text className="text-2xl font-bold text-stone-50">{title}</Text>
          {subtitle ? <Text className="text-sm text-stone-400">{subtitle}</Text> : null}
        </View>
        {right}
        <LiveBadge />
      </View>
      <View className="flex-1">{children}</View>
    </SafeAreaView>
  );
}
