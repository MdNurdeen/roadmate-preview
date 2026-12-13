# RoadMate

Roadside help from people nearby: battery boosts, flat tires, fuel, lockouts and getting unstuck.

This branch (`redesign`) holds the **new app, built from scratch**. All the product decisions are in [SPEC.md](SPEC.md).
It is published for testing at https://mdnurdeen.github.io/roadmate-preview/. The live app (`main`) stays untouched until the new app replaces it.

## Files
- `index.html`: page markup
- `app.css`: the design (light by default, dark theme, phone / tablet / desktop layouts)
- `app.js`: app logic (Supabase backend, map, Get help flow, live timeline)
- `strings.js`: all the text the app shows, in one place (ready for French)
- `sw.js`: service worker (offline shell, notifications)
- `terms.html`, `privacy.html`, `legal.css`: legal pages
- `admin.html`, `admin.js`: admin page for serious cases (admins only, checked by the database)
- `supabase-v2.sql`: every database addition for the new app, in one file (run once in the Supabase SQL Editor)
- `supabase-v3-security.sql`: security fixes that are safe to run any time (counter-offer hold, locked direct edits, `my_profile`, `accept_lower_price`)
- `supabase-v3-ratings.sql`: lets the person who gave a rating change it for 3 days after the help (safe to run any time)
- `supabase-v3-privacy.sql`: hides the private columns of other people's profiles (car, account standing, sign-up platform); others keep only the public part. Safe to run any time; needs `supabase-v2.sql` first
- `supabase-v3-golive.sql`: run on the day the new app replaces the live one (lower price needs the helper's yes, two-sided done, private profile columns)
- `fonts/`: Geist (SIL Open Font License, see `fonts/OFL.txt`)

## Services
- Supabase for accounts, data and RPCs
- MapLibre GL with OpenFreeMap tiles; OSM raster tiles as a fallback
- OSRM for routes and arrival times

## Build stages
1. Look, sign-in, home, two-tap Get help, live timeline ✅
2. Helper side: profile, gear, Available switch, incoming requests, counter-offer, Navigate ✅
3. Chat, calls, safety, ratings and badges, reports and blocks, admin page, new SQL ✅
4. Polish and full two-account phone test ✅. Replacing the live app waits for Noor's go-ahead.
5. Phone layout and feedback round (2.0-s5) ✅
   - The bottom card drags down to show the map. While matched it starts small, so the helper's car and route stay visible.
   - When you're available to help, home shows helping first. "Need help yourself?" is a small option, and asking for help turns helping off.
   - Declined counter-offers stay listed, so you can still accept one.
   - Read receipts in chat.
   - New requests pop up for helpers (card, sound, map moves to it). Sound is unlocked on the first tap, which iPhone requires.
   - Price changes in chat: the person who asked for help updates the price directly; the helper sends a request to accept or decline.
   - Fixes: rating-sheet spacing, the request card's gear tag, and map zoom.
6. Offers and menu round (2.0-s5.6)
   - An Offers button at the top opens every nearby request in a side drawer, including ones you skipped. Opening one shows a single card.
   - The new-request card shows the requester's rough area on the map. The alert works like the first RoadMate: a sound file unlocked on the first tap, ringing until you act, and also ringing for requests already waiting when you open the app.
   - The Available switch asks "for how long?" only when you turn it on.
   - Home: Get help sits under the greeting. "No helpers" shows only after you tap Get help. Your request count moved to My profile.
   - The menu is split into My profile, Safety and Settings.
7. Price agreed, then the helper decides (2.0-s5.7)
   - When the person who asked for help accepts a helper's counter-offer, the helper gets an alert: "{name} agreed to $X", then "Take the job" or "Pass". The job no longer starts automatically. If the helper passes, the requester is told and the request stays open to other helpers.
   - The Available switch turns on straight away, using your last duration. The hour choices show for a few seconds so you can change it.
   - The RoadMate logo is gone from the map. The Offers button uses that corner.
   - supabase-v2.sql: a helper can now withdraw an accepted counter-offer (pass) while the request is still open.
8. Line to the requester, louder "It's done" (2.0-s5.8)
   - The offer screen and the new-request card draw a dashed line from you to the requester's area, and fit you both on the map.
   - "It's done" is a big green button. When one person taps it, the other gets a ring, a message, and the card opens at the "Yes, it's done" question (or a phone notification if the app is in the background).
   - 2.0-s5.9: the home card slides away while a new-request card is up, so the two no longer stack.
9. Helper fixes (2.0-s5.11)
   - Every nearby request shows in Offers at once. For its first minute, the pop-up and sound go to helpers who offer that kind of help (gear no longer counts), and to everyone if no other helper is nearby.
   - The Available switch has no hour choices: it stays on until you turn it off. A line sweeps across the top of the card while you are looking for offers.
   - The Home Screen icon number now shows open offers while you are available, and clears otherwise.
   - 2.0-s5.12: calls work again on iPhone. The loud alert mode blocked the microphone, so the app now switches audio back before a call, and iPhone shows its "Allow microphone" box.
10. Price and call sounds (2.0-s5.13)
   - After a match, a LOWER price from the person who asked for help needs the helper to accept (card in chat, with an alert). If the helper declines, the price stays. A higher price still applies at once. This travels as chat messages, because the live backend only lets the helper send price requests.
   - Calls: a clear repeating ring for the person being called, and a normal "ring... ring" for the caller, played as sound files that are unlocked on the first tap.
   - 2.0-s5.15: also includes the other session's preview fixes (Google account chooser; the offer card stays open when a counter-offer is accepted; the alert goes quiet when an offer is cancelled).
