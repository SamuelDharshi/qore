// Passes messages between agent processes, stores run files and records the
// on-chain results. Holds no key that can move user funds.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import type { Hex } from "viem";
import {
  ZERO_ADDRESS,
  anchor,
  deployment,
  loadAccount,
  parse,
  rest,
  stringify,
  type Role,
} from "../../../packages/core/src/index.ts";
import { PORTS } from "./crew.ts";
import { serve } from "./http.ts";
import { startRun, type Call, type Run } from "./run.ts";

const call: Call = async (role: Role, task, input) => {
  const base =
    process.env[`AGENT_URL_${role.toUpperCase().replace("-", "_")}`] ?? `http://127.0.0.1:${PORTS[role]}`;
  const res = await fetch(`${base}/${task}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: stringify(input),
    signal: AbortSignal.timeout(300_000),
  });
  const body = parse(await res.text());
  if (!res.ok) throw new Error(`${role}: ${body.error}`);
  return body;
};

const DIR = "runs";
mkdirSync(DIR, { recursive: true });
const file = (id: string) => {
  if (!/^0x[0-9a-f]{64}$/.test(id)) throw new Error("bad run id");
  return `${DIR}/${id}.json`;
};
const save = (run: Run) => writeFileSync(file(run.id), stringify(run, 1));
const load = (id: string): Run => {
  if (!existsSync(file(id))) throw new Error("no such run");
  return parse<Run>(readFileSync(file(id), "utf8"));
};

serve(Number(process.env.PORT ?? 8800), async (method, path, body) => {
  if (method === "GET" && path === "/health") return { ok: true, deployed: !!deployment() };
  if (method === "POST" && path === "/runs") {
    // `simulateFooledInto` is a test hook: it is not passed through from HTTP.
    const run = await startRun(call, { address: body.address, destination: body.destination, memo: body.memo });
    if (deployment() && run.bundle.messages.length) {
      const sigs = ["auditor-a", "auditor-b", "auditor-c"].map(
        (r) => (run.audits.find((a) => a.role === r)?.signature ?? "0x") as Hex,
      );
      run.ledger = await anchor(await loadAccount("planner"), "approvePlan", [
        run.id,
        run.bundle.planHash,
        run.bundle.destination?.evm ?? ZERO_ADDRESS,
        sigs,
      ]);
    }
    save(run);
    return run;
  }
  if (method === "POST" && path === "/contract/scan") {
    return call("patcher", "scan", { source: String(body.source ?? "") });
  }

  if (method === "POST" && path === "/contract/patch") {
    return call("patcher", "patch", { source: String(body.source ?? ""), guardian: String(body.guardian ?? "") });
  }

  const m = /^\/runs\/(0x[0-9a-f]{64})(\/drill|\/signed)?$/.exec(path);
  if (!m) throw new Error("not found");
  const run = load(m[1]!);
  if (method === "GET" && !m[2]) return run;
  if (method === "POST" && m[2] === "/drill") {
    const phase = body.phase === "after" ? "after" : "before";
    if (phase === "after" && run.signed?.code !== 0) throw new Error("sign the bundle first");
    run.drills[phase] = await call("drill", "drill", { runId: run.id, phase, exposure: run.exposure });
    save(run);
    return run;
  }
  if (method === "POST" && m[2] === "/signed") {
    const txHash = String(body.txHash ?? "").toUpperCase();
    if (!/^[0-9A-F]{64}$/.test(txHash)) throw new Error("bad tx hash");
    // Record what the chain says, not what the browser says.
    const tx = await rest<{
      tx: { body: { messages: Record<string, unknown>[] } };
      tx_response: { code: number; height: string };
    }>(`/cosmos/tx/v1beta1/txs/${txHash}`);
    if (!tx) throw new Error("that transaction is not on chain yet");
    const sent = tx.tx.body.messages;
    const sameTypes = sent.map((x) => x["@type"]).join() === run.bundle.messages.map((x) => x.typeUrl).join();
    const mine = sent.every((x) => [x.sender, x.granter, x.from_address].includes(run.address));
    if (!sameTypes || !mine) throw new Error("that transaction is not this run's bundle");
    run.signed = { txHash, code: tx.tx_response.code, height: Number(tx.tx_response.height) };
    save(run);
    return run;
  }
  throw new Error("not found");
});
