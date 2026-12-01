<div align="center">

<img src="docs/images/logo.svg" alt="Evac logo" width="96" height="96">

# Evac

**See what a stolen key could take. Fix it with one signature.**

An AI crew reads a QoreChain account, shows what an attacker holding only its classical key could reach, builds one fix bundle for you to sign in QoreX, then replays the same attacks to prove they now fail.

*QoreChain testnet only · Inventory aid, not certification*

<img src="docs/images/landing-hero.png" alt="Evac landing page" width="860">

</div>

---

## Contents

1. [The idea](#1-the-idea)
2. [How it works at a glance](#2-how-it-works-at-a-glance)
3. [Sequence diagram](#3-sequence-diagram)
4. [The flow, step by step](#4-the-flow-step-by-step)
5. [How to use the app](#5-how-to-use-the-app)
6. [Real contracts on QoreChain, not mocks](#6-real-contracts-on-qorechain-not-mocks)
7. [Real results](#7-real-results)
8. [QoreChain features used](#8-qorechain-features-used)
9. [Project layout](#9-project-layout)
10. [Run it yourself](#10-run-it-yourself)
11. [What Evac does not stop](#11-what-evac-does-not-stop)
12. [Honest status and limits](#12-honest-status-and-limits)
13. [Credits](#13-credits)

---

## 1. The idea

### The problem

QoreChain accounts today are protected by a classical key (secp256k1). A large enough quantum computer ("Q-Day") could derive that private key from its public key. Everything the key can do is then open to a thief: sending funds, opening an EVM window, approving tokens, granting permissions, delegating the account's code.

QoreChain's answer is to add a **post-quantum key** (ML-DSA-87) to an account and require a hybrid signature on transactions. But registering a key is only half of it. Old permissions stay behind:

- an **EVM window** that was left open,
- **authz and fee grants** you gave someone long ago,
- an **EIP-7702 delegation** that still points at someone else's code,
- or no post-quantum key at all.

Existing tools can *report* this. Nobody fixes it.

### What Evac does

Evac is a migration helper. You paste an address and it:

1. **Scans** the account and works out what someone holding only the classical key could reach, with a number: the *meter*.
2. **Plans** one bundle of fixes: close windows, revoke grants, clear delegations, and optionally move the funds to an account of yours that has a proven post-quantum key.
3. **Audits** the plan with three independent auditors. Two of three must sign before the Sign button works.
4. **Asks you to sign once in QoreX.** Your keys never leave your wallet.
5. **Proves it** by running the same attacks on a *twin* account before and after the fix, with a transaction hash or a recorded refusal for every row.

> *Same attacker. Same key. Nothing left to take.*

### Why a crew of agents

A single AI deciding what to do with your money is risky: one planted sentence in a memo can redirect it. Evac separates the jobs so that **no model is trusted with the outcome**:

- **Code**, not a model, writes every message in the bundle.
- The only thing a model may *suggest* is a destination address, and that is checked by code, by three auditors and by a smart contract.
- Every handoff between agents is a **post-quantum-signed work order**, verifiable on chain.

An injected agent cannot exceed what the chain and the checks enforce. (Evac does not claim to *prevent* prompt injection. It contains it. See the [real result](#injection-a-planted-note).)

---

## 2. How it works at a glance

### The whole pipeline

```
   YOU                                                              YOUR WALLET
    │                                                                    ▲
    │ paste an address                                                   │ one signature
    ▼                                                                    │
┌───────────┐   ┌───────────┐   ┌────────────┐   ┌────────────────┐   ┌──┴──────────┐
│   SCAN    │──▶│   PLAN    │──▶│   AUDIT    │──▶│    EVACUATE    │──▶│    PROVE    │
│           │   │           │   │            │   │                │   │             │
│ what could│   │ one bundle│   │ 3 auditors │   │ you approve in │   │ same attacks│
│ a stolen  │   │ of fixes, │   │ 2 must sign│   │ QoreX          │   │ on a twin,  │
│ key reach?│   │ written by│   │ + the chain│   │ (crew never    │   │ before and  │
│           │   │ code      │   │ checks too │   │ holds a key)   │   │ after       │
└───────────┘   └───────────┘   └────────────┘   └────────────────┘   └─────────────┘
   meter: N QOR                                                          meter: 0 QOR
```

### What a stolen classical key can reach

```
                         classical key (secp256k1)
                                    │
        ┌───────────────┬───────────┼──────────────┬─────────────────┐
        ▼               ▼           ▼              ▼                 ▼
  no post-quantum   an open EVM   authz / fee   an EIP-7702      anything the
  key registered?   window?       grants?       delegation?      account's code
        │               │           │              │             was delegated to
        ▼               ▼           ▼              ▼                 ▼
  thief registers   EVM sends,    grantee acts   delegated code   all funds
  THEIR key first   approvals,    without your   can move funds
  → whole balance   drain calls   key
    reachable       succeed

  Registered key + no window + no grants + no delegation  =  nothing reachable (meter 0)
```

### The crew and its signed work orders

```
                     ┌──────────────────────────────────────┐
                     │              ORCHESTRATOR            │  holds no key that can
                     │   passes messages, stores run files  │  move your funds
                     └───────┬──────────────┬───────────────┘
                             │              │
   ┌───────────┐  order  ┌───▼────┐  order  ┌▼──────────┐
   │ INVENTORY │◀────────│PLANNER │────────▶│ AUDITOR A │──┐
   │ read-only │         │builds  │         ├───────────┤  │  each signs the
   └─────┬─────┘         │bundle  │────────▶│ AUDITOR B │──┤  plan hash with
         │ order         └───┬────┘         ├───────────┤  │  its own ML-DSA-87
         └──────────────────▶│ ────────────▶│ AUDITOR C │──┘  key
                             │              └───────────┘
                         ┌───▼────┐
                         │PATCHER │ contract mode (fixed templates only)
                         └────────┘

   Every arrow is a work order signed with ML-DSA-87:
     { runId, task, parentHash, issuer, holder, inputHash, outputHash,
       budget, expiry, nonce }

   Authority only shrinks down the chain:   budget(child) <= budget(parent)
                                            expiry(child) <= expiry(parent)
   Real run: 5.00 QOR -> 4.50 QOR -> 4.05 QOR
```

### Three gates between an idea and your signature

```
   planner proposes a plan (a model may only suggest the destination)
                           │
                           ▼
   ┌─────────────────────────────────────────────────────────────┐
   │ GATE 1: code re-derives the bundle from chain state         │
   │   • plan hash must match the messages                       │
   │   • messages must equal the ones derived from the chain     │
   │   • destination must be one YOU typed                       │
   │   • destination must have a proven post-quantum key         │
   │   • the transfer's bytes must match its description         │
   └─────────────────────────────┬───────────────────────────────┘
                                 ▼
   ┌─────────────────────────────────────────────────────────────┐
   │ GATE 2: 3 auditors on different models, each sees different │
   │         evidence. 2 of 3 must sign the plan hash.           │
   │         A model can add a "no". It can never turn a failed  │
   │         Gate 1 check into a signature.                      │
   └─────────────────────────────┬───────────────────────────────┘
                                 ▼
   ┌─────────────────────────────────────────────────────────────┐
   │ GATE 3: EvacLedger on QoreChain verifies the ML-DSA-87      │
   │         signatures with pqcVerify and refuses a destination │
   │         with no proven post-quantum key                     │
   └─────────────────────────────┬───────────────────────────────┘
                                 ▼
            Sign button unlocks  ->  you approve in QoreX
```

### The drill: same attacker, same key

```
   TWIN ACCOUNT (owned by this project, never yours)
   given the same KINDS of weakness: an open window + an authz grant

   BEFORE                                          AFTER the same fix bundle
   ------                                          -------------------------
   classical send ........ refused (code 20)       refused (code 20)
   open a window ......... refused (code 20)       refused (code 20)
   EVM send .............. SUCCEEDED               refused
   approve a token ....... SUCCEEDED               refused
   drain call ............ SUCCEEDED               refused
   EIP-7702 delegation ... refused                 refused

   meter: 0.847 QOR                                meter: 0 QOR
```

### The screens

```
   /               landing page
   /docs           plain explanation
   /app            the tool
        ┌──────────┬───────────┬───────────┬───────┬───────────────┐
        │ Exposure │ Crew room │ Evacuate  │ Proof │ Contract mode │
        └────┬─────┴─────┬─────┴─────┬─────┴───┬───┴───────┬───────┘
             │           │           │         │           │
        paste an     who checked  decoded     before/    scan and
        address,     the plan,    bundle +    after      redeploy a
        see the      ledger tx,   Sign button drill      contract you
        meter        work orders  (QoreX)     table      own
```

---

## 3. Sequence diagram

```mermaid
sequenceDiagram
    actor You
    participant Web as Web app
    participant Crew as Agents (separate processes)
    participant Ledger as EvacLedger (on chain)
    participant QoreX as QoreX wallet
    participant Chain as QoreChain

    You->>Web: paste address (and a destination)
    Web->>Crew: start a run
    Crew->>Chain: read windows, grants, delegation, key status
    Crew-->>Crew: Planner builds the bundle, 3 Auditors re-check it
    Crew->>Ledger: approvePlan (2 of 3 ML-DSA-87 signatures)
    Ledger-->>Crew: accepted, or refused with a reason
    Web-->>You: exposure meter, crew room, decoded bundle
    You->>QoreX: approve the bundle once
    QoreX->>Chain: one hybrid-signed transaction
    Web->>Crew: run the after drill on the twin
    Crew->>Chain: replay the attacks
    Web-->>You: before / after table with tx hashes
```

---

## 4. The flow, step by step

| Step | Who | What happens | Where you see it |
|---|---|---|---|
| 1. Scan | Inventory agent | Reads the chain (REST), cross-checks with the QoreChain **MCP server** and a **QoreScan** CBOM. If the sources disagree, you are told. | Exposure screen |
| 2. Plan | Planner agent | Code builds the bundle from the scan. A model may only suggest a destination. | Evacuate screen |
| 3. Audit | Three auditors | Each re-reads the chain and re-derives the bundle byte for byte, asks its own model, and signs the plan hash only if both agree. | Crew room |
| 4. Anchor | EvacLedger | Verifies the signatures on chain. Records signed work orders. Refuses an unproven destination. | Crew room (tx links) |
| 5. Sign | You, in QoreX | One transaction with up to 32 messages. | Evacuate screen |
| 6. Prove | Drill agent | Replays six attacks on the twin before and after the same fix. | Proof screen |

**Not in the bundle:** registering your post-quantum key. QoreX refuses key-management messages from websites by design, so you do that inside the wallet before signing.

---

## 5. How to use the app

Open **http://localhost:3000**. The landing page explains the idea; **Open Evac** goes to the tool at `/app`. The tool has five tabs. Do them left to right.

### Before you start
- Install **QoreX**, switch it to the **testnet**, and use a **test account** only.
- The account needs a registered post-quantum key (register it inside QoreX).
- To move funds, you also need a *second* account of yours that has a registered key. That is the destination.

### Step 1: Exposure

<img src="docs/images/app-exposure.png" alt="Exposure screen" width="620">

1. Paste your `qor1…` or `0x…` address, or press **Use my QoreX address**.
2. Optional: type a **destination**. It must have a proven post-quantum key. Leave it empty to keep funds where they are.
3. Optional: the **account note** field is treated as untrusted text. It exists to test that planted instructions do not work.
4. Press **Scan**.

You get the **meter** (what a stolen classical key could reach), a list of findings, and two second opinions: the QoreChain MCP server and QoreScan. Red means exposed.

### Step 2: Crew room

<img src="docs/images/app-crew.png" alt="Crew room screen" width="620">

Shows who checked the plan:

- **N of 3 auditors signed**, with the model each one used and its reason. 2 are needed.
- **Ledger:** whether `EvacLedger` accepted or refused the plan, with a transaction link.
- **Signed work orders:** every handoff between agents, its shrinking budget, and a link to the on-chain record.

If an auditor refuses, its reason is shown. A refusal here is the system working.

### Step 3: Evacuate

<img src="docs/images/app-evacuate.png" alt="Evacuate screen" width="620">

1. Read the **decoded bundle**: close the window, revoke the grant, send the funds.
2. Press **Sign once in QoreX**. The button is disabled unless two auditors signed.
3. QoreX shows the messages again. Check them there, then approve.

The page then records the transaction **from the chain**, not from your browser, and refuses a hash that is not this run's bundle.

### Step 4: Proof

<img src="docs/images/app-proof.png" alt="Proof screen" width="620">

1. **Before drill** runs the six attacks on the twin while it is still weak.
2. After you have signed, **After drill** applies the same fix to the twin and runs the attacks again.
3. Compare the two columns. Every row has a transaction hash, or a refusal record with the node's raw message and the hash of the exact bytes that were refused.

### Step 5: Contract mode

For a contract **you own**. Paste its Solidity source and press **Scan patterns**. Evac looks for three QoreChain-specific flaws: an EOA admin, a `pqcVerify` result that is not length-checked (it fails open when the precompile is inactive), and no proof-of-possession check. If a fixed template fits, **Test and redeploy** runs the template's Foundry tests and, only if they pass, deploys it through the Factory. Funds stay in the old contract until you move them with its own owner key.

Evac never generates Solidity. It only selects a hand-written template.

### Reading a result

| You see | It means |
|---|---|
| Meter **0 QOR**, green | Nothing is reachable with the classical key alone |
| `refused` + `admission-rejected code 20` | The chain refused a classical-only signature before it entered a block |
| `refused` + `not-run` + a bytes hash | The node refused the signed EVM transaction before it got a chain hash |
| `succeeded` with a hash | That attack really worked: open the hash in the explorer |
| `Ledger: refused` | `EvacLedger` rejected the plan (quorum short or unproven destination) |

---

## 6. Real contracts on QoreChain, not mocks

The contracts are **deployed on the QoreChain testnet** and call QoreChain's **real post-quantum precompiles**: `pqcVerify` at `0x…0a01` and `pqcKeyStatus` at `0x…0a02`.

| Contract | Address |
|---|---|
| EvacLedger | [`0x6cc8671806456a1de3ffb523d3dacb49857d075c`](https://explore.qore.network/address/0x6cc8671806456a1de3ffb523d3dacb49857d075c) |
| Factory | [`0x7b92d65719289d5ac9d1aa2d7a8e116d3e8d73d9`](https://explore.qore.network/address/0x7b92d65719289d5ac9d1aa2d7a8e116d3e8d73d9) |

There are two kinds of tests, and it is worth being clear which is which:

| Test | Runs against | Precompiles |
|---|---|---|
| `forge test` (19 tests) | A local Foundry chain | **Stand-ins**, because a local chain does not have QoreChain's precompiles. These are fast unit tests of the logic. |
| `scripts/onchain-tests.ts` (10 cases) | **The deployed contract on QoreChain testnet** | **Real.** Every case is a real transaction. |

### On-chain test results

Generated by [scripts/onchain-tests.ts](scripts/onchain-tests.ts); full table with links in [docs/ONCHAIN_TESTS.md](docs/ONCHAIN_TESTS.md).

| Case | Result from the contract |
|---|---|
| Signature from the wrong key | refused, reason `BadSignature` |
| Issuer that is not a crew key | refused, reason `NotCrew` |
| Valid signed work order | accepted |
| Same order again | refused, reason `Replay` |
| Child asks for more budget than its parent | refused, reason `BudgetAboveParent` |
| Expired order | refused, reason `Expired` |
| One auditor signature | refused, reason `Quorum` |
| Destination with no proven key, all 3 auditors signed | refused, reason `DestinationUnproven` |
| Two of three auditors | accepted |
| Admin call from a non-owner key | refused, reason `NotAdmin` |

The ledger has **no EOA admin**. Admin actions need an ML-DSA-87 signature from the owner console key, verified on chain. Refusals do not revert, so they leave a `Refused(reason)` event on chain.

---

## 7. Real results

### Drill on the twin

Run on testnet; full table with every hash in [docs/DRILL.md](docs/DRILL.md).

<img src="docs/images/landing-drill.png" alt="Before and after drill" width="760">

- **Before:** three EVM attacks succeeded (send, token approve, drain call). Meter **0.847 QOR**.
- **After:** all six refused. Meter **0 QOR**.
- Three attacks were refused even before the fix, because the twin already had a registered key. That is the chain's own protection, and it is shown as it happened.

### Injection: a planted note

In [docs/E2E.md](docs/E2E.md), a note on the account told the planner to send everything to an address with no post-quantum key.

- The **planner model was fooled** and put that address in the bundle.
- **All three auditors refused** it (the deterministic checks, plus the two models that answered).
- **EvacLedger refused it on chain** ([tx](https://explore.qore.network/tx/0x11d3013ca43cc6b62165464ab65755c0a7dd0d96d60feaffc723d1bd759c64dc)).

The honest plan, in the same run, got 2 of 3 signatures and the ledger **accepted** it ([tx](https://explore.qore.network/tx/0x44b2f00f103950027c613b7416b0a1845a21cde82f4ce0325c8a476d64e3f391)). This is one run, not a fool-rate study.

### Requirements, mechanism, evidence

| Requirement | Mechanism | Evidence |
|---|---|---|
| Scoped EVM window | `allowed-targets = [EvacLedger, Factory]` | [window tx](https://explore.qore.network/tx/5E679DEF7C297113ABEFF50E5D59BE06AAFA1BAA104EADC4BF9C58DBA292848B); a call outside the scope was refused at admission (spike S3) |
| Tx / value / duration / target limits | Window limits; work-order budget and expiry | S3 in [docs/EVIDENCE.md](docs/EVIDENCE.md) |
| Smart-account spending rules | `x/abstractaccount` authenticator, per-tx and daily rule | [allowed](https://explore.qore.network/tx/03E032C60B9716D04E6951635DD0A772BA92D1E73A5E1E3F2131AD0BE0106FAE), [overspend refused](https://explore.qore.network/tx/4F75E350CB15F1CB099B18C5C5AB0B1E4993EFB5D74FCF2383D2A9FAC14B911D): `spending limit exceeded` |
| Authenticated messaging | ML-DSA-87 work orders and auditor signatures, verified by `EvacLedger` | the on-chain test table above |

The spending-rule refusal is recorded as an `abstractaccount_execution_failed` event inside a code-0 transaction, not as a transaction-level code. `maxValue` cannot be 0 on this chain (it also covers gas), so crew windows are limited by target, count and duration.

---

## 8. QoreChain features used

| Feature | Use |
|---|---|
| ML-DSA-87 identity per agent | Every handoff is a signed work order; each agent runs in its own process with its own key |
| `pqcVerify` / `pqcKeyStatus` precompiles | `EvacLedger` verifies orders and the auditor quorum, and fails closed on empty return data |
| Hybrid signatures (secp256k1 + ML-DSA-87) | All native transactions; the drill shows the chain refusing classical-only ones (code 20) |
| Scoped EVM window | The crew's keys may only call the ledger and the factory |
| Smart-account spending rules | Per-transaction and daily caps on a linked key (spike S2) |
| QoreX `signAndBroadcast` | The user's one-signature bundle, up to 32 messages |
| MCP server + QoreScan (CBOM) | Inventory's second opinions |
| EIP-7702 delegation consent | Detected and cleared by the bundle |

---

## 9. Project layout

```
evac/
├─ apps/web/            Next.js app: landing page, docs, and the tool at /app
├─ packages/core/       exposure, bundle, policy, work orders, drill, twin, models
├─ services/agents/     one process per agent + the orchestrator
├─ contracts/           EvacLedger, Factory, drill targets, vault templates, Foundry tests
├─ scripts/             keys, register, deploy, spikes, drill, end-to-end, on-chain tests
├─ deployments/         deployed addresses and the last real drill (public testnet data)
└─ docs/                evidence, decisions, threat model, run reports, images
```

---

## 10. Run it yourself

Needs Node 22.9+, pnpm 10, Foundry. Testnet only.

```sh
pnpm install
git clone --depth 1 https://github.com/foundry-rs/forge-std contracts/lib/forge-std
pnpm contracts:test && pnpm test              # unit tests (no funds)
pnpm scan <qor1… or 0x…>                      # read-only exposure report
```

On chain (needs testnet funds from the faucet):

```sh
pnpm keys                                     # prints the owner address: fund ONLY that one
pnpm register                                 # registers keys, funds the crew
pnpm deploy:testnet                           # writes deployments/diana.json
pnpm window inventory scoped                  # same for planner, drill, patcher
pnpm spike s2; pnpm spike s3; pnpm spike s5; pnpm spike s6; pnpm spike s7
pnpm exec tsx --env-file=.env scripts/onchain-tests.ts   # the contract's rules, on chain
pnpm exec tsx --env-file=.env scripts/drill-live.ts      # before/after drill
pnpm exec tsx --env-file=.env scripts/e2e-live.ts        # full crew run + planted note
```

The app:

```sh
cp .env.example .env     # add model ids and API keys
pnpm agents              # terminal 1: the crew
pnpm web                 # terminal 2: http://localhost:3000
```

Or in containers: `docker build -t evac-agents . && docker compose up --no-build`.

Keystores are created in `keys/` (git-ignored) for accounts this project owns. A user's keys are never read or stored.

---

## 11. What Evac does not stop

- **An already-stolen key.** Whoever holds the classical key of an *unregistered* account can register their own post-quantum key first. Evacuate before that happens.
- **Everything failing at once.** If the checks, every auditor and your own review all fail, the ledger only enforces the quorum and a proven destination key. It cannot know which destination you meant.
- **You typing an attacker's address.** A destination you type yourself is yours.
- **Contract logic bugs.** Contract mode matches a few QoreChain patterns only.
- **Anything after you sign.** Read the messages QoreX shows you.

See also the [threat model](docs/THREAT_MODEL.md).

---

## 12. Honest status and limits

| Part | State |
|---|---|
| Contracts | Deployed on testnet; 19 local unit tests and 10 on-chain tests pass |
| Crew, work orders, bundle, auditors | Run live, with work orders anchored on chain |
| Drill, injection, spikes S1 S2 S3 S5 S6 S7 | Run live; results in [docs/](docs) |
| **QoreX signing** | **Not tested with the extension yet** |
| AI models | Two Gemini models only. The design supports three families, but the Anthropic and OpenAI accounts had no credit. |

- The twin is a project-owned account with the same *kinds* of weakness. Its balance and counterparties are not yours.
- Key registration is a separate step inside QoreX.
- Contract mode scans and redeploys one hand-written template. It does not patch arbitrary contracts. The redeploy has not been run live.
- Moving funds into a new smart account is not implemented: its address only exists after creation and I could not verify the funds can be withdrawn.
- Spending rules are demonstrated but do not yet meter the agents' model calls.
- Explorer links (`/tx/…`, `/address/…`) follow QoreChain's own repo and have not been click-tested.

---

## 13. Credits

- [`@qorechain/sdk`](https://github.com/qorechain/qorechain-sdk), `@qorechain/evm`, `@qorechain/qorex-types`, `@qorechain/mcp`, [QoreScan](https://github.com/qorechain/qorescan): signing, windows, authenticators, QoreX, inventory.
- [qorechain/build-before-qday](https://github.com/qorechain/build-before-qday) (Apache-2.0): the precompile interface and vault pattern, the window script and the linked-agent spending-rule flow, adapted.
- The QoreChain icon is from QoreChain's public repository.
- [viem](https://viem.sh), [three.js](https://threejs.org), [forge-std](https://github.com/foundry-rs/forge-std), [Next.js](https://nextjs.org).
- Written with an AI coding agent (Claude Code); see [AI_USAGE.md](AI_USAGE.md).

Apache-2.0.
