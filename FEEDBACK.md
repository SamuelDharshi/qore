# Feedback for QoreChain: the guardrails are strong, but you cannot see them or hear them

*Written by the Evac team after building a wallet-security checker and fixer on the QoreChain testnet (`qorechain-diana`, EVM chain id 9800). Everything below was observed while building Evac; each item names the file, test or transaction where we saw it. Observed on testnet, November to December 2026.*

---

## 1. Summary

QoreChain's post-quantum protections work. A classical-only signature on an account with a registered key is refused before it reaches a block (`admission-rejected`, code 20, "hybrid PQC signature required"). That is the right design, and our drill proves it with real transaction hashes.

The weakness is around the guardrails, not in them. Three things make it hard for a wallet, an agent or a developer to **know whether an account is protected** and **why an action was refused**:

1. **No single answer to "is this account protected?"** To compute what a stolen classical key could still reach, Evac makes eight separate reads (bank, auth, authz, feegrant, and the post-quantum, EVM-window and delegation state), then combines them itself.
2. **Refusals that look like something else.** A spending-rule violation comes back as a **successful transaction (code 0)** with the failure only in an event. An EVM window violation comes back as the generic JSON-RPC message "Missing or invalid parameters", the same text a malformed request gets.
3. **Protection that quietly decays.** EVM windows expire (at most 17,280 blocks), and the chain charges gas on the limit, not on use. Both are fine rules, but nothing tells you when they bite.

The fix is small, additive and mostly read-only: **one account security-posture query, a structured refusal contract, and three documentation and tooling fixes.** Section 6 has the design, section 8 the plan. The reference implementation of the query is already in this repo (`packages/core/src/exposure.ts`) with tests, so QoreChain can use it as an oracle.

---

## 2. What QoreChain is trying to achieve

Reading the brief, the goal is for people, wallets and AI agents to move to post-quantum-safe accounts **before Q-Day**, with agents given narrow, enforceable authority (scoped EVM windows, spending rules, authenticated messages).

That goal has a precondition: a user or an agent must be able to **tell, cheaply and reliably, whether an account is currently protected, and be told clearly when a guardrail stopped something.** A guardrail nobody can observe does not change behaviour. That is where we found friction.

---

## 3. The real pain point

> **The chain exposes enforcement but not state, and reports refusals but not reasons.**

| Layer | What exists | What is missing |
|---|---|---|
| Enforcement | Hybrid-signature admission (code 20), window limits, spending rules, `pqcVerify`/`pqcKeyStatus` precompiles | (works) |
| **State** | Eight separate queries across bank, auth, authz, feegrant, the PQC module, the EVM window and delegation | **One query that answers "what can a classical key reach right now?"** |
| **Reasons** | Some refusals have excellent messages (code 20 names the missing hybrid extension) | **A stable, machine-readable reason for every guardrail refusal, and a failing status when a policy stops an action** |
| **Lifecycle** | Windows, grants, delegations all expire or run down | **A way to see time-to-expiry and remaining budget, and a warning before they lapse** |

Without the middle two rows, every wallet, explorer and agent framework must rebuild the same posture logic and the same error translation. They will do it differently, and some will get it wrong in the dangerous direction (showing "protected" when it is not, or reading a refused action as a success).

---

## 4. Evidence

Each row was observed directly. "Where" points to something you can open.

| ID | What we saw | Where | Cost to us |
|---|---|---|---|
| **E1** | An over-limit spend through a smart account's spending rule **was included with code 0**. The refusal exists only as an `abstractaccount_execution_failed` event ("per-tx limit 200000uqor exceeded (attempted 900000)"). Our first check looked for a failing code, so spike S2 **false-failed**. | [docs/EVIDENCE.md](docs/EVIDENCE.md) rows S2 FAIL then S2 PASS; overspend tx `4F75E350…B911D` | A wrong result, and an extra debugging round. A client that trusts `code == 0` would report a blocked overspend as success. |
| **E2** | Posture needs **eight reads**: height, balances, PQC status, EVM window, delegation, authz grants, fee grants, account. They are not atomic: the answer can change between calls. | `packages/core/src/exposure.ts` (the `Promise.all` of eight calls) | About 150 lines of logic, plus retry code and test fixtures, in every client that wants this. |
| **E3** | A call outside a window's allowed targets is refused with "Missing or invalid parameters. Double check you have provided the correct parameters." The **same text** appears when a crew account's window simply ran out. | [docs/EVIDENCE.md](docs/EVIDENCE.md) row S3; README troubleshooting | We spent time suspecting our own parameters. Our hosted crew now reopens windows on its own because the error never said "expired". |
| **E4** | The chain charges **at least half the gas limit** whatever is used. With a default 3,000,000 limit each scan cost about 1 QOR. After measuring each call by hand (registerHop 314k, approvePlan 636k) it cost about 0.22 QOR. | `packages/core/src/ledger.ts` (the `GAS` table and its comment) | Roughly 4.5x overspend until we hand-tuned every function. Nothing in the tooling warns about it. |
| **E5** | EVM windows last at most 17,280 blocks (about seven hours at our observed block time). Automation must keep reopening them. | `services/agents/src/windows.ts` | A whole module (`ensureCrewWindows`) and a health field (`lowWindow`) to keep agents working. |
| **E6** | The explorer opens on **mainnet** by default. A testnet transaction link shows "Transaction not found" unless it ends in `?network=testnet`. That parameter is not in the page's links or docs. | We found it by click-testing; fixed in `apps/web/lib/deploy.ts` | Every testnet link we had published was broken until we tested it in a browser. |
| **E7** | SDK rough edges: loading the SDK in plain Node 22 hit a module require-cycle (we run through `tsx`); `signHybridEth` fails with "needs signBytesVersion" unless the caller resolves and passes it; the helper is exported as `pqcMsg`, not the name we expected. | [docs/DECISIONS.md](docs/DECISIONS.md) row 13; `packages/core/src/` | Small each, but each is a first-hour blocker for a new builder. |
| **E8** | The QoreX native `signAndBroadcast` takes up to 32 messages but cannot include EVM transactions or PQC key registration, so a one-signature evacuation cannot cover "register your key". Key registration is a separate wallet step. | [README](README.md) limits; `docs/DECISIONS.md` | A user who has no key registered cannot be fully fixed in one signature. |
| **E9** | The public REST endpoint timed out or dropped connections often enough that we added four retries with a 45 second timeout. | `packages/core/src/net.ts` | Retry code, slower scans. |

