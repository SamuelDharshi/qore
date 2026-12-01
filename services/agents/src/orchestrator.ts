// Passes messages between agents, stores run files and records the on-chain
// results. Holds no key that can move user funds.
//
// Local development: every agent is its own process, reached over HTTP.
// A small host (EVAC_INPROCESS=1): the same agent code runs inside this process,
// each with its own key, so the service fits a free instance.
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import type { Hex } from "viem";
import {
  ZERO_ADDRESS,
  anchor,
  deployment,
  loadAccount,
  normaliseAddress,
  parse,
  rest,
  stringify,
  type Role,
} from "../../../packages/core/src/index.ts";
import { PORTS, TASK_ROLES, liveContext, loadDirectory, tasks, type AgentContext } from "./crew.ts";
import { serve } from "./http.ts";
import { HttpError, createLimiter, sameSecret } from "./limits.ts";
import { startRun, type Call, type Run } from "./run.ts";
import { ensureCrewWindows, windowIsHealthy } from "./windows.ts";

/** Below this a crew account can afford only a couple of ledger transactions. */
const LOW_FUNDS_UQOR = 2_000_000n;

const SECRET = process.env.EVAC_SHARED_SECRET;
const LIMIT = process.env.EVAC_RATE_LIMIT === "1";
const RUNS_PER_HOUR = Number(process.env.EVAC_RUNS_PER_HOUR ?? 4);
const DRILLS_PER_HOUR = Number(process.env.EVAC_DRILLS_PER_HOUR ?? 2);
/** Every scan sends about six ledger transactions from the crew's own testnet funds. */
const RUNS_PER_DAY = Number(process.env.EVAC_RUNS_PER_DAY ?? 60);
/** The planner pays for most of a scan's transactions; below this it will not start another. */
const MIN_RUN_UQOR = 1_000_000n;
const PATCHES_PER_HOUR = Number(process.env.EVAC_PATCHES_PER_HOUR ?? 2);
const MAX_CONCURRENT = Number(process.env.EVAC_MAX_CONCURRENT ?? 2);
const inProcess = process.env.EVAC_INPROCESS === "1";

const limiter = createLimiter();
let running = 0;

