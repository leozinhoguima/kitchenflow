import { STATION_LABELS, STATIONS, type Station } from '@kitchenflow/shared';
import { useMemo, useState } from 'react';
import { SectionList, Text, View } from 'react-native';
import { ErrorBar } from '@/components/error-bar';
import { Screen } from '@/components/screen';
import { Skeleton } from '@/components/skeleton';
import { StationFilter } from '@/components/station-filter';
import { useLayout } from '@/hooks/use-layout';
import { usePolling } from '@/hooks/use-polling';
import { api } from '@/lib/api';
import { formatPrice } from '@/lib/format';

export function MenuScreen() {
  const { isWide } = useLayout();
  const { data: menu, error, loading } = usePolling(api.menu, 60_000);
  const [station, setStation] = useState<Station | null>(null);

  const sections = useMemo(
    () =>
      STATIONS.filter((s) => station === null || s === station)
        .map((s) => ({ title: STATION_LABELS[s], data: (menu ?? []).filter((m) => m.station === s) }))
        .filter((s) => s.data.length),
    [menu, station],
  );

  return (
    <Screen title="Cardápio" subtitle={menu ? `${menu.length} itens · estação e tempo-alvo de preparo` : ' '}>
      <StationFilter value={station} onChange={setStation} />
      <ErrorBar message={error} />
      {loading ? (
        <View className="px-4">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} className="mb-2 h-16 w-full" />
          ))}
        </View>
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(m) => m.id}
          stickySectionHeadersEnabled
          contentContainerClassName={`pb-6 ${isWide ? 'px-4' : ''}`}
          renderSectionHeader={({ section }) => (
            <Text className="bg-stone-950 px-4 pb-1 pt-4 text-xs font-bold uppercase tracking-wider text-stone-400">
              {section.title}
            </Text>
          )}
          renderItem={({ item }) => (
            <View className="mx-4 mb-2 flex-row items-center rounded-xl border border-stone-800 bg-stone-900 px-4 py-3">
              <View className="flex-1 pr-3">
                <Text className="text-base font-semibold text-stone-100">{item.name}</Text>
                {item.description ? <Text className="text-sm text-stone-400">{item.description}</Text> : null}
              </View>
              <View className="items-end">
                <Text className="text-base font-bold text-stone-100">{formatPrice(item.priceCents)}</Text>
                <View className="mt-1 rounded-md bg-stone-800 px-2 py-0.5">
                  <Text className="text-xs font-semibold text-stone-300">⏱ {item.targetMinutes} min</Text>
                </View>
              </View>
            </View>
          )}
        />
      )}
    </Screen>
  );
}
