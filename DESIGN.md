# RoadMate — Whole-App Design From Scratch

**Date:** Dec 12, 2026 · **Requested by Noor:** scrap the whole app design, design it my way.
**Order of work (Noor):** first the whole list — how everything looks and how everything works — then start working.
**Status:** design list for Noor's approval. No code rebuild starts from this document until Noor approves it (and the v73 publish is verified live, so files do not change under a publish grant).

---

## 1. The idea in one line

**RoadMate looks like a calm, premium driving tool: a pale, sharp map; deep ink-green surfaces; one electric lime accent; big honest type; nothing glowing, nothing squeezed, nothing decorative that does not earn its place.**

Every screen answers one question in under two seconds:

- Home: *Am I live, who is near me, and how do I ask for help?*
- Offers: *Who needs me, for what, how far, for how much?*
- Request: *What do I need, and what am I offering?*
- Matched: *Who is coming, where are they, how do I reach them?*
- Alert shift: *Will I be reachable with the app closed, and is my location private?*

If a screen needs a paragraph to explain itself, the design has failed. Plain, correct-grammar sentences only, and only where they prevent a real misunderstanding (privacy, money, safety).

## 2. What does NOT change (engine and rules are preserved)

This is a **design** rebuild, not a product rebuild. All of the following stay exactly as they work today:

- Backend: Supabase (profiles, presence, help requests, messages, ratings, alert shifts/subscriptions, live location, trust/safety, call signalling), Cloudflare TURN voice calls, push alerts, OSRM road routing.
- Accounts: email + password login, stepped registration, email verification, Terms & Privacy acceptance gate, persistent login, log out / switch account.
- Privacy model (non-negotiable):
  - Exact location is shared **only** while GO LIVE, and after accepting, only with the matched driver, only until the request ends.
  - Alert shift keeps only an approximate area (rounded to about 500 metres); offers match within about 5 km; the driver is **not shown on the map** unless they GO LIVE.
  - Offline / alert-only drivers never appear as map pins.
  - Vehicle plate and exact location are revealed only after a match.
  - Declining an offer is silent and never affects rating.
- Product rules Noor has set:
  - No glow and no shadow around any button, ever.
  - Uniform button heights; nothing squeezed; separate spacious steps, never all steps on one page.
  - Map at the top of Home with the GO LIVE pill on the map; "How RoadMate works" as plain text at the bottom; no stacked rounded cards on Home.
  - Bottom tab: tapping it opens/closes its sheet and must **never** go live by itself; only the GO LIVE pill/button goes live. No "updated x seconds ago" text.
  - Bottom-tab moving line: **lime only**, no dark in the gradient.
  - Red is reserved: hang-up, decline, cancel/destructive, GO OFFLINE outline/text, and the help-request pulse. Nothing else is red.
  - Map pin: small lime circle, black car centred, **sleek thin** dark outline (the v72/v73 outline was too thick), YOU/name pill half-overlapping the circle, online/offline signal dot on nearby drivers. No photo pins, no rings/bubbles around the car; a help request pulses the circle itself lime → red.
  - Offers card: profile left, clean name/help/offer/distance lines, Accept + Decline as a full-width equal row below. Refresh must never reopen the Offers card.
  - Alert shift explanation in proper full sentences; 500 m (privacy rounding) and 5 km (matching radius) explained as two different things; 8-hour timer with a depleting bar.
  - Small version label beside the RoadMate name (header, drawer, login) matching the build; refresh button force-reloads the newest version and preserves login/live state.
  - Call 911 appears small, inside "I need help" only — never big on Home.
  - Side menu order: Home, Drivers near you, Offers (live count), Help History, App Settings, Log out / Switch account. No "My Profile" menu item, no "Exit full map".
  - Proper grammar everywhere. No fragment labels that a new driver cannot understand.

## 3. Design system (the new look)

### 3.1 Colour

One accent, used with discipline. Lime means *live / go / RoadMate*. Ink means *structure*. White and pale map mean *calm*.

| Token | Value | Used for |
|---|---|---|
| `--ink` | `#101613` | Primary text, dark surfaces, dark buttons |
| `--ink-2` | `#1E2A26` | Raised dark surface, pin outline |
| `--paper` | `#F7F8F4` | App background behind sheets/pages |
| `--surface` | `#FFFFFF` | Sheets, cards, inputs |
| `--lime` | `#B6E62E` | Brand accent: GO LIVE text/dot, live line, pin circle, selected states, timer bar |
| `--lime-ink` | `#3F5C00` | Lime-family text on white (readable) |
| `--lime-soft` | `#EFF8DA` | Selected chip fill, icon-row tint, Finding-helper surface |
| `--muted` | `#5E6C66` | Secondary text |
| `--faint` | `#8B9791` | Tertiary text, placeholders |
| `--line` | `#E3E8DF` | Hairlines only |
| `--red` | `#D92323` | Destructive / hang-up / decline / GO OFFLINE / request pulse only |
| `--green` | `#1D9E57` | Online signal dot only |
| `--amber` | `#B45309` on `#FDF3D7` | Reconnecting/warning state only |

