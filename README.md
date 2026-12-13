# RoadMate — redesign (new repository)

Whole-app design rebuild, approved by Noor on Dec 12, 2026.
Design list: [DESIGN.md](DESIGN.md) — how everything looks and works.

The current live app (`MdNurdeen/neardriver`) stays untouched while this
redesign is built and proven separately. Same engine: same Supabase
backend, accounts, presence, profiles, Terms, Cloudflare TURN calls and
push — no backend migration, no new secrets (public anon key only).

## Version

Redesign builds use their own series: r1, r2, r3, r4, r5, **r6**, …
Version label beside the RoadMate name matches the build; service-worker
cache is `roadmate-design-rN`, isolated from the live app.

- **r55 — "Fleet" redesign, rebuilt from scratch (Dec 13, 2026):** New design system: slate neutrals with one signal blue for actions and routes, green only for "live", red only for urgency. The map is grayscale so routes and drivers stand out. New logo and app icon. **Phones:** a top bar (account, Alert shift, a Live on/off switch) and a bottom dock with your status, a big **Request help** button and a tab bar (Map, Offers, Nearby, History, Account). Panels slide up from the bottom. **Tablets and desktops (760px+):** a left sidebar with the same controls and a menu, and panels open on the right of the map. Login is a split screen on desktop. New: a **theme setting** (System / Light / Dark), a **Live switch** that also turns you offline (or explains why not during a request), a live **nearby drivers count**, a blue "you are here" dot and clean driver markers, and a safety card in the sidebar. The menu can never close a call, an incoming request or the terms gate by accident.
- **r54 — "Night Road" full redesign (Dec 13, 2026):** New look across every screen, with all features kept. The map is always full screen, with a floating glass header and an Offers button. Two big thumb buttons sit at the bottom: **Get help** (left) and **GO LIVE** (right). Sheets float as rounded cards. Light and dark themes follow the phone setting, and the map, route line and status bar colour switch too. The route line is thicker. The matched screen shows the agreed price large, with one "Update price in chat" button and a clear lime **Mark as resolved** button. Every browser `confirm()` popup (resolve, stop sharing, block, unblock) is replaced by an in-app confirm sheet. The alert chip on the map is short and shows its state. The menu adds an Alert shift row and a short safety / how-it-works card. Settings toggles are iOS-style switches.
- **r53 — security fixes (Dec 13, 2026):** A link with `?view=offers&action=accept&request=<id>` no longer accepts by itself or makes the driver go live: anyone could type such a link and text it to a driver, which would have accepted their request and shared the driver's exact location with no tap. A link now only opens Offers with that request highlighted, and the driver taps Accept. Tapping Accept on a notification while the app is already open still accepts at once (that comes from the service worker, not a URL). Supabase JS is pinned to 2.120.0 (was the floating `@2`), and Supabase and Leaflet load with Subresource Integrity hashes, so a changed or tampered CDN file is refused.
- **r53 — backend lock on direct edits (run `supabase-r53-lock-direct-edits.sql`):** Testing with two real accounts showed a driver could set their own rating and helps given to any number, and either matched driver could directly edit the request row, including the other driver's exact location and the note. New triggers allow those changes only through RoadMate's RPCs; the app's own direct edits (requester changes the offer while searching, close fallback to resolved/cancelled) still work. No client change.
- **r53 — preview site isolation:** When served from `/roadmate-preview/` (the test copy of the `redesign` branch), the app uses its own login key (`rdm-preview-auth`), `pv:`-prefixed storage and `roadmate-preview-*` caches, so testing the preview on a phone never changes the live app's login, settings or cache on the same origin. On `/roadmate/` nothing changes.
- **r52:** Google sign-in always shows the account chooser (`prompt=select_account`) so drivers can switch Google accounts after signing out instead of auto-logging in with the same email.

## Phases

- **Phase 0 — shell/auth (r1):** design tokens, header/bottom-tab/sheet
  primitives, login, 2-step register, Terms & Privacy + acceptance gate,
  refresh/update machinery.
- **Phase 1 — home/map/pin (r1):** Home layout, sleek 40px pin (lime
  circle, 1.5px ink outline, black car, YOU/name pill half-overlapping,
  online signal dot), GO LIVE / GO OFFLINE, bottom-tab states with
  lime-only travelling line, online sheet, drawer, locate-me,
  full-screen map, radius (2/5/10/15 km/All), drivers-near-you list and
  driver card.
- **Phase 2 — Offers + Alert shift (r2):** Offers sheet with clean cards
  (profile, name, help · offer, distance, note, Declined pill, full-width
  Accept/Decline row), live + alert-shift reachability, incoming offer
  alert with repeating sound/vibration and Accept/Decline/Ignore, silent
  decline that stays listed, push-tap routing that never reopens Offers
  on refresh, and the Alert shift section (dark timer card, depleting
  lime bar, six full-sentence points, turn on/off, pause 1 hour/resume,
  send test notification) on the same push backend. Accepting goes live
  and runs the secure accept RPC.
- **Phase 3 — Request + matched (r3):** two-step I need help (spacious
  help chips, General first, Other specify, note, small Call 911 inside
  the flow; spacious offer card with $10/$20/$30 and custom/0), Finding
  helper with red pin/avatar pulse and elapsed time, matched screen
  (driver card, vehicle/plate after match only, report/block), update
  offer repeatedly, cancel/resolve for either side, exact live location
  matched-only, OSRM road route with lime casing, turn-by-turn banner +
  steps + optional voice guidance and “You have arrived”, external
  Apple/Google Maps secondary, share-trip link + no-account viewer
  (grey dot when stale), rating once per request with pending-rating
  restore, and Help History (Helped / Got help) with read-only chat.
  Chat + voice call landed in Phase 4 (r4).
- **Phase 4 — Chat + voice call (r4):** full-screen chat (automatic
  first message, ordered live messages with timestamps, unread badge,
  recording notices in-thread), matched-only voice call on the same
  Cloudflare TURN + Supabase signalling (incoming/outgoing/in-call/
  ended/failed screens, ringtone, ringback, “RoadMate call connected”
  prompt, timer, mute, tap-to-hear recovery, local-only recording with
  chat notice and save/share, silent decline, glare/busy/no-answer
  handling, call push). No phone numbers are shared.
- **Phase 5 — Settings, profile, polish (r4):** App Settings (navigation
  app, keep screen on, radius, voice guidance, Alert shift mirror with
  pause/test, alert sound + volume + test, install help), profile
  (photo pick/remove with on-device resize, name/platform/vehicle/plate,
  can-help chips, helps given, blocked drivers with unblock, logged-in
  email, log out / switch), focus-visible and reduced-motion polish.
  No map-style options.
