import { createServer, type IncomingHttpHeaders, type IncomingMessage } from "node:http";
import { parse, stringify } from "../../../packages/core/src/wire.ts";
import { HttpError } from "./limits.ts";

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

export interface RequestInfo {
  headers: IncomingHttpHeaders;
  remoteAddress: string;
}

export function serve(
  port: number,
  handler: (method: string, path: string, body: any, info: RequestInfo) => Promise<unknown>,
) {
  const host = process.env.HOST ?? "127.0.0.1";
  createServer(async (req, res) => {
    const send = (status: number, value: unknown) => {
      // After an error the request body may be only partly read (for example one that is too
      // large), so the connection is closed instead of being reused for the next request.
      res.writeHead(status, status >= 400 ? { "content-type": "application/json", connection: "close" } : { "content-type": "application/json" });
      res.end(stringify(value));
    };
    try {
      // A JSON content type forces a CORS preflight, which is never answered.
      if (req.method === "POST" && !req.headers["content-type"]?.startsWith("application/json")) {
        return send(415, { error: "send application/json" });
      }
      const info = { headers: req.headers, remoteAddress: req.socket.remoteAddress ?? "unknown" };
      send(200, await handler(req.method ?? "GET", req.url ?? "/", await readBody(req), info));
    } catch (e) {
      send(e instanceof HttpError ? e.status : 400, { error: e instanceof Error ? e.message : String(e) });
    }
  }).listen(port, host, () => console.log(`listening on ${host}:${port}`));
}