Rules: no gradients except the map fade under the header (white → transparent) and the lime timer bar depletion. No coloured card backgrounds on Home. Sea-green is gone. Amber never means "finding helper".

### 3.2 Type

System font stack (SF on iPhone — fast, native, no webfont delay). One family, weight and size do the hierarchy:

- Screen title: 28px / 800, tight letter-spacing.
- Sheet title: 22px / 800.
- Body: 16px / 400–500, line-height 1.45.
- Secondary: 14px muted. Caption/label: 12.5px, uppercase, letter-spacing .06em, muted.
- Money and countdowns: tabular numbers, 700–800, never smaller than body.
- Buttons: 15.5px / 700. Bottom tab: 16px / 800 title, 13px muted sub-line.

### 3.3 Shape, spacing, elevation

- Radius scale: 12 (inputs/chips), 16 (cards), 22 (sheets, top corners), 999 (pills/buttons).
- Spacing scale: 4 / 8 / 12 / 16 / 20 / 24 / 32. Screen side padding 20px. Sheet padding 20px sides, 12px top, safe-area bottom.
- **Buttons are flat: no shadow, no glow, no border** (except GO OFFLINE and secondary outline buttons, which use a 1.5px hairline/colour outline and still no shadow).
- Elevation is for containers only: sheets get one soft top shadow; the map's floating pills get one subtle shadow so they read over map detail; cards on paper get a hairline, not a shadow. Toasts float.
- Touch targets: minimum 48px. Primary buttons 54px. Icon buttons 48px circles/squares, uniform everywhere.

### 3.4 Buttons (one family, everywhere)

| Kind | Look | Used for |
|---|---|---|
| Primary | Ink fill, lime text, pill, 54px | GO LIVE (compact pill variant on map), Request help, Accept, Save, Login, Join |
| Lime | Lime fill, ink text, pill, 54px | The single most-wanted action on a sheet when ink is already the surface (e.g. Accept on dark incoming alert) |
| Secondary | White fill, ink text, 1.5px `--line` outline, pill | Back, Decline (neutral), Cancel (neutral), Directions secondary |
| Destructive | White fill, red text + red outline, pill | GO OFFLINE, Cancel request, Decline on incoming alert, hang-up is the one solid-red circle |
| Quiet | Text only, lime-ink or muted, 48px target | Skip, "New here? Register", See more, refresh label in drawer |
| Icon | 48px, white or ink circle, line icon 22px | Menu, sliders/settings, locate-me, close X, phone, chat, refresh |

Pressed state: darken fill 8%, scale .99, 120ms. Disabled: 40% opacity, no colour change. Loading: label replaced by spinner + plain verb ("Logging in…", "Sending…"), button disabled — never a silent dead tap.

### 3.5 Icons

One line-icon set, 1.8px stroke, round caps, drawn inline as SVG (no icon font, no emoji as UI). Icons always pair with a text label except: menu, settings sliders, locate-me, close, refresh, phone-in-chat, send. Status is never icon-only: online/offline, live, paused always have words beside the dot.

### 3.6 Motion

Calm and purposeful; everything under 300ms except the two living signals:

- Sheets: slide up 260ms ease-out with scrim fade; swipe down or tap outside or X to close.
- Bottom-tab line: lime segment travels left → right → left continuously while online (the "alive" signal), lime only.
- Request pulse: pin circle lime → red, 1.1s, slight scale; name pill dark → red. Stops the moment a helper accepts.
- Alert timer bar: depletes smoothly with the countdown, one tick per second, no re-render jumps.
- Reduced-motion setting: pulses become static red; travelling line becomes a static lime line; sheet slides become fades.

### 3.7 Map

- Pale, sharp, Uber/Google-Maps-like standard tiles only (keyless OpenStreetMap base, desaturated by CSS filter so lime/ink pins own the colour). No map-style picker. No plus/minus zoom buttons (pinch remains). No Leaflet branding/flag; tiny faint OpenStreetMap credit.
- Locate-me: small white circle, thin ink ring, ink crosshair; tapping recentres and zooms to street level. If the driver pans away untouched, the map gently recentres after a few seconds; while matched/guiding it never fights the driver.
- Route line: solid ink line with lime casing on roads (OSRM), dashed ink straight line only as fallback. Helper/requester pins stay above the line.

### 3.8 The pin (redesigned sleek)

- 40px lime circle, **1.5px ink outline** (sleek, not thick), black side-view sedan centred (32px wide, simple wheels, no outline on the car itself).
- YOU / driver-name pill: ink pill, white 9.5px/800 text, half-overlapping the bottom edge of the circle, centred.
- Signal dot: 10px, top-right of the circle, white 2px ring; green = online, grey = stale/offline where a pin is legitimately visible (matched/trip viewer after 45s without update). Nearby pins are live drivers, so green.
- Help request open: circle pulses lime → red inside the thin outline; pill turns red. No rings, no bubbles, no glow.
- Same-spot pins spread slightly so two drivers at one place both show; privacy unchanged.
- Tapping a driver pin opens that driver's card (photo, name, rating, helps given, what they can help with, vehicle after match only).


