import { STATION_LABELS, STATIONS, type Station } from '@kitchenflow/shared';
import { ScrollView } from 'react-native';
import { Chip } from './chip';

export function StationFilter({ value, onChange }: { value: Station | null; onChange: (s: Station | null) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} className="grow-0" contentContainerClassName="px-4 py-2">
      <Chip label="Todas" active={value === null} onPress={() => onChange(null)} />
      {STATIONS.map((s) => (
        <Chip key={s} label={STATION_LABELS[s]} active={value === s} onPress={() => onChange(value === s ? null : s)} />
      ))}
    </ScrollView>
  );
}
