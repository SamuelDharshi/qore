# AI usage

## Workflow
- A human wrote the idea and PRD (`EVAC_PRD.md`) and the build brief.
- A coding agent (Claude Code, Claude Sonnet 5.5) read the official reference repo and SDK type definitions, probed testnet, then wrote the code, tests and docs in this repo.

## What was generated, what humans did
- **AI-generated:** contracts, TypeScript core, agents, scripts, web UI, tests, documentation.
- **Human:** problem, design brief, constraints. Add your review notes, fixes and live-test results here before submitting.

## Prompts
- The build brief: paste it into `docs/PROMPT.md` before submitting.
- Product prompts: `services/agents/src/crew.ts` (planner, auditor, inventory).

## Models inside the product
Configured by `MODEL_A/B/C`, `MODEL_PLANNER`, `MODEL_INVENTORY` in `.env`.

In the live runs on the hosted site: auditor A `gemma-4-31b-it` (Gemma, an open-weights family), auditor B `gemini-3.1-flash-lite`, auditor C and the planner `gemini-3.5-flash-lite`, all through one Google key. Earlier local runs had auditor A (`claude-opus-5-5`) abstaining because that account had no API credit; OpenAI had none either. **So the auditors are three models of two families, from one vendor's API. A vendor-independent set was not exercised.** Replies that wrap their JSON in prose are tolerated (`parseModelJson`); a reply that is not JSON is an abstention, never an approval.

## Fool-rate table
Not measured. There is one real data point (docs/E2E.md, run 2): the planner model followed a planted note and proposed an address with no post-quantum key; all three auditors and the ledger refused it. Repeated runs of `scripts/e2e-live.ts` would produce one.

## Failures and corrections during the build
- The brief asked for `maxValue=0` windows; the chain does not allow it.
- Plain Node failed to load the SDK (require cycle); switched to `tsx`.
- First import of the PQC message composer used the wrong export name (`pqc` instead of `pqcMsg`); caught by tests.
- The first design ran the "after" drill on an unfixed twin; changed so the twin gets the same fix bundle.
- The spending-rule spike first reported FAIL because it looked for a transaction-level code 5; the chain records the refusal as an event inside a code-0 transaction. The check was fixed and re-run; the first FAIL row is kept in docs/EVIDENCE.md.
- Google models were retired, rate-limited or overloaded in turn; three model names were tried before two worked.
- Long shell commands failed on quoting several times; files were written one at a time instead.
- `docker compose build` failed on the development machine; `docker build` works.
