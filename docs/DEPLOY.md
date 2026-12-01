# Deploying Evac

Two services, one domain.

```
   Browser ── evac.luffyy.tech ──▶  VERCEL  (apps/web: the website, free)
                                        │   /api/*  server-side proxy
                                        │   adds the shared secret and the caller's address
                                        ▼
                                    RENDER  (evac-api: the crew, free web service)
                                        │   all agents in one process, each with its own key
                                        ▼
                                    QoreChain testnet (REST + EVM RPC, the deployed contracts)
```

| Part | Where | Why there |
|---|---|---|
| Landing page, docs, the tool | Vercel | Static pages plus a small proxy function |
| The crew (inventory, planner, three auditors, drill, patcher) | Render free web service | A long-running process with the keys and the model calls |
| Contracts | QoreChain testnet | Already deployed (see the README) |

The browser only ever talks to the website. The backend's address and the shared secret stay on the server side.

## What changes on a hosted server

| Local | Hosted | Why |
|---|---|---|
| Each agent is its own process | All agents run in **one process** (`EVAC_INPROCESS=1`), each still loading its own key | Eight processes do not fit in Render's free 512 MB. Measured: peak 280 MB, steady about 205 MB. |
| Keys are files in `keys/` | Keys come from one secret environment variable, `EVAC_KEYS_B64` | Nothing secret is written to disk or to git |
| A scan is one long request | A scan is **started**, then **read until finished** | Free hosts and proxies cut requests that last a minute |
| QoreScan and MCP both run | MCP only (`EVAC_SOURCES=mcp`); the page says "skipped on this host" for QoreScan | QoreScan adds memory |
| Contract redeploy works | Not available (no `forge` on the host); the page says so | The tool that tests the template is not installed |
| Anyone on this machine can call the crew | Requests need the shared secret, and each caller is rate limited | A public service that sends transactions must not be open |

## Protection against abuse

A scan makes about six ledger transactions from the crew's own testnet funds (about 0.22 QOR). So:

- every call to the backend must carry the shared secret (`x-evac-secret`), except `/health`;
- per caller address: 4 scans, 2 drills and 2 contract redeploys per hour (`EVAC_RUNS_PER_HOUR`, `EVAC_DRILLS_PER_HOUR`, `EVAC_PATCHES_PER_HOUR`);
- 60 scans per day in total (`EVAC_RUNS_PER_DAY`);
- at most 2 scans at once (`EVAC_MAX_CONCURRENT`);
- no new scan starts if the planner holds under 1 QOR.

The caller's address is passed on by the website's proxy and is trusted only because the request carries the secret.

## Keeping the crew running

Each crew account's EVM window lasts at most about seven hours. The backend checks the windows before every scan and, if one is expired or nearly used up, **reopens it itself**, signed by that account's own key and limited to the ledger and the factory. The first scan after a quiet night therefore takes about a minute longer.

`GET /health` reports `lowFunds` and `lowWindow`. If `lowFunds` is not empty, refill from the owner account (`pnpm register`) or the faucet.

## Steps

### 1. Push the code

The Render and Vercel projects deploy from GitHub: `SamuelDharshi/qore`, branch `main`.

### 2. Render: the backend (you do this once)

1. Open https://dashboard.render.com and sign in.
2. **New +** then **Blueprint**.
3. Connect GitHub if asked, and allow access to the repository `SamuelDharshi/qore` (it is private).
4. Pick the repository. Render reads `render.yaml` and shows one service, **evac-api**, on the **Free** plan.
5. It asks for three secret values. Open `deploy/secrets.local.txt` on your computer and your `.env`:

   | Variable | Where to get it |
   |---|---|
   | `EVAC_KEYS_B64` | the line in `deploy/secrets.local.txt` |
   | `EVAC_SHARED_SECRET` | the line in `deploy/secrets.local.txt` |
   | `GEMINI_API_KEY` | the line in your `.env` |

