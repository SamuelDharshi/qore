// pnpm exec tsx --env-file=.env scripts/list-models.ts
// Lists model names each configured key can use. Prints names only, never keys.
const show = async (label: string, url: string, headers: Record<string, string>, pick: (b: any) => string[]) => {
  try {
    const res = await fetch(url, { headers, signal: AbortSignal.timeout(30_000) });
    if (!res.ok) return console.log(`${label}: HTTP ${res.status} ${(await res.text()).slice(0, 160)}`);
    console.log(`${label}: ${pick(await res.json()).slice(0, 40).join(", ")}`);
  } catch (e) {
    console.log(`${label}: ${e instanceof Error ? e.message : e}`);
  }
};

if (process.env.OPENAI_API_KEY) {
  await show("openai", `${process.env.OPENAI_BASE_URL || "https://api.openai.com/v1"}/models`, { authorization: `Bearer ${process.env.OPENAI_API_KEY}` }, (b) =>
    (b.data as { id: string }[]).map((m) => m.id).filter((id) => /gpt|llama|o\d|mixtral|qwen|gemma/i.test(id)).sort(),
  );
}
if (process.env.GEMINI_API_KEY) {
  await show("google", "https://generativelanguage.googleapis.com/v1beta/models?pageSize=100", { "x-goog-api-key": process.env.GEMINI_API_KEY }, (b) =>
    (b.models as { name: string; supportedGenerationMethods?: string[] }[])
      .filter((m) => m.supportedGenerationMethods?.includes("generateContent"))
      .map((m) => m.name.replace("models/", "")),
  );
}

export {};
