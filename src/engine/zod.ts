import { z } from "zod";
import { resolve, type Context, type Prop, type Props, type Values } from "./prop";

// One builder validates the props of every component.
export function toZod(props: Props, ctx: Context): z.ZodTypeAny {
  const shape: Record<string, z.ZodTypeAny> = {};
  for (const [name, p] of Object.entries(props)) {
    let s = field(p, ctx);
    if (p.multiple) s = p.required ? z.array(s).min(1, "Add at least one") : z.array(s);
    shape[name] = p.required ? s : s.optional();
  }
  return z.object(shape);
}

function field(p: Prop, ctx: Context): z.ZodTypeAny {
  const { min, max } = p.options ?? {};
  switch (p.type) {
    case "number": {
      let n = z.number();
      if (min !== undefined) n = n.min(min);
      if (max !== undefined) n = n.max(max);
      return n;
    }
    case "boolean":
      return z.boolean();
    case "color":
      return z.string().regex(/^#[0-9a-f]{6}$/i, "Use a hex color");
    case "enum":
    case "key":
    case "set": {
      const allowed = resolve(p, ctx).map((o) => o.value);
      const one = z.custom<string>((v) => allowed.includes(v as string), "Select a value");
      if (p.type !== "set") return one;
      return p.required ? z.array(one).min(1, "Select at least one") : z.array(one);
    }
    case "object":
      return toZod(p.schema ?? {}, ctx);
    case "schemas":
      return z.any().superRefine((v, c) => {
        const variant = p.schemas?.find((s) => s.options.value === v?.kind);
        if (!variant) return c.addIssue({ code: "custom", message: "Unknown type" });
        const r = toZod(variant.schema, ctx).safeParse(v);
        if (!r.success) {
  r.error.issues.forEach((issue) => {
    c.addIssue({
      code: "custom",
      path: issue.path,
      message: issue.message,
    });
  });
}
      });
    default:
      return z.string();
  }
}

export function validate(props: Props, value: Values, ctx: Context): Record<string, string> {
  const r = toZod(props, ctx).safeParse(value);
  return r.success ? {} : Object.fromEntries(r.error.issues.map((i) => [i.path.join("."), i.message]));
}
