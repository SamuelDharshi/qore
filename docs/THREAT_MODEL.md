# Threat model

**Protects:** a testnet account whose owner acts before a classical key is stolen.
**Attacker:** holds the account's secp256k1 key; may also plant text (memos, notes, issues) that the crew reads.

| Threat | Handling | Residual risk |
|---|---|---|
| Key already stolen, no post-quantum key registered | None | The thief can register first. Evacuate before. |
| Open windows, authz and fee grants, 7702 delegation | Revoked by the bundle | Anything the inventory does not read (contract allowances, other modules) |
| Injected text redirects funds | Destination must be user-typed and key-proven; auditors compare bytes | A user who types the attacker's address themselves |
| One model fooled | 2-of-3 and deterministic checks | An injected agent can't exceed what the chain and the checks enforce; this does not prevent prompt injection |
| All auditor models fooled | Deterministic checks still refuse | A bug in those checks, shared by all three (same code) |
| All auditor *keys* stolen | Ledger still refuses an unproven destination | An attacker address with its own proven key passes the ledger. The user's own QoreX review is the last check. |
| Orchestrator compromised | It holds the planner key (for `approvePlan`) and no user key | Could show false data in the UI. Verify in QoreX and the explorer. |
| Crew EVM key stolen | Window limited to ledger and factory, count and blocks | Fees spent up to `maxValue`; Factory deploys |
| Classical session keys on allowances (S2) | Bounded by per-tx and daily caps | Up to the cap |
| Local services | Bound to 127.0.0.1; JSON-only POSTs | Other programs on the same machine can call them |
| Keystores | `keys/`, git-ignored, testnet only | Mnemonics are stored unencrypted |

Contract mode covers QoreChain patterns only. A clean scan does not mean a contract is safe.
