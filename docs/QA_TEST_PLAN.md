# QA test plan: end-to-end, no interception

The suite lives in [`e2e/`](../e2e) and is written with **Playwright**. It runs against the real stack:

- the web app (`http://localhost:3000`, or any URL in `E2E_BASE_URL`),
- the real agent processes and orchestrator behind it,
- the real QoreChain testnet (REST, EVM RPC, deployed contracts),
- the real AI models configured in `.env`.

**Nothing is intercepted or replaced.** `NOINT-01` fails the suite if any spec or the config contains network interception.

## How to run

```sh
pnpm install
pnpm agents          # terminal 1 (Playwright also starts it if it is not running)
pnpm e2e             # read-only: scans, reads the chain, never sends a transaction
pnpm e2e:write       # also runs the tests that send testnet transactions (PRF-03, CON-05)
E2E_BASE_URL=https://staging.example.com pnpm e2e   # another deployment (starts nothing locally)
```

HTML report: `e2e/report/index.html`.

## What is stored, and how it is cleaned up

| Data the suite creates | Where | Cleanup |
|---|---|---|
| Run files written by the orchestrator | `runs/<id>.json` (the product's real store) | Every run id is recorded; `e2e/global-teardown.ts` deletes exactly those files |
| QoreScan output | `runs/cbom/` | Deleted by the product after each read; the teardown removes anything left from the session |
| Transactions on the public testnet | The chain | **Cannot be deleted.** Read-only by default. The two tests that send any (`PRF-03`, `CON-05`) are opt-in and only use project-owned accounts (the twin and the patcher). |

## Modules

| Code | Module | Flow |
|---|---|---|
| LND | Landing page | First impression, navbar, real results, responsive, reduced motion |
| DOC | Docs page | Explanation, contract links, unknown routes |
| SHL | App shell | Tabs, navigation, keyboard |
| SCN | Exposure scan | Paste an address, meter, advice, validation, reload |
| CRW | Crew room | Auditors, quorum, signed work orders, on-chain ledger |
| EVC | Evacuate | The bundle, the Sign gate, recording a signed transaction |
| PRF | Proof | Before/after drill and its evidence |
| CON | Contract mode | Scan a contract, redeploy a fixed template |
| API | Orchestrator API | Input handling, storage, cross-origin safety |
| CHN | On-chain verification | Deployed contracts and recorded transactions |

Each module covers a happy path, validation and edge cases, state and persistence, and error handling. The column **Type** shows which: H = happy path, V = validation/edge, S = state/persistence, E = error/failure.

## LND: landing page

| ID | Type | Title | Preconditions | Steps | Expected real-world result |
|---|---|---|---|---|---|
| LND-01 | H | Hero, calls to action and fonts | Web app running | Open `/`. Read the hero. Check links. Wait for fonts. | "Move before Q-Day." shows. **Open Evac** goes to `/app`, **Docs** to `/docs`. Geist Pixel, Bricolage Grotesque, Space Grotesk and Geist Mono are actually loaded, not substituted. |
| LND-02 | S | Navbar is invisible over the hero and detaches after scrolling | Web app running | Read the navbar style at the top. Scroll one screen. Read it again. | At the top the bar has a transparent background. After scrolling it has a background, sits below the top edge, has rounded corners and is **not** a capsule (radius under half its height). |
| LND-03 | S | Shows the last real drill and real chain links | `deployments/drill.json` and `diana.json` exist | Open `/`. Compare the drill section with the files. Read every explorer link. | Meters, and the count of "succeeded" and "refused" chips, equal the stored drill. Ledger and factory links match the deployment. Every explorer link is a `/tx/` or `/address/` link and opens in a new tab. |
| LND-04 | V | Phone width: no sideways scroll, the menu works | 390 px wide viewport | Open `/`. Check scroll width. Open the menu. Press **Open app**. | No horizontal overflow. The menu shows the links. **Open app** goes to `/app`. |
| LND-05 | E | Content is visible without animation | Reduced-motion setting on | Open `/` with reduced motion. Count hidden reveal elements. | Nothing is hidden waiting for a scroll animation. All four step cards are present. |

## DOC: docs page

| ID | Type | Title | Preconditions | Steps | Expected real-world result |
|---|---|---|---|---|---|
| DOC-01 | H | Explains the product and links to the tool | Web app running | Open `/docs`. Check the headings. Press **Open Evac**. | The six sections are present and the button reaches `/app`. |
| DOC-02 | S | Lists the contracts that are really deployed | `deployments/diana.json` exists | Open `/docs`. Look for the contract links. | The ledger, factory and auditor-setup links match the deployment file exactly. |
| DOC-03 | E | An unknown route returns a real 404 | Web app running | Open `/this-page-does-not-exist`. | HTTP status 404 and no application error. |

## SHL: app shell

| ID | Type | Title | Preconditions | Steps | Expected real-world result |
|---|---|---|---|---|---|
| SHL-01 | H | Five tabs with the right roles; Exposure is the default | Web app running | Open `/app`. | Five tabs in order. Exposure is selected (`aria-selected`). The address field is shown. |
| SHL-02 | V | Tabs that need a scan say so | No run open | Open Crew room, Evacuate, Proof in turn. | Each shows "Scan an address on the Exposure screen first." and none errors. |
| SHL-03 | H | Header links reach Home and Docs | Web app running | Press **Docs**, go back, press **Home**. | `/docs` then `/`. |
| SHL-04 | V | Keyboard: the address field is reachable; Scan stays off while empty | Web app running | Focus the address field. Press Tab. Check Scan. | Focus moves to the next field. **Scan** is disabled. |

## SCN: exposure scan

| ID | Type | Title | Preconditions | Steps | Expected real-world result |
|---|---|---|---|---|---|
| SCN-01 | H | A real scan shows the meter, the risk and the ways in | Crew running; the twin address has an open window or grant | Enter the twin address and the owner as destination. Press **Scan**. | After the real crew run: the meter, a risk level, at least one attack path, "QoreChain MCP: answered", a QoreScan component count, and `?run=<id>` in the address bar. |
| SCN-02 | V | Scan is disabled until an address is entered | Web app running | Type, then clear, the address. | Scan enables and disables with the field. |
| SCN-03 | V | Rejects plain text, a short hex address and the wrong prefix | Web app running; count files in `runs/` | Enter each bad value and press **Scan**. | An alert says "expected a qor1… or 0x… account address". No meter appears. **No run file is created.** |
| SCN-04 | S | The meter equals an independent read of the chain | A completed run | Read balance, key status and window straight from QoreChain REST. Compute the reachable amount. Compare. | The run's meter equals the independent figure, and an "open window" path exists exactly when the chain says a window is live. |
| SCN-05 | S | A reload brings the run back from the server | A completed run | Open `/app?run=<id>`. Reload. Open Crew room. | The address, meter and crew room are restored from the stored run. |
| SCN-05b | E | An unknown run id in the URL is ignored | Web app running | Open `/app?run=0x000…0`. | No crash, no meter, the parameter is removed, and the API answers 400. |

## CRW: crew room and the on-chain ledger

| ID | Type | Title | Preconditions | Steps | Expected real-world result |
|---|---|---|---|---|---|
| CRW-01 | H | The quorum rule holds | A completed run | Count signing auditors. Compare with `signable`, the ledger result and the Crew room. | `signable` is true exactly when 2 or more auditors signed. An accepted plan has a ledger result of "accepted". An auditor that could not answer abstained and never counts as a yes. The room shows "N of 3 auditors signed" and three auditor cards. |
| CRW-02 | S | Work orders form a chain where authority only shrinks | A completed run | Read the five work orders. | One root. Every child names a parent from the same run, with budget and expiry no larger than its parent's. The root budget is 5,000,000 uqor. |
| CRW-03 | S | Every anchored order and the plan approval exist on chain | Crew windows are open | For each order, fetch the receipt from QoreChain. | Each order was accepted; each receipt succeeded, is addressed to the ledger, and carries a ledger event that is not `Refused`. |
| CRW-04 | E | A destination with no post-quantum key is refused everywhere | A run whose destination is a brand-new address | Run the crew. Read the audits, the ledger result and the receipt. | Every auditor refuses with "no proven post-quantum key" and "not chosen by the user". 0 of 3 signed. The ledger refused the plan on chain with reason 13 (`DestinationUnproven`). |

## EVC: evacuate

| ID | Type | Title | Preconditions | Steps | Expected real-world result |
|---|---|---|---|---|---|
| EVC-01 | H | The bundle matches what the scan found | A completed run | Compare the bundle with the scan facts. Open the Evacuate tab. | One close-window message if a window is live; one revoke per grant; a send of the balance minus 1 QOR; at most 32 messages; a plan hash. Every message summary is shown in the UI. |
| EVC-02 | V | Sign stays off when the plan is not approved | A run with 0 signatures | Open Evacuate. | **Sign once in QoreX** is disabled and "Blocked: fewer than 2 auditors signed." is shown. |
| EVC-03 | E | Signing without the wallet fails gracefully and sends nothing | A signable run; no wallet extension in the browser | Press **Sign once in QoreX**. | An alert says "QoreX is not installed in this browser." The stored run has no signed transaction. (Skipped if the models could not give two signatures.) |
| EVC-04 | E | Only this run's real transaction can be recorded as signed | A completed run | Post (a) text, (b) a well-formed hash that is not on chain, (c) a real successful transaction that is not this bundle. | (a) "bad tx hash", (b) "not on chain yet", (c) "not this run's bundle". The run stays unsigned. |

## PRF: proof

| ID | Type | Title | Preconditions | Steps | Expected real-world result |
|---|---|---|---|---|---|
| PRF-01 | V | The after drill is locked until the bundle is signed | An unsigned run | Ask the API for an after drill. Open the Proof tab. | The API answers 400 "sign the bundle first". **After drill** is disabled; **Before drill** is enabled. |
| PRF-02 | S | The last real drill: every success exists on chain, every refusal is evidenced | `deployments/drill.json` | Read every row. Fetch receipts for successes. Check refusal records. | Before meter above zero, after meter exactly 0, all six "after" rows refused. Each success has a successful receipt. A refused native transaction has code 20 and a signed-bytes hash; a refused EVM attack keeps its signed-bytes hash. The hardening transaction is on chain and contains the close-window message. |
| PRF-03 | H | The before drill works and is kept with the run | **Opt-in writes.** The twin is funded | Press **Before drill**. Reload. | Six rows appear. The drill is stored on the run and shown again after a reload. Every succeeded attack has a successful receipt. |

## CON: contract mode

| ID | Type | Title | Preconditions | Steps | Expected real-world result |
|---|---|---|---|---|---|
| CON-01 | H | Scanning the sample vault finds the three QoreChain flaws | Crew running | Paste `OpenVault.sol`. Press **Scan patterns**. | The three findings, the fixed template offer and a QoreScan count. **Test and redeploy** stays disabled until a guardian is entered. |
| CON-02 | V | An empty source cannot be scanned; a clean contract has no findings | Crew running | Check the button when empty. Scan `GuardedVault.sol`. | Scan is disabled when empty. The clean contract shows "No known pattern matched…" and no template offer. |
| CON-03 | V | A payload over 2 MB is rejected; a small one is accepted | Crew running | Send 2.1 MB, then a one-line contract. | 400 "request too large", then 200 with no findings. |
| CON-04 | E | Redeploy refuses a guardian without a proven key, and a contract with no template | Crew running | Request a redeploy with a new address; then with the owner and a contract that matches no template. | "the guardian has no proven post-quantum key"; then "no fixed template matches this contract". Nothing is deployed. |
| CON-05 | H | Redeploy tests the template, then deploys it through the factory | **Opt-in writes.** `forge` installed; patcher window open | Request a redeploy with the owner as guardian. | The template's tests pass, a contract is created, its code exists on chain, and the receipt is addressed to the factory. |

## API: orchestrator

| ID | Type | Title | Preconditions | Steps | Expected real-world result |
|---|---|---|---|---|---|
| API-01 | H | Health reports the crew up and contracts deployed | Crew running | `GET /api/health`. | `{ ok: true, deployed: true }`. |
| API-02 | V | A POST that is not JSON is refused | Crew running | POST as text, form and multipart. | 415 "send application/json" each time. |
| API-03 | E | Bad input gets a 400 with a reason, never a crash | Crew running | Send malformed JSON, no address, a numeric address, a bad id, an unknown id. | Each is a 400 (unknown id: "no such run"); `/health` still answers afterwards. |
| API-04 | E | Path traversal in a run id cannot reach other files | Crew running | Request ids like `..%2f..%2fpackage.json` and `..%2F..%2F.env`. | Each is a 400; no file content leaks. |
| API-05 | E | A page on another origin cannot call the orchestrator directly | Local stack | From `/`, `fetch` the orchestrator's own port with JSON. | The browser blocks it (no cross-origin permission is granted). |
| API-06 | S | A run is stored and read back unchanged | A completed run | `GET /api/runs/<id>`. Check the file in `runs/`. | Same id, plan hash, meter and auditors; the file exists in the real store. |

## CHN: on-chain verification

| ID | Type | Title | Preconditions | Steps | Expected real-world result |
|---|---|---|---|---|---|
| CHN-01 | H | The contracts are deployed on chain id 9800 | Testnet reachable | `eth_chainId`; `eth_getCode` for the ledger and factory. | Chain id 9800; both have code. |
| CHN-02 | S | The ledger's auditors and crew are the project's accounts | `keys/public.json` | Read `auditors(0..2)`, `isCrew(...)`, `adminNonce`. | The three auditors match; planner, inventory and drill are crew; the owner and twin are not; `adminNonce` is 4. |
| CHN-03 | H | Every project account has a registered post-quantum key with proven possession | `keys/public.json` | Query each account's key status. | All found, possession proven, algorithm id 1 (ML-DSA-87). |
| CHN-04 | S | Every deployment transaction succeeded | `deployments/diana.json` | Fetch each recorded transaction. | EVM receipts have status 1; the native window transaction has code 0. |
| CHN-05 | S | Every recorded on-chain test carries the reason the report claims | `docs/ONCHAIN_TESTS.md` | For each of the 10 rows, fetch the receipt and read the ledger event. | Refusals emit `Refused` with the stated reason code; acceptances do not. |

## Guard

| ID | Type | Title | Expected real-world result |
|---|---|---|---|
| NOINT-01 | V | No spec intercepts or replaces a network call | No spec, helper or config contains network interception or replacement. |

## Known limits of this suite

- **The wallet extension is not available in automation.** The suite proves the app handles its absence (EVC-03) and that a bundle can only be recorded if it is on chain and is this run's (EVC-04). It cannot prove QoreX accepts the bundle. That needs a person with the extension.
- **Real models are real.** If a model provider is rate-limited or out of credit, an auditor abstains. The tests assert rules that hold either way (for example CRW-01) and skip only where a signature is a precondition (EVC-03).
- **Chain data cannot be cleaned up.** That is why the default run is read-only.
