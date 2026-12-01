import { createServer, type IncomingMessage } from "node:http";
import { parse, stringify } from "../../../packages/core/src/wire.ts";

async function readBody(req: IncomingMessage): Promise<any> {
  let size = 0;
  const chunks: Buffer[] = [];
  for await (const c of req) {
    size += c.length;
    if (size > 2_000_000) throw new Error("request too large");
    chunks.push(c as Buffer);
  }
  return chunks.length ? parse(Buffer.concat(chunks).toString("utf8")) : {};
}

export function serve(port: number, handler: (method: string, path: string, body: any) => Promise<unknown>) {
  const host = process.env.HOST ?? "127.0.0.1";
  createServer(async (req, res) => {
    const send = (status: number, value: unknown) => {
      res.writeHead(status, { "content-type": "application/json" });
      res.end(stringify(value));
    };
    try {
      // A JSON content type forces a CORS preflight, which is never answered.
      if (req.method === "POST" && !req.headers["content-type"]?.startsWith("application/json")) {
        return send(415, { error: "send application/json" });
      }
      send(200, await handler(req.method ?? "GET", req.url ?? "/", await readBody(req)));
    } catch (e) {
      send(400, { error: e instanceof Error ? e.message : String(e) });
    }
  }).listen(port, host, () => console.log(`listening on ${host}:${port}`));
}
