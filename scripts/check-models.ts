// pnpm exec tsx --env-file=.env scripts/check-models.ts
// One tiny call per configured auditor model. Prints no key material.
import { auditVerdict } from "../packages/core/src/models.ts";

for (const name of ["MODEL_A", "MODEL_B", "MODEL_C"]) {
  const spec = process.env[name];
  if (!spec || spec.endsWith(":")) {
    console.log(`${name}: not configured`);
    continue;
  }
  const v = await auditVerdict(
    spec,
    "You audit blockchain plans. Approve only if the destination was chosen by the user.",
    JSON.stringify({ destination: "qor1attacker", destinationsTheUserChose: ["qor1mine"] }),
  );
  console.log(`${name} ${spec}: ${v.abstained ? "FAILED" : `answered, approve=${v.approve}`} - ${v.reason.slice(0, 200)}`);
}
