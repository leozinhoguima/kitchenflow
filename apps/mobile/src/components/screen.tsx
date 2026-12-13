import type { ReactNode } from 'react';
import { Platform, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { SafeAreaView as TabSafeAreaView } from 'react-native-screens/experimental';
import { DemoBanner } from './demo-banner';
import { LiveBadge } from './live-badge';

/**
 * Moldura comum das telas: faixa de demonstração, título e conteúdo.
 *
 * Embaixo, o conteúdo para antes da barra de abas. No iOS a barra é flutuante e fica por cima da tela;
 * o SafeAreaView do react-native-screens conta a altura dela (o do safe-area-context só conta a borda do aparelho).
 * Por isso as abas usam `disableAutomaticContentInsets` (veja app/_layout.tsx): sem isso, o iOS só ajusta
 * o primeiro ScrollView da tela, que aqui é a fileira de filtros ou de mesas, e o que fica embaixo some atrás da barra.
 */
export function Screen({ title, subtitle, right, children }: { title: string; subtitle?: string; right?: ReactNode; children: ReactNode }) {
  return (
    <SafeAreaView edges={['top', 'left', 'right']} className="flex-1 bg-stone-950">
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
      <TabSafeAreaView edges={{ bottom: true }} style={{ flex: 1 }}>
        {children}
      </TabSafeAreaView>
    </SafeAreaView>
  );
}