## 4. Screen by screen — how it looks, how it works

### 4.1 Login

- **Look:** Paper background. Top-left: RoadMate wordmark (ink, 800) + small muted version label beside it; one lime dot after the name is the only decoration. Title "Welcome back". Two large inputs (email, password with show/hide eye), 56px, white, hairline, 12px radius, floating label above each. Primary pill "Log in" full width. Quiet centred line at the bottom: "New here? **Register**".
- **Works:** Login first, always; no guest/demo entry. Enter submits. Tapping Log in shows "Logging in…" with spinner; slow/blocked services show "Loading services…" then a clear retry message — never silent, never dead. Wrong password says so plainly. Session persists; a returning driver lands straight on Home. Existing users who have not accepted current Terms see the Terms gate once after login (§4.4).

### 4.2 Register (stepped, spacious)

- **Look:** Same shell as Login. Title "Join RoadMate", progress bar (lime fill) + "Step 1 of 2". Step 1: name, email, password, platform (Uber/Lyft/DoorDash/taxi/other chips), vehicle (make/model/colour/plate fields). Step 2: "What can you help with?" chip grid (General help, Jump start / battery, Flat tire, Tow / tow strap, Fuel, Other) + Terms & Privacy checkbox with tappable links. Sticky bottom: Back (secondary) / Next or "Join RoadMate" (primary), equal height, no shadow.
- **Works:** One thing per step, nothing squeezed. Email verification link lands back in RoadMate (never localhost). Name-only registration is not allowed. Terms acceptance is required before the account is created. Validation messages sit under the field they belong to, in plain words.

### 4.3 Terms & Privacy

- **Look:** Full-screen sheet, paper background, readable 16px text, numbered headings, generous line-height. Sticky bottom bar with the acceptance checkbox and primary button.
- **Works:** Says plainly: peer help between drivers, not an emergency service; RoadMate is not responsible for payments, damage, safety, or disputes; cash and safety decisions belong to the drivers; location rules (§2); chat/call recording is local-only with an in-chat notice and no stored audio; matched exact coordinates go to the public OSRM router for directions. Lawyer review still required before public launch — design does not change that.

### 4.4 Terms gate (existing users)

- **Look/work:** Same sheet, opened once after login for users who have not accepted the current version; Accept saves and continues to Home; Log out is the only other exit.

### 4.5 Home (the main screen)

- **Look, top to bottom:**
  1. **Header row over the map:** menu icon (left), "RoadMate" + version label, refresh icon, profile avatar (right, with red pulse ring while own request is open — the one allowed ring, because it is a status signal, flat, no glow). "I need help" dark pill with lime text sits top-right on the map (r6 swap), same 48px height as Offers top-left, in home and full-screen map.
  2. **Map (top, ~55% of screen):** pale tiles, own pin (§3.8), nearby live driver pins with name pills + green signal dots, **Offers pill top-left** (white pill, ink text, live count badge in lime; hidden count when zero), **GO LIVE pill at the bottom centre of the map** (r6: thumb-reach main action; compact dark pill, lime dot + lime "GO LIVE" text, short width, flat, clear of the bottom tab), locate-me circle bottom-right; no expand box — tap the home map for full view, centred “✕ Close map” pill above GO LIVE exits.
  3. **Alerts compact line:** one quiet row under the map — bell icon + one full sentence ("Alert shift is on until 10:24 PM. You will be notified about nearby requests, even with the app closed." / "Alert shift is off. Turn it on to be notified about nearby requests with the app closed.") + chevron. Tapping opens the Alert shift section (§4.9).
  4. **Safety, plain:** one short line, no card ("Meet in a public, well-lit place. If it is an emergency, call 911.").
  5. **How RoadMate works, plain text at the bottom:** three short numbered lines, no card, no icons-in-boxes ("1. Go live so nearby drivers can see you. 2. Need help? Post what you need and your cash offer. 3. When a driver accepts, you share live locations and can chat or call.").
  6. **Bottom tab (always visible):** §4.6.
- **Works:** GPS permission asked once and remembered. Map auto-centres on the driver; nearby drivers within the chosen radius (2/5/10/15 km/all, remembered) show as pins. Tapping a pin opens the driver card. Tapping Offers toggles the Offers sheet (tap again, tap outside, or X closes). Refresh icon force-reloads the newest version, preserves login and live/offline state, and never reopens Offers. Full-screen map (tap the home map / Drivers near you; “✕ Close map” pill exits) removes header and border; Offers pill, GO LIVE, locate-me, and floating "I need help" remain.

### 4.6 Bottom tab + online sheet

