// RoadMate helper-nudges Edge Function (Dec 2026).
//
// Called every 3 hours by a pg_cron schedule (supabase-v6-helper-nudges.sql).
//   POST { action: "tick" }  -> storm check + Monday weekly summary, sends pushes
//   POST { action: "dry" }   -> same checks, sends nothing, returns what it would do
// Every call must carry the x-nudge-secret header matching push_config.nudge_secret.
// Deploy with JWT verification OFF (the schedule has no user token).
//
// Storm: Open-Meteo forecast for Halifax, next 18 hours. A storm is 3 cm+
// of snow, heavy snow, or any freezing rain/drizzle. One alert per storm
// (not more than once every 20 hours), to helpers in good standing.
// Weekly: Monday 9 to noon Halifax time, once, to each helper who finished
// at least one job in the last 7 days.
// Privacy: pushes carry counts and the forecast only. Logs carry counts only.

import { createClient } from "jsr:@supabase/supabase-js@2";
// @ts-ignore - npm specifier, resolved by the Edge Functions runtime
import webpush from "npm:web-push@3.6.7";

const TZ = "America/Halifax";
const APP = "https://mdnurdeen.github.io/roadmate/";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}
function errMsg(e: unknown) { return e instanceof Error ? e.message : String((e as { message?: unknown })?.message ?? e); }
function log(stage: string, f: Record<string, unknown> = {}) { console.log(JSON.stringify({ fn: "helper-nudges", stage, ...f })); }

function admin() {
  return createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
}
type DB = ReturnType<typeof admin>;

async function cfg(db: DB, key: string) {
  const { data } = await db.from("push_config").select("value").eq("key", key).maybeSingle();
  return (data?.value as string | undefined) ?? null;
}
async function setCfg(db: DB, key: string, value: string) {
  await db.from("push_config").upsert({ key, value }, { onConflict: "key" });
}

async function setupWebPush(db: DB) {
  const pub = Deno.env.get("VAPID_PUBLIC_KEY") || await cfg(db, "vapid_public_key");
  const priv = Deno.env.get("VAPID_PRIVATE_KEY") || await cfg(db, "vapid_private_key");
  if (!pub || !priv) throw new Error("no VAPID keys yet");
  webpush.setVapidDetails(Deno.env.get("VAPID_SUBJECT") || "mailto:dollardesi9@gmail.com", pub, priv);
}

async function sendTo(db: DB, driverId: string, title: string, body: string, url: string, tag: string) {
  const { data: subs, error } = await db.from("push_subscriptions").select("endpoint,p256dh,auth").eq("driver_id", driverId);
  if (error || !subs) return 0;
  const payload = {
    title, body, url, kind: "nudge", web_push: 8030, mutable: false,
    notification: { title, body, navigate: APP + url.replace(/^\.\//, ""), silent: false, tag, mutable: false, data: { url, kind: "nudge" } },
  };
  let sent = 0;
  for (const s of subs) {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        JSON.stringify(payload), { TTL: 6 * 3600, urgency: "normal" });
      sent++;
    } catch (e) {
      const status = (e as { statusCode?: number })?.statusCode;
      if (status === 404 || status === 410) {
        try { await db.from("push_subscriptions").delete().eq("endpoint", s.endpoint); } catch (_) { /* keep going */ }
      }
    }
  }
  return sent;
}

async function helpers(db: DB) {
  const { data } = await db.from("profiles").select("id,account_status").eq("is_helper", true);
  return (data || []).filter((p) => !["paused", "banned"].includes(p.account_status || "active")).map((p) => p.id as string);
}

