/* RoadMate admin page: reads serious cases through admin-only database functions. */
"use strict";
(function(){
const SB_URL="https://wyljntcvemegfogokwbi.supabase.co",SB_KEY="sb_publishable_BCrY1y03auKd904Gxz9KdA_S2xg8pc4";
const AUTH_KEY=location.pathname.includes("/roadmate-preview/")?"rm2-preview-auth":"rm2-auth";
const out=document.getElementById("out");
const esc=s=>String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const day=d=>d?new Date(d).toLocaleString(undefined,{month:"short",day:"numeric",year:"numeric",hour:"numeric",minute:"2-digit"}):"";
if(!window.supabase){out.innerHTML='<p class="muted">Could not load. Check your connection.</p>';return;}
const sb=window.supabase.createClient(SB_URL,SB_KEY,{auth:{storageKey:AUTH_KEY,persistSession:true,autoRefreshToken:true}});
async function load(){
  const {data:s}=await sb.auth.getSession();
  if(!s||!s.session){out.innerHTML='<p>Sign in to RoadMate first, then come back to this page.</p><p><a href="./">Open RoadMate</a></p>';return;}
  const {data:isAdmin}=await sb.rpc("is_admin");
  if(isAdmin!==true){out.innerHTML='<p>This page is for RoadMate admins only.</p>';return;}
  const {data,error}=await sb.rpc("admin_cases");
  if(error){out.innerHTML=`<p class="muted">Could not load cases: ${esc(error.message)}</p>`;return;}
  const rows=data||[];
  if(!rows.length){out.innerHTML='<div class="box"><p>No serious cases right now.</p></div>';return;}
  out.innerHTML=rows.map(c=>`<div class="case">
    <h3>${esc(c.first_name||"(no name)")} ${c.status!=="active"?`<span class="tag ${c.status==="banned"?"banned":""}">${esc(c.status)}</span>`:""}${c.unsafe?`<span class="tag unsafe">Felt unsafe ×${c.unsafe}</span>`:""}</h3>
    <small>${esc(c.status_reason||"")} ${c.status_at?"· "+esc(day(c.status_at)):""} · ${Number(c.reporters)||0} people reported · ${Number(c.helps)||0} helps · joined ${esc(day(c.joined))}</small>
    <ul>${(c.reports||[]).map(r=>`<li><b>${esc(r.reason)}</b>${r.note?": "+esc(r.note):""} <small>${esc(day(r.at))}${r.reviewed?" · reviewed":""}</small></li>`).join("")||"<li><small>No written reports (low ratings only).</small></li>"}</ul>
    <div class="row">${c.status!=="active"?`<button class="go" data-act="active" data-id="${esc(c.user_id)}">Unpause</button>`:`<button data-act="active" data-id="${esc(c.user_id)}">Mark reviewed</button>`}
      ${c.status!=="banned"?`<button class="bad" data-act="banned" data-id="${esc(c.user_id)}">Ban</button>`:""}</div></div>`).join("");
  out.querySelectorAll("[data-act]").forEach(b=>b.onclick=async()=>{
    const act=b.dataset.act;if(act==="banned"&&!confirm("Ban this account? They can no longer ask for or offer help."))return;
    const note=act==="banned"?prompt("Reason (optional, kept private):")||"":"Reviewed";
    b.disabled=true;const {error}=await sb.rpc("admin_set_status",{p_user:b.dataset.id,p_status:act,p_note:note});
    if(error){alert(error.message);b.disabled=false;return;}load();});
}
load().catch(e=>{out.innerHTML=`<p class="muted">${esc(e.message||e)}</p>`;});
})();
