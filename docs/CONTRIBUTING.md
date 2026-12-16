# Working together (Kenya 🇰🇪 + UK 🇬🇧)

The team is in two countries (UK is 2–3 hours behind Kenya), so most work happens
asynchronously through GitHub.

## Branches
- `main` always works. Nobody pushes straight to it.
- Make a branch for each piece of work: `feature/rider-map`, `fix/checkout-phone`.
- Open a Pull Request (PR). The other person reviews and merges it.

## Day to day
1. `git pull` on `main` before starting
2. `git checkout -b feature/short-name`
3. Commit small and often, with clear messages
4. Push, open a PR, describe what changed and add a screenshot for UI changes
5. Review each other's PRs within a day

## Tracking work
Use GitHub Issues for tasks and bugs, and a GitHub Project board (To do / Doing / Done).

## Secrets
Never commit API keys (M-Pesa Daraja, SMS, database). Put them in `.env.local`
(git ignores it) and share them privately.
