import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

export interface ChartDatum {
  key: string;
  label: string;
  value: number;
  /** Valor já formatado para leitura (ex.: "12 pedidos", "20,3%"). */
  display: string;
  /** Texto secundário (ex.: "13 de 64"). */
  detail?: string;
}

const BAR = '#f59e0b';

/** Mostra os mesmos dados como tabela, para quem prefere ler números (e para leitores de tela). */
function TableToggle({ data, valueLabel }: { data: ChartDatum[]; valueLabel: string }) {
  const [open, setOpen] = useState(false);
  return (
    <View className="mt-3">
      <Pressable onPress={() => setOpen((v) => !v)} accessibilityRole="button" hitSlop={8}>
        <Text className="text-sm text-stone-400">{open ? '▾' : '▸'} Ver como tabela</Text>
      </Pressable>
      {open ? (
        <View className="mt-2 rounded-lg border border-stone-800">
          <View className="flex-row justify-end px-3 pt-1.5">
            <Text className="text-xs uppercase text-stone-500">{valueLabel}</Text>
          </View>
          {data.map((d, i) => (
            <View key={d.key} className={`flex-row justify-between px-3 py-1.5 ${i ? 'border-t border-stone-800' : ''}`}>
              <Text className="text-sm text-stone-300">{d.label}</Text>
              <Text className="text-sm tabular-nums text-stone-100">
                {d.display}
                {d.detail ? <Text className="text-stone-500"> · {d.detail}</Text> : null}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

/** Colunas verticais (uma série). Toque numa coluna para ver o valor. */
export function ColumnChart({ data, valueLabel, height = 180 }: { data: ChartDatum[]; valueLabel: string; height?: number }) {
  const [selected, setSelected] = useState<string | null>(null);
  const max = Math.max(1, ...data.map((d) => d.value));
  const sel = data.find((d) => d.key === selected);
  return (
    <View>
      <Text className="mb-2 h-5 text-sm text-stone-300">
        {sel ? `${sel.label}: ${sel.display}` : `Toque numa coluna para ver o valor · máx. ${max}`}
      </Text>
      <View className="flex-row items-end border-b border-stone-700" style={{ height, gap: 2 }}>
        {data.map((d) => (
          <Pressable
            key={d.key}
            className="h-full flex-1 justify-end"
            onPress={() => setSelected((s) => (s === d.key ? null : d.key))}
            accessibilityLabel={`${d.label}: ${d.display}`}>
            <View
              style={{
                height: Math.max(2, (d.value / max) * height),
                backgroundColor: BAR,
                opacity: selected && selected !== d.key ? 0.45 : 1,
                borderTopLeftRadius: 4,
                borderTopRightRadius: 4,
              }}
            />
          </Pressable>
        ))}
      </View>
      <View className="mt-1 flex-row" style={{ gap: 2 }}>
        {data.map((d) => (
          <Text key={d.key} className="flex-1 text-center text-xs text-stone-500" numberOfLines={1}>
            {d.label}
          </Text>
        ))}
      </View>
      <TableToggle data={data} valueLabel={valueLabel} />
    </View>
  );
}

/** Barras horizontais com rótulo e valor (uma série). */
export function BarList({ data, valueLabel, max, table = true }: { data: ChartDatum[]; valueLabel: string; max?: number; table?: boolean }) {
  const top = max ?? Math.max(1, ...data.map((d) => d.value));
  return (
    <View>
      {data.map((d) => (
        <View key={d.key} className="mb-3" accessibilityLabel={`${d.label}: ${d.display}${d.detail ? `, ${d.detail}` : ''}`}>
          <View className="mb-1 flex-row items-baseline justify-between">
            <Text className="flex-1 text-sm text-stone-200" numberOfLines={1}>
              {d.label}
            </Text>
            <Text className="text-sm font-bold tabular-nums text-stone-100">
              {d.display}
              {d.detail ? <Text className="font-normal text-stone-500"> {d.detail}</Text> : null}
            </Text>
          </View>
          <View className="h-2 overflow-hidden rounded bg-stone-800">
            <View style={{ width: `${Math.min(100, (d.value / top) * 100)}%`, height: '100%', backgroundColor: BAR, borderRadius: 4 }} />
          </View>
        </View>
      ))}
      {table ? <TableToggle data={data} valueLabel={valueLabel} /> : null}
    </View>
  );
}
