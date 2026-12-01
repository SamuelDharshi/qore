// A server-side proxy to the crew's backend. The browser only ever talks to this
// site; the backend's address and the shared secret never reach it.
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const ALLOWED = new Set(["health", "runs", "contract", "drill"]);

const backend = () => (process.env.ORCHESTRATOR_URL ?? "http://127.0.0.1:8800").replace(/\/+$/, "");

async function forward(req: Request, context: { params: Promise<{ path: string[] }> }): Promise<Response> {
  const { path } = await context.params;
  if (!ALLOWED.has(path[0] ?? "")) return json(404, { error: "not found" });

  const headers: Record<string, string> = {};
  const type = req.headers.get("content-type");
  if (type) headers["content-type"] = type;
  if (process.env.EVAC_SHARED_SECRET) headers["x-evac-secret"] = process.env.EVAC_SHARED_SECRET;
  const caller = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (caller) headers["x-evac-client-ip"] = caller;

  try {
    const res = await fetch(`${backend()}/${path.join("/")}${new URL(req.url).search}`, {
      method: req.method,
      headers,
      body: req.method === "GET" || req.method === "HEAD" ? undefined : await req.text(),
      cache: "no-store",
      signal: AbortSignal.timeout(55_000),
    });
    return new Response(await res.text(), {
      status: res.status,
      headers: { "content-type": res.headers.get("content-type") ?? "application/json" },
    });
  } catch {
    // The backend is on a free plan that sleeps when idle: the first call can take a minute.
    return json(502, { error: "The crew is waking up or cannot be reached. Try again in a minute." });
  }
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

export { forward as GET, forward as POST };