- Phase 6 — Cutover decision (only on Noor's word, after phone proof).

- **r51 — Invite after help + Continue with Google (Noor,
  Dec 12 23:26 AST):** After rating submit/skip on a completed
  help, an invite sheet shows once per completed help: Share
  RoadMate (navigator.share, copy-link fallback), Copy invite
  link, and a QR code for https://mdnurdeen.github.io/roadmate/
  generated offline and inlined as SVG (no tracking service, no
  ref parameter). Also reachable anytime from the side menu
  ("Invite a driver"). Login and Register get **Continue with
  Google** first (Supabase Auth OAuth, redirect back to the app;
  new Google users get a profile from their Google name, then
  the Terms gate). The button pre-checks Supabase auth settings:
  Google provider was OFF at build time (verified
  `external.google:false`), so until it is enabled in Supabase +
  Google Cloud the button shows a clear in-form message and
  email/password login keeps working. No pop-ups, no audio
  changes. Ride requests parked for later, not built.
- **r50 — Chat price roles (Noor, Dec 12 23:21 AST):** The
  person who requested help does not request a new price.
  Requester chat/matched sheet shows **Update price** and
  updates the agreed price directly (new
  `update_matched_price` RPC, requester-only, expires any
  pending helper request). Only the **helper** sees
  **Request new price** and sends the card for the requester
  to Match/Decline; `request_price_change` now enforces
  helper-only server-side, and legacy r49 pending
  requester-sent price requests are expired. Backend first:
  `supabase-r50-price-roles.sql`. No pop-ups, audio, cancel
  clearing and all r49 features unchanged.
- **r49 — In-chat price update / counter-offer (Noor,
  Dec 12 23:11 AST):** Helper accepted $20 then asked $30 in
  chat text. Now price changes live in chat only: chat shows
  "Agreed price $X" + Request new price; either matched driver
  sends a request (chips/custom, $1–$1000, must differ), a card
  appears in the thread for both ("Driver 2 requested $30, was
  $20"), only the other driver can Match $30 or Decline, sender
  sees Waiting and can Withdraw or send a different price (new
  request replaces the pending one). Match updates the agreed
  price everywhere (chat, matched sheet, history, admin final
  amount); decline/withdraw leaves it unchanged; either side can
  request again later. Backend first:
  `supabase-r49-price-change.sql` (price_change_requests table,
  participant-only RLS select, request/respond/withdraw RPCs,
  one-pending unique index, race check on accept, pending
  expires when the match ends, trigger blocking direct
  matched-price edits outside the RPC). Requester unilateral
  Update offer remains only while searching (open); matched
  sheet now routes to chat. Errors show in chat/panel, no
  pop-ups, double-tap guarded, Seen/call/audio unchanged.
  History chat shows price cards read-only.
  Same release (Noor screenshots 23:12 AST): cancelled match
  clears immediately both sides — Help button and bottom status
  back to normal (helper-cancel reopens as Finding helper),
  route/arrived/exact helper marker removed, nearby pins
  redrawn, matched driver never drawn twice (exact marker +
  nearby pin duplicate car fixed). Status banner
  ("Request cancelled.") auto-dismisses (5s success/info, 10s
  error; helper-cancelled sticky until navigation) and clears
  on sheet navigation and live-state change, so no stale banner
  carries into the next request/screen; tap dismisses too.
- **r48 — GO LIVE opens full map + visible auth errors (Noor,
  Dec 12 22:44 AST):** Tapping GO LIVE on the home screen now
  switches to the full-view map automatically on success (same
  as tapping the home map), including from the online sheet;
  bottom-tab tap still never goes live and GO OFFLINE is still
  swipe-up-sheet only. A failed go-live (no/stale GPS, not
  logged in, request in process) stays put and shows a clear
  in-place message on the map / in the sheet instead of the
  toast that has been a no-op since r45. Auth: wrong email or
  password, unverified email, already-registered email
  (including Supabase's silent duplicate-signup response),
  weak/short password, invalid email, rate limit, network and
  timeout failures now show plain red in-form errors that stay
  until corrected; signup "check your email" and forgot-password
  confirmations show in-form too (were toast-only / easy to
  miss). Button loading states reset on every error.
  Whole-app silent-failure audit (Noor, same night): `toast()`
  is no longer a no-op — it writes an inline status line inside
  the open sheet/drawer/chat/call screen, the auth form, or the
  in-place map status bar, so all ~100 existing feedback call
  sites are visible with no pop-up overlay: accept/ignore and
  offer-taken/blocked, request send/update-offer/cancel/resolve
  and helper-cancelled, chat send blocked/failed, recording
  start/stop/share failures, alert shift on/off/pause/test and
  notification/location permission failures, report/block/
  unblock, rating save, profile save/photo pick, settings
  choices, trip-link create/copy/stop, refresh/update check,
  location-off and internet offline/back-online. Errors stay
  until replaced or the sheet closes; success/info auto-clear.
  No pop-ups, audio and all r47 features unchanged.
- **r47 — Terms gate Accept fix (Noor, Dec 12 21:53 AST):** New
  signup tapped "Accept and continue" (box ticked) and nothing
  happened. Cause: a failed/timed-out `accept_terms` save was
  reported only via `toast()`, which has been a no-op since r45
  (no pop-ups), so the failure was invisible and the user was
  trapped on the gate. Fix: acceptance save now times out,
  retries once, creates the profile row and retries if the RPC
  says "profile not found" (new-signup race), then falls back to
  a verified own-row update; any remaining failure shows a clear
  error inside the sheet with tap-again / log-out paths. Unticked
  box also messages in-sheet. Gate no longer unticks the box when
  re-shown; Log out instead clears it. No pop-ups, audio and all
  r46 features unchanged.
- **r46 — Home Screen badge sync (Noor, Dec 12 18:08 AST):** Red
  badge "1" stuck on the RoadMate icon with no notification
  pending; refresh/close/reopen did not clear it. Cause: r44
  declarative push sets `app_badge:1`, but nothing cleared it.
  The app now syncs the icon badge to the real pending count
  (reachable offers not ignored/suppressed) via
  `navigator.setAppBadge(n)` / `clearAppBadge()`, guarded for
  browsers without the Badging API: on load (clears a stuck
  badge before auth resolves; the first offers poll re-sets it
  if a real offer is pending), on focus/pageshow/visibility
  return, and on every offers-count update — polls, accept,
  ignore, resolve/cancel and logout all flow through
  `updateOfferCounts()`. Ignored and cancelled-quiet offers stay
  in Offers but do not keep the badge lit. No pop-ups (r45),
  declarative push (r44) and audio unchanged.
- **r45 — No pop-ups at all (Noor, Dec 12 18:02 AST):** Screenshot
  showed a giant dark oval "Accepted. Location shared with this
  driver." toast covering the Helping now sheet. Noor: "We don't
  need any kind of pop-ups while using the app." toast() is now a
  no-op and all toast CSS is removed, so no pill/overlay can ever
  cover a sheet again. Only functional sheets the user must act on
  remain: incoming offer, incoming call, cancel reason, rating and
  confirm dialogs. State changes show in the UI itself.
- **r44 — Declarative Web Push for background sound (Noor,
  Dec 12 18:01 AST):** Push banner arrived silent with the app in
  background (notifications all on, Focus off, silent switch off);
  opening the app played the urgent chime and showed the incoming
  route line, so in-app alerting was correct and only background
  presentation was mute. Root cause candidate: MDN lists the
  `silent` showNotification option as unsupported on iOS, so
  `silent:false` in sw.js does not guarantee sound there. Fix is
  server-side: push-alerts now sends a hybrid Declarative Web
  Push payload (`web_push:8030`, `notification.silent:false`,
  absolute navigate URL, `mutable:false`, app badge) that Safari
  18.4+ renders itself with sound; classic top-level fields remain
  for Chrome/Firefox/older Safari, and sw.js parses the nested
  form when delivered classically. Requires redeploying the
  push-alerts Edge Function; publishing r44 alone does not change
  the payload. Closed-app sound remains Apple's default once per
  push, never the custom repeating chime.
- **r43 — Close route stays on map + push-sound audit (Noor,
  Dec 12 17:55 AST):** Tapping Close route after Offers, Map now
  clears the line/marker/label and stays on the clean map; it no
  longer reopens the Offers card. The Offers pill and its count
  remain, and tapping it still reopens Offers (clearing any route).
  Push-sound audit: the service worker already forces
  `silent:false`, `renotify:true`, a per-request tag and a vibrate
  pattern, and the server payload cannot override those options, so
  nothing in code suppresses closed-app sound. If the banner
  arrives silent on iPhone, the cause is phone-side: Settings,
  Notifications, RoadMate, Sounds on; Focus/Do Not Disturb off;
  silent switch off. That check is now written in the Alert shift
  section. iOS limit unchanged: closed app = Apple default
  notification sound once per push, never the custom repeating
  chime (native app only). Incoming-offer auto-route (r42), silent
  unlock and the very thin black line unchanged.
- **r42 — incoming offer auto-route (Noor, Dec 12 17:50 AST):**
  When an offer arrives, the incoming offer sheet now shows the
  thin black (weight 2, no casing) road route to the requester's
  approximate area behind the sheet automatically, before
  accepting, with the km/min label and the map fit padded for the
  sheet (lighter scrim so the area/route stays readable), so the
  driver sees how far it is and what part of the city. This
  partially reverses r39: the Offers LIST still shows a route only
  on an explicit Map tap (multiple offers), card-body taps still
  only highlight, and reopening Offers still clears the route.
  Close-route button remains only for explicit Map previews, never
  on the incoming sheet. Route clears on Ignore/Accept/expiry.
  Silent unlock (r41), cancel/re-accept and audio unchanged.
- **r41 — silent audio prime + cancelled helper can re-accept
  (Noor, Dec 12 17:44/17:48 AST):** Fixes the random beep once after
  every refresh on the first tap (no offer present): iOS ignores
  media-element muting/volume, so the r33 "muted" prime of the chime
  WAV was audible. The prime now plays a generated silent WAV on the
  same element, then restores the chime source; first tap is silent
  unless a real unanswered offer alert is pending. Test sound and
  the urgent offer beep are unchanged; mic untouched, no playback
  audio-session forcing. Helper who accepted then cancelled: the
  reopened request stays in their Offers (Accept+Map) so they can
  re-accept if they change their mind, with the alert suppressed
  (no beep, no incoming sheet). Needs
  `supabase-r41-cancelled-helper-can-reaccept.sql` run in Supabase
  (removes the r35 view exclusion + accept guard; exclusion record
  kept for history). Before the SQL runs the client fails safe with
  a clear message and keeps the offer quiet. Push audit: SW
  notification already `silent:false`, `renotify:true`, per-request
  tag, vibrate pattern; subscription re-ensured on app return
  (throttled) as well as on Alert-shift restore. iOS limit: closed
  app = Apple default notification sound/vibration once per push,
  never the custom repeating chime (native app only).
  Post-accept route: same-spot accounts (Noor's two test accounts)
  no longer hide the connector — other marker offsets ~80 m for
  display, short very thin black line + "Arrived · same spot"
  label, fit pads for the active sheet and refits after it settles;
  helper gets requester exact spot from the accepted row at once,
  requester gets an interim presence marker/line until the helper's
  exact row lands; OSRM skipped when same-spot.
- **r40 — close route control (Noor, Dec 12 17:42 AST):** While an
  explicit Map route preview is showing, a small dark "Close route"
  pill (X, no glow) floats under the Offers pill. Tapping it clears
  the requester marker, thin black route line and km/min label and
  reopens the Offers panel. Hidden when no preview is showing,
  behind the incoming offer sheet, and in an accepted match.
  Tapping the Offers pill still clears the route too (r39). Route
  only on Map tap, thin black line, audio, cancel-with-reason and
  all-drivers default unchanged.
- **r39 — route only on Map tap (Noor, Dec 12 17:41 AST):** Offer
  route preview (requester marker, very thin black road line,
  fitBounds) now shows ONLY after an explicit Map button tap on an
  offer card. Opening/reopening Offers clears any route, card-body
  taps only highlight the card, the incoming offer sheet shows no
  route behind it, and offer polls/new offers never auto-draw.
  Explicit Map selection persists until Ignore/Accept or reopening
  Offers. Thin black line (weight 2, no casing), audio,
  cancel-with-reason and all-drivers default unchanged.
- **r38 — very thin black route line (Noor, Dec 12 17:40 AST):**
  Green/lime outline casing removed entirely from every connecting
  line (offer Map preview, incoming sheet preview, post-accept road
  route and its fallback). Single solid very thin black polyline
  (weight 2), no casing layer, never dashed. Km/min label, markers,
  audio, cancel-with-reason and all-drivers default unchanged.
- **r37 — offer Map road route (Noor, Dec 12 17:35 AST):** Map on an
  offer card now reliably shows the requester: explicit Map/card
  selection wins even for Ignored offers (before, suppressed offers
  were excluded from the preview picker, so Map silently showed
  nothing) and offer polls no longer steal the selection. Dashed
  straight line replaced with a solid road-following route (OSRM,
  same router as post-accept) to the ~500 m approximate area, with
  road distance + ETA label; solid straight line only if routing
  fails, never dashed. No-location case shows the marker + approx
  area and takes one local (unshared) location fix to draw the
  route. Incoming offer sheet shows the same route preview.
  Exact location + turn banner remain post-accept only.
- **r36 — all drivers by default (Noor, Dec 12 17:30 AST):**
  Drivers-near-you radius defaults to All (any distance) for the
  testing phase while there are few drivers. One-time migration
  (`rdm_radius_all_default_v1`) switches existing installs off the old
  5 km default; a manual 2/5/10/15/All pick afterwards sticks.
  Alert-shift 5 km matching and offer ranges (live 25 km / offline
  5 km) unchanged.
- **r35 — helper cancel reopens (Noor, Dec 12):** Cancel after accept
  opens a reason sheet (helper: Got a trip / Too far / Car issue /
  Emergency / Other + optional note). Helper cancel REOPENS the request
  (Finding helper, back in Offers for other drivers, canceller excluded
  and never re-beeped, exact sharing/chat/trip links stop at once);
  requester is told "Your helper cancelled — [reason]. Finding another
  helper for you." with beep + vibration. Requester cancel (No longer
  need help / Got help elsewhere / Too long wait / Other) still ends it
  for both, helper sees the reason. Requires running
  `supabase-r35-helper-cancel-reopen.sql` in Supabase BEFORE publishing
  r35; client fails safe if the RPC is missing (helper match stays,
  requester falls back to old close).

All redesign phases through Phase 5 are built. Phase 6 is Noor's
cutover decision after phone proof — no dead taps, nothing fake.

## Privacy (unchanged)

Exact location is shared only while GO LIVE, and after accepting, only
with the matched driver, only until the request ends. Presence stores
only the approximate area (rounded to about 500 metres). Offline and
alert-only drivers never appear as map pins. Vehicle plate is revealed
only after a match. Declining is silent.

## Run locally

Any static server, e.g. `python3 -m http.server` in this folder.
Login uses the real RoadMate accounts.

- **r5 — phone-width QA fix:** header rebuilt so the profile avatar can never be pushed out of view (flexible wordmark, uniform 44px header row, refresh icon in header only where it fits — always in the drawer, shorter header status labels); full-screen map stacks locate-me above the floating "I need help" pill with clear spacing; directions banner sits below the Offers/GO LIVE pills; toasts and the enable-sound pill clear the map stack; button/segmented/text overflow guards across sheets, offers, chat, call, settings, profile and history.

- **r6 — Noor's phone fixes:** no shadow strip at the top (theme colour matches the paper header; header/bottom tab and all map buttons are flat, white pills keep a hairline only); tapping the home map opens the full-screen map (tap vs drag distinguished, buttons/pins/controls excluded); bottom-tab app-settings sliders icon enlarged (28px glyph, 52px tap target); Offers cards and the incoming-offer alert headline what the driver needs (help type, or the note for Other), with requester name/photo/rating smaller below; GO LIVE moved to the bottom centre of the map (thumb reach, short dark pill, lime text) and I need help moved to the top-right of the map at the same height as Offers, in both home and full-screen map; the bottom-left expand/collapse box button is removed — tapping the home map opens full view, and a small centred “✕ Close map” pill above GO LIVE exits it; every profile photo fills its whole circle edge-to-edge (cover, centred, clipped by the circle, no gaps), initials fallback centred.
- **r7 — profile photo adjust:** choosing/changing a profile photo opens an adjust screen — drag to reposition, pinch or slider/+/- buttons to zoom (1x-4x, zoom-out floor is whole-circle cover), circular preview exactly as the photo will appear, Use this photo / Cancel. Saved as a cropped square JPEG (max 512x512, shrunk if needed to stay under the photo size limit) so it fills the whole profile circle the same in every view. An Adjust photo button also re-opens the adjuster for the existing photo.
- **r8 — merged menu + profile:** the home header hamburger and profile icon are one control — the profile avatar (photo fills the whole circle, initials fallback, 48px tap target) sits top-left where the hamburger was, and tapping it opens the menu drawer. No separate hamburger or duplicate profile icon in the header. The drawer keeps name/email at the top and gains a My profile row (photo, vehicle, what you can help with) so profile editing stays one tap from the drawer, alongside Home, Drivers near you, Offers, Help History, App Settings, Refresh and Log out / Switch account.
- **r9 — top pills fixed + Home in bottom tab:** fixed "I need help" sitting top-left at the map edge (a later `position:relative` rule was overriding the pill's absolute positioning, dropping it into flow at the top-left); it is now absolute top-right as intended, Offers top-left, both 48px high with balanced 16px top/edge insets in home and full-screen map, directions banner shifted down to clear them. The profile lives only as the merged avatar top-left of the header opening the sidebar (menu + My profile); no profile icon anywhere else in the header/home top area, and no refresh button in the header (Refresh RoadMate stays in the drawer). The full-screen map "Close map" pill above GO LIVE is removed; instead a Home button sits in the bottom tab in front of (left of) the status, shown only while the full map is open (its 52px slot is reserved on the home view so nothing shifts), tapping it returns to the home view. Status ("You're offline/online", Finding helper, Help is on the way) is centred in the bottom tab between the Home slot and the enlarged settings icon at 320-430px; status tap/swipe sheet behaviour is unchanged and ignores Home/settings taps.

- **r10 — profile redesign + centred wordmark + bottom-tab Home/gear:** My profile is redesigned with clean line icons (no emoji, no glow/shadow): dark hero card (photo fills the circle, name, platform/rating, lime pencil edit button), rating + helps-given stat boxes, and icon-row sections — Contact (email, platform), Vehicle information (make/model, colour, licence plate, with the privacy note that vehicle/plate show only to the matched driver after accept, never on map/offers), What I can help with (icon chips per help type), and Alert shift status row (on/paused/off, tapping opens the Alert shift section). Profile editing and the r7 photo adjust are unchanged. The home header RoadMate wordmark is centred in the top bar (equal 48px sides: merged profile avatar top-left opening the sidebar, empty balance slot right; version label small under the wordmark), no profile/refresh/hamburger elsewhere in the header. Home button stays in the bottom tab left (r9 placement, visible only in full map, tapping returns home) — no second home icon on the map; Offers top-left and I need help top-right in both views. Bottom-tab colours are unified: Home icon, status text and settings icon are all the same white (#fff; same ink in Finding/Help-coming states), same 27px glyph size and stroke weight in 52px targets, status centred. The sliders settings glyph is replaced with a proper settings gear icon in the same clean line style. No "Close map" text anywhere; GO LIVE bottom centre and locate-me unchanged.

- **r11 — GO OFFLINE only from the bottom tab + swipe-down sheets:** the map pill is GO LIVE only — once live it disappears from the map (no GO OFFLINE pill in its spot, locate-me/status unchanged); going offline is done by swiping/tapping the bottom tab up and tapping GO OFFLINE in that sheet (still blocked, with the button disabled and explained, while a request is in process). Bottom sheets can now be swiped down to close: drag the grab handle/sheet head (or the body while scrolled to the top), the sheet follows the finger, closing past 56px or on a fast flick, otherwise snapping back; tapping the handle/head, X and tap-outside also close, form controls keep their gestures, and full-screen chat/call, the Terms gate and the incoming-offer alert keep their own close paths. The side menu no longer has a Home row (already on the home page); My profile stays first in the drawer, and the bottom-tab Home button in full map stays. RoadMate wordmark stays centred in the top bar. Bottom-tab settings gear and Home icons are filled solid white (same 27px size, 52px targets, status centred, same white text); the drawer/online-sheet App Settings row uses the same filled gear.
- **r12 — home-screen icon:** new app icon for adding RoadMate to the home screen — full-bleed deep-ink square, lime circle centred with a sleek thin dark outline, black side-view sedan centred inside (same family as the map marker, pale windows, lime wheel hubs), short dark road line with lime dashes under the car, no text, no glow, readable at small size, safe padding for maskable/iOS corner masking. Files: icon.svg (vector source), icon-192.png, icon-512.png (any + maskable), apple-touch-icon.png (180x180), favicon.png (64x64); manifest icons and page icon links updated, theme colour stays the paper header colour, splash background matches the icon ink. Push notifications use icon-192.png. Sidebar redesigned in the same profile-card language: dark hero head (RoadMate wordmark + version, photo fills the circle with a lime ring/highlight, name, smaller email, live/offline + lime rating + helps-given pills), then grouped icon-row cards (Menu: My profile first, Drivers near you, Offers with count badge, Help History; App: App Settings filled gear, Refresh RoadMate), Log out / Switch account as a distinct red-outlined card pinned at the bottom, version footer, no Home row, no emoji/glow/shadow; drawer open/close behaviour unchanged.

- **r13 — smaller lime-ring header avatar + car pulse, lime stays:** home header merged profile avatar is a bit smaller (40px visual circle centred in the same 48px tap target, photo fills the circle, initials fallback centred) with a sleek 2.5px lime outline ring in every state — offline, online, finding and matched; the old red need-ring on the header avatar is gone (while finding a helper the lime ring pulses gently, never red). RoadMate wordmark stays centred (equal 48px header sides); sidebar hero avatar unchanged. Map car marker while seeking help: the lime circle background stays lime — it no longer turns red — instead a red ring pulses outward around the car (the pulse system from before), with the red name pill, visible on your own YOU pin and on a requester's pin for other live drivers who can see their offer; it stops on accept/resolve/cancel. Reduced-motion: static rings, no pulse animation.
- **r14 — no big pop-up alerts + chat/call icon:** routine feedback after actions (go live/offline, request sent, offer updated, saved, resolved, alert shift, settings, etc.) is no longer a big pop-up — it is a small subtle pill above the bottom tab (13.5px, max 360px/86vw, no shadow, no overlay/scrim, pointer-events none so it never blocks taps), auto-dismissing in ~2s, one at a time (a new message replaces the current). Errors use the same small pill in dark red, slightly longer (~3.8s) with clear text; long instructions also stay a little longer. Messages were shortened ("Request sent.", "Offer updated to $X.", "Resolved.", "Profile saved."), and toasts were removed where the change is already obvious (refreshing, terms accepted, logging out, directions on, sound on, offer-sound test). Kept as proper dialogs only where a choice is needed: cancel/resolve request, stop trip sharing, block/unblock driver; incoming offer and incoming call alerts are unchanged (they must alert). Matched/help card "Chat + call" text button is now a clean combined icon button — chat bubble with a lime phone badge, 54px circular tap target on the right of the driver name/rating/helps row, vertically centred, unread badge kept (top-right), aria-label "Chat and call" — opening the full-screen chat as before, phone icon inside chat unchanged. That text existed in only that one place.

- **r15 — profile no longer stacks + "Log out":** My profile view and the
  edit form no longer stack on top of each other — tapping the pencil
  replaces the profile view (hero, stats, sections, blocked drivers and
  the action buttons hide) with the edit form alone, and Save/Cancel
  brings the view back; reopening the profile always starts on the view.
  Duplicated info removed from the stacked cards: rating shows only in
  the Rating stat box (not also in the hero), and platform shows only in
  the hero (not also as a Contact row; Contact keeps the email). The
  logout button reads simply "Log out" in both the profile and the
  sidebar (no more "Log out / Switch account" wording); tapping it logs
  out as before.
  Chat read receipts: under your latest message in the live chat, a small
  line reads "✓ Sent", flipping to "✓✓ Seen" (lime) once the other driver
  opens the chat — no pop-up. This needs the one-time backend step
  `supabase-v24-read-receipts.sql` (in driver-help-app) run in the
  Supabase SQL editor: it adds `messages.read_at` and the
  `mark_messages_read` RPC (participant-only, cannot mark your own
  messages, no RLS loosening). Until that SQL is applied the app stays
  honest: receipts read "Sent" only, never a fake "Seen", and the
  mark-read call backs off silently. The existing 2s message poll picks
  up `read_at` changes, so Seen appears live without reopening chat.

- **r16 — install-help buttons removed:** the "Add RoadMate to Home
  Screen" button is removed from the bottom-tab App Settings sheet
  (Your account section) and from the My profile actions, along with
  their help-text elements, click listeners and the now-dead
  install-prompt helper. Explanatory Home Screen guidance inside the
  Alert shift / notifications flow stays, since push alerts still need
  the Home Screen app on iPhone. No other design or behaviour change.

- **r17 — header profile icon unstacked:** the home header profile icon
  is now one clean circle only — photo fills it edge-to-edge with a
  single sleek lime outline. The dark backing circle behind the photo
  (which peeked out as a dark crescent inside the lime ring) is removed.
  The initial-letter fallback is the same single circle (dark, lime
  outline, letter). While looking for help, a lime pulse ring animates
  around that single circle; the photo/background colour does not
  change. Tap target stays 48px, visual circle 40px.
  Sidebar/profile email text is smaller (fluid clamp size) so a long
  email fits the sidebar width without being cut, wrapping cleanly
  only on the narrowest screens.

- **r18 — Help button:** the top-right map button now reads just
  "Help" with a hand icon (inline SVG, same stroke style as the app
  icons, no emoji) instead of "I need help". Same dark pill, lime
  text, position and height aligned with Offers; tap behaviour
  unchanged. Finding/matched states still read "Finding…",
  "Help coming" / "Helping now"; the aria-label stays "I need help"
  when idle.
  Full-app audit in the same r18: photo-adjust now opens above the
  sheets (it sat underneath them); rating stars and call controls fit
  a 320px phone; all main buttons share one 54px minimum height and
  wrapped labels are never cut; sidebar avatar is a single lime ring
  (no halo); bottom-tab subtext fits without truncation; map pin name
  pills are wider; sheet/drawer/directions-banner drop shadows are
  removed (pulse rings stay); Alert shift pause/test buttons stay
  tappable when off and explain with a toast instead of looking dead;
  offer amount inputs shrink on narrow phones; profile stat cards
  tighten on small screens; long call names wrap.

- **r19 — desktop column + audit polish + full-screen map to the top:**
  the app is one centred 480px column on larger screens (home/header/
  map, sheets, drawer aligned to the column edge, bottom tab, auth,
  trip viewer, photo adjust), with hairline side borders and a deeper
  backdrop past 521px; phone layout under 480px is unchanged. Offers/
  Help/locate-me margins are symmetric 16px. Toasts sit higher so they
  never cover sheet action buttons (GO LIVE). History Cancelled badge
  is muted red-outline (Resolved stays lime). Offers empty states are
  centred icon + title + short text. Blocked drivers sit in a matching
  profile card. Profile photo controls are one uniform button row
  (Change / Adjust / Remove) and the edit avatar + crop circle use the
  single lime ring. Sidebar rows are uniform 72px with one-line
  subtitles and stronger chevrons/icons. Sheet close ✕ is a 48px
  bordered circle and the drag handle is thicker/darker. Home content
  has bottom padding so "How RoadMate works" scrolls fully above the
  bottom bar. Full-screen map is edge-to-edge: the map container is
  fixed inset:0 at 100dvh (no header cut/gap at the top), Offers/Help
  float over it with safe-area top padding, GO LIVE/locate-me sit
  above the bottom tab, Home stays in the bottom tab; no close/expand
  box, no zoom buttons, map attribution moved bottom-left clear of
  locate-me. Home (non-full) map unchanged.
  Extra judged tweaks in r19: faint text darkened for contrast,
  chevrons uniform muted/bold everywhere, plain empty states centred,
  chat/matched avatars get the same single lime ring, map pin name
  labels slightly larger, lime-soft text selection and thin
  sheet/drawer/chat scrollbars on desktop.

- **r20 — full-screen map behind the top edge (iOS):** the paper band
  above the full map was the iOS status-bar/theme area. Added
  `apple-mobile-web-app-capable` +
  `apple-mobile-web-app-status-bar-style: black-translucent` (and
  `mobile-web-app-capable`) so the Home Screen app draws under the
  status bar; in full map the theme-color meta switches paper →
  map colour (#e8ece4) and html/body paint map-coloured, both
  restored on exit/logout. Map wrap is fixed to the physical top
  with no padding/border/radius, height 100vh → 100dvh → 100lvh
  (large viewport wins, behind Safari's bars), #map/Leaflet panes
  inset 0, and Leaflet re-measures on rAF + 60/180/400ms retries and
  on resize/orientation change so tiles never stop short at the top.
  Offers/Help/GO LIVE/locate-me keep safe-area padding.
  Honest limit: in a Safari browser tab the map cannot go behind
  Safari's own address bar — only the Home Screen app can go behind
  the status bar to the very top edge.

- **r21 — compact help flow:** help types are small wrap-flow pills (48px min
  height, General help first, selected pill dark with lime text) and step spacing is
  tightened (progress, note field, emergency line, offer card/chips)
  so each step fits on one phone screen with its action button
  visible; the action row is also sticky at the sheet bottom as a
  guarantee. Cancel/Back now take 1/3 width squeezed left and
  Next: make an offer / Request help take 2/3, same height, labels
  fully visible at 320px. Steps stay separate.

- **r22 — locate-me back, sounds fixed, top band code-side:** locate-me
  had slid behind the bottom tab in full map because r20's `100lvh`
  wrap was taller than the visible screen on iOS; the wrap is back to
  `100dvh` and GO LIVE/locate-me are fixed to the visible viewport
  above the bottom tab (z650) in home and full map, with a ring state
  (ink ring when you are in view, grey when dragged away). Sounds:
  the live tone scheduled notes into a possibly suspended/interrupted
  AudioContext after an awaited network call and never waited for
  resume, and WebAudio's default ambient session is muted by the iOS
  silent switch; now the app requests the `playback` audio session,
  unlocks on pointerdown/touchend/click and synchronously in the
  GO LIVE tap, waits for resume before scheduling any tone (live,
  offer, test), the live tone is louder and respects the Alert sound
  setting, Test sound always plays, and a blocked tone shows the
  tap-to-enable-sound pill instead of failing silently. Defaults stay
  sound on, volume 80%. Top band: manifest now declares
  `display_override: fullscreen, standalone` with paper theme/
  background; the translucent-over-map status bar itself still needs
  the Home Screen icon re-added once (iOS reads
  `black-translucent` only when the icon is created). Chat Seen tick:
  the 30s mark-read throttle delayed marking messages that arrived
  while the chat was already open and RPC errors were swallowed;
  marking is now immediate on open/new incoming (2s/in-flight guard),
  local read_at updates on success, an RPC failure logs and toasts
  once, and the sender's 2s poll re-renders ✓✓ Seen from backend
  read_at only (no fake Seen).

- **r23 — locate-me smaller, no outline:** locate-me button is now
  42px (was 48px) with no border/ring outline at all, white
  background kept, in home and full map. In-view vs dragged-away is
  shown by icon colour only (dark ink in view, grey away), and the
  small centre circle is lime green when centred/in view and grey
  when dragged away. An invisible 3px halo keeps the tap target
  at 48px.

- **r34 — urgent offer beep (Noor, Dec 12 17:26 AST):** r33 beep
  confirmed working on Noor's phone, but too low and too slow.
  Offer/Test chime (media WAV and WebAudio fallback, same pattern)
  is now four quick high pulses — 1760 / 2349 / 1760 / 2637 Hz,
  120ms each with 20ms gaps, done in ~0.54s, 5ms attack and
  near full scale, ~0.91 peak (fundamental + quiet octave)
  so it feels urgent without clipping. Repeat interval while an
  offer is unanswered drops from 2.8s to 1.8s; vibration matches
  the quicker pattern. Volume slider scaling and 35/60 floors
  kept, stop on Accept/Ignore unchanged, mic/audio-session code
  and r31 Decline removal untouched. Not proven until Noor hears
  Test sound + a fresh offer on r34.

- **r33 — Test sound still silent on r32, silent switch OFF
  (Noor, Dec 12 17:22 AST):** silent switch ruled out by Noor.
  Line-by-line vs old neardriver: beep oscillator/gain/interval,
  pointerdown unlock, Alert sound default on and volume default
  80% (floored 35/60 in beep) are identical or louder, so
  settings/volume are not the cause. The one remaining code
  difference was r32 reintroducing
  `audioSession.type="playback"` in primeAudio/beep — the exact
  thing r29 proved broke mic+beep+ring on Noor's iPhone and the
  old app never touches. r33 removes playback forcing entirely;
  if an r32 session left the type at "playback" it is reset to
  "auto" and the context recreated. Offer/Test chime now also
  plays through an HTMLAudioElement (generated 3-note WAV,
  unlocked muted on first tap) independent of the WebAudio
  destination, WebAudio kept as fallback. Mic code,
  resetAudioSessionForMic and r31 Decline removal untouched.
  Settings Test sound diagnostic now shows path taken, context
  state, ctxTime advance, sampleRate, session type, media state,
  standalone and visibility for a pinpointing screenshot. Not
  proven until Noor retests Test sound + offer beep + call mic.

- **r32 — offer beep silent with pill gone (Noor, Dec 12 17:15
  AST):** button gone (r30/r31 reached his phone) but offer arrived
  with no beep. Code audit vs old neardriver: beep oscillator/gain/
  interval, pointerdown unlock, sound-on default (80% volume) and
  fresh-offer selection are identical, and the incoming sheet
  showing proves the offer was not suppressed/ignored and no own
  request/call was pausing the beep. Remaining silent paths fixed:
  (1) iOS silent switch mutes WebAudio under the default session —
  alerts now set `audioSession.type="playback"`, reset to `"auto"`
  synchronously in `getMicStream` before the first `getUserMedia`
  so the mic sees the old app's untouched session (r29's fault was
  playback forcing on the call tap itself); (2) AudioContext left
  "interrupted"/closed by another call is recreated inside the tap
  gesture; (3) alert volume persisted at/near 0 no longer makes the
  chime inaudible (35% floor, 0% reported in diagnostics);
  (4) returning to the app with an alert pending retries the beep
  immediately. Settings Test sound uses the same `beep(true)` path
  and refreshes its diagnostic line after resume settles. Not proven
  until Noor retests offer beep + call mic on his phone.

- **r31 — Decline removed, Ignore instead (Noor, Dec 12
  17:11–17:13 AST):** Noor's r29 screenshot showed the Offers
  card buttons broken (Accept a narrow oval, Decline a thin
  circle, Map huge/off-edge — `.btn` is `width:100%` and the
  old `flex:none` Map button claimed the whole card). Noor
  clarified the break was the 3-button state, then decided:
  remove Decline totally. Incoming offer sheet is now
  **Accept + Ignore** (Ignore dismisses the sheet, stops the
  beep, offer stays in Offers still acceptable, never beeps
  again); Offers list card is **Accept + Map** only, explicit
  flex-basis:0 shares (Accept 1.5, Map 1) with `width:auto`,
  equal height inside the card at 320–430px. No Decline
  anywhere in the offer flow: button, Declined pill, toasts,
  terms/alert wording and the push-notification action
  (now "Ignore") all renamed; call Decline is untouched.
  Ignored-offer behaviour kept via the single suppressed set;
  legacy `rdm_declined_offers` storage and the notification
  ignore cache are merged in so previously declined offers
  stay quiet. Audit of the same button-row pattern elsewhere:
  `.btn-row`, incoming/safety/photo/call rows already use
  flex-basis:0, active-actions is grid (hardened to
  `minmax(0,1fr)`), Unblock already `width:auto` — the offer
  Map button was the only identical case. r29 mic/audio and
  r30 sound-pill removal untouched.

- **r30 — sound on by default, no enable pill:** Noor confirmed
  (Dec 12, 17:09 AST) call/mic works in r29; remaining issue was
  the black "Tap to enable sound" pill on every offer, overlapping
  the Accept/Decline buttons and clipping the sheet text. r30
  removes the pill (HTML, CSS, listener) entirely. Sound unlocks
  silently on the first tap anywhere in the session (login, GO
  LIVE, accept — r29 pointerdown-only unlock and no
  audio-session forcing kept untouched); if an offer/call alert
  starts before any tap it vibrates and shows visually, and the
  pending beep/ring starts immediately when audio unlocks instead
  of waiting for its next interval. Toasts move to the top of the
  screen while an incoming offer/call sheet is open so they never
  cover sheet text or buttons. Not proven until Noor retests
  offer beep on his phone.

- **r29 — port proven old-app audio (mic + beep + ring):** Noor
  reported on r28 (Dec 12, 17:01–17:03 AST) mic still failing in the
  Home Screen app, no offer beep with the site open, and no ringtone
  on incoming calls — while the old app (neardriver v73) mic/call
  sounds work on the same phone, and Chrome prompted for mic
  permission (a Chrome grant does not carry to the Home Screen app,
  which has separate permission/storage). Line-by-line diff found
  ring/detection code identical; the common difference was the audio
  unlock layer: new code set `navigator.audioSession.type=
  "playback"` on every tap (old code never touches the audio
  session), awaited an `ensureAudio()` resume race before scheduling
  beep notes and awaited `audioCtx.suspend()` before `getUserMedia`
  (breaking the tap gesture), and unlocked capture-phase on
  pointerdown+touchend+click+keydown (old: pointerdown only). r29
  ports the old approach verbatim: `primeAudio` = old
  `primeLiveAudio`, synchronous beep/live-tone with resume-retry,
  pointerdown-only unlock, old enable-sound pill behaviour, and the
  first `getUserMedia` synchronous in the tap handler (fallback
  chain + 90 s Enable-mic cache kept). Diagnostics added:
  call-failed screen shows error name, each mic attempt, session
  type, browser vs Home Screen app, mic permission state; App
  Settings Test sound shows played/blocked, volume, context state
  and last offer check. Not proven fixed until Noor retests on his
  iPhone in the Home Screen app.

- **r28 — microphone InvalidStateError fix:** Noor's Safari test
  (no other call running) failed with InvalidStateError and no plain
  retry: r26/r27 only fell back to plain audio on
  OverconstrainedError/NotFoundError, and Enable microphone stopped
  its test stream so Call again had to re-acquire the mic at once —
  both known iOS InvalidStateError triggers, along with overlapping
  getUserMedia calls and the running playback AudioContext holding
  the audio session. Now one shared in-flight mic request serves
  start/accept/Enable (no overlaps), the sound context is suspended
  before asking and resumed after, constraints fall back in steps
  (full processing → echoCancellation only → plain {audio:true})
  retrying on InvalidStateError too with a short settle delay, and
  the Enable-microphone stream is kept up to 90 seconds and handed
  to Call again instead of stop-and-reacquire. If every fallback
  still fails, the screen now says "Microphone could not start"
  with the InvalidStateError steps (close other mic apps, reload
  the tab, check aA → Website Settings → Microphone). Permission
  denial still stops immediately with the r26 steps. Call
  signalling/TURN/flow unchanged. Needs Noor's phone retest.

- **r27 — offer sound unlocks itself:** WebAudio now unlocks
  silently on ANY first interaction (pointerdown/touchend/click/
  keydown anywhere, capture phase — login tap, GO LIVE, any button,
  typing), so in normal use sound is already on long before an offer
  arrives and the offer beeps immediately with no button. The
  "Tap to enable sound" pill only appears in a fresh session where
  the user has not interacted at all yet (iOS cannot play sound
  before the first interaction); tapping anywhere — not just the
  pill — then unlocks and starts beeping for the pending offer at
  once (one beep per tap, despite pointerdown+touchend+click all
  firing). The context is kept alive: a statechange listener marks
  it unlocked once running and tries to resume it if iOS
  suspends/interrupts it while visible with a sound pending, and
  returning to the app (visibilitychange) resumes it if it was
  unlocked before. Alert sound on/off, alert volume and Alert-shift
  pause gating are unchanged; the silent switch can still mute
  WebAudio on some iOS versions despite the playback audio session.
  Offline + Alert shift + app open beeps the same way (offers are
  reachable while the shift is on and not paused, no GO LIVE needed;
  turning the shift on is itself an unlocking tap). App closed:
  the service worker shows push notifications with `silent:false`,
  vibration pattern, per-request tag + `renotify`, and
  `requireInteraction` (Android/desktop; ignored by iOS), and the
  Supabase push sender sends `urgency:"high"` with
  `sound:"default"` in the payload. Honest iOS limit: closed-app
  sound is Apple's default notification sound only — the custom
  repeating beep needs the app open, and a custom closed-app sound
  needs a native app. Push sound/vibration still need notifications
  allowed and the silent switch off.

- **r26 — microphone errors in plain words + Enable microphone:**
  call mic failures now say which problem it is instead of one generic
  "Microphone unavailable": permission denied (NotAllowedError) with
  the exact iOS reset steps (Safari aA → Website Settings → Microphone
  → Allow; Settings → Safari → Microphone), microphone busy
  (NotReadableError/AbortError — end any other call, including with
  Aisha/Muse, then retry), or no microphone found
  (NotFoundError/OverconstrainedError, with a plain-audio retry). The
  call-failed screen gains a full-width **Enable microphone** button
  whose tap calls getUserMedia directly (nothing awaited first, so
  iOS shows the Allow prompt when permission was not denied before),
  stops the test stream at once, and confirms "Microphone is on — tap
  Call again". The old misleading "open in Safari" standalone branch
  is removed. Call signalling/flow unchanged.

- **r25 — offer location on the map:** when an
  incoming offer alert shows, the Offers panel is open, or an offer
  card is tapped/selected (Map button closes the panel to reveal the
  map), the map shows the requester with a red pulse ring (lime car
  background unchanged), a dashed line from my location to them, and
  a "~x.x km" distance label at the midpoint, fitted to both points
  with padding for the open sheet. Multiple offers show the line for
  the selected/top offer only. Decline/ignore removes that offer's
  marker and line (it stays in the Offers list, marked Declined).
  Privacy: pre-accept the marker/line use only the approximate area
  from `open_requests_approx`, re-rounded client-side to the ~500 m
  grid, so exact location is never plotted before accept; after
  accept the preview clears and the existing exact marker + road
  route take over. The requester's ordinary live pin is suppressed
  while the preview shows, so there are never two cars for them.

- **r24 — bug-fix pass (not published):** strict photo-data validation
  and escaped image sources; Terms gate can no longer be bypassed by
  closing Terms, an incoming offer/call, or missing terms_version, and
  auto-live/offer polling wait for acceptance; logout stops timers and
  live state first, runs authenticated cleanup (presence off, alert
  shift off, call signals, exact-location clear) before sign-out, then
  resets per-user state, with local-scope sign-out fallback; pending
  registration data is bound to its email and cleared after use/logout;
  profile load errors no longer create a phantom profile; stale GPS
  (over 2 minutes) cannot go live, request help, or start/refresh an
  alert shift; accepted matches no longer expire at 30 minutes while
  open requests still do; blocking a matched driver ends the match;
  close fallbacks never overwrite a terminal status; presence/live
  updates are serialized with generation guards and retry; external
  directions use the other driver's current position only. Medium
  fixes cover poll error/in-flight handling, incoming-sheet Escape,
  call/recording double-tap guards, missing profile/vehicle/hidden
  retries, idempotent app entry, offline-safe refresh, safe storage,
  volume 0, strict offer amounts (max $1000), update-offer role/status
  guards, pending-close mutex, trailing chat Seen marks, chat scroll
  and draft rules, rating double-submit, history sequencing, alert
  shift generation/in-flight guards, profile vehicle load before save,
  async user checks, registration help-type requirement, help-flow
  reset, escaped rating/helps/driver ids, same-origin service-worker
  notification URLs, input maxlengths, share-trip in-flight/token
  retention, route-timer reset, and voice-toggle preservation.
  Browser fixes: map tiles invalidate on scroll/resize/visibility,
  extra bottom scroll room so content below the map is reachable, a
  loading splash instead of a login-form flash, Forgot password via
  Supabase reset email with a generic message, a dismissible
  location-off toast remembered for the session, browser Back closing
  the top sheet, a loading skeleton in the sidebar, a Private profile
  section for email/plate, Escape closing only the top stacked sheet,
  and history showing "Offer" instead of "agreed offer" on cancelled
  requests. Offline Help still requires going live first.
