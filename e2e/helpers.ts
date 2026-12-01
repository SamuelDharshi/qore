// Shared helpers. Everything here talks to the real system: the web app's API
// proxy, QoreChain's REST and EVM endpoints, and files the product itself wrote.
import { test as base, expect } from "@playwright/test";
import { randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

export { expect };

export const BASE = process.env.E2E_BASE_URL ?? "http://localhost:3000";
export const WRITE = process.env.E2E_ALLOW_CHAIN_WRITES === "1";
export const REST = process.env.QORE_REST_URL ?? "https://api-testnet.qore.host";
export const EVM_RPC = process.env.QORE_EVM_RPC_URL ?? "https://evm-testnet.qore.host";
export const EXPLORER = "https://explore.qore.network";
/** keccak256("Refused(bytes32,address,uint8)") */
export const REFUSED_TOPIC = "0x149d9beb4aab47f5a816c431048f78652196dc76f368e8cda65fbc602c10cf70";

// Public testnet addresses of accounts this project owns (see README, section 10).
export const TWIN = "qor1dn36y662n0p7qjnlxq6e936zlqkxs56ndf2adx";
export const OWNER = "qor1a0t2e3hhn8xt8emrx8y5r0thhxv8w2g3r8merw";

export const readJson = <T = any>(path: string): T => JSON.parse(readFileSync(path, "utf8")) as T;
export const deployments = () => readJson<{ chainId: number; ledger: string; factory: string; transactions: Record<string, string> }>("deployments/diana.json");
export const lastDrill = () => readJson("deployments/drill.json");

/** A fresh address with no account and no post-quantum key on chain. */
export const stranger = () => `0x${randomBytes(20).toString("hex")}`;

const STATE = "e2e/.state.json";
/** Registers a run so the teardown deletes its file from the real store. */
export function track(id: string) {
  const state = JSON.parse(readFileSync(STATE, "utf8"));
  state.runs.push(id);
  writeFileSync(STATE, JSON.stringify(state));
}

// The orchestrator sends bigints as {"$big": "123"}.
const reviver = (_k: string, v: any) => (v && typeof v === "object" && typeof v.$big === "string" ? BigInt(v.$big) : v);
const parse = (text: string) => {
  try {
    return JSON.parse(text, reviver);
  } catch {
    return undefined;
  }
};

export interface ApiResult<T = any> {
  status: number;
  body: T;
  text: string;
}

/** A real HTTP call to the orchestrator through the web app's proxy. */
export async function api<T = any>(path: string, opts: { method?: string; json?: unknown; raw?: string; contentType?: string } = {}): Promise<ApiResult<T>> {
  const method = opts.method ?? (opts.json !== undefined || opts.raw !== undefined ? "POST" : "GET");
  const res = await fetch(`${BASE}/api${path}`, {
    method,
    headers: method === "POST" ? { "content-type": opts.contentType ?? "application/json" } : undefined,
    body: opts.raw ?? (opts.json !== undefined ? JSON.stringify(opts.json) : undefined),
  });
  const text = await res.text();
  return { status: res.status, text, body: parse(text) as T };
}

/**
 * Starts a real crew run the way the app does: start, then read until it is finished.
 * A scan takes a minute or more, longer than a proxy or a free host holds one request.
 */
export async function startRun(address: string, destination?: string, memo?: string) {
  const started = await api("/runs", { json: { address, destination, memo, async: true } });
  expect(started.status, `crew run failed to start: ${started.text.slice(0, 300)}`).toBe(200);
  track(started.body.id);
  for (let i = 0; i < 240; i++) {
    const res = await api(`/runs/${started.body.id}`);
    if (res.status === 200 && res.body.status !== "running") {
      expect(res.body.status, `crew run failed: ${res.body.error}`).not.toBe("failed");
      return res.body;
    }
    await new Promise((resolve) => setTimeout(resolve, 2500));
  }
  throw new Error("the crew took too long");
}

export async function rest<T = any>(path: string): Promise<T | undefined> {
  const res = await fetch(`${REST}${path}`);
  if (res.status === 404) return undefined;
  expect(res.ok, `REST ${path} -> HTTP ${res.status}`).toBe(true);
  return (await res.json()) as T;
}

export async function rpc<T = any>(method: string, params: unknown[] = []): Promise<T> {
  const res = await fetch(EVM_RPC, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  const body = (await res.json()) as { result: T; error?: { message: string } };
  expect(body.error, `${method}: ${body.error?.message}`).toBeUndefined();
  return body.result;
}

export const receipt = (hash: string) => rpc<any>("eth_getTransactionReceipt", [hash]);

/** Same formatting the meter uses in the UI. */
export const qor = (uqor: bigint) => `${(Number(uqor) / 1e6).toLocaleString("en-US", { maximumFractionDigits: 6 })} QOR`;

export interface Fixtures {
  /** One real crew run on the twin with the owner as destination. Shared by the whole worker. */
  liveRun: any;
  /** One real crew run whose destination has no post-quantum key. */
  plantedRun: any;
}

// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export const test = base.extend<{}, Fixtures>({
  liveRun: [
    async ({}, use: (value: any) => Promise<void>) => {
      await use(await startRun(TWIN, OWNER));
    },
    { scope: "worker", timeout: 600_000 },
  ],
  plantedRun: [
    async ({}, use: (value: any) => Promise<void>) => {
      await use(await startRun(TWIN, stranger()));
    },
    { scope: "worker", timeout: 600_000 },
  ],
});
