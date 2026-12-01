# Decisions

| # | Decision | Why |
|---|---|---|
| 1 | Crew windows use a non-zero `maxValue` sized to fees | The brief said `maxValue=0`; the chain requires it above 0 (SDK `OpenEvmWindowParams`). Target, count and block limits do the scoping. |
| 2 | Factory redeploys | The SDK documents that a target-scoped window refuses direct creation. Whether creation *inside* a call to the Factory is allowed is unverified (S3). |
| 3 | The bundle is built by code, not by a model | A model that cannot write message fields cannot be tricked into writing bad ones. |
| 4 | Destination is optional and user-named | After closing windows and revoking grants, an account with a proven key need not move funds. A destination must be typed by the user and have a proven key. |
| 5 | No "fresh smart account" destination | Who holds its post-quantum authority needs more design than the schedule allows. |
| 6 | Key registration is not in the bundle | QoreX refuses key-management messages from dApps. |
| 7 | The after drill applies the same fix bundle to the twin, without moving funds | Otherwise "refused" could only mean "empty". |
| 8 | Meter = reachable balance plus anything the drill moved | Computed from reads and results; never hard-coded to 0. |
| 9 | Admin is a key hash plus ML-DSA-87 signature | No EOA admin, and no 2,592-byte key in storage. |
| 10 | `approvePlan` also takes `runId` and `destination` | Lets the chain refuse an unproven destination itself. |
| 11 | Not scaffolded with `create-qorechain-dapp`; no `@qorechain/react` or `qorex-rainbowkit` | QoreX cannot sign EVM transactions, so the page only needs the native provider. They are therefore not credited as used. |
| 12 | One Next.js page with five screens (tabs) | Same screens, less code. |
| 13 | `tsx` to run TypeScript | Plain Node 22.13 hit a require-cycle error loading the SDK's dependencies. |
| 14 | An auditor with no model, or whose model errors, abstains and never approves | A run without working models cannot pass as an AI audit. |
| 15 | Claude calls use the official SDK with server-side refusal fallback; OpenAI and Google use HTTP | Three families behind one small interface. |
| 16 | Inventory calls the MCP server as an MCP client and runs QoreScan, as second opinions | A disagreement is shown to the user; the meter stays derived from one source. |
| 17 | No funds move into a new smart account | Its address exists only after creation, it has no post-quantum key for the ledger to check, and the withdrawal path is unverified (spike S7 covers creation only). |
| 18 | Contract mode redeploys only after the template's Foundry tests pass | Fail closed. |
| 19 | Ledgerline not built | The PRD makes it conditional on a fourth person. |
