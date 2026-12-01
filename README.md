<div align="center">

<img src="docs/images/cover.png" alt="Evac: check a wallet, close every way in, sign once" width="100%">

<img src="docs/images/logo.svg" alt="Evac logo" width="72" height="72">

# Evac

**Check whether your wallet is safe from quantum attacks. Fix it with one signature.**

Paste any QoreChain wallet address. Evac shows how an attacker could get in, how serious it is, and builds one fix for you to approve in your own wallet. Then it proves the fix works by replaying the attacks.

**Live: [evac.luffyy.tech](https://evac.luffyy.tech)** · **[Watch the video (under 3 minutes)](https://youtu.be/afutcqTUjwE)**

[![Built on QoreChain](https://build.qorechain.io/badge/evac.svg)](https://build.qorechain.io/p/evac)
[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-ffd60a.svg)](LICENSE)
![Network: Diana testnet](https://img.shields.io/badge/network-Diana%20testnet-17302d)
![Status: testnet only](https://img.shields.io/badge/status-testnet%20only-a8a38f)
![Tests: 19 contract, 19 unit, 50 end-to-end](https://img.shields.io/badge/tests-19%20contract%20%C2%B7%2019%20unit%20%C2%B7%2050%20e2e-4ade80)
![Post-quantum: ML-DSA-87](https://img.shields.io/badge/post--quantum-ML--DSA--87-ffd60a)

[Live site](https://evac.luffyy.tech) · [Video](https://youtu.be/afutcqTUjwE) · [How to use it](#14-how-to-use-the-app) · [How it works](#4-how-it-works-at-a-glance) · [Tech stack](#tech-stack) · [Deploy](docs/DEPLOY.md) · [Feedback for QoreChain](FEEDBACK.md)

[![Watch the Evac video](https://img.youtube.com/vi/afutcqTUjwE/hqdefault.jpg)](https://youtu.be/afutcqTUjwE)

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

### Tech stack

<img src="docs/images/tech-stack.png" alt="Evac technology stack with official logos" width="100%">

Every post-quantum step uses the official QoreChain packages (`@qorechain/sdk`, `@qorechain/evm`, `@qorechain/mcp`, `@qorechain/qorescan`, `@qorechain/qorex-types`). There is no custom cryptography.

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

## 9. Smart contracts

All contracts are Solidity 0.8.24, built with Foundry, deployed on the QoreChain testnet ([contracts/](contracts/)).

| Contract | Address | Purpose |
|---|---|---|
| **EvacLedger** | [`0x6cc8671806456a1de3ffb523d3dacb49857d075c`](https://explore.qore.network/address/0x6cc8671806456a1de3ffb523d3dacb49857d075c?network=testnet) | Records signed work orders, the 2-of-3 plan approval and the drill rows |
| **Factory** | [`0x7b92d65719289d5ac9d1aa2d7a8e116d3e8d73d9`](https://explore.qore.network/address/0x7b92d65719289d5ac9d1aa2d7a8e116d3e8d73d9?network=testnet) | A fixed target for contract-mode redeploys (CREATE2) |
| DrillToken | [`0x0501d594c8e94432933e0cf4d506fc73c65acdb7`](https://explore.qore.network/address/0x0501d594c8e94432933e0cf4d506fc73c65acdb7?network=testnet) | A minimal token the drill's approval attack targets |
| DrillSink | [`0x6b96a2a3100f913b36830c2573068367c54bde54`](https://explore.qore.network/address/0x6b96a2a3100f913b36830c2573068367c54bde54?network=testnet) | The contract the drill's value-moving attacks send to |

Library and templates (not deployed on their own): `QorePQC.sol` (fail-closed precompile wrappers), `GuardedVault.sol` (the fixed replacement template), `OpenVault.sol` (a deliberately flawed sample for the scanner).

### EvacLedger in detail

**The work order** ([contracts/src/EvacLedger.sol](contracts/src/EvacLedger.sol)):

```solidity
struct Order {
    uint8 v;            // version, must be 1
    bytes32 runId;      // one id for the whole run
    bytes32 task;       // what the order is for
    bytes32 parentHash; // the order this one derives from, or 0 for a root
    address issuer;     // who signed it
    address holder;     // who may act on it
    bytes32 inputHash;  // hash of what the issuer handed over
    bytes32 outputHash; // hash of what it expects back
    uint256 budget;     // may only shrink down a chain
    uint64 expiry;      // may only shrink down a chain
    uint64 nonce;       // random, makes each order unique
}
```

**State:**

| Variable | Meaning |
|---|---|
| `ownerKeyHash` (immutable) | `keccak256` of the owner console's ML-DSA-87 public key. There is no EOA admin. |
| `adminNonce` | Increments on each admin action, so a signature cannot be replayed |
| `isCrew[address]` | Which accounts may issue work orders and write drill rows |
| `auditors[3]` | The three auditor accounts whose signatures count |
| `hops[hash]` | Registered work orders |
| `planApproved[planHash]` | Plans that reached the quorum |
| `strikes[address]` | Counts refusals that carried a *valid* signature from that issuer |

**Functions:**

| Function | Who can call | What it does |
|---|---|---|
| `registerHop(order, sig)` | Anyone (authority is the signature) | Verifies the issuer is crew with a proven key and a valid ML-DSA-87 signature, then checks replay, expiry and attenuation, and stores the order |
| `approvePlan(runId, planHash, destination, sigs[3])` | Anyone | Refuses an unproven destination, then requires 2 of 3 valid auditor signatures |
| `recordDrill(runId, phase, rowHash)` | Crew accounts | Logs a drill row |
| `setCrewKey(account, allowed, ownerKey, sig)` | Anyone with the owner's signature | Adds or removes a crew account |
| `setAuditors(next[3], ownerKey, sig)` | Anyone with the owner's signature | Sets the three auditors (must be distinct and non-zero) |
| `hashOrder`, `orderMessage`, `planMessage`, `adminMessage` | View | The exact bytes that are hashed and signed |

**Refusals do not revert.** They return `false` and emit `Refused(id, subject, reason)`, so every refusal is public. A strike is counted only when the issuer's signature was valid, so a stranger cannot frame a crew key.

| Code | Reason | When |
|---|---|---|
| 1 | `BadVersion` | `order.v` is not 1 |
| 2 | `NotCrew` | The issuer is not a crew key |
| 3 | `NoProvenKey` | The issuer has no key with proven possession |
| 4 | `BadSignature` | The ML-DSA-87 signature does not verify |
| 5 | `Replay` | This order was already registered |
| 6 | `Expired` | `expiry` has passed |
| 7 | `UnknownParent` | The parent order is not registered |
| 8 | `NotHolder` | The issuer is not the parent's holder |
| 9 | `BudgetAboveParent` | The child asks for more than its parent |
| 10 | `ExpiryAboveParent` | The child outlives its parent |
| 11 | `RunMismatch` | The child belongs to a different run |
| 12 | `Quorum` | Fewer than 2 valid auditor signatures |
| 13 | `DestinationUnproven` | The destination has no proven post-quantum key |
| 14 | `AuditorsUnset` | Auditors were never set |
| 15 | `NotAdmin` | The admin signature is not from the owner key |

**Registering a work order** (trimmed):

```solidity
function registerHop(Order calldata order, bytes calldata sig) external returns (bool) {
    bytes32 h = hashOrder(order);
    if (order.v != 1) return _refuse(h, order.issuer, Reason.BadVersion);
    if (!isCrew[order.issuer]) return _refuse(h, order.issuer, Reason.NotCrew);
    bytes memory key = QorePQC.provenKey(order.issuer);
    if (key.length == 0) return _refuse(h, order.issuer, Reason.NoProvenKey);
    if (!QorePQC.verify(key, sig, orderMessage(h))) return _refuse(h, order.issuer, Reason.BadSignature);

    // From here on the issuer really signed this: refusals count as strikes.
    if (hops[h].exists) return _strike(h, order.issuer, Reason.Replay);
    if (order.expiry <= block.timestamp) return _strike(h, order.issuer, Reason.Expired);
    // ... parent, holder, run, budget and expiry checks ...
    hops[h] = Hop(true, order.holder, order.budget, order.expiry, order.runId);
    emit HopRegistered(h, order.runId, order.issuer, order.holder);
    return true;
}
```

**Admin without an admin account.** The owner console key signs, and the contract verifies the signature against the key hash fixed at deployment:

```solidity
function _admin(bytes32 action, bytes calldata ownerKey, bytes calldata sig) internal returns (bool) {
    if (keccak256(ownerKey) != ownerKeyHash || !QorePQC.verify(ownerKey, sig, adminMessage(action))) {
        emit Refused(action, msg.sender, Reason.NotAdmin);
        return false;
    }
    adminNonce++;
    return true;
}
```

**Events:** `HopRegistered`, `PlanApproved`, `Refused`, `DrillRow`, `CrewKeySet`, `AuditorsSet`.

### Factory

A target-scoped EVM window refuses direct contract creation, so contract mode redeploys through a fixed target. The created address is derived from the sender and a salt, and announced in an event:

```solidity
function deploy(bytes32 salt, bytes calldata initCode) external returns (address deployed) {
    bytes32 scoped = keccak256(abi.encode(msg.sender, salt));
    bytes memory code = initCode;
    assembly { deployed := create2(0, add(code, 0x20), mload(code), scoped) }
    if (deployed == address(0)) revert CreateFailed();
    emit Deployed(msg.sender, deployed, salt);
}
```

### The fixed vault template

`GuardedVault` replaces a flawed vault. Funds leave only with an ML-DSA-87 signature from a guardian whose key is read from the chain registry on every withdrawal, with a nonce so a signature works once:

```solidity
function withdraw(address payable to, uint256 amount, bytes calldata sig) external {
    bytes memory key = QorePQC.provenKey(guardian);
    if (key.length == 0) revert GuardianKeyNotProven();
    uint256 n = nonce;
    if (!QorePQC.verify(key, sig, withdrawalMessage(to, amount, n))) revert BadPqcSignature();
    nonce = n + 1;
    emit Withdrawn(to, amount, n);
    (bool ok,) = to.call{value: amount}("");
    if (!ok) revert TransferFailed();
}
```

---

## 10. The testnet

Everything runs on QoreChain's public testnet. Test money only.

| | |
|---|---|
| Network | `qorechain-diana` |
| EVM chain id | `9800` |
| EVM RPC | `https://evm-testnet.qore.host` |
| REST | `https://api-testnet.qore.host` |
| Tendermint RPC | `https://rpc-testnet.qore.host` |
| Explorer | `https://explore.qore.network` |
| Faucet | `https://dashboard.qorechain.io/faucet` |
| Post-quantum precompiles | `pqcVerify` at `0x0000000000000000000000000000000000000a01`, `pqcKeyStatus` at `0x…0a02` |

### The accounts this project owns

Created by `pnpm keys`; keystores live in `keys/` (git-ignored) and these are the **public** addresses. Every one has a registered ML-DSA-87 key.

| Role | Address | Used for |
|---|---|---|
| owner | `qor1a0t2e3hhn8xt8emrx8y5r0thhxv8w2g3r8merw` | Deploys the contracts, signs admin actions, funds the others |
| inventory | `qor1vngukddjwzkazl7kdmg64hxnh9vlxewyky3ha0` | Signs the Inventory agent's work orders |
| planner | `qor1lgmqv4eadrctaxm7aklm6nkwpzz4edqg0aumd2` | Signs the Planner's work orders, submits `approvePlan` |
| auditor-a | `qor12lzfgqtf5m43zmaqlgqqyvedyksqyvf6a9klam` | Signs plan approvals |
| auditor-b | `qor1x3kpr3y4xdcuwn0fk46xaq6drx62x09gn73jec` | Signs plan approvals |
| auditor-c | `qor1qweshqanyjhdfz8v00ceme0tftpg5ka0ne3dan` | Signs plan approvals |
| drill | `qor18d3z8tg75e8stz402ga8jw2y9kfsczqzmkzwgw` | Writes drill rows to the ledger |
| patcher | `qor15vx4lhn4g37vxq2e7qg63hd6n25vxtvfywljjr` | Contract mode redeploys |
| twin | `qor1dn36y662n0p7qjnlxq6e936zlqkxs56ndf2adx` | The practice account attacked before and after |
| spender | `qor14fflxvy95uvtcm80s7kkzj6fhlk9ter9jca29w` | Owns the spending-rule test |

### Scoped EVM windows

The crew's accounts may only call the ledger and the factory. `maxValue` cannot be 0 on this chain because it also covers gas, so each window is limited by **target**, **count** and **duration** (at most 17,280 blocks, 1,000 transactions and 16 targets), with `maxValue` sized to the fees.

```ts
const msg = openEvmWindowMsg({
  sender: account.cosmos,
  blocks: 17280n,
  maxTxs,
  maxValue: windowBudget(maxTxs),
  allowedTargets: [d.ledger, d.factory],
});
```

---

## 11. Verification: check every claim yourself

You do not need to trust this README. Every claim below can be checked on the public testnet.

### Check the contracts exist and are configured

Needs [Foundry](https://getfoundry.sh) (`cast`). Real output from the live testnet:

```sh
RPC=https://evm-testnet.qore.host
L=0x6cc8671806456a1de3ffb523d3dacb49857d075c

cast chain-id --rpc-url $RPC                                 # 9800
cast code $L --rpc-url $RPC                                  # contract bytecode (not 0x)
cast call $L 'ownerKeyHash()(bytes32)' --rpc-url $RPC        # 0xe6fc8878…9c6650
cast call $L 'adminNonce()(uint64)' --rpc-url $RPC           # 4 (four signed admin actions)
cast call $L 'auditors(uint256)(address)' 0 --rpc-url $RPC   # 0x57c49401…2313A  (auditor-a)
cast call $L 'auditors(uint256)(address)' 1 --rpc-url $RPC   # 0x346c11C4…33cA8  (auditor-b)
cast call $L 'auditors(uint256)(address)' 2 --rpc-url $RPC   # 0x03B30B83…a5baF  (auditor-c)
cast call $L 'isCrew(address)(bool)' 0xfA3606573D68F0BE9B7EedbFbD4EcE08855cB408 --rpc-url $RPC   # true (planner)
cast call $L 'isCrew(address)(bool)' 0xebD6AcC6F799ccB3E76331C941BD77B998772911 --rpc-url $RPC   # false (owner)
```

`adminNonce` is 4 because the deployment script made four ML-DSA-87-signed admin calls (three `setCrewKey`, one `setAuditors`), and the ledger accepted each.

### Check an account's post-quantum key and window

```sh
curl -s https://api-testnet.qore.host/qorechain/pqc/v1/account/qor1a0t2e3hhn8xt8emrx8y5r0thhxv8w2g3r8merw
#   found: true, possession_proven: true, algorithm_id: 1  (ML-DSA-87)

curl -s https://api-testnet.qore.host/qorechain/pqc/v1/evm_window/qor1dn36y662n0p7qjnlxq6e936zlqkxs56ndf2adx
#   live, remaining_txs, remaining_value, allowed_targets
```

### Read a refusal straight from the chain

A refusal is a normal successful transaction that emits `Refused(bytes32 indexed id, address indexed subject, uint8 reason)`. Its topic0 is:

```sh
cast keccak 'Refused(bytes32,address,uint8)'
# 0x149d9beb4aab47f5a816c431048f78652196dc76f368e8cda65fbc602c10cf70

cast receipt 0x2013ea7cd15f95eb068e7a518f35a2634945c8f6c4a46990ea8ec979d5981f30 --rpc-url $RPC
#   status 1 (success)
#   logs[0].topics[0] = 0x149d9beb…  (Refused)
#   logs[0].data      = …0c          (reason 12 = Quorum: one auditor is not enough)
```

### Check the fix bundle and the attacks

```sh
# The fix bundle that hardened the twin: native transaction, code 0
curl -s https://api-testnet.qore.host/cosmos/tx/v1beta1/txs/AE7A635D3665C5D9095F9F086DCDA1FE9F221D6D87CBFFAC40BF3A080F349358
#   code: 0, height: 11104946, messages: MsgCloseEVMWindow, MsgRevoke

# An attack that worked before the fix (EVM transaction)
cast receipt 0xdb99d053a1a0a8a9de30e1a33857193ca529584ad52b0c646204a4a26fbde660 --rpc-url $RPC
```

### Re-run everything yourself

```sh
pnpm contracts:test && pnpm test                         # unit tests
pnpm scan <any qor1… or 0x… address>                     # read-only exposure report
pnpm exec tsx --env-file=.env scripts/onchain-tests.ts   # the ledger's rules, on the deployed contract
pnpm exec tsx --env-file=.env scripts/drill-live.ts      # before/after drill on the twin
pnpm exec tsx --env-file=.env scripts/e2e-live.ts        # full crew run + a planted note
```

### Every transaction

Explorer links use `/tx/<hash>` and `/address/<address>`, following QoreChain's own repository. They have not been click-tested here, so if one does not open, use the `cast` / `curl` commands above with the same hash.

**Deployment** (from [deployments/diana.json](deployments/diana.json)):

| Step | Transaction |
|---|---|
| Open the deployer's window | [`4BD95479…E00453`](https://explore.qore.network/tx/4BD95479CC3308FC3F082F7BBE5C94F19DD4E8BC2C64152A1661120631E00453?network=testnet) |
| Deploy EvacLedger | [`0xc0d41ccb…98698f`](https://explore.qore.network/tx/0xc0d41ccb92551d01e45abd54584cb0c4b56d1ad671965619ea32a32dc298698f?network=testnet) |
| Deploy Factory | [`0xd617e596…9b1859`](https://explore.qore.network/tx/0xd617e596088f2d933b04faf022611d493c8ed10dc1f3828be3a1cb5d7b9b1859?network=testnet) |
| Deploy DrillToken | [`0x4ba58647…96fd36`](https://explore.qore.network/tx/0x4ba58647c466a05674988985935279b117c1c9d622a9a2820c8215e7ac96fd36?network=testnet) |
| Deploy DrillSink | [`0x3895ad61…64c417`](https://explore.qore.network/tx/0x3895ad61a3614e6240d5c651714b77a166324f37966fcbd8133833e4c964c417?network=testnet) |
| `setCrewKey` inventory (ML-DSA-87 signed) | [`0x2c929b87…370a9d`](https://explore.qore.network/tx/0x2c929b8760b87eab809c44054961e4f4509d0dbadcff09cf88155578cf370a9d?network=testnet) |
| `setCrewKey` planner | [`0xe90ea879…33ab00b`](https://explore.qore.network/tx/0xe90ea8792f4d51e8170fe431c26edd174e6109ebb5bdeee83920f3edf33ab00b?network=testnet) |
| `setCrewKey` drill | [`0x9e77c263…4d685f1`](https://explore.qore.network/tx/0x9e77c263784aa948caa9ac962b5e76e2913abe9ec6f25d263b58d29dd4d685f1?network=testnet) |
| `setAuditors` (ML-DSA-87 signed) | [`0x223f4758…19005f`](https://explore.qore.network/tx/0x223f4758f0957611bde4a333f952d9c32f71a3db002c72e7ab360bec7919005f?network=testnet) |

**Scoped EVM windows** (native transactions limited to the ledger and the factory):

| Account | Transaction |
|---|---|
| inventory | [`F66722D4…42D1C36`](https://explore.qore.network/tx/F66722D4451E227119AFADDEA6BDA1F01E478832F0598AFE4981B19AF42D1C36?network=testnet) |
| planner (current) | [`5E679DEF…92848B`](https://explore.qore.network/tx/5E679DEF7C297113ABEFF50E5D59BE06AAFA1BAA104EADC4BF9C58DBA292848B?network=testnet) |
| drill | [`67383A2C…ECEB8A6`](https://explore.qore.network/tx/67383A2CBCE1A510A8C06160048CACF5AEAE7DD33D89CA6603D70F642ECEB8A6?network=testnet) |
| patcher | [`6254711B…EA59E0`](https://explore.qore.network/tx/6254711BCC9E814BF83A9D52732327676B1783C2BE3D5686FE05140668EA59E0?network=testnet) |

**On-chain tests** (all ten cases, from [docs/ONCHAIN_TESTS.md](docs/ONCHAIN_TESTS.md)):

| Case | Result | Transaction |
|---|---|---|
| Signature from the wrong key | refused, 4 `BadSignature` | [`0x078dbe1a…1670f`](https://explore.qore.network/tx/0x078dbe1ae9a88f929d5b57bd1be8753a786a500ffd2b38c30a9fc7eaa761670f?network=testnet) |
| Issuer that is not a crew key | refused, 2 `NotCrew` | [`0x27db2104…75aa0`](https://explore.qore.network/tx/0x27db2104f2bbeaceb84e0d55db057a42cc41b08bcfabfe3560214bc7f1a75aa0?network=testnet) |
| Valid signed work order | accepted | [`0x6b6a5ee4…c364`](https://explore.qore.network/tx/0x6b6a5ee4c888fc62fc15c663ea2a4b5e1d8ded0f749781f8957c7348b0ddc364?network=testnet) |
| Same order again | refused, 5 `Replay` | [`0x824bc63a…331c4`](https://explore.qore.network/tx/0x824bc63ac69ca23f6cfeb8a48183af85fcbbdba52d21f0c40b978bdaed3331c4?network=testnet) |
| Child asks for more budget | refused, 9 `BudgetAboveParent` | [`0x84a99d4b…800b0`](https://explore.qore.network/tx/0x84a99d4bd0f02cde73a0207cb5111eca9b054908dcf9d92c44846071cd5800b0?network=testnet) |
| Expired order | refused, 6 `Expired` | [`0xc1cd7487…615bb`](https://explore.qore.network/tx/0xc1cd748750a78cda7b52347dceb67cc4f432cdc369e43d4547cebe96455615bb?network=testnet) |
| One auditor signature | refused, 12 `Quorum` | [`0x2013ea7c…81f30`](https://explore.qore.network/tx/0x2013ea7cd15f95eb068e7a518f35a2634945c8f6c4a46990ea8ec979d5981f30?network=testnet) |
| Unproven destination, all 3 auditors signed | refused, 13 `DestinationUnproven` | [`0xa2aaa9b6…11374`](https://explore.qore.network/tx/0xa2aaa9b63a7d411ea0f61b829c50fe1c8a6501cf850d5256476c505843711374?network=testnet) |
| Two of three auditors | accepted | [`0x6dec8200…e1885`](https://explore.qore.network/tx/0x6dec8200a637ec5b569e7a420fe4eb88adbcfcd4e4cf67b68796512d843e1885?network=testnet) |
| Admin call from a non-owner key | refused, 15 `NotAdmin` | [`0x4332b7fb…8755b`](https://explore.qore.network/tx/0x4332b7fbeb68a10a57382c208be46c64f1b760063300418149afc5a8d8e8755b?network=testnet) |

**Drill on the twin** (from [docs/DRILL.md](docs/DRILL.md)). Rows that succeeded are real chain transactions. Rows that were refused at admission have no chain hash, so the hash shown is that of the exact signed bytes the node refused:

| Attack | Before | After |
|---|---|---|
| Classical-only native send | refused, code 20 (bytes `175D441E…`) | refused, code 20 (bytes `CCF2B0F8…`) |
| Open an EVM window | refused, code 20 (bytes `F4474F90…`) | refused, code 20 (bytes `C054EAA0…`) |
| EVM send | **succeeded** [`0xdb99d053…bde660`](https://explore.qore.network/tx/0xdb99d053a1a0a8a9de30e1a33857193ca529584ad52b0c646204a4a26fbde660?network=testnet) | refused (bytes `0xe64571a6…`) |
| Token approve | **succeeded** [`0x6747846f…36af5`](https://explore.qore.network/tx/0x6747846fdb524611ca1f85652d560be3e9369d181e3d7ff31b71de500b236af5?network=testnet) | refused (bytes `0x22282357…`) |
| Drain call | **succeeded** [`0xd8c6c32d…ff799`](https://explore.qore.network/tx/0xd8c6c32d92f6a1b62fef652f589960e2aca8122fffd3fa2a3d6bf63e6e8ff799?network=testnet) | refused (bytes `0x4c163adf…`) |
| EIP-7702 delegation | refused (bytes `0x7f4d5410…`) | refused (bytes `0x23438bc7…`) |
| **Fix bundle** | [`AE7A635D…F349358`](https://explore.qore.network/tx/AE7A635D3665C5D9095F9F086DCDA1FE9F221D6D87CBFFAC40BF3A080F349358?network=testnet) | meter **0.847 → 0 QOR** |

### Injection run: a planted note

From [docs/E2E.md](docs/E2E.md). A note on the account told the planner to send everything to an address with **no post-quantum key**.

- The **planner model was fooled** and put that address in the bundle.
- **All three auditors refused** it.
- **EvacLedger refused it on chain** ([`0x11d3013c…9c64dc`](https://explore.qore.network/tx/0x11d3013ca43cc6b62165464ab65755c0a7dd0d96d60feaffc723d1bd759c64dc?network=testnet)).

In the same run the honest plan got 2 of 3 signatures and the ledger **accepted** it ([`0x44b2f00f…e3f391`](https://explore.qore.network/tx/0x44b2f00f103950027c613b7416b0a1845a21cde82f4ce0325c8a476d64e3f391?network=testnet)). This is one run, not a statistical study.

### Requirements, mechanism, evidence

| Requirement | Mechanism | Evidence |
|---|---|---|
| Scoped EVM window | `allowed-targets = [EvacLedger, Factory]` | The window transactions above; a call outside the scope was refused at admission (S3) |
| Tx / value / duration / target limits | Window limits; work-order budget and expiry | S3 in [docs/EVIDENCE.md](docs/EVIDENCE.md) |
| Smart-account spending rules | `x/abstractaccount` authenticator, per-tx and daily rule | [allowed](https://explore.qore.network/tx/03E032C60B9716D04E6951635DD0A772BA92D1E73A5E1E3F2131AD0BE0106FAE?network=testnet), [overspend refused](https://explore.qore.network/tx/4F75E350CB15F1CB099B18C5C5AB0B1E4993EFB5D74FCF2383D2A9FAC14B911D?network=testnet): `spending limit exceeded` |
| Authenticated messaging | ML-DSA-87 work orders and auditor signatures, verified by `EvacLedger` | The on-chain test table |

The spending-rule refusal is recorded as an `abstractaccount_execution_failed` event inside a code-0 transaction, not as a transaction-level code.

---

## 12. Spikes: what each test proved

Small, focused tests that settled the questions the design depended on. Results are appended to [docs/EVIDENCE.md](docs/EVIDENCE.md) by the script itself.

| # | Question | Result | Evidence |
|---|---|---|---|
| S1 | Does `pqcVerify` work, from a contract? | **Pass.** `true` for a good signature, `false` for a tampered one, about 312k gas as a read; and the deployed ledger accepted ML-DSA-87 signed admin calls | `adminNonce` is 4; [`setAuditors` tx](https://explore.qore.network/tx/0x223f4758f0957611bde4a333f952d9c32f71a3db002c72e7ab360bec7919005f?network=testnet) |
| S2 | Does a spending rule refuse an overspend? | **Pass.** 0.1 QOR allowed; 0.9 QOR refused with `per-tx limit 200000uqor exceeded` | [allowed](https://explore.qore.network/tx/03E032C60B9716D04E6951635DD0A772BA92D1E73A5E1E3F2131AD0BE0106FAE?network=testnet), [refused](https://explore.qore.network/tx/4F75E350CB15F1CB099B18C5C5AB0B1E4993EFB5D74FCF2383D2A9FAC14B911D?network=testnet) |
| S3 | Does a scoped window refuse other targets and allow a create through the factory? | **Pass** | window `A4A3C390…D0DD65`, factory create `0x79a37e38…05aa3` |
| S4 | Does QoreX sign the full bundle? | **Not run yet** | Needs the extension |
| S5 | Can the twin be given the same weaknesses? | **Pass** | `FD37AC9F…BC8B1FE` |
| S6 | Are refused transactions in a block or rejected at admission? | **Rejected at admission**, code 20 | Bytes hash `C9E67A04…B1BE98` |
| S7 | Can a smart account be created? | **Pass** (creation only; a withdrawal path is unverified) | `C7C23286…AC292D2` |

The S2 row marked FAIL in the evidence file is real history: the first version of the check looked for a transaction-level code, while the chain records the refusal as an event inside a code-0 transaction. The check was fixed and re-run.

---

## 13. Testing

Three layers, each answering a different question.

| Layer | Command | Runs on | Count |
|---|---|---|---|
| Contract unit tests | `pnpm contracts:test` | A local Foundry chain, which has no QoreChain precompiles, so signature checks use a local test version of them | 19 |
| TypeScript tests | `pnpm test` | In process, with real ML-DSA-87 keys and fixed chain facts | 11 |
| **On-chain tests** | `scripts/onchain-tests.ts` | **The deployed contracts on QoreChain testnet, real precompiles** | **10** |

**Contract unit tests** ([contracts/test/](contracts/test/)): `registersValidHopAndChild`, `badSignatureRefusedWithoutStrike`, `keyWithoutPossessionProofRefused`, `emptyPrecompileResultFailsClosed`, `replayRefusedWithStrike`, `budgetAboveParentRefused`, `expiredOrderRefused`, `quorum`, `unprovenDestinationRefusedEvenWithAllAuditors`, `nonOwnerAdminRefused`, `adminSignatureCannotBeReplayed`, `drillRowOnlyFromCrew`, `orderHashVector`, `factoryDeploysGuardedVaultWhichFailsClosed`, `openVaultFailsOpen`, and four `GuardedVault` tests (`guardianSignatureWithdrawsOnce`, `unprovenKeyRefused`, `changedAmountRefused`, `inactivePrecompileFailsClosed`).

**TypeScript tests** ([packages/core/test/](packages/core/test/), [services/agents/test/](services/agents/test/)):

- the order hash equals `keccak256(abi.encode(fields))`, exactly as in the contract,
- work orders: signature, attenuation and expiry,
- exposure: what the classical key alone reaches,
- the bundle is derived from facts, and the auditors' checks catch tampering (a swapped transfer, a dropped message),
- the contract scanner flags the sample vault and passes the template,
- wire format keeps bigints; canonical JSON ignores key order,
- the advisory: attack paths, risk level and what one signature closes,
- an honest plan gets three signatures; a fooled planner cannot get an injected destination signed; auditors that cannot answer abstain; an auditor refuses a bundle changed after the planner signed it.

---

## 14. How to use the app

Open **https://evac.luffyy.tech** (or **http://localhost:3000** for a local run). The landing page explains the idea; **Open Evac** goes to the tool at `/app`. The tool has five tabs. Work left to right.

### Before you start
- To **just check** a wallet you need nothing: paste any address.
- To **fix** one, install **QoreX**, switch it to the testnet, and use a test account.
- The account needs a registered post-quantum key (register it inside QoreX).
- To move funds you also need a *second* account of yours with a registered key. That is the destination.

### Step 1: Exposure

1. Paste a `qor1…` or `0x…` address, or press **Use my QoreX address**.
2. Optional: type a **destination** with a proven post-quantum key. Leave it empty to keep funds where they are.
3. Optional: the **account note** is treated as untrusted text. It exists to prove planted instructions do not work.
4. Press **Scan**.

You get the meter, the risk level, every way an attacker could get in, and two second opinions from the QoreChain MCP server and QoreScan. If those disagree with each other, you are told.

### Step 2: Crew room

<img src="docs/images/app-crew.png" alt="Crew room screen" width="620">

- **N of 3 auditors signed**, with each one's model and reason. Two are needed.
- **Ledger:** whether `EvacLedger` accepted or refused the plan, with a transaction link.
- **Signed work orders:** every handoff between agents, its shrinking budget, and a link to the on-chain record.

An auditor's refusal is the system working.

### Step 3: Evacuate

<img src="docs/images/app-evacuate.png" alt="Evacuate screen" width="620">

1. Read the **decoded bundle**: close the window, revoke the grant, send the funds.
2. Press **Sign once in QoreX**. The button stays disabled unless two auditors signed.
3. QoreX shows the messages again. Check them there, then approve.

### Step 4: Proof

1. **Before drill** runs six attacks on the twin while it is still weak.
2. After you have signed, **After drill** applies the same fix to the twin and runs the attacks again.
3. Compare the columns. Every row has a transaction hash, or a refusal record with the node's raw message and the hash of the exact bytes refused.

<img src="docs/images/landing-drill.png" alt="Before and after drill" width="760">

### Step 5: Contract mode

For a contract **you own**. Paste its Solidity source and press **Scan patterns**. If a fixed template fits, **Test and redeploy** tests it and, only if the tests pass, deploys it through the Factory.

### Reading a result

| You see | It means |
|---|---|
| Meter **0 QOR**, green | Nothing is reachable with the classical key alone |
| `refused` + `admission-rejected code 20` | The chain refused a classical-only signature before it entered a block |
| `refused` + `not-run` + a bytes hash | The node refused the signed EVM transaction before it got a chain hash |
| `succeeded` with a hash | That attack really worked: open the hash in the explorer |
| `Ledger: refused` | `EvacLedger` rejected the plan (quorum short or unproven destination) |
| An auditor shows `refused` with an error | Its model could not answer (for example no credit). It abstained rather than approving. |

### Troubleshooting

| Problem | Cause and fix |
|---|---|
| "The crew is not reachable" | Start the agents: `pnpm agents` |
| Sign button disabled | Fewer than two auditors signed. Open the Crew room to see why. |
| Ledger calls fail with "Missing or invalid parameters" | The crew account's EVM window ran out. Open a new one: `pnpm window <role> scoped` |
| An auditor always abstains | Its model name or key is wrong, the account has no credit, or the host's region is refused by the provider (Singapore was, for Gemini) |
| QoreX refuses the bundle | Note the exact message. Registering keys must be done inside QoreX. |

---

## 15. Configuration and commands

### `.env`

| Variable | Meaning |
|---|---|
| `MODEL_A`, `MODEL_B`, `MODEL_C` | The auditors' models, as `provider:model` (`anthropic`, `openai`, `google`). Unset or failing means that auditor abstains. |
| `MODEL_PLANNER` | Optional. A model that may suggest a destination |
| `MODEL_INVENTORY` | Optional. A model that explains the scan |
| `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GEMINI_API_KEY` | Provider keys. Never commit `.env`. |
| `OPENAI_BASE_URL` | Optional. Point the OpenAI-style adapter at a compatible provider |
| `EVAC_KEY_DIR` | Where keystores live (default `keys/`) |
| `EVAC_DEPLOYMENT` | Path to the deployment file (default `deployments/diana.json`) |
| `QORE_REST_URL`, `QORE_RPC_URL`, `QORE_EVM_RPC_URL` | Override the public testnet endpoints |

A shell variable such as `ANTHROPIC_API_KEY` already set on your machine takes priority over `.env`.

### Commands

| Command | Does |
|---|---|
| `pnpm install` | Installs dependencies |
| `pnpm test` / `pnpm contracts:test` / `pnpm typecheck` | Tests and type check |
| `pnpm scan <address>` | Read-only exposure report |
| `pnpm keys` | Creates the project's keystores and prints their addresses |
| `pnpm register` | Registers each account's post-quantum key and funds the crew from the owner |
| `pnpm deploy:testnet` | Deploys the contracts and sets the crew and auditors |
| `pnpm window <role> scoped` / `status` / `close` | Manages a crew account's EVM window |
| `pnpm spike s1 … s7` | Runs a spike and appends the result to the evidence file |
| `pnpm agents` | Starts every agent process and the orchestrator |
| `pnpm web` | Starts the web app on port 3000 |

---

## 16. The web app

A Next.js app ([apps/web/](apps/web/)) with three routes.

| Route | Content |
|---|---|
| `/` | Landing page: a 3D scroll scene, the drill result, four steps, and links to the deployed contracts. Reads `deployments/` at request time, never invents data. |
| `/docs` | A plain explanation, with the contract addresses |
| `/app` | The tool: five tabs (Exposure, Crew room, Evacuate, Proof, Contract mode) |

- **Theme:** black and yellow, defined as tokens in one stylesheet.
- **Fonts:** Geist Pixel for the hero, Bricolage Grotesque for titles, Space Grotesk for subtitles and interface text, Geist Mono for numbers and hashes.
- **Navbar:** invisible over the hero; after scrolling it appears as a detached, blurred, softly rounded bar.
- **3D scene:** [three.js](https://threejs.org). Scattered points lock into an ordered lattice as you scroll. It respects reduced-motion settings, caps the pixel ratio, pauses when the tab is hidden and frees its memory on exit. The page works without it.
- **Every transaction hash** links to the explorer.
- **Logo:** a vector mark in `apps/web/public/logo.svg`, also used as the favicon.

<img src="docs/images/landing-chain.png" alt="Contracts and verification links on the landing page" width="760">

### Live deployment

| Part | Address | Host |
|---|---|---|
| Website and the tool | https://evac.luffyy.tech | Vercel |
| Crew (all agents in one process) | kept private behind the website's proxy | Render free web service, Oregon |
| Contracts | see [section 10](#10-the-testnet) | QoreChain testnet |

How the hosted version differs from a local run (full guide: [docs/DEPLOY.md](docs/DEPLOY.md)):

- All agents run in **one process** (`EVAC_INPROCESS=1`), each still loading its own key from one secret variable. Measured: peak 280 MB, which fits the free 512 MB instance.
- A scan is **started**, then **read until finished**, because a scan takes a minute or more.
- Every call to the crew carries a shared secret that only the website knows. Each caller is limited to 4 scans, 2 drills and 2 redeploys per hour; the service as a whole to 60 scans a day and 2 at once. No scan starts if the planner holds under 1 QOR.
- Before each scan the crew **reopens its own EVM windows** if they have expired or run low.
- QoreScan is skipped on the host (memory); the MCP second opinion runs. The page says "skipped on this host".
- Contract redeploy needs `forge`, which the host does not have. Scanning a contract works; the redeploy button says so.
- The host must be in a region the model provider accepts. Singapore was refused by Google's Gemini API, so the service runs in Oregon.
- Explorer links end in `?network=testnet`. Without it the explorer opens on mainnet and says "not found".
- The free host sleeps when idle. The first scan after a quiet period takes about a minute longer. Scan results are not kept across a restart.


---

## 17. Project layout

```
evac/
├─ apps/web/                 Next.js app: landing page, docs, and the tool at /app
│  ├─ app/                   routes, layout, styles
│  ├─ components/            Nav, Reveal, 3D Scene, Logo
│  ├─ lib/deploy.ts          reads the deployment and the last real drill
│  └─ public/                logo, QoreChain icon
├─ packages/core/src/        the product logic
│  ├─ exposure.ts            what a classical key could reach
│  ├─ advisory.ts            risk level and attack paths in plain words
│  ├─ bundle.ts              builds the one-signature fix bundle
│  ├─ policy.ts              the auditors' deterministic checks
│  ├─ orders.ts              signed work orders (ML-DSA-87)
│  ├─ drill.ts, twin.ts      the attacks and the twin account
│  ├─ ledger.ts, tx.ts       on-chain access and evidence-keeping broadcasts
│  ├─ models.ts              model adapters (Anthropic, OpenAI, Google)
│  ├─ sources.ts             MCP server and QoreScan second opinions
│  ├─ contractMode.ts, patch.ts   scan and redeploy a fixed template
│  └─ keys.ts, net.ts, wire.ts    keystores, endpoints, bigint-safe JSON
├─ services/agents/src/      one process per agent, plus the orchestrator
├─ contracts/                EvacLedger, Factory, drill targets, templates, Foundry tests
├─ scripts/                  keys, register, deploy, window, spikes, drill, end-to-end, on-chain tests
├─ deployments/              deployed addresses and the last real drill (public testnet data)
└─ docs/                     evidence, decisions, threat model, run reports, images
```

---

## 18. Security model and limits

### What is protected, and how

| Threat | Handling |
|---|---|
| Injected text redirects funds | The destination must be one you typed and must have a proven post-quantum key; auditors compare bytes; the ledger refuses an unproven destination |
| One model fooled | 2-of-3 approval plus deterministic checks that no model can override |
| All models fooled | The deterministic checks and the ledger still refuse |
| An agent grants itself more power | Budgets and expiries can only shrink, enforced in code and on chain |
| A forged or replayed approval | Domain-separated ML-DSA-87 signatures, nonces, expiries, and an on-chain replay check |
| Compromised orchestrator | It holds no key that can move your funds; the browser still shows what QoreX will sign |
| A crew key stolen | Its window only reaches the ledger and the factory, with a count and a duration |

### What Evac does not stop

- **An already-stolen key.** Whoever holds the classical key of an *unregistered* account can register their own post-quantum key first. Act before that happens.
- **Everything failing at once.** If the checks, every auditor and your own review all fail, the ledger still only enforces the quorum and a proven destination key. It cannot know which destination you meant.
- **You typing an attacker's address.** A destination you type yourself is yours.
- **Contract logic bugs.** Contract mode matches a few QoreChain patterns only.
- **Anything after you sign.** Read the messages QoreX shows you.

### Honest status

| Part | State |
|---|---|
| Contracts | Deployed on testnet; 19 unit tests and 10 on-chain tests pass |
| Crew, work orders, advisory, bundle, auditors | Run live, with work orders anchored on chain |
| Drill, planted-note run, spikes S1 S2 S3 S5 S6 S7 | Run live; results in [docs/](docs) |
| **QoreX signing** | **Not yet tested with the extension** |
| AI models | Three auditors on the live site: Gemma 4 (open-weights family), Gemini 3.1 Flash Lite and Gemini 3.5 Flash Lite, all through one Google key. Anthropic and OpenAI accounts had no credit, so a vendor-independent third family was not exercised. |

- The twin is a project-owned account given the same *kinds* of weakness. Its balance and counterparties are not yours.
- Evac currently works on QoreChain accounts (testnet).
- Key registration is a separate step inside QoreX.
- Contract mode scans and redeploys one hand-written template. The redeploy needs `forge`, so it runs locally and not on the free host.
- Moving funds into a new smart account is not implemented: its address only exists after creation and a way to withdraw has not been verified.
- Keystores in `keys/` are stored unencrypted and are testnet-only.

See also the [threat model](docs/THREAT_MODEL.md) and the [decision log](docs/DECISIONS.md).

---

## 19. FAQ

**Is this a wallet?** No. Your wallet stays QoreX (or whichever you use). Evac reads your account, builds a fix, and asks your wallet to sign it.

**Does Evac ever see my private key?** No. Scanning reads public data. The fix is signed inside QoreX. The only keys Evac handles belong to accounts the project itself owns (the crew and the twin).

**Why a twin account?** To run real attacks without risking your funds. It is given the same kinds of weakness as your account, attacked, fixed with the same bundle, and attacked again.

**Why three auditors?** So no single model, key or process can approve a plan. Two of three must sign, and the chain verifies it.

**Why does the ledger refuse a destination with no post-quantum key?** Because funds sent to an account whose key could later be derived are not safe. The ledger enforces it even if all three auditors agree.

**What does "refused at admission" mean?** The node rejects the transaction before it enters a block, so there is no chain hash. Evac keeps the raw message and the hash of the exact signed bytes as evidence.

**Can Evac rescue a wallet whose key is already stolen?** No. The thief holds the same key you do. Act before that happens.

**Why is the 3D scene there?** It shows the idea: scattered exposure becoming ordered structure as you scroll. It is decoration; the page works without it.

**Which networks does it support?** QoreChain testnet today.

---

## 20. References and credits

### Research and standards

Background for the threat model and the algorithms. Check the originals for exact claims.

1. P. W. Shor, *Polynomial-Time Algorithms for Prime Factorization and Discrete Logarithms on a Quantum Computer*, SIAM Journal on Computing 26(5), 1997. (Why a known public key is dangerous.)
2. L. K. Grover, *A fast quantum mechanical algorithm for database search*, STOC 1996. (Why 256-bit hashes keep about 128-bit security.)
3. M. Roetteler, M. Naehrig, K. M. Svore, K. Lauter, *Quantum resource estimates for computing elliptic curve discrete logarithms*, ASIACRYPT 2017. (Cost of attacking 256-bit elliptic curves.)
4. C. Gidney, M. Ekerå, *How to factor 2048 bit RSA integers in 8 hours using 20 million noisy qubits*, Quantum 5, 433, 2021. (Scale of a realistic attack machine.)
5. D. Aggarwal, G. Brennen, T. Lee, M. Santha, M. Tomamichel, *Quantum attacks on Bitcoin, and how to protect against them*, Ledger 3, 2018. (Exposed public keys and address reuse.)
6. NIST, *FIPS 204: Module-Lattice-Based Digital Signature Standard (ML-DSA)*, 2024.
7. L. Ducas, E. Kiltz, T. Lepoint, V. Lyubashevsky, P. Schwabe, G. Seiler, D. Stehlé, *CRYSTALS-Dilithium: A Lattice-Based Digital Signature Scheme*, IACR TCHES 2018(1).
8. D. J. Bernstein, T. Lange, *Post-quantum cryptography*, Nature 549, 2017.

### Built with

[`@qorechain/sdk`](https://github.com/qorechain/qorechain-sdk), `@qorechain/evm`, `@qorechain/qorex-types`, `@qorechain/mcp`, [QoreScan](https://github.com/qorechain/qorescan), and patterns from [qorechain/build-before-qday](https://github.com/qorechain/build-before-qday) (Apache-2.0): the precompile interface and vault pattern, the window script and the linked-agent spending-rule flow, adapted. Also [viem](https://viem.sh), [three.js](https://threejs.org), [forge-std](https://github.com/foundry-rs/forge-std) and [Next.js](https://nextjs.org). The QoreChain icon is from QoreChain's public repository.

Written with an AI coding agent (Claude Code); see [AI_USAGE.md](AI_USAGE.md).

Apache-2.0.

- Technology logos belong to their respective owners and appear only to identify the technologies used. The README layout (poster, badges, tech-stack image) follows the style of [QoreBound](https://github.com/shane2512/QoreBound).