What was **good**, so the fix is aimed at the right place: the code-20 admission message (it states the cause and the missing extension), the precompile interface (`pqcVerify` verified real ML-DSA-87 signatures from a contract, spike S1), and scoped windows (a create through the factory worked, spike S3).

---

## 5. What could have been done

Four design principles would have prevented most of the table:

1. **Every guardrail has a name.** A refusal carries a stable code and the guardrail that fired, not free text.
2. **A policy that stops an action must not look like success.** Either the status is non-zero, or the event is standardised and the SDK surfaces it as a typed result.
3. **State is queryable as a whole.** If three modules together decide whether an account is safe, one read-only query should return that decision.
4. **Anything with a budget or a clock reports both.** Remaining value, remaining transactions, expiry height.

---

## 6. Near-perfect solution

All parts are additive. Nothing here changes consensus rules or existing signatures.

### 6.1 `AccountSecurityPosture`: one read-only query (fixes E2, E5)

A gRPC and REST query, for example `GET /qorechain/security/v1/posture/{address}`, that reads existing keepers at **one height** and returns:

```json
{
  "address": "qor1…",
  "height": "11150901",
  "pqc": { "registered": true, "possession_proven": true, "hybrid_mode": "required" },
  "evm_window": {
    "live": false,
    "expires_at_height": "0",
    "remaining_txs": "17",
    "remaining_value_uqor": "647000",
    "allowed_targets": [],
    "native_only": false
  },
  "delegation": { "consent_live": false, "consent_delegate": "", "current_delegate": "0x000…" },
  "authz_grants": [{ "grantee": "qor1…", "msg_type_url": "/cosmos.bank.v1beta1.MsgSend", "expires_at": null }],
  "fee_grants": [],
  "spending_rules": [],
  "classical_key_reach_uqor": "0",
  "findings": ["authz-grant"]
}
```

`classical_key_reach_uqor` is the number our meter shows. Wallets and explorers get a protected-or-not answer in one call, consistent at one height. The reference logic is [`packages/core/src/exposure.ts`](packages/core/src/exposure.ts) and its fixtures in `packages/core/test/`.

### 6.2 Structured refusal contract (fixes E1, E3)

- **EVM JSON-RPC:** return an `error.data` object `{ "code": "WINDOW_EXPIRED" | "TARGET_NOT_ALLOWED" | "VALUE_CAP" | "TX_CAP" | "PQC_KEY_MISSING" | "HYBRID_REQUIRED", "window_id": …, "expired_at": … }`. Keep the human message, but make it say which guardrail fired.
- **Cosmos spending rules:** make a violated rule a non-zero transaction status. If that is not acceptable for the account-abstraction flow, standardise one event (`policy_violation` with `rule`, `limit`, `attempted`) and document that clients must read it.
- **SDK:** return `{ ok: false, refusal: { code, detail } }` instead of leaving callers to decode logs.

### 6.3 Lifecycle visibility (fixes E5)

Emit `evm_window_expiring` a configurable number of blocks before expiry, expose `expires_at_height` (included above), and allow a window to be marked `renewable_by_owner` so an agent's authority can be refreshed with one owner signature instead of a new window each time.

### 6.4 Gas and fee guidance (fixes E4)

Either charge on gas used (preferred), or make `eth_estimateGas` return the figure the chain will actually charge and document the half-limit rule next to the fee table. Add a lint in the SDK: warn when a limit is more than twice the estimate.

### 6.5 Smaller fixes

