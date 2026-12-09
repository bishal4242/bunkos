import { cn } from "@/lib/cn";

/* Data table ───────────────────────────────────────────────────── */
export type Column<T> = { key: string; header: string; cell: (row: T) => React.ReactNode; align?: "left" | "right"; className?: string };

export function DataTable<T>({ columns, rows, rowKey, empty = "—" }: { columns: Column<T>[]; rows: T[]; rowKey: (row: T) => string; empty?: string }) {
  return (
    <div className="overflow-x-auto rounded-2xl bg-white ring-1 ring-espresso-900/[0.06]">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b hairline text-left text-xs uppercase tracking-wider text-charcoal-500">
            {columns.map((c) => (
              <th key={c.key} scope="col" className={cn("px-4 py-3 font-medium", c.align === "right" && "text-right")}>
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className="px-4 py-10 text-center text-charcoal-500">
                {empty}
              </td>
            </tr>
          ) : (
            rows.map((row) => (
              <tr key={rowKey(row)} className="border-b hairline last:border-0 hover:bg-cream-50">
                {columns.map((c) => (
                  <td key={c.key} className={cn("px-4 py-3 align-middle", c.align === "right" && "tabular text-right", c.className)}>
                    {c.cell(row)}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

/* Bar chart (SVG, no dependency) ───────────────────────────────── */
export function BarChart({
  data,
  format,
  height = 180,
  label,
}: {
  data: { label: string; value: number }[];
  format: (v: number) => string;
  height?: number;
  label: string;
}) {
  const max = Math.max(1, ...data.map((d) => d.value));
  const barW = 100 / Math.max(1, data.length);
  return (
    <figure aria-label={label} className="w-full">
      <svg viewBox={`0 0 100 ${height / 4}`} preserveAspectRatio="none" className="h-[180px] w-full" role="img">
        <title>{label}</title>
        {data.map((d, i) => {
          const h = (d.value / max) * (height / 4 - 2);
          return (
            <rect key={d.label} x={i * barW + barW * 0.18} y={height / 4 - h} width={barW * 0.64} height={h} rx={0.6} className="fill-espresso-700/80 transition-all hover:fill-violet-500">
              <title>{`${d.label} : ${format(d.value)}`}</title>
            </rect>
          );
        })}
      </svg>
      <figcaption className="mt-2 flex justify-between text-[0.65rem] text-charcoal-500">
        {data.map((d, i) => (
          <span key={d.label} className={cn("flex-1 text-center", data.length > 12 && i % 2 === 1 && "invisible")}>
            {d.label}
          </span>
        ))}
      </figcaption>
    </figure>
  );
}
