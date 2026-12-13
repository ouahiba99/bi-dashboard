import type { EChartsOption } from "echarts";
import { useMemo, type ReactNode } from "react";
import { keys, numberKeys, opts, type Prop, type Props, type Row, type Values } from "../engine/prop";
import { EChart } from "./EChart";

const y: Prop = { type: "key", label: "Values", required: true, possibles: numberKeys };
const text: Prop = { type: "string" };
const color: Prop = { type: "color" };

const chartProps: Props = {
  title: { type: "object", schema: { text, subtext: text } },
  xAxis: { type: "object", label: "X axis", required: true, schema: { data: { type: "key", label: "Category", required: true, possibles: keys }, name: text } },
  yAxis: { type: "object", label: "Y axis", schema: { name: text, min: { type: "number" } } },
  legend: { type: "object", schema: { show: { type: "boolean" } } },
  tooltip: { type: "object", schema: { trigger: { type: "enum", possibles: opts("axis", "item") }, axisPointer: { type: "enum", possibles: opts("line", "shadow", "cross") } } },
  series: {
    type: "schemas", multiple: true, required: true,
    schemas: [
      { options: { label: "Bar", value: "bar" }, schema: { y, stack: text, color } },
      { options: { label: "Line", value: "line" }, schema: { y, smooth: { type: "boolean" }, color } },
      { options: { label: "Pie", value: "pie" }, schema: { y, radius: { type: "number", label: "Radius (%)", options: { min: 10, max: 100 } } } },
    ],
  },
};

function toOption(c: Values, rows: Row[]): EChartsOption {
  const names = rows.map((r) => String(r[c.xAxis.data]));
  const cartesian = c.series.some((s: Values) => s.kind !== "pie");
  return {
    title: c.title,
    legend: { show: c.legend?.show, bottom: 0 },
    tooltip: { trigger: c.tooltip?.trigger ?? "item", axisPointer: { type: c.tooltip?.axisPointer ?? "line" } },
    xAxis: cartesian ? { type: "category", data: names, name: c.xAxis.name } : undefined,
    yAxis: cartesian ? { type: "value", ...c.yAxis } : undefined,
    series: c.series.map((s: Values) =>
      s.kind === "pie"
        ? { type: "pie", name: s.y, radius: `${s.radius ?? (cartesian ? 22 : 65)}%`, center: cartesian ? ["82%", "22%"] : ["50%", "52%"], data: rows.map((r, i) => ({ name: names[i], value: r[s.y] })) }
        : { type: s.kind, name: s.y, stack: s.stack, smooth: s.smooth, itemStyle: s.color ? { color: s.color } : undefined, data: rows.map((r) => r[s.y]) },
    ),
  } as EChartsOption;
}

function Chart({ config, rows }: { config: Values; rows: Row[] }) {
  const option = useMemo(() => toOption(config, rows), [config, rows]);
  return <EChart option={option} label={config.title?.text ?? "Chart"} />;
}

function Table({ config, rows }: { config: Values; rows: Row[] }) {
  const columns: string[] = config.columns;
  return (
    <div className="scroll">
      <table className={config.striped ? "striped" : ""}>
        <thead><tr>{columns.map((c) => <th key={c}>{c}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i}>{columns.map((c) => <td key={c}>{r[c]}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

type Entry = { label: string; props: Props; render: (config: Values, rows: Row[]) => ReactNode };

// Add a component here: its form and validation come from its props.
export const registry: Record<string, Entry> = {
  chart: { label: "Chart", props: chartProps, render: (config, rows) => <Chart config={config} rows={rows} /> },
  table: {
    label: "Table",
    props: { columns: { type: "set", required: true, possibles: keys }, striped: { type: "boolean" } },
    render: (config, rows) => <Table config={config} rows={rows} />,
  },
};
