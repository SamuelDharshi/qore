// One agent, one process, one keystore:  pnpm agent <role>
import type { Role } from "../../../packages/core/src/keys.ts";
import { PORTS, TASK_ROLES, liveContext, tasks } from "./crew.ts";
import { serve } from "./http.ts";

const role = (process.argv[2] ?? process.env.EVAC_ROLE) as Role;
const port = PORTS[role];
if (!port) throw new Error(`unknown agent role "${role}"`);
const ctx = await liveContext(role);

serve(port, async (method, path, body) => {
  const name = path.slice(1) as keyof typeof tasks;
  if (method !== "POST" || !TASK_ROLES[name]?.includes(role)) throw new Error(`${role} does not do "${path}"`);
  return tasks[name](ctx, body);
});
