// JSON that keeps bigints, for agent-to-agent calls and run files.
export const stringify = (value: unknown, space?: number): string =>
  JSON.stringify(value, (_k, v) => (typeof v === "bigint" ? { $big: v.toString() } : v), space);

export const parse = <T = any>(text: string): T =>
  JSON.parse(text, (_k, v) => (v && typeof v === "object" && typeof v.$big === "string" ? BigInt(v.$big) : v)) as T;
