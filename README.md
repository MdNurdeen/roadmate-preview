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
