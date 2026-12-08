/* SRII i-TRACK mobile-only interface enhancement.
 * The existing desktop application owns all navigation, authentication and data.
 * This file only mirrors its already-authorized actions on a touch-friendly shell.
 */
(() => {
"use strict";
const root=document.getElementById("app");
if(!root)return;
const icons={
 home:'<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/><path d="M9 21v-8h6v8"/>',
 notices:'<path d="m3 10 18-6v15L3 13z"/><path d="M7 14v6a2 2 0 0 0 4 0v-5"/>',
 status:'<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M8 17v-5m4 5V7m4 10v-8"/>',
 reports:'<path d="M3 3h18v18H3z"/><path d="M7 17v-4m5 4V7m5 10v-7"/>',
 docs:'<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 9h6M9 13h6M9 17h4"/>',
 more:'<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>',
 chevron:'<path d="m9 18 6-6-6-6"/>'
};
const safe=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
// Shared interface icons (icons.js) keep phone and desktop identical; the local set is a fallback.
const shared={home:'home',notices:'megaphone',status:'chart',reports:'barChart',docs:'fileText',more:'more',chevron:'chevronRight'};
function icon(which){
 const drawn=typeof window.ITRACK_ICON==='function'?window.ITRACK_ICON(shared[which]||which):'';
 return drawn||(icons[which]?'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" aria-hidden="true">'+icons[which]+'</svg>':'');
}
const navIcons=window.ITRACK_NAV_ICONS||{};
const tabs=[
 {page:"dashboard",label:"Home",icon:"home"},
 {page:"announcements",label:"Notices",icon:"notices"},
 {page:"monitoring",label:"Status",icon:"status"},
 {page:"documents",label:"Documents",icon:"docs"}
];
let appNode=null;
function identity(app){
 const node=app.querySelector(".user-mini");
 const name=(node?.firstChild?.textContent||"District User").trim()||"District User";
 const detail=(node?.lastChild?.textContent||"Authorized account").trim();
 const initials=name.split(/\s+/).filter(Boolean).slice(0,2).map(s=>s.charAt(0)).join("").toUpperCase().slice(0,2)||"SR";
 return {name,detail,initials};
}
function closeMore(){
 const panel=root.querySelector(".mobile-more-overlay");
 panel?.remove();
 document.body.style.overflow="";
 root.querySelectorAll('[data-mobile="more"]').forEach(b=>b.setAttribute("aria-expanded","false"));
}
function makeShell(app){
 const head=app.querySelector(".topbar");
 if(!head)return;
 const user=identity(app);
 const trigger=app.querySelector('.action-inbox-trigger');
 const actionCount=Number(trigger?.dataset.count||trigger?.textContent?.match(/\((\d+)\)/)?.[1]||0);
 if(!head.querySelector(".mobile-header")){
  head.insertAdjacentHTML("afterbegin",
   '<div class="mobile-header">'+
    '<div class="mobile-header-left">'+
      '<a class="mobile-mark logo-download-link" href="./assets/srii-itrack-official-logo.png" download="SRII-iTRACK-Official-Logo.png" title="Tap to save the official district logo" aria-label="Download official SRII i-TRACK logo"><img class="mobile-logo-image official-logo-image" src="./assets/srii-itrack-logo-optimized.webp" alt="" width="46" height="43" decoding="async"></a>'+
      '<span class="mobile-wordmark"><small>SAN REMIGIO II DISTRICT</small><strong>SRII <em>i-TRACK</em></strong></span>'+
    '</div>'+
    '<div class="mobile-header-right"><span class="mobile-workspace-label">DISTRICT</span>'+
      '<button class="mobile-avatar" type="button" data-mobile="more" aria-label="Open account menu" aria-expanded="false">'+safe(user.initials)+'</button>'+
    '</div>'+
   '</div>');
 }
 if(!app.querySelector(".mobile-bottom-nav")){
  // Home · To do · Scan (big, in the middle) · Documents · Menu. App actions use
  // data-a, so the app's own click handler runs them; pages use data-mobile.
  const nav=document.createElement("nav");
  nav.className="mobile-bottom-nav";
  nav.setAttribute("aria-label","Primary mobile navigation");
  const active=app.querySelector(".sidebar nav button.active")?.getAttribute("data-page")||"dashboard";
  const has=page=>!!app.querySelector('.sidebar nav button[data-page="'+page+'"]');
  const page=(target,label,name)=>'<button type="button" class="mobile-tab" data-mobile="navigate" data-page="'+target+'"'+
   (active===target?' aria-current="page"':'')+'>'+icon(name)+'<span>'+label+'</span></button>';
  const todo='<button type="button" class="mobile-tab" data-a="action-open" aria-label="To do'+(actionCount?', '+actionCount+' items':'')+'">'+
   (window.ITRACK_ICON?.('listChecks')||icon('status'))+'<span>To do</span>'+(actionCount?'<b class="mobile-tab-badge">'+actionCount+'</b>':'')+'</button>';
  const canScan=has("documents");   // school and District accounts; the OIC-PSDS is read only
  const scan=canScan?'<button type="button" class="mobile-tab mobile-scan" data-a="quick-scan" aria-label="Scan papers with the camera">'+
   '<span class="mobile-scan-circle">'+(window.ITRACK_ICON?.('camera')||'')+'</span><span>Scan</span></button>':'';
  const fourth=has("documents")?page("documents","Documents","docs"):page("reports","Reports","reports");
  const items=[page("dashboard","Home","home"),todo,scan,fourth,
   '<button type="button" class="mobile-tab" data-mobile="more" aria-label="Menu" aria-expanded="false">'+icon("more")+'<span>Menu</span></button>'].filter(Boolean);
  nav.style.gridTemplateColumns="repeat("+items.length+",minmax(0,1fr))";
  nav.innerHTML=items.join("");
  app.appendChild(nav);
 }
 const content=app.querySelector(".content");
 if(content){
  content.dataset.view=app.querySelector(".sidebar nav button.active")?.getAttribute("data-page")||"dashboard";
  const h=content.querySelector("h1");
  content.classList.toggle("mobile-monitoring",h?.textContent?.trim()==="Submission Monitoring");
  content.querySelectorAll("table.data").forEach(table=>{
   const cols=[...table.querySelectorAll("thead th")].map(x=>x.textContent.trim());
   table.querySelectorAll("tbody tr").forEach(tr=>{
    [...tr.children].forEach((td,index)=>{
      const label=cols[index]||"";
      td.setAttribute("data-label",label);
      if(!label)td.classList.add("mobile-action-cell");
    });
   });
  });
 }
}
function openMore(){
 const app=root.querySelector(".app");
 if(!app)return;
 if(root.querySelector(".mobile-more-overlay")){closeMore();return;}
 const user=identity(app);
 const admin=app.querySelector('.sidebar nav button[data-page="approvals"]');
 const reports=app.querySelector('.sidebar nav button[data-page="reports"]');
 const schoolFiles=app.querySelector('.sidebar nav button[data-page="school-files"]');
 const verification=app.querySelector('.sidebar nav button[data-page="verification"]');
 const archive=app.querySelector('.sidebar nav button[data-page="archive"]');
 // Mirror the authorized sidebar: hiding a page in the sidebar must also hide
 // it on mobile. Newly released modules should not be omitted from More.
 const available=page=>!!app.querySelector('.sidebar nav button[data-page="'+page+'"]');
 const row=(name,title)=>'<span class="mobile-menu-label">'+icon(name)+'<span>'+title+'</span></span><small aria-hidden="true">'+icon('chevron')+'</small>';
 const link=(page,title)=>available(page)?
  '<button type="button" class="mobile-menu-button" data-mobile="navigate" data-page="'+page+'">'+row(navIcons[page]||'file',title)+'</button>':"";
 // Same groups as the desktop menu. Bottom tabs already cover Home, Notices,
 // Status and Documents, so they are not repeated here.
 const section=(label,items)=>{const html=items.join("");return html?'<span class="mobile-sheet-label">'+label+'</span>'+html:"";};
 const plain=(page,title,sub,name)=>available(page)?
  '<button type="button" class="mobile-menu-button" data-mobile="navigate" data-page="'+page+'">'+
  '<span class="mobile-menu-label">'+icon(name||navIcons[page]||'file')+'<span>'+title+(sub?'<span class="mobile-menu-sub">'+sub+'</span>':'')+'</span></span>'+
  '<small aria-hidden="true">'+icon('chevron')+'</small></button>':"";
 const groups=
  section("REQUIREMENTS",[
   plain('announcements','Requirements from the District','What schools must send, and deadlines'),
   plain('monitoring',admin?'Submission status':'My school\'s status','Who has sent what'),
   plain('templates','Checklists & Templates','What to submit for claims, blank forms'),
   plain('verification','Check submissions','Verify what schools sent')
  ])+
  section("PAPERS",[
   plain('district','Send papers to the District','Prepare the slip, then hand them over'),
   plain('division','Send papers to the Division','Endorsement and transmittal'),
   plain('retrieval','Pick up papers from the Division','And hand them to their owners')
  ])+
  section("UPDATES",[
   '<button type="button" class="mobile-menu-button" data-mobile="navigate" data-page="notifications">'+row('bell','Notifications')+'</button>',
   plain('system-updates','What\'s new in i-TRACK','')
  ])+
  section("DISTRICT",[link('reports','District Reports'),link('school-files','School Attachments'),link('approvals','Account Approvals'),link('feedback-admin','Reports & Suggestions')])+
  section("ACCOUNT",[link('settings','Personal Settings'),link('feedback','Report a Problem / Suggestion')])+
  section("MORE TOOLS",[link('document-types','Document Types'),link('document-control','Document Control / Trash'),link('system-recovery','Record Recovery'),link('archive','Archive')]);
 const sheet=document.createElement("div");
 sheet.className="mobile-more-overlay";
 sheet.setAttribute("role","presentation");
 sheet.innerHTML=
 '<div class="mobile-more-sheet" role="dialog" aria-modal="true" aria-label="Account and app options">'+
  '<div class="mobile-sheet-handle" aria-hidden="true"></div>'+
  '<div class="mobile-more-top"><strong>Menu</strong><button type="button" class="mobile-close" data-mobile="close" aria-label="Close menu">'+(icon('x')||'×')+'</button></div>'+
  '<div class="mobile-identity"><span class="mobile-avatar" aria-hidden="true">'+safe(user.initials)+'</span><div><strong>'+safe(user.name)+'</strong><small>'+safe(user.detail)+'</small></div></div>'+
  groups+
  '<span class="mobile-sheet-label">PREFERENCES</span>'+
  '<button type="button" class="mobile-menu-button" data-mobile="theme">'+row('contrast','Switch Light / Dark Mode')+'</button>'+
  '<button type="button" class="mobile-menu-button danger" data-mobile="logout">'+row('logout','Sign Out')+'</button>'+
 '</div>';
 sheet.addEventListener("click",e=>{if(e.target===sheet)closeMore();});
 app.appendChild(sheet);
 document.body.style.overflow="hidden";
 root.querySelectorAll('[data-mobile="more"]').forEach(b=>b.setAttribute("aria-expanded","true"));
 sheet.querySelector(".mobile-close")?.focus({preventScroll:true});
}
function handle(e){
 const button=e.target.closest("button[data-mobile]");
 if(!button)return;
 e.preventDefault();
 const action=button.dataset.mobile;
 if(action==="close"){closeMore();return;}
 if(action==="more"){openMore();return;}
 const page=button.dataset.page;
 const href=button.dataset.href;
 closeMore();
 if(action==="link"){
  if(href==="./upload-test.html")window.location.href=href;
  return;
 }
 if(action==="navigate"){
  const original=page?root.querySelector('.sidebar nav button[data-page="'+page+'"]'):null;
  original?.click();
 }else if(action==="theme"||action==="logout"){
  root.querySelector('.sidebar-footer button[data-a="'+action+'"]')?.click();
 }
}
root.addEventListener("click",handle);
document.addEventListener("keydown",e=>{if(e.key==="Escape")closeMore();});
window.addEventListener("resize",()=>{if(window.innerWidth>820)closeMore();});
function render(){
 const app=root.querySelector(".app");
 if(!app){if(appNode){appNode=null;closeMore();}return;}
 appNode=app;
 makeShell(app);
}
const observer=new MutationObserver(render);
observer.observe(root,{childList:true});
render();
})();