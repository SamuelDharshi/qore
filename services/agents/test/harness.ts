// An in-process crew with real ML-DSA-87 keys and a fake chain. Used by the
// tests and by scripts/injection.ts.
import { deriveUnifiedAccount, generateMnemonic } from "@qorechain/sdk";
import {
  computeExposure,
  hex,
  normaliseAddress,
  parse,
  stringify,
  type Role,
} from "../../../packages/core/src/index.ts";
import { facts } from "../../../packages/core/test/fixtures.ts";
import { tasks, type AgentContext, type Directory } from "../src/crew.ts";
import type { Call } from "../src/run.ts";

export const newAddress = async () => (await deriveUnifiedAccount(generateMnemonic(256), 0)).cosmos;

export async function crew(provenAddresses: Set<string>) {
  const roles: Role[] = ["inventory", "planner", "auditor-a", "auditor-b", "auditor-c"];
  const accounts = new Map(
    await Promise.all(roles.map(async (r) => [r, await deriveUnifiedAccount(generateMnemonic(256), 0)] as const)),
  );
  const directory: Directory = {};
  for (const [r, a] of accounts) {
    directory[r] = { evm: a.evm as `0x${string}`, cosmos: a.cosmos, pubkey: hex(a.pqc.publicKey) };
  }
  const inventory = async (address: string) => {
    const cosmos = normaliseAddress(address).cosmos;
    const proven = provenAddresses.has(cosmos);
    return computeExposure(
      facts(cosmos, {
        pqc: { registered: proven, possessionProven: proven },
        grants: [{ grantee: directory.planner!.cosmos, msgTypeUrl: "/cosmos.bank.v1beta1.MsgSend" }],
      }),
    );
  };
  const call = (async (role: Role, task: keyof typeof tasks, input: any) => {
    const ctx: AgentContext = { role, account: accounts.get(role)!, directory, inventory, onChain: false };
    // Through the wire format, as between processes.
    return parse(stringify(await tasks[task](ctx, parse(stringify(input)))));
  }) as Call;
  return { call };
}
