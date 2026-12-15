/* RoadMate — new app (built from scratch, Dec 2026).
   Stage 1: look, sign-in, home, two-tap Get help, live timeline.
   Stage 2: the helper side. Stage 3: chat, calls, safety, ratings, reports.
   Reuses the existing Supabase backend (tables + RPCs) unchanged. */
"use strict";
(function(){

const APP_VERSION="3.12-p";
const TERMS_VERSION="v2-2026-12-13";
const SB_URL="https://wyljntcvemegfogokwbi.supabase.co";
const SB_KEY="sb_publishable_BCrY1y03auKd904Gxz9KdA_S2xg8pc4";
/* exact version + Subresource Integrity: a changed file from a CDN is refused */
const SUPABASE_SRI="sha384-52qrr4g2otI6DO3GY9aVkrMvpcIQmZsUFXzMF3SqV/x7cWDxfdXmNBaNj1lio1MV";
const SUPABASE_CDNS=["https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/dist/umd/supabase.js",
  "https://unpkg.com/@supabase/supabase-js@2.120.0/dist/umd/supabase.js"];
const IS_PREVIEW=location.pathname.includes("/roadmate-preview/");
const AUTH_KEY=IS_PREVIEW?"rm2-preview-auth":"rm2-auth";
const HALIFAX=[-63.5752,44.6488];
/* launch area: Halifax, Dartmouth, Bedford, Sackville and nearby */
const LAUNCH_AREA={minLat:44.38,maxLat:44.95,minLng:-64.05,maxLng:-63.15};

/* help types: id, the help_type string saved in the database, icon, suggested price */
const HELP_TYPES=[
  {id:"battery",db:"Battery boost",ic:"battery",price:20},
  {id:"tire",db:"Flat tire",ic:"tire",price:30},
  {id:"fuel",db:"Out of fuel",ic:"fuel",price:15,extra:"plusFuel"},
  {id:"lockout",db:"Locked out",ic:"key",price:20},
  {id:"tow",db:"Tow / stuck",ic:"tow",price:40},
  {id:"other",db:"Other",ic:"dots",price:null}];
/* older requests used other names: show them with the closest icon */
const LEGACY_TYPES={"Jump start":"battery","Booster cables":"battery","Booster pack":"battery",
  "Need a tow":"tow","Tow strap":"tow","Fuel":"fuel","General help":"other","Translation help":"other"};

/* ---------- tiny helpers ---------- */
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const S=(window.STRINGS&&window.STRINGS.en)||{};
function t(key,vars){let s=S[key];if(s==null)return key;
  if(vars)s=String(s).replace(/\{(\w+)\}/g,(m,k)=>vars[k]!=null?vars[k]:m);return s;}
function esc(s){return String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function lsGet(k,d){try{const v=localStorage.getItem("rm2:"+k);return v==null?d:v;}catch(e){return d;}}
function lsSet(k,v){try{localStorage.setItem("rm2:"+k,v);}catch(e){}}
function money(n){n=Number(n)||0;return n<=0?t("free"):"$"+(Number.isInteger(n)?n:n.toFixed(2));}
function sleep(ms){return new Promise(r=>setTimeout(r,ms));}
function withTimeout(p,ms){return Promise.race([p,new Promise((_,rej)=>setTimeout(()=>rej(new Error("timeout")),ms))]);}
function ago(ts){const s=Math.max(0,Math.round((Date.now()-new Date(ts).getTime())/1000));
  if(s<10)return t("justNow");if(s<60)return t("secsAgo",{n:s});
  const m=Math.round(s/60);if(m<60)return m===1?t("minAgo"):t("minsAgo",{n:m});
  const h=Math.round(m/60);if(h<24)return h===1?t("hourAgo"):t("hoursAgo",{n:h});
  const d=Math.round(h/24);if(d<14)return d===1?t("dayAgo"):t("daysAgo",{n:d});
  return new Date(ts).toLocaleDateString([],{month:"short",day:"numeric"});}
function distKm(a,b){const R=6371,r=x=>x*Math.PI/180;
  const dLat=r(b[1]-a[1]),dLng=r(b[0]-a[0]);
  const h=Math.sin(dLat/2)**2+Math.cos(r(a[1]))*Math.cos(r(b[1]))*Math.sin(dLng/2)**2;
  return 2*R*Math.asin(Math.sqrt(h));}
function validLL(lat,lng){lat=Number(lat);lng=Number(lng);
  return isFinite(lat)&&isFinite(lng)&&Math.abs(lat)<=90&&Math.abs(lng)<=180&&!(lat===0&&lng===0);}
function typeFor(dbName){const h=HELP_TYPES.find(x=>x.db===dbName);if(h)return h;
  const id=LEGACY_TYPES[dbName]||"other";return {...HELP_TYPES.find(x=>x.id===id),db:dbName};}

/* ---------- icons (simple line icons) ---------- */
const P='fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"';
const IC={
  mark:`<svg viewBox="0 0 24 24"><path d="M12 4.6 20 18.4H4z" fill="none" stroke="#14100a" stroke-width="2.6" stroke-linejoin="round"/><path d="M12 10v3.4" stroke="#14100a" stroke-width="2.4" stroke-linecap="round"/><circle cx="12" cy="15.9" r="1.25" fill="#14100a"/></svg>`,
  hazard:`<svg viewBox="0 0 24 24"><path d="M12 4.6 20 18.4H4z" ${P} stroke-width="2.3"/></svg>`,
  battery:`<svg viewBox="0 0 24 24" ${P}><rect x="3" y="7" width="18" height="12" rx="2.5"/><path d="M7 7V5h3v2M14 7V5h3v2M7 13h3M15.5 11.5v3M14 13h3"/></svg>`,
  tire:`<svg viewBox="0 0 24 24" ${P}><circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3.2"/><path d="M12 3.5v5.3M12 15.2v5.3M3.5 12h5.3M15.2 12h5.3"/></svg>`,
  fuel:`<svg viewBox="0 0 24 24" ${P}><path d="M4 20V5.5A1.5 1.5 0 0 1 5.5 4h7A1.5 1.5 0 0 1 14 5.5V20M3 20h12M6.5 8h5"/><path d="M14 10h2a2 2 0 0 1 2 2v4.5a1.5 1.5 0 0 0 3 0V9l-3-3"/></svg>`,
  key:`<svg viewBox="0 0 24 24" ${P}><circle cx="8" cy="15" r="4.5"/><path d="m11.3 11.7 8.2-8.2M16.5 6.5l2.5 2.5M14 9l2 2"/></svg>`,
  tow:`<svg viewBox="0 0 24 24" ${P}><path d="M2.5 16.5V12l2.5-4.5h7L15 12h4.5a2 2 0 0 1 2 2v2.5h-2"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/><path d="M9 17h6M5 12h10"/></svg>`,
  dots:`<svg viewBox="0 0 24 24" ${P}><circle cx="12" cy="12" r="8.5"/><path d="M8.2 12h.01M12 12h.01M15.8 12h.01" stroke-width="3"/></svg>`,
  pin:`<svg viewBox="0 0 24 24" ${P}><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.6"/></svg>`,
  locate:`<svg viewBox="0 0 24 24" ${P}><circle cx="12" cy="12" r="3.5"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3"/><circle cx="12" cy="12" r="7"/></svg>`,
  back:`<svg viewBox="0 0 24 24" ${P}><path d="M15 5l-7 7 7 7"/></svg>`,
  chevR:`<svg viewBox="0 0 24 24" ${P}><path d="M9 5l7 7-7 7"/></svg>`,
  x:`<svg viewBox="0 0 24 24" ${P}><path d="M6 6l12 12M18 6 6 18"/></svg>`,
  search:`<svg viewBox="0 0 24 24" ${P}><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/></svg>`,
  snow:`<svg viewBox="0 0 24 24" ${P}><path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9M9.5 4.5 12 6.5l2.5-2M9.5 19.5l2.5-2 2.5 2"/></svg>`,
  help:`<svg viewBox="0 0 24 24" ${P}><circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.4a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2.1-2.4 3.4M12 16.6h.01"/></svg>`,
  camera:`<svg viewBox="0 0 24 24" ${P}><path d="M4 8.5A1.5 1.5 0 0 1 5.5 7h2l1.5-2h6l1.5 2h2A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5z"/><circle cx="12" cy="12.5" r="3.5"/></svg>`,
  clock:`<svg viewBox="0 0 24 24" ${P}><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>`,
  handshake:`<svg viewBox="0 0 24 24" ${P}><path d="m11 17 2 2a1.4 1.4 0 0 0 2-2"/><path d="m14 14 2.5 2.5a1.4 1.4 0 0 0 2-2l-3.9-3.9a2 2 0 0 0-2.8 0l-.9.9a1.4 1.4 0 0 1-2-2l2.8-2.8a3.6 3.6 0 0 1 4.6-.4l.4.3a3 3 0 0 0 1.8.6H21"/><path d="M21 14.5V6M3 6v8.5l5.5 5.5a1.4 1.4 0 0 0 2-2M3 7h6"/></svg>`,
  info:`<svg viewBox="0 0 24 24" ${P}><circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 8h.01"/></svg>`,
  bell:`<svg viewBox="0 0 24 24" ${P}><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0"/></svg>`,
  user:`<svg viewBox="0 0 24 24" ${P}><circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0"/></svg>`,
  download:`<svg viewBox="0 0 24 24" ${P}><path d="M12 4v11M7 10.5l5 5 5-5M5 20h14"/></svg>`,
  doc:`<svg viewBox="0 0 24 24" ${P}><path d="M14 3.5H7A1.5 1.5 0 0 0 5.5 5v14A1.5 1.5 0 0 0 7 20.5h10a1.5 1.5 0 0 0 1.5-1.5V8z"/><path d="M14 3.5V8h4.5M9 13h6M9 16.5h4"/></svg>`,
  lock:`<svg viewBox="0 0 24 24" ${P}><rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8.5 10.5V7.5a3.5 3.5 0 0 1 7 0v3"/></svg>`,
  check:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>`,
  car:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 16.5V12l2-5h12l2 5v4.5M4 16.5h16M4 16.5V19M20 16.5V19M7.5 13h.01M16.5 13h.01" /></svg>`,
  star:`<svg viewBox="0 0 24 24" fill="currentColor"><path d="m12 3.6 2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.6 9.7l5.8-.8z"/></svg>`,
  map:`<svg viewBox="0 0 24 24" ${P}><path d="M9 4.5 3.5 6.5v13L9 17.5l6 2 5.5-2v-13L15 6.5z"/><path d="M9 4.5v13M15 6.5v13"/></svg>`,
  chat:`<svg viewBox="0 0 24 24" ${P}><path d="M20 12a7.5 7.5 0 0 1-11 6.6L4 20l1.4-4.6A7.5 7.5 0 1 1 20 12z"/></svg>`,
  phone:`<svg viewBox="0 0 24 24" ${P}><path d="M5 4h3.5l1.5 4-2.2 1.4a11 11 0 0 0 5 5L14.2 12l4 1.5V17a2 2 0 0 1-2 2A13 13 0 0 1 3 6a2 2 0 0 1 2-2z"/></svg>`,
  phoneDown:`<svg viewBox="0 0 24 24" ${P}><path d="M3.5 14.5c4.5-4.6 12.5-4.6 17 0l-2.3 2.3-3-1.3v-2.4a9 9 0 0 0-6.4 0v2.4l-3 1.3z"/></svg>`,
  shield:`<svg viewBox="0 0 24 24" ${P}><path d="M12 3.5 19 6v5.5c0 4.4-3 7.8-7 9-4-1.2-7-4.6-7-9V6z"/><path d="M12 8.5v4M12 15.5h.01"/></svg>`,
  flag:`<svg viewBox="0 0 24 24" ${P}><path d="M5.5 21V4.5M5.5 5h11l-2 4 2 4h-11"/></svg>`,
  ban:`<svg viewBox="0 0 24 24" ${P}><circle cx="12" cy="12" r="8.5"/><path d="m6 6 12 12"/></svg>`,
  mic:`<svg viewBox="0 0 24 24" ${P}><rect x="9" y="3.5" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v2.5"/></svg>`,
  share:`<svg viewBox="0 0 24 24" ${P}><path d="M12 15V4M7.5 8.5 12 4l4.5 4.5M5 13v6a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19v-6"/></svg>`,
  sendic:`<svg viewBox="0 0 24 24" ${P}><path d="M4.5 12 20 4.5 13.5 20l-2-6.5z"/></svg>`,
  google:`<svg viewBox="0 0 24 24"><path fill="#4285F4" d="M22.6 12.2c0-.7-.1-1.4-.2-2.1H12v4h6a5.1 5.1 0 0 1-2.2 3.3v2.7h3.6c2-1.9 3.2-4.7 3.2-7.9z"/><path fill="#34A853" d="M12 23c3 0 5.5-1 7.4-2.7l-3.6-2.8c-1 .7-2.3 1.1-3.8 1.1-2.9 0-5.4-2-6.3-4.7H2v2.9A11 11 0 0 0 12 23z"/><path fill="#FBBC05" d="M5.7 13.9a6.6 6.6 0 0 1 0-4.2V6.8H2a11 11 0 0 0 0 9.9z"/><path fill="#EA4335" d="M12 5.4c1.6 0 3.1.6 4.3 1.7l3.2-3.2A11 11 0 0 0 2 6.8l3.7 2.9C6.6 7.4 9.1 5.4 12 5.4z"/></svg>`};
/* Live screens redraw every few seconds. Swapping a button out from under a finger loses the tap,
   so these areas only change when their content actually changes. */
const STEADY=["act-actions","act-donebtn","act-done","act-helper","act-hero","act-contact","job-actions","job-donebox","job-timeline","job-person","job-gear","job-hero","job-info","job-contact"];
function steadyHtml(){const d=Object.getOwnPropertyDescriptor(Element.prototype,"innerHTML");
  STEADY.forEach(id=>{const el=document.getElementById(id);if(!el||el.__steady)return;el.__steady=1;
    Object.defineProperty(el,"innerHTML",{configurable:true,get(){return d.get.call(this);},
      set(v){v=String(v??"");if(this.__h===v)return;this.__h=v;d.set.call(this,v);}});});}
function paintIcons(root){(root||document).querySelectorAll("[data-ic]").forEach(el=>{
  if(!el.dataset.icDone){el.insertAdjacentHTML("afterbegin",IC[el.dataset.ic]||"");el.dataset.icDone="1";}});}
function paintText(root){(root||document).querySelectorAll("[data-t]").forEach(el=>{el.textContent=t(el.dataset.t);});}
function legalLinks(s){return esc(s).replace("{terms}",`<a href="terms.html" target="_blank" rel="noopener">${esc(t("terms"))}</a>`)
  .replace("{privacy}",`<a href="privacy.html" target="_blank" rel="noopener">${esc(t("privacy"))}</a>`);}

/* ---------- state ---------- */
let sb=null,user=null,profile=null;
let myPos=null,myPosAt=0,myAcc=null,watchId=null,geoDenied=false;
let map=null,mapReady=false,mapFallback=false,markers={me:null,pin:null,helper:null},areaMarkers=[];
let view="home",selType=null,pinPos=null,pinMoved=false;
let active=null,helperProfile=null,helperVehicle=null,helperPos=null,helperPosAt=0,routeInfo=null,routeAt=0;
let timers={},helperCount=null,historyCount=null,sendBusy=false;

/* ---------- toast / sheets / confirm ---------- */
let toastTimer=null;
function toast(msg,kind){const el=$("#toast");el.textContent=msg;el.classList.toggle("err",kind==="err");
  el.classList.add("on");clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove("on"),3800);}
let openSheet=null,pageFrom={},goingBack=false;
/* Back button (Android, computer): one guard entry in the history while a panel or a step is open.
   Pressing Back steps back inside the app instead of leaving it. */
let histGuard=false,histIgnore=false,histT=null;
function appIsDeep(){return !!openSheet||view==="type"||view==="details"||view==="offer";}
function syncHistory(){clearTimeout(histT);histT=setTimeout(()=>{const deep=appIsDeep();
  if(deep&&!histGuard){try{history.pushState({rm:1},"");histGuard=true;}catch(e){}}
  else if(!deep&&histGuard){histGuard=false;histIgnore=true;try{history.back();}catch(e){histIgnore=false;}}},0);}
function appBack(){if(openSheet){
    if(openSheet==="sh-call"){if(call)minimizeCall();return;}
    if(openSheet==="sh-incoming"){const n=$("#inc-later");if(n){n.click();return;}}
    const el=$("#"+openSheet),btn=el&&[...el.querySelectorAll("[data-page-back],[data-menu-back],[data-help-back],[data-close]")].find(b=>b.offsetParent);
    if(btn){btn.click();return;}if(confirmResolve){settleConfirm(false);return;}hideSheet();return;}
  const vb=$("#v-"+view)&&[...$("#v-"+view).querySelectorAll("[data-back]")].find(b=>b.offsetParent);if(vb)vb.click();}
window.addEventListener("popstate",()=>{if(histIgnore){histIgnore=false;return;}histGuard=false;appBack();syncHistory();});
function showSheet(id){if(!goingBack&&openSheet!==id){const cur=openSheet&&$("#"+openSheet);
    if(!cur)pageFrom[id]=null;                                  /* opened from the map */
    else if(cur.classList.contains("page"))pageFrom[id]=openSheet;  /* opened from a page */
    else if(!(id in pageFrom))pageFrom[id]=pageFrom[openSheet]||null;} /* from a small card (like a confirm): keep where it was opened from */
  if(openSheet&&openSheet!==id)hideSheet(true);
  openSheet=id;$("#scrim").classList.add("on");$("#"+id).classList.add("on");renderCallPill();syncChrome();}
function hideSheet(keepScrim){if(!openSheet)return;if(openSheet==="sh-incoming"){clearReqArea();stopAlert();document.body.classList.remove("inc-open");if(view!=="offer")clearLink();}$("#"+openSheet).classList.remove("on");openSheet=null;if(incRoute){incRoute=null;drawRoute();}
  if(!keepScrim)$("#scrim").classList.remove("on");renderCallPill();if(!keepScrim)syncChrome();}
let confirmResolve=null;
function ask(title,text,yes,no){return new Promise(res=>{confirmResolve=res;
  $("#confirm-title").textContent=title;$("#confirm-text").textContent=text||"";
  $("#confirm-yes").textContent=yes||t("yes");$("#confirm-no").textContent=no||t("no");showSheet("sh-confirm");});}
function settleConfirm(v){if(confirmResolve){const r=confirmResolve;confirmResolve=null;hideSheet();r(v);}}

/* ---------- theme ---------- */
function themePref(){return lsGet("theme","light");}
function isLight(){const p=themePref();return p==="light"||(p==="system"&&matchMedia("(prefers-color-scheme: light)").matches);}
function applyTheme(){const light=isLight();document.documentElement.classList.toggle("light",light);
  document.querySelector('meta[name="theme-color"]').content=light?"#eef0f4":"#070b12";
  $$("#theme-seg button").forEach(b=>b.classList.toggle("on",b.dataset.theme===themePref()));
  if(map)setMapStyle();syncChrome();}
matchMedia("(prefers-color-scheme: light)").addEventListener("change",()=>{if(themePref()==="system")applyTheme();});
/* iOS 26.1+ home screen apps: iOS paints a band behind the clock and a gap at the bottom that the page can't draw into.
   Give them the colour of whatever fills the screen: the page colour on full pages, the card colour on the map. */
function syncChrome(){syncHistory();const d=document.documentElement;
  const pg=document.body.classList.contains("page-view")||(openSheet&&$("#"+openSheet)&&$("#"+openSheet).classList.contains("page"));
  const onApp=!$("#topbar").classList.contains("hidden");
  const c=getComputedStyle(d).getPropertyValue("--bg").trim()||(isLight()?"#eef0f4":"#070b12");
  d.style.backgroundColor=c;
  const m=document.querySelector('meta[name="theme-color"]');if(m&&m.content!==c)m.content=c;}

/* ---------- sound ---------- */
let audioCtx=null;
/* iPhone Safari keeps audio muted until a tap starts it, so start (unlock) it on the first touch */
function unlockAudio(){try{audioCtx=audioCtx||new (window.AudioContext||window.webkitAudioContext)();
  if(audioCtx.state==="suspended")audioCtx.resume();
  const b=audioCtx.createBuffer(1,1,22050),src=audioCtx.createBufferSource();src.buffer=b;src.connect(audioCtx.destination);src.start(0);}catch(e){}}
["pointerdown","touchend","keydown"].forEach(ev=>document.addEventListener(ev,unlockAudio,{passive:true}));
function chime(){if(lsGet("sounds","1")!=="1")return;
  try{audioCtx=audioCtx||new (window.AudioContext||window.webkitAudioContext)();if(audioCtx.state==="suspended")audioCtx.resume();
    const now=audioCtx.currentTime;[[880,0],[1175,.16]].forEach(([f,d])=>{
      const o=audioCtx.createOscillator(),g=audioCtx.createGain();o.type="sine";o.frequency.value=f;
      g.gain.setValueAtTime(0.0001,now+d);g.gain.exponentialRampToValueAtTime(0.25,now+d+.02);
      g.gain.exponentialRampToValueAtTime(0.0001,now+d+.5);o.connect(g).connect(audioCtx.destination);o.start(now+d);o.stop(now+d+.55);});
  }catch(e){}
  try{navigator.vibrate&&navigator.vibrate([120,80,120]);}catch(e){}}

/* ---------- Supabase ---------- */
function loadScript(src,integrity,ms){return new Promise((res,rej)=>{const s=document.createElement("script");
  const to=setTimeout(()=>{s.remove();rej(new Error("timeout"));},ms||10000);
  if(integrity){s.integrity=integrity;s.crossOrigin="anonymous";}
  s.src=src;s.async=true;s.onload=()=>{clearTimeout(to);res();};s.onerror=()=>{clearTimeout(to);s.remove();rej(new Error("load"));};
  document.head.appendChild(s);});}
async function ensureSupabase(){if(sb)return sb;
  for(const src of SUPABASE_CDNS){if(window.supabase&&window.supabase.createClient)break;
    try{await loadScript(src,SUPABASE_SRI,10000);}catch(e){}}
  if(!window.supabase||!window.supabase.createClient)throw new Error("Supabase failed to load");
  sb=window.supabase.createClient(SB_URL,SB_KEY,{auth:{storageKey:AUTH_KEY,persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
  return sb;}
function redirectUrl(){return location.origin+location.pathname;}

/* ---------- screens ---------- */
function showScreen(id){["s-auth","s-onboard","s-reset","s-trip"].forEach(s=>$("#"+s).classList.toggle("hidden",s!==id));
  const inApp=!id;["#topbar","#panel","#btn-locate"].forEach(s=>$(s).classList.toggle("hidden",!inApp));
  if(inApp&&map)setTimeout(()=>map.resize(),50);}
function bootDone(){const b=$("#boot");b.classList.add("out");setTimeout(()=>b.remove(),300);}
function setStatus(sel,msg,kind){const el=$(sel);el.textContent=msg||"";el.className="status"+(kind?" "+kind:"");el.classList.toggle("hidden",!msg);}

/* ---------- auth ---------- */
let authMode="link";
function renderAuthMode(){$$("#auth-mode button").forEach(b=>b.classList.toggle("on",b.dataset.mode===authMode));
  $("#auth-pass").classList.toggle("hidden",authMode==="link");
  $("#auth-pass").autocomplete=authMode==="signup"?"new-password":"current-password";
  $("#btn-forgot").classList.toggle("hidden",authMode!=="signin");
  $("#btn-auth").textContent=authMode==="link"?t("sendLink"):authMode==="signin"?t("signIn"):t("createAccount");
  setStatus("#auth-status","");}
function authError(e){const em=String((arguments[0]&&arguments[0].message)||arguments[0]||"");if(em.includes("MATE_NOT_APPROVED"))return t("mateNotApproved");const m=String((e&&e.message)||e||"");
  if(/invalid login|invalid credentials/i.test(m))return t("wrongLogin");
  if(/rate limit|too many/i.test(m))return "Too many tries. Please wait a minute and try again.";
  if(/timeout|fetch|network/i.test(m))return t("offline");
  return m||t("tryAgain");}
async function onAuthSubmit(e){e.preventDefault();
  const email=$("#auth-email").value.trim(),pass=$("#auth-pass").value;
  if(!/^\S+@\S+\.\S+$/.test(email)){setStatus("#auth-status",t("needEmail"),"err");return;}
  if(authMode!=="link"&&pass.length<8){setStatus("#auth-status",t("needPass"),"err");return;}
  const btn=$("#btn-auth"),label=btn.textContent;btn.disabled=true;btn.innerHTML='<span class="spin"></span>';
  try{await ensureSupabase();
    if(authMode==="link"){const {error}=await withTimeout(sb.auth.signInWithOtp({email,options:{emailRedirectTo:redirectUrl(),shouldCreateUser:true}}),15000);
      if(error)throw error;setStatus("#auth-status",t("linkSent"),"ok");}
    else if(authMode==="signin"){const {error}=await withTimeout(sb.auth.signInWithPassword({email,password:pass}),15000);
      if(error)throw error;}
    else{const {data,error}=await withTimeout(sb.auth.signUp({email,password:pass,options:{emailRedirectTo:redirectUrl()}}),15000);
      if(error)throw error;if(!data.session)setStatus("#auth-status",t("signupSent"),"ok");}
  }catch(err){setStatus("#auth-status",authError(err),"err");}
  finally{btn.disabled=false;btn.textContent=label;}}
async function onForgot(){const email=$("#auth-email").value.trim();
  if(!/^\S+@\S+\.\S+$/.test(email)){setStatus("#auth-status",t("needEmail"),"err");return;}
  try{await ensureSupabase();const {error}=await withTimeout(sb.auth.resetPasswordForEmail(email,{redirectTo:redirectUrl()}),15000);
    if(error)throw error;setStatus("#auth-status",t("resetSent"),"ok");}catch(e){setStatus("#auth-status",authError(e),"err");}}
async function onGoogle(){try{await ensureSupabase();
  const {error}=await sb.auth.signInWithOAuth({provider:"google",options:{redirectTo:redirectUrl(),queryParams:{prompt:"select_account"}}});if(error)throw error;}
  catch(e){setStatus("#auth-status",authError(e),"err");}}
let resetBusy=false;
async function onResetSave(){if(resetBusy)return;const p=$("#reset-pass").value;if(p.length<8){setStatus("#reset-status",t("needPass"),"err");return;}
  const b=$("#btn-reset");resetBusy=true;if(b)b.disabled=true;
  try{const {error}=await withTimeout(sb.auth.updateUser({password:p}),15000);
    if(error){setStatus("#reset-status",authError(error),"err");return;}
    toast(t("passwordSaved"));await afterSignIn();}
  catch(e){setStatus("#reset-status",authError(e),"err");}
  finally{resetBusy=false;if(b)b.disabled=false;}}
async function signOut(){hideSheet();stopMatch();if(helperState.on)await stopAvailable(false,true);else if(user&&isHelper())await stopNotifyShift();stopAll();job=null;try{await sb.auth.signOut();}catch(e){}
  user=null;profile=null;active=null;showScreen("s-auth");}

/* ---------- profile + onboarding ---------- */
async function loadProfile(){let {data,error}=await sb.rpc("my_profile");
  if(error&&isMissingFn(error))({data,error}=await sb.from("profiles").select("*").eq("id",user.id).maybeSingle());
  if(error)throw error;profile=(Array.isArray(data)?data[0]:data)||null;return profile;}
/* the public part of someone else's profile */
const PUB_COLS="id,first_name,photo_data,rating,helps_given,verified,gear";
function needsOnboarding(){return !profile||profile.terms_version!==TERMS_VERSION;}
function showOnboarding(){const meta=(user&&user.user_metadata)||{};
  $("#onb-name").value=(profile&&profile.first_name)||String(meta.given_name||meta.full_name||meta.name||"").split(" ")[0]||"";
  $("#onb-terms-txt").innerHTML=legalLinks(t("termsCheck"));setStatus("#onb-status","");showScreen("s-onboard");}
async function onOnboard(){const name=$("#onb-name").value.trim().split(/\s+/)[0]||"";
  if(!name){setStatus("#onb-status",t("needName"),"err");return;}
  if(!$("#onb-age").checked){setStatus("#onb-status",t("needAge"),"err");return;}
  if(!$("#onb-terms").checked){setStatus("#onb-status",t("needTerms"),"err");return;}
  const btn=$("#btn-onb");btn.disabled=true;
  try{
    if(!profile){
      /* first sign-in: create the profile row */
      let ins=await sb.from("profiles").insert({id:user.id,first_name:name.slice(0,40),platform:"Other",vehicle:"",help_offered:[]});
      if(ins.error)ins=await sb.from("profiles").insert({id:user.id,first_name:name.slice(0,40),platform:"Uber",vehicle:"",help_offered:["General help"]});
      if(ins.error)throw ins.error;await loadProfile();if(!profile)throw new Error("profile");}
    else if(profile.first_name!==name){const up=await sb.from("profiles").update({first_name:name.slice(0,40)}).eq("id",user.id);
      if(!up.error)profile={...profile,first_name:name.slice(0,40)};}
    const {data,error}=await sb.rpc("accept_terms",{p_version:TERMS_VERSION});if(error)throw error;
    const row=Array.isArray(data)?data[0]:data;profile.terms_version=(row&&row.terms_version)||TERMS_VERSION;
    lsSet("age18:"+user.id,"1");enterApp();
  }catch(e){setStatus("#onb-status",authError(e),"err");}
  finally{btn.disabled=false;}}

/* ---------- entering the app ---------- */
async function afterSignIn(){
  try{await loadProfile();}catch(e){showScreen("s-auth");setStatus("#auth-status",t("tryAgain"),"err");return;}
  if(needsOnboarding()){showOnboarding();return;}
  enterApp();}
function enterApp(){showScreen(null);setTimeout(syncChrome,0);renderUser();startLocation();ensureMap();
  restoreJob().then(hasJob=>{if(hasJob)return;restoreActive().then(()=>{if(!active)go("home");});});
  loadShift();
  refreshHelpers();clearInterval(timers.helpers);timers.helpers=setInterval(refreshHelpers,20000);
  loadHistoryCount();registerSW();
  loadStanding();loadMate();renderMenuExtras();setTimeout(checkPendingRating,2500);}
function stopAll(){Object.values(timers).forEach(x=>{clearInterval(x);clearTimeout(x);});timers={};
  if(watchId!=null){navigator.geolocation.clearWatch(watchId);watchId=null;}}
function avatarHtml(p){const n=(p&&p.first_name)||"";
  return p&&p.photo_data&&/^data:image\//.test(p.photo_data)?`<img src="${esc(p.photo_data)}" alt="">`:esc((n[0]||"").toUpperCase());}
function renderUser(){$("#btn-menu").innerHTML=avatarHtml(profile);$("#menu-avatar").innerHTML=avatarHtml(profile);
  $("#menu-name").innerHTML=esc((profile&&profile.first_name)||"")+vb(profile);$("#menu-email").textContent=(user&&user.email)||"";
  $("#mi-name").textContent=(profile&&profile.first_name)||"";renderHome();}

/* ---------- location ---------- */
function startLocation(){if(!navigator.geolocation){geoDenied=true;renderHome();return;}
  if(watchId!=null)return;
  watchId=navigator.geolocation.watchPosition(p=>{const first=!myPos;
      myPos=[p.coords.longitude,p.coords.latitude];myPosAt=Date.now();myAcc=p.coords.accuracy;geoDenied=false;
      drawMe();if(first){flyTo(myPos,14.5);refreshHelpers();}
      if(linkTo)drawLink(linkTo,first);
      if(view==="details"&&locMine){pinPos=[...myPos];drawPin(true);renderLocText();}
      renderHome();},
    err=>{if(err.code===1){geoDenied=true;renderHome();}},
    {enableHighAccuracy:true,maximumAge:15000,timeout:20000});}
function inLaunchArea(pos){if(lsGet("anywhere")==="1")return true;if(!pos)return true;
  return pos[1]>=LAUNCH_AREA.minLat&&pos[1]<=LAUNCH_AREA.maxLat&&pos[0]>=LAUNCH_AREA.minLng&&pos[0]<=LAUNCH_AREA.maxLng;}

/* ---------- map ---------- */
const OFM="https://tiles.openfreemap.org/styles/";
function rasterStyle(){return {version:8,sources:{osm:{type:"raster",tiles:["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],tileSize:256,
  attribution:'© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>'}},
  layers:[{id:"osm",type:"raster",source:"osm"}]};}
function ensureMap(){if(map||!window.maplibregl)return;
  try{map=new maplibregl.Map({container:"map",style:OFM+(isLight()?"positron":"dark"),center:myPos||HALIFAX,zoom:myPos?14.5:12,
      attributionControl:{compact:true},pitchWithRotate:false,dragRotate:false,maxPitch:0});
  }catch(e){map=null;return;}
  map.touchZoomRotate.disableRotation();
  let fellBack=false;
  map.on("error",e=>{const msg=String((e&&e.error&&e.error.message)||"");
    if(!mapReady&&!fellBack&&/style|fetch|load|Failed/i.test(msg)){fellBack=true;useFallbackMap();}});
  map.on("style.load",()=>{mapReady=true;restyleMap();});
  setTimeout(()=>{if(!mapReady&&!fellBack){fellBack=true;useFallbackMap();}},9000);
  map.on("dragstart",()=>{if(isPhone()&&sheet.state==="full"&&["home","active","job"].includes(view))setSheet("peek",false);});
  map.on("click",e=>{if(isPhone()&&sheet.state==="full"&&view!=="details"&&$("#panel").classList.contains("can-peek")){setSheet("peek",true);return;}if(view==="details"){pinPos=[e.lngLat.lng,e.lngLat.lat];pinMoved=true;locMine=false;$("#sum-loc").classList.remove("need");pinLabel=null;pinAddr=null;drawPin(false);renderLocText();if(!inLaunchArea(pinPos))toast(t("locAreaOnly"),"err");}});}
function useFallbackMap(){mapFallback=true;$("#map").classList.add("map-fallback");try{map.setStyle(rasterStyle());}catch(e){}}
function setMapStyle(){if(!map||mapFallback)return;map.setStyle(OFM+(isLight()?"positron":"dark"));}
function setPaint(id,prop,val){try{if(map.getLayer(id))map.setPaintProperty(id,prop,val);}catch(e){}}
function restyleMap(){if(mapFallback)return;
  if(isLight()){setPaint("background","background-color","#eceff3");setPaint("water","fill-color","#cfd9e6");
    ["highway_motorway_inner","highway_major_inner"].forEach(id=>setPaint(id,"line-color","#ffffff"));}
  else{setPaint("background","background-color","#0a0f18");setPaint("water","fill-color","#07131f");
    setPaint("building","fill-color","#121a27");setPaint("building","fill-outline-color","#121a27");
    try{if(map.getLayer("landcover_wood"))map.setLayoutProperty("landcover_wood","visibility","none");}catch(e){}setPaint("landuse_park","fill-color","#0d1a17");setPaint("landcover_wood","fill-color","#0c1814");
    setPaint("highway_minor","line-color","#1b2432");setPaint("highway_major_inner","line-color","#28303d");setPaint("highway_major_subtle","line-color","#28303d");
    setPaint("highway_motorway_inner","line-color","#4a3a17");setPaint("highway_motorway_subtle","line-color","#3a2f16");}
  drawRoute();if(linkTo)drawLink(linkTo,false);}
/* Centre a point in the part of the map you can see (not under the card).
   Uses an offset, not map padding: padding sticks to the map and would make later fitBounds calls fail. */
function flyTo(pos,zoom){if(!map||!pos)return;
  const pad=window.innerWidth>=760?{left:460,top:80,right:40,bottom:40}:{top:90,bottom:sheetPad(),left:20,right:20};
  map.easeTo({center:pos,zoom:zoom||map.getZoom(),offset:[(pad.left-pad.right)/2,(pad.top-pad.bottom)/2],duration:700});}
/* offers: a dashed line from me to the requester's area, so you can see where they are from you */
let linkTo=null,incRoute=null,offerFromInc=null;
function drawLink(to,fit,bottomPad){linkTo=to;if(!map||!to)return;
  /* request view: only the road route is drawn, never the straight line */
  if(view==="offer"){clearLink(true);if(fit)fitOffer();return;}
  if(!mapReady){map.once("style.load",()=>setTimeout(()=>{if(linkTo===to)drawLink(to,fit,bottomPad);},50));return;}const id="rm-link";
  if(!myPos){clearLink(true);if(fit)flyTo(to,14);return;}
  try{const data={type:"Feature",geometry:{type:"LineString",coordinates:[myPos,to]}};
    if(map.getSource(id))map.getSource(id).setData(data);
    else{map.addSource(id,{type:"geojson",data});
      map.addLayer({id:id+"-casing",type:"line",source:id,layout:{"line-cap":"round"},paint:{"line-color":"#ffffff","line-width":7,"line-opacity":.9}});
      map.addLayer({id:id+"-line",type:"line",source:id,layout:{"line-cap":"round"},paint:{"line-color":"#f5a300","line-width":3.5,"line-dasharray":[1.5,1.6]}});}
    if(fit){const b=new maplibregl.LngLatBounds(myPos,myPos);b.extend(to);
      requestAnimationFrame(()=>{let bp=bottomPad!=null?bottomPad():sheetPad();
        /* small screen and a tall card: lower the card so the map has room for both of you */
        if(bottomPad==null&&view!=="offer"&&isPhone()&&window.innerHeight-bp<260&&sheet.state!=="peek"){setSheet("peek",false);bp=sheetPad();}
        const pad=window.innerWidth>=760?{left:470,right:80,top:90,bottom:60}:{top:80,bottom:Math.min(window.innerHeight-160,bp+30),left:50,right:50};
        map.fitBounds(b,{padding:pad,maxZoom:15,duration:800});});}
  }catch(e){}}
/* the offer card grows as the person's rating and badges load: keep both of you in view above it */
let linkRefitT=null,lastPanelH=0;
try{new ResizeObserver(()=>{const h=$("#panel").offsetHeight;if(Math.abs(h-lastPanelH)<24)return;lastPanelH=h;
  if(view==="offer"&&linkTo){clearTimeout(linkRefitT);linkRefitT=setTimeout(()=>{if(view==="offer"&&linkTo)drawLink(linkTo,true);},250);}}).observe(document.getElementById("panel"));}catch(e){}
function clearLink(keepTarget){if(!keepTarget)linkTo=null;if(!map)return;
  try{["rm-link-line","rm-link-casing"].forEach(l=>{if(map.getLayer(l))map.removeLayer(l);});if(map.getSource("rm-link"))map.removeSource("rm-link");}catch(e){}}
function marker(cls,html,pos,opts){const el=document.createElement("div");el.className=cls;el.innerHTML=html||"";
  return new maplibregl.Marker({element:el,anchor:(opts&&opts.anchor)||"center",draggable:!!(opts&&opts.draggable)}).setLngLat(pos).addTo(map);}
function drawMe(){if(!map||!myPos)return;if(markers.me)markers.me.setLngLat(myPos);else markers.me=marker("mk-me","",myPos);}
const PIN_SVG=`<svg viewBox="0 0 46 56"><path d="M23 54s-19-17-19-31a19 19 0 0 1 38 0c0 14-19 31-19 31z" fill="#ffb21a" stroke="#14100a" stroke-width="2"/><path d="M23 12 32 28H14z" fill="none" stroke="#14100a" stroke-width="2.6" stroke-linejoin="round"/></svg>`;
function drawPin(center){if(!map)return;const pos=pinPos||(active&&validLL(active.exact_lat,active.exact_lng)?[Number(active.exact_lng),Number(active.exact_lat)]:null);
  if(!pos){if(markers.pin){markers.pin.remove();markers.pin=null;}return;}
  const drag=view==="details";
  if(markers.pin&&markers.pin.isDraggable()!==drag){markers.pin.remove();markers.pin=null;}
  if(!markers.pin){markers.pin=marker("mk-pin",PIN_SVG,pos,{anchor:"bottom",draggable:drag});
    if(drag)markers.pin.on("dragend",()=>{const ll=markers.pin.getLngLat();pinPos=[ll.lng,ll.lat];pinMoved=true;locMine=false;pinLabel=null;pinAddr=null;renderLocText();if(!inLaunchArea(pinPos))toast(t("locAreaOnly"),"err");});}
  else markers.pin.setLngLat(pos);
  if(center)flyTo(pos,16);}
function clearPin(){if(markers.pin){markers.pin.remove();markers.pin=null;}}
function drawAreas(rows){areaMarkers.forEach(m=>m.remove());areaMarkers=[];if(!map||active)return;
  rows.slice(0,40).forEach(r=>areaMarkers.push(marker("mk-area","<i></i>",[r.lng,r.lat])));}
function drawHelper(){if(!map)return;
  if(!helperPos||!active||active.status!=="accepted"){if(markers.helper){markers.helper.remove();markers.helper=null;}return;}
  if(markers.helper)markers.helper.setLngLat(helperPos);else markers.helper=marker("mk-car",IC.car,helperPos);}
function drawRoute(){drawRouteFor(job&&jobRoute?jobRoute.coords:(active&&active.status==="accepted"&&routeInfo?routeInfo.coords:(view==="offer"&&offerRoute&&selReq&&offerRoute.id===selReq.id?offerRoute.coords:(openSheet==="sh-incoming"&&incRoute&&incReq&&incRoute.id===incReq.id?incRoute.coords:null))));}
function drawRouteFor(coords){if(!map||!mapReady)return;const id="rm-route";
  try{
    if(!coords){if(map.getLayer(id))map.removeLayer(id);if(map.getLayer(id+"-glow"))map.removeLayer(id+"-glow");if(map.getSource(id))map.removeSource(id);return;}
    const data={type:"Feature",geometry:{type:"LineString",coordinates:coords}};
    if(map.getSource(id))map.getSource(id).setData(data);
    else{map.addSource(id,{type:"geojson",data});
      map.addLayer({id:id+"-glow",type:"line",source:id,paint:{"line-color":"#ffb21a","line-width":12,"line-opacity":.22,"line-blur":4},layout:{"line-cap":"round","line-join":"round"}});
      map.addLayer({id,type:"line",source:id,paint:{"line-color":"#ffb21a","line-width":4.5},layout:{"line-cap":"round","line-join":"round"}});}
  }catch(e){}}
function fitActive(){if(!map||!active)return;const pts=[];
  if(validLL(active.exact_lat,active.exact_lng))pts.push([Number(active.exact_lng),Number(active.exact_lat)]);
  if(helperPos)pts.push(helperPos);if(!pts.length)return;
  if(pts.length===1){flyTo(pts[0],15.5);return;}
  const b=new maplibregl.LngLatBounds(pts[0],pts[0]);pts.forEach(p=>b.extend(p));
  const pad=window.innerWidth>=760?{left:470,top:110,right:70,bottom:70}:{top:110,bottom:Math.min(sheetPad()+30,window.innerHeight-260),left:50,right:50};
  map.fitBounds(b,{padding:pad,maxZoom:16,duration:700});}

/* ---------- helpers near you (approximate areas + count) ---------- */
async function refreshHelpers(){if(!sb||!user)return;
  try{const {data,error}=await sb.from("presence").select("driver_id,approx_lat,approx_lng,updated_at").eq("available",true)
      .neq("driver_id",user.id).gt("updated_at",new Date(Date.now()-150000).toISOString());
    if(error)throw error;
    const seen=new Map();(data||[]).forEach(p=>{if(!validLL(p.approx_lat,p.approx_lng))return;
      const prev=seen.get(p.driver_id);if(!prev||p.updated_at>prev.updated_at)seen.set(p.driver_id,p);});
    const origin=myPos||HALIFAX;
    const rows=[...seen.values()].map(p=>({lat:Number(p.approx_lat),lng:Number(p.approx_lng)}))
      .filter(p=>distKm(origin,[p.lng,p.lat])<=25);
    helperCount=rows.length;drawAreas(rows);
  }catch(e){if(helperCount==null)helperCount=-1;}
  renderHome();}

/* ---------- views ---------- */
function go(v){if(v==="history"){openHistory();return;}const from=view;document.body.classList.toggle("page-view",v==="helper");syncChrome();view=v;["home","type","details","active","history","helper","offer","job"].forEach(x=>$("#v-"+x).classList.toggle("hidden",x!==v));
  $("#panel").scrollTop=0;
  if(v==="home"){renderHome();clearPin();pinPos=null;}
  if(v==="type"){renderTypes();$("#type-nohelp").classList.toggle("hidden",!(helperCount===0));}
  if(v==="details")renderDetails();
  if(v==="active")renderActive();
  if(v==="job")renderJob();
  if(v==="offer")renderOffer();
  if(v!=="offer"){clearInterval(counterPoll);if(openSheet!=="sh-incoming")clearLink();if(offerRoute){offerRoute=null;drawRoute();}
    const back=offerFromInc;offerFromInc=null;
    if(from==="offer"&&v==="home"&&back)setTimeout(()=>{const r=openReqs.find(q=>q.id===back);if(r&&view==="home"&&!openSheet&&!skippedReqs.has(r.id))showIncoming2(r,true,true);},60);}
  if(v!==from)sheet.state=(v==="job"||(v==="active"&&active&&active.status==="accepted"))?"peek":"full";
  updateLocateFab();}
function updateLocateFab(){requestAnimationFrame(applySheet);}
window.addEventListener("resize",updateLocateFab);

/* ---------- bottom sheet (phones): drag the card down to see the map ---------- */
const sheet={state:"full",ty:0,peekTy:0,drag:null};
function isPhone(){return window.innerWidth<760;}
function peekEl(){
  if(view==="home"){const hm=$("#v-home").classList.contains("helper-mode");
    const c=[hm?"#avail-card":"#btn-gethelp","#waitlist","#availability",".hello"].map(s=>$(s)).find(e=>e&&!e.classList.contains("hidden")&&e.offsetParent);return c;}
  if(view==="active"){const c=$("#act-contact");return c&&!c.classList.contains("hidden")?c:$("#act-hero");}
  if(view==="job"){const c=$("#job-contact");return c&&c.innerHTML?c:$("#job-hero");}
  if(view==="offer"){const a=$("#of-actions");return a&&a.innerHTML?a:$("#of-body");}
  const v=$("#v-"+view);return v&&(v.querySelector(".view-head")||v.firstElementChild);}
function sheetMetrics(){const p=$("#panel");const H=p.offsetHeight;const el=peekEl();
  const pad=parseFloat(getComputedStyle(p).paddingBottom)||16;
  if(!el||!el.offsetParent)return {H,peekTy:0};
  const off=el.getBoundingClientRect().bottom-p.getBoundingClientRect().top+p.scrollTop;
  return {H,peekTy:Math.max(0,Math.round(H-off-pad))};}
/* visible height of the card, for map padding */
function sheetPad(){if(!isPhone())return 40;const p=$("#panel");if(!p||p.classList.contains("hidden"))return 40;
  const m=sheetMetrics();const vis=m.H-(sheet.state==="peek"?m.peekTy:0);
  return Math.max(60,Math.min(window.innerHeight-200,vis+12));}
function applySheet(){const p=$("#panel");if(!p)return;
  if(!isPhone()||p.classList.contains("hidden")){p.style.transform="";p.classList.remove("peek","can-peek");
    document.documentElement.style.setProperty("--dock-h",(isPhone()?p.getBoundingClientRect().height:0)+"px");return;}
  if(sheet.drag&&sheet.drag.on)return;
  const m=sheetMetrics();sheet.peekTy=m.peekTy;
  const can=m.peekTy>48;p.classList.toggle("can-peek",can);
  if(!can&&sheet.state==="peek")sheet.state="full";
  sheet.ty=sheet.state==="peek"?m.peekTy:0;
  if(sheet.state==="peek")p.scrollTop=0;
  p.style.transform=sheet.ty?`translateY(${sheet.ty}px)`:"";
  p.classList.toggle("peek",sheet.state==="peek");
  const vis=m.H-sheet.ty;
  document.documentElement.style.setProperty("--dock-h",vis+"px");
  $("#btn-locate").classList.toggle("tucked",vis>window.innerHeight-190);}
function setSheet(st,refit){if(!isPhone())return;if(sheet.state===st){applySheet();return;}
  sheet.state=st;applySheet();if(refit)setTimeout(refitMap,60);}
function refitMap(){if(view==="active"&&active&&active.status==="accepted")fitActive();
  else if(view==="job"&&job)drawJobPin();
  else if(view==="offer"&&linkTo)drawLink(linkTo,true);}
function initSheet(){const p=$("#panel"),g=$("#grab");
  const toggle=()=>setSheet(sheet.state==="peek"?"full":"peek",true);
  g.addEventListener("click",toggle);
  g.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();toggle();}});
  p.addEventListener("touchstart",e=>{if(!isPhone()||e.touches.length!==1)return;
    if(e.target.closest("input,textarea,select,.chips,.maplibregl-marker"))return;
    sheet.drag={y0:e.touches[0].clientY,y:e.touches[0].clientY,t0:Date.now(),ty0:sheet.ty,on:false,
      grab:!!e.target.closest(".grab"),scroll:p.scrollTop};},{passive:true});
  p.addEventListener("touchmove",e=>{const d=sheet.drag;if(!d)return;const y=e.touches[0].clientY,dy=y-d.y0;d.y=y;
    if(!d.on){if(!dy)return;
      const ok=p.classList.contains("can-peek")&&(sheet.state==="peek"||d.grab||(dy>0&&p.scrollTop<=0));
      if(!ok){sheet.drag=null;return;}          /* let the card scroll normally */
      if(e.cancelable)e.preventDefault();      /* claim the gesture from the first move */
      if(Math.abs(dy)<6)return;
      d.on=true;d.y0=y;p.classList.add("dragging");return;}
    if(e.cancelable)e.preventDefault();
    let ty=d.ty0+(y-d.y0);if(ty<0)ty=ty/3;if(ty>sheet.peekTy)ty=sheet.peekTy+(ty-sheet.peekTy)/3;
    sheet.ty=ty;p.style.transform=`translateY(${ty}px)`;},{passive:false});
  const end=()=>{const d=sheet.drag;sheet.drag=null;if(!d||!d.on)return;p.classList.remove("dragging");
    const moved=d.y-d.y0,v=moved/Math.max(1,Date.now()-d.t0);
    let st=sheet.state;if(moved>60||v>.5)st="peek";else if(moved<-60||v<-.5)st="full";
    sheet.state=st==="peek"?"full":"peek";setSheet(st,true);};
  p.addEventListener("touchend",end);p.addEventListener("touchcancel",end);
  /* tapping the peeking card opens it fully */
  p.addEventListener("click",e=>{if(sheet.state==="peek"&&isPhone()&&!e.target.closest("button,a,input,label,[data-cb],.grab"))setSheet("full",true);});}

/* ---------- help & support ---------- */
let helpTopic=null,helpData=[];
function openHelp(){showSheet("sh-help");
  $("#help-faq").innerHTML=(S.helpFaq||[]).map(([q,a])=>`<details class="faq-item"><summary>${esc(q)}<span class="go">${IC.back}</span></summary><p>${esc(a)}</p></details>`).join("");
  renderHelp();loadHelp(false);if(!helpJobs.length)loadHelpJobs();}
function openHelpNew(){helpTopic=null;
  $("#help-topics").innerHTML=Object.entries(S.helpTopic||{}).map(([k,v])=>`<button class="chip" type="button" data-topic="${k}">${esc(v)}</button>`).join("");
  $$("#help-topics .chip").forEach(b=>b.onclick=()=>{helpTopic=b.dataset.topic;$$("#help-topics .chip").forEach(x=>x.classList.toggle("on",x===b));});
  $("#help-msg").placeholder=t("helpMsgPh");$("#help-job").innerHTML=jobOptions();$("#help-job").value="";
  $("#help-job-row").classList.toggle("hidden",!helpJobs.length);showSheet("sh-help-new");if(!helpJobs.length)loadHelpJobs();}
let helpOpen=null;
async function openThread(id){helpOpen=id;renderThread();showSheet("sh-help-chat");
  const tk=helpData.find(x=>x.id===id);if(tk&&tk.unread){try{await sb.rpc("support_mark_read");}catch(e){}helpData.forEach(x=>x.unread=0);renderHelp();renderHelpBadge();}}
function renderThread(){const tk=helpData.find(x=>x.id===helpOpen);if(!tk)return;const ST=S.helpStatus||{},TP=S.helpTopic||{};
  $("#hc-topic").textContent=TP[tk.topic]||tk.topic;const st=$("#hc-status");st.textContent=ST[tk.status]||tk.status;st.className="th-st "+tk.status;
  $("#hc-thread").innerHTML=tk.messages.map(m=>`<div class="th-msg${m.from_admin?" us":""}"><span class="who">${esc(m.from_admin?t("helpUs"):t("helpYou"))} · ${esc(ago(m.at))}</span><p>${esc(m.body)}</p>${m.job?`<span class="th-job">${IC.pin}${esc(jobLabel(m.job))}</span>`:""}</div>`).join("")
    +(tk.status==="open"?`<p class="tiny faint hc-wait">${esc(t("helpWaiting"))}</p>`:"");
  const closed=tk.status==="closed";$("#hc-compose").classList.toggle("hidden",closed);$("#hc-closed").classList.toggle("hidden",!closed);
  const js=$("#hc-job");js.innerHTML=jobOptions();js.classList.toggle("hidden",!helpJobs.length);
  $("#hc-input").placeholder=t("helpReplyPh");
  requestAnimationFrame(()=>{const b=$("#hc-thread");b.scrollTop=b.scrollHeight;});}
async function sendThreadReply(){const v=$("#hc-input").value.trim();if(v.length<2){toast(t("helpWriteMore"),"err");return;}
  const b=$("#hc-send");b.disabled=true;
  try{const {error}=await sb.rpc("support_send",{p_topic:null,p_body:v,p_request:$("#hc-job").value||null,p_ticket:helpOpen});if(error)throw error;
    $("#hc-input").value="";$("#hc-job").value="";await loadHelp(false);renderThread();}
  catch(e){toast(authError(e),"err");}finally{b.disabled=false;}}
function lastJobForHelp(){const j=active||job;if(j)return j.id;try{return lsGet("lastJob:"+user.id)||null;}catch(e){return null;}}
let helpJobs=[];
function jobLabel(j){return t("helpJobTag",{type:j.help_type||j.type,when:new Date(j.created_at||j.at).toLocaleDateString([],{month:"short",day:"numeric"})});}
function jobOptions(){return `<option value="">${esc(t("helpAttachLabel"))}</option>`+helpJobs.map(j=>`<option value="${esc(j.id)}">${esc(j.help_type)} · ${esc(new Date(j.created_at).toLocaleString([],{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"}))} · ${esc(money(j.offer_amount))}</option>`).join("");}
async function loadHelpJobs(){try{const {data}=await sb.from("help_requests").select("id,help_type,created_at,offer_amount,status").or(`requester_id.eq.${user.id},helper_id.eq.${user.id}`).order("created_at",{ascending:false}).limit(15);
    helpJobs=data||[];}catch(e){helpJobs=[];}
  $("#help-job").innerHTML=jobOptions();$("#help-job-row").classList.toggle("hidden",!helpJobs.length);if(helpOpen&&openSheet==="sh-help-chat")renderThread();}
async function loadHelp(markRead){try{const {data,error}=await sb.rpc("my_support");if(error)throw error;helpData=data||[];}catch(e){return;}
  renderHelp();if(helpOpen&&openSheet==="sh-help-chat")renderThread();renderHelpBadge();}
function renderHelp(){const box=$("#help-thread-list");$("#help-threads").classList.toggle("hidden",!helpData.length);
  const ST=S.helpStatus||{},TP=S.helpTopic||{};
  box.innerHTML=helpData.map(tk=>{const last=tk.messages[tk.messages.length-1]||{};
    return `<button class="menu-item thread-row${tk.unread?" new":""}" type="button" data-thread="${esc(tk.id)}"><span class="t"><b>${esc(TP[tk.topic]||tk.topic)}${tk.unread?' <i class="dot-new"></i>':""}</b>
      <small>${esc((last.from_admin?t("helpUs")+": ":"")+(last.body||t("helpNoMsgsYet")))}</small></span>
      <span class="th-side"><span class="th-st ${esc(tk.status)}">${esc(ST[tk.status]||tk.status)}</span><small>${esc(ago(tk.updated_at))}</small></span><span class="go">${IC.back}</span></button>`;}).join("");
  $$("#help-thread-list [data-thread]").forEach(b=>b.onclick=()=>openThread(b.dataset.thread));}
function renderHelpBadge(){const n=helpData.reduce((a,x)=>a+(Number(x.unread)||0),0);const el=$("#mm-help-n");
  if(el){el.textContent=n;el.classList.toggle("hidden",!n);}$("#btn-menu").classList.toggle("has-dot",n>0);}
async function sendHelp(){const msg=$("#help-msg").value.trim();
  if(!helpTopic){toast(t("helpPickTopic"),"err");$("#help-topics").scrollIntoView({behavior:"smooth",block:"center"});return;}
  if(msg.length<2){toast(t("helpWriteMore"),"err");$("#help-msg").focus();return;}
  const b=$("#help-send");b.disabled=true;
  try{const {data,error}=await sb.rpc("support_send",{p_topic:helpTopic,p_body:msg,p_request:$("#help-job").value||null,p_ticket:null});if(error)throw error;
    $("#help-msg").value="";$("#help-job").value="";helpTopic=null;await loadHelp(false);
    const id=Array.isArray(data)?data[0]:data;if(id)openThread(id);else showSheet("sh-help");}
  catch(e){toast(authError(e),"err");}finally{b.disabled=false;}}

/* ---------- storm heads-up + your week (helpers) ---------- */
let storm=null,stormAt=0,week=null,weekAt=0;
const FREEZING=[56,57,66,67],HEAVY_SNOW=[75,86];
async function checkStorm(){if(Date.now()-stormAt<30*60000)return;stormAt=Date.now();
  try{const r=await withTimeout(fetch("https://api.open-meteo.com/v1/forecast?latitude=44.65&longitude=-63.58&hourly=snowfall,weather_code&forecast_hours=18&timezone=America%2FHalifax"),8000);
    const h=(await r.json()).hourly;const snow=h.snowfall.reduce((a,b)=>a+(b||0),0);
    const freezing=h.weather_code.some(c=>FREEZING.includes(c)),heavy=h.weather_code.some(c=>HEAVY_SNOW.includes(c));
    const i=h.time.findIndex((x,k)=>(h.snowfall[k]||0)>=.3||FREEZING.includes(h.weather_code[k])||HEAVY_SNOW.includes(h.weather_code[k]));
    storm=snow>=3||freezing||heavy?{cm:Math.round(snow),freezing,start:i>=0?new Date(h.time[i]):null}:null;}
  catch(e){storm=null;}
  renderStorm();}
function stormLine(){if(!storm)return "";
  const what=storm.freezing&&storm.cm>=3?t("stormBoth",{cm:storm.cm}):storm.freezing?t("stormFreezing"):t("stormSnow",{cm:storm.cm});
  const when=storm.start&&storm.start>new Date()?t("stormFrom",{t:storm.start.toLocaleTimeString([],{hour:"numeric",minute:"2-digit"})}):t("stormSoon");
  return t("stormAvailSub",{what,when});}
function renderStorm(){if($("#avail-card"))renderAvail();}
async function loadWeek(){if(!isHelper()||Date.now()-weekAt<10*60000)return;weekAt=Date.now();
  try{const {data,error}=await sb.rpc("my_week");if(error)throw error;week=data;}catch(e){week=null;}renderWeek();}
function renderWeek(){const el=$("#week-card");if(!el)return;
  if(!week||!isHelper()){el.classList.add("hidden");return;}
  const w=week,cell=(v,l)=>`<div><b>${esc(v)}</b><span>${esc(l)}</span></div>`;
  const extra=[w.ratings?(w.ratings===1?t("weekNewRating1"):t("weekNewRatings",{n:w.ratings})):"",w.helps&&w.prev_helps!=null&&w.helps>w.prev_helps?t("weekUp",{n:w.prev_helps}):"",w.top_compliment?t("weekTop",{c:w.top_compliment}):""].filter(Boolean);
  el.innerHTML=w.helps?`<div class="wk-cells">${cell(w.helps,t("weekCellHelped"))}${cell(money(w.earned),t("weekCellAgreed"))}<div><b>${w.overall!=null?Number(w.overall).toFixed(1)+' <i class="star">★</i>':"–"}</b><span>${esc(t("acctRating"))}</span></div></div>
      ${extra.length?`<p class="wk-note">${extra.map(esc).join(". ")}.</p>`:""}`
    :`<p class="small muted">${esc(t("weekNone"))}</p>`;
  el.classList.remove("hidden");}

function renderHome(){if(!profile)return;const h=new Date().getHours();
  $("#home-eyebrow").textContent=(h<12?t("goodMorning"):h<18?t("goodAfternoon"):t("goodEvening")).toUpperCase();
  const hm=isHelper()&&helperState.on&&!active&&!job;
  $("#v-home").classList.toggle("helper-mode",hm);$("#panel").classList.toggle("scanning",hm);
  if(hm)$("#home-eyebrow").textContent=t("helperHomeEyebrow");
  $("#home-title").textContent=t(hm?"helperHomeTitle":"homeTitle",{name:profile.first_name||""});
  const av=$("#availability"),txt=$("#availability-txt");
  if(geoDenied){av.classList.add("none");txt.textContent=t("noLocation");}
  else if(!myPos&&helperCount==null){av.classList.add("none");txt.textContent=t("locating");}
  else if(helperCount>0){av.classList.remove("none");txt.innerHTML=helperCount===1?t("helperNear"):t("helpersNear",{n:helperCount});}
  else{av.classList.add("none");txt.textContent=t("noHelpers");}
  /* only good news (or a location problem) on home; "no helpers" is shown after tapping Get help */
  av.classList.toggle("hidden",!(geoDenied||helperCount>0));
  const inside=inLaunchArea(myPos);
  $("#waitlist").classList.toggle("hidden",inside);$("#btn-gethelp").classList.toggle("hidden",!inside||hm);
  $("#btn-needhelp").classList.toggle("hidden",!inside||!hm);
  $("#waitlist-txt").textContent=t("outsideArea");
  const onList=lsGet("waitlist:"+(user&&user.id))==="1";
  $("#btn-waitlist").textContent=onList?t("onWaitlist"):t("joinWaitlist");$("#btn-waitlist").disabled=onList;
  $("#tile-history-v").textContent=historyCount==null?"—":historyCount?t("requestsCount",{n:historyCount}):t("noneYet");
  $("#mi-history-v").textContent=historyCount?t("requestsCount",{n:historyCount}):"";
  renderAvail();renderReqs();renderStanding();syncQuiet();keepNotify();checkStorm();renderStorm();if(Date.now()-(window.__helpAt||0)>5*60000){window.__helpAt=Date.now();loadHelp(false);}
  updateLocateFab();}

function renderTypes(){$("#types").innerHTML=HELP_TYPES.map(h=>`<button class="type" data-type="${h.id}">
    <span class="ic">${IC[h.ic]}</span><span class="nm">${esc(h.db)}</span>
    <span class="pr">${h.price!=null?esc(t("suggested",{p:"$"+h.price})+(h.extra?" "+t(h.extra):"")):"&nbsp;"}</span></button>`).join("");
  $$("#types [data-type]").forEach(b=>b.addEventListener("click",()=>{selType=HELP_TYPES.find(h=>h.id===b.dataset.type);
    priceVal=selType.price!=null?selType.price:20;priceFree=false;go("details");}));}

let priceVal=20,priceFree=false;
function renderDetails(){if(!selType){go("type");return;}
  $("#sum-type").innerHTML=`<span class="ic">${IC[selType.ic]}</span><span class="t"><b>${esc(selType.db)}</b>${selType.price==null?`<span>${esc(t("otherNeedsNote"))}</span>`:""}</span><button class="link" type="button" id="sum-change">${esc(t("changeType"))}</button>`;
  $("#sum-change").onclick=()=>go("type");
  $("#car").placeholder=t("carPh");$("#note").placeholder=t("notePh");$("#loc-q").placeholder=t("locSearchPh");
  if(!$("#car").value)$("#car").value=lsGet("car:"+user.id,"");
  pinMoved=false;pinLabel=null;locMine=false;pinAddr=null;revAt=null;closeLocMenu();pinPos=null;clearPin();$("#sum-loc").classList.remove("need");renderLocText();renderPrice();}
let locMine=false;
function locShown(){if(pinLabel)return pinLabel;if(!pinPos)return "";
  if(pinMoved)return pinAddr||t("locPinned");return pinAddr?t("currentLoc")+" · "+pinAddr:t("currentLoc");}
function renderLocText(){const q=$("#loc-q"),el=$("#loc-txt");
  if(document.activeElement!==q){q.value=locShown();q.placeholder=locMine&&!pinPos?(geoDenied?t("noLocation"):t("locating")):t("locSearchPh");}
  $("#loc-mine").classList.toggle("hidden",!!q.value||document.activeElement===q&&!!q.value);
  const locPos=locMine&&myPos?myPos:pinPos,outside=!!locPos&&!inLaunchArea(locPos);
  $("#sum-loc").classList.toggle("out",outside);
  el.textContent=outside?t("locOutsideLong"):$("#sum-loc").classList.contains("need")&&!pinPos&&!locMine?t("locNeedChoose"):!pinPos&&!locMine?t("locChoose"):(locMine&&myAcc?`±${Math.round(myAcc)} m · `:"")+t("locHint");
  /* look up the street address for the pin (not for a place picked from the list) */
  if(pinPos&&!pinLabel&&(!revAt||distKm(revAt,pinPos)>0.03))reverseLookup([...pinPos]);}
let pinAddr=null,revAt=null,revTimer=null;
function reverseLookup(pos){revAt=pos;clearTimeout(revTimer);revTimer=setTimeout(async()=>{
  try{const r=await withTimeout(fetch(`https://photon.komoot.io/reverse?lat=${pos[1]}&lon=${pos[0]}&limit=1&lang=en`),8000);
    const j=await r.json();const f=(j.features||[])[0];if(revAt!==pos)return;
    if(f){const l=placeLabel(f);pinAddr=[l.main,l.sub.split(", ").pop()].filter(Boolean).join(", ")||null;}else pinAddr=null;
    if(view==="details")renderLocText();}catch(e){}},500);}
/* ---------- search a different place ---------- */
let pinLabel=null,locTimer=null,locSeq=0,locHits=[];
function placeLabel(p){const pr=p.properties||{};
  const street=[pr.housenumber,pr.street].filter(Boolean).join(" ");
  const main=pr.name&&pr.name!==pr.street?pr.name:(street||pr.name||"");
  const rest=[pr.name&&pr.name!==pr.street&&street?street:"",pr.district||pr.locality||"",pr.city||pr.county||""].filter(Boolean);
  return {main:main||rest.shift()||"",sub:[...new Set(rest)].filter(x=>x!==main).join(", ")};}
async function searchPlaces(q){const seq=++locSeq;const box=$("#loc-res");
  box.innerHTML=mineHit()+`<div class="loc-msg">${esc(t("locSearching"))}</div>`;openLocMenu();
  const near=myPos||HALIFAX,a=LAUNCH_AREA;
  /* search everywhere (biased to where you are), then say clearly which places are outside the service area */
  const url=`https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&lat=${near[1]}&lon=${near[0]}&limit=8&lang=en`;
  try{const r=await withTimeout(fetch(url),8000);if(!r.ok)throw new Error("search");const j=await r.json();if(seq!==locSeq)return;
    const seen=new Set();
    locHits=(j.features||[]).filter(f=>{if(!f.geometry||!Array.isArray(f.geometry.coordinates))return false;
      const l=placeLabel(f),k=(l.main+"|"+l.sub).toLowerCase();if(!l.main||seen.has(k))return false;seen.add(k);return true;});
    const inA=f=>inLaunchArea(f.geometry.coordinates);
    locHits=[...locHits.filter(inA),...locHits.filter(f=>!inA(f))].slice(0,6);
    const anyIn=locHits.some(inA);
    box.innerHTML=mineHit()+(locHits.length&&!anyIn?`<div class="loc-msg loc-out-msg">${IC.info}<span>${esc(t("locAreaOnly"))}</span></div>`:"")
      +(locHits.length?locHits.map((f,i)=>{const l=placeLabel(f),out=!inA(f);
      return `<button class="loc-hit${out?" out":""}" type="button" role="option" data-i="${i}"${out?' aria-disabled="true"':""}>${IC.pin}<span><b>${esc(l.main)}</b>${l.sub?`<span>${esc(l.sub)}</span>`:""}${out?`<i class="loc-out-tag">${esc(t("locOutTag"))}</i>`:""}</span></button>`;}).join("")
      :`<div class="loc-msg">${esc(t("locNone"))}</div>`);}
  catch(e){if(seq===locSeq)box.innerHTML=mineHit()+`<div class="loc-msg">${esc(t("locFailed"))}</div>`;}}
function mineHit(){return myPos||!geoDenied?`<button class="loc-hit mine" type="button" role="option" data-mine="1">${IC.locate||IC.pin}<span><b>${esc(t("useMyLocation"))}</b></span></button>`:"";}
function openLocMenu(){$("#loc-res").classList.remove("hidden");$("#loc-q").setAttribute("aria-expanded","true");}
function closeLocMenu(){locSeq++;$("#loc-res").classList.add("hidden");$("#loc-q").setAttribute("aria-expanded","false");}
function pickPlace(i){const f=locHits[i];if(!f)return;const [lng,lat]=f.geometry.coordinates;
  if(!inLaunchArea([lng,lat])){toast(t("locAreaOnly"),"err");return;}
  const l=placeLabel(f);pinPos=[lng,lat];pinMoved=true;locMine=false;$("#sum-loc").classList.remove("need");pinLabel=[l.main,l.sub].filter(Boolean).join(", ");
  closeLocMenu();$("#loc-q").blur();drawPin(true);renderLocText();}
function useMyLocation(){closeLocMenu();$("#loc-q").blur();locMine=true;pinMoved=false;pinLabel=null;$("#sum-loc").classList.remove("need");
  if(!myPos){pinPos=null;startLocation();renderLocText();return;}
  pinPos=[...myPos];drawPin(true);renderLocText();}
function renderPrice(){$("#amount-wrap").classList.toggle("hidden",priceFree);$("#amount-free").classList.toggle("hidden",!priceFree);
  $("#price").value=String(priceVal);
  $("#price-minus").disabled=priceFree||priceVal<=5;$("#price-plus").disabled=priceFree||priceVal>=500;
  $("#price-hint").textContent=selType&&selType.price!=null?t("suggested",{p:"$"+selType.price}):"";
  $("#price-extra").textContent=selType&&selType.extra&&!priceFree?t(selType.extra):"";$("#price-extra").classList.toggle("hidden",!$("#price-extra").textContent);
  $("#price-pay").innerHTML=`${IC.info}<span>${esc(t("payNotice"))}</span>`;}
function stepPrice(d){priceVal=Math.max(5,Math.min(500,Math.round((priceVal+d)/5)*5));renderPrice();}

/* ---------- photo of the problem ---------- */
let reqPhoto=null;const photoCache={};
function clearReqPhoto(){reqPhoto=null;$("#req-photo").value="";$("#photo-thumb").classList.add("hidden");$("#btn-photo").classList.remove("hidden");}
async function shrinkPhoto(file,steps,limit){
  let src;try{src=await createImageBitmap(file,{imageOrientation:"from-image"});}
  catch(e){src=await new Promise((ok,bad)=>{const im=new Image();im.onload=()=>ok(im);im.onerror=bad;im.src=URL.createObjectURL(file);});}
  const w0=src.width||src.naturalWidth,h0=src.height||src.naturalHeight;if(!w0||!h0)throw new Error("bad image");
  for(const [max,q] of (steps||[[1280,.72],[1024,.62],[800,.55]])){
    const k=Math.min(1,max/Math.max(w0,h0)),cv=document.createElement("canvas");cv.width=Math.round(w0*k);cv.height=Math.round(h0*k);
    cv.getContext("2d").drawImage(src,0,0,cv.width,cv.height);const url=cv.toDataURL("image/jpeg",q);
    if(url.length<(limit||450000))return url;}
  throw new Error("too big");}
async function pickReqPhoto(){const f=$("#req-photo").files&&$("#req-photo").files[0];if(!f)return;
  const b=$("#btn-photo");b.disabled=true;
  try{reqPhoto=await shrinkPhoto(f);$("#photo-thumb img").src=reqPhoto;$("#photo-thumb").classList.remove("hidden");b.classList.add("hidden");}
  catch(e){reqPhoto=null;toast(t("photoBad"),"err");}
  finally{b.disabled=false;$("#req-photo").value="";}}
/* loads a request's photo once, then calls back so the card can redraw */
function requestPhoto(id,redraw){if(id in photoCache)return photoCache[id];photoCache[id]=null;
  sb.rpc("get_request_photo",{p_request:id}).then(({data})=>{if(data&&/^data:image\//.test(data)){photoCache[id]=data;redraw&&redraw();}}).catch(()=>{});
  return null;}
function photoHtml(id,name,redraw){const ph=requestPhoto(id,redraw);if(!ph)return "";
  return `<button class="oo-photo" type="button" data-photo="${esc(id)}" aria-label="${esc(t("photoTap"))}"><img src="${esc(ph)}" alt="${esc(t("photoFrom",{name:name||""}))}"><span>${esc(t("photoTap"))}</span></button>`;}
function viewPhoto(id){const ph=photoCache[id];if(!ph)return;
  const v=document.createElement("div");v.className="photo-view";v.setAttribute("role","dialog");v.setAttribute("aria-modal","true");
  v.innerHTML=`<img src="${esc(ph)}" alt=""><button type="button" aria-label="${esc(t("photoClose"))}">${IC.x}</button>`;
  const close=()=>{v.remove();document.removeEventListener("keydown",onKey);};const onKey=e=>{if(e.key==="Escape")close();};
  v.addEventListener("click",close);document.addEventListener("keydown",onKey);document.body.appendChild(v);}
document.addEventListener("click",e=>{const b=e.target.closest("[data-photo]");if(b){e.preventDefault();viewPhoto(b.dataset.photo);}});

async function sendRequest(){if(sendBusy||!selType)return;if(isPaused()){toast(t("pausedTitle"),"err");return;}
  const pos=locMine&&myPos?[...myPos]:pinPos;   /* "my location" sends where you are now, not where you were when you tapped it */
  if(!pos&&!locMine){const f=$("#sum-loc");f.classList.remove("need","shake");void f.offsetWidth;f.classList.add("need","shake");renderLocText();
    f.scrollIntoView({behavior:"smooth",block:"center"});return;}
  if(!pos||(!pinMoved&&Date.now()-myPosAt>120000)){toast(t("needFreshGps"),"err");startLocation();return;}
  if(!inLaunchArea(pos)){const f=$("#sum-loc");f.classList.remove("shake");void f.offsetWidth;f.classList.add("shake");renderLocText();
    f.scrollIntoView({behavior:"smooth",block:"center"});toast(t("locOutside"),"err");return;}
  const noteRaw=$("#note").value.trim();
  if(selType.id==="other"&&!noteRaw){toast(t("otherNeedsNote"),"err");$("#note").focus();return;}
  const car=$("#car").value.trim().slice(0,60);lsSet("car:"+user.id,car);
  const parts=[];if(car)parts.push("Car: "+car);
  if(selType.extra==="plusFuel"&&!priceFree)parts.push("Offer is plus the cost of fuel.");
  if(noteRaw)parts.push(noteRaw);
  const note=parts.join(" · ").slice(0,360)||null;
  const offer=priceFree?0:Math.max(0,Math.min(1000,Math.round(Number($("#price").value)||priceVal)));
  sendBusy=true;const btn=$("#btn-send");btn.disabled=true;btn.innerHTML=`<span class="spin"></span>${esc(t("sending"))}`;
  try{const {data,error}=await withTimeout(sb.from("help_requests").insert({requester_id:user.id,help_type:selType.db,
      offer_amount:offer,note,exact_lat:pos[1],exact_lng:pos[0]}).select().single(),15000);
    if(error)throw error;
    active=data;pinPos=null;$("#note").value="";
    if(reqPhoto){const ph=reqPhoto;clearReqPhoto();
      sb.rpc("set_request_photo",{p_request:data.id,p_data:ph}).then(({error})=>{if(error)toast(t("photoFail"),"err");else photoCache[data.id]=ph;});}
    /* you can't be an available helper while you're the one waiting for help */
    const wasHelping=helperState.on;if(wasHelping)await stopAvailable(false);
    if(wasHelping)toast(t("requestSentHelpOff"));startActive();historyCount=(historyCount||0)+1;
  }catch(e){toast(/isn.t available there/.test(String(e&&e.message))?t("locAreaOnly"):t("sendFailed"),"err");console.warn(e);}
  finally{sendBusy=false;btn.disabled=false;btn.innerHTML=`<span>${esc(t("sendRequest"))}</span>`;}}

/* ---------- active request ---------- */
async function restoreActive(){
  try{const {data}=await sb.from("help_requests").select("*").eq("requester_id",user.id).in("status",["open","accepted"])
      .order("created_at",{ascending:false}).limit(1);
    if(data&&data[0]){if(isStale(data[0])){expireReq(data[0]);return;}active=data[0];startActive();}}catch(e){}}
/* helpers only see requests from the last 30 min, so an open request older than an hour is dead: close it */
const STALE_MS=60*60*1000;
function isStale(r){return r.status==="open"&&Date.now()-new Date(r.reopened_at||r.created_at).getTime()>STALE_MS;}
async function expireReq(r){try{await sb.rpc("cancel_help_request",{p_id:r.id,p_reason:"Waiting too long",p_note:"Expired"});}catch(e){}
  toast(t("reqExpired"));}
function startActive(){go("active");drawAreas([]);clearPin();drawPin(false);
  clearInterval(timers.req);timers.req=setInterval(pollActive,4000);
  if(active.status==="accepted")onAccepted(false);else fitActive();}
function stopActive(){stopMatch();clearInterval(timers.req);clearInterval(timers.loc);clearInterval(timers.myloc);
  active=null;helperProfile=null;helperVehicle=null;helperPos=null;routeInfo=null;
  drawHelper();drawRoute();clearPin();refreshHelpers();go("home");}
async function pollActive(){if(!active)return;const id=active.id,was=active.status,prevArrived=active.arrived_at,prevDoneH=active.done_by_helper_at,prevDoneR=active.done_by_requester_at;pollCounters();
  try{const {data,error}=await sb.from("help_requests").select("*").eq("id",id).maybeSingle();
    if(error||!data||!active||active.id!==id)return;
    active=data;
    if(isStale(data)){expireReq(data);stopActive();return;}
    if(data.arrived_at&&!(prevArrived)){chime();}
    const justDoneH=data.done_by_helper_at&&!prevDoneH&&!data.done_by_requester_at;
    if(prevDoneR&&!data.done_by_requester_at&&data.status==="accepted"){chime();toast(t("notDoneBy",{name:(helperProfile&&helperProfile.first_name)||t("yourHelper")}));}
    if(data.status==="accepted"&&was!=="accepted"){chime();reqCounters=[];setSheet("peek",false);onAccepted(true);}
    else if(data.status==="open"&&was==="accepted"){stopMatch();toast(t("helperCancelled"));helperProfile=null;helperVehicle=null;helperPos=null;routeInfo=null;
      clearInterval(timers.loc);clearInterval(timers.myloc);drawHelper();drawRoute();fitActive();}
    else if(data.status==="resolved"){active={...active,...data};finishActive(true);return;}
    else if(data.status==="cancelled"){toast(t("cancelled"));stopActive();return;}
    renderActive();
    if(justDoneH)doneAlert((helperProfile&&helperProfile.first_name)||t("yourHelper"),false);
  }catch(e){}}
async function onAccepted(fresh){
  try{const {data}=await sb.from("profiles").select(PUB_COLS).eq("id",active.helper_id).maybeSingle();
    helperProfile=data||{first_name:"Your Mate"};}catch(e){helperProfile={first_name:"Your Mate"};}
  try{const {data}=await sb.rpc("get_matched_vehicle",{p_request:active.id});helperVehicle=(Array.isArray(data)?data[0]:data)||null;}catch(e){}
  renderActive();pollHelperLoc();
  clearInterval(timers.loc);timers.loc=setInterval(pollHelperLoc,5000);
  clearInterval(timers.myloc);timers.myloc=setInterval(pushMyLoc,10000);pushMyLoc();
  if(fresh&&"Notification" in window&&Notification.permission==="granted"&&document.hidden){
    try{new Notification(t("comingTitle",{name:helperProfile.first_name}),{icon:"icon-192.png"});}catch(e){}}}
async function pushMyLoc(){if(!active||active.status!=="accepted"||!myPos||Date.now()-myPosAt>600000)return;
  try{await sb.rpc("update_request_location",{p_request:active.id,p_lat:myPos[1],p_lng:myPos[0]});}catch(e){}}
async function pollHelperLoc(){if(!active||active.status!=="accepted")return;const id=active.id;
  try{const {data}=await sb.rpc("get_request_locations",{p_request:id});
    if(!active||active.id!==id)return;
    const row=(data||[]).find(r=>r.driver_id===active.helper_id);
    if(row&&validLL(row.lat,row.lng)){const first=!helperPos;helperPos=[Number(row.lng),Number(row.lat)];helperPosAt=new Date(row.updated_at).getTime()||Date.now();
      drawHelper();if(first)fitActive();
      if(!routeInfo||Date.now()-routeAt>30000)fetchRoute();}
  }catch(e){}
  renderActive();}
async function fetchRoute(){if(!helperPos||!active)return;routeAt=Date.now();
  const dest=[Number(active.exact_lng),Number(active.exact_lat)];
  try{const r=await withTimeout(fetch(`https://router.project-osrm.org/route/v1/driving/${helperPos[0]},${helperPos[1]};${dest[0]},${dest[1]}?overview=full&geometries=geojson`),8000);
    const j=await r.json();const rt=j&&j.routes&&j.routes[0];
    if(rt){routeInfo={km:rt.distance/1000,min:Math.max(1,Math.round(rt.duration/60)),coords:rt.geometry.coordinates};drawRoute();renderActive();}}
  catch(e){routeInfo=null;}}
function helperKm(){if(!helperPos||!active)return null;return distKm(helperPos,[Number(active.exact_lng),Number(active.exact_lat)]);}
function stage(){if(!active)return 0;if(active.status==="open")return 1;
  if(active.status==="accepted"){if(active.arrived_at)return 4;const km=helperKm();return km!=null&&km<0.12?4:helperPos?3:2;}
  return 5;}
function renderActive(){if(!active||view!=="active")return;if(user&&lsGet("lastJob:"+user.id)!==active.id)lsSet("lastJob:"+user.id,active.id);
  const st=stage(),name=(helperProfile&&helperProfile.first_name)||"";
  const ht=typeFor(active.help_type);
  /* hero */
  let hero="";
  if(st===1)hero=`<div style="display:flex;align-items:center;gap:12px"><span class="pulse"></span><span class="big">${esc(t("findingTitle"))}</span></div>
    <p class="muted small">${esc(t("findingSub",{ago:ago(active.created_at)}))}</p>`;
  else if(st===4)hero=`<span class="eyebrow">${esc(ht.db.toUpperCase())}</span><span class="big">${esc(t("arrivedTitle",{name}))}</span>`;
  else{const eta=routeInfo?`<div class="eta"><b>${routeInfo.min}</b><span>${esc(t("min"))} ${esc(t("away"))} · ${esc(t("kmAway",{km:routeInfo.km.toFixed(1)}))}</span></div>`
      :helperKm()!=null?`<div class="eta"><b>${Math.max(1,Math.round(helperKm()*1.4/40*60))}</b><span>${esc(t("min"))} ${esc(t("away"))} · ${esc(t("kmAway",{km:helperKm().toFixed(1)}))}</span></div>`
      :`<p class="muted small">${esc(t("etaUnknown"))}</p>`;
    hero=`<span class="eyebrow">${esc(ht.db.toUpperCase())}</span><span class="big">${esc(t("comingTitle",{name}))}</span>${eta}`;}
  $("#act-hero").innerHTML=hero;
  /* helper card */
  if(st>=2&&helperProfile){const v=helperVehicle||{};
    const car=[v.colour,v.make].filter(Boolean).join(" ")||(helperProfile.vehicle||"");
    const rp=repCached(active.helper_id,renderActive);
    $("#act-helper").innerHTML=`<div class="helper-card"><div class="avatar md">${avatarHtml(helperProfile)}</div><div class="t"><b>${esc(name)}${vb(helperProfile,true)}</b>
      <span>${repLine(helperProfile,rp)}${car?" · "+esc(car):""}</span>
      ${v.plate?`<span class="plate">${esc(v.plate)}</span>`:""}${badgesHtml(rp,helperProfile)}</div></div>`;}
  else $("#act-helper").innerHTML=countersHtml();
  if(st>=2&&helperProfile&&Array.isArray(helperProfile.gear)&&helperProfile.gear.length){const miss=missingGear(ht.id,helperProfile.gear);
    if(miss.length)$("#act-helper").insertAdjacentHTML("beforeend",`<div class="warn" style="margin-top:10px">${IC.info}<span>${esc(t("mayNeed",{gear:gearNames(miss)[0].toLowerCase()}))}</span></div>`);}
  /* timeline */
  const steps=[["stSentT","stSentS"],["stAcceptT","stAcceptS"],["stWayT","stWayS"],["stArriveT","stArriveS"],["stDoneT","stDoneS"]];
  $("#timeline").innerHTML=steps.map((s,i)=>{const n=i+1,cls=n<st?"done":n===st?"now":"";
    return `<li class="${cls}"><span class="b">${n<st?IC.check:""}</span><span class="l"><b>${esc(t(s[0]))}</b>${n<=st+1?`<span>${esc(t(s[1],{name:name||"A helper"}))}</span>`:""}</span></li>`;}).join("");
  /* actions */
  const canDone=false;   /* only the Mate marks the job done; the driver is told when it is */   /* if they already said done, the question box below has the button */
  const doneMarked=!!(active.done_by_requester_at||active.done_by_helper_at);
  const acts=[doneMarked?"":`<button class="btn ghost" id="act-cancel">${esc(t("cancel"))}</button>`,`<button class="btn ghost" id="act-map"><span style="width:20px;height:20px">${IC.map}</span>${esc(t("showMap"))}</button>`];
  $("#act-actions").innerHTML=acts.join("");$("#act-actions").classList.toggle("one",doneMarked);
  $("#act-donebtn").innerHTML=canDone?`<button class="btn done-big" id="act-done-btn">${IC.check}<span>${esc(t("markDone"))}</span></button>`:"";
  if($("#act-cancel"))$("#act-cancel").onclick=()=>openCancel(false);
  if($("#act-done-btn"))$("#act-done-btn").onclick=()=>markDone(false);
  $("#act-done").innerHTML=doneBoxHtml(active,"requester",name);
  if(active.status==="accepted")startMatch();renderContact();
  if($("#act-map"))$("#act-map").onclick=()=>{if(isPhone()&&$("#panel").classList.contains("can-peek"))setSheet("peek",false);setTimeout(fitActive,60);};
  $("#act-info").innerHTML=`<div class="menu-list" style="padding:0 15px"><div class="kv"><span>${esc(t("hdRef"))}</span><b>${esc(refId(active.id))}</b></div><div class="kv"><span>${esc(t("yourOffer").charAt(0)+t("yourOffer").slice(1).toLowerCase())}</span><b>${esc(money(active.offer_amount))}</b></div>
    ${active.note?`<div class="kv"><span>Note</span><b style="font-weight:500">${esc(active.note)}</b></div>`:""}</div>
    <p class="note-pay" style="margin-top:12px">${IC.info}<span>${esc(t("payNotice"))}</span></p>`;
  updateLocateFab();}
let cancelReason=null,cancelHelper=false;
function openCancel(helperMode){cancelReason=null;cancelHelper=!!helperMode;const list=(cancelHelper?S.helperCancelReasons:S.cancelReasons)||[];
  $("#sh-cancel h2").textContent=cancelHelper?t("helperCancelTitle"):t("cancelTitle");
  $("#sh-cancel p.muted").textContent=cancelHelper?t("helperCancelWhy"):t("cancelWhy");
  $("#cancel-reasons").innerHTML=list.map(r=>`<button class="chip" data-r="${esc(r)}">${esc(r)}</button>`).join("");
  $$("#cancel-reasons .chip").forEach(b=>b.onclick=()=>{cancelReason=b.dataset.r;$$("#cancel-reasons .chip").forEach(x=>x.classList.toggle("on",x===b));});
  $("#cancel-note").value="";$("#cancel-note").placeholder=t("cancelNotePh");showSheet("sh-cancel");}
async function confirmCancel(){const btn=$("#btn-cancel-confirm");
  if(cancelHelper&&job){btn.disabled=true;
    try{const {data,error}=await sb.rpc("helper_cancel_request",{p_id:job.id,p_reason:cancelReason||"Other",p_note:$("#cancel-note").value.trim()||null});
      const row=Array.isArray(data)?data[0]:data;if(error||!row)throw error||new Error("x");
      hideSheet();endJob(t("helperCancelled2"));}catch(e){toast(t(/marked done/.test(String(e&&e.message))?"cantCancelDone":"cancelFailed"),"err");}finally{btn.disabled=false;}return;}
  if(!active)return;btn.disabled=true;
  try{const {data,error}=await sb.rpc("cancel_help_request",{p_id:active.id,p_reason:cancelReason||"Other",p_note:$("#cancel-note").value.trim()||null});
    const row=Array.isArray(data)?data[0]:data;
    if(error||!row||row.status!=="cancelled")throw error||new Error("not cancelled");
    hideSheet();stopActive();
  }catch(e){toast(t(/marked done/.test(String(e&&e.message))?"cantCancelDone":"cancelFailed"),"err");}
  finally{btn.disabled=false;}}
/* "Not yet": clear the other person's done mark (Cancel comes back), then open the chat to talk it over */
async function notDoneYet(isJob){const r=isJob?job:active;if(!r)return;
  try{const {data,error}=await sb.rpc("not_done_yet",{p_request:r.id});
    if(!error&&data){if(isJob&&job&&job.id===data.id){job={...job,...data};renderJob();}
      else if(!isJob&&active&&active.id===data.id){active={...active,...data};renderActive();}}}catch(e){}
  stopAlert();openChat();}
async function markDone(skipAsk){if(!active)return;
  if(!skipAsk&&!(await ask(t("doneTitle"),t("doneText"),t("doneYes"),t("notYet"))))return;
  try{const row=await confirmDoneFor(active,(helperProfile&&helperProfile.first_name)||"");
    if(row.status==="resolved")finishActive();else{active={...active,...row};renderActive();}}
  catch(e){toast(t("tryAgain"),"err");}}
function finishActive(byOther){if(!active)return;const id=active.id,other=active.helper_id,person=helperProfile;
  const nm=(person&&person.first_name)||t("yourHelper"),rated=lsGet("rated:"+id)==="1";
  if(byOther&&!active.done_by_requester_at){alertTone();if(rated||!other)toast(t("doneByOther",{name:nm}));}
  stopActive();if(other)setTimeout(()=>openRating(id,other,person,"requester",byOther?{doneBy:nm}:{}),400);}

/* ---------- history ---------- */
let histRows=[];const RATE_EDIT_MS=3*24*3600e3;   /* a rating can be changed for 3 days after the help (supabase-v3-ratings.sql) */
/* a short reference anyone can quote: RM- and the first 8 characters of the request id */
function refId(id){return "RM-"+String(id||"").replace(/-/g,"").slice(0,8).toUpperCase();}
function whenTxt(ts){if(!ts)return "";const d=new Date(ts);return d.toLocaleDateString(undefined,{month:"short",day:"numeric",year:"numeric"})+", "+d.toLocaleTimeString([],{hour:"numeric",minute:"2-digit"});}
async function openHistDetail(id){const r=histRows.find(x=>x.id===id);if(!r)return;
  const iHelped=r.helper_id===user.id,other=iHelped?r.requester_id:r.helper_id;
  const stTxt={open:t("stOpen"),accepted:t("stAccepted"),resolved:t("stResolved"),cancelled:t("stCancelled")};
  $("#hd-title").innerHTML=`${esc(r.help_type)}<span class="hd-status${r.status==="resolved"?" ok":""}">${esc(stTxt[r.status]||r.status)}</span>`;
  const draw=(person)=>{const kv=(k,v)=>v?`<div class="kv"><span>${esc(k)}</span><b style="font-weight:550">${esc(v)}</b></div>`:"";
    const arrivedMin=r.arrived_at&&r.accepted_at?Math.max(1,Math.round((new Date(r.arrived_at)-new Date(r.created_at))/60000)):null;
    const end=r.closed_at||(r.status==="resolved"?(r.done_by_helper_at||r.done_by_requester_at):null);
    $("#hd-body").innerHTML=`<div class="hd-ref"><div><span class="tiny faint" style="display:block">${esc(t("hdRef"))}</span><b>${esc(refId(r.id))}</b></div><button class="btn ghost slim" id="hd-copy">${esc(t("hdCopy"))}</button></div>
      ${other?`<div class="hd-person"><div class="avatar sm">${avatarHtml(person||{})}</div><div class="t"><span class="tiny faint">${esc(iHelped?t("hdAskedBy"):t("hdHelpedBy"))}</span><b>${esc((person&&person.first_name)||"…")}</b></div></div>`
        :`<p class="small muted" style="margin:0 0 12px">${esc(t("hdNoHelper"))}</p>`}
      <div class="menu-list" style="padding:0 14px">
        ${kv(r.helper_id?t("hdPrice"):t("hdOffered"),money(r.offer_amount))}
        ${kv(t("hdRequested"),whenTxt(r.created_at))}
        ${kv(t("hdAccepted"),whenTxt(r.accepted_at))}
        ${kv(t("hdArrived"),whenTxt(r.arrived_at))}
        ${kv(r.status==="cancelled"?t("hdCancelled"):t("hdFinished"),whenTxt(end))}
        ${kv(t("hdReason"),r.status==="cancelled"?r.cancel_reason:"")}
      </div>
      ${arrivedMin?`<p class="small muted" style="margin:10px 2px 0">${esc(t("hdArrivedIn",{n:arrivedMin}))}</p>`:""}
      <p class="tiny faint" style="margin:12px 2px">${esc(t("hdRefNote"))}</p>
      ${other?`<button class="btn ghost" id="hd-report">${esc(t("hdReport"))}</button>`:""}`;
    $("#hd-copy").onclick=async()=>{try{await navigator.clipboard.writeText(refId(r.id));toast(t("hdCopied"));}catch(e){toast(refId(r.id));}};
    if($("#hd-report"))$("#hd-report").onclick=()=>openReport(other,(person&&person.first_name)||"",r.id);};
  draw(null);showSheet("sh-histdetail");
  if(other){let person=null,mine=null;
    const [pr,rd]=await Promise.all([sb.from("profiles").select(PUB_COLS).eq("id",other).maybeSingle().then(x=>x,()=>({})),
      r.status==="resolved"?sb.from("rating_details").select("*").eq("request_id",r.id).eq("rater_id",user.id).maybeSingle().then(x=>x,()=>({})):Promise.resolve({})]);
    person=(pr&&pr.data)||{first_name:"Someone"};mine=(rd&&rd.data)||null;
    if(openSheet!=="sh-histdetail")return;draw(person);
    if(r.status!=="resolved")return;
    const ended=new Date(r.closed_at||r.done_by_helper_at||r.done_by_requester_at||r.accepted_at||r.created_at).getTime(),until=ended+RATE_EDIT_MS,canEdit=Date.now()<until;
    const name=person.first_name||"";const stars=n=>"★".repeat(n)+"☆".repeat(5-n);
    let h="";
    if(mine)h=`<div class="hd-rate"><div><span class="tiny faint" style="display:block">${esc(t("hdYourRating"))}</span><span class="st">${stars(Number(mine.stars)||0)}</span></div>${canEdit?`<button class="btn ghost slim" id="hd-rate">${esc(t("hdChangeRating"))}</button>`:""}</div>
      ${canEdit?`<p class="tiny faint" style="margin:0 2px 8px">${esc(t("hdChangeUntil",{d:whenTxt(until)}))}</p>`:""}`;
    else if(canEdit)h=`<div class="hd-rate"><span class="small">${esc(t("hdNotRated",{name}))}</span><button class="btn slim" id="hd-rate">${esc(t("hdRateNow",{name}))}</button></div>`;
    if(h){$("#hd-body .menu-list").insertAdjacentHTML("afterend",h);
      if($("#hd-rate"))$("#hd-rate").onclick=()=>openRating(r.id,other,person,iHelped?"helper":"requester",{edit:mine,fromHistory:true});}}}
async function loadHistoryCount(){try{const {count}=await sb.from("help_requests").select("id",{count:"exact",head:true})
    .or(`requester_id.eq.${user.id},helper_id.eq.${user.id}`);historyCount=count||0;renderHome();}catch(e){}}
function histRowHtml(r){const ht=typeFor(r.help_type),d=new Date(r.created_at),helped=r.helper_id===user.id;
  const stTxt={open:t("stOpen"),accepted:t("stAccepted"),resolved:t("stResolved"),cancelled:t("stCancelled")};
  return `<button class="hist-row st-${esc(r.status)}" type="button" data-hid="${esc(r.id)}"><span class="hr-ic ${helped?"helped":""}">${IC[ht.ic]||IC.info}</span>
    <span class="hr-t"><b>${esc(r.help_type)}</b><small>${esc(helped?t("histHelped"):t("histAsked"))}, ${esc(d.toLocaleDateString([],{weekday:"short",month:"short",day:"numeric"}))} at ${esc(d.toLocaleTimeString([],{hour:"numeric",minute:"2-digit"}))}</small></span>
    <span class="hr-v"><b>${esc(money(r.offer_amount))}</b><small class="hr-st">${esc(stTxt[r.status]||r.status)}</small></span></button>`;}
function openHistory(){showSheet("sh-history");renderHistory();}
async function renderHistory(){const list=$("#history-list");if(!histRows.length)list.innerHTML=`<div class="hist-empty"><span class="spin"></span></div>`;
  try{const {data,error}=await sb.from("help_requests").select("*")
      .or(`requester_id.eq.${user.id},helper_id.eq.${user.id}`).order("created_at",{ascending:false}).limit(100);
    if(error)throw error;histRows=data||[];
    if(!histRows.length){$("#hist-sum").innerHTML="";list.innerHTML=`<div class="hist-empty">${esc(t("acctNoJobs"))}</div>`;return;}
    const asked=histRows.filter(r=>r.requester_id===user.id),helped=histRows.filter(r=>r.helper_id===user.id);
    const sum=(rs)=>rs.filter(r=>r.status==="resolved").reduce((a,r)=>a+Math.max(0,Number(r.offer_amount)||0),0);
    $("#hist-sum").innerHTML=`<div><b>${asked.length}</b><span>${esc(t("histAsked"))}</span></div><div><b>${helped.length}</b><span>${esc(t("histHelped"))}</span></div>`+
      (helped.length?`<div><b id="hs-money">${esc(money(sum(helped)))}</b><span>${esc(t("acctEarnedShort"))}</span></div>`:`<div><b id="hs-money">${esc(money(sum(asked)))}</b><span>${esc(t("acctPaidShort"))}</span></div>`);
    /* totals over every job, not only the latest 100 shown in the list */
    sb.rpc("my_totals").then(({data})=>{if(!data)return;const c=$$("#hist-sum b");if(c[0])c[0].textContent=data.asked;if(c[1])c[1].textContent=data.helped;
      const m=$("#hs-money");if(m)m.textContent=money(helped.length?data.earned:data.paid);}).catch(()=>{});
    const groups=[];histRows.forEach(r=>{const d=new Date(r.created_at),k=d.toLocaleDateString([],{month:"long",year:"numeric"});
      let g=groups[groups.length-1];if(!g||g.k!==k){g={k,rows:[]};groups.push(g);}g.rows.push(r);});
    list.innerHTML=groups.map(g=>`<section class="hist-month"><h3>${esc(g.k)}</h3><div class="hist-group">${g.rows.map(histRowHtml).join("")}</div></section>`).join("");
    $$("#history-list [data-hid]").forEach(b=>b.onclick=()=>openHistDetail(b.dataset.hid));
  }catch(e){list.innerHTML=`<div class="hist-empty">${esc(t("tryAgain"))}</div>`;}}

/* ---------- account + profile pages ---------- */
async function openMenu(){showSheet("sh-menu");
  const p=profile||{},st=$("#acct-stats");
  const cell=(v,l)=>`<div><b>${esc(v)}</b><span>${esc(l)}</span></div>`;
  st.innerHTML=`<div><b>${p.rating!=null?Number(p.rating).toFixed(1)+' <i class="star">★</i>':"–"}</b><span>${esc(t("acctRating"))}</span></div>`+cell(p.helps_given||0,t("acctHelped"))+cell(historyCount!=null?historyCount:"–",t("acctJobs"));
  const box=$("#acct-last");
  if(!box.querySelector("[data-hid]"))box.innerHTML=histRows[0]?histRowHtml(histRows[0]):`<div class="hist-empty"><span class="spin"></span></div>`;
  try{const {data}=await sb.from("help_requests").select("*").or(`requester_id.eq.${user.id},helper_id.eq.${user.id}`).order("created_at",{ascending:false}).limit(1);
    const r=data&&data[0];
    if(!r){box.innerHTML=`<div class="hist-empty">${esc(t("acctNoJobs"))}</div>`;$("#mm-history").classList.add("hidden");return;}
    if(!histRows.find(x=>x.id===r.id))histRows=[r,...histRows];
    box.innerHTML=histRowHtml(r);$("#mm-history").classList.remove("hidden");
    $$("#acct-last [data-hid]").forEach(b=>b.onclick=()=>openHistDetail(b.dataset.hid));}
  catch(e){box.innerHTML="";}}
async function openMyProfile(){showSheet("sh-myprofile");const p=profile||{};
  $("#prof-avatar").innerHTML=avatarHtml(p);$("#prof-name").innerHTML=esc(p.first_name||"")+vb(p,true);
  $("#prof-since").textContent=p.created_at?t("memberSince",{d:new Date(p.created_at).toLocaleDateString([],{month:"long",year:"numeric"})}):"";
  const rr=$("#prof-rating");
  const paint=(rep)=>{if(rep===undefined){rr.innerHTML=p.rating!=null?`<b>${Number(p.rating).toFixed(1)}</b><span class="stars">${"★".repeat(Math.round(p.rating))}<i>${"★".repeat(5-Math.round(p.rating))}</i></span>`:`<span class="spin"></span>`;return;}
    const n=rep&&rep.ratings||0;
    rr.innerHTML=p.rating!=null&&n?`<b>${Number(p.rating).toFixed(1)}</b><span class="stars">${"★".repeat(Math.round(p.rating))}<i>${"★".repeat(5-Math.round(p.rating))}</i></span><small>${esc(n===1?t("ratingFrom1"):t("ratingFrom",{n}))}</small>`
      :`<small>${esc(t("noRatingYet"))}</small>`;
    $("#prof-badges").innerHTML=rep?badgesHtml(rep,p):"";};
  paint(undefined);try{const rep=await reputation(user.id);paint(rep);}catch(e){paint(null);}
  $("#prof-week-sec").classList.toggle("hidden",!isHelper());weekAt=0;renderWeek();loadWeek();loadProfNotes();}
async function loadProfNotes(){const sec=$("#prof-notes-sec"),box=$("#prof-notes");
  try{const {data}=await sb.from("rating_details").select("stars,note,created_at").eq("ratee_id",user.id).not("note","is",null).order("created_at",{ascending:false}).limit(20);
    const notes=(data||[]).filter(n=>n.note);sec.classList.toggle("hidden",!notes.length);
    box.innerHTML=notes.map(n=>`<div class="note-row"><span class="note-stars">${"★".repeat(Math.max(0,Math.min(5,n.stars||0)))}</span><p>${esc(n.note)}</p><small>${esc(ago(n.created_at))}</small></div>`).join("");}
  catch(e){sec.classList.add("hidden");}}
/* back returns to the page you came from; a page opened from the map goes back to the map */
function goBackTo(id){let from=pageFrom[openSheet];if(from&&(from===openSheet||pageFrom[from]===openSheet))from=null;if(from===null){hideSheet();return;}if(from)id=from;
  goingBack=true;try{goTo(id);}finally{goingBack=false;}}
/* close a form and land back on the page it was opened from (or the map) */
function closeToPrev(){const f=pageFrom[openSheet];if(!f){hideSheet();return;}goingBack=true;try{goTo(f);}finally{goingBack=false;}}
function goTo(id){if(id==="sh-history")openHistory();else if(id==="sh-menu")openMenu();else if(id==="sh-myprofile")openMyProfile();
  else if(id==="sh-help")openHelp();else showSheet(id);}
/* swipe in from the left edge of a page to go back */
document.addEventListener("scroll",e=>{const pg=e.target;if(!pg||!pg.classList||!pg.classList.contains("page"))return;const bar=pg.querySelector(":scope>.page-bar");if(bar)bar.classList.toggle("scrolled",pg.scrollTop>4);},true);
(function edgeBack(){let sh=null,x0=0,y0=0,dx=0;
  document.addEventListener("touchstart",e=>{const pg=e.target.closest(".sheet.page.on");if(!pg||e.touches[0].clientX>28){sh=null;return;}
    sh=pg;x0=e.touches[0].clientX;y0=e.touches[0].clientY;dx=0;},{passive:true});
  document.addEventListener("touchmove",e=>{if(!sh)return;dx=e.touches[0].clientX-x0;const dy=Math.abs(e.touches[0].clientY-y0);
    if(dy>dx&&dx<20){sh=null;return;}if(dx>0){sh.style.transition="none";sh.style.transform=`translateX(${dx}px)`;if(e.cancelable)e.preventDefault();}},{passive:false});
  document.addEventListener("touchend",()=>{if(!sh)return;const pg=sh;sh=null;pg.style.transition="";pg.style.transform="";
    if(dx>90){const b=pg.querySelector("#mate-back,.page-bar [data-page-back],.page-bar [data-help-back],.page-bar [data-close],.sheet-head [data-help-back]");if(b)b.click();}});})();

/* =====================================================================
   Stage 2: the helper side
   ===================================================================== */
const GEAR=["cables","jumppack","jack","compressor","fuelcan","strap","lockout"];
/* gear a help type needs: any one of the list is enough */
const GEAR_NEEDS={battery:["cables","jumppack"],tire:["jack"],fuel:["fuelcan"],lockout:["lockout"],tow:["strap"]};
const GEAR_FIRST_MS=60000;     /* for a minute, the alert goes only to helpers who offer that kind of help */
let helperState={on:false,until:null,forever:false},availBusy=false,durPick="0";
let openReqs=[],seenReqs=new Set(),selReq=null,reqMarkers=[],counterRow=null,counterPoll=null,sqlV2=null;
let job=null,jobPerson=null,jobRoute=null,jobRouteAt=0,reqCounters=[];

function isHelper(){return !!(profile&&(profile.is_helper||lsGet("helper:"+(user&&user.id))==="1"))&&mateOk();}
function myGear(){if(profile&&Array.isArray(profile.gear)&&profile.gear.length)return profile.gear;
  try{return JSON.parse(lsGet("gear:"+(user&&user.id),"[]"));}catch(e){return [];}}
function myTypes(){if(profile&&Array.isArray(profile.help_types)&&profile.help_types.length)return profile.help_types;
  try{const l=JSON.parse(lsGet("types:"+(user&&user.id),"[]"));if(l.length)return l;}catch(e){}
  return HELP_TYPES.filter(h=>h.id!=="other").map(h=>h.id);}
function gearNames(ids){const g=S.gear||{};return ids.map(i=>g[i]||i);}
function gearText(ids){const n=gearNames(ids);return n.length>1?n.slice(0,-1).join(", ")+" or "+n[n.length-1]:n[0]||"";}
function missingGear(typeId,gear){const need=GEAR_NEEDS[typeId];if(!need)return [];
  return need.some(g=>(gear||[]).includes(g))?[]:need;}
function approxLL(pos){return [Math.round(pos[0]/0.005)*0.005,Math.round(pos[1]/0.005)*0.005];}
function isMissingColumn(e){return e&&/column|schema cache|PGRST204|42703/i.test(String(e.message||e.code||""));}
function isMissingFn(e){return e&&/function|PGRST202|42883|Could not find/i.test(String(e.message||e.code||""));}

/* ---------- helper profile ---------- */
async function openHelperSetup(){go("helper");
  $("#hp-make").placeholder=t("makePh");$("#hp-colour").placeholder=t("colourPh");$("#hp-plate").placeholder=t("platePh");
  const types=myTypes(),gear=myGear();
  $("#hp-types").innerHTML=HELP_TYPES.filter(h=>h.id!=="other").map(h=>`<button class="chip${types.includes(h.id)?" on":""}" data-v="${h.id}">${esc(h.db)}</button>`).join("");
  $("#hp-gear").innerHTML=GEAR.map(g=>`<button class="chip${gear.includes(g)?" on":""}" data-v="${g}">${esc((S.gear||{})[g]||g)}</button>`).join("");
  $$("#hp-types .chip,#hp-gear .chip").forEach(b=>b.onclick=()=>b.classList.toggle("on"));
  $("#hp-confirm").checked=isHelper();hpClearNeed();
  try{const {data}=await sb.rpc("get_my_vehicle");const v=(Array.isArray(data)?data[0]:data)||{};
    if(!$("#hp-make").value)$("#hp-make").value=v.make||"";if(!$("#hp-colour").value)$("#hp-colour").value=v.colour||"";
    if(!$("#hp-plate").value)$("#hp-plate").value=v.plate||"";}catch(e){}}
/* missing-item warning: outline the item, say what's missing right under it, bring it into view */
function hpClearNeed(){$$("#v-helper .need").forEach(x=>x.classList.remove("need","shake"));const n=$("#hp-need");if(n)n.remove();setStatus("#hp-status","");}
function hpNeed(el,key){if(!el)return;el.classList.remove("shake");void el.offsetWidth;el.classList.add("need","shake");
  const n=document.createElement("div");n.id="hp-need";n.className="need-note";n.setAttribute("role","alert");n.textContent=t(key);el.after(n);
  el.scrollIntoView({behavior:"smooth",block:"center"});
  const clear=()=>{el.classList.remove("need","shake");n.remove();};
  el.addEventListener("input",clear,{once:true});el.addEventListener("change",clear,{once:true});
  if(key==="needType")el.addEventListener("click",e=>{if(e.target.closest(".chip"))clear();},{once:true});}
async function saveHelper(){
  const make=$("#hp-make").value.trim(),colour=$("#hp-colour").value.trim(),plate=$("#hp-plate").value.trim().toUpperCase();
  const types=$$("#hp-types .chip.on").map(b=>b.dataset.v),gear=$$("#hp-gear .chip.on").map(b=>b.dataset.v),free=false;
  hpClearNeed();
  if(!make||!colour||!plate){hpNeed($("#hp-make").closest(".field"),"needCar");return;}
  if(!types.length){hpNeed($("#hp-types").closest(".field"),"needType");return;}
  if(!$("#hp-confirm").checked){hpNeed($("#hp-confirm").closest(".check"),"needLicence");return;}
  const btn=$("#btn-hp-save");btn.disabled=true;
  try{
    const veh=await sb.rpc("save_my_vehicle",{p_make:make.slice(0,60),p_colour:colour.slice(0,30),p_plate:plate.slice(0,12)});
    if(veh.error)throw veh.error;
    const helpOffered=types.map(id=>HELP_TYPES.find(h=>h.id===id).db);
    let up=await sb.from("profiles").update({is_helper:true,help_types:types,gear,free_help:free,
      helper_confirmed_at:new Date().toISOString(),help_offered:helpOffered}).eq("id",user.id);
    let local=false;
    if(up.error&&isMissingColumn(up.error)){local=true;sqlV2=false;
      up=await sb.from("profiles").update({help_offered:helpOffered}).eq("id",user.id);}
    if(up.error)throw up.error;
    await loadProfile();
    lsSet("helper:"+user.id,"1");lsSet("gear:"+user.id,JSON.stringify(gear));lsSet("types:"+user.id,JSON.stringify(types));lsSet("free:"+user.id,free?"1":"0");
    if(local)toast(t("helperSavedLocal"));go("home");
  }catch(e){setStatus("#hp-status",authError(e),"err");}
  finally{btn.disabled=false;}}

/* ---------- becoming a Mate: intro, three steps, then review status or the Mate profile ---------- */
let mate=null,mateStep="intro",mateEdit=false,mateDocs={licence:null,selfie:null,insurance:null},mateSel={types:[],gear:[],free:false},mateDocKind=null,mateBusy=false,mateAgreed=false;
const MATE_DOCS=[["licence","mateDocLicence","mateDocLicenceSub","doc"],["selfie","mateDocSelfie","mateDocSelfieSub","user"],["insurance","mateDocIns","mateDocInsSub","shield"]];
/* verified Mates: a green check next to their name; "full" also writes "Verified" */
function vb(p,full){return p&&p.verified?`<span class="vbadge${full?" full":""}" title="${esc(t("vbTitle"))}" aria-label="${esc(t("vbTitle"))}">${IC.check}${full?`<span>${esc(t("vbShort"))}</span>`:""}</span>`:"";}
function isPdfDoc(d){return /^data:application\/pdf/.test(d||"");}
function mateStatus(){return mate&&mate.status||null;}
/* null = the database update isn't there yet: behave as before */
function mateOk(){const s=mateStatus();return s===null||s==="approved"||s==="legacy";}
async function loadMate(){try{const {data,error}=await sb.rpc("my_mate_status");if(error)throw error;mate=data||null;}catch(e){mate=null;}
  renderMateTile();renderAvail();renderHome();
  /* first time we see an approval: show the Mate profile with a welcome */
  if(mate&&mate.status==="approved"&&lsGet("mateWelcome:"+user.id)!=="1"){lsSet("mateWelcome:"+user.id,"1");
    if(!openSheet&&view==="home"&&!active&&!job)setTimeout(()=>openMate("welcome"),900);}}
function renderMateTile(){const v=$("#tile-helper .v");if(!v)return;const s=mateStatus();
  v.textContent=s===null?(isHelper()?t("tileHelperOn"):t("tileHelperV")):
    mate.pending?t("mateTilePending"):s==="approved"?t("mateTileApproved"):s==="legacy"?t("mateTileLegacy"):s==="rejected"?t("mateTileRejected"):t("mateTileNone");}
function openMate(why){showSheet("sh-mate");mateEdit=false;
  const s=mateStatus();
  mateSel={types:myTypes().slice(),gear:myGear().slice(),free:false};
  mateStep=mate&&mate.pending?"pending":(s==="approved"||s==="legacy"||(s===null&&isHelper()))?"profile":"intro";
  mateWelcome=why==="welcome";renderMate();$("#sh-mate").scrollTop=0;}
let mateWelcome=false;
function mateBack(){
  if(mateStep===2||mateStep===3){mateStep--;renderMate();return;}
  if(mateStep===1){mateStep=mateEdit?(mate&&mate.pending?"pending":"profile"):"intro";mateEdit=false;renderMate();return;}
  goBackTo("sh-myprofile");}
function chipRow(list,sel,label){return list.map(([v,txt])=>`<button class="chip${sel.includes(v)?" on":""}" type="button" data-v="${esc(v)}" aria-pressed="${sel.includes(v)}">${esc(txt)}</button>`).join("");}
const typeList=()=>HELP_TYPES.filter(h=>h.id!=="other").map(h=>[h.id,h.db]);
const gearList=()=>GEAR.map(g=>[g,(S.gear||{})[g]||g]);
function mateHelpFields(){return `
  <div class="field"><label>${esc(t("canHelpWith"))}</label><div class="chips mate-chips" id="mt-types">${chipRow(typeList(),mateSel.types)}</div></div>
  <div class="field"><label>${esc(t("gearCarry"))}</label><div class="chips mate-chips" id="mt-gear">${chipRow(gearList(),mateSel.gear)}</div></div>`;}
function wireHelpFields(){
  $$("#mt-types .chip").forEach(b=>b.onclick=()=>{const on=b.classList.toggle("on");b.setAttribute("aria-pressed",on);
    mateSel.types=$$("#mt-types .chip.on").map(x=>x.dataset.v);const n=$("#mt-need");if(n)n.remove();});
  $$("#mt-gear .chip").forEach(b=>b.onclick=()=>{const on=b.classList.toggle("on");b.setAttribute("aria-pressed",on);mateSel.gear=$$("#mt-gear .chip.on").map(x=>x.dataset.v);});
  const f=$("#mt-free");if(f)f.onchange=()=>{mateSel.free=f.checked;};}
function mateNeed(el,key){if(!el)return;const old=$("#mt-need");if(old)old.remove();
  const n=document.createElement("div");n.id="mt-need";n.className="need-note";n.setAttribute("role","alert");n.textContent=t(key);
  el.classList.remove("shake");void el.offsetWidth;el.classList.add("shake");el.after(n);el.scrollIntoView({behavior:"smooth",block:"center"});}
function renderMate(){const body=$("#mate-body"),foot=$("#mate-foot"),stepEl=$("#mate-step");
  const num=typeof mateStep==="number"&&!mateEdit;
  stepEl.textContent=num?t("mateStepOf",{n:mateStep}):"";
  stepEl.innerHTML=num?`<span class="dots">${[1,2,3].map(i=>`<i class="${i<=mateStep?"on":""}"></i>`).join("")}</span>${esc(t("mateStepOf",{n:mateStep}))}`:"";
  const s=mateStatus();let h="",f="";
  if(mateStep==="intro"){
    const note=s==="rejected"?`<div class="mate-note warn">${IC.info}<span>${esc(mate.reason?t("mateRejectedNote",{reason:mate.reason}):t("mateRejectedNoReason"))}</span></div>`:
      s==="legacy"?`<div class="mate-note">${IC.shield}<span>${esc(t("mateLegacyNote"))}</span></div>`:"";
    const need=[["doc","mateNeedLicence","mateNeedLicenceSub"],["user","mateNeedSelfie","mateNeedSelfieSub"],["shield","mateNeedIns","mateNeedInsSub"],["clock","mateNeedTime","mateNeedTimeSub"]];
    h=`<div class="mate-hero"><span class="mh-ic">${IC.handshake}</span><h1 class="pg-title">${esc(t("mateIntroTitle"))}</h1><p>${esc(t("mateIntroSub"))}</p></div>${note}
      <section class="pg-sec"><div class="pg-sec-h"><h3>${esc(t("mateNeedH"))}</h3></div><div class="menu-list mate-need">${need.map(([ic,a,b])=>`<div class="menu-item"><span class="mn-ic">${IC[ic]||""}</span><span class="t"><b>${esc(t(a))}</b><small>${esc(t(b))}</small></span></div>`).join("")}</div></section>
      <section class="pg-sec"><div class="pg-sec-h"><h3>${esc(t("mateHowH"))}</h3></div><ol class="mate-how">${["mateHow1","mateHow2","mateHow3","mateHow4"].map(k=>`<li>${esc(t(k))}</li>`).join("")}</ol></section>
      <p class="mate-privacy">${IC.lock}<span>${esc(t("matePrivacy"))}</span></p>`;
    f=`<button class="btn" id="mt-go"><span>${esc(s==="rejected"?t("mateTryAgain"):s==="legacy"?t("mateGetVerified"):t("mateStart"))}</span></button>`;}
  else if(mateStep===1){
    h=`<h1 class="pg-title">${esc(t("mateS1Title"))}</h1><p class="muted small">${esc(t("mateS1Sub"))}</p>${mateHelpFields()}`;
    f=`<button class="btn" id="mt-go"><span>${esc(mateEdit?t("mateSaveChanges"):t("mateContinue"))}</span></button>`;}
  else if(mateStep===2){
    h=`<h1 class="pg-title">${esc(t("mateS2Title"))}</h1><p class="muted small">${esc(t("mateS2Sub"))}</p>
      <div class="mate-docs" id="mt-docs">${MATE_DOCS.map(([k,a,b,ic])=>{const ph=mateDocs[k];
        return `<button class="mate-doc${ph?" has":""}" type="button" data-doc="${k}">
          <span class="md-thumb${ph&&isPdfDoc(ph)?" pdf":""}">${ph?(isPdfDoc(ph)?IC.doc+"<i>PDF</i>":`<img src="${esc(ph)}" alt="">`):IC[ic]}</span>
          <span class="t"><b>${esc(t(a))}</b><small>${esc(t(b))}</small></span>
          <span class="md-act">${ph?IC.check+esc(t("mateRetake")):esc(k==="selfie"?t("mateTakeSelfie"):t("mateAddPhoto"))}</span></button>`;}).join("")}</div>
      <p class="mate-privacy">${IC.lock}<span>${esc(t("matePrivacy"))}</span></p>`;
    f=`<button class="btn" id="mt-go"><span>${esc(t("mateContinue"))}</span></button>`;}
  else if(mateStep===3){
    const tn=mateSel.types.map(id=>(HELP_TYPES.find(x=>x.id===id)||{}).db).filter(Boolean),gn=gearNames(mateSel.gear);
    h=`<h1 class="pg-title">${esc(t("mateS3Title"))}</h1><p class="muted small">${esc(t("mateS3Sub"))}</p>
      <div class="menu-list mate-sum">
        <button class="menu-item" type="button" data-step="1"><span class="t"><small>${esc(t("mateHelpsWith"))}</small><b>${esc(tn.join(", "))}</b></span><span class="go">${IC.back}</span></button>
        <button class="menu-item" type="button" data-step="1"><span class="t"><small>${esc(t("mateGearLbl"))}</small><b>${esc(gn.length?gn.join(", "):t("mateNoGear"))}</b></span><span class="go">${IC.back}</span></button>
        <button class="menu-item" type="button" data-step="2"><span class="t"><small>${esc(t("mateIdPhotos"))}</small><span class="mate-thumbs">${MATE_DOCS.map(([k])=>isPdfDoc(mateDocs[k])?`<span class="pdf">${IC.doc}<i>PDF</i></span>`:`<img src="${esc(mateDocs[k]||"")}" alt="">`).join("")}</span></span><span class="go">${IC.back}</span></button>
      </div>
      <label class="check" id="mt-agree-row"><input type="checkbox" id="mt-agree"${mateAgreed?" checked":""}><span>${esc(t("mateAgree"))}</span></label>`;
    f=`<button class="btn" id="mt-go"><span>${esc(t("mateSend"))}</span></button>`;}
  else if(mateStep==="pending"){
    const when=mate&&mate.submitted_at?whenTxt(mate.submitted_at):"";
    h=`<div class="mate-hero"><span class="mh-ic wait">${IC.clock}</span><h1 class="pg-title">${esc(t("matePendingTitle"))}</h1><p>${esc(t("matePendingSub"))}</p></div>
      ${s==="legacy"?`<div class="mate-note">${IC.check}<span>${esc(t("matePendingLegacy"))}</span></div>`:""}
      <ol class="mate-tl"><li class="done"><b>${esc(t("mateTlSent"))}</b><small>${esc(when)}</small></li>
        <li class="now"><b>${esc(t("mateTlReview"))}</b><small>${esc(t("mateTlReviewSub"))}</small></li>
        <li><b>${esc(t("mateTlDone"))}</b><small>${esc(t("mateTlDoneSub"))}</small></li></ol>
      <div class="menu-list"><button class="menu-item" type="button" id="mt-edit">${IC.handshake}<span class="t">${esc(t("mateEditHelp"))}</span><span class="go">${IC.back}</span></button></div>`;}
  else if(mateStep==="profile"){
    const ok=s==="approved"||(profile&&profile.verified);
    h=`${mateWelcome?`<div class="mate-hero"><span class="mh-ic ok">${IC.check}</span><h1 class="pg-title">${esc(t("mateWelcomeTitle"))}</h1><p>${esc(t("mateWelcomeSub"))}</p></div>`:
        `<h1 class="pg-title">${esc(t("mateProfileTitle"))}</h1>`}
      ${ok?`<div class="mate-badge">${IC.shield}<span><b>${esc(t("mateVerified"))}</b>${mate&&mate.reviewed_at?`<small>${esc(t("mateSince",{d:new Date(mate.reviewed_at).toLocaleDateString([],{month:"long",day:"numeric",year:"numeric"})}))}</small>`:""}</span></div>`:
        s==="legacy"?`<button class="mate-cta" type="button" id="mt-verify">${IC.shield}<span class="t"><b>${esc(t("mateGetVerified"))}</b><small>${esc(t("mateGetVerifiedSub"))}</small></span><span class="go">${IC.back}</span></button>`:""}
      <section class="pg-sec"><div class="pg-sec-h"><h3>${esc(t("mateCarH"))}</h3></div>
        <div class="menu-list"><button class="menu-item" type="button" id="mt-car">${IC.car}<span class="t" id="mt-car-t">${esc(t("mateCarNone"))}</span><span class="v">${esc(t("mateCarEdit"))}</span></button></div></section>
      ${mateHelpFields()}`;
    f=`<button class="btn" id="mt-save"><span>${esc(t("mateSaveChanges"))}</span></button>`;}
  body.innerHTML=h;foot.innerHTML=f;foot.classList.toggle("hidden",!f);
  wireHelpFields();
  const go=$("#mt-go");if(go)go.onclick=mateNext;
  $$("#mate-body [data-doc]").forEach(b=>b.onclick=()=>{mateDocKind=b.dataset.doc;const inp=mateDocKind==="selfie"?$("#mate-file-selfie"):$("#mate-file");inp.value="";inp.click();});
  $$("#mate-body [data-step]").forEach(b=>b.onclick=()=>{mateStep=Number(b.dataset.step);renderMate();$("#sh-mate").scrollTop=0;});
  const ag=$("#mt-agree");if(ag)ag.onchange=()=>{mateAgreed=ag.checked;const n=$("#mt-need");if(n)n.remove();};
  const ed=$("#mt-edit");if(ed)ed.onclick=()=>{mateEdit=true;mateStep=1;renderMate();};
  const vf=$("#mt-verify");if(vf)vf.onclick=()=>{mateWelcome=false;mateStep=mateSel.types.length?2:1;renderMate();$("#sh-mate").scrollTop=0;};
  const sv=$("#mt-save");if(sv)sv.onclick=async()=>{if(!mateSel.types.length){mateNeed($("#mt-types"),"mateNeedTypes");return;}
    sv.disabled=true;try{await saveMateSel();sv.querySelector("span").textContent=t("mateSavedOk");setTimeout(()=>{if(sv.isConnected)sv.querySelector("span").textContent=t("mateSaveChanges");},1600);}
    catch(e){toast(authError(e),"err");}finally{sv.disabled=false;}};
  const car=$("#mt-car");if(car){car.onclick=()=>openCar(false);
    sb.rpc("get_my_vehicle").then(({data})=>{const v=(Array.isArray(data)?data[0]:data)||{};const el=$("#mt-car-t");
      if(el&&(v.make||v.plate))el.innerHTML=`<b>${esc([v.colour,v.make].filter(Boolean).join(" "))}</b><small>${esc(v.plate||"")}</small>`;}).catch(()=>{});}}
async function mateNext(){
  if(mateStep==="intro"){mateStep=1;renderMate();$("#sh-mate").scrollTop=0;return;}
  if(mateStep===1){if(!mateSel.types.length){mateNeed($("#mt-types"),"mateNeedTypes");return;}
    if(mateEdit){const b=$("#mt-go");b.disabled=true;try{await saveMateSel();mateEdit=false;mateStep=mate&&mate.pending?"pending":"profile";renderMate();}catch(e){toast(authError(e),"err");}finally{b.disabled=false;}return;}
    mateStep=2;renderMate();$("#sh-mate").scrollTop=0;return;}
  if(mateStep===2){if(!mateDocs.licence||!mateDocs.selfie||!mateDocs.insurance){mateNeed($("#mt-docs"),"mateNeedPhotos");return;}
    mateStep=3;renderMate();$("#sh-mate").scrollTop=0;return;}
  if(mateStep===3){if(!mateAgreed){mateNeed($("#mt-agree-row"),"mateNeedAgree");return;}
    if(mateBusy)return;mateBusy=true;const b=$("#mt-go");b.disabled=true;b.innerHTML=`<span class="spin"></span>${esc(t("mateSending"))}`;
    try{await saveMateSel();
      const {error}=await sb.rpc("submit_mate_application",{p_licence:mateDocs.licence,p_selfie:mateDocs.selfie,p_insurance:mateDocs.insurance});
      if(error)throw error;
      mateDocs={licence:null,selfie:null,insurance:null};mateAgreed=false;await loadMate();
      mateStep="pending";if(mate)mate.pending=true;renderMate();$("#sh-mate").scrollTop=0;}
    catch(e){toast(isMissingFn(e)?t("tryAgain"):authError(e),"err");if(b.isConnected){b.disabled=false;b.innerHTML=`<span>${esc(t("mateSend"))}</span>`;}}
    finally{mateBusy=false;}}}
/* what you help with: kept on the profile; is_helper only switches on once you're allowed to take jobs */
async function saveMateSel(){const types=mateSel.types,gear=mateSel.gear,free=mateSel.free;
  const helpOffered=types.map(id=>(HELP_TYPES.find(h=>h.id===id)||{}).db).filter(Boolean);
  const row={help_types:types,gear,free_help:free,help_offered:helpOffered,helper_confirmed_at:new Date().toISOString()};
  if(mateOk()&&mateStatus()!==null)row.is_helper=true;
  const up=await sb.from("profiles").update(row).eq("id",user.id);if(up.error)throw up.error;
  lsSet("gear:"+user.id,JSON.stringify(gear));lsSet("types:"+user.id,JSON.stringify(types));lsSet("free:"+user.id,free?"1":"0");
  await loadProfile();renderAvail();}
async function pickMateDoc(inp){const f=inp.files&&inp.files[0];if(!f||!mateDocKind)return;
  const isPdf=f.type==="application/pdf"||/\.pdf$/i.test(f.name||"");
  if(isPdf&&mateDocKind!=="selfie"){
    if(f.size>5*1024*1024){toast(t("matePdfBig"),"err");return;}
    try{mateDocs[mateDocKind]=await new Promise((ok,bad)=>{const r=new FileReader();r.onload=()=>ok(String(r.result).replace(/^data:[^;]*;/,"data:application/pdf;"));r.onerror=bad;r.readAsDataURL(f);});}
    catch(e){toast(t("matePhotoFail"),"err");}
    const n0=$("#mt-need");if(n0)n0.remove();renderMate();return;}
  try{mateDocs[mateDocKind]=await shrinkPhoto(f,[[1600,.85],[1400,.8],[1200,.72]],1500000);}
  catch(e){toast(t("matePhotoFail"),"err");}
  const n=$("#mt-need");if(n)n.remove();renderMate();}

/* the car you're driving today: asked when you go available (at most every 8 hours) */
let carThen=null;
async function openCar(then){carThen=then;showSheet("sh-car");
  $("#car-make").placeholder=t("makePh");$("#car-colour").placeholder=t("colourPh");$("#car-plate").placeholder=t("platePh");
  try{const {data}=await sb.rpc("get_my_vehicle");const v=(Array.isArray(data)?data[0]:data)||{};
    $("#car-make").value=v.make||"";$("#car-colour").value=v.colour||"";$("#car-plate").value=v.plate||"";}catch(e){}}
async function saveCar(){const make=$("#car-make").value.trim(),colour=$("#car-colour").value.trim(),plate=$("#car-plate").value.trim().toUpperCase();
  const old=$("#car-need");if(old)old.remove();
  if(!make||!colour||!plate){const n=document.createElement("div");n.id="car-need";n.className="need-note";n.setAttribute("role","alert");n.textContent=t("carNeed");$("#btn-car-go").before(n);return;}
  const b=$("#btn-car-go");b.disabled=true;
  try{const {error}=await sb.rpc("save_my_vehicle",{p_make:make.slice(0,60),p_colour:colour.slice(0,30),p_plate:plate.slice(0,12)});if(error)throw error;
    lsSet("carAt:"+user.id,String(Date.now()));const then=carThen;carThen=null;
    if(then){hideSheet();setAvailable(true,true,true);}else{closeToPrev();if(openSheet==="sh-mate")renderMate();}}
  catch(e){toast(authError(e),"err");}finally{b.disabled=false;}}

/* ---------- available switch ---------- */
async function loadShift(){if(!isHelper())return;
  try{const {data}=await sb.from("alert_shifts").select("active,expires_at").eq("driver_id",user.id).maybeSingle();
    if(data&&data.active&&data.expires_at&&new Date(data.expires_at)>new Date()){
      if(lsGet("availOn:"+user.id)!=="0"){helperState={on:true,until:data.expires_at,forever:lsGet("forever:"+user.id)==="1"};startHelperLoops();}
      else if(notifyOn())notifyUntil=new Date(data.expires_at).getTime();
      else stopNotifyShift();}
  }catch(e){}
  renderHome();}
/* request alerts: a helper who isn't available can still get a push about nearby requests with the app
   closed. This is the backend's alert shift (push only, not shown on the map); Available adds being live. */
let notifyUntil=0,notifyRenewAt=0;
function notifyOn(){return !!user&&lsGet("notify:"+user.id,"1")==="1";}
async function startNotifyShift(fromUser){if(!user||!isHelper()||helperState.on||!notifyOn()||!myPos)return false;
  /* never pop the permission question on its own: only when you tapped something */
  if(!fromUser&&!("Notification" in window&&Notification.permission==="granted"))return false;
  try{await ensurePush();}catch(e){return false;}
  const a=approxLL(myPos);
  try{const {data,error}=await sb.rpc("set_alert_shift",{p_active:true,p_lat:a[1],p_lng:a[0],p_radius_km:15,p_hours:12});if(error)return false;
    const row=Array.isArray(data)?data[0]:data;notifyUntil=row&&row.expires_at?new Date(row.expires_at).getTime():Date.now()+12*3600e3;return true;}catch(e){return false;}}
async function stopNotifyShift(){notifyUntil=0;try{await sb.rpc("set_alert_shift",{p_active:false});}catch(e){}}
/* keep it going: renewed (12 hours, with your current area) whenever the app is open, at most once an hour */
function keepNotify(){if(!quietMode()||!notifyOn()||!myPos)return;if(Date.now()-notifyRenewAt<3600e3)return;
  notifyRenewAt=Date.now();startNotifyShift();}
async function setNotify(on){const sw=$("#notify-switch");sw.disabled=true;
  try{lsSet("notify:"+user.id,on?"1":"0");
    if(on){if(!helperState.on){if(!myPos){toast(t("needLocForAvail"),"err");startLocation();lsSet("notify:"+user.id,"0");return;}
        const ok=await startNotifyShift(true);if(!ok){lsSet("notify:"+user.id,"0");toast(t("notifyFailed"),"err");return;}notifyRenewAt=Date.now();}
      }
    else{if(!helperState.on)await stopNotifyShift();}}
  finally{sw.disabled=false;renderAvail();}}
function renderAvail(){const card=$("#avail-card");const on=helperState.on;
  const nOn=notifyOn();$("#notify-row").classList.toggle("hidden",!isHelper());$("#notify-switch").checked=nOn;
  $("#notify-sub").textContent=nOn?t("notifyOnSub"):t("notifyOffSub");
  card.classList.toggle("hidden",!isHelper()||!!active||!!job);card.classList.toggle("on",on);
  $("#avail-switch").checked=on;
  $("#avail-sub").textContent=on?(helperState.forever?t("availOnUntil"):t("availOn",{t:new Date(helperState.until).toLocaleTimeString([],{hour:"numeric",minute:"2-digit"})})):t("availOff");
  /* storm on the way: the same card says so, instead of a separate banner */
  const st=!!storm;card.classList.toggle("storm",st&&!on);$("#avail-storm-ic").classList.toggle("hidden",!st||on);
  $("#avail-title").textContent=st&&!on?t("stormAvailTitle"):t("availTitle");
  if(st&&!on)$("#avail-sub").textContent=stormLine();else if(st&&on)$("#avail-sub").textContent+=" · "+t("stormThanks");
  $("#avail-dur").classList.add("hidden");card.classList.remove("picking");
  $("#tile-helper").querySelector(".v").textContent=isHelper()?t("tileHelperOn"):t("tileHelperV");}
async function setAvailable(on,carOk,skipVerify){
  /* helpers from before the ID check: ask them to verify each time they go online (until they've sent it) */
  if(on&&!skipVerify&&mate&&mate.status==="legacy"&&!mate.pending){showSheet("sh-verify");renderAvail();return;}
  if(on&&!carOk&&Date.now()-Number(lsGet("carAt:"+user.id,"0"))>8*3600e3){openCar(true);renderAvail();return;}
  if(availBusy)return;availBusy=true;$("#avail-switch").disabled=true;
  try{
    if(on){
      if(isPaused()){toast(t("pausedTitle"),"err");return;}
      if(!myPos){toast(t("needLocForAvail"),"err");startLocation();return;}
      const forever=durPick==="0",hours=forever?12:Number(durPick)||4,a=approxLL(myPos);
      const {data,error}=await sb.rpc("set_alert_shift",{p_active:true,p_lat:a[1],p_lng:a[0],p_radius_km:15,p_hours:hours});
      if(error)throw error;const row=Array.isArray(data)?data[0]:data;
      helperState={on:true,until:row&&row.expires_at||new Date(Date.now()+hours*3600e3).toISOString(),forever};
      lsSet("forever:"+user.id,forever?"1":"0");lsSet("availOn:"+user.id,"1");
      await pushPresence(true);startHelperLoops();
      ensurePush().catch(()=>toast(t("pushFailed")));
    }else{await stopAvailable(false);}
  }catch(e){toast(authError(e),"err");}
  finally{availBusy=false;$("#avail-switch").disabled=false;renderAvail();renderHome();}}
async function stopAvailable(ended,signingOut){helperState={on:false,until:null,forever:false};stopHelperLoops();
  lsSet("availOn:"+user.id,"0");
  /* request alerts stay on (push only), unless you turned them off or are signing out */
  if(signingOut||!notifyOn()||!(await startNotifyShift(!ended))){try{await sb.rpc("set_alert_shift",{p_active:false});}catch(e){}}
  else notifyRenewAt=Date.now();
  await pushPresence(false);openReqs=[];drawReqMarkers();renderReqs();
  if(ended)toast(t("availEnded"));}
async function pushPresence(on){if(!myPos||!user)return;const a=approxLL(myPos);
  try{await sb.from("presence").upsert({driver_id:user.id,available:on,approx_lat:a[1],approx_lng:a[0],updated_at:new Date().toISOString()});}catch(e){}}
function startHelperLoops(){stopHelperLoops();
  timers.presence=setInterval(()=>{if(helperState.on&&!job)pushPresence(true);},25000);
  timers.reqs=setInterval(pollRequests,5000);pollRequests();
  timers.shift=setInterval(checkShift,30000);}
function stopHelperLoops(){["presence","reqs","shift"].forEach(k=>{clearInterval(timers[k]);delete timers[k];});}
async function checkShift(){if(!helperState.on)return;const left=new Date(helperState.until).getTime()-Date.now();
  if(helperState.forever&&left<3600e3&&myPos){const a=approxLL(myPos);
    try{const {data}=await sb.rpc("set_alert_shift",{p_active:true,p_lat:a[1],p_lng:a[0],p_radius_km:15,p_hours:12});
      const row=Array.isArray(data)?data[0]:data;if(row)helperState.until=row.expires_at;}catch(e){}
    renderAvail();return;}
  if(left<=0){await stopAvailable(true);renderHome();}}

/* push notifications (existing backend: push-alerts function) */
function b64ToBytes(b64){const pad="=".repeat((4-b64.length%4)%4);const raw=atob((b64+pad).replace(/-/g,"+").replace(/_/g,"/"));
  return Uint8Array.from([...raw].map(c=>c.charCodeAt(0)));}
async function ensurePush(){if(!("serviceWorker" in navigator)||!("PushManager" in window)||!("Notification" in window))throw new Error("unsupported");
  if(Notification.permission==="default")await Notification.requestPermission();
  if(Notification.permission!=="granted")throw new Error("denied");
  const r=await fetch(SB_URL+"/functions/v1/push-alerts?action=config",{headers:{apikey:SB_KEY}});const cfg=await r.json();
  if(!cfg||!cfg.publicKey)throw new Error("no key");const key=b64ToBytes(cfg.publicKey);
  const reg=await navigator.serviceWorker.register("sw.js");await navigator.serviceWorker.ready;
  let sub=await reg.pushManager.getSubscription();
  if(sub&&sub.options&&sub.options.applicationServerKey){const k=new Uint8Array(sub.options.applicationServerKey);
    if(k.length!==key.length||k.some((x,i)=>x!==key[i])){await sub.unsubscribe().catch(()=>{});sub=null;}}
  if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key});
  const j=sub.toJSON();const {error}=await sb.rpc("save_push_subscription",{p_endpoint:j.endpoint,p_p256dh:j.keys.p256dh,p_auth:j.keys.auth,p_user_agent:navigator.userAgent});
  if(error)throw error;}

/* ---------- requests near the helper ---------- */
/* a helper who is not available still sees nearby requests in Offers, quietly: no pop-up, no sound */
let quietSeen=new Set(),quietInit=false;
function quietMode(){return !!user&&isHelper()&&!helperState.on&&!active&&!job;}
function syncQuiet(){if(quietMode()){if(!timers.quiet){timers.quiet=setInterval(pollRequests,20000);pollRequests();}}
  else if(timers.quiet){clearInterval(timers.quiet);delete timers.quiet;}}
async function pollRequests(){if(!(helperState.on||quietMode())||job||active)return;const quiet=!helperState.on;
  try{const {data,error}=await sb.from("open_requests_approx").select("*").neq("requester_id",user.id).order("created_at",{ascending:false});
    if(error)throw error;
    const origin=myPos||HALIFAX,gear=myGear(),types=myTypes(),free=!!(profile&&profile.free_help);
    let rows=(data||[]).filter(r=>validLL(r.approx_lat,r.approx_lng)).map(r=>{const ht=typeFor(r.help_type);
      const km=distKm(origin,[Number(r.approx_lng),Number(r.approx_lat)]);const miss=missingGear(ht.id,gear);
      const age=Date.now()-new Date(r.reopened_at||r.created_at).getTime();
      return {...r,_type:ht,_km:km,_miss:miss,_age:age};})
      .filter(r=>r._km<=25)
      /* gear first: for the first minute only helpers with the right gear (and who offer that help) see it */
      /* every nearby request is listed in Offers at once; the pop-up and sound go first (for a minute)
         to helpers who offer that kind of help, then to everyone */
      .map(r=>({...r,_early:r._age<GEAR_FIRST_MS&&helperCount>0&&!(r._type.id==="other"||types.includes(r._type.id))}));   /* no other helper nearby: no point waiting */   /* your help types decide; missing gear is only a note */
    rows.sort((a,b)=>(free&&Number(a.offer_amount)<=0?-1:0)-(free&&Number(b.offer_amount)<=0?-1:0)||a._km-b._km);
    if(quiet){   /* quiet: its own "seen" list, so turning Available on still alerts as usual */
      const nw=rows.filter(r=>!quietSeen.has(r.id));
      if(quietInit&&nw.length&&document.hidden&&"Notification" in window&&Notification.permission==="granted"){
        try{const f=nw[0];new Notification(f._type.db+" · "+money(f.offer_amount),{body:t("reqKm",{km:f._km.toFixed(1)}),icon:"icon-192.png",tag:"rm-req-"+f.id,silent:true});}catch(e){}}
      rows.forEach(r=>{r._new=quietInit&&!quietSeen.has(r.id);quietSeen.add(r.id);});quietInit=true;
      openReqs=rows;renderReqs();return;}
    const fresh=rows.filter(r=>!seenReqs.has(r.id));
    const freshNow=fresh.filter(r=>!r._early);
    if(freshNow.length&&document.hidden&&"Notification" in window&&Notification.permission==="granted"){
      try{const f=freshNow[0];new Notification(f._type.db+" · "+money(f.offer_amount),{body:t("reqKm",{km:f._km.toFixed(1)}),icon:"icon-192.png",tag:"rm-req-"+f.id,silent:quiet});}catch(e){}}
    rows.forEach(r=>r._new=!seenReqs.has(r.id)&&seenReqs.size>0);
    openReqs=rows;rows.forEach(r=>seenReqs.add(r.id));
    if(seenReqs.size===0)seenReqs.add("_init");
    drawReqMarkers();renderReqs();
    const ring=quiet?[]:rows.filter(r=>!r._early&&!alertedReqs.has(r.id)&&!skippedReqs.has(r.id)&&(seenInit||r._age<15*60000)&&(fresh.includes(r)||earlyReqs.has(r.id)));
    rows.forEach(r=>{if(r._early)earlyReqs.add(r.id);});ring.forEach(r=>alertedReqs.add(r.id));
    incQueue=incQueue.filter(q=>rows.find(r=>r.id===q.id)&&!skippedReqs.has(q.id)).map(q=>rows.find(r=>r.id===q.id));
    if(openSheet==="sh-incoming"&&incReq&&!rows.find(r=>r.id===incReq.id)){toast(t("incGone"));incReq=null;
      if(!showNextIncoming(true)){hideSheet();}}
    if(ring.length&&!queueIncoming(ring))playAlert(false);
    if(openSheet==="sh-incoming"&&incReq)renderIncPager();
    seenInit=true;
    if(view==="offer"&&selReq&&!rows.find(r=>r.id===selReq.id)){stopAlert();clearInterval(counterPoll);counterRow=null;toast(t("taken"));go("home");}
    if(view!=="offer"&&sqlV2!==false)checkLateAccepts();
  }catch(e){}}
/* the requester accepted my counter-offer after I left that screen (e.g. they changed their mind after declining) */
async function checkLateAccepts(){if(job||active||!helperState.on)return;
  try{const {data}=await sb.from("counter_offers").select("*").eq("helper_id",user.id).eq("status","accepted")
      .gt("responded_at",new Date(Date.now()-600000).toISOString()).limit(1);
    const c=data&&data[0];if(!c||lateTried.has(c.id))return;lateTried.add(c.id);
    if(view==="offer")return;
    let r=openReqs.find(x=>x.id===c.request_id);
    if(!r){const {data:rs}=await sb.from("open_requests_approx").select("*").eq("id",c.request_id).limit(1);const x=rs&&rs[0];if(!x)return;
      const ht=typeFor(x.help_type);r={...x,_type:ht,_km:distKm(myPos||HALIFAX,[Number(x.approx_lng),Number(x.approx_lat)]),_miss:missingGear(ht.id,myGear()),_age:0};openReqs.push(r);}
    if(openSheet)hideSheet();await openOffer(r.id);
    playAlert(()=>view==="offer"&&counterRow&&counterRow.status==="accepted");}catch(e){}}
const lateTried=new Set();
/* ---------- a new request pops up as a card (with sound), not only in the list ---------- */
let incReq=null,seenInit=false,incQueue=[];
/* several new requests at once: they wait in a queue; the card shows "1 of 2 >" to flip through them,
   and "Not now" moves on to the next one instead of closing */
function queueIncoming(list){list.forEach(r=>{if(!incQueue.find(q=>q.id===r.id))incQueue.push(r);});
  if(openSheet==="sh-incoming"&&incReq){renderIncPager();return true;}
  return showNextIncoming(false);}
function showNextIncoming(soft){incQueue=incQueue.filter(q=>openReqs.find(r=>r.id===q.id)&&!skippedReqs.has(q.id));
  if(!incQueue.length)return false;
  const i=incReq?incQueue.findIndex(q=>q.id===incReq.id):-1;const r=incQueue[(i+1)%incQueue.length];
  const ok=showIncoming2(r,soft);if(!ok)incQueue=[];return ok;}
function renderIncPager(){const b=$("#inc-next");const n=incQueue.length,i=incReq?incQueue.findIndex(q=>q.id===incReq.id):-1;
  b.classList.toggle("hidden",n<2||i<0);$("#sh-incoming").classList.toggle("multi",n>=2&&i>=0);if(n>=2&&i>=0)b.innerHTML=esc(t("incOf",{i:i+1,n}))+IC.chevR;}const alertedReqs=new Set(),earlyReqs=new Set();const skippedReqs=new Set();
function showIncoming2(r,soft,quiet){if(job||active||!helperState.on)return false;
  if(openSheet&&openSheet!=="sh-incoming")return false;        /* don't cover a sheet you're using; it's still in the list */
  if(!["home","history","helper"].includes(view))return false;
  incReq=r;const ht=r._type;
  const p=r._person;
  const free=Number(r.offer_amount)<=0;
  $("#inc-ago").textContent=" · "+ago(r.reopened_at||r.created_at);
  $("#inc-body").innerHTML=`<div class="inc-main"><span class="ic">${IC[ht.ic]}</span>
      <div class="t"><b>${esc(r.help_type)}</b><span>${IC.pin}${esc(t("incKmAway",{km:r._km.toFixed(1)}))}<i class="inc-ago2"> · ${esc(ago(r.reopened_at||r.created_at))}</i></span></div>
      <div class="p${free?" free":""}">${esc(free?t("freeBadge"):money(r.offer_amount))}</div></div>
    ${r._miss.length||r.note?`<div class="inc-extra">${r._miss.length?`<div class="g">${IC.info}<span>${esc(t("needsGear",{gear:gearNames(r._miss)[0]}))}</span></div>`:""}${r.note?`<div class="n">${IC.chat}<span>${esc(r.note)}</span></div>`:""}</div>`:""}
    <p class="note-pay inc-pay">${IC.info}<span>${esc(t("payNoticeInc"))}</span></p>`;
  $("#inc-accept").textContent=Number(r.offer_amount)>0?t("acceptFor",{p:money(r.offer_amount)}):t("acceptFree");
  $("#inc-counter").classList.toggle("hidden",sqlV2===false);$(".inc-row").classList.toggle("one",sqlV2===false);
  showSheet("sh-incoming");$("#scrim").classList.remove("on");document.body.classList.add("inc-open");   /* the home card steps aside */   /* keep the map clear so you can see where it is */
  if(!incQueue.find(q=>q.id===r.id))incQueue.push(r);renderIncPager();
  if(!quiet&&(!soft||!alertTimer))playAlert();clearLink();if(incRoute&&incRoute.id!==r.id)incRoute=null;drawRoute();drawReqArea(r);fetchIncRoute(r);return true;}
/* approximate area of the request: the server only shares a rounded location (about 1 km), so show a shaded circle */
function circleCoords(c,km){const pts=[],n=48,dLat=km/111.32,dLng=km/(111.32*Math.cos(c[1]*Math.PI/180));
  for(let i=0;i<=n;i++){const a=i/n*2*Math.PI;pts.push([c[0]+dLng*Math.cos(a),c[1]+dLat*Math.sin(a)]);}return pts;}
function drawReqArea(r){if(!map)return;
  if(!mapReady){const again=()=>{if(openSheet==="sh-incoming"&&incReq&&incReq.id===r.id){drawReqArea(r);drawRoute();}};
    map.once("style.load",()=>setTimeout(again,50));return;}const c=[Number(r.approx_lng),Number(r.approx_lat)];const id="rm-area";
  try{const data={type:"Feature",geometry:{type:"Polygon",coordinates:[circleCoords(c,0.8)]}};
    if(map.getSource(id))map.getSource(id).setData(data);
    else{map.addSource(id,{type:"geojson",data});
      map.addLayer({id:id+"-fill",type:"fill",source:id,paint:{"fill-color":"#ffb21a","fill-opacity":.2}});
      map.addLayer({id:id+"-line",type:"line",source:id,paint:{"line-color":"#ffb21a","line-width":2.5,"line-dasharray":[2,1.5]}});}
    const b=new maplibregl.LngLatBounds(c,c);circleCoords(c,0.8).forEach(p=>b.extend(p));if(myPos)b.extend(myPos);if(incRoute&&incRoute.id===r.id)incRoute.coords.forEach(p=>b.extend(p));
    /* measure the card's real height (it is still sliding up, so its position isn't final yet) */
    requestAnimationFrame(()=>{const shH=$("#sh-incoming").offsetHeight;
      const pad=window.innerWidth>=760?{left:470,right:440,top:90,bottom:60}:{top:90,bottom:Math.min(window.innerHeight-200,shH+20),left:40,right:40};
      map.fitBounds(b,{padding:pad,maxZoom:15,duration:800});});
  }catch(e){}}
function clearReqArea(){if(!map)return;try{["rm-area-line","rm-area-fill"].forEach(l=>{if(map.getLayer(l))map.removeLayer(l);});if(map.getSource("rm-area"))map.removeSource("rm-area");}catch(e){}}
/* New-request alert. iPhone is strict about sound, so (like the first RoadMate):
   - the tone is a real sound file (WAV made here), played by an <audio> element; it is
     "unlocked" by playing silence on your first tap, so later alerts can play without a tap
   - Web Audio is the fallback; the audio session is set to "playback" where supported
   - it keeps ringing every 1.8 s until you accept, open or skip it (max 2 minutes)
   - if sound is still locked when it starts, it rings the moment you touch the screen,
     and again whenever you come back to the app while it is still waiting */
let alertTimer=null,alertStart=0,alertEl=null,alertUrl=null,silentUrl=null,alertUnlocked=false;
const ALERT_NOTES=[1760,2349,1760,2637],ALERT_STEP=.14,ALERT_LEN=.12;
function wavUrl(fill,dur){const sr=44100,n=Math.floor(sr*dur),buf=new Float32Array(n);fill(buf,sr);
  const bytes=new Uint8Array(44+n*2),dv=new DataView(bytes.buffer),w=(o,x)=>{for(let i=0;i<x.length;i++)bytes[o+i]=x.charCodeAt(i);};
  w(0,"RIFF");dv.setUint32(4,36+n*2,true);w(8,"WAVEfmt ");dv.setUint32(16,16,true);dv.setUint16(20,1,true);dv.setUint16(22,1,true);
  dv.setUint32(24,sr,true);dv.setUint32(28,sr*2,true);dv.setUint16(32,2,true);dv.setUint16(34,16,true);w(36,"data");dv.setUint32(40,n*2,true);
  for(let i=0;i<n;i++)dv.setInt16(44+i*2,Math.round(Math.max(-.95,Math.min(.95,buf[i]))*32767),true);
  return URL.createObjectURL(new Blob([bytes],{type:"audio/wav"}));}
function alertWav(){if(!alertUrl)try{alertUrl=wavUrl((buf,sr)=>ALERT_NOTES.forEach((f,i)=>{const st=Math.floor(i*ALERT_STEP*sr),len=Math.floor(ALERT_LEN*sr);
    for(let j=0;j<len&&st+j<buf.length;j++){const tt=j/sr,env=Math.min(1,tt/.005)*Math.min(1,Math.max(0,(ALERT_LEN-tt)/.025));
      buf[st+j]+=env*(.74*Math.sin(2*Math.PI*f*tt)+.26*Math.sin(4*Math.PI*f*tt));}}),.62);}catch(e){}
  return alertUrl;}
function alertAudio(){if(!alertEl)try{alertEl=new Audio();alertEl.preload="auto";alertEl.setAttribute("playsinline","");}catch(e){alertEl=null;}return alertEl;}
/* inside a real tap: play silence on the same element, so iOS lets it play later without a tap */
function primeAlert(){const el=alertAudio();if(!el||alertUnlocked)return;
  try{if(!silentUrl)silentUrl=wavUrl(()=>{},.05);el.src=silentUrl;const pr=el.play();
    const done=ok=>{try{el.pause();el.src=alertWav();el.load();}catch(e){}if(ok){alertUnlocked=true;if(alertTimer)alertTone();}};
    if(pr&&pr.then)pr.then(()=>done(true)).catch(()=>done(false));else done(true);}catch(e){}}
["pointerdown","touchend","keydown"].forEach(ev=>document.addEventListener(ev,primeAlert,{passive:true}));
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible"&&alertTimer)alertTone();});
function alertWebAudio(){try{audioCtx=audioCtx||new (window.AudioContext||window.webkitAudioContext)();if(audioCtx.state==="suspended")audioCtx.resume();
    const t0=audioCtx.currentTime+.02;ALERT_NOTES.forEach((f,i)=>{const at=t0+i*ALERT_STEP;
      const o=audioCtx.createOscillator(),g=audioCtx.createGain();o.type="sine";o.frequency.value=f;
      g.gain.setValueAtTime(0.0001,at);g.gain.exponentialRampToValueAtTime(0.6,at+.005);g.gain.setValueAtTime(0.6,at+ALERT_LEN-.025);
      g.gain.exponentialRampToValueAtTime(0.0001,at+ALERT_LEN);o.connect(g).connect(audioCtx.destination);o.start(at);o.stop(at+ALERT_LEN+.02);});}catch(e){}}
function alertTone(){try{navigator.vibrate&&navigator.vibrate([180,60,180,60,300]);}catch(e){}
  if(lsGet("sounds","1")!=="1")return;
  /* "playback" makes the alert loud even on silent, but iPhone then blocks the microphone: never during a call */
  try{if(navigator.audioSession&&!call&&!incoming&&navigator.audioSession.type!=="playback")navigator.audioSession.type="playback";}catch(e){}
  const el=alertAudio(),url=alertWav();
  if(el&&url){try{if(el.src!==url)el.src=url;el.muted=false;el.volume=1;el.currentTime=0;const pr=el.play();
      if(pr&&pr.catch)pr.catch(()=>alertWebAudio());return;}catch(e){}}
  alertWebAudio();}
/* ring until answered: while the request card is up (or, if it couldn't be shown, a few times) */
function playAlert(keep){stopAlert();alertStart=Date.now();alertTone();
  const still=typeof keep==="function"?keep:keep===false?()=>false:()=>openSheet==="sh-incoming";
  alertTimer=setInterval(()=>{const up=still();
    if(Date.now()-alertStart>(up?120000:6000)){stopAlert();return;}alertTone();},1800);}
function stopAlert(){clearInterval(alertTimer);alertTimer=null;}
/* offers live behind the Offers button at the top (not on the home card) */
/* the number on the Home Screen icon: open offers while you're available, otherwise nothing.
   (A notification can leave a number there; the app clears it whenever it opens.) */
function updateBadge(){try{const n=(helperState.on&&!active&&!job)?openReqs.length:0;
  if(n>0&&navigator.setAppBadge)navigator.setAppBadge(n).catch(()=>{});
  else if(navigator.clearAppBadge)navigator.clearAppBadge().catch(()=>{});
  else if(navigator.setAppBadge)navigator.setAppBadge(0).catch(()=>{});}catch(e){}}
updateBadge();document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")updateBadge();});
function renderReqs(){const show=isHelper()&&!active&&!job;updateBadge();
  const onHome=show&&!!helperState.on;
  $("#reqs").classList.toggle("hidden",!onHome);
  $("#btn-offers").classList.toggle("hidden",!show||(onHome&&!openReqs.length));   /* always reachable when there is an offer */$("#btn-offers").classList.toggle("quiet",!helperState.on);
  $("#offers-quiet").classList.toggle("hidden",!!helperState.on);$("#offers-quiet-t").textContent=t("offersQuiet");$("#topbar").classList.toggle("offers-on",show);
  $("#offers-count").textContent=openReqs.length?String(openReqs.length):"";$("#offers-count").classList.toggle("hidden",!openReqs.length);$("#btn-offers").classList.toggle("has",openReqs.length>0);
  if(!show){if(openSheet==="sh-offers")hideSheet();return;}
  $("#req-list").innerHTML=openReqs.length?openReqs.map(r=>`<button class="req${r._new?" new":""}" data-id="${r.id}">
      <span class="ic">${IC[r._type.ic]}</span>
      <span class="t"><b>${esc(r.help_type)}${Number(r.offer_amount)<=0?`<span class="pill green">${esc(t("freeBadge"))}</span>`:""}${r._miss.length?`<span class="pill amber">${esc(t("needsGear",{gear:gearNames(r._miss)[0]}))}</span>`:""}${skippedReqs.has(r.id)?`<span class="pill">${esc(t("skippedBadge"))}</span>`:""}</b>
      <span>${esc(t("reqKm",{km:r._km.toFixed(1)}))} · ${esc(ago(r.reopened_at||r.created_at))}${r.note?" · "+esc(r.note):""}</span></span>
      <span class="p">${esc(money(r.offer_amount))}</span></button>`).join("")
    :`<p class="small muted" style="padding:6px 2px">${esc(t("noRequests"))}</p>`;
  $("#home-req-list").innerHTML=$("#req-list").innerHTML;
  $("#reqs-count").textContent=openReqs.length?t("reqsCount",{n:openReqs.length}):"";
  $$("#req-list .req,#home-req-list .req").forEach(b=>b.onclick=()=>{hideSheet();openOffer(b.dataset.id);});
  updateLocateFab();}
function drawReqMarkers(){reqMarkers.forEach(m=>m.remove());reqMarkers=[];if(!map||job||active||!helperState.on)return;
  /* the server only shares a rounded spot, so requests near each other often land on the same point:
     they share one pin with a number, and tapping it lists them */
  const groups=new Map();openReqs.slice(0,30).forEach(r=>{const k=Number(r.approx_lat).toFixed(4)+","+Number(r.approx_lng).toFixed(4);
    if(!groups.has(k))groups.set(k,[]);groups.get(k).push(r);});
  groups.forEach(g=>{const r=g[0];const m=marker("mk-req",IC[r._type.ic]+(g.length>1?`<span class="mk-count">${g.length}</span>`:""),[Number(r.approx_lng),Number(r.approx_lat)]);
    m.getElement().setAttribute("aria-label",g.length>1?t("incMoreHere",{n:g.length}):r.help_type);
    m.getElement().onclick=()=>{if(g.length>1){renderReqs();showSheet("sh-offers");}else openOffer(r.id);};reqMarkers.push(m);});}

/* ---------- one request, seen by the helper ---------- */
let offerRoute=null;
async function roadRoute(from,to){const res=await withTimeout(fetch(`https://router.project-osrm.org/route/v1/driving/${from[0]},${from[1]};${to[0]},${to[1]}?overview=full&geometries=geojson`),8000);
  const j=await res.json();const rt=j&&j.routes&&j.routes[0];
  return rt?{km:rt.distance/1000,min:Math.max(1,Math.round(rt.duration/60)),coords:rt.geometry.coordinates}:null;}
/* the new-request pop-up shows the driving route too, not a straight line */
async function fetchIncRoute(r){if(!r||!myPos)return;if(incRoute&&incRoute.id===r.id)return;
  try{const rt=await roadRoute(myPos,offerDest(r));if(!rt||openSheet!=="sh-incoming"||!incReq||incReq.id!==r.id)return;
    incRoute={id:r.id,...rt};drawRoute();drawReqArea(r);}catch(e){}}
function offerDest(r){return [Number(r.approx_lng),Number(r.approx_lat)];}
/* the driving route from you to the person's area, drawn like a job route */
async function fetchOfferRoute(){const r=selReq;if(!r||!myPos)return;const d=offerDest(r);
  try{const rt=await roadRoute(myPos,d);
    if(!rt||selReq!==r||view!=="offer")return;
    offerRoute={id:r.id,...rt};
    clearLink(true);drawRoute();renderOffer();fitOffer();}
  catch(e){}}
/* show the whole route above the tucked-down card */
function fitOffer(){const r=selReq;if(!map||!r||view!=="offer")return;const pts=[offerDest(r)];if(myPos)pts.push(myPos);
  if(offerRoute&&offerRoute.id===r.id)offerRoute.coords.forEach(c=>pts.push(c));
  if(pts.length<2){flyTo(pts[0],14);return;}
  const b=new maplibregl.LngLatBounds(pts[0],pts[0]);pts.forEach(p=>b.extend(p));
  const pad=window.innerWidth>=760?{left:470,top:110,right:70,bottom:70}:{top:110,bottom:Math.min(sheetPad()+24,window.innerHeight-220),left:48,right:48};
  try{map.fitBounds(b,{padding:pad,maxZoom:15.5,duration:700});}catch(e){}}
async function openOffer(id,fromInc){selReq=openReqs.find(r=>r.id===id);if(!selReq)return;counterRow=null;offerFromInc=fromInc?id:null;
  if(offerRoute&&offerRoute.id!==id)offerRoute=null;
  go("offer");renderOffer();drawLink(offerDest(selReq),false);drawRoute();
  if(isPhone()&&$("#panel").classList.contains("can-peek"))setSheet("peek");
  setTimeout(fitOffer,60);fetchOfferRoute();
  try{const {data}=await sb.from("profiles").select(PUB_COLS).eq("id",selReq.requester_id).maybeSingle();
    selReq._person=data||{first_name:"Someone"};}catch(e){selReq._person={first_name:"Someone"};}
  try{const {data,error}=await sb.from("counter_offers").select("*").eq("request_id",id).eq("helper_id",user.id).maybeSingle();
    if(error&&isMissingColumn(error))sqlV2=false;else if(!error)sqlV2=true;
    counterRow=data||null;if(counterRow&&counterRow.status==="accepted")selReq.offer_amount=counterRow.amount;
    if(counterRow&&["pending","declined","accepted"].includes(counterRow.status))startCounterPoll();}catch(e){}
  renderOffer();if(view==="offer"&&selReq)setTimeout(()=>{if(view!=="offer")return;if(isPhone()&&$("#panel").classList.contains("can-peek"))setSheet("peek");fitOffer();},350);}
function renderOffer(){const r=selReq;if(!r||view!=="offer")return;const p=r._person||{first_name:""};
  $("#of-eyebrow").textContent=t("ofEyebrow2");
  $("#of-title").textContent=r._person&&r._person.first_name?t("ofTitle2",{name:r._person.first_name}):t("ofTitleAnon");
  const rp=repCached(r.requester_id,renderOffer);
  /* everything about the request in one card: who, what, price, where, gear, note */
  const free=Number(r.offer_amount)<=0;
  const rt=offerRoute&&offerRoute.id===r.id?offerRoute:null;
  const trip=rt?t("ofDrive",{min:rt.min,km:rt.km.toFixed(1)}):t("incKmAway",{km:r._km.toFixed(1)});
  let body=`<div class="of-card">
    <span class="ic">${IC[r._type.ic]}</span>
    <div class="t"><b>${esc(r.help_type)}</b><span class="of-who"><span class="avatar xs">${avatarHtml(p)}</span>${esc(p.first_name||"")}${vb(p)}${(()=>{const st=rp?rp.stars:(Number(p.rating)>0&&Number(p.helps_given)>=3?Number(p.rating):null);return st?`<i class="of-stars">${IC.star}${esc(Number(st).toFixed(1))}</i>`:"";})()}</span>
      <span class="of-trip">${IC.car}<span>${esc(trip)}</span><span class="dim"> · ${esc(ago(r.reopened_at||r.created_at))}</span></span></div>
    <div class="p${free?" free":""}">${esc(free?t("freeBadge"):money(r.offer_amount))}</div></div>
    ${r._miss.length?`<div class="of-gear">${IC.info}<span>${esc(t("gearWarnShort",{gear:gearText(r._miss)}))}</span></div>`:""}
    <p class="note-pay of-pay">${IC.info}<span>${esc(t("payNoticeHelper",{name:p.first_name||t("payThem")}))}</span></p>`;
  $("#of-body").innerHTML=body;
  /* below the buttons: the note, photo, the person's record and the privacy line */
  $("#of-more").innerHTML=`<div class="offer-one">
    ${r.note?`<div class="oo-line n">${IC.chat}<span>${esc(r.note)}</span></div>`:""}
    <div class="oo-person"><div class="avatar sm">${avatarHtml(p)}</div><div class="t"><b>${esc(p.first_name||"")}${vb(p)}</b><span>${repLine(p,rp)}</span></div>${badgesHtml(rp,p)}</div>
    ${photoHtml(r.id,p.first_name,renderOffer)}
    <div class="oo-line a">${IC.lock}<span>${esc(t("areaOnly"))}</span></div></div>`;
  const name=p.first_name||"";let acts="";
  if(counterRow&&counterRow.status==="accepted")acts=`<div class="agreed-card">${IC.check||""}<div><b>${esc(t("priceAgreedTitle",{name,p:money(counterRow.amount)}))}</b><span>${esc(t("priceAgreedSub"))}</span></div></div>
    <div class="stack-s"><button class="btn" id="of-accept">${esc(t("takeJobFor",{p:money(counterRow.amount)}))}</button><button class="btn ghost" id="of-pass">${esc(t("passJob"))}</button></div>`;
  else if(counterRow&&counterRow.status==="pending")acts=`<div class="counter-card"><span>${esc(t("counterWaiting",{name,p:money(counterRow.amount)}))}</span><button class="btn ghost slim" id="of-withdraw">${esc(t("withdraw"))}</button></div>`;
  else{
    if(counterRow&&counterRow.status==="declined")acts+=`<div class="warn red" style="margin-bottom:10px">${IC.info}<span>${esc(t("counterDeclined",{name,p:money(r.offer_amount)}))}</span></div>`;
    acts+=`<div class="of-btns"><button class="btn" id="of-accept">${esc(Number(r.offer_amount)>0?t("acceptFor",{p:money(r.offer_amount)}):t("acceptFree"))}</button>`;
    if(!counterRow&&sqlV2!==false)acts+=`<button class="btn ghost" id="of-counter">${esc(t("counterBtn"))}</button>`;
    if(counterRow&&counterRow.status==="declined")acts+=`<button class="btn ghost" id="of-withdraw">${esc(t("withdrawDeclined",{p:money(counterRow.amount)}))}</button>`;
    acts+=`</div>`;}
  $("#of-actions").innerHTML=acts;
  if($("#of-accept"))$("#of-accept").onclick=()=>acceptRequest(r.id);
  if($("#of-counter"))$("#of-counter").onclick=openCounter;
  if($("#of-withdraw"))$("#of-withdraw").onclick=withdrawCounter;
  if($("#of-pass"))$("#of-pass").onclick=passAgreed;
  updateLocateFab();}
let ctVal=0;
function openCounter(){const r=selReq;ctVal=Math.max(5,Math.round((Number(r.offer_amount)||15)/5)*5+5);
  $("#counter-text").textContent=t("counterText",{name:(r._person&&r._person.first_name)||"",p:money(r.offer_amount)});
  $("#ct-price").value=ctVal;showSheet("sh-counter");}
async function sendCounter(){const r=selReq;const amt=Math.max(1,Math.min(1000,Number($("#ct-price").value)||ctVal));
  const btn=$("#btn-ct-send");btn.disabled=true;
  try{const {data,error}=await sb.rpc("send_counter_offer",{p_request:r.id,p_amount:amt});
    if(error){if(isMissingFn(error)){sqlV2=false;hideSheet();toast(t("counterUnavailable"),"err");renderOffer();return;}throw error;}
    counterRow=Array.isArray(data)?data[0]:data;hideSheet();
    startCounterPoll();renderOffer();
  }catch(e){toast(authError(e),"err");}finally{btn.disabled=false;}}
/* the requester agreed to my price but I no longer want it: tell them (they stay open to other helpers) */
async function passAgreed(){stopAlert();const c=counterRow;
  try{if(c)await sb.rpc("withdraw_counter_offer",{p_id:c.id});}catch(e){}
  clearInterval(counterPoll);counterRow=null;toast(t("passedJob"));go("home");}
async function withdrawCounter(){if(!counterRow)return;
  try{await sb.rpc("withdraw_counter_offer",{p_id:counterRow.id});}catch(e){}
  clearInterval(counterPoll);counterRow={...counterRow,status:"withdrawn"};renderOffer();}
function startCounterPoll(){clearInterval(counterPoll);counterPoll=setInterval(async()=>{
  if(!counterRow){clearInterval(counterPoll);return;}
  try{const {data}=await sb.from("counter_offers").select("*").eq("id",counterRow.id).maybeSingle();if(!data)return;
    const was=counterRow.status;counterRow=data;
    if(!["pending","declined","accepted"].includes(data.status))clearInterval(counterPoll);
    if(data.status==="accepted"&&was!=="accepted"){lateTried.add(data.id);if(selReq)selReq.offer_amount=data.amount;
      setSheet("full",false);playAlert(()=>view==="offer"&&counterRow&&counterRow.status==="accepted");renderOffer();return;}
    if(data.status==="declined"&&was==="pending"){chime();if(selReq)selReq.offer_amount=selReq.offer_amount;}
    if(data.status==="expired"){stopAlert();counterRow=null;toast(t("taken"));go("home");return;}
    renderOffer();}catch(e){}},3000);}
async function acceptRequest(id){const btn=$("#of-accept");if(btn){btn.disabled=true;btn.innerHTML='<span class="spin"></span>';}
  try{await pushPresence(true);
    const {data,error}=await sb.rpc("accept_help_request",{p_id:id});const row=Array.isArray(data)?data[0]:data;
    if(error||!row){const m=(error&&error.message)||"";
      if(/confirming/i.test(m)){toast(t("heldForOther"),"err");return;}
      if(/MATE_NOT_APPROVED/.test(m)){toast(t("mateNotApproved"),"err");loadMate();go("home");return;}
      toast(/blocked/i.test(m)?"You can't be matched with this person.":t("taken"),"err");pollRequests();go("home");return;}
    clearInterval(counterPoll);counterRow=null;startJob(row,true);
  }catch(e){toast(authError(e),"err");}
  finally{if(btn)btn.disabled=false;}}

/* ---------- the job (helper side) ---------- */
async function restoreJob(){
  try{const {data}=await sb.from("help_requests").select("*").eq("helper_id",user.id).eq("status","accepted").order("accepted_at",{ascending:false}).limit(1);
    if(data&&data[0]){startJob(data[0],false);return true;}}catch(e){}
  return false;}
async function startJob(row,fresh){job=row;selReq=null;reqMarkers.forEach(m=>m.remove());reqMarkers=[];drawAreas([]);
  try{const {data}=await sb.from("profiles").select(PUB_COLS).eq("id",row.requester_id).maybeSingle();jobPerson=data||{first_name:"Them"};}
  catch(e){jobPerson={first_name:"Them"};}
  if(fresh)toast(t("accepted",{name:jobPerson.first_name}));
  go("job");drawJobPin();fetchJobRoute();
  if(fresh){const miss=missingGear(typeFor(row.help_type).id,myGear());
    if(miss.length)setTimeout(()=>sendChat(t("autoGearMsg",{name:(profile&&profile.first_name)||"Your Mate",gear:gearNames(miss)[0].toLowerCase()})),600);}
  clearInterval(timers.job);timers.job=setInterval(pollJob,4000);
  clearInterval(timers.jobloc);timers.jobloc=setInterval(pushJobLoc,8000);pushJobLoc();}
function endJob(msg){stopMatch();clearInterval(timers.job);clearInterval(timers.jobloc);job=null;jobPerson=null;jobRoute=null;
  clearPin();drawRoute();if(msg)toast(msg);go("home");if(helperState.on)pollRequests();else refreshHelpers();}
async function pollJob(){if(!job)return;const id=job.id;
  try{const {data}=await sb.from("help_requests").select("*").eq("id",id).maybeSingle();if(!data||!job||job.id!==id)return;
    if(data.status==="cancelled"){chime();endJob(t("requesterCancelledJob",{name:jobPerson.first_name}));return;}
    if(data.status==="resolved"){job={...job,...data};finishJob(true);return;}
    if(data.status==="open"||data.helper_id!==user.id){endJob(t("helperCancelled2"));return;}
    if(!data.arrived_at&&localArrived[data.id])data.arrived_at=localArrived[data.id];
    const justDoneR=data.done_by_requester_at&&!job.done_by_requester_at&&!data.done_by_helper_at;
    if(job.done_by_helper_at&&!data.done_by_helper_at){chime();toast(t("notDoneBy",{name:jobPerson.first_name||""}));}
    if(Number(data.offer_amount)!==Number(job.offer_amount)&&!priceReqs.some(r=>r.status==="accepted"&&Number(r.to_amount)===Number(data.offer_amount))){chime();toast(t("priceChangedBy",{name:jobPerson.first_name||"",p:money(data.offer_amount)}));}
    job=data;if(!jobRoute||Date.now()-jobRouteAt>30000)fetchJobRoute();renderJob();
    if(justDoneR)doneAlert(jobPerson.first_name||"",true);}catch(e){}}
async function pushJobLoc(){if(!job||!myPos||Date.now()-myPosAt>600000)return;
  try{await sb.rpc("update_request_location",{p_request:job.id,p_lat:myPos[1],p_lng:myPos[0]});}catch(e){}}
function jobDest(){return validLL(job&&job.exact_lat,job&&job.exact_lng)?[Number(job.exact_lng),Number(job.exact_lat)]:null;}
function drawJobPin(){const d=jobDest();if(!d||!map)return;pinPos=null;
  if(markers.pin)markers.pin.setLngLat(d);else markers.pin=marker("mk-pin",PIN_SVG,d,{anchor:"bottom"});
  const pts=[d];if(myPos)pts.push(myPos);
  if(pts.length>1){const b=new maplibregl.LngLatBounds(pts[0],pts[0]);pts.forEach(p=>b.extend(p));
    const pad=window.innerWidth>=760?{left:470,top:110,right:70,bottom:70}:{top:110,bottom:Math.min(sheetPad()+30,window.innerHeight-260),left:50,right:50};
    map.fitBounds(b,{padding:pad,maxZoom:16,duration:700});}else flyTo(d,15);}
async function fetchJobRoute(){const d=jobDest();if(!d||!myPos)return;jobRouteAt=Date.now();
  try{const r=await withTimeout(fetch(`https://router.project-osrm.org/route/v1/driving/${myPos[0]},${myPos[1]};${d[0]},${d[1]}?overview=full&geometries=geojson`),8000);
    const j=await r.json();const rt=j&&j.routes&&j.routes[0];
    if(rt){jobRoute={km:rt.distance/1000,min:Math.max(1,Math.round(rt.duration/60)),coords:rt.geometry.coordinates};routeInfo=jobRoute;drawRouteFor(jobRoute.coords);renderJob();}}
  catch(e){}}
function jobStage(){if(!job)return 0;if(job.arrived_at)return 3;const d=jobDest();
  if(d&&myPos&&distKm(myPos,d)<0.12)return 3;return 2;}
function renderJob(){if(!job||view!=="job")return;if(user&&lsGet("lastJob:"+user.id)!==job.id)lsSet("lastJob:"+user.id,job.id);const name=jobPerson.first_name||"";const st=jobStage();const ht=typeFor(job.help_type);
  const km=jobRoute?jobRoute.km:(jobDest()&&myPos?distKm(myPos,jobDest()):null);
  const eta=jobRoute?`<div class="eta"><b>${jobRoute.min}</b><span>${esc(t("min"))} · ${esc(t("kmAway",{km:jobRoute.km.toFixed(1)}))}</span></div>`
    :km!=null?`<div class="eta"><b>${Math.max(1,Math.round(km*1.4/40*60))}</b><span>${esc(t("min"))} · ${esc(t("kmAway",{km:km.toFixed(1)}))}</span></div>`:"";
  $("#job-hero").innerHTML=`<span class="eyebrow">${esc(ht.db.toUpperCase())} · ${esc(money(job.offer_amount))}</span><span class="big">${esc(st>=3?t("jobArrived",{name}):t("jobComing",{name}))}</span>${st<3?eta:""}`;
  const miss=missingGear(ht.id,myGear());
  $("#job-gear").innerHTML=miss.length?`<div class="warn">${IC.info}<span><b>${esc(t("gearMsgTitle"))}</b>${esc(t("gearMsgText",{gear:gearText(miss),tip:(S.tips||{})[ht.id]||""}))}</span></div>`:"";
  const rp=repCached(job.requester_id,renderJob);
  $("#job-person").innerHTML=`<div class="helper-card"><div class="avatar md">${avatarHtml(jobPerson)}</div><div class="t"><b>${esc(name)}</b><span>${repLine(jobPerson,rp)}</span>${job.note?`<span>${esc(job.note)}</span>`:""}${badgesHtml(rp,jobPerson)}</div></div>${photoHtml(job.id,name,renderJob)}`;
  startMatch();renderContact();$("#job-donebox").innerHTML=doneBoxHtml(job,"helper",name);
  const steps=[["jtAcceptT","jtAcceptS"],["jtWayT","jtWayS"],["jtArriveT","jtArriveS"],["jtDoneT","jtDoneS"]];
  const cur=job.arrived_at?4:st>=3?3:2;
  $("#job-timeline").innerHTML=steps.map((s,i)=>{const n=i+1,cls=n<cur?"done":n===cur?"now":"";
    const chip=n===3&&!job.arrived_at?`<button class="tl-chip" id="job-arrived" type="button">${IC.pin}<span>${esc(t("imHere"))}</span></button>`:"";
    return `<li class="${cls}"><span class="b">${n<cur?IC.check:""}</span><span class="l"><b>${esc(t(s[0]))}</b>${n<=cur+1?`<span>${esc(t(s[1],{name}))}</span>`:""}</span>${chip}</li>`;}).join("");
  let acts;const canDoneJ=job.arrived_at&&!job.done_by_helper_at&&!job.done_by_requester_at;
  $("#job-donebtn").innerHTML=canDoneJ?`<button class="btn done-big" id="job-done">${IC.check}<span>${esc(t("markDone"))}</span></button>`:"";
  if(canDoneJ)
    acts=`<div class="row2"><button class="btn ghost" id="job-nav"><span style="width:20px;height:20px">${IC.map}</span>${esc(t("navShort"))}</button><button class="btn ghost" id="job-cancel">${esc(t("cancel"))}</button></div>`;
  else{acts=`<button class="btn" id="job-nav"><span style="width:20px;height:20px">${IC.map}</span>${esc(t("navigate"))}</button>`;
    if(!(job.done_by_helper_at||job.done_by_requester_at))acts+=`<button class="btn ghost" id="job-cancel">${esc(t("cancel"))}</button>`;}
  $("#job-actions").innerHTML=acts;
  $("#job-nav").onclick=openNav;if($("#job-cancel"))$("#job-cancel").onclick=()=>openCancel(true);
  if($("#job-arrived"))$("#job-arrived").onclick=markArrivedHelper;
  if($("#job-done"))$("#job-done").onclick=()=>markJobDone(false);
  $("#job-info").innerHTML=`<p class="note-pay">${IC.info}<span>${esc(t("payNoticeHelper",{name:(jobPerson&&jobPerson.first_name)||"the person you help"}))}</span></p>`;
  updateLocateFab();}
const localArrived={};
async function markArrivedHelper(){if(!job)return;
  try{const {data,error}=await sb.rpc("mark_arrived",{p_request:job.id});
    if(error){if(isMissingFn(error)){localArrived[job.id]=new Date().toISOString();job={...job,arrived_at:localArrived[job.id]};}else throw error;}
    else{const row=Array.isArray(data)?data[0]:data;if(row)job=row;}
    renderJob();}
  catch(e){toast(authError(e),"err");}}
async function markJobDone(skipAsk){if(!job)return;
  if(!skipAsk&&!(await ask(t("doneTitle"),t("doneText"),t("doneYes"),t("notYet"))))return;
  try{const row=await confirmDoneFor(job,(jobPerson&&jobPerson.first_name)||"");
    if(row.status==="resolved")finishJob();else{job={...job,...row};renderJob();}}
  catch(e){toast(t("tryAgain"),"err");}}
function finishJob(byOther){if(!job)return;const id=job.id,other=job.requester_id,person=jobPerson;
  if(byOther&&!job.done_by_helper_at)alertTone();
  endJob(byOther&&!job.done_by_helper_at?t("doneByOther",{name:(person&&person.first_name)||""}):t("jobResolved"));setTimeout(()=>openRating(id,other,person,"helper"),400);}
function openNav(){const d=jobDest();if(!d)return;const ll=d[1]+","+d[0];
  const apps=[["Google Maps","#1a73e8","G",`https://www.google.com/maps/dir/?api=1&destination=${ll}&travelmode=driving`],
    ["Apple Maps","#111","",`https://maps.apple.com/?daddr=${ll}&dirflg=d`],
    ["Waze","#33ccff","W",`https://waze.com/ul?ll=${ll}&navigate=yes`]];
  $("#nav-list").innerHTML=apps.map(a=>`<a class="menu-item nav-app" href="${a[3]}" target="_blank" rel="noopener"><i style="background:${a[1]}">${a[2]}</i><span class="t">${a[0]}</span></a>`).join("");
  showSheet("sh-nav");}

/* ---------- requester side: counter-offers on my request ---------- */
async function pollCounters(){if(!active||active.status!=="open"||sqlV2===false)return;
  try{const {data,error}=await sb.from("counter_offers").select("*").eq("request_id",active.id).in("status",["pending","declined","accepted"]).order("created_at");
    if(error){if(isMissingColumn(error)||/relation|does not exist|PGRST205/i.test(error.message||""))sqlV2=false;return;}
    sqlV2=true;const ids=new Set(reqCounters.map(c=>c.id));const rows=data||[];
    const need=rows.filter(c=>!c._p).map(c=>c.helper_id);
    if(need.length){const {data:ps}=await sb.from("profiles").select(PUB_COLS).in("id",need);
      rows.forEach(c=>c._p=(ps||[]).find(p=>p.id===c.helper_id)||{first_name:"A Mate"});}
    if(rows.some(c=>!ids.has(c.id)&&c.status==="pending"))chime();
    const gone=reqCounters.find(c=>c.status==="accepted"&&!rows.find(x=>x.id===c.id));
    if(gone)toast(t("helperPassed",{name:gone._p&&gone._p.first_name||""}));
    reqCounters=rows;renderActive();}catch(e){}}
function countersHtml(){if(!active||active.status!=="open"||!reqCounters.length)return "";
  const agreed=reqCounters.find(c=>c.status==="accepted");
  if(agreed)return `<div class="counter-card agreed"><div style="display:flex;gap:12px;align-items:center"><div class="avatar md">${avatarHtml(agreed._p)}</div>
    <div><b>${esc(t("waitConfirm",{name:agreed._p.first_name||"",p:money(agreed.amount)}))}</b><div class="small muted">${esc(t("waitConfirmSub"))}</div></div><span class="spin dark"></span></div></div>`;
  const pend=reqCounters.filter(c=>c.status==="pending"),decl=reqCounters.filter(c=>c.status==="declined");
  return pend.map(c=>`<div class="counter-card"><div style="display:flex;gap:12px;align-items:center"><div class="avatar md">${avatarHtml(c._p)}</div>
    <div><b>${esc(t("counterFrom",{name:c._p.first_name,p:money(c.amount)}))}</b>${vb(c._p,true)}<div class="small muted">${esc(t("counterFromSub",{p:money(active.offer_amount)}))}${Number(c._p.helps_given)?" · "+esc(t("helpsCount2",{n:c._p.helps_given})):""}</div></div></div>
    <div class="row2"><button class="btn ghost slim" data-cdecl="${c.id}">${esc(t("declineCounter"))}</button><button class="btn slim" data-cacc="${c.id}">${esc(t("acceptCounter"))}</button></div></div>`).join("")
    +(decl.length?`<div class="offers-old"><div class="reqs-head"><span class="eyebrow">${esc(t("declinedOffers"))}</span><span class="tiny faint">${esc(t("declinedOffersSub"))}</span></div>
      ${decl.map(c=>`<div class="offer-row"><div class="avatar sm">${avatarHtml(c._p)}</div><div class="t"><b>${esc(c._p.first_name||"")}${vb(c._p)}</b><span>${esc(money(c.amount))}</span></div>
      <button class="btn slim" data-cacc="${c.id}">${esc(t("acceptCounter"))}</button></div>`).join("")}</div>`:"");}
async function respondCounter(id,acc){
  try{const {data,error}=await sb.rpc("respond_counter_offer",{p_id:id,p_accept:acc});if(error)throw error;
    const c=reqCounters.find(x=>x.id===id);
    reqCounters=acc?reqCounters.filter(x=>x.id===id).map(x=>({...x,status:"accepted"})):reqCounters.map(x=>x.id===id?{...x,status:"declined"}:x);
    if(acc){const row=Array.isArray(data)?data[0]:data;if(row)active.offer_amount=row.amount;toast(t("counterAcceptedReq",{name:c&&c._p.first_name||""}));}
    renderActive();}catch(e){toast(authError(e),"err");}}

/* =====================================================================
   Stage 3: chat, calls, safety, done by both, ratings, badges,
   reports and blocks, account standing, waitlist, trip viewer
   ===================================================================== */
/* the person you're matched with right now (either side) */
let match=null;          /* {id, other, name, person, role:"requester"|"helper"} */
let chatMsgs=[],chatUnread=0,chatBusy=false,lastSig=0,sigBusy=false;
let call=null,incoming=null,ringTimer=null,iceCache=null,standing=null,myRep=null;
const repCache=new Map();
function repCached(uid,rerender){if(!uid)return null;const c=repCache.get(uid);
  if(!c||Date.now()-c.at>120000){if(!c||!c.loading){repCache.set(uid,{v:c?c.v:null,at:c?c.at:0,loading:true});
    reputation2(uid).then(v=>{repCache.set(uid,{v,at:Date.now()});if(rerender)rerender();});}}
  return c?c.v:null;}
async function reputation2(uid){try{const {data,error}=await sb.rpc("get_reputation",{p_user:uid});return error?null:data;}catch(e){return null;}}

function currentMatch(){
  if(job&&jobPerson)return {id:job.id,other:job.requester_id,name:jobPerson.first_name||"",person:jobPerson,role:"helper",req:job};
  if(active&&active.status==="accepted"&&active.helper_id)return {id:active.id,other:active.helper_id,name:(helperProfile&&helperProfile.first_name)||"",person:helperProfile||{},role:"requester",req:active};
  return null;}
function startMatch(){const m=currentMatch();if(!m)return;
  if(match&&match.id===m.id){match=m;return;}
  stopMatch();match=m;chatMsgs=[];chatUnread=0;lastSig=0;
  pollChat();timers.chat=setInterval(pollChat,3000);
  timers.sig=setInterval(pollSignals,2000);pollSignals();}
function stopMatch(){clearInterval(timers.chat);clearInterval(timers.sig);priceReqs=[];priceSeen=new Set();priceInit=false;
  if(call)endCall(true);if(incoming)hideIncoming();
  match=null;chatMsgs=[];chatUnread=0;if(openSheet==="sh-chat")hideSheet();}

/* ---------- contact bar (chat / call / safety) ---------- */
function contactBarHtml(){
  return `<button class="cbtn" data-cb="chat"><span class="ic">${IC.chat}</span><span>${esc(t("chat"))}</span>${chatUnread?`<i class="badge">${chatUnread>9?"9+":chatUnread}</i>`:""}</button>
    <button class="cbtn" data-cb="call"><span class="ic">${IC.phone}</span><span>${esc(t("call"))}</span></button>
    <button class="cbtn safety" data-cb="safety"><span class="ic">${IC.shield}</span><span>${esc(t("safety"))}</span></button>`;}
function renderContact(){const html=match?contactBarHtml():"";
  const a=$("#act-contact"),j=$("#job-contact");
  if(a){a.innerHTML=match&&match.role==="requester"?html:"";a.classList.toggle("hidden",!(match&&match.role==="requester"));}
  if(j)j.innerHTML=match&&match.role==="helper"?`<button class="cbtn nav" data-cb="nav"><span class="ic">${IC.map}</span><span>${esc(t("navShort"))}</span></button>`+html:"";}
function onContact(e){const b=e.target.closest("[data-cb]");if(!b)return;
  const k=b.dataset.cb;if(k==="chat")openChat();else if(k==="call")startCall();else if(k==="nav")openNav();else openSafety();}

/* ---------- chat ---------- */
async function pollChat(){if(!match||chatBusy)return;const id=match.id;chatBusy=true;
  try{const {data,error}=await sb.from("messages").select("*").eq("request_id",id).order("created_at",{ascending:true}).limit(200);
    if(error||!match||match.id!==id)return;
    const before=chatMsgs.length,rows=data||[];
    const fresh=rows.filter(m=>!chatMsgs.find(x=>x.id===m.id)&&m.sender_id!==user.id);
    chatMsgs=rows;
    if(openSheet==="sh-chat"&&!document.hidden){if(rows.some(m=>m.sender_id!==user.id&&!m.read_at))markRead();chatUnread=0;}
    else chatUnread=rows.filter(m=>m.sender_id!==user.id&&!m.read_at).length;
    if(fresh.length&&before>0){chime();
      if(document.hidden&&"Notification" in window&&Notification.permission==="granted"){
        try{new Notification(t("newMessage",{name:match.name}),{body:fresh[fresh.length-1].body,icon:"icon-192.png",tag:"rm-chat-"+id});}catch(e){}}}
    if(before>0)cpNotice(fresh);cpApply();
    await pollPrice(id);
    /* a price change waiting for my answer counts as unread too */
    if(!(openSheet==="sh-chat"&&!document.hidden))chatUnread+=priceReqs.filter(r=>r.status==="pending"&&r.requested_by!==user.id).length;
    renderChat();renderContact();
  }catch(e){}finally{chatBusy=false;}}

/* ---------- price changes agreed in chat (price_change_requests, r49 backend) ---------- */
let priceReqs=[],priceSeen=new Set(),priceInit=false;
function matchPrice(){const r=(match&&match.req)||job||active;return Number(r&&r.offer_amount)||0;}
async function pollPrice(id){if(!match||match.id!==id)return;
  try{const {data,error}=await sb.from("price_change_requests").select("*").eq("request_id",id).order("created_at",{ascending:true});
    if(error||!match||match.id!==id)return;const rows=data||[];
    rows.forEach(r=>{if(priceSeen.has(r.id+r.status))return;priceSeen.add(r.id+r.status);if(!priceInit)return;
      if(r.status==="pending"&&r.requested_by!==user.id){chime();toast(t("pcNew",{name:match.name,p:money(r.to_amount)}));}
      /* only a newly accepted request changes the price; older ones may have been replaced by a direct update */
      if(r.status==="accepted"){toast(t("priceNow",{p:money(r.to_amount)}));if(Number(r.to_amount)!==matchPrice())applyPrice(r.to_amount);}});
    priceInit=true;priceReqs=rows;
  }catch(e){}}
function applyPrice(v){v=Number(v);if(job&&match&&job.id===match.id){job={...job,offer_amount:v};renderJob();}
  if(active&&match&&active.id===match.id){active={...active,offer_amount:v};renderActive();}
  if(match)match.req={...match.req,offer_amount:v};renderPriceBar();}
function pcNeedsYes(v){if(!match)return true;const now=matchPrice();
  return match.role==="requester"?v<now:v>now;}   /* the driver lowering it, or the Mate raising it */
function pcLabel(){const v=Math.round(Number($("#pc-input").value));const b=$("#pc-send span");if(!b||!match)return;
  b.textContent=(v>0&&v!==matchPrice()&&!pcNeedsYes(v))?t("updateBtn"):t("askPrice");}
function renderPriceBar(){if(!match)return;$("#chat-price-v").textContent=money(matchPrice());
  $("#chat-price-btn span").textContent=t("changePrice");pcLabel();}
function priceCardHtml(r){const mine=r.requested_by===user.id;const tm=new Date(r.created_at).toLocaleTimeString([],{hour:"numeric",minute:"2-digit"});
  let foot="";
  if(r.status==="pending")foot=mine?`<div class="pc-foot"><span class="small muted">${esc(t("pcWaiting",{name:match.name}))}</span><button class="btn ghost slim" data-pc-wd="${r.id}">${esc(t("pcWithdraw"))}</button></div>`
    :`<div class="row2"><button class="btn ghost slim" data-pc-dec="${r.id}">${esc(t("pcDecline"))}</button><button class="btn slim" data-pc-acc="${r.id}">${esc(t("pcAccept",{p:money(r.to_amount)}))}</button></div>`;
  else{const direct=r.status==="accepted"&&r.responded_by&&r.responded_by===r.requested_by;
    const k=direct?"pcApplied":({accepted:"pcAccepted",declined:"pcDeclined",withdrawn:"pcWithdrawn",superseded:"pcSuperseded",expired:"pcExpired"}[r.status]||"pcExpired");
    foot=`<div class="pc-status ${r.status}">${r.status==="accepted"?IC.check:""}<span>${esc(t(k,{p:money(r.status==="accepted"?r.to_amount:r.from_amount)}))}</span></div>`;}
  const up=Number(r.to_amount)>Number(r.from_amount),direct0=r.status==="accepted"&&r.responded_by&&r.responded_by===r.requested_by;
  const head=direct0?(mine?t(up?"pcYouRaised":"pcYouLowered"):t(up?"pcTheyRaised":"pcTheyLowered",{name:match.name})):(mine?t("pcYouAsked"):t("pcTheyAsked",{name:match.name}));
  return `<div class="pc-card ${r.status}"><div class="pc-head"><span>${esc(head)}</span><time>${esc(tm)}</time></div>
    <div class="pc-amt"><s>${esc(money(r.from_amount))}</s><span class="arr">→</span><b>${esc(money(r.to_amount))}</b></div>${foot}</div>`;}
/* A LOWER price from the person who asked for help needs the helper's yes (Noor). The live backend only lets the
   helper send price requests, so this one travels as chat messages the app recognises:
     "Price change request: $20 → $15. Please accept or decline in RoadMate."
     "Accepted the new price: $15."   /   "Declined the new price. It stays $20."   /   "Withdrew my price change request."
   These older asks still show and can still be answered; new asks use price_change_requests for both people. */
const CP_REQ=/^Price change request: \$([\d.]+) → \$([\d.]+)\./,CP_ACC=/^Accepted the new price: \$([\d.]+)\.$/,CP_DEC=/^Declined the new price\. It stays \$([\d.]+)\.$/,CP_WD=/^Withdrew my price change request\.$/;
function cpList(){const out=[];let cur=null;
  chatMsgs.forEach(m=>{const b=m.body||"";let x;
    if((x=b.match(CP_REQ))){if(cur&&cur.status==="pending")cur.status="superseded";cur={id:m.id,by:m.sender_id,from:Number(x[1]),to:Number(x[2]),at:m.created_at,status:"pending"};out.push(cur);}
    else if(cur&&cur.status==="pending"&&m.sender_id!==cur.by&&(x=b.match(CP_ACC))&&Number(x[1])===cur.to){cur.status="accepted";cur.ansAt=m.created_at;}
    else if(cur&&cur.status==="pending"&&m.sender_id!==cur.by&&CP_DEC.test(b)){cur.status="declined";cur.ansAt=m.created_at;}
    else if(cur&&cur.status==="pending"&&m.sender_id===cur.by&&CP_WD.test(b)){cur.status="withdrawn";}});
  return out;}
function cpPendingForMe(){return cpList().filter(c=>c.status==="pending"&&c.by!==user.id);}
function cpCardHtml(c){const mine=c.by===user.id;const tm=new Date(c.at).toLocaleTimeString([],{hour:"numeric",minute:"2-digit"});
  let foot="";
  if(c.status==="pending")foot=mine?`<div class="pc-foot"><span class="small muted">${esc(t("pcWaiting",{name:match.name}))}</span><button class="btn ghost slim" data-cp-wd="${c.id}">${esc(t("pcWithdraw"))}</button></div>`
    :`<div class="row2"><button class="btn ghost slim" data-cp-dec="${c.id}">${esc(t("pcDecline"))}</button><button class="btn slim" data-cp-acc="${c.id}">${esc(t("pcAccept",{p:money(c.to)}))}</button></div>`;
  else{const k={accepted:"pcAccepted",declined:"pcDeclined",withdrawn:"pcWithdrawn",superseded:"pcSuperseded"}[c.status]||"pcExpired";
    foot=`<div class="pc-status ${c.status}">${c.status==="accepted"?IC.check:""}<span>${esc(t(k,{p:money(c.status==="accepted"?c.to:c.from)}))}</span></div>`;}
  return `<div class="pc-card ${c.status}"><div class="pc-head"><span>${esc(mine?t("pcYouAskedLower"):t("pcTheyAskedLower",{name:match.name}))}</span><time>${esc(tm)}</time></div>
    <div class="pc-amt"><s>${esc(money(c.from))}</s><span class="arr">→</span><b>${esc(money(c.to))}</b></div>${foot}</div>`;}
/* the requester's app puts an accepted lower price into effect (once) */
const cpApplied=new Set();
async function cpApply(){if(!match||match.role!=="requester")return;
  for(const c of cpList()){if(c.status!=="accepted"||c.by!==user.id||cpApplied.has(c.id))continue;cpApplied.add(c.id);
    if(lsGet("cpdone:"+c.id)==="1")continue;lsSet("cpdone:"+c.id,"1");
    if(matchPrice()===c.to)continue;
    try{const {data}=await sb.from("help_requests").select("offer_amount").eq("id",match.id).maybeSingle();   /* the helper may have set it already */
      if(data&&Number(data.offer_amount)===c.to){applyPrice(c.to);continue;}if(data&&Number(data.offer_amount)!==c.from)continue;}catch(e){}
    if(matchPrice()!==c.from)continue;   /* the price moved since: leave it */
    /* the Mate's app sets an agreed lower price (accept_lower_price); nothing to set from this side */}}
/* new chat lines about a lower price: tell the person */
function cpNotice(fresh){if(!match)return;
  fresh.forEach(m=>{const b=m.body||"";let x;
    if((x=b.match(CP_REQ))){toast(t("cpNew",{name:match.name,p:money(Number(x[2]))}));
      playAlert(()=>cpPendingForMe().length>0&&openSheet!=="sh-chat");}
    else if((x=b.match(CP_ACC)))toast(t("cpAccepted",{name:match.name,p:money(Number(x[1]))}));
    else if((x=b.match(CP_DEC)))toast(t("cpDeclined",{name:match.name,p:money(Number(x[1]))}));});}
async function answerCp(id,kind){const c=cpList().find(x=>x.id===id);if(!c||c.status!=="pending"){renderChat();return;}
  stopAlert();
  if(kind==="acc"){
    /* the helper sets the lower price; with the older database the requester's app does it */
    const {error}=await sb.rpc("accept_lower_price",{p_request:match.id,p_from:c.from,p_to:c.to});
    if(error&&!isMissingFn(error)){toast(/already changed/i.test(error.message||"")?t("cpStale"):t("pcFailed"),"err");return;}
    if(!error)applyPrice(c.to);
    await sendChat(t("cpAccMsg",{p:money(c.to)}));}
  else if(kind==="dec")await sendChat(t("cpDecMsg",{p:money(c.from)}));
  else if(kind==="wd")await sendChat(t("cpWdMsg"));
  renderChat();renderContact();}
let pcVal=0;
function openPriceEdit(){const now=matchPrice();pcVal=match&&match.role==="helper"?Math.max(0,now-5):Math.max(5,now+5);$("#pc-input").value=pcVal;pcLabel();$("#chat-price").classList.add("hidden");$("#chat-price-edit").classList.remove("hidden");}
function closePriceEdit(){$("#chat-price-edit").classList.add("hidden");$("#chat-price").classList.remove("hidden");}
async function sendPriceReq(){if(!match)return;const v=Math.round(Number($("#pc-input").value));
  if(!(v>=0&&v<=1000)){toast(t("tryAgain"),"err");return;}if(v===matchPrice()){toast(t("pcSame"),"err");return;}
  const btn=$("#pc-send");btn.disabled=true;
  try{
    /* every change after matching is an agreement: it only takes effect when the other person accepts (v9) */
    const {data,error}=await sb.rpc("request_price_change",{p_request:match.id,p_amount:v});if(error)throw error;
    const row=Array.isArray(data)?data[0]:data;
    if(row&&row.status==="accepted")applyPrice(row.to_amount);   /* in their favour: it's the new price now */
    closePriceEdit();await pollPrice(match.id);renderChat(true);}
  catch(e){toast((e&&e.message&&!/fetch|network/i.test(e.message))?e.message:t("pcFailed"),"err");}finally{btn.disabled=false;}}
async function answerPrice(id,kind){if(!match)return;
  try{const {data,error}=kind==="wd"?await sb.rpc("withdraw_price_change",{p_id:id}):await sb.rpc("respond_price_change",{p_id:id,p_accept:kind==="acc"});
    if(error)throw error;const row=Array.isArray(data)?data[0]:data;
    if(row&&row.status==="accepted")applyPrice(row.to_amount);
    await pollPrice(match.id);renderChat();}
  catch(e){toast((e&&e.message&&!/fetch|network/i.test(e.message))?e.message:t("pcFailed"),"err");await pollPrice(match.id);renderChat();}}
function markRead(){if(match)sb.rpc("mark_messages_read",{p_request:match.id}).then(()=>{},()=>{});}
function openChat(){if(!match)return;
  $("#chat-avatar").innerHTML=avatarHtml(match.person);$("#chat-name").innerHTML=esc(match.name)+vb(match.person);
  $("#chat-sub").textContent=typeFor(match.req.help_type).db;
  const q=(match.role==="helper"?S.quickHelper:S.quickRequester)||[];
  $("#chat-quick").innerHTML=q.map(x=>`<button class="chip" type="button">${esc(x)}</button>`).join("");
  $$("#chat-quick .chip").forEach(b=>b.onclick=()=>sendChat(b.textContent));
  $("#chat-input").placeholder=t("chatPh");closePriceEdit();renderPriceBar();
  showSheet("sh-chat");chatUnread=0;renderContact();renderChat(true);markRead();
  if(window.innerWidth>=760)setTimeout(()=>$("#chat-input").focus(),120);}
function renderChat(scroll){if(openSheet!=="sh-chat")return;const el=$("#chat-list");
  const atEnd=el.scrollHeight-el.scrollTop-el.clientHeight<60;
  const tm=d=>new Date(d).toLocaleTimeString([],{hour:"numeric",minute:"2-digit"});
  /* read receipts: ticks on my messages, and "Read 3:21 PM" under the last one */
  let lastMine=-1;chatMsgs.forEach((m,i)=>{if(m.sender_id===user.id&&!/^Heads up from RoadMate/.test(m.body||""))lastMine=i;});
  const items=chatMsgs.map((m,i)=>({at:m.created_at,i})).concat(priceReqs.map(r=>({at:r.created_at,pc:r}))).sort((a,b)=>new Date(a.at)-new Date(b.at));
  const cps=cpList();
  el.innerHTML=items.length?items.map(it=>{if(it.pc)return priceCardHtml(it.pc);const i=it.i,m=chatMsgs[i];
      const cp=cps.find(c=>c.id===m.id);if(cp)return cpCardHtml(cp);const mine=m.sender_id===user.id,auto=/^Heads up from RoadMate/.test(m.body||"");
      const tick=mine&&!auto?`<i class="tick${m.read_at?" read":""}" aria-label="${esc(m.read_at?t("msgRead"):t("msgSent"))}">${m.read_at?"✓✓":"✓"}</i>`:"";
      const rcpt=i===lastMine?`<div class="rcpt">${esc(m.read_at?t("readAt",{t:tm(m.read_at)}):t("msgSent"))}</div>`:"";
      if(m.is_photo){const ph=chatPhoto(m.id);
        return `<div class="msg photo${mine?" me":""}">${ph?`<button type="button" data-photo="m:${esc(m.id)}" aria-label="${esc(t("photoTap"))}"><img src="${esc(ph)}" alt="${esc(t("chatPhotoMsg"))}"></button>`:`<span class="ph-wait">${IC.camera}</span>`}<time>${esc(tm(m.created_at))}${tick}</time></div>${rcpt}`;}
      return `<div class="msg${mine?" me":""}${auto?" auto":""}"><span>${esc(m.body)}</span><time>${esc(tm(m.created_at))}${tick}</time></div>${rcpt}`;}).join("")
    :`<p class="small muted chat-empty">${esc(t("chatEmpty"))}</p>`;
  if(scroll||atEnd)el.scrollTop=el.scrollHeight;}
function chatPhoto(id){const k="m:"+id;if(k in photoCache)return photoCache[k];photoCache[k]=null;
  sb.rpc("get_chat_photo",{p_message:id}).then(({data})=>{if(data&&/^data:image\//.test(data)){photoCache[k]=data;renderChat(false);}}).catch(()=>{});
  return null;}
async function sendChatPhoto(){const inp=$("#chat-photo-file"),f=inp.files&&inp.files[0];inp.value="";if(!f||!match)return;
  const id=match.id,b=$("#chat-photo");b.disabled=true;
  try{const ph=await shrinkPhoto(f);const {data,error}=await sb.rpc("send_chat_photo",{p_request:id,p_data:ph});
    if(error)throw error;const row=Array.isArray(data)?data[0]:data;
    if(row){photoCache["m:"+row.id]=ph;if(match&&match.id===id&&!chatMsgs.find(x=>x.id===row.id)){chatMsgs.push(row);renderChat(true);}}}
  catch(e){toast(/block/i.test((e&&e.message)||"")?t("chatBlocked"):t("chatPhotoFailed"),"err");}
  finally{b.disabled=false;}}
async function sendChat(text){text=String(text||"").trim().slice(0,500);if(!text||!match)return false;
  const id=match.id;
  const {data,error}=await sb.from("messages").insert({request_id:id,sender_id:user.id,body:text}).select().single();
  if(error){toast(/block/i.test(error.message||"")?t("chatBlocked"):t("chatFailed"),"err");return false;}
  if(match&&match.id===id&&!chatMsgs.find(x=>x.id===data.id)){chatMsgs.push(data);renderChat(true);}
  return true;}

/* ---------- calls (WebRTC through the existing call_signals backend; never recorded) ---------- */
const STUN=[{urls:["stun:stun.l.google.com:19302","stun:stun.cloudflare.com:3478"]}];
function callSupported(){return typeof RTCPeerConnection!=="undefined"&&!!(navigator.mediaDevices&&navigator.mediaDevices.getUserMedia);}
async function iceServers(){if(iceCache&&Date.now()-iceCache.at<6e5)return iceCache.s;
  try{const {data:s}=await sb.auth.getSession();const tok=s&&s.session&&s.session.access_token;if(!tok)throw 0;
    const r=await withTimeout(fetch(SB_URL+"/functions/v1/turn-credentials",{method:"POST",
      headers:{apikey:SB_KEY,Authorization:"Bearer "+tok,"Content-Type":"application/json"},body:"{}"}),4000);
    const j=await r.json();let l=j&&j.iceServers;if(l&&!Array.isArray(l))l=[l];
    l=(l||[]).map(e=>({urls:(Array.isArray(e.urls)?e.urls:[e.urls]).filter(u=>typeof u==="string"&&!/:53(\?|$)/.test(u)),
      ...(e.username?{username:e.username}:{}),...(e.credential?{credential:e.credential}:{})})).filter(e=>e.urls.length);
    if(l.length){iceCache={s:l,at:Date.now()};return l;}}catch(e){}
  return STUN;}
async function sendSig(kind,payload,callId){if(!match)return false;
  try{const {error}=await sb.rpc("send_call_signal",{p_request:match.id,p_call:callId,p_kind:kind,p_payload:payload||null});return !error;}catch(e){return false;}}
async function pollSignals(){if(!match||sigBusy)return;const id=match.id;sigBusy=true;
  try{const {data,error}=await sb.rpc("poll_call_signals",{p_request:id,p_after:lastSig});
    if(error||!match||match.id!==id)return;
    for(const s of (data||[])){if(s.id<=lastSig)continue;lastSig=s.id;onSignal(s);}
  }catch(e){}finally{sigBusy=false;}}
function onSignal(s){if(!match||s.sender_id!==match.other)return;
  const fresh=Date.now()-new Date(s.created_at).getTime()<45000;
  if(s.kind==="offer"){if(!fresh)return;
    if(call){if(call.state==="calling"&&user.id<s.sender_id)return;   /* both called at once: one side wins */
      if(call.state==="calling"){const mine=call.id;cleanupCall();sendSig("end",{reason:"glare"},mine);}
      else{sendSig("busy",null,s.call_id);return;}}
    if(incoming&&incoming.id===s.call_id)return;
    incoming={id:s.call_id,sdp:s.payload&&s.payload.sdp,ice:[]};showIncoming();return;}
  if(incoming&&s.call_id===incoming.id){
    if(s.kind==="ice"&&s.payload&&s.payload.candidate)incoming.ice.push(s.payload.candidate);
    else if(s.kind==="end"||s.kind==="decline"){hideIncoming();toast(t("callEnded"));}
    return;}
  if(!call||s.call_id!==call.id)return;
  if(s.kind==="answer"&&s.payload&&s.payload.sdp&&!call.answered){call.answered=true;
    call.pc.setRemoteDescription({type:"answer",sdp:s.payload.sdp}).then(flushIce).catch(()=>failCall(t("callFailed")));
    stopRing();setCallUi("connecting");clearTimeout(call.ringTo);
    call.connTo=setTimeout(()=>{if(call&&call.state!=="in-call")failCall(t("callFailed"));},20000);}
  else if(s.kind==="ice"&&s.payload&&s.payload.candidate){
    if(call.pc.remoteDescription)call.pc.addIceCandidate(s.payload.candidate).catch(()=>{});else call.ice.push(s.payload.candidate);}
  else if(s.kind==="decline")failCall(t("callDeclined",{name:match.name}));
  else if(s.kind==="busy")failCall(t("callBusy",{name:match.name}));
  else if(s.kind==="end"){cleanupCall();hideSheet();toast(t("callEnded"));}}
function flushIce(){if(call)call.ice.splice(0).forEach(c=>call.pc.addIceCandidate(c).catch(()=>{}));}
function makePc(callId,servers){const pc=new RTCPeerConnection({iceServers:servers});
  pc.onicecandidate=e=>{if(e.candidate)sendSig("ice",{candidate:e.candidate.toJSON?e.candidate.toJSON():e.candidate},callId);};
  pc.ontrack=e=>{const a=$("#call-audio");a.srcObject=(e.streams&&e.streams[0])||new MediaStream([e.track]);a.play&&a.play().catch(()=>{});};
  pc.onconnectionstatechange=()=>{if(!call||call.pc!==pc)return;const st=pc.connectionState;
    if(st==="connected"){stopRing();clearTimeout(call.connTo);clearTimeout(call.ringTo);call.state="in-call";
      if(!call.startedAt){call.startedAt=Date.now();call.tick=setInterval(()=>{const s=Math.floor((Date.now()-call.startedAt)/1000);
        $("#call-timer").textContent=Math.floor(s/60)+":"+String(s%60).padStart(2,"0");renderCallPill();},500);}
      setCallUi("in-call");}
    else if(st==="failed")failCall(t("callFailed"));};
  return pc;}
async function getMic(){try{if(navigator.audioSession)navigator.audioSession.type="play-and-record";}catch(e){}   /* undo the alert's "playback" mode, which blocks the mic on iPhone */
  try{return await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}});}
  catch(e){if(e&&e.name==="NotAllowedError")throw e;return navigator.mediaDevices.getUserMedia({audio:true});}}
async function startCall(){if(!match)return;stopAlert();if(call||incoming){setCallUi(call?call.state:"incoming");showSheet("sh-call");return;}
  if(!callSupported()){toast(t("callUnsupported"),"err");return;}
  let stream;try{stream=await getMic();}catch(e){toast(t("callMic"),"err");return;}
  const id=(crypto.randomUUID&&crypto.randomUUID())||String(Date.now());
  const pc=makePc(id,await iceServers());stream.getTracks().forEach(tr=>pc.addTrack(tr,stream));
  call={id,pc,stream,ice:[],state:"calling",muted:false,startedAt:0};
  setCallUi("calling");showSheet("sh-call");
  try{const offer=await pc.createOffer({offerToReceiveAudio:true});await pc.setLocalDescription(offer);
    if(!(await sendSig("offer",{sdp:offer.sdp},id)))throw new Error("signal");}
  catch(e){failCall(t("callFailed"));return;}
  startRing(true);
  try{sb.functions.invoke("push-alerts",{body:{action:"call",requestId:match.id}}).catch(()=>{});}catch(e){}
  call.ringTo=setTimeout(()=>{if(call&&call.id===id&&call.state==="calling"){sendSig("end",{reason:"no-answer"},id);failCall(t("callNoAnswer"));}},30000);}
function showIncoming(){if(!match)return;startRing(false);setCallUi("incoming");showSheet("sh-call");
  if(document.hidden&&"Notification" in window&&Notification.permission==="granted"){try{new Notification(t("incomingCall",{name:match.name}),{icon:"icon-192.png",tag:"rm-call"});}catch(e){}}
  incoming.timeout=setTimeout(()=>{if(incoming){hideIncoming();}},35000);}
function hideIncoming(){if(incoming)clearTimeout(incoming.timeout);incoming=null;stopRing();if(!call&&openSheet==="sh-call")hideSheet();}
async function acceptCall(){if(!incoming)return;stopAlert();const inc=incoming;clearTimeout(inc.timeout);stopRing();
  if(!callSupported()){sendSig("decline",{reason:"unsupported"},inc.id);hideIncoming();toast(t("callUnsupported"),"err");return;}
  let stream;try{stream=await getMic();}catch(e){sendSig("decline",{reason:"mic"},inc.id);hideIncoming();toast(t("callMic"),"err");return;}
  incoming=null;const pc=makePc(inc.id,await iceServers());stream.getTracks().forEach(tr=>pc.addTrack(tr,stream));
  call={id:inc.id,pc,stream,ice:inc.ice.slice(),state:"connecting",muted:false,startedAt:0};setCallUi("connecting");
  try{await pc.setRemoteDescription({type:"offer",sdp:inc.sdp});flushIce();
    const ans=await pc.createAnswer();await pc.setLocalDescription(ans);
    if(!(await sendSig("answer",{sdp:ans.sdp},inc.id)))throw new Error("signal");}
  catch(e){failCall(t("callFailed"));return;}
  call.connTo=setTimeout(()=>{if(call&&call.state!=="in-call")failCall(t("callFailed"));},20000);}
function declineCall(){if(!incoming)return;sendSig("decline",null,incoming.id);hideIncoming();}
function cleanupCall(){stopRing();if(!call)return;clearTimeout(call.ringTo);clearTimeout(call.connTo);clearInterval(call.tick);
  try{call.stream.getTracks().forEach(tr=>tr.stop());}catch(e){}try{call.pc.close();}catch(e){}
  call=null;renderCallPill();const a=$("#call-audio");if(a)a.srcObject=null;try{if(navigator.audioSession)navigator.audioSession.type="auto";}catch(e){}}
function endCall(silent){if(!call)return;sendSig("end",null,call.id);cleanupCall();if(openSheet==="sh-call")hideSheet();if(!silent)toast(t("callEnded"));}
function failCall(msg){cleanupCall();if(openSheet==="sh-call")hideSheet();toast(msg,"err");}
/* during a call the call screen can be put away: a green pill at the top brings it back */
function callTimeTxt(){if(!call||!call.startedAt)return "";const s=Math.floor((Date.now()-call.startedAt)/1000);return Math.floor(s/60)+":"+String(s%60).padStart(2,"0");}
function renderCallPill(){const p=$("#call-pill");if(!p)return;const show=!!call&&openSheet!=="sh-call";p.classList.toggle("hidden",!show);
  if(show)$("#call-pill-t").textContent=((match&&match.name)||"")+(call.startedAt?" · "+callTimeTxt():" · "+t(call.state==="calling"?"ringing":"connecting"));}
function minimizeCall(){if(call&&openSheet==="sh-call")hideSheet();}
function toggleMute(){if(!call)return;call.muted=!call.muted;call.stream.getAudioTracks().forEach(tr=>tr.enabled=!call.muted);setCallUi(call.state);}
function setCallUi(st){if(!match)return;const name=match.name;
  $("#call-avatar").innerHTML=avatarHtml(match.person);$("#call-name").textContent=name;
  $("#call-state").textContent=st==="incoming"?t("incomingCall",{name}):st==="calling"?t("ringing"):st==="connecting"?t("connecting"):t("inCall",{name});
  $("#call-timer").classList.toggle("hidden",st!=="in-call");$("#call-min").classList.toggle("hidden",st==="incoming");$("#call-grab").classList.toggle("hidden",st==="incoming");
  $("#call-actions").innerHTML=st==="incoming"
    ?`<button class="round red" id="cl-decline" aria-label="${esc(t("declineCall"))}">${IC.phoneDown}</button><button class="round green" id="cl-accept" aria-label="${esc(t("acceptCall"))}">${IC.phone}</button>`
    :`<button class="round ghost${call&&call.muted?" on":""}" id="cl-mute" aria-label="${esc(call&&call.muted?t("unmute"):t("mute"))}">${IC.mic}</button><button class="round red" id="cl-end" aria-label="${esc(t("endCall"))}">${IC.phoneDown}</button>`;
  if($("#cl-accept"))$("#cl-accept").onclick=acceptCall;if($("#cl-decline"))$("#cl-decline").onclick=declineCall;
  if($("#cl-mute"))$("#cl-mute").onclick=toggleMute;if($("#cl-end"))$("#cl-end").onclick=()=>endCall(false);}
/* call sounds: incoming = a clear two-tone ring; outgoing = a normal "ring... ring" while it rings on their side */
let ringEl=null,ringUrls={},ringUnlocked=false;
function ringWav(out){if(ringUrls[out?1:0])return ringUrls[out?1:0];
  try{ringUrls[out?1:0]=out
      ?wavUrl((buf,sr)=>{for(let i=0;i<Math.floor(sr*1.6)&&i<buf.length;i++){const tt=i/sr,env=Math.min(1,tt/.02)*Math.min(1,(1.6-tt)/.05);
          buf[i]=.42*env*(Math.sin(2*Math.PI*440*tt)+Math.sin(2*Math.PI*480*tt));}},1.7)
      :wavUrl((buf,sr)=>[[1046,0],[1318,.16],[1046,.32],[1318,.48],[1046,.9],[1318,1.06],[1046,1.22],[1318,1.38]].forEach(([f,d])=>{
          const st=Math.floor(d*sr),len=Math.floor(.14*sr);for(let j=0;j<len&&st+j<buf.length;j++){const tt=j/sr,env=Math.min(1,tt/.005)*Math.min(1,(.14-tt)/.02);
            buf[st+j]+=.85*env*(.8*Math.sin(2*Math.PI*f*tt)+.2*Math.sin(4*Math.PI*f*tt));}}),1.6);}catch(e){}
  return ringUrls[out?1:0];}
function ringAudio(){if(!ringEl)try{ringEl=new Audio();ringEl.preload="auto";ringEl.setAttribute("playsinline","");}catch(e){ringEl=null;}return ringEl;}
function primeRing(){const el=ringAudio();if(!el||ringUnlocked||ringTimer)return;
  try{if(!silentUrl)silentUrl=wavUrl(()=>{},.05);el.src=silentUrl;const pr=el.play();
    const done=ok=>{try{el.pause();}catch(e){}if(ok)ringUnlocked=true;};
    if(pr&&pr.then)pr.then(()=>done(true)).catch(()=>done(false));else done(true);}catch(e){}}
["pointerdown","touchend","keydown"].forEach(ev=>document.addEventListener(ev,primeRing,{passive:true}));
function ringOnce(out){
  if(!out){try{if(navigator.audioSession&&!call&&navigator.audioSession.type!=="playback")navigator.audioSession.type="playback";}catch(e){}   /* loud, even on silent */
    try{navigator.vibrate&&navigator.vibrate([300,150,300]);}catch(e){}}
  if(lsGet("sounds","1")!=="1"&&!out)return;
  const el=ringAudio(),url=ringWav(out);
  if(el&&url){try{if(el.src!==url)el.src=url;el.muted=false;el.volume=1;el.currentTime=0;const pr=el.play();if(pr&&pr.catch)pr.catch(()=>ringOnceWeb(out));return;}catch(e){}}
  ringOnceWeb(out);}
function ringOnceWeb(out){try{audioCtx=audioCtx||new (window.AudioContext||window.webkitAudioContext)();const now=audioCtx.currentTime;
    if(audioCtx.state==="suspended")audioCtx.resume();
    (out?[[440,0],[480,0],[440,.8],[480,.8]]:[[1046,0],[1318,.16],[1046,.32],[1318,.48]]).forEach(([f,d])=>{const o=audioCtx.createOscillator(),g=audioCtx.createGain();
      o.frequency.value=f;g.gain.setValueAtTime(0.0001,now+d);g.gain.exponentialRampToValueAtTime(out?0.3:0.5,now+d+.03);
      g.gain.exponentialRampToValueAtTime(0.0001,now+d+.35);o.connect(g).connect(audioCtx.destination);o.start(now+d);o.stop(now+d+.4);});}catch(e){}}
function startRing(out){stopRing();ringOnce(out);ringTimer=setInterval(()=>ringOnce(out),out?4000:2400);}
function stopRing(){clearInterval(ringTimer);ringTimer=null;try{if(ringEl)ringEl.pause();}catch(e){}}
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible"&&ringTimer&&incoming&&!call)ringOnce(false);});

/* ---------- safety ---------- */
function trusted(){try{return JSON.parse(lsGet("trusted:"+(user&&user.id),"null"));}catch(e){return null;}}
function openSafety(){if(!match)return;const tc=trusted(),name=match.name;
  const items=[[`sf-share`,IC.share,t("shareTrip"),t("shareTripSub")]];
  if(tc)items.push(["sf-text",IC.chat,t("textTrusted",{name:tc.name}),tc.phone]);
  items.push(["sf-report",IC.flag,t("reportPerson",{name}),""],["sf-block",IC.ban,t("blockPerson",{name}),""]);
  $("#sf-list").innerHTML=items.map(i=>`<button class="menu-item" id="${i[0]}"><span>${i[1]}</span><span class="t">${esc(i[2])}${i[3]?`<span class="small muted" style="display:block">${esc(i[3])}</span>`:""}</span></button>`).join("");
  $("#sf-share").onclick=()=>shareTrip(false);if($("#sf-text"))$("#sf-text").onclick=()=>shareTrip(true);
  $("#sf-report").onclick=()=>openReport(match.other,match.name,match.id,match.role==="requester"?"helper":"requester");$("#sf-block").onclick=blockMatch;
  showSheet("sh-safety");}
async function tripLink(){if(!match)return null;
  const key="trip:"+match.id;let tok=lsGet(key);
  if(!tok){const {data,error}=await sb.rpc("create_trip_share",{p_request:match.id});const row=Array.isArray(data)?data[0]:data;
    if(error||!row||!row.token)return null;tok=row.token;lsSet(key,tok);}
  return redirectUrl()+"?trip="+encodeURIComponent(tok);}
async function shareTrip(toTrusted){const url=await tripLink();if(!url){toast(t("tripFailed"),"err");return;}
  let text;
  if(match.role==="requester"){const v=helperVehicle||{};
    const who=[match.name,[v.colour,v.make].filter(Boolean).join(" "),v.plate?"plate "+v.plate:""].filter(Boolean).join(", ");
    text=t("tripText",{who,url});}
  else text=t("tripTextHelper",{type:typeFor(match.req.help_type).db,url});
  if(toTrusted){const tc=trusted();if(tc){location.href="sms:"+encodeURIComponent(tc.phone)+(/iPhone|iPad/.test(navigator.userAgent)?"&":"?")+"body="+encodeURIComponent(text);return;}}
  if(navigator.share){try{await navigator.share({title:"RoadMate",text});return;}catch(e){if(e&&e.name==="AbortError")return;}}
  try{await navigator.clipboard.writeText(text);toast(t("tripCopied"));}catch(e){toast(url);}}
function openTrusted(){const tc=trusted()||{};
  $("#tc-name").value=tc.name||"";$("#tc-phone").value=tc.phone||"";
  $("#tc-name").placeholder=t("trustedName");$("#tc-phone").placeholder=t("trustedPhone");
  $("#btn-tc-clear").classList.toggle("hidden",!tc.name);showSheet("sh-trusted");}
function saveTrusted(){const name=$("#tc-name").value.trim().slice(0,40),phone=$("#tc-phone").value.replace(/[^\d+]/g,"").slice(0,16);
  if(!name||phone.replace(/\D/g,"").length<7){toast(t("trustedPhone"),"err");return;}
  lsSet("trusted:"+user.id,JSON.stringify({name,phone}));renderMenuExtras();closeToPrev();}
function clearTrusted(){try{localStorage.removeItem("rm2:trusted:"+user.id);}catch(e){}renderMenuExtras();closeToPrev();}

/* ---------- reports + blocks ---------- */
let rpTarget=null,rpReason=null;
/* about: "helper" when reporting the helper (I asked for help), "requester" when reporting the person I helped */
function openReport(id,name,requestId,about){rpTarget={id,name,requestId};rpReason=null;
  $("#rp-title").textContent=t("reportTitle",{name});$("#rp-intro").textContent=t("reportIntro",{name});
  const reasons=about==="helper"?S.reportReasonsAboutHelper:S.reportReasonsAboutRequester;
  $("#rp-reasons").innerHTML=(reasons||[]).map(r=>`<button class="chip" data-r="${esc(r)}">${esc(r)}</button>`).join("");
  $$("#rp-reasons .chip").forEach(b=>b.onclick=()=>{rpReason=b.dataset.r;$$("#rp-reasons .chip").forEach(x=>x.classList.toggle("on",x===b));});
  $("#rp-note").value="";$("#rp-note").placeholder=t("reportNotePh");showSheet("sh-report");}
async function sendReport(){if(!rpTarget)return;if(!rpReason){toast(t("reportNeedReason"),"err");return;}
  const btn=$("#btn-rp-send");btn.disabled=true;const note=$("#rp-note").value.trim().slice(0,500)||null;
  try{let {error}=await sb.rpc("report_user",{p_reported:rpTarget.id,p_request:rpTarget.requestId||null,p_reason:rpReason,p_note:note});
    if(error&&isMissingFn(error))({error}=await sb.rpc("report_driver",{p_reported:rpTarget.id,p_request:rpTarget.requestId||null,p_reason:rpReason,p_note:note}));
    if(error)throw error;hideSheet();toast(t("reportSent"));rpTarget=null;}
  catch(e){toast(authError(e),"err");}finally{btn.disabled=false;}}
async function blockMatch(){if(!match)return;const m=match;hideSheet();
  if(!(await ask(t("blockTitle",{name:m.name}),t("blockText"),t("blockYes"),t("no"))))return;
  const {error}=await sb.rpc("block_driver",{p_blocked:m.other});if(error){toast(t("tryAgain"),"err");return;}
  try{if(m.role==="helper"){await sb.rpc("helper_cancel_request",{p_id:m.id,p_reason:"Felt unsafe",p_note:"Blocked"});endJob(null);}
    else{await sb.rpc("cancel_help_request",{p_id:m.id,p_reason:"Other",p_note:"Blocked"});stopActive();}}catch(e){}
  toast(t("blocked",{name:m.name}));}
async function openBlocks(){showSheet("sh-blocks");const el=$("#blocks-list");el.innerHTML=`<div class="menu-item"><span class="spin"></span></div>`;
  try{const {data,error}=await sb.rpc("list_my_blocks");if(error)throw error;const rows=data||[];
    el.innerHTML=rows.length?rows.map(r=>`<div class="menu-item"><div class="avatar sm">${avatarHtml(r)}</div><span class="t">${esc(r.first_name||"")}</span>
      <button class="btn ghost slim" data-unb="${esc(r.driver_id)}" data-n="${esc(r.first_name||"")}">${esc(t("unblock"))}</button></div>`).join("")
      :`<div class="menu-item"><span class="t muted">${esc(t("noBlocked"))}</span></div>`;
    $$("#blocks-list [data-unb]").forEach(b=>b.onclick=async()=>{hideSheet();
      if(!(await ask(t("unblockTitle",{name:b.dataset.n}),t("unblockText"),t("unblock"),t("no")))){openBlocks();return;}
      const {error}=await sb.rpc("unblock_driver",{p_blocked:b.dataset.unb});toast(error?t("tryAgain"):t("unblocked"),error?"err":"");openBlocks();});
  }catch(e){el.innerHTML=`<div class="menu-item"><span class="t muted">${esc(t("tryAgain"))}</span></div>`;}}

/* ---------- done needs both sides ---------- */
async function confirmDoneFor(req,otherName){
  let {data,error}=await sb.rpc("confirm_done",{p_request:req.id});
  if(error&&isMissingFn(error)){({error}=await sb.rpc("close_help_request",{p_id:req.id,p_status:"resolved"}));if(!error)return {status:"resolved"};}
  if(error)throw error;const row=Array.isArray(data)?data[0]:data;
  if(row&&row.status!=="resolved")toast(t("doneAsked",{name:otherName}));
  return row||{};}
function doneAlert(name,isJob){
  toast(t("doneAsk",{name}));
  if(document.hidden&&"Notification" in window&&Notification.permission==="granted"){try{new Notification(t("doneAsk",{name}),{body:t("doneAskSub"),icon:"icon-192.png",tag:"rm-done"});}catch(e){}}
  playAlert(()=>{const r=isJob?job:active;if(!r)return false;return isJob?!!(r.done_by_requester_at&&!r.done_by_helper_at):!!(r.done_by_helper_at&&!r.done_by_requester_at);});
  setTimeout(()=>{if(isPhone())setSheet("full",false);const el=$(isJob?"#job-donebox":"#act-done");if(el&&el.scrollIntoView)el.scrollIntoView({behavior:"smooth",block:"center"});},300);}
function doneBoxHtml(req,role,name){if(!req||req.status!=="accepted")return "";
  const mine=role==="requester"?req.done_by_requester_at:req.done_by_helper_at,theirs=role==="requester"?req.done_by_helper_at:req.done_by_requester_at;
  if(mine&&!theirs)return `<div class="warn green">${IC.check}<span>${esc(t("doneWaiting",{name}))}</span></div>`;
  if(theirs&&!mine)return `<div class="counter-card"><b>${esc(t("doneAsk",{name}))}</b><div class="row2"><button class="btn ghost slim" data-done-no>${esc(t("notYet"))}</button><button class="btn slim" data-done-yes>${esc(t("confirmDone"))}</button></div></div>`;
  return "";}

/* ---------- ratings ---------- */
let rateFor=null,rateStars=0;
function openRating(requestId,other,person,role,opts){if(!requestId||!other)return;opts=opts||{};
  if(!opts.fromHistory&&lsGet("rated:"+requestId)==="1")return;
  rateFor={id:requestId,other,person:person||{first_name:""},role,edit:opts.edit||null,fromHistory:!!opts.fromHistory};rateStars=0;rtSafetyFor=0;
  $("#rt-block").checked=false;$("#rt-report").checked=false;$("#rt-safety").classList.add("hidden");
  $("#rt-done").classList.toggle("hidden",!opts.doneBy);if(opts.doneBy)$("#rt-done").innerHTML=`${IC.check}<span><b>${esc(t("jobDoneTitle"))}</b>${esc(t("jobDoneSub",{name:opts.doneBy}))}</span>`;
  const name=rateFor.person.first_name||"";
  $("#rt-avatar").innerHTML=avatarHtml(rateFor.person);$("#rt-title").textContent=rateFor.edit?t("rateChangeTitle",{name}):t("rateTitle",{name});
  $("#rt-send-t").textContent=rateFor.edit?t("rateSave"):t("rateSend");$("#rt-skip-t").textContent=rateFor.fromHistory?t("rateCancel"):t("rateSkip");
  $("#rt-stars").innerHTML=[1,2,3,4,5].map(n=>`<button data-s="${n}" aria-label="${n} stars">${IC.star}</button>`).join("");
  $$("#rt-stars button").forEach(b=>b.onclick=()=>{rateStars=Number(b.dataset.s);renderRateMore();});
  $("#rt-note").value="";$("#rt-note").placeholder=t("rateNotePh",{name});$("#rt-note-hint").textContent=t("rateNoteHint",{name});
  $("#rt-more").classList.add("hidden");$("#btn-rt-send").disabled=true;showSheet("sh-rate");
  if(rateFor.edit){const e=rateFor.edit;rateStars=Number(e.stars)||0;if(rateStars){renderRateMore();
    const want=rateStars>=4?(e.compliments||[]):(e.reason?[e.reason]:[]);$$("#rt-chips .chip").forEach(b=>b.classList.toggle("on",want.includes(b.dataset.c)));
    $("#rt-note").value=e.note||"";}}}
let rtSafetyFor=0;
function renderRateMore(){$$("#rt-stars button").forEach(b=>b.classList.toggle("on",Number(b.dataset.s)<=rateStars));
  /* a low rating: offer to block (ticked for 1 star) and to report */
  const low=rateStars>0&&rateStars<=3,nm=(rateFor&&rateFor.person.first_name)||"";$("#rt-safety").classList.toggle("hidden",!low);
  $("#rt-block-t").textContent=t("rtBlock",{name:nm});$("#rt-report-t").textContent=t("rtReport",{name:nm});
  if(rtSafetyFor!==rateStars){rtSafetyFor=rateStars;$("#rt-block").checked=rateStars===1;if(!low)$("#rt-report").checked=false;}
  const good=rateStars>=4;$("#rt-more").classList.remove("hidden");$("#btn-rt-send").disabled=false;
  $("#rt-chips-label").textContent=good?t("rateWhatGood"):t("rateWhatBad");
  /* rateFor.role is MY role: a requester rates the helper, a helper rates the requester */
  const aboutHelper=rateFor.role==="requester";
  const list=good?(aboutHelper?S.complimentsHelper:S.complimentsRequester):(aboutHelper?S.lowReasonsHelper:S.lowReasonsRequester);
  $("#rt-chips").innerHTML=(list||[]).map(c=>`<button class="chip" data-c="${esc(c)}">${esc(c)}</button>`).join("");
  $$("#rt-chips .chip").forEach(b=>b.onclick=()=>{if(good)b.classList.toggle("on");else $$("#rt-chips .chip").forEach(x=>x.classList.toggle("on",x===b));});}
async function sendRating(){if(!rateFor||!rateStars)return;const good=rateStars>=4;
  const picked=$$("#rt-chips .chip.on").map(b=>b.dataset.c);
  if(!good&&!picked.length){toast(t("rateNeedReason"),"err");return;}
  const btn=$("#btn-rt-send");btn.disabled=true;const id=rateFor.id;
  const back=rateFor.fromHistory,low=rateStars<=3,doBlock=low&&$("#rt-block").checked,doReport=low&&$("#rt-report").checked,who=rateFor.other,whoName=rateFor.person.first_name||"",about=rateFor.role==="requester"?"helper":"requester",why=picked[0]||null;
  const after=async()=>{if(doBlock){const {error}=await sb.rpc("block_driver",{p_blocked:who}).then(x=>x,e=>({error:e}));
      if(!error)toast(t("blocked",{name:whoName}));}
    if(doReport){openReport(who,whoName,id,about);
      if(why){const c=$$("#rp-reasons .chip").find(x=>x.dataset.r===why);if(c){rpReason=why;c.classList.add("on");}}return true;}return false;};
  if(rateFor.edit){try{const {error}=await sb.rpc("change_rating",{p_request:id,p_stars:rateStars,p_compliments:good?picked:[],p_reason:good?null:picked[0],p_note:$("#rt-note").value.trim()||null});
      if(error){toast(isMissingFn(error)?t("rateChangeOff"):(error.message||t("tryAgain")),"err");return;}
      rateFor=null;hideSheet();if(!(await after())&&back)openHistDetail(id);}
    catch(e){toast(authError(e),"err");}finally{btn.disabled=false;}return;}
  try{const r1=await sb.rpc("submit_rating",{p_request:id,p_stars:rateStars});
    const r2=await sb.rpc("save_rating_details",{p_request:id,p_stars:rateStars,p_compliments:good?picked:[],p_reason:good?null:picked[0],p_note:$("#rt-note").value.trim()||null});
    if(r1.error&&(r2.error||!r2.data))throw r1.error;
    lsSet("rated:"+id,"1");rateFor=null;hideSheet();if(!(await after())&&back)openHistDetail(id);}
  catch(e){toast(authError(e),"err");}finally{btn.disabled=false;}}
function skipRating(){if(rateFor&&rateFor.fromHistory){const id=rateFor.id;rateFor=null;hideSheet();openHistDetail(id);return;}if(rateFor){lsSet("rated:"+rateFor.id,"1");sb.rpc("dismiss_rating",{p_request:rateFor.id}).then(()=>{},()=>{});}rateFor=null;hideSheet();}
async function checkPendingRating(){if(active||job)return;
  try{const {data,error}=await sb.rpc("pending_rating");if(error)return;const row=Array.isArray(data)?data[0]:data;
    if(!row||!row.request_id||lsGet("rated:"+row.request_id)==="1")return;
    const {data:r}=await sb.from("help_requests").select("requester_id,helper_id,closed_at").eq("id",row.request_id).maybeSingle();if(!r)return;
    /* only ask about help that finished recently; older ones are quietly set aside */
    if(!r.closed_at||Date.now()-new Date(r.closed_at).getTime()>24*3600e3){lsSet("rated:"+row.request_id,"1");sb.rpc("dismiss_rating",{p_request:row.request_id}).then(()=>{},()=>{});return;}
    const other=r.requester_id===user.id?r.helper_id:r.requester_id;
    const {data:p}=await sb.from("profiles").select("id,first_name,photo_data").eq("id",other).maybeSingle();
    openRating(row.request_id,other,p||{first_name:row.other_name||""},r.requester_id===user.id?"requester":"helper");}catch(e){}}

/* ---------- reputation + badges ---------- */
async function reputation(uid){if(!uid)return null;const c=repCache.get(uid);if(c&&Date.now()-c.at<120000)return c.v;
  try{const {data,error}=await sb.rpc("get_reputation",{p_user:uid});if(error)throw error;repCache.set(uid,{v:data,at:Date.now()});return data;}
  catch(e){return null;}}
function repLine(p,rep){const stars=rep?rep.stars:(Number(p&&p.rating)>0&&Number(p&&p.helps_given)>=3?Number(p.rating):null);
  const helps=rep?rep.helps:Number(p&&p.helps_given)||0;const bits=[];
  if(stars)bits.push(`<span class="stars-inline">${IC.star}${Number(stars).toFixed(1)}</span>`);
  bits.push(esc(helps?t("helpsCount",{n:helps}):t("newHere")));return bits.join(" · ");}
function badgesHtml(rep,p){let list=rep&&Array.isArray(rep.badges)?rep.badges.slice():[];
  /* "Verified" is shown as the green check next to the name, so it is never a pill here */
  list=list.filter(b=>b!=="verified");
  if(!rep){if(Number(p&&p.helps_given)>=1)list.push("first_help");if(Number(p&&p.helps_given)>=10)list.push("ten_helps");}
  const top=rep&&Array.isArray(rep.top_compliments)?rep.top_compliments:[];
  if(!list.length&&!top.length)return "";
  return `<div class="badges">${list.map(b=>`<span class="pill badge-${b}">${esc((S.badges||{})[b]||b)}</span>`).join("")}${top.map(c=>`<span class="pill">${esc(c.name)}${c.n>1?" ×"+c.n:""}</span>`).join("")}</div>`;}
async function decorateCard(sel,uid,person){const rep=await reputation(uid);const el=$(sel);if(!el)return;
  const line=el.querySelector("[data-rep]");if(line)line.innerHTML=repLine(person,rep);
  const b=el.querySelector("[data-badges]");if(b)b.innerHTML=badgesHtml(rep,person);}
async function openMe(){showSheet("sh-me");
  $("#me-avatar").innerHTML=avatarHtml(profile);$("#me-name").textContent=profile.first_name||"";$("#me-sub").textContent="";
  const body=$("#me-body");body.innerHTML=`<div class="menu-item"><span class="spin"></span></div>`;
  const rep=await reputation(user.id);repCache.delete(user.id);
  $("#me-sub").innerHTML=repLine(profile,rep)+(rep&&rep.ratings?" · "+esc(t("ratingsCount",{n:rep.ratings})):"");
  let notes=[];try{const {data}=await sb.from("rating_details").select("stars,compliments,reason,note,created_at").eq("ratee_id",user.id).not("note","is",null).order("created_at",{ascending:false}).limit(20);notes=data||[];}catch(e){}
  body.innerHTML=`<div class="field"><label>${esc(t("yourBadges"))}</label>${badgesHtml(rep,profile)||`<p class="small muted">${esc(t("noBadges"))}</p>`}</div>
    ${rep&&!rep.stars?`<p class="small muted">${esc(t("noRatingsYet"))}</p>`:""}
    <div class="field"><label>${esc(t("notesForYou"))}</label>${notes.length?`<div class="menu-list" style="padding:0 14px">${notes.map(n=>`<div class="kv"><span>${"★".repeat(n.stars)}</span><b style="font-weight:500">${esc(n.note)}</b></div>`).join("")}</div>`:`<p class="small muted">${esc(t("noNotes"))}</p>`}</div>`;}

/* ---------- account standing ---------- */
async function loadStanding(){try{const {data,error}=await sb.rpc("my_standing");if(error)return;standing=data;}catch(e){}
  renderStanding();}
function isPaused(){return !!(standing&&(standing.status==="paused"||standing.status==="banned"));}
function renderStanding(){const el=$("#standing");if(!el)return;const st=standing&&standing.status;
  if(st==="paused"||st==="banned"){el.className="standing warn red";el.innerHTML=`${IC.info}<span><b>${esc(t(st==="paused"?"pausedTitle":"bannedTitle"))}</b>${esc(t(st==="paused"?"pausedText":"bannedText"))}</span>`;}
  else if(st==="warned"&&lsGet("warnSeen:"+standing.at)!=="1"){el.className="standing warn";el.innerHTML=`${IC.info}<span><b>${esc(t("warnedTitle"))}</b>${esc(t("warnedText"))}</span><button class="close" aria-label="Close" id="warn-x">${IC.x}</button>`;
    $("#warn-x").onclick=()=>{lsSet("warnSeen:"+standing.at,"1");renderStanding();};}
  else{el.className="standing hidden";el.innerHTML="";}
  const p=isPaused();$("#btn-gethelp").disabled=p;$("#btn-needhelp").disabled=p;$("#avail-switch").disabled=p||availBusy;}

/* ---------- menu extras + waitlist ---------- */
function renderMenuExtras(){const tc=trusted();$("#mi-trusted-v").textContent=tc?tc.name:t("trustedNone");}
async function joinWaitlist(){const a=myPos?[Math.round(myPos[0]*10)/10,Math.round(myPos[1]*10)/10]:[null,null];
  try{const {error}=await sb.from("waitlist").upsert({user_id:user.id,area_lat:a[1],area_lng:a[0]});if(error&&!/relation|PGRST205|does not exist/i.test(error.message||""))throw error;}
  catch(e){toast(t("tryAgain"),"err");return;}
  lsSet("waitlist:"+user.id,"1");renderHome();toast(t("waitlistJoined"));}

/* ---------- trip viewer (?trip=…), works without signing in ---------- */
let tripMarker=null;
async function startTripViewer(token){showScreen("s-trip");$("#topbar").classList.add("hidden");$("#map").classList.add("trip-map");
  ensureMap();const tick=async()=>{let row=null;
    try{const {data,error}=await sb.rpc("get_trip_share",{p_token:token});if(!error)row=Array.isArray(data)?data[0]:data;}catch(e){}
    if(!row){clearInterval(timers.trip);$("#trip-title").textContent=t("tripEnded");$("#trip-sub").textContent=t("tripEndedSub");$("#trip-status").textContent="";
      if(tripMarker){tripMarker.remove();tripMarker=null;}return;}
    const name=row.first_name||"";$("#trip-title").textContent=t("tripTitle",{name});
    $("#trip-sub").textContent=t("tripSub",{type:row.help_type||""});
    if(!validLL(row.lat,row.lng)){$("#trip-status").textContent=t("tripWaiting",{name});return;}
    const pos=[Number(row.lng),Number(row.lat)];
    if(map){if(tripMarker)tripMarker.setLngLat(pos);else{tripMarker=marker("mk-car",IC.car,pos);map.jumpTo({center:pos,zoom:15});}
      map.easeTo({center:pos,duration:600});}
    $("#trip-status").textContent=row.updated_at?t("tripUpdated",{ago:ago(row.updated_at)}):"";};
  await tick();timers.trip=setInterval(tick,10000);}

/* ---------- install ---------- */
let installEvt=null;
window.addEventListener("beforeinstallprompt",e=>{e.preventDefault();installEvt=e;});
function openInstall(){const standalone=matchMedia("(display-mode: standalone)").matches||navigator.standalone;
  const ios=/iPhone|iPad|iPod/i.test(navigator.userAgent);
  $("#install-body").innerHTML=standalone?esc(t("installDone")):ios?t("installIos"):t("installAndroid");
  $("#btn-install-now").classList.toggle("hidden",!installEvt||standalone);showSheet("sh-install");}

/* ---------- service worker ---------- */
function registerSW(){if(!("serviceWorker" in navigator))return;
  navigator.serviceWorker.register("sw.js").catch(()=>{});}

/* ---------- wiring ---------- */
function wire(){
  paintIcons();paintText();applyTheme();
  $("#auth-email").placeholder=t("emailPh");$("#auth-pass").placeholder=t("passPh");$("#reset-pass").placeholder=t("passPh");
  $("#auth-legal").innerHTML=legalLinks(t("authLegal"));
  $("#app-version").textContent=t("version",{v:APP_VERSION})+(IS_PREVIEW?" · preview":"");
  /* hidden screen test: tap the version 5 times. Coloured bars show which height reaches the bottom of the screen. */
  {let n=0,tm=null;$("#app-version").addEventListener("click",()=>{n++;clearTimeout(tm);tm=setTimeout(()=>n=0,1500);if(n<5)return;n=0;
    const old=document.getElementById("diag");if(old){old.remove();return;}
    const d=document.createElement("div");d.id="diag";
    const bars=[["100%","#e11d48","A"],["100vh","#f59e0b","B"],["100lvh","#16a34a","C"],["100dvh","#2563eb","D"],[screen.height+"px","#9333ea","E"]];
    const probe=document.createElement("div");probe.style.cssText="position:fixed;top:0;left:0;width:1px;visibility:hidden";document.body.appendChild(probe);
    const h=v=>{probe.style.height=v;return Math.round(probe.getBoundingClientRect().height);};
    const ins=document.createElement("div");ins.style.cssText="position:fixed;padding-bottom:env(safe-area-inset-bottom);padding-top:env(safe-area-inset-top)";document.body.appendChild(ins);
    const cs=getComputedStyle(ins);const info=`inner ${innerHeight} · client ${document.documentElement.clientHeight} · vv ${Math.round(visualViewport?visualViewport.height:0)} · screen ${screen.height} · safe top ${cs.paddingTop} bottom ${cs.paddingBottom} · standalone ${navigator.standalone?"yes":"no"}`;
    ins.remove();
    d.style.cssText="position:fixed;inset:0;z-index:9999;pointer-events:auto;background:rgba(255,255,255,.0)";
    d.innerHTML=bars.map((b,i)=>`<div style="position:fixed;top:0;left:${2+i*18}%;width:16%;height:${b[0]};background:${b[1]};opacity:.85;color:#fff;font:700 18px system-ui;display:flex;align-items:flex-end;justify-content:center;padding-bottom:4px">${b[2]}</div>`).join("")+
      `<div style="position:fixed;top:0;bottom:0;right:0;width:6%;background:#111"></div>`+
      `<div style="position:fixed;left:8px;right:8px;top:40%;background:#fff;color:#111;font:600 13px/1.4 system-ui;padding:10px;border-radius:10px;box-shadow:0 4px 20px rgba(0,0,0,.3)">${bars.map(b=>`${b[2]} ${b[0]} = ${h(b[0])}`).join(" · ")}<br>${info}<br>Tap anywhere to close.</div>`;
    probe.remove();d.addEventListener("click",()=>d.remove());document.body.appendChild(d);});}
  $$("#auth-mode button").forEach(b=>b.onclick=()=>{authMode=b.dataset.mode;renderAuthMode();});renderAuthMode();
  $("#auth-form").addEventListener("submit",onAuthSubmit);
  $("#btn-forgot").onclick=onForgot;$("#btn-google").onclick=onGoogle;$("#btn-reset").onclick=onResetSave;
  $("#btn-onb").onclick=onOnboard;$("#btn-onb-out").onclick=signOut;
  $("#btn-menu").onclick=openMenu;
  $("#mm-profile").onclick=openMyProfile;$("#mm-safety").onclick=()=>showSheet("sh-safetymenu");$("#mm-help").onclick=openHelp;$("#help-send").onclick=sendHelp;$("#help-new").onclick=openHelpNew;$("#hc-send").onclick=sendThreadReply;$$("[data-help-back]").forEach(b=>b.onclick=()=>{helpOpen=null;goingBack=true;try{openHelp();}finally{goingBack=false;}});$("#mm-settings").onclick=()=>showSheet("sh-settings");
  $$("[data-menu-back]").forEach(b=>b.onclick=openMenu);$$("[data-page-back]").forEach(b=>b.onclick=()=>goBackTo(b.dataset.pageBack));
  $("#sh-menu .acct-id").onclick=openMyProfile;
  /* swipe a panel down to close it, like tapping outside it */
(function sheetSwipe(){let el=null,y0=0,dy=0,t0=0,drag=false,scroll0=0;
  document.addEventListener("touchstart",e=>{const sh=e.target.closest(".sheet.on:not(.page)");if(!sh||e.touches.length!==1)return;
    if(e.target.closest("input,textarea,select,.no-swipe,.maplibregl-map"))return;
    el=sh;y0=e.touches[0].clientY;dy=0;t0=Date.now();drag=false;scroll0=sh.scrollTop;},{passive:true});
  document.addEventListener("touchmove",e=>{if(!el)return;const d=e.touches[0].clientY-y0;
    if(!drag){if(d>8&&el.scrollTop<=0&&scroll0<=0){drag=true;el.style.transition="none";}else if(Math.abs(d)>8){el=null;return;}else return;}
    dy=Math.max(0,d);el.style.transform=`translateY(${dy}px)`;if(e.cancelable)e.preventDefault();},{passive:false});
  const end=()=>{if(!el)return;const sh=el;el=null;if(!drag)return;
    const fast=dy>40&&dy/(Date.now()-t0)>.5,far=dy>Math.min(140,sh.offsetHeight*.25);
    sh.style.transition="";sh.style.transform="";
    if(fast||far)$("#scrim").click();};
  document.addEventListener("touchend",end);document.addEventListener("touchcancel",end);})();
$("#scrim").onclick=()=>{if(openSheet==="sh-call"&&call){minimizeCall();return;}if(openSheet==="sh-call"&&incoming)return;if(confirmResolve)settleConfirm(false);else hideSheet();};
  $$("[data-close]").forEach(b=>b.addEventListener("click",()=>hideSheet()));
  $("#confirm-yes").onclick=()=>settleConfirm(true);$("#confirm-no").onclick=()=>settleConfirm(false);
  $$("#theme-seg button").forEach(b=>b.onclick=()=>{lsSet("theme",b.dataset.theme);applyTheme();});
  $("#sounds").checked=lsGet("sounds","1")==="1";$("#sounds").onchange=e=>{lsSet("sounds",e.target.checked?"1":"0");if(e.target.checked)chime();};
  $("#mi-profile").onclick=()=>{$("#name-input").value=(profile&&profile.first_name)||"";showSheet("sh-name");};
  $("#btn-name-save").onclick=async()=>{const n=$("#name-input").value.trim().split(/\s+/)[0];if(!n){toast(t("needName"),"err");return;}
    const {error}=await sb.from("profiles").update({first_name:n.slice(0,40)}).eq("id",user.id);
    if(error){toast(t("tryAgain"),"err");return;}profile={...profile,first_name:n.slice(0,40)};renderUser();closeToPrev();};
  $("#mi-history").onclick=openHistory;
  $("#tile-history").onclick=openHistory;
  $("#mm-history").onclick=openHistory;
  $("#call-min").onclick=minimizeCall;
  $("#call-pill").onclick=()=>{if(!call)return;setCallUi(call.state);showSheet("sh-call");};
  $("#offers-go-on").onclick=()=>{hideSheet();const sw=$("#avail-switch");if(sw&&!sw.checked){sw.checked=true;setAvailable(true);}};
  $("#mi-helper").onclick=()=>openMate();
  $("#tile-helper").onclick=()=>openMate();$("#mate-back").onclick=mateBack;$("#mate-file").onchange=e=>pickMateDoc(e.target);$("#mate-file-selfie").onchange=e=>pickMateDoc(e.target);$("#btn-car-go").onclick=saveCar;$("#btn-verify-now").onclick=()=>{hideSheet();openMate();mateWelcome=false;mateStep=mateSel.types.length?2:1;renderMate();};$("#btn-verify-later").onclick=()=>{hideSheet();setAvailable(true,false,true);};
  $("#mi-install").onclick=openInstall;
  $("#btn-install-now").onclick=async()=>{if(!installEvt)return;installEvt.prompt();installEvt=null;hideSheet();};
  $("#btn-signout").onclick=signOut;
  $("#btn-gethelp").onclick=()=>{if("Notification" in window&&Notification.permission==="default"){try{Notification.requestPermission();}catch(e){}}go("type");};
  $("#btn-needhelp").onclick=()=>$("#btn-gethelp").onclick();
  initSheet();
  $("#btn-waitlist").onclick=joinWaitlist;
  $("#act-contact").addEventListener("click",onContact);$("#job-contact").addEventListener("click",onContact);
  const doneClick=(e,isJob)=>{if(e.target.closest("[data-done-yes]")){isJob?markJobDone(true):markDone(true);}else if(e.target.closest("[data-done-no]"))notDoneYet(isJob);};
  $("#act-done").addEventListener("click",e=>doneClick(e,false));$("#job-donebox").addEventListener("click",e=>doneClick(e,true));
  $("#btn-offers").onclick=()=>{renderReqs();showSheet("sh-offers");};
  /* swipe the call card down to keep talking and use the app (same as "Use the app") */
  (()=>{const d=$("#sh-call");let y0=null,dy=0;
    d.addEventListener("touchstart",e=>{if(!call||openSheet!=="sh-call"||e.touches.length!==1||e.target.closest("button")||d.scrollTop>0){y0=null;return;}
      y0=e.touches[0].clientY;dy=0;d.style.transition="none";},{passive:true});
    d.addEventListener("touchmove",e=>{if(y0==null)return;dy=Math.max(0,e.touches[0].clientY-y0);d.style.transform=dy?`translateY(${dy}px)`:"";},{passive:true});
    const end=()=>{if(y0==null)return;y0=null;d.style.transition="";
      if(dy>80){d.style.transform="";minimizeCall();}else d.style.transform="";dy=0;};
    d.addEventListener("touchend",end,{passive:true});d.addEventListener("touchcancel",end,{passive:true});})();
  /* swipe the Offers drawer back to the left to close it */
  (()=>{let x0=null;const d=$("#sh-offers");d.addEventListener("touchstart",e=>{x0=e.touches[0].clientX;},{passive:true});
    d.addEventListener("touchend",e=>{if(x0!=null&&e.changedTouches[0].clientX-x0<-60)hideSheet();x0=null;},{passive:true});})();
  $("#inc-later").onclick=()=>{const prev=incReq;if(prev)skippedReqs.add(prev.id);
    incQueue=incQueue.filter(q=>!prev||q.id!==prev.id);
    if(incQueue.length){incReq=null;showNextIncoming(true);renderReqs();return;}
    hideSheet();incReq=null;renderReqs();};
  $("#inc-next").onclick=()=>showNextIncoming(true);
  $("#inc-view").onclick=()=>{const id=incReq&&incReq.id;const ir=incRoute&&incRoute.id===id?incRoute:null;incQueue=[];hideSheet();incReq=null;if(id){if(ir)offerRoute=ir;openOffer(id,true);}};
  $("#inc-counter").onclick=async()=>{const id=incReq&&incReq.id;const ir=incRoute&&incRoute.id===id?incRoute:null;incQueue=[];hideSheet();incReq=null;if(!id)return;
    if(ir)offerRoute=ir;await openOffer(id,true);if(view==="offer"&&selReq&&selReq.id===id&&!counterRow&&sqlV2!==false)openCounter();};
  $("#inc-accept").onclick=async()=>{const r=incReq;if(!r)return;incQueue=[];const b=$("#inc-accept");b.disabled=true;
    selReq=r;hideSheet();incReq=null;try{await acceptRequest(r.id);}finally{b.disabled=false;}};
  $("#chat-price-btn").onclick=openPriceEdit;$("#pc-cancel").onclick=closePriceEdit;$("#pc-send").onclick=sendPriceReq;
  $("#pc-minus").onclick=()=>{$("#pc-input").value=Math.max(0,(Number($("#pc-input").value)||0)-5);pcLabel();};
  $("#pc-plus").onclick=()=>{$("#pc-input").value=Math.min(1000,(Number($("#pc-input").value)||0)+5);pcLabel();};
  $("#pc-input").addEventListener("input",pcLabel);
  $("#chat-list").addEventListener("click",e=>{const b=e.target.closest("[data-pc-acc],[data-pc-dec],[data-pc-wd]");if(!b)return;b.disabled=true;
    answerPrice(b.dataset.pcAcc||b.dataset.pcDec||b.dataset.pcWd,b.dataset.pcAcc?"acc":b.dataset.pcDec?"dec":"wd");});
  $("#chat-list").addEventListener("click",e=>{const b=e.target.closest("[data-cp-acc],[data-cp-dec],[data-cp-wd]");if(!b)return;b.disabled=true;
    answerCp(b.dataset.cpAcc||b.dataset.cpDec||b.dataset.cpWd,b.dataset.cpAcc?"acc":b.dataset.cpDec?"dec":"wd");});
  $("#chat-form").addEventListener("submit",async e=>{e.preventDefault();const i=$("#chat-input"),v=i.value;if(!v.trim())return;
    i.value="";if(!(await sendChat(v)))i.value=v;});
  $("#chat-call").onclick=()=>{hideSheet();startCall();};
  $("#mi-trusted").onclick=openTrusted;$("#mi-blocks").onclick=openBlocks;
  $("#btn-tc-save").onclick=saveTrusted;$("#btn-tc-clear").onclick=clearTrusted;
  $("#btn-rp-send").onclick=sendReport;
  $("#btn-rt-send").onclick=sendRating;$("#btn-rt-skip").onclick=skipRating;$("#rt-close").onclick=skipRating;
  $$("[data-back]").forEach(b=>b.onclick=()=>go(view==="details"?"type":"home"));
  $("#price-minus").onclick=()=>stepPrice(-5);$("#price-plus").onclick=()=>stepPrice(5);
  $("#price").addEventListener("input",e=>{const v=e.target.value.replace(/\D/g,"").slice(0,3);e.target.value=v;priceVal=Math.min(500,Number(v)||0);
    $("#price-minus").disabled=priceVal<=5;$("#price-plus").disabled=priceVal>=500;});
  $("#price").addEventListener("blur",()=>{if(priceVal<5)priceVal=5;priceFree=false;renderPrice();});
  $("#btn-send").onclick=sendRequest;
$("#chat-photo").onclick=()=>$("#chat-photo-file").click();$("#chat-photo-file").onchange=sendChatPhoto;
$("#loc-q").addEventListener("focus",()=>{const q=$("#loc-q");q.value="";$("#loc-clear").classList.add("hidden");$("#loc-mine").classList.remove("hidden");locHits=[];
  $("#loc-res").innerHTML=mineHit();if(mineHit())openLocMenu();});
$("#loc-mine").addEventListener("pointerdown",e=>e.preventDefault());$("#loc-mine").onclick=useMyLocation;
$("#loc-q").addEventListener("input",()=>{clearTimeout(locTimer);const q=$("#loc-q").value.trim();$("#loc-clear").classList.toggle("hidden",!q);$("#loc-mine").classList.toggle("hidden",!!q);
  if(q.length<3){locSeq++;locHits=[];$("#loc-res").innerHTML=mineHit();return;}locTimer=setTimeout(()=>searchPlaces(q),450);});
$("#loc-q").addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();if(locHits.length)pickPlace(0);}
  else if(e.key==="Escape"){closeLocMenu();$("#loc-q").blur();}});
$("#loc-q").addEventListener("blur",()=>setTimeout(()=>{if(document.activeElement!==$("#loc-q")){closeLocMenu();$("#loc-clear").classList.add("hidden");renderLocText();}},150));
$("#loc-res").addEventListener("pointerdown",e=>e.preventDefault());
$("#loc-res").addEventListener("click",e=>{const b=e.target.closest(".loc-hit");if(!b)return;if(b.dataset.mine)useMyLocation();else pickPlace(+b.dataset.i);});
$("#loc-clear").addEventListener("pointerdown",e=>e.preventDefault());
$("#loc-clear").onclick=()=>{const q=$("#loc-q");q.value="";q.focus();q.dispatchEvent(new Event("input"));};
$("#btn-photo").onclick=()=>$("#req-photo").click();$("#btn-photo-change").onclick=()=>$("#req-photo").click();
$("#req-photo").onchange=pickReqPhoto;$("#btn-photo-rm").onclick=clearReqPhoto;
  $("#btn-hp-save").onclick=saveHelper;
  $("#notify-switch").onchange=e=>setNotify(e.target.checked);
  $("#avail-switch").onchange=e=>{
    setAvailable(e.target.checked);};
  $("#ct-minus").onclick=()=>{ctVal=Math.max(5,(Number($("#ct-price").value)||ctVal)-5);$("#ct-price").value=ctVal;};
  $("#ct-plus").onclick=()=>{ctVal=Math.min(500,(Number($("#ct-price").value)||ctVal)+5);$("#ct-price").value=ctVal;};
  $("#ct-price").addEventListener("input",e=>{e.target.value=e.target.value.replace(/\D/g,"").slice(0,3);ctVal=Number(e.target.value)||ctVal;});
  $("#btn-ct-send").onclick=sendCounter;
  $("#act-helper").addEventListener("click",e=>{const acc=e.target.closest("[data-cacc]"),dec=e.target.closest("[data-cdecl]");
    if(acc)respondCounter(acc.dataset.cacc,true);if(dec)respondCounter(dec.dataset.cdecl,false);});
  $("#btn-cancel-confirm").onclick=confirmCancel;
  $("#btn-locate").onclick=()=>{if(job)drawJobPin();else if(active)fitActive();else if(myPos)flyTo(myPos,15);else startLocation();};
  document.addEventListener("keydown",e=>{if(e.key==="Escape"){if(openSheet==="sh-call"&&call){minimizeCall();return;}if(openSheet==="sh-call"&&incoming)return;if(confirmResolve)settleConfirm(false);else hideSheet();}});
  document.addEventListener("visibilitychange",()=>{if(!document.hidden){if(active)pollActive();if(match){pollChat();pollSignals();}}});
  const qs=new URLSearchParams(location.search);if(qs.get("anywhere")==="1")lsSet("anywhere","1");if(qs.get("anywhere")==="0")lsSet("anywhere","0");
}

async function boot(){wire();
  try{await ensureSupabase();}catch(e){bootDone();showScreen("s-auth");setStatus("#auth-status",t("offline"),"err");return;}
  const trip=new URLSearchParams(location.search).get("trip");
  if(trip&&/^[\w-]{8,200}$/.test(trip)){bootDone();startTripViewer(trip);return;}
  let recovering=/type=recovery/.test(location.hash);
  sb.auth.onAuthStateChange((evt,session)=>{
    if(evt==="PASSWORD_RECOVERY"){recovering=true;user=session&&session.user;showScreen("s-reset");return;}
    if(evt==="SIGNED_IN"&&session&&(!user||user.id!==session.user.id)&&!recovering){user=session.user;afterSignIn();}
    if(evt==="SIGNED_OUT"){user=null;}});
  const {data}=await sb.auth.getSession();
  bootDone();
  if(location.hash&&/access_token|error/.test(location.hash))history.replaceState(null,"",location.pathname+location.search);
  if(recovering){showScreen("s-reset");return;}
  if(data&&data.session){user=data.session.user;afterSignIn();}
  else showScreen("s-auth");}

if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",()=>{steadyHtml();boot();});else{steadyHtml();boot();}
})();