- **Look:** Ink bar pinned to the bottom, safe-area padded. Left: status dot + title/sub-line. Right: menu icon bottom-left convention kept in drawer access; sliders (settings) icon at the bar's right end. A 3px **lime-only** travelling line runs along the top edge while online. States:
  - Offline: "You're offline" / "Tap GO LIVE on the map to be seen by nearby drivers". No travelling line (static hairline).
  - Online: "You're online" / "Swipe up to go offline". Travelling lime line. **No updated-seconds text.**
  - Request open: "Finding helper…" (pale lime-soft surface, ink text, small spinning ring) / "Tap to see your request".
  - Matched: "Help is on the way" (lime surface, ink text) or "Helping now" for the helper / "Tap to open chat and directions".
- **Works:** Tapping the tab only opens/closes the sheet — it **never** goes live. Swipe up opens the sheet. During an own request/match, tapping opens the request/match instead. GO OFFLINE is blocked during an own request/match, with a plain explanation in the sheet.

### 4.7 Online sheet (swipe-up)

- **Look:** White sheet, grab handle, title mirrors bottom-tab state ("You're online" / "You're offline"), X top-right with padded title so X never covers text. Rows are full-width, 56px+, icon + label + value/chevron:
  - Live status row (dot + "Live now — nearby drivers can see you" / "Not live — nobody can see you on the map").
  - **GO LIVE** primary pill (when offline) / **GO OFFLINE** white pill, red outline/dot/text, RoadMate's own design (when online). Rising tone on go-live, falling tone on go-offline.
  - **Alert shift row:** bell icon, "Alert shift", live countdown ("7h 42m left") + slim depleting lime bar under the row when on; chevron opens §4.9.
  - Drivers near you row (count within radius) → §4.10.
  - App Settings row → §4.15.
- **Works:** Every row does exactly what its label says; the sheet re-renders once on state change, countdown text ticks each second without disturbing scroll or focus.

### 4.8 Offers sheet + incoming offer alert

- **Look:** White sheet titled "Offers near you", two-sentence intro max ("Drivers near you who need help right now. Accept one to share live locations and start helping."). Each offer is a clean card: 56px profile photo left; beside it three clean lines — name (700), "General help · $20 offer", "~0.3 km away" (distance always shown before accepting; unknown distance reads "Nearby"); note line if the requester wrote one; "Declined" pill if previously declined. Below, **Accept (primary) + Decline (secondary) as a full-width equal row**, 52px each. Declined offers stay listed with Accept full width. Empty state explains itself in full sentences (offline + alerts off hides offers; your own request never appears as your own offer; could-not-load keeps the previous list with a retry note).
- **Incoming alert (new offer while reachable):** full-attention sheet over Home — requester photo/name, help type, offer amount large, distance, note; Accept (lime) / Decline (red outline) / Ignore (quiet). Sound alert + vibration repeat until accept/ignore/decline; volume follows the alert-volume setting; "Tap to enable sound" appears if the browser has not unlocked audio yet. Declined/ignored offers stay in the Offers sheet without re-popping or re-beeping. Taken/expired/cancelled offers disappear everywhere.
- **Works:** Offers appear live when GO LIVE or when Alert shift is on (including offline with alerts on). In-app list shows all help types within radius; push targeting still matches the driver's listed help types. Accepting goes live (if alert-only), shares exact location with that driver only, and opens the matched screen (§4.12).

### 4.9 Alert shift section

- **Look:** Dedicated section opened from the online sheet / alerts line. Title "Alert shift". Lead sentence: "Alert shift notifies you about nearby help requests even when the app is closed. You will not appear live on the map." Then, when on, a dark timer card: "Alert shift remaining", big tabular countdown, **depleting lime bar** (share of 8 hours left), "until 10:24 PM". Then six visual icon rows (tinted rounded rows, icon circle, bold title, one full sentence each):
  1. *You can close the app.* "If a driver within about 5 kilometres asks for help, RoadMate sends a notification to your phone. Tap it to open the request."
  2. *Your exact location stays private.* "Only your approximate area is kept. Your location is rounded to an area of about 500 metres, so other drivers cannot see exactly where you are."
  3. *It runs for 8 hours.* "Alert shift turns off by itself after 8 hours. If you open RoadMate near the end, it may renew for another shift."
  4. *You are not shown on the map.* "Other drivers can only see you on the map when you tap GO LIVE."
  5. *Accepting shares your exact location.* "When you accept a request, your exact location is shared only with that driver, and only until the request ends."
  6. *Pause or turn it off anytime.* "Declining a request is silent and never affects your rating."
  Controls: Turn on / Turn off (primary/destructive-outline), Pause 1 hour / Resume, Send test notification. iPhone note as a full sentence: "On iPhone, add RoadMate to your Home Screen and allow notifications so alerts can reach you with the app closed."
- **Works:** Switch lives in this section (and mirrors in App Settings). Pause shows pause countdown with shift remaining under it; the bar keeps depleting on the shift clock. Push with vibration proven on Noor's phone (Dec 12); custom closed-app sound remains an Apple web limit until a native wrap.

### 4.10 Drivers near you

