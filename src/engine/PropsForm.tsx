import { useState } from "react";
import { resolve, type Context, type Prop, type Props, type Values } from "./prop";

type Shared = { ctx: Context; errors: Record<string, string> };
type FieldProps = Shared & { prop: Prop; label: string; path: string; value: any; set: (v: unknown) => void };

export function PropsForm({ props, value, onChange, path = "", ...shared }: Shared & { props: Props; value: Values; onChange: (v: Values) => void; path?: string }) {
  return (
    <>
      {Object.entries(props).map(([name, p]) => (
        <Field key={name} {...shared} prop={p} label={p.label ?? name} path={path + name} value={value[name]} set={(v) => onChange({ ...value, [name]: v })} />
      ))}
    </>
  );
}

function Field(f: FieldProps) {
  const { prop: p, label, path, value, set, ctx, errors } = f;
  if (p.type === "object")
    return (
      <details open={p.required}>
        <summary>{label}</summary>
        <PropsForm props={p.schema!} value={value ?? {}} onChange={set} path={`${path}.`} ctx={ctx} errors={errors} />
      </details>
    );
  if (p.type === "schemas") return <Schemas {...f} />;

  const options = resolve(p, ctx).map((o) => <option key={o.value} value={o.value}>{o.label}</option>);
  let input;
  if (p.type === "boolean") input = <input type="checkbox" checked={!!value} onChange={(e) => set(e.target.checked)} />;
  else if (p.type === "enum" || p.type === "key")
    input = <select value={value ?? ""} onChange={(e) => set(e.target.value || undefined)}><option value="">None</option>{options}</select>;
  else if (p.type === "set")
    input = <select multiple value={value ?? []} onChange={(e) => set([...e.target.selectedOptions].map((o) => o.value))}>{options}</select>;
  else
    input = (
      <input
        type={p.type === "date" || p.type === "color" ? p.type : p.type === "datetime" ? "datetime-local" : "text"}
        defaultValue={value ?? ""}
        onChange={(e) => {
          const raw = e.target.value;
          set(raw === "" ? undefined : p.type === "number" && Number.isFinite(Number(raw)) ? Number(raw) : raw);
        }}
      />
    );
  return <label title={p.description}>{label}{input}{errors[path] && <em>{errors[path]}</em>}</label>;
}

function Schemas({ prop, label, path, value = [], set, ctx, errors }: FieldProps) {
  const variants = prop.schemas!;
  const [kind, setKind] = useState(variants[0].options.value);
  const list: Values[] = value;
  return (
    <fieldset>
      <legend>{label}</legend>
      <select aria-label="Select a schema" value={kind} onChange={(e) => setKind(e.target.value)}>
        {variants.map((v) => <option key={v.options.value} value={v.options.value}>{v.options.label}</option>)}
      </select>
      <button onClick={() => set([...list, { kind }])}>Add</button>
      {list.map((item, i) => {
        const v = variants.find((x) => x.options.value === item.kind)!;
        return (
          <details open key={`${i}-${list.length}`}>
            <summary>{v.options.label} {i + 1}</summary>
            <PropsForm props={v.schema} value={item} onChange={(next) => set(list.map((x, j) => (j === i ? next : x)))} path={`${path}.${i}.`} ctx={ctx} errors={errors} />
            <button onClick={() => set(list.filter((_, j) => j !== i))}>Remove</button>
          </details>
        );
      })}
      {errors[path] && <em>{errors[path]}</em>}
    </fieldset>
  );
}
