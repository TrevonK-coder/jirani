# Simulated phones

Runs the real app code on several jsdom "phones" against a throwaway local Postgres with our real
migrations, so sign-up, opening a shop, ordering, Accept, riders and the demo are tested together with
the real access rules. `server.mjs` stands in for Supabase. No maps, no outside network, no live data.

```bash
npm i --no-save jsdom pg          # once; needs a local Postgres 15+ (PGHOST, PGPORT, PGUSER)
npx vite build --config e2e/phones/vite.config.mjs
node e2e/phones/run.mjs      # the ways through the app that must always work
node e2e/phones/till.mjs     # paying the shop's M-Pesa till, from the owner adding it to the rider's pay
node e2e/phones/breaks.mjs   # weak internet, wrong input, two phones at once, a shared phone, the back button
```