| Item | Fix |
|---|---|
| E6 explorer | Make the network part of the path or host (for example `/testnet/tx/…`), or remember it per link; when a hash is not found, say "not found on mainnet; try testnet". |
| E7 SDK | Remove the require-cycle; have `signHybridEth` resolve `signBytesVersion` itself; add a one-page "first transaction" example per language. |
| E8 QoreX | Allow PQC key registration in the same bundle as native messages, or document the two-step flow in the wallet and the SDK. |
| E9 REST | Publish an SLA or a second public endpoint; return a clear `503 Retry-After` instead of a dropped connection. |

---

## 7. Why this fix, and why it is low risk

| Question | Answer |
|---|---|
| Does it change consensus? | No. 6.1 is a read-only query; 6.2 changes error payloads and (optionally) one status code; 6.3 adds an event and a field; 6.4 is documentation plus an estimate. |
| Does it break clients? | Existing fields are untouched. The one behavioural change, spending-rule violations returning non-zero, can ship behind a flag, with the standard event as the interim. |
| Who benefits? | Wallets (QoreX can show a protection badge), explorers (account page shows posture), agent frameworks (deterministic refusals), and auditors. |
| Does it serve the stated goal? | Yes: it turns "post-quantum safe" from something the chain enforces silently into something people can see, so more accounts move before Q-Day. |

---

## 8. Plan

| Phase | Deliverable | Effort (one engineer) | Acceptance test |
|---|---|---|---|
| 1. Contract | Agree the posture response and the refusal codes (6.1, 6.2). Use this repo's `exposure.ts` and `docs/EVIDENCE.md` rows as the spec and the test oracle. | 2 days | A written schema both sides sign off |
| 2. Posture query | Implement the query over existing keepers, plus REST and SDK bindings. | 4 to 6 days | For the account fixtures in `packages/core/test/`, the query equals Evac's meter; on the 3 real testnet addresses we scanned, balances and key status match the chain |
| 3. Structured refusals | `error.data` on the EVM side; the spending-rule status or event on the Cosmos side; SDK `refusal` type. | 4 to 5 days | Re-run spikes S2 and S3: S2 reports the violation without reading logs; S3 reports `TARGET_NOT_ALLOWED` and `WINDOW_EXPIRED` as different codes |
| 4. Lifecycle and gas | Expiry event and field; estimate or charge-on-use; SDK limit lint. | 3 to 4 days | Our `GAS` table becomes unnecessary; a default limit costs within 20% of measured use |
| 5. Docs and small fixes | Explorer network link, SDK cycle, `signBytesVersion`, first-transaction examples. | 2 to 3 days | A new builder signs a hybrid transaction from the docs in under 15 minutes |

Total: about three weeks for one engineer, and phases 2 and 3 can run in parallel.

**Success measures:** time for a new wallet to show "protected / not protected" (target: one call, under 200 ms); number of client-side error-translation tables (target: zero); share of guardrail refusals with a stable code (target: 100%); spend on over-provisioned gas in our workload (target: under 20% above use).

---

## 9. What we built to cover the gap, and what we did not

| Gap | Our workaround | Still needed upstream |
|---|---|---|
| E2 | `exposure.ts`: eight reads combined into one result with 8 finding types and tests | The posture query (6.1) |
| E1, E3 | We read the `abstractaccount_execution_failed` event and map the generic RPC message; hosted mode reopens windows itself | Structured refusals (6.2) |
| E4 | Hand-measured gas table | Gas guidance (6.4) |
| E5 | Automatic window reopen (`windows.ts`) and a health report | Expiry event, renewable windows (6.3) |
| E6 | `?network=testnet` on every link | A proper network route |

**What we have not verified, so you can weigh this honestly:**
- We did not test a mainnet. Everything is `qorechain-diana`.
- We did not test QoreX signing with the real extension, so E8 comes from the wallet's documented limits, not from a failed attempt.
- The half-limit gas rule is inferred from fees we paid; we did not read the fee module's source.
- The 17,280-block window limit is from the documentation; "about seven hours" is our measurement of block time.
- The proposed response shape and codes are a suggestion, not a tested spec. The reference implementation covers the reads, not the proposed module.

---

## 10. Reproduce it yourself

```sh
pnpm install
pnpm test                                   # 19 unit tests, including the exposure (posture) logic
pnpm exec tsx scripts/spikes/run.ts         # appends S1-S7 to docs/EVIDENCE.md (needs funded testnet keys)
curl https://api-testnet.qore.host/cosmos/bank/v1beta1/balances/qor1dn36y662n0p7qjnlxq6e936zlqkxs56ndf2adx
```

- **E1:** run spike S2; read the overspend transaction's events.
- **E3:** call the ledger from a crew account with no live window; compare with a call to a non-target.
- **E6:** open `https://explore.qore.network/tx/4BD95479CC3308FC3F082F7BBE5C94F19DD4E8BC2C64152A1661120631E00453` in a fresh browser, then the same link with `?network=testnet`.

Our live site, https://evac.luffyy.tech, shows the posture logic working on any testnet address.
