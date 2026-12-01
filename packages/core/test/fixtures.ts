import { normaliseAddress, type AccountFacts } from "../src/index.ts";

export const facts = (address: string, over: Partial<AccountFacts> = {}): AccountFacts => ({
  address,
  evm: normaliseAddress(address).evm,
  height: 1,
  balanceUqor: 37_000_000n,
  pqc: { registered: true, possessionProven: true },
  window: {
    live: false,
    remainingValueUqor: 0n,
    remainingTxs: 0n,
    remainingBlocks: 0n,
    allowedTargets: [],
    nativeOnly: false,
  },
  delegation: { consentLive: false, consentDelegate: "", currentDelegate: "" },
  grants: [],
  feeGrants: [],
  ...over,
});

export const openWindow: AccountFacts["window"] = {
  live: true,
  remainingValueUqor: 5_000_000n,
  remainingTxs: 3n,
  remainingBlocks: 10n,
  allowedTargets: [],
  nativeOnly: false,
};
