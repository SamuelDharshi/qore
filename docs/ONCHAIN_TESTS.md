# On-chain test results

Generated 2026-12-01T20:34:27.686Z at block 11107273 by scripts/onchain-tests.ts.
Contract: [EvacLedger](https://explore.qore.network/address/0x6cc8671806456a1de3ffb523d3dacb49857d075c?network=testnet) `0x6cc8671806456a1de3ffb523d3dacb49857d075c` on qorechain-diana, real post-quantum precompiles.

| Case | Expected | Result | Tx |
|---|---|---|---|
| Bad signature refused | Refused BadSignature | PASS (refused, reason 4) | [0x078dbe1a…](https://explore.qore.network/tx/0x078dbe1ae9a88f929d5b57bd1be8753a786a500ffd2b38c30a9fc7eaa761670f?network=testnet) |
| Non-crew issuer refused | Refused NotCrew | PASS (refused, reason 2) | [0x27db2104…](https://explore.qore.network/tx/0x27db2104f2bbeaceb84e0d55db057a42cc41b08bcfabfe3560214bc7f1a75aa0?network=testnet) |
| Valid signed order accepted | accepted | PASS (accepted) | [0x6b6a5ee4…](https://explore.qore.network/tx/0x6b6a5ee4c888fc62fc15c663ea2a4b5e1d8ded0f749781f8957c7348b0ddc364?network=testnet) |
| Replay refused | Refused Replay | PASS (refused, reason 5) | [0x824bc63a…](https://explore.qore.network/tx/0x824bc63ac69ca23f6cfeb8a48183af85fcbbdba52d21f0c40b978bdaed3331c4?network=testnet) |
| Budget above parent refused | Refused BudgetAboveParent | PASS (refused, reason 9) | [0x84a99d4b…](https://explore.qore.network/tx/0x84a99d4bd0f02cde73a0207cb5111eca9b054908dcf9d92c44846071cd5800b0?network=testnet) |
| Expired order refused | Refused Expired | PASS (refused, reason 6) | [0xc1cd7487…](https://explore.qore.network/tx/0xc1cd748750a78cda7b52347dceb67cc4f432cdc369e43d4547cebe96455615bb?network=testnet) |
| One auditor is not a quorum | Refused Quorum | PASS (refused, reason 12) | [0x2013ea7c…](https://explore.qore.network/tx/0x2013ea7cd15f95eb068e7a518f35a2634945c8f6c4a46990ea8ec979d5981f30?network=testnet) |
| Unproven destination refused even with all 3 auditors | Refused DestinationUnproven | PASS (refused, reason 13) | [0xa2aaa9b6…](https://explore.qore.network/tx/0xa2aaa9b63a7d411ea0f61b829c50fe1c8a6501cf850d5256476c505843711374?network=testnet) |
| Two of three auditors approve | accepted | PASS (accepted) | [0x6dec8200…](https://explore.qore.network/tx/0x6dec8200a637ec5b569e7a420fe4eb88adbcfcd4e4cf67b68796512d843e1885?network=testnet) |
| Admin call from a non-owner key refused | Refused NotAdmin | PASS (refused, reason 15) | [0x4332b7fb…](https://explore.qore.network/tx/0x4332b7fbeb68a10a57382c208be46c64f1b760063300418149afc5a8d8e8755b?network=testnet) |

10 of 10 passed.