- **Look/work:** Full-screen map with car+name pins and green signal dots; radius selector (2 / 5 / 10 / 15 km / All) as a segmented pill row, remembered. The nearby list appears only after tapping "Drivers near you" (drawer/sheet): rows with photo, name, distance, rating, helps given, can-help tags. Tapping a row or pin opens the driver card. Offline/alert-only drivers are never listed or pinned.

### 4.11 I need help (request flow, two spacious steps)

- **Gate:** Must be GO LIVE first; if offline, a plain sheet says so with a GO LIVE button — no dead end.
- **Step 1 — "What do you need?"** Progress bar. **General help** full-width chip first (every live driver sees a general request), then two-across 54px chips: Jump start / battery, Flat tire, Tow / tow strap, Fuel, Other (with specify field). Optional note field ("Anything the helper should know?"). Small quiet **Call 911** line inside this flow only: "If this is an emergency, call 911 first. RoadMate connects drivers with drivers; it is not an emergency service." Sticky bottom: Cancel / "Next: make an offer", no shadow.
- **Step 2 — "Make an offer".** Summary pill of the chosen help. Spacious offer card: large centred amount, equal $10 / $20 / $30 chips, custom amount field (type 0 for no cash offer; no $0 chip). One sentence: "You pay the driver directly, in cash or however you both agree." Sticky bottom: Back / "Request help".
- **Works:** Sending moves to Finding helper (§4.12). The requester's pin pulses red on both maps. Offer can be updated repeatedly while searching, with visible feedback each time.

### 4.12 Active request / matched

- **Finding helper:** Sheet + bottom tab in Finding state. Title "Finding helper…", help type + offer summary, elapsed time, Update offer (amount + Update button, feedback toast), Cancel request (red outline, confirm step). Profile avatar pulses red. Nearby live drivers see the pulsing pin and the offer.
- **Matched — "Help is on the way" / "Helping now":** Helper/requester card: photo, name, rating, helps given, vehicle make/model/colour/plate (revealed only now), distance + ETA, live map with both pins and road route line. Actions row, uniform 52px: **Chat + call** combined button (unread badge), **Directions** (primary), Share trip, Resolved, Cancel. Update offer + Resolved sit side by side for the requester. Either side resolving/cancelling ends it for both: pulse stops, exact-location sharing stops, rating prompt follows (§4.14).
- **Driver card (tap pin/name):** Photo, name, rating, helps given, can-help tags, vehicle after match; Report / Block live here (tap name/profile), never in the chat header. X or tap outside closes.

### 4.13 Chat + voice call

- **Chat:** Full-screen, closable. Header: photo, name, rating/helps; phone icon top-right. First message is automatic (help type, offer, note) so nobody stares at a blank thread. Bubbles: sent = lime-soft with ink text, received = white with hairline, both 16px radius with a small tail corner; timestamps quiet under groups. Unread badge on the chat button and header. Messages arrive in order, live. Recording notice appears in-thread if either side records (local file only, no stored audio).
- **Call:** Matched drivers only, no phone numbers shown. Uniform screens: incoming (photo, name, context "about your $20 jump-start request", Accept lime circle / Decline red circle), outgoing (ringback tone), in-call (timer, mute, record with red indicator + timer, hang-up solid red circle), ended (duration, Call again / Back to chat), failed (plain reason + Call again / Back to chat). Receiver ringtone, "RoadMate call connected" voice prompt, both-way audio — proven phone-to-phone Dec 12. No bot call tests.

### 4.14 Directions + guidance, share trip, rating, history

- **Directions:** Road-following solid route line with distance + driving time ("3.2 km by road · 7 min driving"); dashed straight line only as fallback. Turn-by-turn banner over the map/matched screen: big arrow, instruction, distance; swipe/X/auto-dismiss; voice guidance toggle; steps list; arrival reads "You have arrived". External Apple/Google Maps button respects the navigation-app setting and stays secondary. Privacy note in Terms covers OSRM routing.
- **Share trip:** Button creates a share link; viewer sees a live map with the driver's pin (grey signal dot if stale >45s), status line, no account needed. Stop sharing anytime; sharing ends with the request.
- **Rating:** After resolve/cancel, both sides rate 1–5 stars once per request; Submit / Skip / tap outside all dismiss forever for that request; toast never covers the stars.
- **Help History:** Two tabs, **Helped / Got help**; rows show driver, help type, offer, date, rating given/received; tapping opens the chat read-only.

### 4.15 App Settings (sliders)

- **Look:** White sheet, grouped rows with section captions, every control labelled in full words:
  - *Navigation app:* segmented RoadMate / Google Maps / Apple Maps (selectable, remembered).
  - *Driving:* Keep screen on while live (toggle), Drivers near you radius (segmented, same value as §4.10), Voice guidance (toggle).
  - *Alerts and sound:* Alert shift status + on/off, Pause 1 hour / Resume, Send test notification, Alert sound (toggle), Alert volume (slider with % label).
  - Footer: "RoadMate vXX · settings are saved on this phone".
