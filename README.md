# Evac

**Paste your address. An AI crew shows what a stolen classical key could reach, writes the fix as one QoreX bundle, then replays the same attacks on a twin account.**

*Same attacker. Same key. Nothing left to take.* (the goal; see Status for what is proven)

`[GIF placeholder: exposure → before drill → one signature → after drill]`

QoreChain testnet (`qorechain-diana`) only. Inventory aid, not certification.

## Status

| Part | State |
|---|---|
| Contracts | Deployed on testnet. 19 Foundry tests pass (mocked precompiles). |
| `pqcVerify` from a contract | Works: the ledger accepted ML-DSA-87 signed admin calls and a 2-of-3 plan approval. |
| Crew, work orders, bundle, auditor checks | Run live: separate processes, real models, work orders anchored on chain. |
| Drill on the twin | Run live. Meter 0.847 QOR before, 0 after. See [docs/DRILL.md](docs/DRILL.md). |
| Injection | One real run: the planner model **was fooled**; all auditors and the ledger refused. See [docs/E2E.md](docs/E2E.md). |
| Spikes S1, S2, S3, S5, S6, S7 | Pass. See [docs/EVIDENCE.md](docs/EVIDENCE.md). |
| QoreX signing (S4) | **Not tested** with the extension. |
| AI models | Two Gemini models only (same vendor). The Anthropic and OpenAI keys had no credit, so three families were not run. |

## Architecture

```
 Browser (Next.js) ──/api──► Orchestrator (no key can move user funds)
        │                         │ signed work orders (ML-DSA-87)
        │                  ┌──────┼─────────┬──────────────┬────────┐
        │             Inventory  Planner  Auditor A/B/C   Drill   Patcher
        │             read-only  bundle   2 of 3 sign     twin    pattern scan
        │                  └──────┴─────────┴──────┬───────┘
        ▼                                          ▼
     QoreX ── one signature ──► QoreChain diana: native lane │ EVM: EvacLedger, Factory
```

How a plan is built and checked:
1. The bundle is **derived by code** from chain state. A model can only influence the destination address.
2. Each auditor re-reads the chain, re-derives the bundle and compares bytes, then asks its model. A model can add a "no"; it cannot turn a failed check into a signature.
3. `EvacLedger` checks the 2-of-3 ML-DSA-87 signatures and refuses a destination with no proven post-quantum key.
4. You sign in QoreX. The crew never receives your keys.

## Requirements → mechanism → evidence

