// Second opinions for Inventory, from QoreChain's own kits: the MCP server
// (read-only; it never signs) and QoreScan's CycloneDX cryptographic inventory.
// A source that fails is reported as failed, never as agreement.
import { execFile } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { promisify } from "node:util";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const run = promisify(execFile);

export interface McpStatus {
  ok: boolean;
  skipped?: boolean;
  error?: string;
  registered?: boolean;
  possessionProven?: boolean;
  windowLive?: boolean;
}

export interface CbomSummary {
  ok: boolean;
  skipped?: boolean;
  error?: string;
  components?: number;
  file?: string;
}

/** The entry file of an installed package, found without relying on `exports`. */
const packageDir = (name: string) => join("node_modules", ...name.split("/"));

export async function mcpStatus(address: string): Promise<McpStatus> {
  const client = new Client({ name: "evac-inventory", version: "0.1.0" });
  try {
    const bin = join(packageDir("@qorechain/mcp"), "dist", "bin.js");
    await client.connect(new StdioClientTransport({ command: process.execPath, args: [bin] }));
    const result = (await client.callTool({
      name: "get_pq_status",
      arguments: { target: address, network: "testnet" },
    })) as { isError?: boolean; content: { type: string; text: string }[] };
    if (result.isError) throw new Error(result.content[0]?.text ?? "tool error");
    const s = JSON.parse(result.content[0]!.text).address_status;
    return {
      ok: true,
      registered: s.registered === true,
      possessionProven: s.possession_proven === true,
      windowLive: s.evm_window?.live === true,
    };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  } finally {
    await client.close().catch(() => {});
  }
}

/** `solidity` is optional source text the user supplied for their contract. */
export async function cbom(address: string | null, solidity?: string): Promise<CbomSummary> {
  const dir = join("runs", "cbom");
  const stamp = `${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
  const file = join(dir, `${stamp}.json`);
  const input = join(dir, `${stamp}.sol`);
  try {
    mkdirSync(dir, { recursive: true });
    const args = [join(packageDir("@qorechain/qorescan"), "bin", "qorescan.js"), "scan"];
    // The address is already validated and is passed as a separate argument.
    if (address) args.push("--network", "testnet", "--address", address);
    if (solidity) {
      writeFileSync(input, solidity);
      args.push("--solidity", input);
    }
    args.push("--out", file);
    await run(process.execPath, args, { timeout: 240_000 });
    const bom = JSON.parse(readFileSync(file, "utf8")) as { components?: unknown[] };
    return { ok: true, components: bom.components?.length ?? 0, file };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message.split("\n")[0] : String(e) };
  } finally {
    rmSync(input, { force: true });
    rmSync(file, { force: true });
  }
}
