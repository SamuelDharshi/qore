# What still needs a human

1. **QoreX (spike S4).** Install QoreX, switch to testnet, create or import a *test* account, register its post-quantum key in the wallet, fund it, give it a weakness (an open window or an authz grant), create a second account with a registered key as the destination, run the web flow and sign. Record the tx hash. If the bundle is refused, note the exact message.
2. **A real third model family.** Add credit to the Anthropic or OpenAI account (or another provider), set `MODEL_A/B/C` in `.env`, then run `pnpm exec tsx --env-file=.env scripts/e2e-live.ts` and `pnpm injection 20`.
3. **Click-test the explorer links** on the landing page (`/tx/…`, `/address/…`).
4. **Record the video** following `docs/VIDEO.md`.
5. **Panic Button (Quantum Pass).** Copy `panic-button/` into its own repository, test it with QoreX, and check that track's rules.
6. **Submit** on build.qorechain.io before **2 Dec 2026, 23:59 UTC**.

If an Anthropic or other key was ever pasted into a chat or committed, rotate it.