const contexts = new Map<Role, Promise<AgentContext>>();
const call = (async (role: Role, task: keyof typeof tasks, input: unknown) => {
  if (inProcess) {
    if (!TASK_ROLES[task].includes(role)) throw new Error(`${role} does not do "${task}"`);
    if (!contexts.has(role)) contexts.set(role, liveContext(role));
    const ctx = await contexts.get(role)!;
    // through the wire format, exactly as between processes
    return parse(stringify(await tasks[task](ctx, parse(stringify(input)) as never)));
  }
  const base =
    process.env[`AGENT_URL_${role.toUpperCase().replace("-", "_")}`] ?? `http://127.0.0.1:${PORTS[role]}`;
  const res = await fetch(`${base}/${task}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: stringify(input),
    signal: AbortSignal.timeout(300_000),
  });
  const body = parse(await res.text());
  if (!res.ok) {
    console.error(`[${role}/${task}] ${body.error}`);
    throw new Error(body.error);
  }
  return body;
}) as Call;

const DIR = "runs";
mkdirSync(DIR, { recursive: true });
const file = (id: string) => {
  if (!/^0x[0-9a-f]{64}$/.test(id)) throw new Error("bad run id");
  return `${DIR}/${id}.json`;
};
const save = (run: Partial<Run> & { id: Hex }) => writeFileSync(file(run.id), stringify(run, 1));
const load = (id: string): Run => {
  if (!existsSync(file(id))) throw new Error("no such run");
  return parse<Run>(readFileSync(file(id), "utf8"));
};
const newId = () => `0x${randomBytes(32).toString("hex")}` as Hex;
const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Runs the crew, then asks the ledger to approve the plan if two auditors signed. */
async function prepareChain() {
  try {
    const opened = await ensureCrewWindows();
    if (opened.length) console.log(`reopened EVM windows: ${opened.join(", ")}`);
  } catch (e) {
    console.error("could not prepare the crew's EVM windows:", message(e));
    throw new Error("The crew could not prepare its chain access. Please try again later.");
  }
}

async function execute(input: { address: string; destination?: string; memo?: string }, id?: Hex): Promise<Run> {
  await prepareChain();
  const run = await startRun(call, { ...input, id });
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
  run.status = "done";
  save(run);
  return run;
}

/** Work that runs after the HTTP answer has gone out. Never throws. */
function inBackground(work: () => Promise<void>, onError: (e: unknown) => void) {
  running++;
  work()
    .catch((e) => {
      console.error("background work failed:", message(e));
      onError(e);
    })
    .finally(() => {
      running--;
    });
}

// The crew spends its own testnet funds on every scan. Stop before they run out,
// and cap the total per day, so a flood of requests cannot drain them.
let day = "";
let runsToday = 0;
const countRun = () => {
  const today = new Date().toISOString().slice(0, 10);
  if (today !== day) {
    day = today;
    runsToday = 0;
  }
  if (LIMIT && runsToday >= RUNS_PER_DAY) {
    throw new HttpError(429, "This service has reached its scan limit for today. Please try again tomorrow.");
  }
  runsToday++;
};

let fundsCheckedAt = 0;
let fundsOk = true;
async function requireFunds() {
  if (Date.now() - fundsCheckedAt >= 60_000) {
    try {
      const planner = (await loadDirectory()).planner?.cosmos;
      if (planner) {
        const b = await rest<{ balances: { denom: string; amount: string }[] }>(`/cosmos/bank/v1beta1/balances/${planner}`);
        fundsOk = BigInt(b?.balances.find((x) => x.denom === "uqor")?.amount ?? "0") >= MIN_RUN_UQOR;
        fundsCheckedAt = Date.now();
      }
    } catch {
      return; // cannot tell, so do not block
    }
  }
  if (!fundsOk) throw new HttpError(503, "The crew is out of testnet funds, so it cannot scan right now. Please try again later.");
}

const reserve = () => {
  if (running >= MAX_CONCURRENT) throw new HttpError(429, "The crew is busy with other scans. Try again in a minute.");
};

serve(Number(process.env.PORT ?? 8800), async (method, path, body, info) => {
  const route = path.split("?")[0]!;
  const open = route === "/health"; // a platform's health check carries no secret
  if (!open && SECRET && !sameSecret(info.headers["x-evac-secret"], SECRET)) throw new HttpError(401, "unauthorized");
  // Behind the web app's proxy the caller's address is passed along, and trusted only with the secret.
  const client = SECRET ? String(info.headers["x-evac-client-ip"] ?? "unknown") : info.remoteAddress;
  const limit = (kind: string, max: number) => LIMIT && limiter(`${kind}:${client}`, max, 3_600_000);

  if (method === "GET" && route === "/health") {
    // A crew account that cannot cover a transaction's reserved gas makes ledger calls fail.
    const lowFunds: string[] = [];
    const lowWindow: string[] = [];
    try {
      const directory = await loadDirectory();
      for (const role of ["planner", "inventory", "drill", "patcher"] as const) {
        const address = directory[role]?.cosmos;
        if (!address) continue;
        const b = await rest<{ balances: { denom: string; amount: string }[] }>(`/cosmos/bank/v1beta1/balances/${address}`);
        const uqor = BigInt(b?.balances.find((x) => x.denom === "uqor")?.amount ?? "0");
        if (uqor < LOW_FUNDS_UQOR) lowFunds.push(role);
        // each run spends about six transactions from a crew account's EVM window
        const w = await rest<{ live: boolean; remaining_txs: string; remaining_blocks: string }>(`/qorechain/pqc/v1/evm_window/${address}`);
        if (!windowIsHealthy(w)) lowWindow.push(role);
      }
    } catch {
      // no keys on this host (for example a read-only deployment): nothing to report
    }
    return { ok: true, deployed: !!deployment(), lowFunds, lowWindow, agents: inProcess ? "in-process" : "separate processes" };
  }

  if (method === "POST" && route === "/runs") {
    // Validate first, so bad input never reaches an agent or costs a chain transaction.
    normaliseAddress(body.address);
    if (body.destination) normaliseAddress(body.destination);
    if (body.memo !== undefined && typeof body.memo !== "string") throw new Error("the account note must be text");
    const input = { address: body.address as string, destination: body.destination as string | undefined, memo: body.memo as string | undefined };
    limit("runs", RUNS_PER_HOUR);
    await requireFunds();
    countRun();
    reserve();
    if (body.async === true) {
      // Start now, answer now, finish later: free hosts and proxies cut long requests.
      const id = newId();
      save({ id, status: "running", address: normaliseAddress(input.address).cosmos } as Partial<Run> & { id: Hex });
      inBackground(
        () => execute(input, id).then(() => undefined),
        (e) => save({ id, status: "failed", error: message(e) }),
      );
      return { id, status: "running" };
    }
    running++;
    try {
      return await execute(input);
    } finally {
      running--;
    }
  }
  if (method === "GET" && route === "/drill/last") {
    if (!existsSync("deployments/drill.json")) throw new Error("no drill has been run yet");
    return JSON.parse(readFileSync("deployments/drill.json", "utf8"));
  }
  if (method === "POST" && route === "/contract/scan") {
    return call("patcher", "scan", { source: String(body.source ?? "") });
  }
  if (method === "POST" && route === "/contract/patch") {
    limit("patch", PATCHES_PER_HOUR);
    return call("patcher", "patch", { source: String(body.source ?? ""), guardian: String(body.guardian ?? "") });
  }

  const m = /^\/runs\/(0x[0-9a-f]{64})(\/drill|\/signed)?$/.exec(route);
  if (!m) throw new Error("not found");
  const id = m[1] as Hex;
  const run = load(id);
  if (method === "GET" && !m[2]) return run;
  if (method === "POST" && m[2] === "/drill") {
    const phase = body.phase === "after" ? "after" : "before";
    if (run.status === "running") throw new Error("this scan is still running");
    if (run.drillRunning) throw new HttpError(429, `the ${run.drillRunning} drill is still running`);
    if (phase === "after" && run.signed?.code !== 0) throw new Error("sign the bundle first");
    limit("drills", DRILLS_PER_HOUR);
    reserve();
    const runDrill = async () => {
      await prepareChain();
      return call("drill", "drill", { runId: id, phase, exposure: run.exposure });
    };
    if (body.async === true) {
      save({ ...run, drillRunning: phase, drillError: undefined });
      inBackground(
        async () => {
          const result = await runDrill();
          const current = load(id);
          save({ ...current, drills: { ...current.drills, [phase]: result }, drillRunning: undefined });
        },
        (e) => save({ ...load(id), drillRunning: undefined, drillError: message(e) }),
      );
      return { ...run, drillRunning: phase };
    }
    running++;
    try {
      run.drills[phase] = await runDrill();
    } finally {
      running--;
    }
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
