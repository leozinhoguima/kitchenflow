/**
 * Gráficos simples em HTML/CSS (sem biblioteca):
 * uma série por gráfico, uma cor, sem legenda; tooltip ao passar o mouse
 * e "ver como tabela" para leitores de tela e para quem prefere números.
 */

export interface BarDatum {
  key: string;
  label: string;
  value: number;
  /** Texto do valor (ex.: "12%" ou "8 pedidos"). */
  display: string;
  /** Detalhe extra no tooltip e na tabela. */
  detail?: string;
}

function niceMax(v: number) {
  if (v <= 0) return 1;
  const pow = 10 ** Math.floor(Math.log10(v));
  const n = v / pow;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10;
  return step * pow;
}

export function ColumnChart({ data, valueLabel, height = 220 }: { data: BarDatum[]; valueLabel: string; height?: number }) {
  const max = niceMax(Math.max(...data.map((d) => d.value), 0));
  const ticks = [0, max / 2, max];
  return (
    <figure>
      <div className="relative flex" style={{ height }}>
        {/* Eixo e grade discretos */}
        <div className="relative mr-2 w-8 shrink-0 text-right text-xs text-stone-500" aria-hidden>
          {ticks.map((t) => (
            <span key={t} className="absolute right-0 -translate-y-1/2" style={{ bottom: `${(t / max) * 100}%` }}>
              {t}
            </span>
          ))}
        </div>
        <div className="relative flex flex-1 items-end gap-[2px] border-b border-stone-700">
          {ticks.slice(1).map((t) => (
            <div key={t} aria-hidden className="pointer-events-none absolute inset-x-0 border-t border-stone-800" style={{ bottom: `${(t / max) * 100}%` }} />
          ))}
          {data.map((d) => (
            <div key={d.key} className="group relative flex h-full flex-1 items-end justify-center" tabIndex={0} aria-label={`${d.label}: ${d.display}`}>
              <div
                className="w-full max-w-12 rounded-t-[4px] bg-amber-500 transition group-hover:bg-amber-300 group-focus:bg-amber-300"
                style={{ height: `${(d.value / max) * 100}%`, minHeight: d.value > 0 ? 2 : 0 }}
              />
              <div className="pointer-events-none absolute bottom-full z-10 mb-2 hidden whitespace-nowrap rounded-lg border border-stone-700 bg-stone-900 px-3 py-1.5 text-sm shadow-xl group-hover:block group-focus:block">
                <span className="text-stone-400">{d.label}</span> · <strong className="text-stone-100">{d.display}</strong>
                {d.detail ? <span className="block text-xs text-stone-400">{d.detail}</span> : null}
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="ml-10 mt-1 flex gap-[2px] text-center text-xs text-stone-500" aria-hidden>
        {data.map((d) => (
          <span key={d.key} className="flex-1 truncate">
            {d.label}
          </span>
        ))}
      </div>
      <DataTable data={data} valueLabel={valueLabel} />
    </figure>
  );
}

export function BarList({ data, valueLabel, max }: { data: BarDatum[]; valueLabel: string; max?: number }) {
  const top = max ?? Math.max(...data.map((d) => d.value), 1);
  return (
    <figure>
      <ul className="space-y-2.5">
        {data.map((d) => (
          <li key={d.key} className="group relative" tabIndex={0} title={d.detail ? `${d.label}: ${d.display} (${d.detail})` : `${d.label}: ${d.display}`}>
            <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
              <span className="truncate text-stone-200">{d.label}</span>
              <span className="shrink-0 font-semibold tabular-nums text-stone-100">
                {d.display}
                {d.detail ? <span className="ml-2 font-normal text-stone-500">{d.detail}</span> : null}
              </span>
            </div>
            <div className="h-2.5 rounded-[4px] bg-stone-800">
              <div
                className="h-full rounded-[4px] bg-amber-500 transition group-hover:bg-amber-300"
                style={{ width: `${(d.value / top) * 100}%`, minWidth: d.value > 0 ? 4 : 0 }}
              />
            </div>
          </li>
        ))}
      </ul>
      <DataTable data={data} valueLabel={valueLabel} />
    </figure>
  );
}

function DataTable({ data, valueLabel }: { data: BarDatum[]; valueLabel: string }) {
  return (
    <details className="mt-3 text-sm">
      <summary className="cursor-pointer text-stone-500 hover:text-stone-300">Ver como tabela</summary>
      <table className="mt-2 w-full text-left">
        <thead className="text-stone-400">
          <tr>
            <th className="py-1 font-medium">Item</th>
            <th className="py-1 text-right font-medium">{valueLabel}</th>
          </tr>
        </thead>
        <tbody>
          {data.map((d) => (
            <tr key={d.key} className="border-t border-stone-800">
              <td className="py-1">{d.label}</td>
              <td className="py-1 text-right tabular-nums">
                {d.display}
                {d.detail ? <span className="text-stone-500"> · {d.detail}</span> : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}
