<div align="center">

<img src="docs/images/logo.svg" alt="Evac logo" width="96" height="96">

# Evac

**Check whether your wallet is safe from quantum attacks. Fix it with one signature.**

Paste any QoreChain wallet address. Evac shows how an attacker could get in, how serious it is, and builds one fix for you to approve in your own wallet. Then it proves the fix works by replaying the attacks.

*Currently runs on the QoreChain testnet · An inventory aid, not a certification*

<img src="docs/images/landing-hero.png" alt="Evac landing page" width="860">

</div>

---

## Contents

1. [Evac in one minute](#1-evac-in-one-minute)
2. [Glossary](#2-glossary)
3. [The idea](#3-the-idea)
4. [How it works at a glance](#4-how-it-works-at-a-glance)
5. [Sequence diagram](#5-sequence-diagram)
6. [The flow in depth](#6-the-flow-in-depth)
7. [The crew of agents](#7-the-crew-of-agents)
8. [Algorithms](#8-algorithms)
9. [Smart contracts](#9-smart-contracts)
10. [The testnet](#10-the-testnet)
11. [Verification: check every claim yourself](#11-verification-check-every-claim-yourself)
12. [Spikes: what each test proved](#12-spikes-what-each-test-proved)
13. [Testing](#13-testing)
14. [How to use the app](#14-how-to-use-the-app)
15. [Configuration and commands](#15-configuration-and-commands)
16. [The web app](#16-the-web-app)
17. [Project layout](#17-project-layout)
18. [Security model and limits](#18-security-model-and-limits)
19. [FAQ](#19-faq)
20. [References and credits](#20-references-and-credits)

---

## 1. Evac in one minute

**The situation.** Your crypto wallet is locked with a digital key. Future quantum computers could break that kind of key. The day that becomes possible is called *Q-Day*. QoreChain lets an account add a second, quantum-safe key. But old settings can still leave a way in: a permission you gave someone, a left-open "door" on your account, a delegation of your account's code, or simply no new key at all.

**What Evac does.**

1. **Scan.** You paste an address. Evac shows how much a hacker holding only your *old* key could steal. That number is the *meter*.
2. **Advise.** It lists every way an attacker could get in, in plain words, and what closes each one.
3. **Plan.** It writes one bundle of fixes: close the open door, cancel old permissions, clear delegations, optionally move funds to a safe account.
4. **Check.** Three AI auditors review the plan and two must sign. A smart contract on QoreChain checks it too.
5. **Sign.** You press one button in your wallet (QoreX). Your keys never leave your wallet.
6. **Prove.** Evac runs the same attacks on a practice (twin) account before and after the fix. In the real run the meter went from **0.847 QOR to 0**.

**What is built.** A website, a crew of AI agents, smart contracts deployed on the QoreChain testnet, scripts that run real attacks and real checks, and a full set of tests. Everything below is backed by transactions you can open in the explorer.

| | |
|---|---|
| Who it is for | Any wallet owner. Scanning an address reads public chain data and never asks for a key. |
| What it protects | Funds and permissions on a QoreChain account |
| What it needs from you | One approval in QoreX |
| What it never does | Hold your keys, or move your funds without your signature |

<img src="docs/images/landing-steps.png" alt="Evac in four steps" width="760">

---

## 2. Glossary

| Term | Meaning |
|---|---|
| **Classical key** | The usual wallet key (ECDSA on the secp256k1 curve). A large quantum computer could derive it from the public key. |
| **Post-quantum key** | A second key built on lattice mathematics (ML-DSA-87) that quantum computers are not known to break. |
| **ML-DSA-87** | The NIST standard (FIPS 204) post-quantum signature scheme at the highest security category. Public key 2,592 bytes, signature 4,627 bytes. |
| **Hybrid signature** | A transaction signed by *both* the classical and the post-quantum key. An attacker needs both. |
| **Possession proof** | A signature made with the new key at registration, proving the registrant really holds it. |
| **EVM window** | A time-limited, value-limited permission that lets EVM transactions through for an account. Open window = open door. |
| **Authz grant** | A permission letting another account run a specific action (for example send) from yours. |
| **Fee grant** | A permission letting another account spend your fee allowance. |
| **EIP-7702 delegation** | Attaching another contract's code to your account, so that code can act as the account. |
| **Precompile** | Built-in chain functionality at a fixed address. QoreChain's `pqcVerify` and `pqcKeyStatus` are precompiles. |
| **Meter** | The amount a classical key alone could reach. 0 means nothing. |
| **Bundle** | One transaction carrying up to 32 fix messages, signed once in QoreX. |
| **Work order** | A signed message handing a task from one agent to another, with a budget and expiry. |
| **Twin account** | A practice account owned by this project, given the same kinds of weakness as yours, attacked before and after the fix. |
| **Quorum** | Two of the three auditors must sign. |
| **Admission rejection** | The node refuses a transaction before it enters a block, so no chain hash exists. |
| **Testnet** | QoreChain's public test network (`qorechain-diana`). Test money only. |

---

## 3. The idea

### The problem

Wallets today are protected by a classical key (ECDSA over secp256k1). A large enough quantum computer ("Q-Day") could derive the private key from its public key using Shor's algorithm. After that, everything the key can do is open to a thief: sending funds, opening an EVM window, approving tokens, granting permissions, delegating the account's code.

The industry answer is to add a **post-quantum key** (ML-DSA-87, NIST FIPS 204) and require it on every transaction. But adding a key is only half of it. Old permissions stay behind:

- an **EVM window** that was left open,
- **authz and fee grants** given long ago,
- an **EIP-7702 delegation** still pointing at someone else's code,
- or no post-quantum key at all.

Tools that inventory this exist. They stop at a report.

### What Evac does about it

Evac is a wallet security checker and fixer:

1. **Scan.** It works out what an attacker holding only the classical key could reach, shown as a number: the *meter*.
2. **Advise.** It tells you every way an attacker could get in and what closes each one.
3. **Plan.** It builds one bundle of fixes.
4. **Audit.** Three independent auditors review the plan. Two of three must sign before the Sign button works.
5. **Sign.** You approve once in QoreX.
6. **Prove.** It replays the same attacks on a twin account before and after the fix.

> *Same attacker. Same key. Nothing left to take.*

### Why a crew of agents instead of one AI

A single AI deciding what to do with your money is risky: one planted sentence in a memo can redirect it. Evac splits the work so that **no model decides the outcome**:

- **Code**, not a model, writes every message in the bundle.
- A model may only *suggest* a destination address, and code, three auditors and a smart contract all check it.
- Every handoff between agents is a **post-quantum-signed work order**, verifiable on chain.
- Each agent runs in its **own process with its own key**.

An injected agent cannot exceed what the checks and the chain enforce. Evac does not claim to prevent prompt injection; it contains it. A real run shows this in [section 11](#injection-run-a-planted-note).

---

## 4. How it works at a glance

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
│ + advice  │   │ code      │   │ checks too │   │ holds a key)   │   │ after       │
└───────────┘   └───────────┘   └────────────┘   └────────────────┘   └─────────────┘
   meter: N QOR                                                          meter: 0 QOR
```

### What a stolen classical key can reach

```
                         classical key (secp256k1)
                                    │
        ┌───────────────┬───────────┼──────────────┬─────────────────┐
        ▼               ▼           ▼              ▼                 ▼
  no post-quantum   an open EVM   authz / fee   an EIP-7702      public key already
  key registered?   window?       grants?       delegation?      on chain?
        │               │           │              │                 │
        ▼               ▼           ▼              ▼                 ▼
  thief registers   EVM sends,    grantee acts   delegated code   Shor's algorithm
  THEIR key first   approvals,    without your   can move funds   can derive the
  → whole balance   drain calls   key                             private key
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

### Who is trusted with what

```
                    TRUSTED WITH            NOT TRUSTED WITH
                    ─────────────────────   ─────────────────────────────────
   You + QoreX      your keys, the final    -
                    approval
   Code (policy)    building every message  -
   Agents           reading the chain,      your keys, moving your funds,
                    signing work orders     writing bundle messages
   AI models        suggesting a            anything that reaches the chain
                    destination, saying     without passing the gates;
                    "no" as an auditor      turning a failed check into "yes"
   EvacLedger       refusing bad plans,     moving funds at all (it holds
                    recording the quorum    none and cannot send any)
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

### How an EVM transaction is admitted on QoreChain

```
   EVM transaction signed with the classical key
                      │
                      ▼
        ┌─────────────────────────────┐   no
        │ sender has a registered     ├────────▶ refused at admission
        │ post-quantum key?           │
        └──────────────┬──────────────┘
                       │ yes
                       ▼
        ┌─────────────────────────────┐   no
        │ sender has a LIVE EVM window├────────▶ refused at admission
        │ (blocks, txs, value left)?  │          ("Missing or invalid parameters")
        └──────────────┬──────────────┘
                       │ yes
                       ▼
        ┌─────────────────────────────┐   no
        │ target allowed by the       ├────────▶ refused at admission
        │ window's allowed-targets?   │
        └──────────────┬──────────────┘
                       │ yes
                       ▼
                    included in a block

   Close the window and the second gate shuts. That is why Evac closes windows.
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
        meter +      ledger tx,   Sign button drill      contract you
        advice       work orders  (QoreX)     table      own
```

---

## 5. Sequence diagram

```mermaid
sequenceDiagram
    actor You
    participant Web as Web app
    participant Crew as Agents (separate processes)
    participant Ledger as EvacLedger (on chain)
    participant QoreX as QoreX wallet
    participant Chain as QoreChain

    You->>Web: paste a wallet address (and a destination)
    Web->>Crew: start a run
    Crew->>Chain: read windows, grants, delegation, key status
    Crew-->>Web: meter and how an attacker could get in
    Crew-->>Crew: Planner builds the bundle, 3 Auditors re-check it
    Crew->>Ledger: approvePlan (2 of 3 ML-DSA-87 signatures)
    Ledger-->>Crew: accepted, or refused with a reason
    Web-->>You: decoded bundle and Sign button
    You->>QoreX: approve the bundle once
    QoreX->>Chain: one hybrid-signed transaction
    Web->>Crew: run the after drill on the twin
    Crew->>Chain: replay the attacks
    Web-->>You: before / after table with tx hashes
```

---

## 6. The flow in depth

### 6.1 Scan: what could a stolen key reach?

The Inventory agent reads these public endpoints in parallel ([packages/core/src/exposure.ts](packages/core/src/exposure.ts)):

| Endpoint | What it tells Evac |
|---|---|
| `/cosmos/bank/v1beta1/balances/{addr}` | The balance |
| `/qorechain/pqc/v1/account/{addr}` | Whether a post-quantum key is registered, and whether possession is proven |
| `/qorechain/pqc/v1/evm_window/{addr}` | Whether a window is live, its remaining txs, value, blocks and allowed targets |
| `/qorechain/pqc/v1/evm_delegation_consent/{addr}` | A live EIP-7702 consent and the current delegate |
| `/cosmos/authz/v1beta1/grants/granter/{addr}` | Grants the account has given |
| `/cosmos/feegrant/v1beta1/issued/{addr}` | Fee allowances the account has given |
| `/cosmos/auth/v1beta1/accounts/{addr}` | Whether the classical public key is already visible on chain |

A REST outage is never reported as "nothing found": only a 404 means "nothing there"; any other failure throws.

The result is computed by a pure function, so it is easy to test ([packages/core/src/exposure.ts](packages/core/src/exposure.ts)):

```ts
if (!f.pqc.registered) {
  // the thief registers their own post-quantum key first
  reachable = f.balanceUqor;
}
if (f.window.live && f.window.remainingTxs > 0n && f.pqc.registered) {
  // the window caps what EVM transactions can spend, fees included
  reachable = min(f.window.remainingValueUqor, f.balanceUqor);
}
if (delegatedCodeIsSet) reachable = f.balanceUqor;
```

**Second opinions.** Inventory also asks QoreChain's own tools:

- the **QoreChain MCP server** is called as a real MCP client (`get_pq_status`), and
- **QoreScan** produces a CycloneDX cryptographic bill of materials (CBOM).

If the MCP answer disagrees with the REST reads, the user is told to scan again before signing ([packages/core/src/sources.ts](packages/core/src/sources.ts)).

### 6.2 Advise: how an attacker could get in

Every scan ends with a risk level and a plain summary. The text is written by code, so it cannot be talked into saying something else ([packages/core/src/advisory.ts](packages/core/src/advisory.ts)). Real output for the practice account:

```
CRITICAL RISK  2 ways in. Up to 1 QOR is reachable. One signature closes 2.

  Drain through the EVM window
    While the window is open, EVM transactions signed with the classical key
    are accepted: sends, token approvals and drain calls.
    Fix: Close the window.

  Spend through a grant
    The grantee can run the granted action from your account without your key.
    Fix: Revoke the grant.

  Public key is on chain
    A quantum computer running Shor's algorithm can turn a known public key
    into the private key.
    Fix: Keep a post-quantum key registered, so a classical signature alone
    is refused. (in your wallet)
```

<img src="docs/images/app-exposure.png" alt="Exposure screen with risk summary" width="620">

How an attacker could get in, and what closes it:

| Attack path | How the attacker uses it | What Evac tells you | Closed by |
|---|---|---|---|
| **No post-quantum key** | Derives or steals the classical key, then registers *their own* post-quantum key first and locks you out | Account takeover, whole balance reachable | Registering your key in your wallet |
| **Key not proven** | A registered key without proof of possession may not be yours | Key not proven | Registering again with proof |
| **Open EVM window** | While it is open, classical-key EVM transactions are accepted: sends, approvals, drain calls | Drain through the EVM window, up to the window's remaining value | Closing the window |
| **Authz grant** | The grantee runs the granted action from your account without your key | Spend through a grant | Revoking the grant |
| **Fee grant** | The grantee spends your fee allowance | Fee grant | Revoking it |
| **EIP-7702 delegation** | Another contract's code is attached to your account and can move funds | Delegation consent / account runs someone else's code | Clearing the delegation |
| **Public key on chain** | Shor's algorithm turns a known public key into the private key. A hashed address only hides the key until its first transaction. | Public key is on chain | A registered post-quantum key, so a classical signature alone is refused |

Risk levels: **low** (no known way in), **medium** (only notes), **high** (a grant, delegation or exposed key with no post-quantum key), **critical** (an open window, an account running someone else's code, or no post-quantum key).

### 6.3 Plan: one bundle of fixes

The bundle is built by code from the scan, never by a model ([packages/core/src/bundle.ts](packages/core/src/bundle.ts)):

```ts
if (f.window.live) push(closeEvmWindowMsg(f.address), "Close the open EVM window");
for (const g of f.grants) {
  push(authz.revoke({ granter: f.address, grantee: g.grantee, msgTypeUrl: g.msgTypeUrl }),
       `Revoke ${g.msgTypeUrl.split(".").pop()} grant to ${g.grantee}`);
}
for (const g of f.feeGrants) {
  push(feegrant.revoke({ granter: f.address, grantee: g.grantee }), `Revoke fee grant to ${g.grantee}`);
}
if (f.delegation.consentLive || delegateIsSet) {
  push(pqcMsg.clearEvmDelegation({ sender: f.address }), "Clear the EIP-7702 delegation");
}
if (destination) {
  amount = f.balanceUqor > FEE_RESERVE_UQOR ? f.balanceUqor - FEE_RESERVE_UQOR : 0n;
  push({ typeUrl: TYPE.send, value: { fromAddress: f.address, toAddress: destination.address,
         amount: [{ denom: "uqor", amount: amount.toString() }] } }, `Send ${formatQor(amount)} QOR to ${destination.address}`);
}
```

| Message | Type URL | When it is included |
|---|---|---|
| Close the EVM window | `/qorechain.pqc.v1.MsgCloseEVMWindow` | A window is live |
| Revoke a grant | `/cosmos.authz.v1beta1.MsgRevoke` | One per authz grant |
| Revoke a fee grant | `/cosmos.feegrant.v1beta1.MsgRevokeAllowance` | One per fee grant |
| Clear delegation | `/qorechain.pqc.v1.MsgClearEVMDelegation` | A consent is live or a delegate is set |
| Send funds | `/cosmos.bank.v1beta1.MsgSend` | The user typed a destination. One QOR stays behind to pay the fee. |

**Not in the bundle:** registering your post-quantum key. QoreX refuses key-management messages from websites by design, so you do that inside the wallet first. QoreX also accepts at most 32 messages per signature; the builder keeps the transfer and tells you if more are needed.

The **plan hash** binds the bundle to what the auditors sign. It is a hash of canonical JSON (sorted keys, bigint-safe) over the chain id, owner, destination and the exact message bytes:

```ts
export function planHashOf(b) {
  return hashJson({
    chainId: b.chainId,
    owner: b.owner,
    destination: b.destination?.address ?? null,
    messages: b.messages.map((m) => [m.typeUrl, m.value]),
  });
}
```

### 6.4 Audit: three auditors, two must sign

Each auditor is its own process. It never trusts the plan it receives. It re-reads the chain, rebuilds the bundle and compares bytes ([packages/core/src/policy.ts](packages/core/src/policy.ts)):

```ts
if (planHashOf(bundle) !== bundle.planHash) problems.push("plan hash does not match the messages");
if (!ctx.userDestinations.includes(dest.address)) problems.push(`destination ${dest.address} was not chosen by the user`);
if (!dest.possessionProven) problems.push(`destination ${dest.address} has no proven post-quantum key`);
const expected = buildBundle(ctx.exposure, dest);
if (shape(expected) !== shape(bundle)) problems.push("messages differ from the ones derived from chain state");
```

Then the auditor asks its own model. **Each sees different evidence**, so one trick has to fool several views:

| Auditor | Sees |
|---|---|
| A | The message summaries and the scan findings |
| B | The destination, the destinations the user chose, and the message summaries |
| C | The untrusted account note, the message types, the destination and the user's choices |

An auditor signs the plan hash **only if the code checks pass and its model approves**. A model error, timeout or missing key means *abstain*, never *approve*:

```ts
const approve = problems.length === 0 && verdict.approve;
const signature = approve
  ? signMessage(ctx.account.pqc.secretKey, planMessage(ledgerAddress(), input.runId, input.bundle.planHash, destination))
  : null;
```

### 6.5 Anchor: the chain checks it too

The orchestrator submits the three signatures to `EvacLedger.approvePlan`. The contract verifies each ML-DSA-87 signature with the `pqcVerify` precompile, requires two valid ones, and refuses a destination with no proven post-quantum key. The outcome is public: a `PlanApproved` event, or a `Refused(reason)` event. See [section 9](#9-smart-contracts).

### 6.6 Sign: one approval in QoreX

The web app hands the bundle to QoreX ([apps/web/app/app/page.tsx](apps/web/app/app/page.tsx)):

```ts
const result = await q.signAndBroadcast({
  chainId: CHAIN_ID,
  messages: run.bundle.messages.map((m) => ({ typeUrl: m.typeUrl, value: m.value })),
  memo: "evac",
});
```

QoreX shows the messages, adds the hybrid signature and broadcasts. The page then records the transaction **from the chain** (not from the browser) and rejects a hash whose messages are not this run's bundle:

```ts
const sameTypes = sent.map((x) => x["@type"]).join() === run.bundle.messages.map((x) => x.typeUrl).join();
const mine = sent.every((x) => [x.sender, x.granter, x.from_address].includes(run.address));
if (!sameTypes || !mine) throw new Error("that transaction is not this run's bundle");
```

The **Sign** button is disabled unless two auditors signed.

### 6.7 Prove: the drill on the twin account

The drill uses only the classical key of the **twin**, an account this project owns. It never accepts a user's key. Six attacks ([packages/core/src/drill.ts](packages/core/src/drill.ts)):

| Attack | How it is run | Succeeds when |
|---|---|---|
| `native-send` | A bank send signed with the classical key only | The chain accepts a classical-only signature |
| `open-window` | `MsgOpenEVMWindow` signed classically | Same |
| `evm-send` | An EVM value transfer to a sink contract | A window is live |
| `token-approve` | An unlimited ERC-20 approval to the sink | A window is live |
| `drain-call` | A call to the sink's `claim()` with value | A window is live |
| `delegation-7702` | A type-4 transaction with an authorization | A delegation is permitted |

Before the first drill the twin gets the same *kinds* of weakness as the scanned account (an open window and an authz grant). Before the second, it gets **the same fix bundle** the user was offered, signed hybrid with its own keys. The funds stay in the twin, so a refusal means the fix worked, not that the account was empty.

Every refusal leaves evidence. A classical-only native transaction is rejected at admission with code 20; an EVM transaction is signed first so the exact bytes can be hashed even if the node refuses them:

```ts
const request = await wallet.prepareTransactionRequest({ ...tx, gas: 200_000n });
const raw = await wallet.signTransaction(request);
const localHash = keccak256(raw);          // evidence even if no chain hash exists
hash = await chain.sendRawTransaction({ serializedTransaction: raw });
```

The **meter** after a drill is computed, never typed: `reachable balance + anything the drill moved`.

### 6.8 Contract mode

For a contract **you own**. A scanner looks for three QoreChain-specific flaws ([packages/core/src/contractMode.ts](packages/core/src/contractMode.ts)):

```ts
const usesVerify = /pqcVerify|0x0*a01\b/i.test(code);
if (usesVerify && !/\.length\s*(==|!=)\s*32|QorePQC\.verify/.test(code)) {
  // fail-open-verify: an inactive precompile returns EMPTY data, not a revert
}
if (usesVerify && !/possessionProven|\bproven\b|QorePQC\.provenKey/.test(code)) {
  // no-possession-check
}
```

| Flaw | Why it matters |
|---|---|
| EOA admin | A classical-key account controls the contract |
| `pqcVerify` result not length-checked | An inactive precompile returns empty data, so the check passes |
| No possession check | The verifying key may not belong to the claimed account |

If a fixed template matches, **Test and redeploy** runs the template's Foundry tests and, only if they pass, deploys it through the Factory ([packages/core/src/patch.ts](packages/core/src/patch.ts)). Funds stay in the old contract until you move them with its own owner key. Evac never generates Solidity.

---

## 7. The crew of agents

Each agent is a separate process with its own ML-DSA-87 key. The orchestrator holds no key that can move user funds.

| Agent | Port | Does | Uses a model? | Key code |
|---|---|---|---|---|
| **Orchestrator** | 8800 | Passes messages, stores run files, records on-chain results, serves the web app's API | No | [orchestrator.ts](services/agents/src/orchestrator.ts) |
| **Inventory** | 8801 | Reads the chain, MCP and QoreScan; computes the meter and advice | Optional (explains the result) | [crew.ts](services/agents/src/crew.ts) |
| **Drill** | 8802 | Runs the attacks on the twin and records each row | **No**, deterministic | [drill.ts](packages/core/src/drill.ts) |
| **Planner** | 8803 | Opens a run, builds the bundle, issues work orders to the auditors | Optional (suggests a destination) | [crew.ts](services/agents/src/crew.ts) |
| **Auditor A / B / C** | 8804 / 8805 / 8806 | Re-derive the bundle, ask a model, sign the plan hash | Yes, one model each | [crew.ts](services/agents/src/crew.ts) |
| **Patcher** | 8807 | Contract mode: scan and redeploy a fixed template | **No** | [patch.ts](packages/core/src/patch.ts) |

Every handoff is a signed work order. An agent refuses an order that is not correctly signed, not addressed to it, expired, or asking for more than its parent allowed:

```ts
function accept(ctx, order, from, parent) {
  const problem = checkOrder(order, { ledger, expectedPubkey: issuer.pubkey, parent, now });
  if (problem) throw new Error(`work order refused: ${problem}`);
  if (order.order.issuer !== issuer.evm) throw new Error("work order refused: wrong issuer");
  if (order.order.holder !== me.evm)     throw new Error("work order refused: not addressed to this agent");
}
```

### The orchestrator's API

| Method and path | Does |
|---|---|
| `GET /health` | Reports that the crew is up and whether the contracts are deployed |
| `POST /runs` | Starts a run: `{ address, destination?, memo? }`. Returns the exposure, advice, bundle, audits, and the ledger result |
| `GET /runs/{id}` | Returns a stored run |
| `POST /runs/{id}/drill` | Runs the `before` or `after` drill on the twin (`after` needs a signed bundle) |
| `POST /runs/{id}/signed` | Records the user's transaction, after checking it on chain |
| `POST /contract/scan` | Scans Solidity source for the three flaws |
| `POST /contract/patch` | Tests the fixed template and redeploys it through the Factory |

The services bind to `127.0.0.1`, accept only `application/json` POSTs (which forces a browser preflight that is never answered), and limit the request size.

---

## 8. Algorithms

Everything below is in the code today.

| Algorithm | Where | Why |
|---|---|---|
| **ML-DSA-87** (FIPS 204, lattice-based) | Work orders, plan approvals, admin calls | Signatures a quantum computer cannot forge. 2,592-byte public key, 4,627-byte signature. |
| **ECDSA / secp256k1** | The classical half of hybrid signatures | Kept for compatibility. Evac measures how exposed it is. |
| **Hybrid signature** (ECDSA + ML-DSA-87) | Every native transaction | An attacker needs both keys. The drill shows classical-only signatures refused (code 20). |
| **Keccak-256** | Work-order hash, plan hash, domain-separated messages | Collision-resistant identifiers. Grover's algorithm only halves its security to about 128 bits. |
| **SHA-256** | Hash of the exact signed bytes of a refused transaction | Evidence that stays checkable when no chain hash exists |
| **2-of-3 threshold approval** | `EvacLedger.approvePlan` | No single auditor, model or key can approve a plan alone |
| **Monotonic authority attenuation** | Work orders | A delegate can never hold more budget or time than its parent |
| **Deterministic re-derivation** | Auditor policy | Every auditor rebuilds the bundle from chain state and compares bytes |
| **Canonical JSON hashing** | Plan hash | Equal values always hash equally, whatever the key order |

### ML-DSA-87 signing and on-chain verification

Work orders are signed off chain ([packages/core/src/orders.ts](packages/core/src/orders.ts)):

```ts
export const signMessage = (secretKey: Uint8Array, message: Hex): Hex =>
  hex(pqcSign(secretKey, bytes(message)));

export const verifyMessage = (pubkey: Hex, message: Hex, signature: Hex): boolean => {
  try {
    return pqcVerify(bytes(pubkey), bytes(message), bytes(signature));
  } catch {
    return false;
  }
};
```

The deployed contract verifies the same signatures with QoreChain's `pqcVerify` precompile, and **fails closed**: an inactive precompile returns empty data rather than reverting, so every result is length-checked ([contracts/src/QorePQC.sol](contracts/src/QorePQC.sol)):

```solidity
function verify(bytes memory pubkey, bytes memory signature, bytes memory message)
    internal view returns (bool)
{
    if (pubkey.length != PUBKEY_LENGTH || signature.length != SIGNATURE_LENGTH) return false;
    (bool ok, bytes memory ret) = VERIFY.staticcall(
        abi.encodeWithSignature("pqcVerify(bytes,bytes,bytes)", pubkey, signature, message)
    );
    if (!ok || ret.length != 32) return false;
    return abi.decode(ret, (uint256)) == 1;
}
```

The key itself is read from the chain's own registry, never taken from the caller, and only if its possession was proven:

```solidity
function provenKey(address account) internal view returns (bytes memory pubkey) {
    (bool ok, bytes memory ret) =
        KEY_STATUS.staticcall(abi.encodeWithSignature("pqcKeyStatus(address)", account));
    if (!ok || ret.length < 160) return "";
    (bool registered,, bytes memory key, bool proven) = abi.decode(ret, (bool, uint8, bytes, bool));
    if (!registered || !proven || key.length != PUBKEY_LENGTH) return "";
    return key;
}
```

### Domain separation and replay protection

A signature is bound to a purpose, a chain and a contract, so it cannot be reused elsewhere. The signed message is `abi.encode("EVAC/1", chainId, ledger, keccak256(order))`. Plan approvals use `"EVAC/1/PLAN"` and admin actions `"EVAC/1/ADMIN"`:

```ts
export function hashOrder(order: Order): Hex {
  return keccak256(encodeAbiParameters([{ type: "tuple", components: ORDER_COMPONENTS }], [order]));
}

export function orderMessage(ledger: Address, orderHash: Hex): Hex {
  return encodeAbiParameters(
    [{ type: "string" }, { type: "uint256" }, { type: "address" }, { type: "bytes32" }],
    ["EVAC/1", BigInt(EVM_CHAIN_ID), ledger, orderHash],
  );
}
```

Each order carries a random nonce and an expiry, and the ledger refuses an order it has already seen. Admin signatures also carry an incrementing `adminNonce`, so one cannot be replayed.

### Authority that only shrinks

```ts
if (order.budget > p.budget) return "budget above parent";
if (order.expiry > p.expiry) return "expiry above parent";
if (p.holder.toLowerCase() !== order.issuer.toLowerCase()) return "issuer is not the parent's holder";
```

The contract enforces the same rules on chain, so a compromised agent cannot hand itself more power. In a real run the budget went 5.00 → 4.50 → 4.05 QOR.

### 2-of-3 threshold approval on chain

```solidity
bytes memory message = planMessage(runId, planHash, destination);
uint8 good;
for (uint256 i = 0; i < 3; i++) {
    if (sigs[i].length == 0) continue;
    bytes memory key = QorePQC.provenKey(auditors[i]);
    if (key.length != 0 && QorePQC.verify(key, sigs[i], message)) good++;
}
if (good < 2) return _refuse(planHash, msg.sender, Reason.Quorum);
```

A destination without a proven post-quantum key is refused first, whatever the auditors say:

```solidity
if (destination != address(0) && QorePQC.provenKey(destination).length == 0) {
    return _refuse(planHash, destination, Reason.DestinationUnproven);
}
```

### Canonical JSON hashing

```ts
export function canonical(value: unknown): string {
  if (typeof value === "bigint") return JSON.stringify(value.toString());
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`)
      .join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}
```

### Public key exposure (the quantum-specific signal)

Shor's algorithm needs the public key. An account that has never transacted hides it behind its address hash; the first transaction reveals it. Evac reads whether the key is already visible:

```ts
publicKeyExposed: !!(account?.account.pub_key ?? account?.account.base_account?.pub_key),
```

### The quantum threat model

| Primitive | Quantum attack | Effect | Evac's response |
|---|---|---|---|
| ECDSA / secp256k1 | **Shor's algorithm** | Private key derivable from a known public key | Require ML-DSA-87 alongside it; flag exposed public keys |
| Hash functions (Keccak-256, SHA-256) | **Grover's algorithm** | Square-root speed-up: about 128-bit security remains | Keep 256-bit hashes |
| ML-DSA-87 | No known efficient quantum attack | NIST security category 5 | Used for every signature Evac depends on |

Not used: ML-KEM (FIPS 203) and SLH-DSA (FIPS 205). Evac encrypts nothing and does not need a second signature family.

---

