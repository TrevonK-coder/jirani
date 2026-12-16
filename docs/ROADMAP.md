# Jirani roadmap

## v0.1: Clickable prototype ✅
- Three roles: customer, shop, rider
- Basket per shop, checkout with landmark + GPS pin, M-Pesa till or cash
- Shop: accept/decline, assign own rider, Iko/Imeisha switch, edit prices
- Rider: deliveries list, call, map, picked up / delivered

## v0.2: Real backend (pilot-ready)
- [ ] Agree on architecture with the team (review the friend's proposal)
- [ ] Phone number + OTP login (Africa's Talking or Supabase phone auth)
- [ ] Move data to a real database (`supabase/schema.sql` is the draft)
- [ ] Live order updates (realtime) so shop and rider see orders instantly
- [ ] SMS fallback: shop gets an SMS for every new order (not every mama mboga keeps data on)
- [ ] Shop onboarding: register shop, add items, invite own riders by phone
- [ ] Shops sorted by distance from the customer

## v0.3: Payments
- [ ] M-Pesa STK push via Daraja (needs a Safaricom Paybill/Till and Daraja go-live approval, so start early)
- [ ] Payment confirmation shown automatically to the shop and rider

## Pilot plan
- 1 estate in Eldoret, 5–10 shops (mix of mama mboga + hardware + duka), their riders
- Measure: orders per day, time from order to delivery, repeat customers

## Ideas for later
- Swahili / English language switch
- Shop sales book (daily totals, what sold most)
- Rider earnings summary
- Ratings
