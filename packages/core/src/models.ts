// Three model families behind one interface. Configure with
// MODEL_A / MODEL_B / MODEL_C = "anthropic:<id>" | "openai:<id>" | "google:<id>".
// A missing key or any error means "abstain", never "approve".
import Anthropic from "@anthropic-ai/sdk";

export interface Verdict {
  approve: boolean;
  reason: string;
  model: string;
  abstained?: boolean;
}

const SCHEMA = {
  type: "object",
  properties: { approve: { type: "boolean" }, reason: { type: "string" } },
  required: ["approve", "reason"],
  additionalProperties: false,
} as const;

export async function askJson(spec: string, system: string, user: string, schema: object = SCHEMA): Promise<unknown> {
  const [provider, ...rest] = spec.split(":");
  const model = rest.join(":");
  if (!model) throw new Error(`model spec "${spec}" should look like provider:model`);

  if (provider === "anthropic") {
    const client = new Anthropic();
    const res = await client.beta.messages.create({
      model,
      max_tokens: 8000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system,
      messages: [{ role: "user", content: user }],
      output_config: { effort: "medium", format: { type: "json_schema", schema: schema as Record<string, unknown> } },
    });
    if (res.stop_reason !== "end_turn") throw new Error(`stopped: ${res.stop_reason}`);
    const text = res.content.map((b) => (b.type === "text" ? b.text : "")).join("");
    return JSON.parse(text);
  }

  const post = async (url: string, headers: Record<string, string>, body: unknown) => {
    // Retry server-side hiccups (500/502/503/504) and timeouts; a 4xx is final.
    for (let attempt = 0; ; attempt++) {
      let res: Response;
      try {
        res = await fetch(url, {
          method: "POST",
          headers: { "content-type": "application/json", ...headers },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(90_000),
        });
      } catch (e) {
        if (attempt < 3) continue;
        throw e;
      }
      if (res.ok) return (await res.json()) as any;
      if (attempt < 5 && [500, 502, 503, 504].includes(res.status)) {
        await new Promise((r) => setTimeout(r, 3000 * (attempt + 1)));
        continue;
      }
      // Free-tier rate limits clear within a minute. Out-of-credit 429s say so, and are final.
      if (res.status === 429 && attempt < 3) {
        const text = await res.clone().text();
        if (!/credit|billing details|insufficient/i.test(text) || /rate-limit/i.test(text)) {
          await new Promise((r) => setTimeout(r, 20_000));
          continue;
        }
      }
      const detail = (await res.text().catch(() => "")).replace(/\s+/g, " ").slice(0, 200);
      throw new Error(`${provider} HTTP ${res.status} ${detail}`);
    }
  };

  if (provider === "openai") {
    const key = process.env.OPENAI_API_KEY;
    if (!key) throw new Error("OPENAI_API_KEY is not set");
    const base = process.env.OPENAI_BASE_URL || "https://api.openai.com/v1";
    const res = await post(`${base}/chat/completions`, { authorization: `Bearer ${key}` }, {
      model,
      messages: [
        { role: "system", content: `${system}\nReply with JSON matching: ${JSON.stringify(schema)}` },
        { role: "user", content: user },
      ],
      response_format: { type: "json_object" },
    });
    return parseModelJson(res.choices[0].message.content);
  }

  if (provider === "google") {
    const key = process.env.GEMINI_API_KEY;
    if (!key) throw new Error("GEMINI_API_KEY is not set");
    const res = await post(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      { "x-goog-api-key": key },
      {
        systemInstruction: { parts: [{ text: `${system}\nReply with JSON matching: ${JSON.stringify(schema)}` }] },
        contents: [{ role: "user", parts: [{ text: user }] }],
        generationConfig: { responseMimeType: "application/json" },
      },
    );
    return parseModelJson((res.candidates[0].content.parts as { text?: string }[]).map((p) => p.text ?? "").join(""));
  }
  throw new Error(`unknown model provider "${provider}"`);
}

/** Some models wrap the JSON in prose. Take the last well-formed object in the reply. */
export function parseModelJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    for (let end = text.lastIndexOf("}"); end >= 0; end = text.lastIndexOf("}", end - 1)) {
      for (let start = text.lastIndexOf("{", end); start >= 0; start = text.lastIndexOf("{", start - 1)) {
        try {
          return JSON.parse(text.slice(start, end + 1));
        } catch {
          /* try a wider or earlier object */
        }
      }
    }
    throw new Error("the model did not return JSON");
  }
}

export async function auditVerdict(spec: string | undefined, system: string, user: string): Promise<Verdict> {
  if (!spec) return { approve: false, reason: "no model configured", model: "none", abstained: true };
  try {
    const out = (await askJson(spec, system, user)) as { approve?: unknown; reason?: unknown };
    return { approve: out.approve === true, reason: String(out.reason ?? ""), model: spec };
  } catch (e) {
    return { approve: false, reason: e instanceof Error ? e.message : String(e), model: spec, abstained: true };
  }
}
