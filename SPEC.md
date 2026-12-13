# RoadMate — new app spec (decided with Noor, Dec 2026)

Working name **RoadMate**; final name and domain are picked from a shortlist before public launch.
The new app is built from scratch on the `redesign` branch and published to the
**roadmate-preview** site. The live app (MdNurdeen/roadmate `main`) stays untouched until the
new app is finished, and then the new app replaces it. The old live version stays in git history.

## Who it's for
1. **Roadside help for everyone**: drivers and the public. It can be extended to other kinds of help later.
2. **Halifax first** (incl. Dartmouth and Bedford). People outside the launch area see a waitlist.
3. **Anyone who adds a car can help.** There is an optional **Verified** badge, and verified helpers are offered requests first.
4. **Simple sign-up to get help.** An optional **"Become a helper"** profile adds the car, the help types and the gear. The app adapts to the role:
   - people who only ask for help see one big **Get help** button;
   - helpers also get the Available switch and incoming requests.
5. **One "Available to help" switch** with a duration (1h / 4h / 8h / until off). Notifications arrive while the app is closed, and the switch turns itself off when the time runs out.
6. **No go-live is needed to get help.**

## Core flow
7. **Navigate:** opens Google Maps, Apple Maps or Waze. The route, distance and live arrival time are also shown in the app.
8. **In-app calls with no call recording.** Phone numbers are never shared.
9. **No "drivers near you" list.** The map shows helpers in their approximate area only, plus a line like "6 helpers available near you". If none are available, the app says so honestly.
10. **Price:** the requester's offer, then at most **one counter-offer** from the helper. The requester accepts or declines it. After a decline, the request stays open for other helpers.
11. **Sound:** one Sounds on/off switch with built-in alert sounds. Vibration follows the phone's setting.
12. **Live timeline:** Sent → Accepted → On the way (with live arrival time) → Arrived → Done.
    - The helper taps "I've arrived".
    - Done needs both sides to confirm.
    - Either side can cancel at any step, with a reason.
13. **Two-tap Get help:**
    - Tap 1: a grid of help types.
    - Tap 2: a screen that is already filled in. The location is pinned automatically (drag to adjust), and the suggested price can be changed with –/+ in $5 steps, typed, or set to Free. There is an optional note. The last vehicle is remembered.
14. **Gear matching:**
    - Requests go first to helpers with the right gear. After about 1 minute, they go to all helpers nearby.
    - A helper without the right gear sees a warning before accepting.
    - If they accept anyway, an automatic message lists the gear needed, with a tip on where to get it.
    - The requester sees a note such as "May need to pick up a fuel can".
15. **Safety button:** Call 911, Share my trip, Report this person.
    - The optional trusted contact gets a live trip link showing the helper's first name, car and plate.
    - The app never calls 911 automatically.
16. **Ratings:**
    - Stars are shown publicly only after 3 ratings.
    - 4–5 stars: compliment chips (Arrived fast, Friendly, Knew what to do, Fair price) plus an optional note.
    - 1–3 stars: a **required reason** (Late, Rude, Overcharged, Didn't pay as agreed, Felt unsafe).
    - Others see the stars and the most common chips. A written note is visible only to the person rated.
    - Badges: Verified, First help, 10 helps, Night owl, Winter hero, Good Samaritan.
17. **Payment is between the users.**
    - A notice says "RoadMate doesn't handle or guarantee payments".
    - Either person can tick an optional "Paid" for their own records.
    - "Didn't pay as agreed" counts against the person.
    - Nothing about payments goes to the admin.
18. **No photos at launch.**
19. **Free and paid help are both allowed**: a "Free / just a thank-you" price, an "I help for free" helper setting, and the Good Samaritan badge.
20. **Free to use at launch.** It is built so card payments, Helper Pro or business partners can be added later.
21. **Suggested prices:**
    | Help type | Suggested price |
    |---|---|
    | Battery boost | $20 |
    | Flat tire | $30 |
    | Out of fuel | $15 + the cost of fuel |
    | Locked out | $20 |
    | Tow / stuck (strap) | $40 |
    | Other | none, the person types a price |

## Trust and accounts
22. **Phone verification** (an SMS code, one number per account) is added just before the public launch. Testing uses email and Google only.
23. **18+ for everyone**, confirmed with a checkbox. Helpers also confirm they have a valid licence and insurance.
24. **Profile:**
    - Required: a first name.
    - Encouraged: a photo. Helpers with a photo are shown first.
    - Helpers add their car, plate and gear, which are shown only once matched.
    - Last names, emails and phone numbers are never shown.
25. **Reports:**
    - 3 reports from different people pause the account automatically.
    - Repeated problem chips bring a warning, then a pause.
    - Blocking means the two people are never matched again.
    - Only serious cases ("Felt unsafe" and paused accounts) go to a private admin page, with Unpause or Ban. The admin gets at most one summary email a day.
26. **Keep all existing data**: the same Supabase project, the accounts, and the old requests, chats and ratings.
27. **New tables** come in one SQL file that only adds things. It includes the pending security fix from r53. Noor runs it in the Supabase SQL Editor.
28. **Sign-in:** Google, email + password, and a magic link. Apple comes later, with the App Store.

## Look and platform
29. **Design A:**
    - Hazard amber `#ffb21a` on deep night-blue.
    - The **Geist** font, self-hosted.
    - A full-screen map with floating cards. On wide screens, the panels sit beside the map.
    - The map is **OpenFreeMap** vector tiles (MapLibre GL), styled to match. OSM raster tiles are the fallback.
30. **Light by default** (changed by Noor after Stage 1), with Dark and Match phone options. The map follows the theme.
31. **Web app (PWA) now**, with an install prompt. It is built to be store-ready (Capacitor) later.
32. **English at launch.** All text lives in one string table, ready for French.
33. **Name:** RoadMate for now. A shortlist of names is made before launch.
34. **Domain:** chosen together with the name.
35. **Build on the preview.** The new app replaces the live app when finished.
36. **Go stage by stage, as fast as possible:**
    1. The look, sign-in, home, two-tap Get help and the live timeline.
    2. The helper side: profile, gear, the Available switch, incoming requests, counter-offer and Navigate.
    3. Chat, calls, safety, ratings and badges, reports and blocks, the admin page, and the SQL.
    4. Polish, a full two-account test, then replacing the live app.

## Legal pages
- **terms.html**: full, detailed Terms & Conditions, written for Nova Scotia / Canada. It covers:
  - eligibility (18+) and accounts;
  - that RoadMate is a platform only, not a roadside service, and not an employer of helpers;
  - payments between users, and that RoadMate doesn't handle or guarantee them;
  - helper responsibilities: licence, insurance, safe conduct, and doing only what they can do safely;
  - requester responsibilities;
  - safety: 911 comes first, and RoadMate is not an emergency service;
  - prohibited conduct, ratings, reports, and suspension or banning;
  - location data, privacy (a link to privacy.html), and in-app calls and chat;
  - disclaimers, limitation of liability and indemnity;
  - governing law (Nova Scotia), changes to the terms, and contact.
- Sign-up requires agreeing to the Terms and the Privacy Policy.
- The terms are written in plain words. They should be reviewed by a lawyer before the public launch.