// ---------- storm ----------
const FREEZING = new Set([56, 57, 66, 67]);
const HEAVY_SNOW = new Set([75, 86]);
function hourLabel(iso: string) {
  const h = Number(iso.slice(11, 13));
  return h === 0 ? "midnight" : h === 12 ? "noon" : h < 12 ? `${h} AM` : `${h - 12} PM`;
}
async function forecast() {
  const u = "https://api.open-meteo.com/v1/forecast?latitude=44.65&longitude=-63.58" +
    "&hourly=snowfall,weather_code,temperature_2m&forecast_hours=18&timezone=" + encodeURIComponent(TZ);
  const r = await fetch(u);
  if (!r.ok) throw new Error("forecast " + r.status);
  const j = await r.json();
  const h = j.hourly as { time: string[]; snowfall: number[]; weather_code: number[] };
  const snow = h.snowfall.reduce((a, b) => a + (b || 0), 0);
  const freezing = h.weather_code.some((c) => FREEZING.has(c));
  const heavy = h.weather_code.some((c) => HEAVY_SNOW.has(c));
  const startIdx = h.time.findIndex((_, i) => (h.snowfall[i] || 0) >= 0.3 || FREEZING.has(h.weather_code[i]) || HEAVY_SNOW.has(h.weather_code[i]));
  const storm = snow >= 3 || freezing || heavy;
  return { storm, snowCm: Math.round(snow), freezing, start: startIdx >= 0 ? hourLabel(h.time[startIdx]) : null };
}
function stormText(f: { snowCm: number; freezing: boolean; start: string | null }) {
  const what = f.freezing && f.snowCm >= 3 ? `Snow and freezing rain (about ${f.snowCm} cm)`
    : f.freezing ? "Freezing rain" : `Snow, about ${f.snowCm} cm,`;
  const when = f.start ? ` from ${f.start}` : " in the next few hours";
  return {
    title: "Storm on the way in Halifax",
    body: `${what}${when}. Requests usually jump in storms. Tap to go available.`,
  };
}

// ---------- weekly ----------
function halifaxNow() {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", weekday: "short", hour12: false })
    .formatToParts(new Date()).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) % 24, weekday: p.weekday };
}
async function weeklyFor(db: DB, id: string) {
  const since = new Date(Date.now() - 7 * 86400000).toISOString();
  const { data } = await db.from("help_requests").select("offer_amount").eq("helper_id", id).eq("status", "resolved").gte("closed_at", since);
  const rows = data || [];
  const earned = rows.reduce((a, r) => a + Math.max(0, Number(r.offer_amount) || 0), 0);
  return { helps: rows.length, earned };
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  const db = admin();
  const secret = await cfg(db, "nudge_secret");
  if (!secret || req.headers.get("x-nudge-secret") !== secret) return json({ error: "not allowed" }, 401);
  let action = "tick";
  try { action = (await req.json())?.action || "tick"; } catch (_) { /* default */ }
  const dry = action === "dry";
  const out: Record<string, unknown> = { action };

  // storm
  try {
    const f = await forecast();
    out.forecast = f;
    const last = await cfg(db, "storm_last");
    const recent = last && Date.now() - new Date(last).getTime() < 20 * 3600000;
    if (f.storm && !recent) {
      const ids = await helpers(db);
      out.stormHelpers = ids.length;
      if (!dry) {
        await setupWebPush(db);
        const t = stormText(f);
        let sent = 0;
        for (const id of ids) sent += await sendTo(db, id, t.title, t.body, "./?storm=1", "roadmate-storm");
        await setCfg(db, "storm_last", new Date().toISOString());
        out.stormSent = sent;
      } else out.stormWouldSend = stormText(f);
    } else out.storm = f.storm ? "already alerted" : "no storm";
  } catch (e) { out.stormError = errMsg(e); }

  // weekly, Monday morning
  try {
    const n = halifaxNow();
    const due = n.weekday === "Mon" && n.hour >= 9 && n.hour < 12 && (await cfg(db, "weekly_last")) !== n.date;
    out.weekly = due ? "due" : "not now";
    if (due || dry) {
      const ids = await helpers(db);
      let sent = 0, eligible = 0;
      if (!dry) await setupWebPush(db);
      for (const id of ids) {
        const w = await weeklyFor(db, id);
        if (!w.helps) continue;
        eligible++;
        if (dry || !due) continue;
        const money = w.earned ? `, $${Math.round(w.earned)} agreed` : "";
        sent += await sendTo(db, id, "Your week on RoadMate",
          `You helped ${w.helps} ${w.helps === 1 ? "person" : "people"} this week${money}. Thank you for being there.`, "./?week=1", "roadmate-weekly");
      }
      out.weeklyEligible = eligible;
      if (due && !dry) { await setCfg(db, "weekly_last", n.date); out.weeklySent = sent; }
    }
  } catch (e) { out.weeklyError = errMsg(e); }

  log("done", { action, storm: out.storm ?? null, stormSent: out.stormSent ?? 0, weeklySent: out.weeklySent ?? 0 });
  return json(out);
});
