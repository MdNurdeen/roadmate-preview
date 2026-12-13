/* RoadMate — new app, Stage 1 (built from scratch, Dec 2026).
   Stage 1: look, sign-in, home, two-tap Get help, live timeline.
   Reuses the existing Supabase backend (tables + RPCs) unchanged. */
"use strict";
(function(){

const APP_VERSION="2.0-s2";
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
  const m=Math.round(s/60);return m===1?t("minAgo"):t("minsAgo",{n:m});}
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
  x:`<svg viewBox="0 0 24 24" ${P}><path d="M6 6l12 12M18 6 6 18"/></svg>`,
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
  google:`<svg viewBox="0 0 24 24"><path fill="#4285F4" d="M22.6 12.2c0-.7-.1-1.4-.2-2.1H12v4h6a5.1 5.1 0 0 1-2.2 3.3v2.7h3.6c2-1.9 3.2-4.7 3.2-7.9z"/><path fill="#34A853" d="M12 23c3 0 5.5-1 7.4-2.7l-3.6-2.8c-1 .7-2.3 1.1-3.8 1.1-2.9 0-5.4-2-6.3-4.7H2v2.9A11 11 0 0 0 12 23z"/><path fill="#FBBC05" d="M5.7 13.9a6.6 6.6 0 0 1 0-4.2V6.8H2a11 11 0 0 0 0 9.9z"/><path fill="#EA4335" d="M12 5.4c1.6 0 3.1.6 4.3 1.7l3.2-3.2A11 11 0 0 0 2 6.8l3.7 2.9C6.6 7.4 9.1 5.4 12 5.4z"/></svg>`};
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
let openSheet=null;
function showSheet(id){if(openSheet&&openSheet!==id)hideSheet(true);
  openSheet=id;$("#scrim").classList.add("on");$("#"+id).classList.add("on");}
function hideSheet(keepScrim){if(!openSheet)return;$("#"+openSheet).classList.remove("on");openSheet=null;
  if(!keepScrim)$("#scrim").classList.remove("on");}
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
  if(map)setMapStyle();}
matchMedia("(prefers-color-scheme: light)").addEventListener("change",()=>{if(themePref()==="system")applyTheme();});

