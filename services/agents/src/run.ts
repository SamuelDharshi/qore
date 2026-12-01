// The run pipeline. `call` is HTTP in production and in-process in tests.
import { randomBytes } from "node:crypto";
import type { Hex } from "viem";
import { advise, type Advisory, type Bundle, type Exposure, type Role } from "../../../packages/core/src/index.ts";
import type { tasks } from "./crew.ts";

export type Call = <K extends keyof typeof tasks>(
  role: Role,
  task: K,
  input: any,
) => Promise<Awaited<ReturnType<(typeof tasks)[K]>>>;

export interface Run {
  id: Hex;
  /** Absent on runs stored before status existed; those are complete. */
  status?: "running" | "done" | "failed";
  error?: string;
  drillRunning?: "before" | "after";
  drillError?: string;
  createdAt: string;
  address: string;
  userDestination?: string;
  memo?: string;
  exposure: Exposure;
  explanation: string;
  sources: unknown;
  advice: Advisory;
  bundle: Bundle;
  plannerNote: string;
  orders: { from: Role; to: Role; handoff: any }[];
  audits: any[];
  approvals: number;
  /** True only with 2 of 3 auditor signatures and something to sign. */
  signable: boolean;
  ledger?: unknown;
  drills: Record<string, unknown>;
  signed?: { txHash: string; code: number; height?: number };
}

export async function startRun(
  call: Call,
  input: { address: string; destination?: string; memo?: string; id?: Hex },
): Promise<Run> {
  const id = input.id ?? (`0x${randomBytes(32).toString("hex")}` as Hex);
  const root = await call("planner", "root", { runId: id, address: input.address });
  const inv = await call("inventory", "inventory", { runId: id, address: input.address, order: root.order });
  const plan = await call("planner", "plan", {
    runId: id,
    exposure: inv.exposure,
    order: inv.handoff.order,
    rootOrder: root.order,
    userDestination: input.destination,
    memo: input.memo,
  });
  const auditors = ["auditor-a", "auditor-b", "auditor-c"] as const;
  const audits = await Promise.all(
    auditors.map(async (role) => {
      try {
        return await call(role, "audit", {
          runId: id,
          bundle: plan.bundle,
          order: plan.handoffs[role].order,
          parentOrder: inv.handoff.order,
          userDestination: input.destination,
          memo: input.memo,
        });
      } catch (e) {
        return { role, approve: false, problems: [e instanceof Error ? e.message : String(e)], signature: null };
      }
    }),
  );
  const approvals = audits.filter((a) => a.approve && a.signature).length;
  return {
    id,
    createdAt: new Date().toISOString(),
    address: inv.exposure.facts.address,
    userDestination: input.destination,
    memo: input.memo,
    exposure: inv.exposure,
    explanation: inv.explanation,
    sources: inv.sources,
    advice: advise(inv.exposure),
    bundle: plan.bundle,
    plannerNote: plan.plannerNote,
    orders: [
      { from: "planner", to: "inventory", handoff: root },
      { from: "inventory", to: "planner", handoff: inv.handoff },
      ...auditors.map((to) => ({ from: "planner" as const, to, handoff: plan.handoffs[to] })),
    ],
    audits,
    approvals,
    signable: approvals >= 2 && plan.bundle.messages.length > 0,
    drills: {},
  };
}
