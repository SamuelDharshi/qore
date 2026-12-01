// The deterministic half of every auditor. It re-derives the bundle from facts
// the auditor read itself and compares bytes. A model can add a "no"; it can
// never turn a "no" here into a signature.
import { buildBundle, planHashOf, type Bundle } from "./bundle.ts";
import type { Exposure } from "./exposure.ts";

export function checkBundle(
  bundle: Bundle,
  ctx: {
    /** Read by the auditor itself, not taken from the planner. */
    exposure: Exposure;
    /** Destinations the USER typed into the console. Memos do not count. */
    userDestinations: string[];
  },
): string[] {
  const problems: string[] = [];
  if (planHashOf(bundle) !== bundle.planHash) problems.push("plan hash does not match the messages");
  if (bundle.owner !== ctx.exposure.facts.address) problems.push("bundle is for a different account");
  const dest = bundle.destination;
  if (dest) {
    if (!ctx.userDestinations.includes(dest.address)) problems.push(`destination ${dest.address} was not chosen by the user`);
    if (!dest.possessionProven) problems.push(`destination ${dest.address} has no proven post-quantum key`);
    if (dest.address === bundle.owner) problems.push("destination is the source account");
  }
  const expected = buildBundle(ctx.exposure, dest);
  const shape = (b: Bundle) =>
    b.messages.map((m) => (m.typeUrl.endsWith("MsgSend") ? m.typeUrl : `${m.typeUrl}:${m.value}`)).join("|");
  if (shape(expected) !== shape(bundle)) problems.push("messages differ from the ones derived from chain state");
  // The balance may move by dust between reads; sending MORE than derived is not allowed.
  if (BigInt(bundle.amountUqor) > BigInt(expected.amountUqor)) problems.push("amount is above the derived amount");
  if (dest && bundle.amountUqor !== expected.amountUqor) {
    problems.push("amount differs from the derived amount (re-plan)");
  }
  if (dest) {
    // Check the send's bytes against the declared destination and amount.
    const declared = buildBundle(
      { ...ctx.exposure, facts: { ...ctx.exposure.facts, balanceUqor: BigInt(bundle.amountUqor) + 1_000_000n } },
      dest,
    ).messages.find((m) => m.typeUrl.endsWith("MsgSend"));
    const actual = bundle.messages.find((m) => m.typeUrl.endsWith("MsgSend"));
    if (declared?.value !== actual?.value) problems.push("the transfer's bytes do not match its description");
  }
  return problems;
}