/* ---------- sound ---------- */
let audioCtx=null;
function chime(){if(lsGet("sounds","1")!=="1")return;
  try{audioCtx=audioCtx||new (window.AudioContext||window.webkitAudioContext)();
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
function showScreen(id){["s-auth","s-onboard","s-reset"].forEach(s=>$("#"+s).classList.toggle("hidden",s!==id));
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
function authError(e){const m=String((e&&e.message)||e||"");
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
  const {error}=await sb.auth.signInWithOAuth({provider:"google",options:{redirectTo:redirectUrl()}});if(error)throw error;}
  catch(e){setStatus("#auth-status",authError(e),"err");}}
async function onResetSave(){const p=$("#reset-pass").value;if(p.length<8){setStatus("#reset-status",t("needPass"),"err");return;}
  const {error}=await sb.auth.updateUser({password:p});
  if(error){setStatus("#reset-status",authError(error),"err");return;}
  toast(t("passwordSaved"));await afterSignIn();}
async function signOut(){hideSheet();if(helperState.on)await stopAvailable(false);stopAll();job=null;try{await sb.auth.signOut();}catch(e){}
  user=null;profile=null;active=null;showScreen("s-auth");}

/* ---------- profile + onboarding ---------- */
async function loadProfile(){const {data,error}=await sb.from("profiles").select("*").eq("id",user.id).maybeSingle();
  if(error)throw error;profile=data||null;return profile;}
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
      let ins=await sb.from("profiles").insert({id:user.id,first_name:name.slice(0,40),platform:"Other",vehicle:"",help_offered:[]}).select().single();
      if(ins.error)ins=await sb.from("profiles").insert({id:user.id,first_name:name.slice(0,40),platform:"Uber",vehicle:"",help_offered:["General help"]}).select().single();
      if(ins.error)throw ins.error;profile=ins.data;}
    else if(profile.first_name!==name){const up=await sb.from("profiles").update({first_name:name.slice(0,40)}).eq("id",user.id).select().single();
      if(!up.error&&up.data)profile=up.data;}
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
function enterApp(){showScreen(null);renderUser();startLocation();ensureMap();
  restoreJob().then(hasJob=>{if(hasJob)return;restoreActive().then(()=>{if(!active)go("home");});});
  loadShift();
  refreshHelpers();clearInterval(timers.helpers);timers.helpers=setInterval(refreshHelpers,20000);
  loadHistoryCount();registerSW();}
function stopAll(){Object.values(timers).forEach(x=>{clearInterval(x);clearTimeout(x);});timers={};
  if(watchId!=null){navigator.geolocation.clearWatch(watchId);watchId=null;}}
function avatarHtml(p){const n=(p&&p.first_name)||"?";
  return p&&p.photo_data&&/^data:image\//.test(p.photo_data)?`<img src="${esc(p.photo_data)}" alt="">`:esc(n[0].toUpperCase());}
function renderUser(){$("#btn-menu").innerHTML=avatarHtml(profile);$("#menu-avatar").innerHTML=avatarHtml(profile);
  $("#menu-name").textContent=(profile&&profile.first_name)||"";$("#menu-email").textContent=(user&&user.email)||"";
  $("#mi-name").textContent=(profile&&profile.first_name)||"";renderHome();}

/* ---------- location ---------- */
function startLocation(){if(!navigator.geolocation){geoDenied=true;renderHome();return;}
  if(watchId!=null)return;
  watchId=navigator.geolocation.watchPosition(p=>{const first=!myPos;
      myPos=[p.coords.longitude,p.coords.latitude];myPosAt=Date.now();myAcc=p.coords.accuracy;geoDenied=false;
      drawMe();if(first){flyTo(myPos,14.5);refreshHelpers();}
      if(view==="details"&&!pinMoved){pinPos=[...myPos];drawPin(true);renderLocText();}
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
  map.on("click",e=>{if(view==="details"){pinPos=[e.lngLat.lng,e.lngLat.lat];pinMoved=true;drawPin(false);renderLocText();}});}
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
  drawRoute();}
function flyTo(pos,zoom){if(!map||!pos)return;
  const pad=window.innerWidth>=760?{left:460,top:80,right:40,bottom:40}:{top:90,bottom:Math.min(window.innerHeight*.55,420),left:20,right:20};
  map.easeTo({center:pos,zoom:zoom||map.getZoom(),padding:pad,duration:700});}
function marker(cls,html,pos,opts){const el=document.createElement("div");el.className=cls;el.innerHTML=html||"";
  return new maplibregl.Marker({element:el,anchor:(opts&&opts.anchor)||"center",draggable:!!(opts&&opts.draggable)}).setLngLat(pos).addTo(map);}
function drawMe(){if(!map||!myPos)return;if(markers.me)markers.me.setLngLat(myPos);else markers.me=marker("mk-me","",myPos);}
const PIN_SVG=`<svg viewBox="0 0 46 56"><path d="M23 54s-19-17-19-31a19 19 0 0 1 38 0c0 14-19 31-19 31z" fill="#ffb21a" stroke="#14100a" stroke-width="2"/><path d="M23 12 32 28H14z" fill="none" stroke="#14100a" stroke-width="2.6" stroke-linejoin="round"/></svg>`;
function drawPin(center){if(!map)return;const pos=pinPos||(active&&validLL(active.exact_lat,active.exact_lng)?[Number(active.exact_lng),Number(active.exact_lat)]:null);
  if(!pos){if(markers.pin){markers.pin.remove();markers.pin=null;}return;}
  const drag=view==="details";
  if(markers.pin&&markers.pin.isDraggable()!==drag){markers.pin.remove();markers.pin=null;}
  if(!markers.pin){markers.pin=marker("mk-pin",PIN_SVG,pos,{anchor:"bottom",draggable:drag});
    if(drag)markers.pin.on("dragend",()=>{const ll=markers.pin.getLngLat();pinPos=[ll.lng,ll.lat];pinMoved=true;renderLocText();});}
  else markers.pin.setLngLat(pos);
  if(center)flyTo(pos,16);}
function clearPin(){if(markers.pin){markers.pin.remove();markers.pin=null;}}
function drawAreas(rows){areaMarkers.forEach(m=>m.remove());areaMarkers=[];if(!map||active)return;
  rows.slice(0,40).forEach(r=>areaMarkers.push(marker("mk-area","<i></i>",[r.lng,r.lat])));}
function drawHelper(){if(!map)return;
  if(!helperPos||!active||active.status!=="accepted"){if(markers.helper){markers.helper.remove();markers.helper=null;}return;}
  if(markers.helper)markers.helper.setLngLat(helperPos);else markers.helper=marker("mk-car",IC.car,helperPos);}
function drawRoute(){drawRouteFor(job&&jobRoute?jobRoute.coords:(active&&active.status==="accepted"&&routeInfo?routeInfo.coords:null));}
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
  const pad=window.innerWidth>=760?{left:470,top:110,right:70,bottom:70}:{top:110,bottom:Math.min(window.innerHeight*.58,460),left:50,right:50};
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
function go(v){view=v;["home","type","details","active","history","helper","offer","job"].forEach(x=>$("#v-"+x).classList.toggle("hidden",x!==v));
  $("#panel").scrollTop=0;
  if(v==="home"){renderHome();clearPin();pinPos=null;}
  if(v==="type")renderTypes();
  if(v==="details")renderDetails();
  if(v==="active")renderActive();
  if(v==="history")renderHistory();
  if(v==="job")renderJob();
  if(v==="offer")renderOffer();
  if(v!=="offer"){clearInterval(counterPoll);}
  updateLocateFab();}
function updateLocateFab(){requestAnimationFrame(()=>{const h=$("#panel").getBoundingClientRect().height;
  document.documentElement.style.setProperty("--dock-h",(window.innerWidth>=760?0:h)+"px");
  $("#btn-locate").classList.toggle("tucked",h>window.innerHeight-190);});}
window.addEventListener("resize",updateLocateFab);

function renderHome(){if(!profile)return;const h=new Date().getHours();
  $("#home-eyebrow").textContent=(h<12?t("goodMorning"):h<18?t("goodAfternoon"):t("goodEvening")).toUpperCase();
  $("#home-title").textContent=t("homeTitle",{name:profile.first_name||""});
  const av=$("#availability"),txt=$("#availability-txt");
  if(geoDenied){av.classList.add("none");txt.textContent=t("noLocation");}
  else if(!myPos&&helperCount==null){av.classList.add("none");txt.textContent=t("locating");}
  else if(helperCount>0){av.classList.remove("none");txt.innerHTML=helperCount===1?t("helperNear"):t("helpersNear",{n:helperCount});}
  else{av.classList.add("none");txt.textContent=t("noHelpers");}
  const inside=inLaunchArea(myPos);
  $("#waitlist").classList.toggle("hidden",inside);$("#btn-gethelp").classList.toggle("hidden",!inside);
  $("#waitlist-txt").textContent=t("outsideArea");
  const onList=lsGet("waitlist:"+(user&&user.id))==="1";
  $("#btn-waitlist").textContent=onList?t("onWaitlist"):t("joinWaitlist");$("#btn-waitlist").disabled=onList;
  $("#tile-history-v").textContent=historyCount==null?"—":historyCount?t("requestsCount",{n:historyCount}):t("noneYet");
  renderAvail();renderReqs();
  updateLocateFab();}

function renderTypes(){$("#types").innerHTML=HELP_TYPES.map(h=>`<button class="type" data-type="${h.id}">
    <span class="ic">${IC[h.ic]}</span><span class="nm">${esc(h.db)}</span>
    <span class="pr">${h.price!=null?esc(t("suggested",{p:"$"+h.price})+(h.extra?" "+t(h.extra):"")):"&nbsp;"}</span></button>`).join("");
  $$("#types [data-type]").forEach(b=>b.addEventListener("click",()=>{selType=HELP_TYPES.find(h=>h.id===b.dataset.type);
    priceVal=selType.price!=null?selType.price:20;priceFree=false;go("details");}));}

let priceVal=20,priceFree=false;
function renderDetails(){if(!selType){go("type");return;}
  $("#sum-type").innerHTML=`<span class="ic">${IC[selType.ic]}</span><span class="t"><b>${esc(selType.db)}</b><span>${esc(selType.price!=null?t("suggested",{p:"$"+selType.price})+(selType.extra?" "+t(selType.extra):""):t("otherNeedsNote"))}</span></span>`;
  $("#car").placeholder=t("carPh");$("#note").placeholder=t("notePh");
  if(!$("#car").value)$("#car").value=lsGet("car:"+user.id,"");
  pinMoved=false;pinPos=myPos?[...myPos]:null;drawPin(true);renderLocText();renderPrice();}
function renderLocText(){const el=$("#loc-txt");
  if(!pinPos){el.textContent=geoDenied?t("noLocation"):t("locating");return;}
  el.textContent=pinMoved?t("dragPin"):(myAcc?`±${Math.round(myAcc)} m · `:"")+t("dragPin");}
function renderPrice(){$("#amount-wrap").classList.toggle("hidden",priceFree);$("#amount-free").classList.toggle("hidden",!priceFree);
  $("#price-free").checked=priceFree;$("#price").value=String(priceVal);
  $("#price-minus").disabled=priceFree||priceVal<=5;$("#price-plus").disabled=priceFree||priceVal>=500;
  $("#price-hint").textContent=selType&&selType.price!=null?t("suggested",{p:"$"+selType.price}):"";
  $("#price-extra").textContent=selType&&selType.extra&&!priceFree?t(selType.extra):"";}
function stepPrice(d){priceVal=Math.max(5,Math.min(500,Math.round((priceVal+d)/5)*5));renderPrice();}

async function sendRequest(){if(sendBusy||!selType)return;
  const pos=pinPos||myPos;
  if(!pos||(!pinMoved&&Date.now()-myPosAt>120000)){toast(t("needFreshGps"),"err");startLocation();return;}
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
    active=data;pinPos=null;$("#note").value="";toast(t("requestSent"));startActive();historyCount=(historyCount||0)+1;
  }catch(e){toast(t("sendFailed"),"err");console.warn(e);}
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
function stopActive(){clearInterval(timers.req);clearInterval(timers.loc);clearInterval(timers.myloc);
  active=null;helperProfile=null;helperVehicle=null;helperPos=null;routeInfo=null;
  drawHelper();drawRoute();clearPin();refreshHelpers();go("home");}
async function pollActive(){if(!active)return;const id=active.id,was=active.status,prevArrived=active.arrived_at;pollCounters();
  try{const {data,error}=await sb.from("help_requests").select("*").eq("id",id).maybeSingle();
    if(error||!data||!active||active.id!==id)return;
    active=data;
    if(isStale(data)){expireReq(data);stopActive();return;}
    if(data.arrived_at&&!(prevArrived)){chime();}
    if(data.status==="accepted"&&was!=="accepted"){chime();reqCounters=[];onAccepted(true);}
    else if(data.status==="open"&&was==="accepted"){toast(t("helperCancelled"));helperProfile=null;helperVehicle=null;helperPos=null;routeInfo=null;
      clearInterval(timers.loc);clearInterval(timers.myloc);drawHelper();drawRoute();fitActive();}
    else if(data.status==="resolved"){toast(t("resolved"));stopActive();return;}
    else if(data.status==="cancelled"){toast(t("cancelled"));stopActive();return;}
    renderActive();
  }catch(e){}}
async function onAccepted(fresh){
  try{const {data}=await sb.from("profiles").select("*").eq("id",active.helper_id).maybeSingle();
    helperProfile=data||{first_name:"Your helper"};}catch(e){helperProfile={first_name:"Your helper"};}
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
function renderActive(){if(!active||view!=="active")return;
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
    const rating=Number(helperProfile.rating)>0&&Number(helperProfile.helps_given)>=3?`<span style="color:var(--amber-text);display:inline-flex;gap:3px;align-items:center"><span style="width:14px;height:14px;display:inline-block">${IC.star}</span>${Number(helperProfile.rating).toFixed(1)}</span> · `:"";
    $("#act-helper").innerHTML=`<div class="helper-card"><div class="avatar md">${avatarHtml(helperProfile)}</div><div class="t"><b>${esc(name)}</b>
      <span>${rating}${esc(t("helpsCount",{n:Number(helperProfile.helps_given)||0}))}${car?" · "+esc(car):""}</span>
      ${v.plate?`<span class="plate">${esc(v.plate)}</span>`:""}</div></div>`;}
  else $("#act-helper").innerHTML=countersHtml();
  if(st>=2&&helperProfile&&Array.isArray(helperProfile.gear)&&helperProfile.gear.length){const miss=missingGear(ht.id,helperProfile.gear);
    if(miss.length)$("#act-helper").insertAdjacentHTML("beforeend",`<div class="warn" style="margin-top:10px">${IC.info}<span>${esc(t("mayNeed",{gear:gearNames(miss)[0].toLowerCase()}))}</span></div>`);}
  /* timeline */
  const steps=[["stSentT","stSentS"],["stAcceptT","stAcceptS"],["stWayT","stWayS"],["stArriveT","stArriveS"],["stDoneT","stDoneS"]];
  $("#timeline").innerHTML=steps.map((s,i)=>{const n=i+1,cls=n<st?"done":n===st?"now":"";
    return `<li class="${cls}"><span class="b">${n<st?IC.check:""}</span><span class="l"><b>${esc(t(s[0]))}</b>${n<=st+1?`<span>${esc(t(s[1],{name:name||"A helper"}))}</span>`:""}</span></li>`;}).join("");
  /* actions */
  const acts=[`<button class="btn ghost" id="act-cancel">${esc(t("cancel"))}</button>`];
  if(st>=2)acts.push(`<button class="btn" id="act-done">${esc(t("markDone"))}</button>`);
  else acts.push(`<button class="btn ghost" id="act-map"><span style="width:20px;height:20px">${IC.map}</span>${esc(t("navigate"))}</button>`);
  $("#act-actions").innerHTML=acts.join("");
  $("#act-cancel").onclick=()=>openCancel(false);
  if($("#act-done"))$("#act-done").onclick=markDone;
  if($("#act-map"))$("#act-map").onclick=fitActive;
  $("#act-info").innerHTML=`<div class="menu-list" style="padding:0 15px"><div class="kv"><span>${esc(t("yourOffer").charAt(0)+t("yourOffer").slice(1).toLowerCase())}</span><b>${esc(money(active.offer_amount))}</b></div>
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
      hideSheet();endJob(t("helperCancelled2"));}catch(e){toast(t("cancelFailed"),"err");}finally{btn.disabled=false;}return;}
  if(!active)return;btn.disabled=true;
  try{const {data,error}=await sb.rpc("cancel_help_request",{p_id:active.id,p_reason:cancelReason||"Other",p_note:$("#cancel-note").value.trim()||null});
    const row=Array.isArray(data)?data[0]:data;
    if(error||!row||row.status!=="cancelled")throw error||new Error("not cancelled");
    hideSheet();toast(t("cancelled"));stopActive();
  }catch(e){toast(t("cancelFailed"),"err");}
  finally{btn.disabled=false;}}
async function markDone(){if(!active)return;
  if(!(await ask(t("doneTitle"),t("doneText"),t("doneYes"),t("notYet"))))return;
  try{const {data,error}=await sb.rpc("close_help_request",{p_id:active.id,p_status:"resolved"});
    if(error)throw error;toast(t("resolved"));stopActive();}
  catch(e){toast(t("tryAgain"),"err");}}

/* ---------- history ---------- */
async function loadHistoryCount(){try{const {count}=await sb.from("help_requests").select("id",{count:"exact",head:true})
    .or(`requester_id.eq.${user.id},helper_id.eq.${user.id}`);historyCount=count||0;renderHome();}catch(e){}}
async function renderHistory(){const list=$("#history-list");list.innerHTML=`<div class="menu-item"><span class="spin"></span></div>`;
  try{const {data,error}=await sb.from("help_requests").select("id,help_type,offer_amount,status,created_at,requester_id,helper_id")
      .or(`requester_id.eq.${user.id},helper_id.eq.${user.id}`).order("created_at",{ascending:false}).limit(60);
    if(error)throw error;
    if(!data||!data.length){list.innerHTML=`<div class="menu-item"><span class="t muted">${esc(t("historyEmpty"))}</span></div>`;return;}
    const stTxt={open:t("stOpen"),accepted:t("stAccepted"),resolved:t("stResolved"),cancelled:t("stCancelled")};
    list.innerHTML=data.map(r=>{const ht=typeFor(r.help_type),d=new Date(r.created_at);
      const role=r.helper_id===user.id?"You helped":"You asked";
      return `<div class="menu-item"><span style="color:var(--amber-text)">${IC[ht.ic]}</span><span class="t"><b style="font-weight:600;display:block">${esc(r.help_type)}</b>
        <span class="small muted">${esc(role)} · ${esc(d.toLocaleDateString(undefined,{month:"short",day:"numeric",year:"numeric"}))}</span></span>
        <span style="text-align:right"><b style="display:block;font-weight:600">${esc(money(r.offer_amount))}</b><span class="tiny ${r.status==="resolved"?"":"faint"}" style="${r.status==="resolved"?"color:var(--green)":""}">${esc(stTxt[r.status]||r.status)}</span></span></div>`;}).join("");
  }catch(e){list.innerHTML=`<div class="menu-item"><span class="t muted">${esc(t("tryAgain"))}</span></div>`;}}

/* =====================================================================
   Stage 2: the helper side
   ===================================================================== */
const GEAR=["cables","jumppack","jack","compressor","fuelcan","strap","lockout"];
/* gear a help type needs: any one of the list is enough */
const GEAR_NEEDS={battery:["cables","jumppack"],tire:["jack"],fuel:["fuelcan"],lockout:["lockout"],tow:["strap"]};
const GEAR_FIRST_MS=60000;     /* requests go to helpers with the right gear first */
let helperState={on:false,until:null,forever:false},availBusy=false,durPick=lsGet("dur","4");
let openReqs=[],seenReqs=new Set(),selReq=null,reqMarkers=[],counterRow=null,counterPoll=null,sqlV2=null;
let job=null,jobPerson=null,jobRoute=null,jobRouteAt=0,reqCounters=[];

function isHelper(){return !!(profile&&(profile.is_helper||lsGet("helper:"+(user&&user.id))==="1"));}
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
  $("#hp-free").checked=!!(profile&&profile.free_help)||lsGet("free:"+user.id)==="1";
  $("#hp-confirm").checked=isHelper();setStatus("#hp-status","");
  try{const {data}=await sb.rpc("get_my_vehicle");const v=(Array.isArray(data)?data[0]:data)||{};
    if(!$("#hp-make").value)$("#hp-make").value=v.make||"";if(!$("#hp-colour").value)$("#hp-colour").value=v.colour||"";
    if(!$("#hp-plate").value)$("#hp-plate").value=v.plate||"";}catch(e){}}
async function saveHelper(){
  const make=$("#hp-make").value.trim(),colour=$("#hp-colour").value.trim(),plate=$("#hp-plate").value.trim().toUpperCase();
  const types=$$("#hp-types .chip.on").map(b=>b.dataset.v),gear=$$("#hp-gear .chip.on").map(b=>b.dataset.v),free=$("#hp-free").checked;
  if(!make||!colour||!plate){setStatus("#hp-status",t("needCar"),"err");return;}
  if(!types.length){setStatus("#hp-status",t("needType"),"err");return;}
  if(!$("#hp-confirm").checked){setStatus("#hp-status",t("needLicence"),"err");return;}
  const btn=$("#btn-hp-save");btn.disabled=true;
  try{
    const veh=await sb.rpc("save_my_vehicle",{p_make:make.slice(0,60),p_colour:colour.slice(0,30),p_plate:plate.slice(0,12)});
    if(veh.error)throw veh.error;
    const helpOffered=types.map(id=>HELP_TYPES.find(h=>h.id===id).db);
    let up=await sb.from("profiles").update({is_helper:true,help_types:types,gear,free_help:free,
      helper_confirmed_at:new Date().toISOString(),help_offered:helpOffered}).eq("id",user.id).select().single();
    let local=false;
    if(up.error&&isMissingColumn(up.error)){local=true;sqlV2=false;
      up=await sb.from("profiles").update({help_offered:helpOffered}).eq("id",user.id).select().single();}
    if(up.error)throw up.error;
    profile=up.data;
    lsSet("helper:"+user.id,"1");lsSet("gear:"+user.id,JSON.stringify(gear));lsSet("types:"+user.id,JSON.stringify(types));lsSet("free:"+user.id,free?"1":"0");
    toast(local?t("helperSavedLocal"):t("helperSaved"));go("home");
  }catch(e){setStatus("#hp-status",authError(e),"err");}
  finally{btn.disabled=false;}}

/* ---------- available switch ---------- */
async function loadShift(){if(!isHelper())return;
  try{const {data}=await sb.from("alert_shifts").select("active,expires_at").eq("driver_id",user.id).maybeSingle();
    if(data&&data.active&&data.expires_at&&new Date(data.expires_at)>new Date()){
      helperState={on:true,until:data.expires_at,forever:lsGet("forever:"+user.id)==="1"};startHelperLoops();}
  }catch(e){}
  renderHome();}
function renderAvail(){const card=$("#avail-card");const on=helperState.on;
  card.classList.toggle("hidden",!isHelper()||!!active||!!job);card.classList.toggle("on",on);
  $("#avail-switch").checked=on;
  $("#avail-sub").textContent=on?(helperState.forever?t("availOnUntil"):t("availOn",{t:new Date(helperState.until).toLocaleTimeString([],{hour:"numeric",minute:"2-digit"})})):t("availOff");
  const dur=$("#avail-dur");dur.classList.toggle("hidden",on);
  dur.innerHTML=[["1","dur1"],["4","dur4"],["8","dur8"],["0","durOff"]].map(([v,k])=>`<button class="chip${durPick===v?" on":""}" data-d="${v}">${esc(t(k))}</button>`).join("");
  $$("#avail-dur .chip").forEach(b=>b.onclick=()=>{durPick=b.dataset.d;lsSet("dur",durPick);renderAvail();});
  $("#tile-helper").querySelector(".v").textContent=isHelper()?t("tileHelperOn"):t("tileHelperV");}
async function setAvailable(on){if(availBusy)return;availBusy=true;$("#avail-switch").disabled=true;
  try{
    if(on){
      if(!myPos){toast(t("needLocForAvail"),"err");startLocation();return;}
      const forever=durPick==="0",hours=forever?12:Number(durPick)||4,a=approxLL(myPos);
      const {data,error}=await sb.rpc("set_alert_shift",{p_active:true,p_lat:a[1],p_lng:a[0],p_radius_km:15,p_hours:hours});
      if(error)throw error;const row=Array.isArray(data)?data[0]:data;
      helperState={on:true,until:row&&row.expires_at||new Date(Date.now()+hours*3600e3).toISOString(),forever};
      lsSet("forever:"+user.id,forever?"1":"0");
      await pushPresence(true);startHelperLoops();toast(t("availStarted"));
      ensurePush().catch(()=>toast(t("pushFailed")));
    }else{await stopAvailable(false);toast(t("availStopped"));}
  }catch(e){toast(authError(e),"err");}
  finally{availBusy=false;$("#avail-switch").disabled=false;renderAvail();renderHome();}}
async function stopAvailable(ended){helperState={on:false,until:null,forever:false};stopHelperLoops();
  try{await sb.rpc("set_alert_shift",{p_active:false});}catch(e){}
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
async function pollRequests(){if(!helperState.on||job||active)return;
  try{const {data,error}=await sb.from("open_requests_approx").select("*").neq("requester_id",user.id).order("created_at",{ascending:false});
    if(error)throw error;
    const origin=myPos||HALIFAX,gear=myGear(),types=myTypes(),free=!!(profile&&profile.free_help);
    let rows=(data||[]).filter(r=>validLL(r.approx_lat,r.approx_lng)).map(r=>{const ht=typeFor(r.help_type);
      const km=distKm(origin,[Number(r.approx_lng),Number(r.approx_lat)]);const miss=missingGear(ht.id,gear);
      const age=Date.now()-new Date(r.reopened_at||r.created_at).getTime();
      return {...r,_type:ht,_km:km,_miss:miss,_age:age};})
      .filter(r=>r._km<=25)
      /* gear first: for the first minute only helpers with the right gear (and who offer that help) see it */
      .filter(r=>r._age>=GEAR_FIRST_MS||(!r._miss.length&&(r._type.id==="other"||types.includes(r._type.id))));
    rows.sort((a,b)=>(free&&Number(a.offer_amount)<=0?-1:0)-(free&&Number(b.offer_amount)<=0?-1:0)||a._km-b._km);
    const fresh=rows.filter(r=>!seenReqs.has(r.id));
    if(fresh.length&&seenReqs.size+openReqs.length>0)chime();
    if(fresh.length&&document.hidden&&"Notification" in window&&Notification.permission==="granted"){
      try{new Notification(fresh[0]._type.db+" · "+money(fresh[0].offer_amount),{body:t("reqKm",{km:fresh[0]._km.toFixed(1)}),icon:"icon-192.png",tag:"rm-req-"+fresh[0].id});}catch(e){}}
    rows.forEach(r=>r._new=!seenReqs.has(r.id)&&seenReqs.size>0);
    openReqs=rows;rows.forEach(r=>seenReqs.add(r.id));
    if(seenReqs.size===0)seenReqs.add("_init");
    drawReqMarkers();renderReqs();
    if(view==="offer"&&selReq&&!rows.find(r=>r.id===selReq.id)&&!counterRow){toast(t("taken"));go("home");}
  }catch(e){}}
function renderReqs(){const box=$("#reqs");const show=isHelper()&&helperState.on&&!active&&!job;
  box.classList.toggle("hidden",!show);if(!show)return;
  $("#reqs-count").textContent=openReqs.length?String(openReqs.length):"";
  $("#req-list").innerHTML=openReqs.length?openReqs.map(r=>`<button class="req${r._new?" new":""}" data-id="${r.id}">
      <span class="ic">${IC[r._type.ic]}</span>
      <span class="t"><b>${esc(r.help_type)}${Number(r.offer_amount)<=0?`<span class="pill green">${esc(t("freeBadge"))}</span>`:""}${r._miss.length?`<span class="pill amber">${esc(t("needsGear",{gear:gearNames(r._miss)[0]}))}</span>`:""}</b>
      <span>${esc(t("reqKm",{km:r._km.toFixed(1)}))} · ${esc(ago(r.reopened_at||r.created_at))}${r.note?" · "+esc(r.note):""}</span></span>
      <span class="p">${esc(money(r.offer_amount))}</span></button>`).join("")
    :`<p class="small muted" style="padding:6px 2px">${esc(t("noRequests"))}</p>`;
  $$("#req-list .req").forEach(b=>b.onclick=()=>openOffer(b.dataset.id));
  updateLocateFab();}
function drawReqMarkers(){reqMarkers.forEach(m=>m.remove());reqMarkers=[];if(!map||job||active||!helperState.on)return;
  openReqs.slice(0,30).forEach(r=>{const m=marker("mk-req",IC[r._type.ic],[Number(r.approx_lng),Number(r.approx_lat)]);
    m.getElement().onclick=()=>openOffer(r.id);reqMarkers.push(m);});}

/* ---------- one request, seen by the helper ---------- */
async function openOffer(id){selReq=openReqs.find(r=>r.id===id);if(!selReq)return;counterRow=null;
  go("offer");flyTo([Number(selReq.approx_lng),Number(selReq.approx_lat)],14);renderOffer();
  try{const {data}=await sb.from("profiles").select("id,first_name,photo_data,rating,helps_given").eq("id",selReq.requester_id).maybeSingle();
    selReq._person=data||{first_name:"Someone"};}catch(e){selReq._person={first_name:"Someone"};}
  try{const {data,error}=await sb.from("counter_offers").select("*").eq("request_id",id).eq("helper_id",user.id).maybeSingle();
    if(error&&isMissingColumn(error))sqlV2=false;else if(!error)sqlV2=true;
    counterRow=data||null;if(counterRow&&counterRow.status==="pending")startCounterPoll();}catch(e){}
  renderOffer();}
function renderOffer(){const r=selReq;if(!r||view!=="offer")return;const p=r._person||{first_name:"…"};
  $("#of-eyebrow").textContent=t("ofEyebrow",{km:r._km.toFixed(1),ago:ago(r.reopened_at||r.created_at)}).toUpperCase();
  $("#of-title").textContent=r.help_type;
  const rating=Number(p.rating)>0&&Number(p.helps_given)>=3?` · ★ ${Number(p.rating).toFixed(1)}`:"";
  let body=`<div class="helper-card"><div class="avatar md">${avatarHtml(p)}</div><div class="t"><b>${esc(p.first_name||"")}</b><span>${esc(t("areaOnly"))}${rating}</span></div>
    <div class="p" style="text-align:right"><b style="font-size:20px;font-weight:600">${esc(money(r.offer_amount))}</b></div></div>`;
  if(r.note)body+=`<div class="menu-list" style="padding:0 14px"><div class="kv"><span>Note</span><b style="font-weight:500">${esc(r.note)}</b></div></div>`;
  if(r._miss.length)body+=`<div class="warn">${IC.info}<span><b>${esc(t("gearWarnTitle"))}</b>${esc(t("gearWarnText",{gear:gearText(r._miss)}))}</span></div>`;
  $("#of-body").innerHTML=`<div class="stack-s">${body}</div>`;
  const name=p.first_name||"";let acts="";
  if(counterRow&&counterRow.status==="pending")acts=`<div class="counter-card"><span>${esc(t("counterWaiting",{name,p:money(counterRow.amount)}))}</span><button class="btn ghost slim" id="of-withdraw">${esc(t("withdraw"))}</button></div>`;
  else{
    if(counterRow&&counterRow.status==="declined")acts+=`<div class="warn red" style="margin-bottom:10px">${IC.info}<span>${esc(t("counterDeclined",{name,p:money(r.offer_amount)}))}</span></div>`;
    acts+=`<div class="stack-s"><button class="btn" id="of-accept">${esc(Number(r.offer_amount)>0?t("acceptFor",{p:money(r.offer_amount)}):t("acceptFree"))}</button>`;
    if(!counterRow&&sqlV2!==false)acts+=`<button class="btn ghost" id="of-counter">${esc(t("counterBtn"))}</button>`;
    acts+=`</div>`;}
  $("#of-actions").innerHTML=acts;
  if($("#of-accept"))$("#of-accept").onclick=()=>acceptRequest(r.id);
  if($("#of-counter"))$("#of-counter").onclick=openCounter;
  if($("#of-withdraw"))$("#of-withdraw").onclick=withdrawCounter;
  updateLocateFab();}
let ctVal=0;
function openCounter(){const r=selReq;ctVal=Math.max(5,Math.round((Number(r.offer_amount)||15)/5)*5+5);
  $("#counter-text").textContent=t("counterText",{name:(r._person&&r._person.first_name)||"",p:money(r.offer_amount)});
  $("#ct-price").value=ctVal;showSheet("sh-counter");}
async function sendCounter(){const r=selReq;const amt=Math.max(1,Math.min(1000,Number($("#ct-price").value)||ctVal));
  const btn=$("#btn-ct-send");btn.disabled=true;
  try{const {data,error}=await sb.rpc("send_counter_offer",{p_request:r.id,p_amount:amt});
    if(error){if(isMissingFn(error)){sqlV2=false;hideSheet();toast(t("counterUnavailable"),"err");renderOffer();return;}throw error;}
    counterRow=Array.isArray(data)?data[0]:data;hideSheet();toast(t("counterSent",{name:(r._person&&r._person.first_name)||""}));
    startCounterPoll();renderOffer();
  }catch(e){toast(authError(e),"err");}finally{btn.disabled=false;}}
async function withdrawCounter(){if(!counterRow)return;
  try{await sb.rpc("withdraw_counter_offer",{p_id:counterRow.id});}catch(e){}
  clearInterval(counterPoll);counterRow={...counterRow,status:"withdrawn"};renderOffer();}
function startCounterPoll(){clearInterval(counterPoll);counterPoll=setInterval(async()=>{
  if(!counterRow){clearInterval(counterPoll);return;}
  try{const {data}=await sb.from("counter_offers").select("*").eq("id",counterRow.id).maybeSingle();if(!data)return;
    const was=counterRow.status;counterRow=data;
    if(data.status!=="pending")clearInterval(counterPoll);
    if(data.status==="accepted"&&was==="pending"){chime();toast(t("counterAccepted",{name:(selReq&&selReq._person&&selReq._person.first_name)||"",p:money(data.amount)}));
      await acceptRequest(data.request_id);return;}
    if(data.status==="declined"&&was==="pending"){chime();if(selReq)selReq.offer_amount=selReq.offer_amount;}
    if(data.status==="expired"){toast(t("taken"));go("home");return;}
    renderOffer();}catch(e){}},3000);}
async function acceptRequest(id){const btn=$("#of-accept");if(btn){btn.disabled=true;btn.innerHTML='<span class="spin"></span>';}
  try{await pushPresence(true);
    const {data,error}=await sb.rpc("accept_help_request",{p_id:id});const row=Array.isArray(data)?data[0]:data;
    if(error||!row){toast(/blocked/i.test((error&&error.message)||"")?"You can't be matched with this person.":t("taken"),"err");pollRequests();go("home");return;}
    clearInterval(counterPoll);counterRow=null;startJob(row,true);
  }catch(e){toast(authError(e),"err");}
  finally{if(btn)btn.disabled=false;}}

/* ---------- the job (helper side) ---------- */
async function restoreJob(){
  try{const {data}=await sb.from("help_requests").select("*").eq("helper_id",user.id).eq("status","accepted").order("accepted_at",{ascending:false}).limit(1);
    if(data&&data[0]){startJob(data[0],false);return true;}}catch(e){}
  return false;}
async function startJob(row,fresh){job=row;selReq=null;reqMarkers.forEach(m=>m.remove());reqMarkers=[];drawAreas([]);
  try{const {data}=await sb.from("profiles").select("id,first_name,photo_data,rating,helps_given").eq("id",row.requester_id).maybeSingle();jobPerson=data||{first_name:"Them"};}
  catch(e){jobPerson={first_name:"Them"};}
  if(fresh)toast(t("accepted",{name:jobPerson.first_name}));
  go("job");drawJobPin();fetchJobRoute();
  clearInterval(timers.job);timers.job=setInterval(pollJob,4000);
  clearInterval(timers.jobloc);timers.jobloc=setInterval(pushJobLoc,8000);pushJobLoc();}
function endJob(msg){clearInterval(timers.job);clearInterval(timers.jobloc);job=null;jobPerson=null;jobRoute=null;
  clearPin();drawRoute();if(msg)toast(msg);go("home");if(helperState.on)pollRequests();else refreshHelpers();}
async function pollJob(){if(!job)return;const id=job.id;
  try{const {data}=await sb.from("help_requests").select("*").eq("id",id).maybeSingle();if(!data||!job||job.id!==id)return;
    if(data.status==="cancelled"){chime();endJob(t("requesterCancelledJob",{name:jobPerson.first_name}));return;}
    if(data.status==="resolved"){endJob(t("jobResolved"));return;}
    if(data.status==="open"||data.helper_id!==user.id){endJob(t("helperCancelled2"));return;}
    if(!data.arrived_at&&localArrived[data.id])data.arrived_at=localArrived[data.id];
    job=data;if(!jobRoute||Date.now()-jobRouteAt>30000)fetchJobRoute();renderJob();}catch(e){}}
async function pushJobLoc(){if(!job||!myPos||Date.now()-myPosAt>600000)return;
  try{await sb.rpc("update_request_location",{p_request:job.id,p_lat:myPos[1],p_lng:myPos[0]});}catch(e){}}
function jobDest(){return validLL(job&&job.exact_lat,job&&job.exact_lng)?[Number(job.exact_lng),Number(job.exact_lat)]:null;}
function drawJobPin(){const d=jobDest();if(!d||!map)return;pinPos=null;
  if(markers.pin)markers.pin.setLngLat(d);else markers.pin=marker("mk-pin",PIN_SVG,d,{anchor:"bottom"});
  const pts=[d];if(myPos)pts.push(myPos);
  if(pts.length>1){const b=new maplibregl.LngLatBounds(pts[0],pts[0]);pts.forEach(p=>b.extend(p));
    const pad=window.innerWidth>=760?{left:470,top:110,right:70,bottom:70}:{top:110,bottom:Math.min(window.innerHeight*.58,460),left:50,right:50};
    map.fitBounds(b,{padding:pad,maxZoom:16,duration:700});}else flyTo(d,15);}
async function fetchJobRoute(){const d=jobDest();if(!d||!myPos)return;jobRouteAt=Date.now();
  try{const r=await withTimeout(fetch(`https://router.project-osrm.org/route/v1/driving/${myPos[0]},${myPos[1]};${d[0]},${d[1]}?overview=full&geometries=geojson`),8000);
    const j=await r.json();const rt=j&&j.routes&&j.routes[0];
    if(rt){jobRoute={km:rt.distance/1000,min:Math.max(1,Math.round(rt.duration/60)),coords:rt.geometry.coordinates};routeInfo=jobRoute;drawRouteFor(jobRoute.coords);renderJob();}}
  catch(e){}}
function jobStage(){if(!job)return 0;if(job.arrived_at)return 3;const d=jobDest();
  if(d&&myPos&&distKm(myPos,d)<0.12)return 3;return 2;}
function renderJob(){if(!job||view!=="job")return;const name=jobPerson.first_name||"";const st=jobStage();const ht=typeFor(job.help_type);
  const km=jobRoute?jobRoute.km:(jobDest()&&myPos?distKm(myPos,jobDest()):null);
  const eta=jobRoute?`<div class="eta"><b>${jobRoute.min}</b><span>${esc(t("min"))} · ${esc(t("kmAway",{km:jobRoute.km.toFixed(1)}))}</span></div>`
    :km!=null?`<div class="eta"><b>${Math.max(1,Math.round(km*1.4/40*60))}</b><span>${esc(t("min"))} · ${esc(t("kmAway",{km:km.toFixed(1)}))}</span></div>`:"";
  $("#job-hero").innerHTML=`<span class="eyebrow">${esc(ht.db.toUpperCase())} · ${esc(money(job.offer_amount))}</span><span class="big">${esc(st>=3?t("jobArrived",{name}):t("jobComing",{name}))}</span>${st<3?eta:""}`;
  const miss=missingGear(ht.id,myGear());
  $("#job-gear").innerHTML=miss.length?`<div class="warn">${IC.info}<span><b>${esc(t("gearMsgTitle"))}</b>${esc(t("gearMsgText",{gear:gearText(miss),tip:(S.tips||{})[ht.id]||""}))}</span></div>`:"";
  $("#job-person").innerHTML=`<div class="helper-card"><div class="avatar md">${avatarHtml(jobPerson)}</div><div class="t"><b>${esc(name)}</b><span>${esc(job.note||ht.db)}</span></div></div>`;
  const steps=[["jtAcceptT","jtAcceptS"],["jtWayT","jtWayS"],["jtArriveT","jtArriveS"],["jtDoneT","jtDoneS"]];
  const cur=job.arrived_at?4:st>=3?3:2;
  $("#job-timeline").innerHTML=steps.map((s,i)=>{const n=i+1,cls=n<cur?"done":n===cur?"now":"";
    return `<li class="${cls}"><span class="b">${n<cur?IC.check:""}</span><span class="l"><b>${esc(t(s[0]))}</b>${n<=cur+1?`<span>${esc(t(s[1],{name}))}</span>`:""}</span></li>`;}).join("");
  let acts=`<button class="btn" id="job-nav"><span style="width:20px;height:20px">${IC.map}</span>${esc(t("navigate"))}</button>`;
  acts+=`<div class="row2">${!job.arrived_at?`<button class="btn ghost" id="job-arrived">${esc(t("imHere"))}</button>`:`<button class="btn ghost" id="job-done">${esc(t("markDone"))}</button>`}<button class="btn ghost" id="job-cancel">${esc(t("cancel"))}</button></div>`;
  $("#job-actions").innerHTML=acts;
  $("#job-nav").onclick=openNav;$("#job-cancel").onclick=()=>openCancel(true);
  if($("#job-arrived"))$("#job-arrived").onclick=markArrivedHelper;
  if($("#job-done"))$("#job-done").onclick=markJobDone;
  $("#job-info").innerHTML=`<p class="note-pay">${IC.info}<span>${esc(t("payNotice"))}</span></p>`;
  updateLocateFab();}
const localArrived={};
async function markArrivedHelper(){if(!job)return;
  try{const {data,error}=await sb.rpc("mark_arrived",{p_request:job.id});
    if(error){if(isMissingFn(error)){localArrived[job.id]=new Date().toISOString();job={...job,arrived_at:localArrived[job.id]};}else throw error;}
    else{const row=Array.isArray(data)?data[0]:data;if(row)job=row;}
    toast(t("arrivedSent",{name:jobPerson.first_name}));renderJob();}
  catch(e){toast(authError(e),"err");}}
async function markJobDone(){if(!job)return;
  if(!(await ask(t("doneTitle"),t("doneText"),t("doneYes"),t("notYet"))))return;
  try{const {error}=await sb.rpc("close_help_request",{p_id:job.id,p_status:"resolved"});if(error)throw error;endJob(t("jobResolved"));}
  catch(e){toast(t("tryAgain"),"err");}}
function openNav(){const d=jobDest();if(!d)return;const ll=d[1]+","+d[0];
  const apps=[["Google Maps","#1a73e8","G",`https://www.google.com/maps/dir/?api=1&destination=${ll}&travelmode=driving`],
    ["Apple Maps","#111","",`https://maps.apple.com/?daddr=${ll}&dirflg=d`],
    ["Waze","#33ccff","W",`https://waze.com/ul?ll=${ll}&navigate=yes`]];
  $("#nav-list").innerHTML=apps.map(a=>`<a class="menu-item nav-app" href="${a[3]}" target="_blank" rel="noopener"><i style="background:${a[1]}">${a[2]}</i><span class="t">${a[0]}</span></a>`).join("");
  showSheet("sh-nav");}

/* ---------- requester side: counter-offers on my request ---------- */
async function pollCounters(){if(!active||active.status!=="open"||sqlV2===false)return;
  try{const {data,error}=await sb.from("counter_offers").select("*").eq("request_id",active.id).eq("status","pending").order("created_at");
    if(error){if(isMissingColumn(error)||/relation|does not exist|PGRST205/i.test(error.message||""))sqlV2=false;return;}
    sqlV2=true;const ids=new Set(reqCounters.map(c=>c.id));const rows=data||[];
    const need=rows.filter(c=>!c._p).map(c=>c.helper_id);
    if(need.length){const {data:ps}=await sb.from("profiles").select("id,first_name,photo_data,rating,helps_given").in("id",need);
      rows.forEach(c=>c._p=(ps||[]).find(p=>p.id===c.helper_id)||{first_name:"A helper"});}
    if(rows.some(c=>!ids.has(c.id)))chime();
    reqCounters=rows;renderActive();}catch(e){}}
function countersHtml(){if(!active||active.status!=="open"||!reqCounters.length)return "";
  return reqCounters.map(c=>`<div class="counter-card"><div style="display:flex;gap:12px;align-items:center"><div class="avatar md">${avatarHtml(c._p)}</div>
    <div><b>${esc(t("counterFrom",{name:c._p.first_name,p:money(c.amount)}))}</b><div class="small muted">${esc(t("counterFromSub",{p:money(active.offer_amount)}))}${Number(c._p.helps_given)?" · "+esc(t("helpsCount2",{n:c._p.helps_given})):""}</div></div></div>
    <div class="row2"><button class="btn ghost slim" data-cdecl="${c.id}">${esc(t("declineCounter"))}</button><button class="btn slim" data-cacc="${c.id}">${esc(t("acceptCounter"))}</button></div></div>`).join("");}
async function respondCounter(id,acc){
  try{const {data,error}=await sb.rpc("respond_counter_offer",{p_id:id,p_accept:acc});if(error)throw error;
    const c=reqCounters.find(x=>x.id===id);reqCounters=reqCounters.filter(x=>x.id!==id);
    if(acc){const row=Array.isArray(data)?data[0]:data;if(row)active.offer_amount=row.amount;toast(t("counterAcceptedReq",{name:c&&c._p.first_name||""}));}
    renderActive();}catch(e){toast(authError(e),"err");}}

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
  $$("#auth-mode button").forEach(b=>b.onclick=()=>{authMode=b.dataset.mode;renderAuthMode();});renderAuthMode();
  $("#auth-form").addEventListener("submit",onAuthSubmit);
  $("#btn-forgot").onclick=onForgot;$("#btn-google").onclick=onGoogle;$("#btn-reset").onclick=onResetSave;
  $("#btn-onb").onclick=onOnboard;$("#btn-onb-out").onclick=signOut;
  $("#btn-menu").onclick=()=>showSheet("sh-menu");
  $("#scrim").onclick=()=>{if(confirmResolve)settleConfirm(false);else hideSheet();};
  $$("[data-close]").forEach(b=>b.addEventListener("click",()=>hideSheet()));
  $("#confirm-yes").onclick=()=>settleConfirm(true);$("#confirm-no").onclick=()=>settleConfirm(false);
  $$("#theme-seg button").forEach(b=>b.onclick=()=>{lsSet("theme",b.dataset.theme);applyTheme();});
  $("#sounds").checked=lsGet("sounds","1")==="1";$("#sounds").onchange=e=>{lsSet("sounds",e.target.checked?"1":"0");if(e.target.checked)chime();};
  $("#mi-profile").onclick=()=>{$("#name-input").value=(profile&&profile.first_name)||"";showSheet("sh-name");};
  $("#btn-name-save").onclick=async()=>{const n=$("#name-input").value.trim().split(/\s+/)[0];if(!n){toast(t("needName"),"err");return;}
    const {data,error}=await sb.from("profiles").update({first_name:n.slice(0,40)}).eq("id",user.id).select().single();
    if(error){toast(t("tryAgain"),"err");return;}profile=data;renderUser();hideSheet();toast(t("saved"));};
  $("#mi-history").onclick=()=>{hideSheet();go("history");};
  $("#tile-history").onclick=()=>go("history");
  $("#tile-helper").onclick=openHelperSetup;
  $("#mi-install").onclick=openInstall;
  $("#btn-install-now").onclick=async()=>{if(!installEvt)return;installEvt.prompt();installEvt=null;hideSheet();};
  $("#btn-signout").onclick=signOut;
  $("#btn-gethelp").onclick=()=>{if("Notification" in window&&Notification.permission==="default"){try{Notification.requestPermission();}catch(e){}}go("type");};
  $("#btn-waitlist").onclick=()=>{lsSet("waitlist:"+user.id,"1");renderHome();toast(t("onWaitlist"));};
  $$("[data-back]").forEach(b=>b.onclick=()=>go(view==="details"?"type":"home"));
  $("#price-minus").onclick=()=>stepPrice(-5);$("#price-plus").onclick=()=>stepPrice(5);
  $("#price").addEventListener("input",e=>{const v=e.target.value.replace(/\D/g,"").slice(0,3);e.target.value=v;priceVal=Math.min(500,Number(v)||0);
    $("#price-minus").disabled=priceVal<=5;$("#price-plus").disabled=priceVal>=500;});
  $("#price").addEventListener("blur",()=>{if(priceVal<1){priceFree=true;priceVal=selType&&selType.price||20;}renderPrice();});
  $("#price-free").onchange=e=>{priceFree=e.target.checked;renderPrice();};
  $("#btn-send").onclick=sendRequest;
  $("#btn-hp-save").onclick=saveHelper;
  $("#avail-switch").onchange=e=>setAvailable(e.target.checked);
  $("#ct-minus").onclick=()=>{ctVal=Math.max(5,(Number($("#ct-price").value)||ctVal)-5);$("#ct-price").value=ctVal;};
  $("#ct-plus").onclick=()=>{ctVal=Math.min(500,(Number($("#ct-price").value)||ctVal)+5);$("#ct-price").value=ctVal;};
  $("#ct-price").addEventListener("input",e=>{e.target.value=e.target.value.replace(/\D/g,"").slice(0,3);ctVal=Number(e.target.value)||ctVal;});
  $("#btn-ct-send").onclick=sendCounter;
  $("#act-helper").addEventListener("click",e=>{const acc=e.target.closest("[data-cacc]"),dec=e.target.closest("[data-cdecl]");
    if(acc)respondCounter(acc.dataset.cacc,true);if(dec)respondCounter(dec.dataset.cdecl,false);});
  $("#btn-cancel-confirm").onclick=confirmCancel;
  $("#btn-locate").onclick=()=>{if(job)drawJobPin();else if(active)fitActive();else if(myPos)flyTo(myPos,15);else startLocation();};
  document.addEventListener("keydown",e=>{if(e.key==="Escape"){if(confirmResolve)settleConfirm(false);else hideSheet();}});
  document.addEventListener("visibilitychange",()=>{if(!document.hidden&&active)pollActive();});
  const qs=new URLSearchParams(location.search);if(qs.get("anywhere")==="1")lsSet("anywhere","1");if(qs.get("anywhere")==="0")lsSet("anywhere","0");
}

async function boot(){wire();
  try{await ensureSupabase();}catch(e){bootDone();showScreen("s-auth");setStatus("#auth-status",t("offline"),"err");return;}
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

if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",boot);else boot();
})();