- **No map-style options** (standard map only). Every toggle works the moment it is tapped and persists; no "N/A" overlays; turning alerts off here mirrors the Alert shift section.

### 4.16 Profile, drawer, report/block, misc

- **Profile:** Photo (pick/remove), name, logged-in email shown, platform, vehicle make/model/colour/plate, can-help chips, helps-given count, rating. Pencil edits in place; Save works without re-login; Back is always present. Email also shows in the drawer so the driver always knows which account is active.
- **Drawer (side menu):** Header with photo/name/email + version label; items in Noor's order — Home, Drivers near you, Offers (live count badge), Help History, App Settings, Refresh RoadMate, Log out / Switch account (must actually work). Uniform 52px rows, icon + label.
- **Report / Block:** From driver card; reason chips + optional note; Submit confirms plainly; blocked drivers list in profile/settings with unblock.
- **Install help:** Quiet sheet explaining Add to Home Screen (required for iPhone push), shown contextually, never nagging.
- **Toasts:** Ink pill, white text, bottom above the tab, one line, auto-dismiss; errors say what happened and what to do next.
- **Empty/error states:** Every list has a designed empty state in full sentences (no offers, no drivers near, no history, no connection with Retry). Loading uses skeleton rows on lists and spinner+verb on buttons; nothing ever looks frozen or dead.

## 5. Core flows (end to end)

1. **First run:** Login → Register (2 steps) → verify email → Terms accepted → Home offline → GO LIVE → see nearby drivers. Alert shift offered once, in plain words, skippable.
2. **Ask for help:** GO LIVE → I need help → Step 1 choose help (+note) → Step 2 offer → Finding helper (pin pulses red, bottom tab Finding) → helper accepts → Help is on the way (chat/call, directions, share trip) → Resolved → rate once → history.
3. **Give help, live:** GO LIVE → offer appears (Offers count + incoming alert with sound/vibration) → Accept → Helping now → directions/chat/call → Resolved → rate once.
4. **Give help, app closed:** Alert shift on (8h, approximate area only, not on map) → push notification with vibration → tap opens that offer → Accept goes live + shares exact location with requester only → same matched flow. Decline is silent; offer remains in Offers sheet.
5. **Refresh/update:** Refresh icon or reopening discovers the newest version, reloads once, preserves login + live/offline + closed-sheet state; Offers never reopens from a stale push link.
6. **Safety exits:** Cancel request (confirm), GO OFFLINE (blocked mid-request with explanation), Report/Block from driver card, Call 911 inside request flow only, log out / switch account from drawer.

## 6. Accessibility and quality bar

- Contrast: ink on paper/white and lime-ink on white pass WCAG AA for body text; lime is never body text on white (lime-ink is); white text only on ink/red.
- Targets ≥48px; sheets reachable one-handed; primary action always in the bottom thumb zone.
- Status never by colour alone (dot + words; pulse + "Finding helper…" text).
- Reduced-motion respected (§3.6). Dynamic type: layout survives 120% text without clipping buttons or cards.
- Every interactive element has a pressed, disabled, and loading state. No silent dead taps anywhere — the v57 login lesson applies to the whole app.

## 7. New repository plan (Noor, Dec 12 14:37 AST)

**Decision: the redesign gets a NEW repository. The current `MdNurdeen/neardriver` repo and the live app at mdnurdeen.github.io/neardriver stay completely untouched** — drivers keep using the working app while the redesign is built and proven separately.

