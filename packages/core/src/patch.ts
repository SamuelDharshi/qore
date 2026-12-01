// Contract mode, the part that changes things: run the template's tests, then
// deploy the FIXED, hand-written template through the Factory. Nothing here
// generates or edits Solidity. Moving funds out of the old contract is the
// owner's own call and is not done by the crew.
import { execFile } from "node:child_process";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { promisify } from "node:util";
import { encodeDeployData, parseAbi, parseEventLogs, toHex, type Address, type Hex } from "viem";
import type { UnifiedAccount } from "@qorechain/sdk";
import { deployment, publicClient, walletFor } from "./ledger.ts";
import { scanContract } from "./contractMode.ts";

export const factoryAbi = parseAbi([
  "function deploy(bytes32 salt, bytes initCode) returns (address)",
  "event Deployed(address indexed deployer, address indexed deployed, bytes32 salt)",
]);

export async function testTemplate(): Promise<{ passed: boolean; summary: string }> {
  try {
    const { stdout } = await promisify(execFile)(
      "forge",
      ["test", "--root", "contracts", "--match-contract", "GuardedVaultTest"],
      { timeout: 600_000 },
    );
    const summary = stdout.split("\n").find((l) => l.startsWith("Suite result")) ?? "no test result";
    return { passed: /Suite result: ok\. [1-9]/.test(summary), summary: summary.trim() };
  } catch (e) {
    if ((e as { code?: string }).code === "ENOENT") {
      return { passed: false, summary: "the template test tool (forge) is not installed on this host" };
    }
    const out = (e as { stdout?: string }).stdout || (e as Error).message;
    return { passed: false, summary: out.trim().split("\n").slice(-3).join(" ") };
  }
}

export async function redeploy(
  deployer: UnifiedAccount,
  source: string,
  guardian: Address,
): Promise<{ tests: string; address: Address; txHash: Hex }> {
  if (scanContract(source).template !== "GuardedVault") throw new Error("no fixed template matches this contract");
  const d = deployment();
  if (!d) throw new Error("contracts are not deployed yet");
  const tests = await testTemplate();
  // Fail closed: no passing tests, no deployment.
  if (!tests.passed) throw new Error(`template tests did not pass: ${tests.summary}`);
  const artifact = JSON.parse(readFileSync("contracts/out/GuardedVault.sol/GuardedVault.json", "utf8"));
  const initCode = encodeDeployData({ abi: artifact.abi, bytecode: artifact.bytecode.object as Hex, args: [guardian] });
  const hash = await walletFor(deployer).writeContract({
    address: d.factory,
    abi: factoryAbi,
    functionName: "deploy",
    args: [toHex(randomBytes(32)), initCode],
    gas: 2_500_000n,
  });
  const receipt = await publicClient().waitForTransactionReceipt({ hash });
  const event = parseEventLogs({ abi: factoryAbi, logs: receipt.logs })[0];
  if (receipt.status !== "success" || !event) throw new Error(`deployment failed: ${hash}`);
  return { tests: tests.summary, address: event.args.deployed, txHash: hash };
}
