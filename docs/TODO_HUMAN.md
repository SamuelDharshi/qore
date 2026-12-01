# What still needs a human

1. **QoreX (spike S4).** Install QoreX, switch to testnet, create or import a *test* account, register its post-quantum key in the wallet, fund it, give it a weakness (an open window or an authz grant), create a second account with a registered key as the destination, run the web flow on https://evac.luffyy.tech and sign. Record the tx hash. If the bundle is refused, note the exact message. This is the only part of the product that has never run with the real extension.
2. **A vendor-independent third model.** The auditors are Gemma and two Gemini models through one Google key. Add credit to an Anthropic or OpenAI account, set `MODEL_A/B/C` in Render's environment, and run `pnpm exec tsx --env-file=.env scripts/check-models.ts`.
3. **Keep the free host awake (optional).** Point a free pinger (for example cron-job.org) at the backend's `/health` every 10 minutes.
4. **Panic Button (Quantum Pass).** Copy `panic-button/` into its own repository, test it with QoreX, and check that track's rules.
5. **Submit** on build.qorechain.io before **2 Dec 2026, 23:59 UTC**.

Done and checked: explorer links (they need `?network=testnet`), the deployment on Vercel and Render ([docs/DEPLOY.md](DEPLOY.md)), the walkthrough video.

If any key was ever pasted into a chat or committed, rotate it.
