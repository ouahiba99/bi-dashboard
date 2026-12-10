import { keys, type DataSchema, type Props, type Row, type Values } from "./prop";

export const inferSchema = (rows: Row[]): DataSchema =>
  Object.fromEntries(Object.keys(rows[0] ?? {}).map((k) => [k, { label: k, type: rows.every((r) => typeof r[k] === "number") ? ("number" as const) : ("string" as const) }]));

export const queryProps: Props = {
  filterKey: { type: "key", label: "Filter by", possibles: keys },
  filterValue: { type: "string", label: "Contains" },
  groupBy: { type: "key", label: "Group by (sums numbers)", possibles: keys },
  orderBy: { type: "key", label: "Order by", possibles: keys },
  descending: { type: "boolean", label: "Descending" },
  limit: { type: "number", label: "Limit", options: { min: 1 } },
};

export function processData(rows: Row[], q: Values): Row[] {
  let out = rows;
  if (q.filterKey && q.filterValue) out = out.filter((r) => String(r[q.filterKey]).toLowerCase().includes(q.filterValue.toLowerCase()));
  if (q.groupBy) {
    const numbers = Object.entries(inferSchema(rows)).filter(([k, p]) => p.type === "number" && k !== q.groupBy);
    const groups = new Map<string | number, Row>();
    for (const r of out) {
      const g = groups.get(r[q.groupBy]) ?? { [q.groupBy]: r[q.groupBy] };
      for (const [k] of numbers) g[k] = Number(g[k] ?? 0) + Number(r[k]);
      groups.set(r[q.groupBy], g);
    }
    out = [...groups.values()];
  }
  const by: string | undefined = q.orderBy;
  if (by) out = [...out].sort((a, b) => (a[by] > b[by] ? 1 : a[by] < b[by] ? -1 : 0) * (q.descending ? -1 : 1));
  return q.limit ? out.slice(0, q.limit) : out;
}