6. **Apply**. The first build takes a few minutes.
7. When it shows **Live**, copy the service address at the top (it looks like `https://evac-api-xxxx.onrender.com`).
8. Open `<that address>/health` in a browser. It should show `"ok":true`.

### 3. Vercel: the website

From the repository:

```sh
cd apps/web
vercel link --yes --project evac
vercel env add EVAC_SHARED_SECRET production      # paste the value from deploy/secrets.local.txt
vercel env add ORCHESTRATOR_URL production        # paste the Render address from step 2
vercel deploy --prod --yes
vercel domains add evac.luffyy.tech evac
```

`luffyy.tech` is registered with Vercel but its nameservers are at dns.host, so add one record there: type **A**, name **evac**, value **76.76.21.21**. Vercel then issues the certificate by itself.

### 4. Check it

- https://evac.luffyy.tech loads the landing page.
- Open the tool, paste a testnet address, press **Scan**. The first scan after the backend has been idle can take about a minute while Render wakes up.

## Things to know

- **Render's free plan sleeps** after 15 minutes without traffic and wakes on the next request (about 50 seconds). The website sends a quiet ping when a page opens, so the backend is usually awake by the time someone presses Scan.
- **Scan results are not kept** across a restart or sleep: the free plan has no persistent disk. A shared link to an old scan shows an empty tool instead.
- **The website bundles** `apps/web/data/diana.json` and `drill.json`. After a new deployment of the contracts or a new drill, run `pnpm sync:web`, commit, and redeploy the website.
- **Funds:** each scan costs the planner about 0.22 QOR. A full 15 QOR top-up covers roughly 65 scans.
- **To change a secret**, edit it in the Render or Vercel dashboard and redeploy that service.

## Environment variables

Backend (Render):

| Variable | Meaning |
|---|---|
| `EVAC_KEYS_B64` | Secret. Base64 of `{"planner": "<mnemonic>", ...}` for inventory, drill, planner, auditor-a, auditor-b, auditor-c, patcher, twin. The owner key is not needed on the server. |
| `EVAC_SHARED_SECRET` | Secret. Must equal the website's value. |
| `GEMINI_API_KEY` | Secret. The auditors' model key |
| `MODEL_B`, `MODEL_C` | Auditor models. A blank or failing one abstains |
| `EVAC_INPROCESS` | `1` runs all agents in this process |
| `EVAC_RATE_LIMIT` | `1` turns the limits on |
| `EVAC_SOURCES` | `all`, `mcp` or `none` |
| `EVAC_RUNS_PER_HOUR`, `EVAC_DRILLS_PER_HOUR`, `EVAC_PATCHES_PER_HOUR`, `EVAC_RUNS_PER_DAY`, `EVAC_MAX_CONCURRENT` | Limits |

Website (Vercel):

| Variable | Meaning |
|---|---|
| `ORCHESTRATOR_URL` | The Render address, with no trailing slash |
| `EVAC_SHARED_SECRET` | Secret. Same value as on Render |

## Troubleshooting

| You see | Cause |
|---|---|
| "The crew is waking up or cannot be reached" | The backend is asleep or down. Wait a minute and try again, then check `<render address>/health` |
| "unauthorized" in the logs | The two `EVAC_SHARED_SECRET` values differ |
| "Too many requests from this address" | The caller hit an hourly limit |
| "The crew is out of testnet funds" | The planner holds under 1 QOR. Refill it |
| "The crew could not prepare its chain access" | A crew account cannot pay to reopen its window. Refill it |

## Region matters for the models

Google's Gemini API answers "User location is not supported" for some host regions. Singapore is one of them, so the service is placed in **Oregon**. If the auditors report that their model could not answer, check the service's region first. A region cannot be changed on an existing Render service: delete it and apply the Blueprint again, then set the new address as `ORCHESTRATOR_URL` on Vercel and redeploy.
