export type Values = Record<string, any>;
export type Row = Record<string, string | number>;
export type DataSchema = Record<string, { type: "string" | "number"; label: string }>;
export type Context = { dataSchema: DataSchema };
export type Possible = { label: string; value: string };

export interface Prop {
  type: "string" | "number" | "enum" | "set" | "key" | "date" | "datetime" | "color" | "boolean" | "object" | "schemas";
  multiple?: boolean;
  required?: boolean;
  possibles?: Possible[] | ((ctx: Context) => Possible[]);
  label?: string;
  description?: string;
  options?: { min?: number; max?: number };
  schema?: Props;
  schemas?: { options: { label: string; value: string }; schema: Props }[];
}
export type Props = Record<string, Prop>;

export const keys = ({ dataSchema }: Context) => Object.entries(dataSchema).map(([value, p]) => ({ value, label: p.label }));
export const numberKeys = (ctx: Context) => keys(ctx).filter((k) => ctx.dataSchema[k.value].type === "number");
export const opts = (...values: string[]) => values.map((value) => ({ value, label: value }));
export const resolve = (p: Prop, ctx: Context) => (typeof p.possibles === "function" ? p.possibles(ctx) : p.possibles ?? []);
