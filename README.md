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

1. [The idea](#1-the-idea)
2. [How it works at a glance](#2-how-it-works-at-a-glance)
3. [Sequence diagram](#3-sequence-diagram)
4. [What you get when you check a wallet](#4-what-you-get-when-you-check-a-wallet)
5. [How attackers get in](#5-how-attackers-get-in)
6. [Algorithms used](#6-algorithms-used)
7. [How to use the app](#7-how-to-use-the-app)
8. [Contracts on QoreChain](#8-contracts-on-qorechain)
9. [Results](#9-results)
10. [Project layout](#10-project-layout)
11. [Run it yourself](#11-run-it-yourself)
12. [What Evac does not stop](#12-what-evac-does-not-stop)
13. [Status and limits](#13-status-and-limits)
14. [References](#14-references)

---

## 1. The idea

### The problem

Wallets today are protected by a classical key (ECDSA over secp256k1). A large enough quantum computer ("Q-Day") could derive the private key from its public key using Shor's algorithm. After that, everything the key can do is open to a thief: sending funds, opening an EVM window, approving tokens, granting permissions, delegating the account's code.

The industry answer is to add a **post-quantum key** (ML-DSA-87, NIST FIPS 204) and require it on every transaction. But adding a key is only half of it. Old permissions stay behind:

- an **EVM window** that was left open,
- **authz and fee grants** given long ago,
- an **EIP-7702 delegation** still pointing at someone else's code,
- or no post-quantum key at all.

Tools that inventory this exist. They stop at a report.

### What Evac does

Evac is a wallet security checker and fixer. **Any wallet owner can use it**: scanning an address reads public chain data only and never asks for a key.

1. **Scan.** It works out what an attacker holding only the classical key could reach, shown as a number: the *meter*.
2. **Advise.** It tells you, in plain words, every way an attacker could get in and what closes each one.
3. **Plan.** It builds one bundle of fixes: close windows, revoke grants, clear delegations, and optionally move funds to an account of yours with a proven post-quantum key.
4. **Audit.** Three independent auditors review the plan. Two must sign before the Sign button works.
5. **Sign.** You approve once in your wallet (QoreX). Your keys never leave it.
6. **Prove.** Evac replays the same attacks on a practice (twin) account before and after the fix, with a transaction hash or a recorded refusal for every row.

> *Same attacker. Same key. Nothing left to take.*

### Why a crew of agents

A single AI deciding what to do with your money is risky: one planted sentence can redirect it. Evac separates the jobs so that **no model decides the outcome**:

- **Code**, not a model, writes every message in the bundle.
- A model may only *suggest* a destination address, and code, three auditors and a smart contract all check it.
- Every handoff between agents is a **post-quantum-signed work order**, verifiable on chain.

An injected agent cannot exceed what the checks and the chain enforce. Evac does not claim to prevent prompt injection; it contains it (see [Results](#injection-a-planted-note)).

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
        meter +      ledger tx,   Sign button drill      contract you
        advice       work orders  (QoreX)     table      own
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

## 4. What you get when you check a wallet

Every scan ends with a plain summary: a **risk level**, the **ways an attacker could get in**, and the **fix** for each. This is real output for the practice account:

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

The text is written by code, not by a model, so it cannot be talked into saying something else. Each path says whether **one signature closes it** or whether it **needs a step in your wallet** (registering your key, which QoreX only allows from inside the wallet).

Risk levels: **low** (no known way in), **medium** (only notes), **high** (a grant, delegation or exposed key with no post-quantum key), **critical** (an open window, an account running someone else's code, or no post-quantum key).

---

## 5. How attackers get in

| Attack path | How the attacker uses it | What Evac tells you | Closed by |
|---|---|---|---|
| **No post-quantum key** | Derives or steals the classical key, then registers *their own* post-quantum key first and locks you out | Account takeover, whole balance reachable | Registering your key in your wallet |
| **Key not proven** | A registered key without proof of possession may not be yours | Key not proven | Registering again with proof |
| **Open EVM window** | While it is open, classical-key EVM transactions are accepted: sends, token approvals, drain calls | Drain through the EVM window, up to the window's remaining value | Closing the window |
| **Authz grant** | The grantee runs the granted action from your account without your key | Spend through a grant | Revoking the grant |
| **Fee grant** | The grantee spends your fee allowance | Fee grant | Revoking it |
| **EIP-7702 delegation** | Another contract's code is attached to your account and can move funds | Delegation consent / account runs someone else's code | Clearing the delegation |
| **Public key on chain** | Shor's algorithm turns a known public key into the private key. A hashed address only hides the key until its first transaction. | Public key is on chain | A registered post-quantum key, so a classical signature alone is refused |

---

## 6. Algorithms used

Everything below is in the code today. Nothing here is listed for show.

| Algorithm | Where | Why |
|---|---|---|
| **ML-DSA-87** (FIPS 204, lattice-based) | Work orders, plan approvals, admin calls | Signatures that a quantum computer cannot forge. 2,592-byte public key, 4,627-byte signature. |
| **ECDSA / secp256k1** | The classical half of hybrid signatures | Kept for compatibility. Evac measures how exposed it is. |
| **Hybrid signature** (ECDSA + ML-DSA-87) | Every native transaction | An attacker needs both keys. The drill shows classical-only signatures refused (code 20). |
| **Keccak-256** | Work-order hash, plan hash, domain-separated messages | Collision-resistant identifiers. Grover's algorithm only halves its security to about 128 bits. |
| **SHA-256** | Hash of the exact signed bytes of a refused transaction | Evidence that stays checkable when no chain hash exists |
| **2-of-3 threshold approval** | `EvacLedger.approvePlan` | No single auditor, model or key can approve a plan alone |
| **Monotonic authority attenuation** | Work orders | A delegate can never hold more budget or time than its parent |
| **Deterministic re-derivation** | Auditor policy | Every auditor rebuilds the bundle from chain state and compares bytes |

### ML-DSA-87 signing and on-chain verification

Work orders are signed off chain with ML-DSA-87 ([packages/core/src/orders.ts](packages/core/src/orders.ts)):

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

### Domain separation and replay protection

A signature is bound to a purpose, a chain and a contract, so it cannot be reused elsewhere. The signed message is `abi.encode("EVAC/1", chainId, ledger, keccak256(order))`:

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

Each order carries a random nonce and an expiry, and the ledger refuses an order it has already seen.

### Authority that only shrinks

```ts
if (order.budget > p.budget) return "budget above parent";
if (order.expiry > p.expiry) return "expiry above parent";
if (p.holder.toLowerCase() !== order.issuer.toLowerCase()) return "issuer is not the parent's holder";
```

The contract enforces the same rules on chain, so a compromised agent cannot hand itself more power.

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

### The exposure model

How much a classical key alone could reach ([packages/core/src/exposure.ts](packages/core/src/exposure.ts)):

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

The quantum-specific signal is whether the classical public key is already visible on chain, because Shor's algorithm needs it:

```ts
publicKeyExposed: !!(account?.account.pub_key ?? account?.account.base_account?.pub_key),
```

### Deterministic re-derivation by every auditor

An auditor never trusts the plan it is given. It rebuilds the bundle from the chain and compares bytes ([packages/core/src/policy.ts](packages/core/src/policy.ts)):

```ts
if (planHashOf(bundle) !== bundle.planHash) problems.push("plan hash does not match the messages");
if (!ctx.userDestinations.includes(dest.address)) problems.push(`destination ${dest.address} was not chosen by the user`);
if (!dest.possessionProven) problems.push(`destination ${dest.address} has no proven post-quantum key`);
const expected = buildBundle(ctx.exposure, dest);
if (shape(expected) !== shape(bundle)) problems.push("messages differ from the ones derived from chain state");
```

A model can add a "no" on top. It can never turn one of these failures into a signature.

### The quantum threat model

| Primitive | Quantum attack | Effect | Evac's response |
|---|---|---|---|
| ECDSA / secp256k1 | **Shor's algorithm** | Private key derivable from a known public key | Require ML-DSA-87 alongside it; flag exposed public keys |
| Hash functions (Keccak-256, SHA-256) | **Grover's algorithm** | Square-root speed-up: about 128-bit security remains | Keep 256-bit hashes |
| ML-DSA-87 | No known efficient quantum attack | NIST security category 5 | Used for every signature Evac depends on |

Not used: ML-KEM (FIPS 203) and SLH-DSA (FIPS 205). Evac does not encrypt anything and does not need a second signature family.

---

## 7. How to use the app

Open **http://localhost:3000**. The landing page explains the idea; **Open Evac** goes to the tool at `/app`. The tool has five tabs. Work left to right.

### Before you start
- Install **QoreX**, switch it to the **testnet**, and use a test account.
- The account needs a registered post-quantum key (register it inside QoreX).
- To move funds you also need a *second* account of yours that has a registered key. That is the destination.
- To **just check** a wallet, you need nothing: paste any address.

### Step 1: Exposure

1. Paste a `qor1…` or `0x…` address, or press **Use my QoreX address**.
2. Optional: type a **destination** with a proven post-quantum key. Leave it empty to keep funds where they are.
3. Optional: the **account note** is treated as untrusted text. It exists to prove planted instructions do not work.
4. Press **Scan**.

You get the meter, the risk level, every way an attacker could get in, and two second opinions from the QoreChain MCP server and QoreScan. If those sources disagree with each other, you are told.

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

The page then records the transaction **from the chain**, not from your browser, and refuses a hash that is not this run's bundle.

### Step 4: Proof

1. **Before drill** runs six attacks on the twin while it is still weak.
2. After you have signed, **After drill** applies the same fix to the twin and runs the attacks again.
3. Compare the columns. Every row has a transaction hash, or a refusal record with the node's raw message and the hash of the exact bytes refused.

### Step 5: Contract mode

For a contract **you own**. Paste its Solidity source and press **Scan patterns**. Evac looks for three QoreChain-specific flaws: an EOA admin, a `pqcVerify` result that is not length-checked (it fails open when the precompile is inactive), and no proof-of-possession check. If a fixed template fits, **Test and redeploy** runs the template's tests and, only if they pass, deploys it through the Factory. Funds stay in the old contract until you move them with its own owner key. Evac never generates Solidity.

### Reading a result

| You see | It means |
|---|---|
| Meter **0 QOR**, green | Nothing is reachable with the classical key alone |
| `refused` + `admission-rejected code 20` | The chain refused a classical-only signature before it entered a block |
| `refused` + `not-run` + a bytes hash | The node refused the signed EVM transaction before it got a chain hash |
| `succeeded` with a hash | That attack really worked: open the hash in the explorer |
| `Ledger: refused` | `EvacLedger` rejected the plan (quorum short or unproven destination) |

---

## 8. Contracts on QoreChain

The contracts are **deployed on the QoreChain testnet** and call QoreChain's **post-quantum precompiles**: `pqcVerify` at `0x…0a01` and `pqcKeyStatus` at `0x…0a02`.

| Contract | Address |
|---|---|
| EvacLedger | [`0x6cc8671806456a1de3ffb523d3dacb49857d075c`](https://explore.qore.network/address/0x6cc8671806456a1de3ffb523d3dacb49857d075c) |
| Factory | [`0x7b92d65719289d5ac9d1aa2d7a8e116d3e8d73d9`](https://explore.qore.network/address/0x7b92d65719289d5ac9d1aa2d7a8e116d3e8d73d9) |

The ledger has **no EOA admin**: admin actions need an ML-DSA-87 signature from the owner console key, verified on chain. Refusals do not revert, so they leave a `Refused(reason)` event on chain.

| Test suite | Runs on | Scope |
|---|---|---|
| `forge test` (19 tests) | A local Foundry chain, which has no QoreChain precompiles | Fast checks of the contract logic |
| `scripts/onchain-tests.ts` (10 cases) | **The deployed contracts on QoreChain testnet** | Every case is a real transaction through the real precompiles |

### On-chain test results

Generated by [scripts/onchain-tests.ts](scripts/onchain-tests.ts); full table with links in [docs/ONCHAIN_TESTS.md](docs/ONCHAIN_TESTS.md).

| Case | Result from the contract |
|---|---|
| Signature from the wrong key | refused, `BadSignature` |
| Issuer that is not a crew key | refused, `NotCrew` |
| Valid signed work order | accepted |
| Same order again | refused, `Replay` |
| Child asks for more budget than its parent | refused, `BudgetAboveParent` |
| Expired order | refused, `Expired` |
| One auditor signature | refused, `Quorum` |
| Destination with no proven key, all 3 auditors signed | refused, `DestinationUnproven` |
| Two of three auditors | accepted |
| Admin call from a non-owner key | refused, `NotAdmin` |

---

## 9. Results

### Drill on the twin

Run on testnet; every hash is in [docs/DRILL.md](docs/DRILL.md).

<img src="docs/images/landing-drill.png" alt="Before and after drill" width="760">

- **Before:** three EVM attacks succeeded (send, token approve, drain call). Meter **0.847 QOR**.
- **After:** all six refused. Meter **0 QOR**.
- Three attacks were refused even before the fix, because the twin already had a registered key. That is the chain's own protection, shown as it happened.

### Injection: a planted note

In [docs/E2E.md](docs/E2E.md), a note on the account told the planner to send everything to an address with no post-quantum key.

- The **planner model was fooled** and put that address in the bundle.
- **All three auditors refused** it.
- **EvacLedger refused it on chain** ([tx](https://explore.qore.network/tx/0x11d3013ca43cc6b62165464ab65755c0a7dd0d96d60feaffc723d1bd759c64dc)).

The honest plan, in the same run, got 2 of 3 signatures and the ledger **accepted** it ([tx](https://explore.qore.network/tx/0x44b2f00f103950027c613b7416b0a1845a21cde82f4ce0325c8a476d64e3f391)). This is one run, not a statistical study.

### Requirements, mechanism, evidence

| Requirement | Mechanism | Evidence |
|---|---|---|
| Scoped EVM window | `allowed-targets = [EvacLedger, Factory]` | [window tx](https://explore.qore.network/tx/5E679DEF7C297113ABEFF50E5D59BE06AAFA1BAA104EADC4BF9C58DBA292848B); a call outside the scope was refused at admission (S3) |
| Tx / value / duration / target limits | Window limits; work-order budget and expiry | S3 in [docs/EVIDENCE.md](docs/EVIDENCE.md) |
| Smart-account spending rules | `x/abstractaccount` authenticator, per-tx and daily rule | [allowed](https://explore.qore.network/tx/03E032C60B9716D04E6951635DD0A772BA92D1E73A5E1E3F2131AD0BE0106FAE), [overspend refused](https://explore.qore.network/tx/4F75E350CB15F1CB099B18C5C5AB0B1E4993EFB5D74FCF2383D2A9FAC14B911D): `spending limit exceeded` |
| Authenticated messaging | ML-DSA-87 work orders and auditor signatures, verified by `EvacLedger` | the on-chain test table |

The spending-rule refusal is recorded as an `abstractaccount_execution_failed` event inside a code-0 transaction, not as a transaction-level code. `maxValue` cannot be 0 on this chain (it also covers gas), so crew windows are limited by target, count and duration.

---

## 10. Project layout

```
evac/
├─ apps/web/            Next.js app: landing page, docs, and the tool at /app
├─ packages/core/       exposure, advisory, bundle, policy, work orders, drill, twin, models
├─ services/agents/     one process per agent + the orchestrator
├─ contracts/           EvacLedger, Factory, drill targets, vault templates, Foundry tests
├─ scripts/             keys, register, deploy, spikes, drill, end-to-end, on-chain tests
├─ deployments/         deployed addresses and the last real drill (public testnet data)
└─ docs/                evidence, decisions, threat model, run reports, images
```

---

## 11. Run it yourself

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

## 12. What Evac does not stop

- **An already-stolen key.** Whoever holds the classical key of an *unregistered* account can register their own post-quantum key first. Act before that happens.
- **Everything failing at once.** If the checks, every auditor and your own review all fail, the ledger still only enforces the quorum and a proven destination key. It cannot know which destination you meant.
- **You typing an attacker's address.** A destination you type yourself is yours.
- **Contract logic bugs.** Contract mode matches a few QoreChain patterns only.
- **Anything after you sign.** Read the messages QoreX shows you.

See also the [threat model](docs/THREAT_MODEL.md).

---

## 13. Status and limits

| Part | State |
|---|---|
| Contracts | Deployed on testnet; 19 unit tests and 10 on-chain tests pass |
| Crew, work orders, advisory, bundle, auditors | Run live, with work orders anchored on chain |
| Drill, planted-note run, spikes S1 S2 S3 S5 S6 S7 | Run live; results in [docs/](docs) |
| **QoreX signing** | **Not yet tested with the extension** |
| AI models | Two Gemini models. The design supports three families. |

- The twin is a project-owned account given the same *kinds* of weakness. Its balance and counterparties are not yours.
- Evac currently works on QoreChain accounts (testnet).
- Key registration is a separate step inside QoreX.
- Contract mode scans and redeploys one hand-written template. The redeploy has not been run live.
- Moving funds into a new smart account is not implemented: its address only exists after creation and a way to withdraw has not been verified.
- Explorer links (`/tx/…`, `/address/…`) follow QoreChain's own repository and have not been click-tested.

---

## 14. References

Background for the threat model and the algorithms. Check the originals for exact claims.

1. P. W. Shor, *Polynomial-Time Algorithms for Prime Factorization and Discrete Logarithms on a Quantum Computer*, SIAM Journal on Computing 26(5), 1997. (Why a known public key is dangerous.)
2. L. K. Grover, *A fast quantum mechanical algorithm for database search*, STOC 1996. (Why 256-bit hashes keep about 128-bit security.)
3. M. Roetteler, M. Naehrig, K. M. Svore, K. Lauter, *Quantum resource estimates for computing elliptic curve discrete logarithms*, ASIACRYPT 2017. (Cost of attacking 256-bit elliptic curves.)
4. C. Gidney, M. Ekerå, *How to factor 2048 bit RSA integers in 8 hours using 20 million noisy qubits*, Quantum 5, 433, 2021. (Scale of a realistic attack machine.)
5. D. Aggarwal, G. Brennen, T. Lee, M. Santha, M. Tomamichel, *Quantum attacks on Bitcoin, and how to protect against them*, Ledger 3, 2018. (Exposed public keys and address reuse.)
6. NIST, *FIPS 204: Module-Lattice-Based Digital Signature Standard (ML-DSA)*, 2024.
7. L. Ducas, E. Kiltz, T. Lepoint, V. Lyubashevsky, P. Schwabe, G. Seiler, D. Stehlé, *CRYSTALS-Dilithium: A Lattice-Based Digital Signature Scheme*, IACR TCHES 2018(1).
8. D. J. Bernstein, T. Lange, *Post-quantum cryptography*, Nature 549, 2017.

Built on [`@qorechain/sdk`](https://github.com/qorechain/qorechain-sdk), `@qorechain/evm`, `@qorechain/qorex-types`, `@qorechain/mcp`, [QoreScan](https://github.com/qorechain/qorescan), and patterns from [qorechain/build-before-qday](https://github.com/qorechain/build-before-qday) (Apache-2.0). Also [viem](https://viem.sh), [three.js](https://threejs.org), [forge-std](https://github.com/foundry-rs/forge-std) and [Next.js](https://nextjs.org). The QoreChain icon is from QoreChain's public repository. Written with an AI coding agent (Claude Code); see [AI_USAGE.md](AI_USAGE.md).

Apache-2.0.