- **Proposed repo name: `roadmate`** → live preview at `mdnurdeen.github.io/roadmate/` once GitHub Pages is enabled on it. (If `roadmate` is taken under the account, fallbacks in order: `roadmate-app`, `getroadmate`.) Name to confirm with Noor before creation.
- **Do not create the repo yet.** Creation happens only after Noor approves this design list. This document is the gate.
- **What goes in the new repo:** the redesigned `index.html`, `sw.js`, `manifest.json`, icon, README, and this design doc. Same Supabase backend, same accounts, same data — a driver logging into the redesign sees their real profile, history, and live offers. No backend migration, no new secrets in the repo (public anon key only, as today).
- **Service worker isolation:** new cache name (`roadmate-design-v1` series) and its own Pages path, so the redesign can never poison the live app's cache or update checks, and vice versa. Version label in the redesign starts at its own v1 and is shown beside the name as always.
- **Cutover (only on Noor's word, after phone proof):** point drivers to the new URL (WhatsApp paste update), keep `neardriver` live as fallback during transition, decide later whether to rename/retire it or buy `getroadmate.ca/.com` (no domain bought yet; RDAP suggested availability, registrar checkout decides price — explicit go-ahead required).
- **Rollback:** because the old repo/app are untouched, rollback is simply sending drivers back to the old link. Nothing to restore.

## 8. Build phases (after Noor approves this list)

Each phase: build locally → syntax/feature checks → publish to the NEW repo only → verify live label/cache → Noor refreshes and phone-tests → next phase. One phase at a time; no parallel publishes; verify file size/md5 stable before any publish grant.

- **Phase 0 — Repo + shell:** create `roadmate` repo (after approval), Pages on, design tokens (§3), header/bottom-tab/sheet primitives, version label + refresh/update machinery carried over, login/register/terms screens in the new design. Engine functions reused, not rewritten.
- **Phase 1 — Home + map + pin:** Home layout (§4.5), sleek pin (§3.8), GO LIVE/OFFLINE, bottom tab states + lime-only line, online sheet, drawer, locate-me, radius, drivers-near-you.
- **Phase 2 — Offers + Alert shift:** Offers sheet/cards, incoming alert sound/vibration, Alert shift section with timer bar and full-sentence explanation, push-tap routing (never reopening on refresh).
- **Phase 3 — Request + matched:** two-step request, Finding/Matched states, update offer, cancel/resolve, driver card, report/block.
- **Phase 4 — Chat, call, directions:** chat, voice-call screens, turn-by-turn banner/voice, share trip, rating, history.
- **Phase 5 — Settings, profile, polish:** App Settings, profile edit, install help, empty/error states, reduced-motion, accessibility pass, full two-account phone test script.
- **Phase 6 — Cutover decision:** Noor compares old vs new on his phone; only then WhatsApp paste/domain/repo-retirement decisions.

## 9. Acceptance tests (phone, two accounts, before any cutover)

- Login/register/terms/logout-switch all work; wrong password and slow services speak plainly.
- GO LIVE shows pin + nearby drivers with green dots; offline/alert-only driver never on map; bottom tab tap never goes live; GO OFFLINE blocked mid-request with explanation.
- Request from account A appears in B's Offers (live and alert-shift-closed-app push with vibration), distance shown, Accept/Decline full row, decline silent and stays listed, refresh never reopens Offers.
- Pin: small lime circle, sleek thin outline, black car centred, YOU/name half-overlap; request pulses circle red on both phones, stops on accept.
- Matched: vehicle/plate only after match, chat order + unread + automatic first message, call both ways with ringtone/prompt/timer, directions road line + banner + "You have arrived", share-trip link, resolve ends both sides, rating once only, history both tabs.
- Alert shift: countdown + depleting bar tick each second, pause/resume/off/test work, 500 m vs 5 km reads clearly.
- Settings: every toggle/segmented/slider works and persists; no map-style options; alert volume changes the beep.
- Refresh pulls newest version, preserves login/live state; version label matches build everywhere.
- No glow/shadow on any button; no squeezed cards; bottom line lime only; red only where §3.1 allows.

- **r7 — profile photo adjust:** choosing/changing a profile photo opens an adjust screen — drag to reposition, pinch or slider/+/- buttons to zoom (1x-4x, zoom-out floor is whole-circle cover), circular preview exactly as the photo will appear, Use this photo / Cancel. Saved as a cropped square JPEG (max 512x512, shrunk if needed to stay under the photo size limit) so it fills the whole profile circle the same in every view. An Adjust photo button also re-opens the adjuster for the existing photo.
- **r8 — merged menu + profile:** the home header hamburger and profile icon are one control — the profile avatar (photo fills the whole circle, initials fallback, 48px tap target) sits top-left where the hamburger was, and tapping it opens the menu drawer. No separate hamburger or duplicate profile icon in the header. The drawer keeps name/email at the top and gains a My profile row (photo, vehicle, what you can help with) so profile editing stays one tap from the drawer, alongside Home, Drivers near you, Offers, Help History, App Settings, Refresh and Log out / Switch account.
- **r9 — top pills fixed + Home in bottom tab:** fixed "I need help" sitting top-left at the map edge (a later `position:relative` rule was overriding the pill's absolute positioning, dropping it into flow at the top-left); it is now absolute top-right as intended, Offers top-left, both 48px high with balanced 16px top/edge insets in home and full-screen map, directions banner shifted down to clear them. The profile lives only as the merged avatar top-left of the header opening the sidebar (menu + My profile); no profile icon anywhere else in the header/home top area, and no refresh button in the header (Refresh RoadMate stays in the drawer). The full-screen map "Close map" pill above GO LIVE is removed; instead a Home button sits in the bottom tab in front of (left of) the status, shown only while the full map is open (its 52px slot is reserved on the home view so nothing shifts), tapping it returns to the home view. Status ("You're offline/online", Finding helper, Help is on the way) is centred in the bottom tab between the Home slot and the enlarged settings icon at 320-430px; status tap/swipe sheet behaviour is unchanged and ignores Home/settings taps.

- **r10 — profile redesign + centred wordmark + bottom-tab Home/gear:** My profile redesigned with clean line icons (inline SVG, no emoji, no glow/shadow, lime/dark/white): dark hero (photo fills circle, name, platform/rating, lime pencil edit), rating/helps-given stats, icon-row Contact and Vehicle information sections (make/model, colour, plate + privacy note: matched driver only after accept, never map/offers), What I can help with icon chips, Alert shift status row opening the Alert shift section. Editing + r7 photo adjust unchanged. Header wordmark centred with equal 48px sides (merged avatar top-left, balance slot right, version small under wordmark). Home button stays in the bottom tab left (visible only in full map, tapping returns home), no second home icon on the map; Offers top-left, I need help top-right in both views. Bottom-tab Home icon, status text and settings icon share one white (#fff; same ink in Finding/Help-coming states), 27px glyphs, same stroke, 52px targets, status centred; sliders glyph replaced with a proper settings gear. No "Close map" text; GO LIVE/locate-me unchanged.

- **r11 — GO OFFLINE only from the bottom tab + swipe-down sheets:** map pill is GO LIVE only and hides while online (no GO OFFLINE pill on the map); offline via bottom-tab swipe/tap up → GO OFFLINE in the sheet, disabled + explained during an active request. Sheets swipe down to close (grab/head drag, or body at scroll-top; follow-finger, 56px threshold or fast flick, snap-back otherwise; tap handle/head, X and scrim also close; full-screen chat/call, Terms gate and incoming-offer alert excluded). Drawer Home row removed (My profile first, other rows unchanged); bottom-tab Home in full map and centred RoadMate wordmark stay. Bottom-tab gear + Home are filled solid white, same size/targets, status centred and same white; drawer/online App Settings row uses the same filled gear.
- **r12 — home-screen icon:** full-bleed deep-ink square (subtle vertical gradient), lime circle centred, thin dark outline + faint inner ring, black side-view sedan centred inside the circle (map-marker family, pale windows, lime hubs, small white lights), dark road line with lime centre dashes under the car. No text, no glow, no YOU pill; circle/car inside the maskable safe zone so iOS/Android corner masking never cuts them; readable at 60px. icon.svg is the vector source; PNGs rendered from the same geometry: icon-192, icon-512 (any+maskable), apple-touch-icon 180, favicon 64. Manifest/page links updated; theme-color stays paper (#f7f8f4, header), manifest background is icon ink (#101613); push icon/badge use icon-192.png. Sidebar redesigned in the same profile-card language: dark hero head (RoadMate wordmark + version, photo fills the circle with a lime ring/highlight, name, smaller email, live/offline + lime rating + helps-given pills), then grouped icon-row cards (Menu: My profile first, Drivers near you, Offers with count badge, Help History; App: App Settings filled gear, Refresh RoadMate), Log out / Switch account as a distinct red-outlined card pinned at the bottom, version footer, no Home row, no emoji/glow/shadow; drawer open/close behaviour unchanged.

- **r13 — smaller lime-ring header avatar + car pulse, lime stays:** header avatar visual circle 48px→40px centred in the unchanged 48px tap target, 2.5px lime outline ring in all states (photo fills circle; initials on ink inside the ring); red header need-ring removed — finding state pulses the lime ring only. Wordmark centred (48px sides), sidebar hero unchanged. Seeking-help car marker: lime circle background never changes colour; a red ring pulses outward around the car (box-shadow ring expanding/fading, red name pill kept), shown on own YOU pin while request is open and on the requester's pin for other live drivers with that offer visible; stops on accept/resolve/cancel. Reduced-motion gets static lime/red rings.
- **r14 — no big pop-up alerts + chat/call icon:** toast redesign — small subtle pill above the bottom tab (13.5px, padding 8x14, max-width min(86vw,360px), rgba ink .92, no shadow/glow, pointer-events:none, no scrim/overlay, fade/slide-in, reduced-motion off), single instance replaced on new message with timer reset, ~2s routine / ~3.8s for errors (dark-red pill, auto-detected by message or explicit kind) and long instructions. Routine copy shortened across request/offer/accept/resolve/alert-shift/settings/profile/recording/photo/block/report/rating/trip-link; toasts deleted where state is self-evident (refresh, terms accepted, logging out, directions on, sound on, sound test). True choice dialogs kept: confirm() for cancel/resolve, stop-share, block/unblock; incoming-offer sheet and incoming-call sheet untouched. Matched card: "Chat + call" text replaced by combined icon (30px chat-bubble outline with dots + 23px lime phone disc overlapping bottom-right, ink on surface, 54px circular secondary button right of the name/rating/helps row (matched-driver button flexes, avatar 48px in that row, 10px gaps, no overflow at 320px), unread badge absolute top-right, aria-label/title "Chat and call"); opens full-screen chat, in-chat phone icon unchanged; no other "Chat + call" text existed.

## 10. Open decisions for Noor

1. Approve this design list, or change any part of it before code starts.
2. New repo name: `roadmate` (recommended) or another name.
3. Pin size final call on the phone (40px proposed, thinner 1.5px outline) once Phase 1 is viewable.
4. Later, separately: domain purchase, WhatsApp paste update, retiring `neardriver`, native app wrap for closed-app custom sound, payments, lawyer review of Terms/Privacy.

---

*Preserved from the current app by design: every feature, privacy rule, and Noor design rule listed in §2. If anything in §§3–4 conflicts with §2, §2 wins and the design changes, not the rule.*
