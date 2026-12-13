import { REALTIME_EVENTS, STATION_LABELS, STATIONS, type MenuItemDto, type Station } from '@kitchenflow/shared';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, SectionList, Switch, Text, View } from 'react-native';
import { ErrorBar } from '@/components/error-bar';
import { Screen } from '@/components/screen';
import { Skeleton } from '@/components/skeleton';
import { StationFilter } from '@/components/station-filter';
import { DESKTOP_LIST_MAX_WIDTH, useLayout } from '@/hooks/use-layout';
import { useLiveData } from '@/hooks/use-live-data';
import { api } from '@/lib/api';
import { formatPrice } from '@/lib/format';

/** Sem tempo real, consulta com frequência: outro aparelho pode marcar um item como esgotado. */
const POLL_MS = 15_000;
const LIVE_POLL_MS = 60_000;

export function MenuScreen() {
  const { isWide, isDesktop } = useLayout();
  const { data, error, loading, refresh } = useLiveData(api.menu, {
    events: [REALTIME_EVENTS.menuUpdated],
    pollMs: POLL_MS,
    livePollMs: LIVE_POLL_MS,
  });
  const [station, setStation] = useState<Station | null>(null);
  /** Modo de gerenciar: mostra os interruptores de disponibilidade. Fora dele, a lista é só para consulta. */
  const [managing, setManaging] = useState(false);
  /** Mudanças feitas aqui que ainda não voltaram da API (o botão responde na hora). */
  const [pending, setPending] = useState<Record<string, boolean>>({});

  const menu = useMemo(
    () => (data ?? []).map((m) => (m.id in pending ? { ...m, available: pending[m.id] } : m)),
    [data, pending],
  );
  const soldOut = menu.filter((m) => !m.available).length;

  const sections = useMemo(
    () =>
      STATIONS.filter((s) => station === null || s === station)
        .map((s) => ({ title: STATION_LABELS[s], data: menu.filter((m) => m.station === s) }))
        .filter((s) => s.data.length),
    [menu, station],
  );

  const toggle = useCallback(
    async (item: MenuItemDto) => {
      const available = !item.available;
      setPending((p) => ({ ...p, [item.id]: available }));
      try {
        await api.setAvailability(item.id, available);
        await refresh();
      } catch (e) {
        Alert.alert('Não foi possível atualizar', e instanceof Error ? e.message : String(e));
      } finally {
        setPending(({ [item.id]: _, ...rest }) => rest);
      }
    },
    [refresh],
  );

  return (
    <Screen
      title="Cardápio"
      subtitle={
        !data
          ? ' '
          : managing
            ? 'Desligue o que acabou'
            : `${menu.length} itens${soldOut ? ` · ${soldOut} esgotado${soldOut > 1 ? 's' : ''}` : ''}`
      }
      right={
        <Pressable
          onPress={() => setManaging((m) => !m)}
          accessibilityRole="button"
          accessibilityLabel={managing ? 'Concluir' : 'Gerenciar disponibilidade'}
          className={`mr-2 rounded-full border px-4 py-2 active:opacity-70 ${
            managing ? 'border-brand bg-brand' : 'border-stone-700 bg-stone-900'
          }`}>
          <Text className={`text-sm font-bold ${managing ? 'text-stone-950' : 'text-stone-200'}`}>
            {managing ? 'Concluir' : 'Gerenciar'}
          </Text>
        </Pressable>
      }>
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
          contentContainerStyle={isDesktop ? { width: '100%', maxWidth: DESKTOP_LIST_MAX_WIDTH, alignSelf: 'center' } : undefined}
          renderSectionHeader={({ section }) => (
            <Text className="bg-stone-950 px-4 pb-1 pt-4 text-xs font-bold uppercase tracking-wider text-stone-400">
              {section.title}
            </Text>
          )}
          renderItem={({ item }) => <MenuItemRow item={item} managing={managing} busy={item.id in pending} onToggle={toggle} />}
        />
      )}
    </Screen>
  );
}

function MenuItemRow({
  item,
  managing,
  busy,
  onToggle,
}: {
  item: MenuItemDto;
  managing: boolean;
  busy: boolean;
  onToggle: (item: MenuItemDto) => void;
}) {
  return (
    <View
      className={`mx-4 mb-2 flex-row items-center rounded-xl border px-4 py-3 ${
        item.available ? 'border-stone-800 bg-stone-900' : 'border-late/40 bg-stone-900/50'
      }`}>
      <View className={`flex-1 pr-3 ${item.available ? '' : 'opacity-50'}`}>
        <Text className={`text-base font-semibold text-stone-100 ${item.available ? '' : 'line-through'}`}>{item.name}</Text>
        {item.description ? <Text className="text-sm text-stone-400">{item.description}</Text> : null}
        <Text className="mt-0.5 text-sm font-bold text-stone-300">{formatPrice(item.priceCents)}</Text>
      </View>
      {managing ? (
        <View className="h-10 w-14 items-center justify-center">
          {busy ? (
            <ActivityIndicator size="small" color="#a8a29e" />
          ) : (
            <Switch
              value={item.available}
              onValueChange={() => onToggle(item)}
              trackColor={{ false: '#44403c', true: '#16a34a' }}
              thumbColor="#fafaf9"
              // Só existe na versão web (sem isso a bolinha ligada fica verde-azulada); os tipos do RN não conhecem.
              {...{ activeThumbColor: '#fafaf9' }}
              accessibilityLabel={`${item.name}: ${item.available ? 'disponível' : 'esgotado'}`}
              accessibilityHint={item.available ? 'Desliga para marcar como esgotado' : 'Liga para marcar como disponível de novo'}
            />
          )}
        </View>
      ) : !item.available ? (
        <View className="rounded-full border border-late/50 bg-late-soft px-2.5 py-1">
          <Text className="text-xs font-bold uppercase text-red-300">Esgotado</Text>
        </View>
      ) : null}
    </View>
  );
}
