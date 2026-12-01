// Local convenience: every agent in its own process, plus the orchestrator.
import { spawn } from "node:child_process";
import { PORTS } from "./crew.ts";

const start = (args: string[]) => {
  const child = spawn(process.execPath, ["--import", "tsx", ...args], { stdio: "inherit", env: process.env });
  child.on("exit", (code) => {
    console.error(`${args.join(" ")} exited (${code})`);
    process.exit(1);
  });
  process.on("exit", () => child.kill());
};
for (const role of Object.keys(PORTS)) start(["services/agents/src/agent.ts", role]);
start(["services/agents/src/orchestrator.ts"]);