| Requirement | Mechanism | Evidence |
|---|---|---|
| Scoped EVM window | `allowed-targets = [EvacLedger, Factory]` | [window tx](https://explore.qore.network/tx/61C1CB0CF6AA0DD45ACDEB2141272666335E1FE33C9C50C4C64E4048A1995B1B); call outside the scope refused at admission (S3) |
| Tx / value / duration / target limits | Window limits; work-order budget and expiry | S3 row in docs/EVIDENCE.md |
| Smart-account spending rules | `x/abstractaccount` authenticator, per-tx and daily rule | [allowed](https://explore.qore.network/tx/03E032C60B9716D04E6951635DD0A772BA92D1E73A5E1E3F2131AD0BE0106FAE), [overspend refused](https://explore.qore.network/tx/4F75E350CB15F1CB099B18C5C5AB0B1E4993EFB5D74FCF2383D2A9FAC14B911D): `spending limit exceeded` |
| Authenticated messaging | ML-DSA-87 work orders and auditor signatures verified by `EvacLedger` | [plan accepted](https://explore.qore.network/tx/0x44b2f00f103950027c613b7416b0a1845a21cde82f4ce0325c8a476d64e3f391), [planted-note plan refused](https://explore.qore.network/tx/0x11d3013ca43cc6b62165464ab65755c0a7dd0d96d60feaffc723d1bd759c64dc) |

The spending rule's refusal is recorded as an `abstractaccount_execution_failed` event inside a code-0 transaction, not as a transaction-level code.

`maxValue` cannot be 0 on this chain (it also covers gas), so crew windows are limited by target, count and duration, with `maxValue` sized to fees. See [docs/DECISIONS.md](docs/DECISIONS.md).

## Testnet addresses

| Contract | Address |
|---|---|
| EvacLedger | [`0x6cc8671806456a1de3ffb523d3dacb49857d075c`](https://explore.qore.network/address/0x6cc8671806456a1de3ffb523d3dacb49857d075c) |
| Factory | [`0x7b92d65719289d5ac9d1aa2d7a8e116d3e8d73d9`](https://explore.qore.network/address/0x7b92d65719289d5ac9d1aa2d7a8e116d3e8d73d9) |

The explorer link format (`/tx/…`, `/address/…`) follows QoreChain's own repo and has not been click-tested.

## Run it

Needs Node 22.9+, pnpm 10, Foundry.

```sh
pnpm install
git clone --depth 1 https://github.com/foundry-rs/forge-std contracts/lib/forge-std
pnpm contracts:test && pnpm test
pnpm spike s1                     # read-only, no funds
pnpm scan <qor1… or 0x…>          # read-only exposure report
pnpm injection                    # offline containment check
```

Full demo (testnet funds needed):

```sh
pnpm keys                         # fund ONLY the printed owner address
pnpm register                     # owner key, then fund and register the rest
pnpm deploy:testnet
pnpm window inventory scoped
pnpm window planner scoped
pnpm window drill scoped
pnpm window drill status          # confirm it is live
pnpm spike s2; pnpm spike s3; pnpm spike s5; pnpm spike s6; pnpm spike s7
pnpm exec tsx --env-file=.env scripts/drill-live.ts   # before/after drill on the twin
pnpm exec tsx --env-file=.env scripts/e2e-live.ts     # live crew run + injection
cp .env.example .env              # add model ids and API keys
pnpm agents                       # terminal 1
pnpm web                          # terminal 2, http://localhost:3000
```

Containers instead of `pnpm agents`: `docker build -t evac-agents . && docker compose up --no-build`.

## What Evac does not stop

- **An already-stolen key.** Whoever holds the classical key of an unregistered account can register their own post-quantum key first. Evacuate before that happens.
- **All checks and all auditors failing together.** The ledger only enforces the quorum and a proven destination key; it cannot know which destination you meant.
- **Contract logic bugs.** Contract mode matches a few QoreChain patterns.
- **Anything after you sign.** Read the messages QoreX shows you.

## Limitations

- The "twin" is a project-owned account given the same kinds of weakness (open window, authz grant types). Its balance and counterparties are not yours.
- Key registration is a separate step inside QoreX; dApps cannot request it.
- Contract mode scans, then tests and redeploys one hand-written template through the Factory (never run live). It does not patch arbitrary contracts or move funds out of the old one. It needs `forge`, so it does not work inside the container.
- Moving funds to a new smart account with its own spending rules is not implemented; the destination is an account you name that has a proven post-quantum key.
- Spending rules are demonstrated (S2) but do not yet meter the agents' LLM calls.
- The exposure numbers come from SDK and REST reads; MCP and QoreScan are second opinions. The `qore` CLI is not used.

More: [threat model](docs/THREAT_MODEL.md) · [evidence](docs/EVIDENCE.md) · [injection results](docs/INJECTION.md) · [AI usage](AI_USAGE.md)

## Credits

- [`@qorechain/sdk`](https://github.com/qorechain/qorechain-sdk), `@qorechain/evm`, `@qorechain/qorex-types`: signing, windows, authenticators, QoreX.
- [qorechain/build-before-qday](https://github.com/qorechain/build-before-qday) (Apache-2.0): the precompile interface and vault pattern (`02/01-qday-vault`), the window script, and the linked-agent spending-rule flow (`02-pq-agent`), adapted.
- [`@qorechain/mcp`](https://github.com/qorechain/qorechain-mcp) and [QoreScan](https://github.com/qorechain/qorescan): Inventory's second opinions.
- [viem](https://viem.sh), [forge-std](https://github.com/foundry-rs/forge-std), [Next.js](https://nextjs.org).

Apache-2.0.
