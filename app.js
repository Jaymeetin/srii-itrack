
(() => {
'use strict';
const C=window.ITRACK_CONFIG;
const $=document.getElementById('app');
const toast=document.getElementById('toast');
// Supabase redirects expired confirmation links with error_code=otp_expired
// (in the query string or the URL hash). Capture this before its auth client
// processes/clears the callback; never treat a URL parameter as verification.
function expiredEmailLinkFromUrl(){
 const fragment=location.hash.startsWith('#?')?location.hash.slice(2):location.hash.slice(1);
 const parts=[new URLSearchParams(location.search),new URLSearchParams(fragment)];
 const code=parts.map(p=>p.get('error_code')||'').find(Boolean)||'';
 const description=parts.map(p=>p.get('error_description')||'').find(Boolean)||'';
 const expired=code==='otp_expired'||code==='otp_invalid'||
  /(?:link|token).*?(?:expired|invalid)|(?:expired|invalid).*?(?:link|token)/i.test(description);
 if(!expired)return false;
 try{
  const url=new URL(location.href);
  for(const key of ['error','error_code','error_description'])url.searchParams.delete(key);
  if(['#error=','#error_code=','#error_description=','#?error='].some(prefix=>url.hash.startsWith(prefix)))url.hash='';
  history.replaceState(history.state,'',url.pathname+url.search+url.hash);
 }catch(e){console.warn('Expired-link redirect could not be cleaned',e);}
 return true;
}
// Private queue access links use a URL fragment so the secret is never sent
// to GitHub Pages or another server in the HTTP request. Remove it from the
// address bar immediately after importing it, before Supabase processes URLs.
function portableQueueTicketFromUrl(){
 const hash=location.hash.replace(/^#\??/,'');
 const ticket=new URLSearchParams(hash).get('queue')||'';
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(ticket))return '';
 history.replaceState(history.state,'',location.pathname+location.search);
 return ticket;
}
const importedQueueTicket=portableQueueTicketFromUrl();
const arrivedFromExpiredEmailLink=expiredEmailLinkFromUrl();
const db=window.supabase?.createClient(C.url,C.publishableKey,{auth:{persistSession:true,detectSessionInUrl:true,autoRefreshToken:true}});
// Reuse one authenticated client across tracking, upload and download screens.
// Multiple clients refreshing the same mobile session can reset upload forms.
window.ITRACK_DB=db;
if(importedQueueTicket)localStorage.setItem('srii-registration-queue-ticket',importedQueueTicket);
const DOC_COLUMNS='id,tracking_number,subject,document_type,status,destination,return_required,completion_kind,rightful_owner_id,notes,created_by,origin_school_id,created_at';
const knownViews=new Set(['dashboard','announcements','templates','notifications','monitoring','documents','reports','school-files','verification','approvals','archive','division','retrieval','district','document-types','settings','system-recovery','system-updates','feedback','feedback-admin','document-control']);
// The manifest launches at ./ (Home). Navigation keeps the page in the URL,
// so a real refresh returns to that page without persistent cross-launch state.
const urlView=new URLSearchParams(location.search).get('view');
const firstView=knownViews.has(urlView)?urlView:'dashboard';
localStorage.removeItem('srii-current-view');
const state={session:null,profile:null,schools:[],announcements:[],profiles:[],docs:[],docTypes:[],docTypeRequests:[],recipients:[],monitor:[],monitorSchool:null,monitorSchoolFiles:[],monitorSchoolDetails:null,oversightUploads:[],oversightShowAllUploads:false,connectedFilter:'',monitorStatusFilter:'',reportFilter:'',navTrail:[],monitorDetail:null,monitorFiles:[],selectedId:sessionStorage.getItem('srii-last-announcement')||'',view:firstView,authMode:arrivedFromExpiredEmailLink?'resend':importedQueueTicket?'queue':'login',emailHelpReason:arrivedFromExpiredEmailLink?'expired':'',queueTicket:importedQueueTicket||localStorage.getItem('srii-registration-queue-ticket')||'',queueInfo:null,adminRegistrationQueue:[],lastSignupEmail:'',emailRetryAt:Number(localStorage.getItem('srii-email-retry-after')||0),recoveryReady:false,accountEmails:[],showRemovedAccounts:false,modal:null,detail:null,routes:[],approvals:[],divisionHistory:[],districtHistory:[],documentDistrictStatuses:[],routeHistory:[],theme:localStorage.getItem('srii-theme')||'light',busy:false,file:null,compressed:null,fileNote:'',counts:null,schoolSubmissions:[],schoolAssignments:[],docAttachments:[],schoolSubmissionDocs:[],compliances:[],selectedSchoolSubmission:null,docAttachmentError:'',reviewSelectedId:sessionStorage.getItem('srii-review-announcement')||'',reviewRows:[],reviewCompliances:[],reviewAllCompliances:[],reviewVersions:[],reviewRequired:0,schoolFiles:[],schoolFilesSchool:'',schoolFilesAnnouncement:'',schoolFilesVersions:'all',districtReport:[],divisionData:{transmittals:[],items:[],eligible:[],people:[]},divisionSelected:'',divisionNotices:[],documentNotices:[],notificationLimit:50,notificationHasMore:false,divisionRetrievable:[],divisionSearchResults:[],divisionQuery:'',districtData:{eligible:[],transmittals:[],items:[],claimable:[],people:[]},districtPicked:new Set(),districtSubmitPicked:new Set(),districtSelected:'',districtSchoolId:'',adminDocumentTypes:{types:[],requests:[]},documentDivisionStatuses:[],approverAssignments:[],announcementApproverEditing:null,announcementEditId:null,announcementEditorData:null,announcementCancelId:null,transmittalEditing:false,retrievalData:{},retrievalPicked:new Set(),retrievalSlipPicked:new Set(),retrievalScope:'all',retrievalOrder:'recent',retrievalTransmittal:'',retrievalTurnoverPicked:new Set(),retrievalDistrictPicked:new Set(),retrievalSearch:'',privateDetails:null,profileRequests:[],userFeedback:[],feedbackInbox:[],adminFeedbackEntries:[],feedbackAuthors:[],feedbackFilter:'all',feedbackType:'all',versionHistoryLatestFirst:false,versionHistoryDocumentedOnly:false,issue:null,maintenance:{enabled:false,message:''},systemUpdates:[],recoveryScan:null,misfiledReview:null,recoveryChecking:false,actionItems:[],actionPopupOpen:false,actionError:false,docAdminData:{documents:[],total_matching:0},docAdminScope:'active',docAdminSearch:'',docAdminTarget:null,docAdminStage:0,docAdminSampleMode:false,docAdminSampleStage:0,docAdminSampleIds:[]};
document.documentElement.dataset.theme=state.theme;
state.proofs={};state.proofArgs={};state.detailProofs=[];state.receipts={};state.receiptArgs={};state.detailReceipts=[];
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// Presentation helpers (icons.js). They only return markup or a colour family; a missing
// icons.js leaves the text labels intact instead of breaking the page.
const ico=(name,cls)=>typeof window.ITRACK_ICON==='function'?window.ITRACK_ICON(name,cls):'';
const tone=x=>typeof window.ITRACK_TONE==='function'?window.ITRACK_TONE(x):'neutral';
const date=x=>x?new Date(x).toLocaleString('en-PH',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Manila'}):'—';
const short=x=>x?new Date(x).toLocaleDateString('en-PH',{dateStyle:'medium',timeZone:'Asia/Manila'}):'—';
const phtDatetimeLocal=x=>x?new Date(new Date(x).getTime()+8*60*60*1000).toISOString().slice(0,16):'';
const announcementName=a=>(a?.announcement_code?a.announcement_code+' — ':'')+(a?.title||'Announcement');
const clean=x=>String(x||'').trim();
const yesAdmin=()=>['main_admin','backup_admin'].includes(state.profile?.role);
const isOic=()=>state.profile?.role==='oic_psds';
const districtOversight=()=>yesAdmin()||isOic();
const isMain=()=>state.profile?.role==='main_admin';
const active=()=>state.profile?.account_status==='active';
const isAoII=()=>active()&&state.profile?.role==='school_user'&&/^(?:(?:administrative|administration)\s+officer\s+(?:ii|2)|ao\s*(?:ii|2))$/i.test((state.profile?.position_title||'').trim());
function rememberView(view,{recordHistory=true}={}){
 if(!knownViews.has(view))throw new Error('Unknown application page.');
 if(recordHistory&&state.view!==view){
  state.navTrail.push({page:state.view,filter:state.connectedFilter,announcement:state.selectedId});
  if(state.navTrail.length>12)state.navTrail.shift();
 }
 state.view=view;
 const url=new URL(location.href);
 if(view==='dashboard')url.searchParams.delete('view');
 else url.searchParams.set('view',view);
 history.replaceState(null,'',url);
}
function rememberAnnouncement(id,verification=false){
 const key=verification?'srii-review-announcement':'srii-last-announcement';
 if(id)sessionStorage.setItem(key,id);
 else sessionStorage.removeItem(key);
}

const label=x=>String(x||'').replaceAll('_',' ');

function schoolAnnouncementStatus(announcementId){
 const a=state.announcements.find(x=>x.id===announcementId);
 const ids=new Set((state.schoolAssignments||[]).filter(x=>x.announcement_id===announcementId).map(x=>x.id));
 const timestamps=(state.schoolSubmissions||[]).filter(s=>ids.has(s.assignment_id)&&s.first_received_at).map(s=>new Date(s.first_received_at).getTime()).filter(Number.isFinite);
 if(!timestamps.length)return 'pending';
 return Math.min(...timestamps)>new Date(a?.deadline_at||0).getTime()?'late':'submitted';
}
function connectedFilterLabel(value){
 return {open:'Open announcements',required:'My assigned requirements',submitted:'My submitted requirements',pending:'Pending items',late:'Late requirements'}[value]||'';
}

const pTag=x=>`<span class="tag ${['active','submitted','received','open','Submitted'].includes(x)?'good':['pending','awaiting_ack','Pending','returned'].includes(x)?'warn':['Late','disabled'].includes(x)?'bad':'info'}" data-tone="${tone(x)}">${esc(label(x))}</span>`;
const table=(cols,rows)=>rows.length?`<div class="tablewrap"><table class="data"><thead><tr>${cols.map(x=>`<th>${esc(x)}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`:'<div class="empty">No records available yet.</div>';
const eyeIcon='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6-10-6-10-6z"/><circle cx="12" cy="12" r="3"/></svg>';
const eyeOffIcon='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3 3 18 18"/><path d="M10.6 5.1A11.8 11.8 0 0 1 12 5c6.4 0 10 7 10 7a15 15 0 0 1-3.3 3.6M6 6C3.5 8 2 12 2 12s3.6 7 10 7c1.7 0 3.2-.5 4.4-1.2"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>';
const field=(caption,name,type='text',value='',placeholder='')=>{
 const input='<input id="'+esc(name)+'" name="'+esc(name)+'" type="'+esc(type)+'" value="'+esc(value)+'" placeholder="'+esc(placeholder)+'"'+(type==='password'?' minlength="8" autocomplete="'+(state.authMode==='login'?'current-password':'new-password')+'"':'')+' required>';
 return '<div class="field'+(type==='password'?' password-field':'')+'"><label for="'+esc(name)+'">'+esc(caption)+'</label>'+
  (type==='password'?'<div class="password-wrap">'+input+'<button type="button" class="password-toggle" data-a="toggle-password" data-for="'+esc(name)+'" aria-label="Show '+esc(caption.toLowerCase())+'" aria-controls="'+esc(name)+'" aria-pressed="false" title="Show password">'+eyeIcon+'</button></div>':input)+'</div>';
};
function emailQuotaError(error,context='Email'){
 if(error?.code==='over_email_send_rate_limit'||(error?.status===429&&/email/i.test(error.message||''))){
  state.emailRetryAt=Date.now()+60*60*1000;
  localStorage.setItem('srii-email-retry-after',String(state.emailRetryAt));
  return new Error(context+' could not be emailed because the district email service reached its limit. Email verification remains required. Try again after approximately '+date(new Date(state.emailRetryAt).toISOString())+'. Email delivery is not automatic until a dedicated SMTP sender and background retry service are configured.');
 }
 if(error?.code==='email_address_not_authorized')
  return new Error('The current Supabase email service is not authorized to email this address. The District Administrator needs to configure a dedicated SMTP sender.');
 return error;
}

const schoolOpts=()=>state.schools.filter(s=>s.is_active).map(s=>`<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('');
function pop(message,error=false){toast.textContent=message;toast.style.background=error?'#b3261e':'#102a63';toast.classList.add('show');clearTimeout(pop.timer);pop.timer=setTimeout(()=>toast.classList.remove('show'),5000);}
function brand(){return `<div class="brand"><a class="brandmark logo-download-link" href="./assets/srii-itrack-official-logo.png" download="SRII-iTRACK-Official-Logo.png" title="Click or tap to save the original SRII i-TRACK logo" aria-label="Download official SRII i-TRACK logo"><img class="official-logo-image" src="./assets/srii-itrack-logo-optimized.webp" alt="SRII i-TRACK official district emblem" width="48" height="45" decoding="async"></a><span class="brand-label">SRII <span class="brand-accent">i-TRACK</span><small>DOCUMENT TRACKING SYSTEM</small></span></div>`;}
function stat(label,value,desc,action='',detail=''){
 const content='<span class="label">'+esc(label)+'</span><strong>'+esc(value)+'</strong><span class="note">'+esc(desc)+'</span>';
 return action?'<button type="button" class="stat connected-stat" data-a="'+esc(action)+'" data-filter="'+esc(detail)+'" aria-label="View '+esc(label)+' details">'+content+'</button>':
  '<div class="stat">'+content+'</div>';
}
function err(e){console.error(e);pop(e?.message||String(e),true);}
async function initial(){
 if(!db){$.innerHTML='<div class="startup">Could not load the Supabase library. Check your connection and refresh.</div>';return;}
 try{const {data,error}=await db.from('schools').select('id,name,is_active,postal_address').order('name');if(error)throw error;state.schools=data||[];}catch(e){state.issue=e.message;show();return;}
 db.auth.onAuthStateChange((event,session)=>{
  // Mobile file pickers can background the PWA. Supabase then refreshes its
  // access token or repeats SIGNED_IN when the chooser closes. Neither
  // changes the logged-in identity, so do not destroy an in-progress form.
  const previousId=state.session?.user?.id||null;
  const nextId=session?.user?.id||null;
  state.session=session;
  if(event==='PASSWORD_RECOVERY'){
   state.recoveryReady=true;state.authMode='set-password';
   setTimeout(()=>show(),0);return;
  }
  if(state.recoveryReady&&session){setTimeout(()=>show(),0);return;}
  if(state.profile && previousId===nextId &&
    ['TOKEN_REFRESHED','SIGNED_IN','INITIAL_SESSION','USER_UPDATED'].includes(event)) return;
  setTimeout(sync,0);
 });
 const {data:{session}}=await db.auth.getSession();state.session=session;await sync();
 if(importedQueueTicket&&!session){
  try{await queueRead();}
  catch(e){queueClear();state.authMode='register';show();
   pop('This private queue link is no longer valid. Ask the District Administrator for a replacement link.',true);}
 }
 if('serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('./sw.js').catch(()=>{});
}
async function readMaintenance(){if(!state.session)return;const {data,error}=await db.from('system_maintenance').select('enabled,message').eq('id',true).maybeSingle();if(!error&&data)state.maintenance=data;}
async function sync(){
 try{
  state.issue=null;
  if(state.recoveryReady){show();return;}
  if(!state.session){state.profile=null;show();return;}
  const {data,error}=await db.from('profiles').select('id,display_name,school_id,requested_school_id,role,account_status,position_title').eq('id',state.session.user.id).single();
  if(error)throw error;
  state.profile=data;
  if(active())await readMaintenance();
  if(isOic()&&!['dashboard','announcements','templates','notifications','monitoring','reports','settings','system-recovery','system-updates','feedback'].includes(state.view))rememberView('dashboard');
  if(!yesAdmin()&&['school-files','verification','approvals','archive','document-types','feedback-admin'].includes(state.view))rememberView('dashboard');
  if(!isMain()&&state.view==='document-control')rememberView('dashboard');
  if(yesAdmin()&&['settings','feedback'].includes(state.view))rememberView('dashboard');
  if(!districtOversight()&&['reports','system-recovery'].includes(state.view))rememberView('dashboard');
  if(active()){await load();await openLinkedCode();}else show();
 }catch(e){state.issue=e.message;show();}
}
// Read-only action inbox: link each user only to tasks their current account can act on.
// No task is approved, acknowledged, or marked complete from this pop-up.
async function loadActionInbox(){
 const uid=state.session?.user?.id;
 if(!active()||!uid){state.actionItems=[];state.actionPopupOpen=false;return;}
 const admin=yesAdmin(),oversight=isOic();
 const assigned=new Set((state.approverAssignments||[]).filter(x=>x.user_id===uid).map(x=>x.announcement_id));
 const jobs={
  compliance:(admin||assigned.size)?db.rpc('i_track_compliance_list',{p_announcement:null}):Promise.resolve({data:[]}),
  accounts:admin?db.from('profiles').select('id,role,account_status').eq('account_status','pending'):Promise.resolve({data:[]}),
  routes:!oversight?db.rpc('i_track_document_route_history',{p_document_id:null}):Promise.resolve({data:[]}),
  retrieval:!oversight?db.rpc('i_track_retrieval_board'):Promise.resolve({data:{claimable:[],district_queue:[]}}),
  division:!oversight?db.rpc('i_track_division_list'):Promise.resolve({data:{transmittals:[]}}),
  district:!oversight?db.rpc('i_track_district_list'):Promise.resolve({data:{claimable:[]}}),
  // Before database change v94 there are no reminders yet; that is not an error.
  reminders:!admin&&!oversight?db.rpc('i_track_my_reminders').then(r=>r.error?.code==='PGRST202'?{data:[]}:r):Promise.resolve({data:[]})
 };
 const names=Object.keys(jobs);
 const responses=await Promise.allSettled(names.map(key=>jobs[key]));
 const results={};
 let partial=false;
 responses.forEach((res,i)=>{
  const key=names[i];
  if(res.status==='rejected'||res.value?.error){partial=true;console.warn('Action inbox queue unavailable:',key,res.status==='rejected'?res.reason:res.value.error);results[key]=null;}
  else results[key]=res.value.data;
 });
 const items=[];
 const add=(key,title,detail,page,priority,more={})=>items.push({key,title,detail,page,priority,...more});
 for(const r of results.reminders||[]){
  add('reminder:'+r.assignment_id+':'+r.sent_at,'Reminder from the District',
   (r.returned?'Returned for correction · ':'')+r.title+' · due '+short(r.deadline_at)+(r.message?' · “'+r.message+'”':''),
   'announcements',0,{assignmentId:r.assignment_id,sourceIds:['reminder:'+r.assignment_id]});
 }
 const ownPending=(results.compliance||[]).filter(c=>c.status==='pending_verification'&&(admin||assigned.has(c.announcement_id)));
 const grouped=new Map();
 for(const c of ownPending){
  const k=c.announcement_id;
  if(!grouped.has(k))grouped.set(k,[]);
  grouped.get(k).push(c);
 }
 for(const [announcementId,rows] of grouped){
  const ids=rows.map(x=>x.id).sort().join(',');
  add('verify:'+announcementId+':'+ids,'Submission verification',
   rows.length+' school response(s) awaiting review · '+(rows[0]?.announcement_title||'Announcement'),
   'verification',1,{announcementId,count:rows.length,sourceIds:rows.map(c=>'verification:'+c.id)});
 }
 const accounts=(results.accounts||[]).filter(p=>p.account_status==='pending'&&(isMain()||p.role!=='oic_psds'));
 if(accounts.length)add('accounts:'+accounts.map(p=>p.id).sort().join(','),
  'Pending account approvals',accounts.length+' registration(s) awaiting your decision',
  'approvals',2,{count:accounts.length,filter:'pending',sourceIds:accounts.map(p=>'account:'+p.id)});
 const latestByDocument=new Map();
 for(const route of results.routes||[])latestByDocument.set(route.document_id,route);
 for(const route of latestByDocument.values()){
  if(route.to_user_id!==uid||route.processed_at||!['awaiting_ack','received'].includes(route.route_status))continue;
  const doc=state.docs.find(d=>d.id===route.document_id);
  add('route:'+route.route_id+':'+route.route_status,
   route.route_status==='awaiting_ack'?'Acknowledge document receipt':'Document awaiting action',
   (doc?.subject||'Routed document')+' · From '+(route.sender_name||'sender'),
   'documents',3,{documentId:route.document_id,count:1,sourceIds:['route:'+route.route_id+':'+route.route_status]});
 }
 const retrieval=results.retrieval||{};
 const claims=retrieval.claimable||[];
 if(claims.length)add('owner:'+claims.map(x=>x.item_id).sort().join(','),
  'Confirm Document Received',claims.length+' retrieved Division document(s) awaiting your final receipt',
  'retrieval',2,{count:claims.length,section:'owner',sourceIds:claims.map(x=>'owner:'+x.item_id)});
 const districtQueue=retrieval.district_queue||[];
 if(districtQueue.length)add('district-receipt:'+districtQueue.map(x=>x.item_id).sort().join(','),
  'Acknowledge District handoff',districtQueue.length+' physical document(s) awaiting District receiving',
  'retrieval',2,{count:districtQueue.length,section:'district',sourceIds:districtQueue.map(x=>'district:'+x.item_id)});
 const districtClaims=results.district?.claimable||[];
 if(districtClaims.length)add('district-owner:'+districtClaims.map(x=>x.id).sort().join(','),
  'Confirm District document receipt',districtClaims.length+' District document(s) waiting for the rightful owner',
  'district',2,{count:districtClaims.length,sourceIds:districtClaims.map(x=>'district-owner:'+x.id)});
 const myDivisions=(results.division?.transmittals||[]).filter(t=>t.assigned_submitter===uid&&!t.assignment_accepted_at&&t.status==='draft');
 if(myDivisions.length)add('division-assign:'+myDivisions.map(t=>t.id).sort().join(','),
  'Accept Division transmittal assignment',myDivisions.length+' transmittal assignment(s) awaiting acceptance',
  'division',3,{count:myDivisions.length,transmittalId:myDivisions[0].id,sourceIds:myDivisions.map(x=>'division:'+x.id)});
 // A required, not-yet-submitted school call is also a pending task.
 if(state.view==='dashboard'&&!admin&&!oversight){
  const existing=new Set((state.schoolSubmissions||[]).map(x=>x.assignment_id));
  const missing=(state.schoolAssignments||[]).filter(x=>{
   const ann=state.announcements.find(a=>a.id===x.announcement_id);
   return ann?.status==='open'&&!existing.has(x.id);
  });
  if(missing.length)add('school-required:'+missing.map(x=>x.id).sort().join(','),
   'School submission required',missing.length+' assigned school requirement(s) not yet submitted',
   'announcements',4,{count:missing.length,filter:'required',sourceIds:missing.map(x=>'requirement:'+x.id)});
 }
 items.sort((a,b)=>a.priority-b.priority||a.title.localeCompare(b.title));
 state.actionItems=items;
 state.actionError=partial;
 const key='srii-action-seen-'+uid;
 let seen=[];
 try{seen=JSON.parse(sessionStorage.getItem(key)||'[]');if(!Array.isArray(seen))seen=[];}catch(_){seen=[];}
 if(!state.modal&&items.some(item=>(item.sourceIds||[item.key]).some(id=>!seen.includes(id)))){
  state.actionPopupOpen=state.view!=='dashboard';
  const viewed=items.flatMap(item=>item.sourceIds||[item.key]);
  try{sessionStorage.setItem(key,JSON.stringify([...new Set([...seen,...viewed])].slice(-800)));}catch(_){}
 }
 if(!items.length)state.actionPopupOpen=false;
}
function actionPopupHtml(){
 const tasks=state.actionItems||[];
 const total=tasks.reduce((sum,x)=>sum+(x.count||1),0);
 const rows=tasks.map((item,i)=>'<div class="action-inbox-item">'+
  '<div class="action-inbox-index">'+(i+1)+'</div><div class="action-inbox-info"><strong>'+esc(item.title)+'</strong>'+
  '<p>'+esc(item.detail)+'</p></div>'+
  '<button type="button" class="btn tiny" data-a="action-go" data-index="'+i+'">Open</button></div>').join('');
 return '<div class="action-inbox-backdrop" role="presentation">'+
  '<section class="action-inbox-dialog" role="dialog" aria-modal="true" aria-labelledby="action-inbox-title" tabindex="-1">'+
  '<div class="action-inbox-head"><div><span class="eyebrow">SRII i-TRACK · Action Center</span>'+
  '<h2 id="action-inbox-title">Action Required ('+total+')</h2>'+
  '<p class="note">These items need your attention. Opening a task will not approve or acknowledge it automatically.</p></div>'+
  '<button type="button" class="btn tiny alt" data-a="action-close" aria-label="Close action reminder">Close</button></div>'+
  '<div class="action-inbox-list">'+(rows||'<p class="note">No items currently need your action.</p>')+'</div>'+
  (state.actionError?'<p class="note">Some queues could not be checked. Refresh the page to retry.</p>':'')+
  '<div class="action-inbox-foot"><button type="button" class="btn alt" data-a="action-close">Not Now</button>'+
  '<button type="button" class="btn" data-a="action-refresh">Refresh Actions</button></div>'+
  '</section></div>';
}

async function load(){
 if(!active()){show();return;}
 try{
  const tasks=[];
  if(['system-updates','system-recovery'].includes(state.view)){
   tasks.push((async()=>{
    const {data,error}=await db.rpc('i_track_system_updates');
    if(error)throw error;
    state.systemUpdates=data||[];
   })());
  }
  if(state.view==='notifications')state.notificationHasMore=false;
  if(state.view==='announcements'&&yesAdmin())tasks.push((async()=>{
   const {data,error}=await db.rpc('i_track_announcement_activity');
   state.announcementActivity=error?null:new Map((data||[]).map(r=>[r.announcement_id,r]));
  })());
  if(state.view==='archive'&&yesAdmin())tasks.push((async()=>{
   const {data,error}=await db.rpc('i_track_archived_announcements');
   state.archivedAnnouncements=error?null:(data||[]);
  })());
  if(state.view==='system-recovery'&&yesAdmin())tasks.push((async()=>{
   const {data,error}=await db.rpc('i_track_integrity_overview');
   if(error)throw error;state.integrityOverview=data||null;
  })());
  tasks.push((async()=>{const {data,error}=await db.rpc('i_track_approver_assignments');if(error)throw error;state.approverAssignments=data||[];})());
  if(state.view==='templates')tasks.push(loadSamples());
  if(['templates','announcements'].includes(state.view))tasks.push((async()=>{
   const {data,error}=await db.from('templates').select('id,title,description,file_path,file_name,content_type,file_size,announcement_id,uploaded_at').order('uploaded_at',{ascending:false});
   // Before database change v94 the templates table does not exist yet.
   state.templates=error?null:(data||[]);
  })());
  if(districtOversight()&&['dashboard','reports'].includes(state.view))tasks.push((async()=>{
   const {data,error}=await db.rpc('i_track_on_time_schools',{p_days:30});
   state.onTimeSchools=error?null:(data||[]);
  })());
  if(['dashboard','announcements','templates','monitoring','verification','reports','school-files'].includes(state.view)){
   tasks.push((async()=>{
    const columns='id,announcement_code,title,description,status,deadline_at,original_deadline_at,created_at,cancelled_at,cancellation_reason';
    let result=await db.from('announcements').select(columns+',archived_at,archive_kind').order('created_at',{ascending:false});
    // Before database change v93 the archive columns do not exist yet.
    if(result.error&&(result.error.code==='42703'||/archived_at|archive_kind/.test(result.error.message||'')))
     result=await db.from('announcements').select(columns).order('created_at',{ascending:false});
    if(result.error)throw result.error;
    // Archived and deleted announcements leave every list; the Archive page shows them.
    state.announcements=(result.data||[]).filter(a=>!a.archived_at);if(!state.selectedId||!state.announcements.some(x=>x.id===state.selectedId))state.selectedId=state.announcements.find(x=>x.status!=='draft')?.id||'';})());
  }
  if(!isOic()&&['dashboard','documents','division','notifications'].includes(state.view)){
   tasks.push((async()=>{const {data,error}=await db.from('documents').select(DOC_COLUMNS).is('admin_removed_at',null).order('created_at',{ascending:false}).limit(200);if(error)throw error;state.docs=data||[];if(state.view==='documents')await Promise.all([loadDocumentAttachments(),loadRoutingHistory(),loadDocumentTypes(),loadSchoolSubmissionDocuments(),loadCompliances()]);
    else if(state.view==='dashboard')await loadRoutingHistory();
    await Promise.all([loadDocumentDivisionStatuses(),loadDocumentDistrictStatuses()]);})());
  }
  if(yesAdmin()&&['dashboard','approvals'].includes(state.view)){
   tasks.push((async()=>{const {data,error}=await db.from('profiles').select('id,display_name,school_id,requested_school_id,position_title,role,account_status,created_at').order('created_at',{ascending:false});if(error)throw error;state.profiles=data||[];})());
   if(state.view==='approvals')tasks.push((async()=>{
    const [accounts,waiting]=await Promise.all([
     db.rpc('i_track_admin_account_emails'),
     db.rpc('i_track_admin_registration_queue')
    ]);
    if(accounts.error)throw accounts.error;
    if(waiting.error)throw waiting.error;
    state.accountEmails=accounts.data||[];
    state.adminRegistrationQueue=waiting.data||[];
   })());
  }
  if(state.view==='document-control'&&isMain())tasks.push((async()=>{
   const {data,error}=await db.rpc('i_track_admin_documents',{p_scope:state.docAdminScope,p_search:state.docAdminSearch||null});
   if(error)throw error;
   state.docAdminData=data||{documents:[],total_matching:0};
  })());
  if(state.view==='district')tasks.push((async()=>{
     const [{data,error},others]=await Promise.all([db.rpc('i_track_district_list'),loadOtherEligible()]);
     if(error)throw error;state.districtData=data||{};state.otherEligible=others;
     const able=new Set((data?.eligible||[]).map(x=>x.id));
     const drafts=new Set((data?.items||[]).filter(x=>x.item_status==='in_transmittal').map(x=>x.id));
     state.districtPicked=new Set([...state.districtPicked].filter(id=>able.has(id)));
     state.districtSubmitPicked=new Set([...state.districtSubmitPicked].filter(id=>drafts.has(id)));
     if(!state.districtSchoolId)state.districtSchoolId=state.profile.school_id||state.schools.find(x=>x.is_active)?.id||'';
   })());
   if(state.view==='document-types'&&yesAdmin())tasks.push((async()=>{
     const {data,error}=await db.rpc('i_track_document_types_admin');
     if(error)throw error;state.adminDocumentTypes=data||{};
   })());
   if(state.view==='retrieval')tasks.push((async()=>{
    const {data,error}=await db.rpc('i_track_retrieval_board');
    if(error)throw error;
    state.retrievalData=data||{};
    const mySlipIds=new Set((data?.my_batch_items||[]).map(x=>x.item_id));
    state.retrievalSlipPicked=new Set([...state.retrievalSlipPicked].filter(id=>mySlipIds.has(id)));
    const validAvailable=new Set((data?.available||[]).map(x=>x.item_id));
    const validTurnover=new Set((data?.my_batch_items||[]).filter(x=>x.division_status==='retrieved_from_division').map(x=>x.item_id));
    const validDistrict=new Set((data?.district_queue||[]).map(x=>x.item_id));
    state.retrievalPicked=new Set([...state.retrievalPicked].filter(id=>validAvailable.has(id)));
    state.retrievalTurnoverPicked=new Set([...state.retrievalTurnoverPicked].filter(id=>validTurnover.has(id)));
    state.retrievalDistrictPicked=new Set([...state.retrievalDistrictPicked].filter(id=>validDistrict.has(id)));
   })());
   if(state.view==='division')tasks.push((async()=>{const [{data,error},others]=await Promise.all([db.rpc('i_track_division_list'),loadOtherEligible()]);if(error)throw error;state.otherEligible=others;state.divisionData=data||{transmittals:[],items:[],eligible:[],people:[]};const deepLink=new URLSearchParams(location.search).get('transmittal');if(deepLink&&state.divisionData.transmittals.some(t=>t.id===deepLink))state.divisionSelected=deepLink;const retrieval=await db.rpc('i_track_division_retrievable');if(retrieval.error)throw retrieval.error;state.divisionRetrievable=retrieval.data||[];})());
  if(!isOic()&&['dashboard','documents','notifications'].includes(state.view))tasks.push((async()=>{
   const noticeLimit=state.view==='notifications'?state.notificationLimit:3;
   const [routing,division]=await Promise.all([
    db.from('document_notifications').select('id,document_id,message,created_at,read_at').order('created_at',{ascending:false}).limit(noticeLimit),
    db.from('document_division_notifications').select('id,document_id,message,created_at,read_at').order('created_at',{ascending:false}).limit(noticeLimit)
   ]);
   if(routing.error||division.error){
    if(state.view==='notifications')throw routing.error||division.error;
    console.error('Some document notifications unavailable',routing.error||division.error);
   }
   state.documentNotices=[
    ...(routing.data||[]).map(n=>({...n,source:'routing'})),
    ...(division.data||[]).map(n=>({...n,source:'division'}))
   ].sort((a,b)=>new Date(b.created_at)-new Date(a.created_at));
   if(state.view==='notifications'&&((routing.data||[]).length===noticeLimit||(division.data||[]).length===noticeLimit))state.notificationHasMore=true;
  })());
  if(!isOic()&&['dashboard','division','notifications'].includes(state.view))tasks.push((async()=>{
   const noticeLimit=state.view==='notifications'?state.notificationLimit:3;
   const {data,error}=await db.from('division_notifications')
    .select('id,transmittal_id,item_id,message,created_at').order('created_at',{ascending:false}).limit(noticeLimit);
   if(error){
    if(state.view==='notifications')throw error;
    console.error('Division notifications unavailable',error);
    return;
   }
   state.divisionNotices=data||[];
   if(state.view==='notifications'&&state.divisionNotices.length===noticeLimit)state.notificationHasMore=true;
  })());
  if(state.view==='settings'&&!yesAdmin())tasks.push((async()=>{
   const [privateResult,requestsResult,feedbackResult]=await Promise.all([
    db.from('user_private_details').select('employee_id,birthdate,plantilla_item,messenger_url,prc_id,bachelors_degree').eq('user_id',state.session.user.id).maybeSingle(),
    db.from('profile_change_requests').select('id,requested_name,requested_position,requested_school_id,status,submitted_at,reviewer_note').order('submitted_at',{ascending:false}).limit(5),
    db.from('user_feedback').select('id,category,subject,status,submitted_at,admin_response').eq('submitted_by',state.session.user.id).order('submitted_at',{ascending:false}).limit(5)
   ]);
   if(privateResult.error)throw privateResult.error;
   if(requestsResult.error)throw requestsResult.error;
   if(feedbackResult.error)throw feedbackResult.error;
   state.userFeedback=feedbackResult.data||[];
   state.privateDetails=privateResult.data||{};
   state.profileRequests=requestsResult.data||[];
  })());
  if(state.view==='feedback'&&!yesAdmin())tasks.push((async()=>{
    const {data,error}=await db.from('user_feedback')
     .select('id,category,subject,status,submitted_at,admin_response')
     .eq('submitted_by',state.session.user.id).order('submitted_at',{ascending:false}).limit(50);
    if(error)throw error;state.userFeedback=data||[];
  })());
  if(state.view==='feedback-admin'&&yesAdmin())tasks.push((async()=>{
    const [messages,people,adminEntries]=await Promise.all([
     db.from('user_feedback').select('id,submitted_by,category,subject,message,status,submitted_at,admin_response,reviewed_at')
      .order('submitted_at',{ascending:false}).limit(500),
     db.from('profiles').select('id,display_name,school_id,position_title,role,account_status'),
     db.from('i_track_admin_feedback_entries').select('id,referenced_user_id,entered_by,category,subject,message,status,admin_response,created_at')
      .order('created_at',{ascending:false}).limit(200)
    ]);
    if(messages.error||people.error||adminEntries.error)throw messages.error||people.error||adminEntries.error;
    state.feedbackInbox=messages.data||[];
    state.feedbackAuthors=people.data||[];
    state.adminFeedbackEntries=adminEntries.data||[];
  })());
  if(state.view==='announcements'&&!yesAdmin()&&!isOic()){
   tasks.push((async()=>{
    const a=await db.from('announcement_assignments').select('id,announcement_id,school_id,assigned_user_id,obligation_status').eq('obligation_status','required');
    if(a.error)throw a.error;
    state.schoolAssignments=(a.data||[]).filter(x=>x.school_id===state.profile.school_id||x.assigned_user_id===state.profile.id);
    if(!state.schoolAssignments.length){state.schoolSubmissions=[];return;}
    const s=await db.from('submissions').select('assignment_id,first_received_at,storage_status')
     .in('assignment_id',state.schoolAssignments.map(x=>x.id)).in('storage_status',['uploaded','archived']);
    if(s.error)throw s.error;
    state.schoolSubmissions=s.data||[];
   })());
  }
  if(state.view==='dashboard'){
   if(isOic()||yesAdmin())tasks.push((async()=>{const {data,error}=await db.rpc('i_track_district_report');if(error)throw error;state.districtReport=data||[];})());
   if(yesAdmin())tasks.push((async()=>{const {data,error}=await db.rpc('i_track_registration_counts');if(!error)state.counts=Array.isArray(data)?data[0]:data;})());
   else tasks.push((async()=>{
     const {data:assignments,error:aError}=await db.from('announcement_assignments')
       .select('id,announcement_id,school_id,assigned_user_id,obligation_status')
       .eq('obligation_status','required');
     if(aError)throw aError;
     state.schoolAssignments=(assignments||[]).filter(a=>a.school_id===state.profile.school_id||a.assigned_user_id===state.profile.id);
     if(!state.schoolAssignments.length){state.schoolSubmissions=[];return;}
     const {data:submissions,error:sError}=await db.from('submissions')
       .select('assignment_id,first_received_at,version_number,storage_status')
       .in('assignment_id',state.schoolAssignments.map(a=>a.id))
       .in('storage_status',['uploaded','archived']);
     if(sError)throw sError;
     state.schoolSubmissions=submissions||[];
   })());
  }
  if(state.view==='reports'&&districtOversight())tasks.push((async()=>{
   const [report,uploads]=await Promise.all([
    db.rpc('i_track_district_report'),
    oversightUploadList(null)
   ]);
   if(report.error)throw report.error;
   if(uploads.error)throw uploads.error;
   state.districtReport=report.data||[];
   state.oversightUploads=uploads.data||[];
  })());
  await Promise.all(tasks);
  if(state.view==='monitoring')await loadMonitor();
  if(state.view==='verification'&&(yesAdmin()||state.approverAssignments.some(x=>x.user_id===state.session.user.id)))await loadVerification();
  if(state.view==='school-files'&&yesAdmin())await loadSchoolFiles();
  if(state.view==='documents'||(yesAdmin()&&['announcements','verification'].includes(state.view)))await loadRecipients();
  await loadActionInbox();
  show();
 }catch(e){err(e);show();}
}
async function loadDocumentDistrictStatuses(){
 const {data,error}=await db.rpc('i_track_document_district_summary');
 if(error)throw error;state.documentDistrictStatuses=data||[];
}
function districtStatusForDocument(id){
 return (state.documentDistrictStatuses||[]).find(x=>x.document_id===id)||null;
}
function districtStageLabel(s){
 return {in_transmittal:'In District Transmittal',submitted_for_return:'Submitted to District · For Return',
  ready_for_owner:'Returned from District · Ready for Owner',filed_at_district:'Completed · Filed at District',
  received_by_owner:'Completed · Returned to Owner'}[s]||label(s);
}
async function loadDocumentDivisionStatuses(){
 const {data,error}=await db.rpc('i_track_document_division_summary');
 if(error)throw error;state.documentDivisionStatuses=data||[];
}
function divisionStatusForDocument(id){
 return (state.documentDivisionStatuses||[]).find(x=>x.document_id===id)||null;
}
function divisionStageLabel(s){
 return {in_transmittal:'In Transmittal to Division',submitted_to_division:'Submitted to Division',
 retrieved_from_division:'Retrieved from Division · With Retriever',forwarded_to_district:'Forwarded to District · Awaiting Acknowledgment',
 received_at_district:'At District · Awaiting Owner Receipt',received_by_sender:'Completed · Received by Owner',
 lost:'Lost',not_for_return:'Not for Return'}[s]||label(s);
}
async function loadCompliances(){
 const {data,error}=await db.rpc('i_track_compliance_list',{p_announcement:null});
 if(error)throw error;state.compliances=data||[];
}
async function loadSchoolSubmissionDocuments(){
 const {data,error}=await db.rpc('i_track_my_school_submission_documents');
 if(error)throw error;
 state.schoolSubmissionDocs=data||[];
}
async function loadDocumentAttachments(){
 // The user's Supabase JWT and attachment RLS limit results to authorized documents.
 // Never request or expose Drive file IDs in the browser.
 const ids=state.docs.map(d=>d.id).filter(Boolean);
 state.docAttachments=[];
 state.docAttachmentError='';
 if(!ids.length)return;
 const records=[];
 for(let i=0;i<ids.length;i+=40){
  const {data,error}=await db.from('document_attachments')
   .select('id,document_id,original_filename,content_type,file_size_bytes,uploaded_at,copy_type')
   .in('document_id',ids.slice(i,i+40))
   .order('uploaded_at',{ascending:false})
   .limit(500);
  if(error){
   state.docAttachmentError='Could not load attachments. Try reopening Documents.';
   console.error('Document attachment list failed',error);
   return;
  }
  records.push(...(data||[]));
 }
 state.docAttachments=records.sort((a,b)=>new Date(b.uploaded_at)-new Date(a.uploaded_at));
}
function attachmentListHtml(documentId){
 if(state.docAttachmentError)return '<p class="doc-att-empty">'+esc(state.docAttachmentError)+'</p>';
 const files=state.docAttachments.filter(x=>x.document_id===documentId);
 if(!files.length)return '<span class="doc-att-empty">No file attached yet</span>';
 return '<div class="doc-att-list">'+files.map(f=>{
  const filename=String(f.original_filename||'Attachment');
  const previewable=['application/pdf','image/jpeg','image/png','image/webp'].includes(f.content_type);
  const data=' data-kind="document" data-id="'+esc(f.id)+'" data-name="'+esc(filename)+'"';
  return '<div class="doc-att-row"><span class="doc-att-icon" aria-hidden="true">'+ico('fileText')+'</span>'+
   '<span class="doc-att-name" title="'+esc(filename)+'">'+esc(filename)+(window.ITRACK_UPLOAD?.copyTag?.(f.copy_type)||'')+'</span>'+
   '<span class="doc-att-actions">'+(previewable?
   '<button type="button" class="btn tiny alt iu-file-action"'+data+' data-mode="view" aria-label="View '+esc(filename)+'">View</button>':'')+
   '<button type="button" class="btn tiny alt iu-file-action"'+data+' data-mode="download" aria-label="Download '+esc(filename)+'">Download</button>'+
   '</span></div>';
 }).join('')+'</div>';
}
window.addEventListener('itrack:school-submitted',async event=>{
 if(!active()||state.view!=='monitoring'||state.selectedId!==event.detail?.announcementId)return;
 try{
  await loadMonitor();
  const school=state.schools.find(x=>x.id===event.detail?.schoolId);
  const status=state.monitor.find(x=>x.school_name===school?.name)?.submission_status;
  if(!status)return;
  if(state.monitorSchool?.schoolId===event.detail.schoolId){
   state.monitorSchool.status=status;
   const badge=document.getElementById('monitor-school-current-status');
   if(badge)badge.innerHTML=pTag(status);
  }
  if(state.monitorSchool?.schoolId===event.detail.schoolId&&!isOic()&&!yesAdmin()){
   const {data,error}=await db.rpc('i_track_my_school_submission_documents');
   if(!error){
    state.monitorSchoolFiles=(data||[]).filter(f=>
      f.school_id===event.detail.schoolId&&f.announcement_id===event.detail.announcementId);
    const host=document.getElementById('monitor-visible-school-uploads');
    if(host)host.innerHTML=monitorSchoolVisibleFilesHtml();
   }
  }
  const row=document.querySelector('.status-school-row[data-school-id="'+event.detail.schoolId+'"]');
  const tag=row?.querySelector('.tag');
  if(tag)tag.outerHTML=pTag(status);
 }catch(error){console.warn('School status refresh pending',error);}
});
window.addEventListener('itrack:document-uploaded',async event=>{
 const id=event.detail?.documentId;
 if(!active()||state.view!=='documents'||!state.docs.some(x=>x.id===id))return;
 try{
  await loadDocumentAttachments();
  if(state.view!=='documents')return;
  $.querySelectorAll('[data-doc-files]').forEach(el=>{
   const docId=el.getAttribute('data-doc-files');
   if(state.docs.some(d=>d.id===docId))el.innerHTML=attachmentListHtml(docId);
  });
 }catch(error){console.error('Could not refresh document attachments',error);}
});
async function loadDocumentTypes(){
 const [catalog,suggestions]=await Promise.all([
  db.from('document_types').select('name').eq('is_active',true).order('name'),
  db.from('document_type_requests').select('id,requested_name,status,submitted_at').eq('suggested_by',state.session.user.id).order('submitted_at',{ascending:false}).limit(8)
 ]);
 if(catalog.error)throw catalog.error;
 if(suggestions.error)throw suggestions.error;
 state.docTypes=catalog.data||[];
 state.docTypeRequests=suggestions.data||[];
}
async function loadRecipients(){const {data,error}=await db.rpc('i_track_recipient_directory');if(error)throw error;state.recipients=data||[];}
async function openAnnouncementEditor(id){
 if(!yesAdmin()||!active())throw Error('District administrator required');
 const ann=state.announcements.find(x=>x.id===id);
 if(!ann)throw Error('Announcement not found');
 if(ann.status==='cancelled')throw Error('Cancelled announcements are retained as read-only records');
 await loadRecipients();
 const {data,error}=await db.rpc('i_track_announcement_editor_data',{p_announcement:id});
 if(error)throw error;
 if(!data||data.announcement_id!==id)throw Error('Unable to load announcement schools');
 state.announcementEditId=id;
 state.announcementEditorData=data;
 state.modal='edit-announcement';
 show();
}
// Upload list for administrators and the OIC-PSDS. The v92 list adds file ids
// (for View / Download); until it is installed, the older list is used.
async function oversightUploadList(announcementId){
 const args={p_announcement_id:announcementId};
 const result=await db.rpc('i_track_oversight_announcement_files',args);
 if(result.error&&(result.error.code==='PGRST202'||/could not find the function|does not exist/i.test(result.error.message||'')))
  return db.rpc('i_track_oversight_announcement_uploads',args);
 return result;
}
async function loadMonitor(){
 if(!state.selectedId){state.monitor=[];state.oversightUploads=[];return;}
 const selected=state.selectedId;
 const [monitor,uploads,reminders]=await Promise.all([
  db.rpc('i_track_monitor',{p_announcement_id:selected}),
  districtOversight()?oversightUploadList(selected):Promise.resolve({data:[],error:null}),
  districtOversight()?db.rpc('i_track_last_reminders',{p_announcement:selected}):Promise.resolve({data:[],error:null})
 ]);
 state.lastReminders=new Map((reminders.error?[]:reminders.data||[]).map(r=>[r.school_id,r.sent_at]));
 if(monitor.error)throw monitor.error;
 if(uploads.error)throw uploads.error;
 if(state.selectedId!==selected)return;
 state.monitor=monitor.data||[];
 state.oversightUploads=uploads.data||[];
}
async function loadVerification(){
 if(!active()||(!yesAdmin()&&!state.approverAssignments.some(x=>x.user_id===state.session.user.id)))throw new Error('Assigned approver or administrator access required.');
 // District administrators need an all-announcement inbox rather than
 // depending on the one selected announcement.
 if(yesAdmin()){
  const {data,error}=await db.rpc('i_track_compliance_list',{p_announcement:null});
  if(error)throw error;
  state.reviewAllCompliances=Array.isArray(data)?data:[];
 }else state.reviewAllCompliances=[];
 const announcements=state.announcements.filter(a=>['open','closed'].includes(a.status)&&
  (yesAdmin()||state.approverAssignments.some(x=>x.announcement_id===a.id&&x.user_id===state.session.user.id)));
 if(!state.reviewSelectedId||!announcements.some(a=>a.id===state.reviewSelectedId))
  state.reviewSelectedId=announcements[0]?.id||'';
 const requestedId=state.reviewSelectedId;
 if(!requestedId){
  state.reviewRows=[];state.reviewVersions=[];state.reviewRequired=0;
  return;
 }
 if(!yesAdmin()){
  state.reviewRows=[];state.reviewVersions=[];state.reviewRequired=0;
  const {data,error}=await db.rpc('i_track_compliance_list',{p_announcement:requestedId});
  if(error)throw error;state.reviewCompliances=data||[];return;
 }
 const {data:assignments,error:assignmentError}=await db.from('announcement_assignments')
  .select('id,school_id,assigned_user_id').eq('announcement_id',requestedId).eq('obligation_status','required');
 if(assignmentError)throw assignmentError;
 if(state.reviewSelectedId!==requestedId)return;
 const required=(assignments||[]).length;
 const versions=[];
 if(required){
  const ids=assignments.map(a=>a.id);
  for(let i=0;i<ids.length;i+=40){
   // Pagination is important: old versions must not silently disappear when
   // there are hundreds of records across the district.
   for(let offset=0;;offset+=500){
    const {data,error}=await db.from('submissions')
     .select('id,assignment_id,original_filename,content_type,file_size_bytes,first_received_at,version_number,verification_status,verified_at,storage_status,copy_type,batch_id')
     .in('assignment_id',ids.slice(i,i+40))
     .in('storage_status',['uploaded','archived'])
     .order('version_number',{ascending:false})
     .order('first_received_at',{ascending:false})
     .order('id',{ascending:false})
     .range(offset,offset+499);
    if(error)throw error;
    versions.push(...(data||[]));
    if(!data||data.length<500)break;
    if(offset>=9500)throw new Error('Submission history exceeds the current display limit. Contact district support.');
   }
  }
 }
 if(state.reviewSelectedId!==requestedId)return;
 const assigned=new Map((assignments||[]).map(a=>[a.id,a]));
 const byAssignment=new Map();
 for(const file of versions){
  if(!byAssignment.has(file.assignment_id))byAssignment.set(file.assignment_id,[]);
  byAssignment.get(file.assignment_id).push(file);
 }
 const rows=[];
 for(const [assignmentId,files] of byAssignment){
  files.sort((a,b)=>Number(b.version_number)-Number(a.version_number)||
   new Date(b.first_received_at)-new Date(a.first_received_at));
  const current=files[0];
  const latestVerified=files.find(f=>f.verification_status==='verified')||null;
  const assignment=assigned.get(assignmentId);
  const schoolName=state.schools.find(sc=>sc.id===assignment?.school_id)?.name||'Individual assignment';
  rows.push({...current,school_name:schoolName,latestVerified,versions:files});
 }
 state.reviewRequired=required;
 state.reviewVersions=versions;
 state.reviewRows=rows.sort((a,b)=>a.school_name.localeCompare(b.school_name));
 const c=await db.rpc('i_track_compliance_list',{p_announcement:requestedId});if(c.error)throw c.error;
 state.reviewCompliances=c.data||[];
}
function reviewFileActions(file,compact=false){
 const filename=String(file.original_filename||'Document');
 if(file.storage_status==='archived')
  return '<span class="small muted">Archived to SSD — online file unavailable</span>';
 const previewable=['application/pdf','image/jpeg','image/png','image/webp'].includes(file.content_type);
 const attrs=' data-kind="announcement" data-id="'+esc(file.id)+'" data-name="'+esc(filename)+'"';
 return '<span class="verify-file-actions'+(compact?' is-compact':'')+'">'+
  (previewable?'<button type="button" class="btn tiny alt iu-file-action" data-mode="view"'+attrs+'>View</button>':'')+
  '<button type="button" class="btn tiny alt iu-file-action" data-mode="download"'+attrs+'>Download</button></span>';
}

async function loadSchoolFiles(){
 if(!yesAdmin()||!active())throw new Error('District administrator access required.');
 // School and assignment identifiers only. Never fetch or expose private Drive IDs.
 // Include historical assignments so completed uploads remain visible even if an
 // administrator later removes an announcement requirement.
 const assignments=[];
 for(let offset=0;;offset+=500){
  const {data,error}=await db.from('announcement_assignments')
   .select('id,announcement_id,school_id')
   .order('id',{ascending:true}).range(offset,offset+499);
  if(error)throw error;
  assignments.push(...(data||[]));
  if(!data||data.length<500)break;
  if(offset>=999500)throw new Error('District assignment listing is too large to load.');
 }
 const byAssignment=new Map(assignments.map(a=>[a.id,a]));
 const schoolNames=new Map(state.schools.map(s=>[s.id,s.name]));
 const announcements=new Map(state.announcements.map(a=>[a.id,a]));
 const files=[];
 for(let i=0;i<assignments.length;i+=35){
  const ids=assignments.slice(i,i+35).map(a=>a.id);
  for(let offset=0;;offset+=250){
   const {data,error}=await db.from('submissions')
    .select('id,assignment_id,original_filename,content_type,file_size_bytes,first_received_at,stored_at,version_number,verification_status,verified_at,storage_status,copy_type,batch_id')
    .in('assignment_id',ids).in('storage_status',['uploaded','archived'])
    .order('first_received_at',{ascending:false}).order('id',{ascending:false})
    .range(offset,offset+249);
   if(error)throw error;
   for(const file of data||[]){
    const assignment=byAssignment.get(file.assignment_id);
    if(!assignment)continue;
    const announcement=announcements.get(assignment.announcement_id);
    files.push({...file,
      school_id:assignment.school_id,
      school_name:schoolNames.get(assignment.school_id)||'District / Individual',
      announcement_id:assignment.announcement_id,
      announcement_name:announcementName(announcement),
      deadline_at:announcement?.deadline_at||null
    });
   }
   if(!data||data.length<250)break;
   if(offset>=999750)throw new Error('District upload listing is too large to load.');
  }
 }
 // Version numbers belong to each assignment; another school's V1 is not a
 // revision of this school's V1. Never suppress older versions from the data.
 const latestVersion=new Map();
 for(const f of files){
  const current=latestVersion.get(f.assignment_id);
  if(!current||Number(f.version_number)>Number(current.version_number)||
     Number(f.version_number)===Number(current.version_number)&&
     new Date(f.first_received_at)>new Date(current.first_received_at))
   latestVersion.set(f.assignment_id,f);
 }
 for(const f of files)f.is_latest=Number(latestVersion.get(f.assignment_id)?.version_number)===Number(f.version_number);
 state.schoolFiles=files.sort((a,b)=>new Date(b.first_received_at)-new Date(a.first_received_at)
  ||String(b.id).localeCompare(String(a.id)));
}
function schoolAttachmentsPage(){
 if(!yesAdmin()||!active())return '<div class="notice danger">District administrator access required.</div>';
 const all=state.schoolFiles||[];
 const activeSchools=new Set(all.map(f=>f.school_id).filter(Boolean));
 const activeAnnouncements=new Set(all.map(f=>f.announcement_id).filter(Boolean));
 const schoolOptions=state.schools.slice().sort((a,b)=>a.name.localeCompare(b.name))
  .map(s=>'<option value="'+esc(s.id)+'"'+(state.schoolFilesSchool===s.id?' selected':'')+'>'+
   esc(s.name)+(activeSchools.has(s.id)?' · uploaded':' · no uploads')+'</option>').join('');
 const announcementOptions=state.announcements.slice()
  .sort((a,b)=>new Date(b.created_at||0)-new Date(a.created_at||0))
  .map(a=>'<option value="'+esc(a.id)+'"'+(state.schoolFilesAnnouncement===a.id?' selected':'')+'>'+
   esc(announcementName(a))+(activeAnnouncements.has(a.id)?'':' · no uploads')+'</option>').join('');
 const selected=all.filter(f=>
  (!state.schoolFilesSchool||f.school_id===state.schoolFilesSchool)&&
  (!state.schoolFilesAnnouncement||f.announcement_id===state.schoolFilesAnnouncement)&&
  (state.schoolFilesVersions!=='latest'||f.is_latest));
 const rows=selected.map(f=>{
  const verify=['verified','pending','rejected'].includes(f.verification_status)?f.verification_status:'pending';
  return '<tr>'+
   '<td><strong>'+esc(f.school_name)+'</strong></td>'+
   '<td><span class="small">'+esc(f.announcement_name)+'</span></td>'+
   '<td class="school-files-name"><strong>'+esc(f.original_filename||'Unnamed attachment')+'</strong>'+(window.ITRACK_UPLOAD?.copyTag?.(f.copy_type)||'')+
    '<div class="small muted">Version '+esc(f.version_number)+(f.is_latest?' · Latest':' · Previous')+
    ' · '+esc((Number(f.file_size_bytes||0)/1024).toFixed(1))+' KB</div></td>'+
   '<td><div class="school-files-date">'+esc(date(f.first_received_at))+'</div>'+
    '<div class="small muted">Saved '+esc(date(f.stored_at))+'</div></td>'+
   '<td><span class="verify-status verify-status-'+verify+'">'+esc(label(verify))+'</span>'+
    (f.storage_status==='archived'?'<div class="small muted">Archived</div>':'')+'</td>'+
   '<td class="school-files-actions">'+reviewFileActions(f,true)+'</td></tr>';
 });
 const noFiles=state.schoolFilesSchool||state.schoolFilesAnnouncement?
  'No attachments match these filters. Schools with no submissions remain listed in the school selector.':
  'No schools have uploaded attachments yet.';
 return '<div class="sectionhead"><div><div class="eyebrow">District administrator · secure records</div>'+
  '<h1>School Attachments</h1><p class="sub">Browse all submitted files from every school and announcement, including previous versions. File access is checked and recorded.</p></div>'+
  '</div>'+
  '<div class="school-files-metrics">'+
   '<div><strong>'+state.schools.length+'</strong><span>Schools in district</span></div>'+
   '<div><strong>'+activeSchools.size+'</strong><span>Schools with uploads</span></div>'+
   '<div><strong>'+all.length+'</strong><span>Attachments / versions</span></div>'+
   '<div><strong>'+selected.length+'</strong><span>Matching filters</span></div></div>'+
  '<section class="panel school-files-panel"><h3>Filter School Attachments</h3>'+
   '<div class="school-files-filters">'+
    '<div class="field"><label for="school-files-filter-school">School</label><select id="school-files-filter-school"><option value="">All schools</option>'+
     schoolOptions+'</select></div>'+
    '<div class="field"><label for="school-files-filter-ann">Announcement</label><select id="school-files-filter-ann"><option value="">All announcements</option>'+
     announcementOptions+'</select></div>'+
    '<div class="field"><label for="school-files-filter-versions">Files to show</label><select id="school-files-filter-versions">'+
     '<option value="all"'+(state.schoolFilesVersions!=='latest'?' selected':'')+'>All uploaded versions</option>'+
     '<option value="latest"'+(state.schoolFilesVersions==='latest'?' selected':'')+'>Latest versions only</option>'+
    '</select></div></div>'+
   '<p class="note">A school with no uploads has no attachment to open. View and Download require an active district administrator session. Archived SSD files have metadata only.</p>'+
   (rows.length?table(['School','Announcement','Attachment','Received (PHT)','Verification','Secure file'],rows):
    '<div class="empty">'+esc(noFiles)+'</div>')+
  '</section>';
}

function verificationPage(){
 if(!yesAdmin()&&!state.approverAssignments.some(x=>x.user_id===state.session.user.id))return '<div class="notice danger">Assigned approver or district administrator access required.</div>';
 const notices=state.announcements.filter(a=>['open','closed'].includes(a.status)&&(yesAdmin()||state.approverAssignments.some(x=>x.announcement_id===a.id&&x.user_id===state.session.user.id)));
 const options=notices.map(a=>'<option value="'+esc(a.id)+'"'+(a.id===state.reviewSelectedId?' selected':'')+'>'+esc(announcementName(a))+'</option>').join('');
 const uploadedSchools=state.reviewRows.length;
 const complianceRows=(state.reviewCompliances||[]).map(c=>'<tr><td>'+esc(c.school_name)+'<div class="small muted">'+esc(c.number)+'</div></td><td>'+esc(c.has_attachment?'With attachment':'No attachment')+(c.current_submission_id?'<div class="verify-file-actions"><button type="button" class="btn tiny alt iu-file-action" data-mode="view" data-kind="announcement" data-id="'+esc(c.current_submission_id)+'" data-name="Submission attachment">View</button> <button type="button" class="btn tiny alt iu-file-action" data-mode="download" data-kind="announcement" data-id="'+esc(c.current_submission_id)+'" data-name="Submission attachment">Download</button></div>':'')+'</td><td>'+pTag(c.status)+'</td><td>'+(c.status==='pending_verification'?'<button class="btn tiny" data-a="compliance-verify" data-id="'+esc(c.id)+'">Approve</button> <button class="btn tiny alt" data-a="compliance-return" data-id="'+esc(c.id)+'">Return</button>':'<span class="small muted">'+esc(date(c.verified_at||c.submitted_at))+'</span>')+'</td></tr>');
 const globalRecords=yesAdmin()?(state.reviewAllCompliances||[]).slice().sort((a,b)=>
  new Date(b.submitted_at||0)-new Date(a.submitted_at||0)):[];
 const globalPending=globalRecords.filter(c=>c.status==='pending_verification');
 const globalVerified=globalRecords.filter(c=>c.status==='verified');
 const globalPendingRows=globalPending.map(c=>{
  const ann=state.announcements.find(a=>a.id===c.announcement_id);
  const annName=ann?announcementName(ann):c.announcement_title||'Announcement';
  return '<div class="verify-global-entry"><div class="verify-global-main"><strong>'+esc(c.school_name)+'</strong>'+
   '<p class="verify-global-announcement">'+esc(annName)+'</p>'+
   '<div class="small muted">Submission '+esc(c.number)+' · '+esc(date(c.submitted_at))+
   ' · '+(c.has_attachment?'File uploaded':'No attachment')+'</div>'+
   (ann?.announcement_code==='ANN-2026-001'&&c.has_attachment?'<div class="verify-assignment-warning">Check assignment: submitted under the SYSTEM TEST announcement.</div>':'')+
   '</div><div class="verify-global-actions"><span class="verify-status verify-status-pending">Awaiting review</span>'+
   '<button type="button" class="btn tiny" data-a="review-pending" data-id="'+esc(c.id)+'">Review</button></div></div>';
 }).join('');
 const allRecordRows=globalRecords.map(c=>{
  const ann=state.announcements.find(a=>a.id===c.announcement_id);
  return '<tr><td><strong>'+esc(c.school_name)+'</strong><div class="small muted">'+esc(c.number)+'</div></td>'+
   '<td>'+esc(ann?announcementName(ann):c.announcement_title||'Announcement')+'</td>'+
   '<td>'+pTag(c.status)+'</td><td>'+esc(date(c.submitted_at))+'</td>'+
   '<td><button type="button" class="btn tiny alt" data-a="review-pending" data-id="'+esc(c.id)+'">Open</button></td></tr>';
 });
 const allAnnouncementOverview='<section class="panel verification-global-panel">'+
  '<div class="sectionhead"><div><h3>Pending Submission Approvals — All Announcements</h3>'+
  '<p class="note">Every announcement is included here. Account Approvals is only for personnel accounts.</p></div>'+
  '<div class="verify-global-tally"><strong>'+esc(globalPending.length)+'</strong><span>Awaiting verification</span></div></div>'+
  '<div class="verify-global-summary">'+esc(globalVerified.length)+' verified · '+esc(globalRecords.length)+' recorded school responses</div>'+
  (globalPendingRows||'<p class="note">No school submissions are waiting for approval across the available announcements.</p>')+
  '<details class="verify-global-history"><summary>Show all recorded responses ('+esc(globalRecords.length)+')</summary>'+
  (allRecordRows.length?table(['School / Submission ID','Announcement','Status','Submitted','Open'],allRecordRows):
  '<p class="note">No school compliance responses have been recorded.</p>')+
  '</details></section>';
 const awaitingNow=state.reviewRows.filter(s=>s.verification_status==='pending').length;
 const oldPending=state.reviewRows.reduce((count,s)=>count+s.versions.filter(f=>Number(f.version_number)<Number(s.version_number)&&f.verification_status==='pending').length,0);
 const currentVerified=state.reviewRows.filter(s=>s.verification_status==='verified').length;
 const rows=state.reviewRows.map(s=>{
  const name=String(s.original_filename||'Uploaded document');
  const together=s.versions.filter(f=>Number(f.version_number)===Number(s.version_number)).length;
  const currentStatus=['pending','verified','rejected'].includes(s.verification_status)?s.verification_status:'pending';
  const approved=s.latestVerified;
  const approvedText=approved?
   '<div class="verify-approved"><span class="verify-status verify-status-verified">Verified V'+esc(approved.version_number)+'</span>'+
   '<span class="small muted">'+esc(approved.original_filename)+'</span>'+
   '<span class="small muted">Reviewed '+esc(date(approved.verified_at))+'</span></div>':
   '<span class="small muted">No verified version yet</span>';
  const decision=currentStatus==='pending'?
   '<div class="verify-action-buttons"><button class="btn tiny" type="button" data-a="verify-submission" data-id="'+esc(s.id)+'">Verify V'+esc(s.version_number)+'</button>'+
   '<button class="btn tiny danger" type="button" data-a="reject-submission" data-id="'+esc(s.id)+'">Reject</button></div>':
   '<span class="small muted">'+(currentStatus==='verified'?'Latest upload already verified':'Latest upload rejected')+'</span>';
  const history=s.versions.map((f,index)=>{
   const versionStatus=['pending','verified','rejected'].includes(f.verification_status)?f.verification_status:'pending';
   const superseded=Number(f.version_number)<Number(s.version_number);
   const flag=superseded?'Previous version': 'Latest upload';
   const statusLabel=superseded&&versionStatus==='pending'?'Pending (superseded)':label(versionStatus);
   return '<div class="verify-history-entry'+(superseded?' is-prior':' is-current')+'">'+
    '<div class="verify-history-top"><strong>V'+esc(f.version_number)+' · '+flag+'</strong>'+
    '<span class="verify-status verify-status-'+versionStatus+(superseded&&versionStatus==='pending'?' verify-status-superseded':'')+'">'+esc(statusLabel)+'</span></div>'+
    '<div class="verify-history-file">'+esc(f.original_filename)+(window.ITRACK_UPLOAD?.copyTag?.(f.copy_type)||'')+'</div>'+
    '<div class="small muted">Received '+esc(date(f.first_received_at))+
    (f.verified_at?' · Reviewed '+esc(date(f.verified_at)):'')+'</div>'+
    reviewFileActions(f,true)+'</div>';
  }).join('');
  const historyControl='<details class="verify-history"><summary>View version history ('+s.versions.length+')</summary>'+
   '<div class="verify-history-list">'+history+'</div></details>';
  return '<tr><td><strong>'+esc(s.school_name)+'</strong></td>'+
   '<td class="verify-file-cell"><span class="verify-current-label">Latest upload · V'+esc(s.version_number)+'</span>'+
   '<strong class="verify-file-name">'+esc(name)+(window.ITRACK_UPLOAD?.copyTag?.(s.copy_type)||'')+'</strong>'+
   (together>1?'<div class="small muted">'+together+' files were submitted together in this version. Open the version history to see them all; approving covers all of them.</div>':'')+
   '<div class="small muted">Received '+esc(date(s.first_received_at))+' · '+(Number(s.file_size_bytes||0)/1024).toFixed(1)+' KB</div>'+
   reviewFileActions(s)+'</td>'+
   '<td class="verify-approved-cell">'+approvedText+'</td>'+
   '<td><span class="verify-status verify-status-'+currentStatus+'">'+esc(label(currentStatus))+'</span></td>'+
   '<td class="verify-review-cell">'+decision+historyControl+'</td></tr>';
 });
 if(!yesAdmin())return '<div class="sectionhead"><div><div class="eyebrow">Assigned Approver</div><h1>Submission Verification</h1>'+
  '<p class="sub">Any one assigned approver may approve or return a pending school response. The other assigned approvers will see the outcome.</p></div>'+
  '<button class="btn alt" data-a="refresh-verification">'+ico('refresh')+'Refresh</button></div>'+
  '<section class="panel"><div class="field"><label>Announcement</label><select id="review-ann">'+options+'</select></div>'+
  '<p class="note">Only submissions for your assigned announcements are shown. Attachments are not required.</p>'+
  table(['School / Submission ID','Evidence','Status','Review'],complianceRows)+'</section>';
 return '<div class="sectionhead"><div><div class="eyebrow">District administrator</div>'+
  '<h1>Submission Verification</h1>'+
  '<p class="sub">See submissions from all announcements, then inspect and verify the correct requirement and school.</p></div>'+
  '<button class="btn alt" data-a="refresh-verification">'+ico('refresh')+'Refresh</button></div>'+
  allAnnouncementOverview+
  '<section class="panel"><div class="field"><label for="review-ann">Announcement to review</label>'+
  '<select id="review-ann">'+options+'</select></div><p class="note">Choose a requirement to inspect uploaded files and earlier versions. Pending approvals across all announcements are shown above.</p></section>'+
  '<section class="panel"><h3>School Compliance Verification — Selected Announcement</h3><p class="note">Verify school responses with or without uploaded files. Every response has a permanent ID.</p>'+table(['School / Submission ID','Evidence','Status','Action'],complianceRows)+'</section>'+ 
  '<section class="panel verify-panel" id="verification-selected-panel"><div class="verify-picker">'+
  '<div class="verify-summary"><strong>'+awaitingNow+'</strong><span>Latest uploads awaiting review for selected announcement</span>'+
  '<small>'+currentVerified+' current versions verified · '+uploadedSchools+' schools with uploads · '+state.reviewRequired+' required assignments</small></div></div>'+
  '<div class="notice">Verify or reject the latest submitted version only. Approval does not change the submission deadline or timeliness.</div>'+
  (oldPending?'<p class="verify-historical-note"><strong>'+oldPending+' earlier version'+(oldPending===1?' is':'s are')+' still marked Pending.</strong> '+
   'They are superseded and shown in Version History, not in the current review queue. No historical decisions have been changed.</p>':'')+
  (state.reviewSelectedId?table(['School','Latest submission','Latest verified','Current status','Review / History'],rows):
   '<div class="empty">No published announcements are available for verification.</div>')+
  (state.reviewSelectedId&&!rows.length?'<p class="note">No uploaded submissions for this announcement yet.</p>':'')+
  '</section>';
}
function show(){
 if(state.issue){$.innerHTML=`<div class="startup"><h2>Connection problem</h2><p>${esc(state.issue)}</p><button class="btn" data-a="retry">Retry</button></div>`;return;}
 if(state.recoveryReady){window.ITRACK_CONTEXT=null;authPage();return;}
 if(!state.session){window.ITRACK_CONTEXT=null;authPage();return;}
 if(!state.profile){$.innerHTML='<div class="startup">Preparing account…</div>';return;}
 if(!active()){window.ITRACK_CONTEXT=null;pendingPage();return;}
 if(state.maintenance.enabled&&!yesAdmin()){window.ITRACK_CONTEXT=null;$.innerHTML='<div class="startup maintenance-screen" style="max-width:580px;margin:12vh auto;padding:30px;text-align:center"><div class="maintenance-mark" aria-hidden="true">'+ico('wrench')+'</div><h2>SRII i-TRACK Maintenance</h2><p>'+esc(state.maintenance.message)+'</p><p class="note">Your account and saved documents remain unchanged.</p><button class="btn" data-a="maintenance-refresh">Check Again</button> <button class="btn alt" data-a="logout">Sign Out</button></div>';return;}
 appPage();
}

function queueClear(){
 state.queueTicket='';state.queueInfo=null;
 localStorage.removeItem('srii-registration-queue-ticket');
}
async function queueRead(){
 if(!state.queueTicket){state.authMode='register';show();return;}
 const {data,error}=await db.rpc('i_track_registration_queue_status',{p_ticket:state.queueTicket});
 if(error)throw error;
 const info=Array.isArray(data)?data[0]:data;
 if(!info){queueClear();state.authMode='register';show();throw Error('This queue ticket was not found. Please join again.');}
 state.queueInfo=info;
 state.authMode='queue';show();
}
function queueAccessLink(ticket=state.queueTicket){
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(ticket||'')))
  throw Error('No private queue access ticket is available.');
 const url=new URL(location.origin+location.pathname);
 url.hash='queue='+encodeURIComponent(ticket);
 return url.toString();
}
async function copyPrivateQueueLink(ticket){
 const url=queueAccessLink(ticket);
 try{
  if(!navigator.clipboard?.writeText)throw Error('Clipboard unavailable');
  await navigator.clipboard.writeText(url);
  pop('Private queue access link copied. Share only with the applicant.');
 }catch(e){
  prompt('Copy this PRIVATE queue link. Do not post it in a group chat.',url);
 }
}
function queueTimeText(x){
 if(!x)return '—';
 const remaining=Math.max(0,new Date(x).getTime()-Date.now());
 if(!remaining)return 'Now — tap Check Queue to refresh';
 const mins=Math.ceil(remaining/60000);
 return mins>=60?Math.floor(mins/60)+' hr '+(mins%60)+' min remaining':mins+' min remaining';
}
function queueCard(){
 const q=state.queueInfo;
 if(!q)return '<div class="notice">Loading the private queue ticket… <button type="button" class="btn tiny alt" data-a="queue-check">Check Queue</button></div>';
 const status=q.queue_status;
 const upcoming=status==='waiting';
 const ready=status==='ready';
 const claimed=status==='claimed';
 const completed=status==='registered';
 const expired=['expired','cancelled','failed'].includes(status);
 return '<div class="registration-queue-panel">'+
  '<div class="registration-queue-head"><span class="registration-queue-eyebrow">PRIVATE REGISTRATION TICKET</span>'+
   '<span class="registration-queue-number">#'+esc(q.queue_number)+'</span></div>'+
  '<p class="registration-queue-person"><strong>'+esc(q.full_name)+'</strong><span>'+esc(q.email)+'</span></p>'+
  '<div class="registration-queue-status '+(ready||claimed?'is-ready':'')+'">'+
   (ready?'It is your turn to register.':claimed?'Registration window open. Enter a password now.':
    completed?'Account created — check your confirmation email.':
    expired?'This queue window is no longer active. You may join again.':
    'Waiting for your registration window.')+'</div>'+
  (upcoming||ready||claimed?
   '<div class="registration-queue-times"><div><small>Current position</small><strong>'+
    (upcoming?esc(q.queue_position):'Your turn')+'</strong></div>'+
    '<div><small>Estimated registration time (PHT)</small><strong>'+
      esc(date(q.ready_at))+'</strong></div>'+
    '<div><small>Window closes (PHT)</small><strong>'+esc(date(q.expires_at))+'</strong></div></div>'+
   '<p class="registration-queue-countdown" data-queue-countdown role="status" aria-live="polite">'+esc(queueTimeText(q.ready_at))+'</p>':
   '')+
  '<p class="note">This ticket reserves a place in the registration waiting list, not an account or a confirmation email. Email sending still depends on Supabase availability. District approval happens after successful registration and verification.</p>'+
  '<div class="registration-queue-actions">'+
   ((ready||claimed)?'<button type="button" class="btn" data-a="queue-claim">Continue Registration</button>':'')+
   ((upcoming||ready||claimed)?'<button type="button" class="btn alt" data-a="queue-check">Check Queue</button>':'')+
   (upcoming?'<button type="button" class="btn alt" data-a="queue-reminder">Add Phone Reminder</button>':'')+
   (upcoming?'<button type="button" class="btn tiny alt" data-a="queue-cancel">Cancel Queue Place</button>':'')+
   ((upcoming||ready||claimed)?'<button type="button" class="btn alt" data-a="queue-copy-link">Copy My Private Queue Link</button>':'')+
   (expired?'<button type="button" class="btn" data-a="queue-rejoin">Join a New Queue</button>':'')+
   (completed?'<button type="button" class="btn" data-a="back-to-login">Sign In</button>':'')+
  '</div>'+
  ((upcoming||ready||claimed)?'<p class="small muted">Keep your private queue link safe. It lets you return on another phone or browser. Anyone with the link can access this registration place, so never share it publicly.</p>':'')+
  (upcoming?'<p class="small muted">The reminder is a calendar file with an alarm 5 minutes before the estimated time. Import it into your phone calendar and enable alerts. It cannot push notifications while this website is closed.</p>':'')+
 '</div>';
}
function queueReminder(){
 const q=state.queueInfo;
 if(!q||q.queue_status!=='waiting'||!q.ready_at)throw Error('No future registration time to remind you about.');
 const start=new Date(q.ready_at),finish=new Date(start.getTime()+30*60*1000);
 const utc=d=>d.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z');
 const pad=x=>String(x).replace(/[,;\r\n]/g,' ');
 const ics=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//SRII i-TRACK//Registration Queue//EN',
 'CALSCALE:GREGORIAN','METHOD:PUBLISH','BEGIN:VEVENT',
 'UID:queue-'+q.queue_number+'-'+utc(start)+'@srii-itrack',
 'DTSTAMP:'+utc(new Date()),'DTSTART:'+utc(start),'DTEND:'+utc(finish),
 'SUMMARY:SRII i-TRACK registration time (ticket '+pad('#'+q.queue_number)+')',
 'DESCRIPTION:Open https://jaymeetin.github.io/srii-itrack/ and check your registration queue ticket. Your time is an estimate; email sending may still be limited.',
 'BEGIN:VALARM','TRIGGER:-PT5M','ACTION:DISPLAY','DESCRIPTION:SRII i-TRACK registration queue window is approaching',
 'END:VALARM','END:VEVENT','END:VCALENDAR'].join('\r\n')+'\r\n';
 const file=new Blob([ics],{type:'text/calendar;charset=utf-8'});
 const url=URL.createObjectURL(file),a=document.createElement('a');
 a.href=url;a.download='SRII-iTRACK-Registration-Reminder.ics';
 document.body.appendChild(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(url),2000);
}
function authPage(){
 const registering=state.authMode==='register',queued=state.authMode==='queue',
  completing=state.authMode==='queue-complete',resending=state.authMode==='resend',
  forgot=state.authMode==='forgot',recovering=state.recoveryReady;
 const heading=recovering?'Set a New Password':queued?'Registration Waiting List':
  completing?'Complete Registration':forgot?'Forgot Password':
  resending?'Resend Confirmation Email':registering?'Join the Registration Queue':'Sign In';
 const intro=recovering?'Use the secure link you received by email to choose a new password.':
  queued?'Your queue number is saved on this device. Copy the private access link to resume on another phone; no password was collected when joining.':
  completing?'Your registration window is open. Set your password to create an account.':
  forgot?'Enter your registered address to request a password-reset link.':
  resending?'Already registered but not verified? Request another confirmation email when sending is available.':
  registering?'We accept two registration attempts per hour while the default email service is limited. Join the district queue first; no password is stored.':
  'Use your registered email and password.';
 const signupFields=registering?field('Complete name','full_name')+
  '<div class="field"><label for="registration-type">Account type</label>'+
   '<select id="registration-type" name="registration_type">'+
    '<option value="school_user">School Personnel</option>'+
    '<option value="oic_psds">OIC-PSDS · District Oversight (Read Only)</option>'+
   '</select></div>'+
  field('Position / Designation','position_title','text','','Administrative Officer II')+
  '<div class="field" id="register-school-field"><label for="school">School</label>'+
   '<select id="school" name="school" required><option value="">Select your school</option>'+schoolOpts()+'</select></div>'+
  '<p class="note" id="oic-register-note" hidden>The OIC-PSDS account uses the District Office with no school assignment and requires Main Administrator approval.</p>':'';
 const formId=recovering?'set-password':completing?'queue-complete':
  registering?'queue-join':forgot?'forgot-password':resending?'resend-email':'login';
 const formContents=recovering?field('New password','new_password','password')+
   field('Confirm new password','confirm_password','password'):
  completing?'<p class="queue-complete-person"><strong>'+esc(state.queueInfo?.full_name||'Queued user')+
   '</strong><span>'+esc(state.queueInfo?.email||'')+'</span></p>'+
   field('Choose your password','password','password')+
   '<div class="notice">Your email must still be verified and your account approved by the District Administrator.</div>':
  signupFields+field('Email address','email','email',(resending||forgot)?state.lastSignupEmail:'')+
   (resending||forgot||registering?'':field('Password','password','password'));
 const actionLabel=recovering?'Update Password':completing?'Create Account':
  registering?'Get My Queue Number':forgot?'Request Reset Link':
  resending?'Resend Confirmation Email':'Sign In';
 const pendingText=resending&&Date.now()<state.emailRetryAt?
  '<div class="notice warn"><strong>Email sending is currently limited.</strong> Try again after approximately '+
   esc(date(new Date(state.emailRetryAt).toISOString()))+
   '. The wait is an estimate and does not guarantee delivery.</div>':'';
 const verificationNotice=state.authMode==='resend'&&state.emailHelpReason==='expired'?
  '<div class="notice warn" role="alert"><strong>This email link has expired or is invalid.</strong> Request a new confirmation email below, then open the newest link promptly. Do not register again; administrator approval is preserved. If the expired email was for a password reset, use Forgot Password instead.</div>':
  state.authMode==='resend'&&state.emailHelpReason==='unverified'?
  '<div class="notice warn" role="alert"><strong>Your account is not yet email-verified.</strong> Request a fresh confirmation email below and open its newest link. Administrator approval alone does not confirm an email; you do not need to register again.</div>':'';
 const footer=recovering?'<p class="note">Supabase must validate your recovery link before a password can be changed.</p>':
  queued?'<div class="switch"><button type="button" class="link-button" data-a="back-to-login">Back to Sign In</button></div>':
  completing?'<div class="switch"><button type="button" class="link-button" data-a="queue-check">Back to My Queue</button></div>':
  forgot?'<div class="switch"><button class="link-button" data-a="back-to-login">Back to Sign In</button></div>':
  resending?'<div class="switch"><button class="link-button" data-a="back-to-login">Sign In</button></div>':
  '<div class="switch">'+(registering?'Already registered?':'New personnel?')+
   ' <button class="link-button" data-a="switch">'+(registering?'Sign in':'Register here')+'</button></div>'+
  '<div class="switch"><button class="link-button" data-a="forgot-help">Forgot password?</button></div>'+
  '<div class="switch"><button class="link-button" data-a="resend-help">Did not receive the verification email?</button></div>'+
  (state.queueTicket?'<div class="switch"><button class="link-button" data-a="queue-check">Check My Registration Queue</button></div>':'');
 $.innerHTML='<div class="auth"><aside class="auth-aside">'+brand()+
  '<div><h1>Connecting Schools.<br><em>Tracking Documents.</em><br>Ensuring Accountability.</h1>'+
   '<p>San Remigio II District — integrated announcements, document routing and compliance monitoring.</p></div>'+
  '<small>SAN REMIGIO II · OFFICIAL DISTRICT WORKSPACE</small></aside>'+
  '<main class="auth-content"><div class="auth-card">'+
   '<div class="auth-top"><button class="btn alt tiny" data-a="theme">'+ico('contrast')+'Light / Dark</button></div>'+
   '<div class="eyebrow">Welcome to SRII i-TRACK</div><h1>'+heading+'</h1><p class="sub">'+intro+'</p>'+
   pendingText+verificationNotice+
   (queued?queueCard():('<form id="'+formId+'">'+formContents+
    '<button type="submit" class="btn block">'+actionLabel+'</button></form>'))+
   (registering&&!state.queueTicket?'<p class="note queue-recovery-help">Already received a queue number but cannot reopen it? Do not register again. Ask the District Administrator to privately send a replacement queue access link. The number alone is not enough to access your ticket.</p>':'')+
   footer+
   '<p class="note">Tap the district logo to save its original high-resolution image. Queue positions and alarm times are approximate. Passwords are never stored in the queue. Email confirmation and administrator approval remain separate requirements.</p>'+
  '</div></main></div>';
}
function pendingPage(){
 const oic=isOic();
 const waiting=state.profile.account_status==='pending';
 const detail=waiting?
  (oic?'The Main Administrator must approve this District Office oversight account. No school assignment is required.':
   'Your registration needs approval and school assignment by the District Administrator.'):
  'Contact the District Administrator if you believe this is a mistake.';
 $.innerHTML='<div class="pending">'+brand()+'<h2 style="margin-top:24px">'+
  (waiting?'Waiting for Approval':'Account Not Active')+'</h2><p class="sub">'+
  esc(detail)+'</p>'+(oic?'<p class="note"><strong>Requested role:</strong> OIC-PSDS · Read-only district oversight</p>':'')+
  pTag(state.profile.account_status)+'<p></p><div class="toolbar"><button class="btn" data-a="refresh">Check Again</button>'+
  '<button class="btn alt" data-a="logout">Sign Out</button></div></div>';
}
const navIcons=window.ITRACK_NAV_ICONS||{};
const menu=[['dashboard','Home'],['announcements','Announcements'],['notifications','Notifications'],['monitoring','Submission Status']];
function appPage(){
 // The same permission-checked page list as before, now shown in short headed groups.
 const navItems=[...menu,['templates','Checklists & Templates'],...(!isOic()?[['documents','My Documents'],['division','Division Transmittals'],['district','District Transmittals'],['retrieval','Division Retrieval']]:[]),...(districtOversight()?[['reports','District Reports'],['system-recovery','Record Recovery']]:[]),...(yesAdmin()?[['feedback-admin','Reports & Suggestions']]:[['feedback','Report / Suggest']]),...(!yesAdmin()?[['settings','Personal Settings']]:[]),...((yesAdmin()||state.approverAssignments.some(x=>x.user_id===state.session.user.id))?[['verification','Submission Verification']]:[]),...(yesAdmin()?[['school-files','School Attachments'],['approvals','Account Approvals'],['document-types','Document Types'],['archive','Archive']]:[]),...(isMain()?[['document-control','Document Control / Trash']]:[]),['system-updates','System Updates']];
 const navButton=([id,title])=>`<button class="${state.view===id?'active':''}" data-a="nav" data-page="${id}"${state.view===id?' aria-current="page"':''}>${ico(navIcons[id]||'file')}<span>${title}</span></button>`;
 const navGroups=[
  ['',['dashboard','notifications']],
  ['Submissions',['announcements','templates','monitoring','verification']],
  ['Documents',['documents','division','district','retrieval']],
  ['District',['reports','school-files','approvals','feedback-admin']],
  ['Account',['settings','feedback']],
  ['More tools',['document-types','document-control','system-recovery','archive','system-updates'],true]
 ];
 const placed=new Set();
 const nav=navGroups.map(([heading,ids,collapsible])=>{
  const items=navItems.filter(([id])=>ids.includes(id));
  items.forEach(([id])=>placed.add(id));
  if(!items.length)return '';
  const buttons=items.map(navButton).join('');
  if(collapsible&&items.length>2)return '<details class="nav-group nav-more"'+(items.some(([id])=>id===state.view)?' open':'')+'><summary>'+esc(heading)+'</summary>'+buttons+'</details>';
  return '<div class="nav-group">'+(heading?'<div class="nav-heading">'+esc(heading)+'</div>':'')+buttons+'</div>';
 }).join('')+navItems.filter(([id])=>!placed.has(id)).map(navButton).join('');
 const title={dashboard:'Home',announcements:'Announcements',templates:'Checklists & Templates',notifications:'Notifications',monitoring:'Submission Monitoring',documents:'My Documents',division:'Division Transmittals',district:'District Transmittals','document-types':'Document Types',retrieval:'Division Retrieval',settings:'Personal Settings',reports:'District Reports','system-recovery':'Record Recovery','system-updates':'System Updates',feedback:'Report / Suggest','feedback-admin':'Reports & Suggestions','school-files':'School Attachments',verification:'Submission Verification',approvals:'Account Management',archive:'Archive','document-control':'Document Control / Trash'}[state.view]||'Overview';
 const school=state.schools.find(x=>x.id===state.profile.school_id)?.name||'District Office';
 const name=state.profile.display_name||(isOic()?'OIC-PSDS':yesAdmin()?'District Administrator':'School Personnel');
 let body={dashboard:dashboardPage,announcements:announcementPage,templates:templatesPage,notifications:notificationsPage,monitoring:monitorPage,documents:documentPage,division:divisionPage,district:districtPage,'document-types':documentTypesAdminPage,retrieval:retrievalPage,settings:settingsPage,reports:districtReportPage,'system-updates':systemUpdatesPage,'system-recovery':systemRecoveryPage,feedback:feedbackPage,'feedback-admin':feedbackAdminPage,'school-files':schoolAttachmentsPage,verification:verificationPage,approvals:approvalPage,archive:archivePage,'document-control':documentControlPage}[state.view]?.()||dashboardPage();
 // Read-only presentation context for the upload panel. Not an authorization
 // mechanism: Supabase RLS and the Edge Function enforce permissions.
 window.ITRACK_CONTEXT={
   userId:state.session?.user?.id||null,
   profile:{role:state.profile.role,school_id:state.profile.school_id,
            account_status:state.profile.account_status},
   schools:state.schools.map(s=>({id:s.id,name:s.name,is_active:s.is_active})),
   announcements:state.announcements.map(a=>({id:a.id,announcement_code:a.announcement_code,title:a.title,status:a.status,deadline_at:a.deadline_at})),
   docs:state.docs.map(d=>({id:d.id,tracking_number:d.tracking_number,subject:d.subject}))
 };
 const breadcrumb=state.view!=='dashboard'?'<div class="connected-breadcrumb">'+
  '<button type="button" data-a="go-back" class="connected-crumb connected-crumb-back">'+ico('chevronLeft')+'Back</button>'+
  '<button type="button" data-a="nav" data-page="dashboard" class="connected-crumb">Home</button>'+
  '<span class="connected-crumb-current">'+esc(title)+'</span></div>':'';
 const actionTotal=state.actionItems.reduce((n,item)=>n+(item.count||1),0);
 $.innerHTML=`<div class="app"><aside class="sidebar">${brand()}<nav>${nav}</nav><div class="sidebar-footer"><button data-a="theme">${ico('contrast')}<span>Light / Dark Mode</span></button><button data-a="logout">${ico('logout')}<span>Sign Out</span></button><div class="user-mini">${esc(name)}<br>${esc(label(state.profile.role))} · ${esc(school)}</div></div></aside>
 <div class="main"><header class="topbar"><div class="topbar-title"><div class="note">One District. One Direction.</div></div><div class="topbar-actions">${pTag('active')}<button type="button" class="action-inbox-trigger" data-a="action-open" data-count="${actionTotal}" aria-label="Open items requiring your action${actionTotal?' ('+actionTotal+')':''}">${ico('listChecks')}<span>Actions</span>${actionTotal?'<span class="action-count">'+actionTotal+'</span>':''}</button><button class="desktop-signout" type="button" data-a="logout" title="Sign out of SRII i-TRACK">${ico('logout')}<span>Sign Out</span></button></div></header><div class="content">${breadcrumb}${body}</div></div></div>${state.modal?modalHtml():''}${state.actionPopupOpen&&!state.modal?actionPopupHtml():''}`;
 // Keep the highlighted page visible inside a long or folded menu.
 $.querySelector('.sidebar nav button.active')?.scrollIntoView({block:'nearest'});
}

function feedbackPage(){
 if(yesAdmin())return '<div class="notice danger">Open Reports & Suggestions Consolidation as administrator.</div>';
 const entries=(state.userFeedback||[]).map(f=>
  '<article class="feedback-entry"><div class="feedback-entry-heading"><strong>'+esc(f.subject)+'</strong>'+pTag(f.status)+'</div>'+
  '<p class="small muted">'+esc(f.category==='problem'?'Problem / Bug':'Suggestion')+' · '+esc(date(f.submitted_at))+'</p>'+
  (f.admin_response?'<div class="feedback-reply"><strong>Admin response</strong><p>'+esc(f.admin_response)+'</p></div>':'')+'</article>').join('');
 return '<div class="sectionhead"><div><div class="eyebrow">District support</div><h1>Report a Problem / Send a Suggestion</h1>'+
 '<p class="sub">Share concerns and improvements directly with the District Administrator. Track responses below.</p></div></div>'+
 '<section class="panel"><h3>Send a Report or Suggestion</h3><p class="note">Do not include passwords, employee IDs, or confidential documents.</p>'+
 '<form id="settings-feedback-form"><div class="field"><label for="fb-category">Type</label><select id="fb-category" name="category"><option value="problem">Problem / Bug</option><option value="suggestion">Improvement Suggestion</option></select></div>'+
 '<div class="field"><label for="fb-subject">Subject</label><input id="fb-subject" name="subject" type="text" minlength="3" maxlength="180" required placeholder="Briefly describe your concern"></div>'+
 '<div class="field"><label for="fb-message">Details</label><textarea id="fb-message" name="message" minlength="10" maxlength="4000" rows="5" required placeholder="What happened, or what could we improve?"></textarea></div>'+
 '<button class="btn" type="submit">Send to District Administrator</button></form></section>'+
 '<section class="panel"><h3>My Reports & Suggestions</h3>'+
 (entries||'<p class="empty">You have not submitted any reports or suggestions.</p>')+'</section>';
}
function feedbackAdminPage(){
 if(!yesAdmin())return '<div class="notice danger">District Administrator access required.</div>';
 const records=[
  ...(state.feedbackInbox||[]).map(f=>({...f,source:'user'})),
  ...(state.adminFeedbackEntries||[]).map(f=>({...f,source:'administrator',submitted_by:f.referenced_user_id,submitted_at:f.created_at}))
 ].sort((a,b)=>new Date(b.submitted_at)-new Date(a.submitted_at));
 const filter=state.feedbackFilter||'all',type=state.feedbackType||'all';
 const filtered=records.filter(f=>(filter==='all'||f.status===filter)&&(type==='all'||f.category===type));
 const statuses={all:'All',submitted:'Submitted',reviewing:'Under Review',resolved:'Resolved'};
 const stats=Object.entries(statuses).map(([key,label])=>
 '<button type="button" class="feedback-stat'+(filter===key?' selected':'')+'" data-a="feedback-filter" data-filter="'+key+'">'+
 '<strong>'+esc(key==='all'?records.length:records.filter(r=>r.status===key).length)+'</strong><span>'+label+'</span></button>').join('');
 const cards=filtered.map(f=>{
  const person=state.feedbackAuthors.find(p=>p.id===f.submitted_by);
  const school=state.schools.find(s=>s.id===person?.school_id)?.name||'District Office';
  const adminEntry=f.source==='administrator';
  const sourceText=adminEntry?'Administrator-entered · Referenced personnel only (not submitted by this user)':'Submitted by user';
  const statusOptions=['submitted','reviewing','resolved'].map(k=>
   '<option value="'+k+'"'+(k===f.status?' selected':'')+'>'+statuses[k]+'</option>').join('');
  return '<article class="feedback-entry"><div class="feedback-entry-heading"><div><strong>'+esc(f.subject)+'</strong>'+
   '<p class="small muted">'+esc(f.category==='problem'?'Problem / Bug':'Improvement Suggestion')+' · '+
   esc(adminEntry?'Referenced personnel: ':'Submitted by: ')+esc(person?.display_name||'Unknown user')+
   ' · '+esc(school)+' · '+esc(date(f.submitted_at))+'</p>'+
   '<p class="feedback-source">'+esc(sourceText)+'</p></div>'+pTag(f.status)+'</div>'+
   '<p class="feedback-details">'+esc(f.message)+'</p>'+
   '<div class="feedback-edit"><div class="field"><label for="fb-status-'+esc(f.source)+'-'+esc(f.id)+'">Status</label>'+
   '<select id="fb-status-'+esc(f.source)+'-'+esc(f.id)+'">'+statusOptions+'</select></div>'+
   '<div class="field"><label for="fb-reply-'+esc(f.source)+'-'+esc(f.id)+'">Administrator response</label>'+
   '<textarea id="fb-reply-'+esc(f.source)+'-'+esc(f.id)+'" maxlength="2000" rows="3" placeholder="Optional administrator response">'+esc(f.admin_response||'')+'</textarea></div>'+
   '<div class="feedback-card-actions"><button class="btn alt" type="button" data-a="feedback-save" data-source="'+esc(f.source)+'" data-id="'+esc(f.id)+'">Save Response</button>'+
   (adminEntry?'<button class="btn tiny danger" type="button" data-a="feedback-delete" data-id="'+esc(f.id)+'">Remove Entry</button>':'')+
   '</div></div></article>';
 }).join('');
 const peopleOptions=(state.feedbackAuthors||[]).filter(p=>p.account_status==='active'&&p.role==='school_user'&&p.display_name)
  .sort((a,b)=>a.display_name.localeCompare(b.display_name)).map(p=>
   '<option value="'+esc(p.id)+'">'+esc(p.display_name)+' · '+esc(state.schools.find(s=>s.id===p.school_id)?.name||'School')+'</option>').join('');
 const addForm='<details class="panel feedback-admin-add"><summary>+ Add Administrator-Entered Feedback</summary>'+
 '<p class="note">The selected personnel name is a reference, not the person who submitted this entry. Administrator entries never appear in users\' My Reports.</p>'+
 '<form id="admin-feedback-form">'+
 '<div class="field"><label for="admin-fb-person">Referenced personnel (not submitter)</label><select id="admin-fb-person" name="referenced_user_id" required><option value="">Select a registered user</option>'+peopleOptions+'</select></div>'+
 '<div class="field"><label for="admin-fb-category">Type</label><select id="admin-fb-category" name="category" required><option value="suggestion">Suggestion</option><option value="problem">Problem / Issue</option></select></div>'+
 '<div class="field"><label for="admin-fb-subject">Subject</label><input id="admin-fb-subject" type="text" name="subject" minlength="3" maxlength="180" required></div>'+
 '<div class="field"><label for="admin-fb-message">Feedback content</label><textarea id="admin-fb-message" name="message" minlength="10" maxlength="4000" rows="4" required></textarea></div>'+
 '<div class="field"><label for="admin-fb-status">Status</label><select id="admin-fb-status" name="status"><option value="submitted">Submitted</option><option value="reviewing">Under Review</option><option value="resolved">Resolved</option></select></div>'+
 '<div class="field"><label for="admin-fb-response">Administrator response (optional)</label><textarea id="admin-fb-response" name="admin_response" maxlength="2000" rows="3"></textarea></div>'+
 '<button class="btn" type="submit">Add Administrator Entry</button></form></details>';
 return '<div class="sectionhead"><div><div class="eyebrow">Consolidation</div><h1>Reports & Suggestions</h1>'+
 '<p class="sub">Review genuine user submissions alongside separately attributed administrator-entered feedback references.</p>'+
 '<p class="note">User-submitted: '+esc((state.feedbackInbox||[]).length)+' · Administrator-entered: '+esc((state.adminFeedbackEntries||[]).length)+'</p></div>'+
 '</div>'+
 addForm+'<div class="feedback-stats">'+stats+'</div>'+
 '<div class="toolbar feedback-toolbar"><label for="fb-type-filter">Show</label>'+
 '<select id="fb-type-filter"><option value="all"'+(type==='all'?' selected':'')+'>All Types</option>'+
 '<option value="problem"'+(type==='problem'?' selected':'')+'>Problems / Bugs</option>'+
 '<option value="suggestion"'+(type==='suggestion'?' selected':'')+'>Suggestions</option></select></div>'+
 (cards||'<section class="panel"><p class="empty">No reports match this filter.</p></section>')+
 (records.length>=500?'<p class="note">Showing the latest 500 reports. Older entries remain stored.</p>':'');
}
function settingsPage(){
 const p=state.profile||{},d=state.privateDetails||{},pending=state.profileRequests||[];
 const schoolName=state.schools.find(x=>x.id===p.school_id)?.name||'District Office';
 const email=state.session?.user?.email||'';
 const verified=!!(state.session?.user?.email_confirmed_at||state.session?.user?.confirmed_at);
 const rows=pending.map(r=>'<div class="settings-request-row"><strong>'+esc(label(r.status))+'</strong><span>'+esc(date(r.submitted_at))+'</span><p>'+
   (r.requested_name?'Name: '+esc(r.requested_name)+' · ':'')+
   (r.requested_position?'Position: '+esc(r.requested_position)+' · ':'')+
   (r.requested_school_id?'School: '+esc(state.schools.find(s=>s.id===r.requested_school_id)?.name||'School requested'):'')+
   '</p>'+(r.reviewer_note?'<p class="note">Admin notes: '+esc(r.reviewer_note)+'</p>':'')+'</div>').join('')||'<p class="note">No profile change requests.</p>';
 const schools=state.schools.filter(x=>x.is_active||x.id===p.school_id).map(x=>'<option value="'+esc(x.id)+'"'+(x.id===p.school_id?' selected':'')+'>'+esc(x.name)+'</option>').join('');
 const input=(caption,name,value,type='text',extra='')=>'<div class="field"><label for="settings-'+esc(name)+'">'+esc(caption)+'</label><input id="settings-'+esc(name)+'" name="'+esc(name)+'" type="'+type+'" value="'+esc(value||'')+'" '+extra+'></div>';
 return '<div class="sectionhead"><div><div class="eyebrow">Your account</div><h1>Personal Settings</h1><p class="sub">Manage your security, personal details, and requests to correct official records.</p></div></div>'+
  '<div class="settings-grid"><section class="panel"><h3>Account Security</h3>'+
 '<p><strong>'+esc(email)+'</strong> · '+(verified?'Email verified':'Email verification pending')+'</p>'+
 '<form id="settings-email-form"><h4>Change email address</h4>'+input('New email','email','', 'email','autocomplete="email" required')+
 '<p class="note">Supabase may send confirmation links to your old and new addresses. The current address remains active until verification is complete.</p><button type="submit" class="btn alt">Request Email Change</button></form>'+
 '<form id="settings-password-form"><h4>Change password</h4>'+input('New password','new_password','','password','autocomplete="new-password" minlength="8" required')+
 input('Confirm new password','confirm_password','','password','autocomplete="new-password" minlength="8" required')+
 '<button type="submit" class="btn alt">Change Password</button><p class="note">You will be signed out after changing your password.</p></form></section>'+
 '<section class="panel"><h3>Official Profile</h3><p class="note">Current role: '+esc(label(p.role))+' · '+esc(schoolName)+'. Requested changes require District Administrator approval before they affect your account.</p>'+
 '<form id="settings-profile-form">'+input('Full name','full_name',p.display_name,'text','maxlength="160" required')+
 input('Position title','position_title',p.position_title,'text','maxlength="160"')+
 (!isOic()?'<div class="field"><label for="settings-school">School</label><select id="settings-school" name="school_id"><option value="">No school change</option>'+schools+'</select></div>':'<p class="note">OIC-PSDS accounts remain without a school assignment.</p>')+
 '<button type="submit" class="btn">Request Profile Change</button></form>'+
 '<h4>Recent requests</h4>'+rows+'</section>'+
 '<section class="panel settings-private"><h3>Optional Personal Information</h3><p class="note">Only your signed-in account can read or edit these optional details. Leave any field blank if you do not wish to provide it. Do not share passwords here.</p>'+
 '<form id="settings-private-form"><div class="settings-fields">'+
 input('Employee ID','employee_id',d.employee_id,'text','maxlength="60"')+
 input('Birth date','birthdate',d.birthdate,'date')+
 input('Plantilla item','plantilla_item',d.plantilla_item,'text','maxlength="150"')+
 input('Messenger profile link','messenger_url',d.messenger_url,'url','maxlength="500" placeholder="https://"')+
 input('PRC ID','prc_id',d.prc_id,'text','maxlength="80"')+
 input('Bachelor\'s degree','bachelors_degree',d.bachelors_degree,'text','maxlength="200"')+
 '</div><button type="submit" class="btn">Save Private Details</button></form></section></div>';
}

function allNotificationEntries(){
 return [
  ...(state.documentNotices||[]),
  ...(state.divisionNotices||[]).map(n=>({...n,source:'transmittal'}))
 ].sort((a,b)=>new Date(b.created_at)-new Date(a.created_at));
}
function notificationRow(n,compact=false){
 const documentNotice=n.source!=='transmittal';
 const unread=documentNotice&&!n.read_at;
 const context=n.source==='transmittal'?'Division transmittal':n.source==='division'?'Division document':'Document routing';
 const canReview=documentNotice&&!!n.document_id;
 const actionType=n.source==='transmittal'?'open-transmittal':canReview?'doc-notice-open':'nav';
 const actionId=n.source==='transmittal'?n.transmittal_id:n.document_id;
 const actionAttrs=' data-a="'+actionType+'" data-page="'+(n.source==='transmittal'?'division':'documents')+'" data-id="'+esc(actionId||'')+'"';
 const action='<button type="button" class="btn tiny alt"'+actionAttrs+'>'+(canReview?'Review':'View')+'</button>';
 return '<div class="v2-notice-item itrack-notice-row'+(unread?' itrack-unread':'')+'">'+
  '<span class="itrack-notice-icon" aria-hidden="true">'+ico(n.source==='transmittal'?'send':'fileText')+'</span>'+
  '<button type="button" class="v2-notice-copy connected-copy"'+actionAttrs+'><strong>'+esc(n.message)+'</strong><small>'+esc(context+' · '+date(n.created_at))+(unread?' · Unread':'')+'</small></button>'+
  '<div class="itrack-notice-actions">'+action+
  (!compact&&unread?'<button class="btn tiny alt" data-a="doc-notice-read" data-id="'+esc(n.id)+'" data-source="'+esc(n.source)+'">Mark Read</button>':'')+'</div></div>';
}
function documentNotificationPanel(){
 const notices=allNotificationEntries().slice(0,3);
 const unread=notices.some(n=>n.source!=='transmittal'&&!n.read_at);
 return '<section class="panel v2-board itrack-preview" aria-label="Latest notifications">'+
  '<div class="panel-head"><h3>Notifications'+(unread?' <span class="itrack-unread-dot" aria-label="New notifications"></span>':'')+'</h3>'+
  '<button type="button" class="btn tiny alt itrack-show-all" data-a="nav" data-page="notifications">Show All</button></div>'+
  (notices.length?'<div class="v2-notice-list">'+notices.map(n=>notificationRow(n,true)).join('')+'</div>':
    '<p class="note">No notifications yet.</p>')+'</section>';
}
function notificationsPage(){
 const notices=allNotificationEntries();
 return '<div class="sectionhead"><div><div class="eyebrow">Your activity</div>'+
  '<h1>All Notifications</h1><p class="sub">Document routing, Division activity, and important updates. Newest first.</p></div>'+
  '<button class="btn alt" data-a="notifications-refresh">'+ico('refresh')+'Refresh</button></div>'+
  '<section class="panel v2-board itrack-notification-page"><div class="panel-head"><h3>Notification History</h3>'+
  '<button class="btn tiny alt" data-a="nav" data-page="announcements">Announcements</button></div>'+
  (notices.length?'<div class="v2-notice-list">'+notices.map(n=>notificationRow(n)).join('')+'</div>':
   '<p class="note">No notifications recorded for your account yet. Official school requests are listed under Announcements.</p>')+
  (state.notificationHasMore?'<button class="btn alt block itrack-more-notices" data-a="notifications-more">Load Older Notifications</button>':'')+
  '</section>';
}
function systemVersionDirectory(){
 const history=window.ITRACK_VERSION_CATALOG;
 if(!history||!history.versions?.length)return '<section class="panel"><p class="notice">The historical version directory could not be loaded. Refresh the page to try again.</p></section>';
 const count=history.versions.length;
 const known=history.versions.filter(x=>x.documented).length;
 const onlyKnown=!!state.versionHistoryDocumentedOnly;
 const list=history.versions.filter(x=>!onlyKnown||x.documented);
 if(state.versionHistoryLatestFirst)list.reverse();
 const items=list.map(v=>'<div class="version-row'+(v.documented?' is-documented':' is-unverified')+'">'+
 '<div class="version-row-heading"><strong>Version '+esc(v.number)+'</strong>'+
 (v.documented?'<small>Version-specific release note</small>':'<small>Development context — release mapping unverified</small>')+'</div>'+
 '<div class="version-row-title">'+esc(v.title)+'</div>'+
 '<p>'+esc(v.description)+'</p>'+
 '<div class="version-row-meta">'+
 (v.date?'<span>Release note: '+esc(v.date)+'</span>':
 '<span>Context source: '+esc(v.contextPeriod||'Earlier development')+'; no verified version date</span>')+
 (v.url?'<a href="'+esc(v.url)+'" target="_blank" rel="noopener noreferrer">'+
 (v.documented?'View version source':'View contextual source')+'</a>':'')+
 '</div></div>').join('');
 const milestoneHtml=(history.milestones||[]).map(m=>'<div class="version-milestone"><strong>'+esc(m.date)+'</strong>'+
 '<span>'+esc(m.summary)+'</span>'+
 (m.url?'<a target="_blank" rel="noopener noreferrer" href="'+esc(m.url)+'">Source</a>':'')+'</div>').join('');
 return '<section class="panel version-history-overview">'+
 '<div class="version-history-overview-top"><div><span class="eyebrow">OFFICIAL DISTRICT GO-LIVE</span>'+
 '<h2>'+esc(history.officialGoLive)+'</h2><p class="note">'+esc(history.dateAttribution)+'.</p></div>'+
 '<div class="version-current"><span>Current web version</span><strong>v'+esc(history.currentVersion)+'</strong></div></div>'+
 '<p class="version-history-note">The district-provided go-live date is separate from the GitHub record, which begins on '+esc(history.firstSourceCommit)+'. Every version now has an explanatory note. Earlier builds without version-specific release records show related GitHub development activity as context only, not as an invented release history.</p>'+
 '</section>'+
 '<section class="panel version-history-docs"><details><summary>Dated development milestones <span>(from GitHub source history)</span></summary>'+
 '<div class="version-milestones">'+milestoneHtml+'</div></details></section>'+
 '<section class="panel version-directory"><div class="sectionhead"><div><h3>Full Version History — v1 to v'+esc(history.currentVersion)+'</h3>'+
 '<p class="note">'+esc(count)+' numbered versions · '+esc(known)+' with source-linked release notes · '+esc(count-known)+' with source-linked development context (exact release mapping unverified).</p></div>'+
 '<div class="toolbar">'+
 '<button type="button" class="btn tiny alt" data-a="version-order">'+(state.versionHistoryLatestFirst?'Show Oldest First':'Show Latest First')+'</button>'+
 '<button type="button" class="btn tiny alt" data-a="version-docs-only">'+(onlyKnown?'Show All Versions':'Show Documented Only')+'</button></div></div>'+
 '<div class="version-list">'+items+'</div></section>';
}
function systemUpdatesPage(){
 const records=state.systemUpdates||[];
 const history=window.ITRACK_VERSION_CATALOG;
 return '<div class="sectionhead"><div><div class="eyebrow">Application history</div><h1>System Updates & Version History</h1>'+
 '<p class="sub">Versions 1–'+esc(history?.currentVersion||66)+', district-recorded official go-live date, source-linked development history, and actual published operational events.</p></div>'+
 (districtOversight()?'<button type="button" class="btn alt" data-a="nav" data-page="system-recovery">Check Missing Records</button>':'')+'</div>'+
 systemVersionDirectory()+
 '<section class="panel"><h3>Recorded Operational Updates & Recoveries</h3>'+
 '<p class="note">These entries preserve the actual database timestamps for completed updates and corrections. The historical version index above does not generate or backdate operational events.</p>'+
 (records.length?records.map(x=>'<div class="system-event"><div><strong>'+esc(x.title)+'</strong> '+pTag(x.event_kind)+'</div>'+
 '<small>'+esc(date(x.created_at))+'</small><p>'+esc(x.summary)+'</p></div>').join(''):
 '<p class="empty">No completed recovery events or published system updates have been recorded.</p>')+'</section>';
}
function systemRecoveryPage(){
 if(!districtOversight())return '<div class="notice danger">District oversight account required.</div>';
 const results=state.recoveryScan;
 const misfiled=state.misfiledReview;
 const integrity=yesAdmin()?state.integrityOverview:null;
 const unlinked=integrity?.unlinked_file_compliances||[];
 const openTests=integrity?.open_test_announcements||[];
 const suspectRows=(misfiled?.items||[]).map(x=>{
  const targetChoices=(x.target_options||[]).map(opt=>
    '<option value="'+esc(opt.assignment_id)+'">'+esc(opt.announcement_code+' — '+opt.announcement)+'</option>').join('');
  return '<div class="recovery-finding"><div><strong>'+esc(x.school_name||'School')+'</strong>'+
    '<div class="small">'+esc(x.filename||'Attachment')+'</div>'+
    '<div class="small muted">Currently under '+esc(x.source_title||'Unknown announcement')+' · '+esc(date(x.first_received_at))+'</div>'+
    '</div>'+(targetChoices?'<div class="recovery-reassign-controls"><label class="small" for="repair-dest-'+esc(x.submission_id)+'">Correct announcement</label>'+
      '<select id="repair-dest-'+esc(x.submission_id)+'"><option value="">Choose destination…</option>'+targetChoices+'</select>'+
      '<button type="button" class="btn tiny alt" data-a="recovery-reassign" data-id="'+esc(x.submission_id)+'">Review & Correct</button></div>':
      '<span class="tag warn">No empty matching requirement — manual review</span>')+'</div>';
 }).join('');
 const rows=(results?.findings||[]).map(x=>
  '<div class="recovery-finding"><div><strong>'+esc(x.school||'District Office')+' · '+esc(x.target)+'</strong>'+
  (yesAdmin()&&x.file_name?'<div class="small">'+esc(x.file_name)+'</div>':'')+
  '<div class="small muted">'+esc(x.issue==='missing_database_record'?'Drive ID saved in log but database file record is missing':'Upload not confirmed; inspect before retrying')+
  ' · '+esc(date(x.receipt_at))+'</div>'+
  (yesAdmin()&&x.drive_file_id?'<div class="small muted">Drive ID: '+esc(x.drive_file_id)+'</div>':'')+
  '</div>'+
  (yesAdmin()&&x.recoverable?'<button type="button" class="btn tiny" data-a="recovery-approve" data-id="'+esc(x.id)+'">Review & Recover</button>':
   '<span class="tag warn">'+(x.issue==='missing_database_record'?'Manual review':'Not confirmed')+'</span>')+
  '</div>').join('');
 return '<div class="sectionhead"><div><div class="eyebrow">District record integrity</div><h1>Check & Recover Missing Records</h1>'+
 '<p class="sub">Read-only checks for administrators and OIC-PSDS. Only administrators may approve a verified repair.</p></div>'+
 '<button type="button" class="btn" data-a="recovery-scan">Check Missing Records</button></div>'+
 '<div class="notice warn"><strong>Scan scope:</strong> Supabase upload attempts and announcement associations. It cannot locate files absent from the upload log or verify private Drive contents. Suspected misfilings require administrator review.</div>'+
 (integrity?'<section class="panel"><h3>Data Integrity Overview</h3><p class="note">Live read-only checks. No records are changed.</p>'+
  '<div class="recovery-stats"><div><strong>'+esc(integrity.active_school_count||0)+'</strong><small>Active school entries</small></div>'+
  '<div><strong>'+esc(integrity.latest_operational_required_schools||0)+'</strong><small>Latest operational requirements</small></div>'+
  '<div><strong>'+esc(unlinked.length)+'</strong><small>Unlinked compliance records</small></div>'+
  '<div><strong>'+esc(integrity.unnamed_active_accounts||0)+'</strong><small>Unnamed active accounts</small></div></div>'+
  (unlinked.length?'<h4>Records requiring review</h4>'+unlinked.map(x=>'<div class="recovery-finding"><div><strong>'+esc(x.school_name)+' · '+esc(x.announcement_code)+'</strong><div class="small muted">'+esc(x.compliance_number||'')+' · '+esc(x.file_count)+' stored file(s), not linked to the compliance record</div></div></div>').join(''):'<p class="note">No unlinked school compliance records.</p>')+
  (openTests.length?'<p class="notice warn">'+esc(openTests.length)+' old test announcement(s) remain open. Review real submissions before cancelling.</p>':'')+
  '<p class="note">Failed upload attempts: '+esc(integrity.failed_upload_attempts||0)+'</p></section>':'')+
 (results?'<section class="panel"><p class="small muted">Checked '+esc(date(results.checked_at))+'</p>'+
 '<div class="recovery-stats"><div><strong>'+esc(results.total_attempts||0)+'</strong><small>Upload attempts</small></div>'+
 '<div><strong>'+esc(results.linked_attempts||0)+'</strong><small>Linked records</small></div>'+
 '<div><strong>'+esc(results.missing_database_records||0)+'</strong><small>Potential missing records</small></div>'+
 '<div><strong>'+esc(results.unconfirmed_attempts||0)+'</strong><small>Unconfirmed attempts</small></div></div>'+
 '<h3>Items requiring review</h3>'+(rows||'<p class="note">No missing or unconfirmed upload attempts in the available log.</p>')+'</section>':
 '<section class="panel"><p class="note">Tap Check Missing Records to run a fresh integrity scan without changing any files or records.</p></section>')+
 (misfiled?'<section class="panel"><h3>Review Possibly Misfiled Uploads</h3>'+
 '<p class="note">This checks pending files uploaded under a test announcement. A filename can suggest the wrong destination, but it is not proof. No files are moved by the scan.</p>'+
 '<p><strong>'+esc(misfiled.potentially_misfiled_count||0)+'</strong> possible incorrect associations found in the available upload history.</p>'+
 (yesAdmin()?(suspectRows||'<p class="note">No pending test uploads need assignment review.</p>'):
  '<p class="note">Oversight can see the number of flagged records, but private filenames and correction controls remain administrator-only.</p>')+
 '</section>':'')+
 (yesAdmin()?'<section class="panel"><h3>Publish Completed System Update</h3><p class="note">Share verified releases or completed maintenance with all active users. Do not publish planned work as completed.</p>'+
 '<div class="field"><label for="recovery-update-title">Update title</label><input id="recovery-update-title" maxlength="160" placeholder="e.g., Mobile navigation update"></div>'+
 '<div class="field"><label for="recovery-update-summary">Update description</label><textarea id="recovery-update-summary" maxlength="500" rows="3" placeholder="Describe what is confirmed live"></textarea></div>'+
 '<button type="button" class="btn alt" data-a="recovery-publish">Publish Update</button></section>':'')+
 '<button type="button" class="btn tiny alt" data-a="nav" data-page="system-updates">View Completed Update History</button>';
}
function dashboardPage(){
 const name=state.profile.display_name||"District User";
 const school=state.schools.find(x=>x.id===state.profile.school_id)?.name||"District Office";
 const admin=yesAdmin();
 const oversight=isOic();
 const report=state.districtReport||[];
 const reportTotals=report.reduce((sum,x)=>({required:sum.required+Number(x.required_schools||0),submitted:sum.submitted+Number(x.submitted_count||0),late:sum.late+Number(x.late_count||0),pending:sum.pending+Number(x.pending_count||0)}),{required:0,submitted:0,late:0,pending:0});
 const assigned=state.schoolAssignments||[];
 const submissions=state.schoolSubmissions||[];
 const byAnn=new Map();
 if(!admin&&!oversight){
  for(const a of assigned){
   const ann=state.announcements.find(n=>n.id===a.announcement_id);
   if(ann&&ann.status!=="draft"&&ann.status!=="cancelled")byAnn.set(ann.id,{...ann,assignmentId:a.id});
  }
 }
 const mine=[...byAnn.values()];
 function receipt(assignmentId){
  const dates=submissions.filter(s=>s.assignment_id===assignmentId).map(s=>new Date(s.first_received_at).getTime()).filter(Number.isFinite);
  return dates.length?Math.min(...dates):null;
 }
 function schoolStatus(a){
  const time=receipt(a.assignmentId);
  if(time!==null)return time>new Date(a.deadline_at).getTime()?"Late":"Submitted";
  return a.deadline_at&&Date.now()>new Date(a.deadline_at).getTime()?"Pending":"Pending";
 }
 const submitted=mine.filter(a=>schoolStatus(a)==="Submitted").length;
 const late=mine.filter(a=>schoolStatus(a)==="Late").length;
 const pending=mine.filter(a=>schoolStatus(a)==="Pending").length;
 const metrics=admin?[
  ["Schools",state.schools.filter(s=>s.is_active).length,"school"],
  ["Open Notices",state.announcements.filter(a=>a.status==="open").length,"file-text"],
  ["Documents",state.docs.length,"folder"],
  ["Approvals",state.profiles.filter(p=>p.account_status==="pending").length,"user"]
 ]:oversight?[
  ["Schools",state.schools.filter(s=>s.is_active).length,"school"],
  ["Announcements",state.announcements.filter(a=>a.status!=="draft").length,"file-text"],
  ["Submitted",reportTotals.submitted,"check"],
  ["Pending",reportTotals.pending,"clock"]
 ]:[
  ["Requirements",mine.length,"file-text"],
  ["Submitted",submitted,"check"],
  ["Pending",pending,"clock"],
  ["Late",late,"alert"]
 ];
 const signs={school:ico('school'),"file-text":ico('fileText'),folder:ico('folder'),user:ico('userCheck'),check:ico('checkCircle'),clock:ico('clock'),alert:ico('alert')};
 const targets=admin?[['monitoring',''],['announcements','open'],['documents',''],['approvals','pending']]:
  oversight?[['monitoring',''],['announcements',''],['reports',''],['reports','']]:
  [['announcements','required'],['announcements','submitted'],['announcements','pending'],['announcements','late']];
 const metricHtml=metrics.map(([title,num,key],i)=>
  '<button type="button" class="v2-metric v2-metric-'+i+'" data-a="connected-nav" data-page="'+targets[i][0]+'" data-filter="'+targets[i][1]+'" aria-label="Open '+esc(title)+' details">'+
  '<span class="v2-metric-icon" aria-hidden="true">'+signs[key]+'</span><span class="v2-metric-content"><span class="v2-metric-label">'+esc(title)+'</span><strong>'+esc(num)+'</strong></span><span class="connected-card-arrow" aria-hidden="true">'+ico('chevronRight')+'</span></button>'
 ).join("");
 // ---- Home: four sections only. 1 what needs me, 2 counters, 3 deadlines, 4 recent activity.
 const dayMs=86400000;
 const manilaDay=t=>Math.floor((new Date(t).getTime()+8*3600000)/dayMs);
 function dueText(deadline){
  if(!deadline)return 'No deadline';
  const days=manilaDay(deadline)-manilaDay(Date.now());
  return days<0?'Overdue by '+(-days)+' day'+(days===-1?'':'s'):days===0?'Due today':days===1?'Due tomorrow':'Due in '+days+' days';
 }
 const nowMs=Date.now();
 const openList=(admin||oversight?state.announcements.filter(a=>a.status==='open'):mine.filter(a=>a.status==='open'))
  .map(a=>({...a,homeStatus:admin||oversight?'open':schoolStatus(a)}))
  // Unfinished work first, then the nearest deadline.
  .sort((x,y)=>(x.homeStatus==='Submitted')-(y.homeStatus==='Submitted')||
   new Date(x.deadline_at||8.64e15)-new Date(y.deadline_at||8.64e15));
 const rowFor=a=>{
  const done=a.homeStatus==='Submitted'||a.homeStatus==='Late';
  const overdue=!done&&a.deadline_at&&new Date(a.deadline_at).getTime()<nowMs;
  const soon=!done&&!overdue&&a.deadline_at&&manilaDay(a.deadline_at)-manilaDay(nowMs)<=3;
  const submitNow=!admin&&!oversight&&!done&&a.assignmentId;
  return '<button type="button" class="home-row" '+(submitNow?'data-a="announcement-submit" data-id="'+esc(a.assignmentId)+'"':'data-a="announcement-focus" data-id="'+esc(a.id)+'"')+'>'+
   '<span class="home-row-main"><strong>'+esc(a.title)+'</strong><small>'+esc((a.announcement_code?a.announcement_code+' · ':'')+short(a.deadline_at))+'</small></span>'+
   (done?'':'<span class="home-due'+(overdue?' is-overdue':soon?' is-soon':'')+'">'+esc(dueText(a.deadline_at))+'</span>')+
   (admin||oversight?'':pTag(a.homeStatus))+
   '<span class="home-row-arrow" aria-hidden="true">'+ico('chevronRight')+'</span></button>';
 };
 const deadlineRows=openList.slice(0,5).map(rowFor).join('');
 const pageIcon=window.ITRACK_NAV_ICONS||{};
 const TODO_LIMIT=5;
 const todo=(state.actionItems||[]).slice(0,TODO_LIMIT).map((item,i)=>
  '<button type="button" class="home-row home-task" data-a="action-go" data-index="'+i+'">'+
  '<span class="home-task-icon" aria-hidden="true">'+ico(pageIcon[item.page]||'listChecks')+'</span>'+
  '<span class="home-row-main"><strong>'+esc(item.title)+'</strong><small>'+esc(item.detail)+'</small></span>'+
  ((item.count||1)>1?'<span class="home-count">'+esc(item.count)+'</span>':'')+
  '<span class="home-row-arrow" aria-hidden="true">'+ico('chevronRight')+'</span></button>').join('');
 const todoTotal=(state.actionItems||[]).reduce((n,x)=>n+(x.count||1),0);
 const todoPanel='<section class="panel home-panel"><div class="panel-head"><h3>Needs your attention'+(todoTotal?' <span class="home-badge">'+todoTotal+'</span>':'')+'</h3></div>'+
  (todo?'<div class="home-list">'+todo+'</div>':
   '<div class="home-clear">'+ico('checkCircle')+'<div><strong>You\'re all caught up</strong><span>Nothing needs your action right now.</span></div></div>')+
  ((state.actionItems||[]).length>TODO_LIMIT?'<button type="button" class="link-button home-more" data-a="action-open">See all tasks</button>':'')+
  (state.actionError?'<p class="note">Some lists could not be checked. Refresh the page to try again.</p>':'')+'</section>';
 const deadlinePanel='<section class="panel home-panel"><div class="panel-head"><h3>'+(admin||oversight?'Open announcements':'My requirements')+'</h3>'+
  '<button class="btn tiny alt" data-a="nav" data-page="announcements">Show all</button></div>'+
  (deadlineRows?'<div class="home-list">'+deadlineRows+'</div>':'<p class="empty">No open announcements right now.</p>')+'</section>';
 const primary=oversight?'<button type="button" class="btn alt" data-a="nav" data-page="reports">'+ico('barChart')+'District Reports</button>':
  admin?'<button type="button" class="btn" data-a="home-new-announcement">'+ico('plus')+'New Announcement</button>':
  '<button type="button" class="btn" data-a="submit-choice">'+ico('upload')+'Submit something</button>';
 const charts=window.ITRACK_CHARTS;
 const perfectSchools=(state.onTimeSchools||[]).filter(x=>Number(x.due)>0&&Number(x.on_time)===Number(x.due));
 let chartPanel='';
 if(charts){
  if(admin||oversight){
   chartPanel='<section class="panel home-panel ch-panel"><div class="panel-head"><h3>District submissions</h3>'+
    '<button class="btn tiny alt" data-a="nav" data-page="reports">Details</button></div>'+
    charts.donut(charts.totals(report),{centerLabel:'submitted',unit:'school requirement',empty:'No announcement has required schools yet.'})+
    (state.onTimeSchools&&state.onTimeSchools.length?'<p class="ch-foot ontime-line">'+ico('checkCircle')+'<span><strong>'+perfectSchools.length+' of '+state.onTimeSchools.length+' schools</strong> sent everything on time in the last 30 days. '+
     '<button type="button" class="link-button" data-a="nav" data-page="reports">See them</button></span></p>':'')+'</section>';
  }else{
   const mineTotals={ontime:0,late:0,missed:0,waiting:0};
   for(const a of mine){
    const status=schoolStatus(a);
    if(status==='Submitted')mineTotals.ontime++;
    else if(status==='Late')mineTotals.late++;
    else if(a.deadline_at&&new Date(a.deadline_at).getTime()<nowMs)mineTotals.missed++;
    else mineTotals.waiting++;
   }
   chartPanel='<section class="panel home-panel ch-panel"><div class="panel-head"><h3>My submissions</h3></div>'+
    charts.donut(mineTotals,{centerLabel:'submitted',unit:'requirement',empty:'No requirements are assigned to your school yet.'})+'</section>';
  }
 }
 // Thank-yous for schools: everything open is done, and on-time streaks.
 let thanks='';
 if(!admin&&!oversight){
  const openMine=mine.filter(a=>a.status==='open');
  const allDone=openMine.length>0&&openMine.every(a=>schoolStatus(a)!=='Pending');
  const finished=mine.filter(a=>['Submitted','Late'].includes(schoolStatus(a)))
   .sort((x,y)=>new Date(y.deadline_at||0)-new Date(x.deadline_at||0));
  let streak=0;for(const a of finished){if(schoolStatus(a)==='Submitted')streak++;else break;}
  if(allDone){
   thanks='<section class="thanks-card" role="status">'+ico('checkCircle')+'<div><strong>All done. Thank you!</strong>'+
    '<span>Your school has sent everything that is open right now.'+(streak>=2?' That makes '+streak+' on time in a row.':'')+'</span></div></section>';
   celebrateOnce();
  }else if(streak>=2){
   thanks='<section class="thanks-card is-streak" role="status">'+ico('checkCircle')+'<div><strong>'+streak+' on time in a row</strong>'+
    '<span>Thank you for sending your requirements on time. Keep it going!</span></div></section>';
  }
 }
 const todayText=new Date().toLocaleDateString('en-PH',{weekday:'long',day:'numeric',month:'long',timeZone:'Asia/Manila'});
 const version=window.ITRACK_VERSION_CATALOG?.currentVersion;
 const footer='<nav class="home-footer" aria-label="More on this page">'+
  '<button type="button" class="link-button" data-a="nav" data-page="'+(admin?'feedback-admin':'feedback')+'">'+ico('message')+(admin?'Reports & Suggestions':'Report a problem or suggestion')+'</button>'+
  '<button type="button" class="link-button" data-a="nav" data-page="system-updates">'+ico('refresh')+'What\'s new'+(version?' · v'+esc(version):'')+'</button>'+
  (admin?'<span class="home-maint">'+ico('wrench')+'Maintenance: '+(state.maintenance.enabled?'<strong>ON</strong>':'off')+
   ' <button type="button" class="link-button" data-a="maintenance-toggle">'+(state.maintenance.enabled?'Turn off':'Turn on')+'</button></span>':'')+
  '</nav>';
 // ---- Phone: a start screen with only 2 big buttons and "All options".
 // "All options" shows the full Home as before (and a button for every page).
 const big=(action,icon,title,extra='')=>'<button type="button" class="ps-big" data-a="'+action+'"'+extra+'>'+
  '<span class="ps-big-icon" aria-hidden="true">'+ico(icon)+'</span><span>'+esc(title)+'</span></button>';
 const bigButtons=oversight?big('nav','barChart','District reports',' data-page="reports"')+big('nav','chart','Submission status',' data-page="monitoring"'):
  admin?big('home-new-announcement','plus','New announcement')+big('nav','clipboardCheck','Check submissions',' data-page="verification"'):
  big('phone-submit','megaphone','Submit a requirement')+big('send','send','Route a document');
 const firstName=String(name).replace(/^(dr|mr|mrs|ms)\.?\s+/i,'').split(/\s+/)[0]||name;
 const phoneStart='<div class="phone-start phone-only">'+
  '<p class="ps-hello">Hi, '+esc(firstName)+'</p>'+
  '<div class="ps-buttons">'+bigButtons+'</div>'+
  (!oversight?'<button type="button" class="ps-scan" data-a="scan-qr">'+ico('qr')+'<span><strong>Scan a QR code</strong><small>Open the document or transmittal on a paper</small></span></button>':'')+
  '<button type="button" class="ps-all" data-a="phone-all">All options'+(todoTotal?'<b class="ps-count" aria-label="'+todoTotal+' to do">'+todoTotal+'</b>':'')+ico('chevronRight')+'</button></div>';
 const phoneAllBar='<div class="phone-all-bar phone-only"><button type="button" class="btn alt" data-a="phone-home">'+ico('chevronLeft')+'Back</button>'+
  '<strong>All options</strong><button type="button" class="btn alt" data-mobile="more">'+ico('listChecks')+'All pages</button></div>';
 return (admin&&state.maintenance.enabled?'<div class="notice warn home-maint-on"><strong>Maintenance mode is ON.</strong> Regular users cannot use the app until you turn it off. '+
   '<button type="button" class="btn tiny" data-a="maintenance-toggle">Turn off maintenance</button></div>':'')+
  '<div class="home-wrap'+(state.phoneAll?' is-all':'')+'">'+phoneStart+phoneAllBar+'<div class="desk-only">'+
  '<section class="home-hello"><div><div class="eyebrow">'+esc(todayText)+'</div><h1>Welcome back, '+esc(name)+'</h1>'+
  '<p class="v2-role">'+esc(oversight?"OIC-PSDS · District Oversight (Read Only)":admin?"District Administrator":school)+'</p></div>'+primary+'</section>'+
  '<div class="v2-metrics">'+metricHtml+'</div>'+
  '<div class="home-grid"><div class="home-main">'+thanks+todoPanel+deadlinePanel+'</div>'+
  '<div class="home-side">'+chartPanel+(!oversight?documentNotificationPanel():'')+'</div></div>'+
  footer+'</div></div>';
}
function uploadFileButtons(f){
 if(f?.storage_status==='archived')return '<span class="small muted">Archived</span>';
 if(!f?.submission_id||f.storage_status!=='uploaded')return '';
 const name=esc(f.original_filename||'Attachment');
 return '<span class="file-open-actions"><button type="button" class="btn tiny alt iu-file-action" data-mode="view" data-kind="announcement" data-id="'+esc(f.submission_id)+'" data-name="'+name+'">View</button>'+
  '<button type="button" class="btn tiny alt iu-file-action" data-mode="download" data-kind="announcement" data-id="'+esc(f.submission_id)+'" data-name="'+name+'">Download</button></span>';
}
function uploadFileCard(f,{showAnnouncement=false,showSchool=true}={}){
 const copy=f.copy_type&&window.ITRACK_UPLOAD?.copyTag?' '+window.ITRACK_UPLOAD.copyTag(f.copy_type):'';
 const title=showSchool?(f.school_name||'District Office'):(f.original_filename||'Attachment');
 return '<div class="file-card"><div class="file-card-main"><strong>'+esc(title)+'</strong>'+
  (showAnnouncement?'<span class="file-card-ann">'+esc((f.announcement_code?f.announcement_code+' · ':'')+(f.announcement_title||''))+'</span>':'')+
  '<span class="file-card-file">'+(showSchool?esc(f.original_filename||'Attachment')+' · ':'')+'Version '+esc(f.version_number||1)+copy+'</span>'+
  '<small>Uploaded '+esc(date(f.uploaded_at))+' by '+esc(f.uploader_name||'Unknown uploader')+'</small></div>'+
  '<div class="file-card-side">'+pTag(f.verification_status||'pending')+uploadFileButtons(f)+'</div></div>';
}
function onTimePanel(){
 const all=state.onTimeSchools;
 if(!all||!all.length)return '';
 const perfect=all.filter(x=>Number(x.due)>0&&Number(x.on_time)===Number(x.due));
 return '<section class="panel ontime-panel"><div class="panel-head"><h3>On-time schools <small>last 30 days</small></h3></div>'+
  (perfect.length?'<p class="note"><strong>'+perfect.length+' of '+all.length+' schools</strong> sent every requirement that was due in the last 30 days on time. A good moment to thank them.</p>'+
   '<div class="ontime-chips">'+perfect.map(x=>'<span class="ontime-chip">'+ico('checkCircle')+'<span>'+esc(x.school_name)+'</span><small>'+esc(x.on_time)+' of '+esc(x.due)+'</small></span>').join('')+'</div>':
   '<p class="note">No school has every requirement from the last 30 days in on time yet.</p>')+'</section>';
}
let celebrated=false;
function celebrateOnce(){
 if(celebrated)return;celebrated=true;
 const today=new Date(Date.now()+8*60*60*1000).toISOString().slice(0,10);
 try{if(localStorage.getItem('srii-thanks-day')===today)return;localStorage.setItem('srii-thanks-day',today);}catch(_){return;}
 if(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)return;
 setTimeout(()=>{
  const box=document.createElement('div');box.className='confetti';box.setAttribute('aria-hidden','true');
  const colors=['#1baf7a','#eda100','#2a78d6','#e34948','#e6ab2e'];
  for(let i=0;i<28;i++){const p=document.createElement('i');p.style.left=(4+Math.random()*92)+'%';p.style.background=colors[i%colors.length];
   p.style.animationDelay=(Math.random()*0.35).toFixed(2)+'s';p.style.transform='rotate('+Math.round(Math.random()*360)+'deg)';box.append(p);}
  document.body.append(box);setTimeout(()=>box.remove(),2600);
 },350);
}
const TEMPLATE_TYPES={'.pdf':'application/pdf','.doc':'application/msword',
 '.docx':'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
 '.xls':'application/vnd.ms-excel','.xlsx':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
 '.ppt':'application/vnd.ms-powerpoint','.pptx':'application/vnd.openxmlformats-officedocument.presentationml.presentation',
 '.jpg':'image/jpeg','.jpeg':'image/jpeg','.png':'image/png'};
const templateKind=t=>{const n=String(t.file_name||'').toLowerCase();
 return /\.(docx?)$/.test(n)?'Word':/\.(xlsx?)$/.test(n)?'Excel':/\.(pptx?)$/.test(n)?'PowerPoint':/\.pdf$/.test(n)?'PDF':'Picture';};
const fileSize=b=>Number(b)>=1048576?(Number(b)/1048576).toFixed(1)+' MB':Math.max(1,Math.round(Number(b)/1024))+' KB';
/* ---- requirement checklists (requirements.js) with shared samples ---- */
const SAMPLE_BUCKET='requirement-samples';
const SAMPLE_TYPES=Object.fromEntries(Object.entries(TEMPLATE_TYPES).filter(([ext])=>!/^\.pptx?$/.test(ext)));
async function loadSamples(){
 const {data,error}=await db.rpc('i_track_requirement_samples');
 // Before database change v96 the function does not exist: show the checklists without samples.
 if(error){if(error.code==='PGRST202')state.samples=null;return;}
 state.samples=data||[];
}
// Short-lived links for PDF and picture samples, so "View" is an ordinary link.
async function signSampleUrls(key){
 const list=(state.samples||[]).filter(x=>x.doc_key===key&&!x.url&&/^(application\/pdf|image\/)/.test(x.content_type||''));
 if(!list.length)return;
 const {data}=await db.storage.from(SAMPLE_BUCKET).createSignedUrls(list.map(x=>x.file_path),3600);
 const byPath=new Map((data||[]).map(u=>[u.path,u.signedUrl]));
 list.forEach(x=>{x.url=byPath.get(x.file_path)||'';});
}
function checklistMatch(set,q){
 const head=(set.title+' '+(set.subtitle||'')).toLowerCase();
 const headHit=!!q&&head.includes(q);
 const items=set.items.map(it=>!q||headHit||(it[1]+' '+it[2]).toLowerCase().includes(q));
 return {show:!q||headHit||items.some(Boolean),items};
}
function filterChecklists(){
 const R=window.ITRACK_REQUIREMENTS;if(!R)return;
 const q=(document.getElementById('checklist-search')?.value||'').trim().toLowerCase();
 state.checklistSearch=q;let any=false;
 R.sets.forEach(set=>{
  const el=document.querySelector('.req-set[data-req-set="'+set.id+'"]');if(!el)return;
  const m=checklistMatch(set,q);
  el.hidden=!m.show;if(m.show)any=true;if(q&&m.show)el.open=true;
  el.querySelectorAll('.req-item').forEach((li,i)=>{li.hidden=!m.items[i];});
 });
 const none=document.getElementById('req-none');if(none)none.hidden=any;
}
function checklistsHtml(){
 const R=window.ITRACK_REQUIREMENTS;
 if(!R)return '<div class="notice warn">The checklists could not load. Refresh the page.</div>';
 const samples=state.samples,count=new Map();
 for(const x of samples||[])count.set(x.doc_key,(count.get(x.doc_key)||0)+1);
 const q=(state.checklistSearch||'').trim().toLowerCase();
 const sampleBtn=key=>{
  if(samples===null)return '';
  if(R.docs[key]?.personal)return '<span class="req-own" title="Each person submits their own copy, so no samples are shared">Own copy</span>';
  const n=count.get(key)||0;
  return '<button type="button" class="req-sample'+(n?' has-samples':'')+'" data-a="samples-open" data-doc="'+esc(key)+'">'+
   (n?ico('fileText')+n+' sample'+(n===1?'':'s'):ico('plus')+'Share a sample')+'</button>';
 };
 let any=false;
 const sets=R.sets.map(set=>{
  const m=checklistMatch(set,q);if(m.show)any=true;
  return '<details class="req-set" data-req-set="'+esc(set.id)+'"'+(m.show?'':' hidden')+(q&&m.show?' open':'')+'>'+
   '<summary><span class="req-head"><strong>'+esc(set.title)+'</strong>'+(set.subtitle?'<small>'+esc(set.subtitle)+'</small>':'')+'</span>'+
   '<span class="req-toggle" aria-hidden="true">'+ico('chevronDown')+'</span>'+
   '<span class="req-meta"><span class="req-chip">'+set.items.length+' documents</span><span class="req-chip is-copies">'+esc(set.copies)+'</span>'+
   (set.deadline?'<span class="req-chip is-deadline">'+ico('clock')+'Deadline: '+esc(set.deadline)+'</span>':'')+'</span></summary>'+
   '<ol class="req-list">'+set.items.map((it,i)=>'<li class="req-item"'+(m.items[i]?'':' hidden')+'><span class="req-no">'+(i+1)+'</span>'+
    '<span class="req-name">'+esc(it[1])+(it[2]?'<small>'+esc(it[2])+'</small>':'')+'</span>'+sampleBtn(it[0])+'</li>').join('')+'</ol></details>';
 }).join('');
 return '<div class="req-intro">'+ico('info')+'<p><strong>What to submit</strong> for common personnel claims. '+
  (samples===null?'':'Open <strong>samples</strong> to see how a document should look, or share yours to help others. Samples of the same document are numbered Version 1, 2, 3.')+'</p></div>'+
  '<div class="toolbar req-search"><input type="search" id="checklist-search" placeholder="Search a claim or a document, e.g. Oath of Office" value="'+esc(state.checklistSearch||'')+'" autocomplete="off"></div>'+
  '<div class="req-sets" id="req-sets">'+sets+'</div><p class="empty req-none" id="req-none"'+(any?' hidden':'')+'>No claim or document matches your search.</p>';
}
function samplesModalBody(){
 const R=window.ITRACK_REQUIREMENTS,key=state.sampleDoc,doc=R?.docs?.[key]||{label:key};
 const list=(state.samples||[]).filter(x=>x.doc_key===key).sort((a,b)=>b.version-a.version);
 const usedIn=(R?.sets||[]).filter(x=>x.items.some(i=>i[0]===key)).map(x=>x.title+(x.subtitle?' ('+x.subtitle+')':''));
 const canShare=!isOic()&&!doc.personal;
 return '<p class="sub sample-used">Needed for: '+esc(usedIn.join(' · '))+'</p>'+
  (list.length?'<div class="sample-list">'+list.map((x,i)=>{
    return '<div class="sample-row"><div class="sample-version"><strong>Version '+x.version+'</strong>'+(i===0&&list.length>1?'<span>Newest</span>':'')+'</div>'+
     '<div class="sample-main"><span class="sample-file">'+esc(x.file_name)+'</span>'+(x.note?'<span class="sample-note">'+esc(x.note)+'</span>':'')+
     '<small>Shared by '+esc(x.uploader_name)+' · '+esc(x.school_name)+' · '+esc(short(x.uploaded_at))+' · '+fileSize(x.file_size)+'</small></div>'+
     '<div class="sample-actions">'+(x.url?'<a class="btn tiny alt" href="'+esc(x.url)+'" target="_blank" rel="noopener">View</a>':'')+
     '<button type="button" class="btn tiny" data-a="sample-download" data-id="'+esc(x.id)+'">'+ico('download')+'Download</button>'+
     (x.mine||yesAdmin()?'<button type="button" class="btn tiny alt sample-remove" data-a="sample-remove" data-id="'+esc(x.id)+'">Remove</button>':'')+'</div></div>';}).join('')+'</div>':
   '<p class="empty sample-empty">No sample yet.'+(canShare?' Be the first to share one.':'')+'</p>')+
  (canShare?'<section class="sample-share"><h3>Share your sample</h3>'+
   '<p class="small muted">Cover or remove names, ID numbers, signatures and amounts first. Everyone signed in to SRII i-TRACK can open shared samples.</p>'+
   '<div class="sample-pick"><label class="btn alt sample-choose">'+ico('upload')+'Choose file<input type="file" id="sample-file" accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png" hidden></label>'+
   (window.ITRACK_SCAN?'<button type="button" class="btn alt" data-a="sample-scan">'+ico('camera')+'Scan paper</button>':'')+
   '<span class="small muted" id="sample-file-name">'+esc(state.sampleFile?state.sampleFile.name+' · '+fileSize(state.sampleFile.size):'No file chosen')+'</span></div>'+
   '<div class="field"><label for="sample-note">Short note <span class="muted">(optional)</span></label><input id="sample-note" maxlength="300" placeholder="e.g. Blank form, or a filled sample for Teacher I"></div>'+
   '<label class="sample-privacy"><input type="checkbox" id="sample-privacy"> <span>I covered or removed personal details (names, ID numbers, signatures, amounts).</span></label>'+
   '<div class="toolbar"><button type="button" class="btn" data-a="sample-share">'+ico('upload')+'Share sample</button></div></section>':'');
}
function templatesPage(){
 const R=window.ITRACK_REQUIREMENTS;
 const tab=state.templateFilterAnn?'forms':(state.templatesTab==='forms'?'forms':'checklists');
 const head='<div class="sectionhead"><div><div class="eyebrow">Requirements and forms</div><h1>Checklists &amp; Templates</h1>'+
  '<p class="sub">What to submit for common personnel claims, samples shared by co-workers, and blank forms from the District.</p></div></div>';
 const tabBtn=(id,text,n)=>'<button type="button" role="tab" class="rt-tab'+(tab===id?' is-active':'')+'" aria-selected="'+(tab===id)+'" data-a="templates-tab" data-tab="'+id+'">'+
  text+(n!=null?'<span class="rt-tab-count">'+n+'</span>':'')+'</button>';
 const tabs='<div class="rt-tabs" role="tablist" aria-label="Checklists and templates">'+
  tabBtn('checklists','Requirement checklists',R?R.sets.length:null)+tabBtn('forms','Blank forms',Array.isArray(state.templates)?state.templates.length:null)+'</div>';
 return head+tabs+(tab==='forms'?blankFormsHtml():checklistsHtml());
}
function blankFormsHtml(){
 const head='';
 if(state.templates===null)return head+'<div class="notice warn">Templates need the latest database update. Ask the person who maintains SRII i-TRACK to apply it.</div>';
 const all=state.templates||[];
 const forAnn=state.templateFilterAnn&&state.announcements.find(a=>a.id===state.templateFilterAnn);
 const list=forAnn?all.filter(t=>t.announcement_id===forAnn.id):all;
 const annOf=t=>t.announcement_id&&state.announcements.find(a=>a.id===t.announcement_id);
 const upload=yesAdmin()?'<details class="panel template-upload"'+(all.length?'':' open')+'><summary><strong>Upload a template</strong>'+
  '<span class="small muted">Word, Excel, PowerPoint, PDF or picture · up to 30 MB</span></summary>'+
  '<div class="template-form"><div class="field"><label for="tpl-title">Title</label><input id="tpl-title" maxlength="150" placeholder="e.g. SF4 Monthly Learner Movement (blank form)"></div>'+
  '<div class="field"><label for="tpl-desc">Short note <span class="muted">(optional)</span></label><textarea id="tpl-desc" maxlength="1000" rows="2" placeholder="What it is for, or how to fill it in"></textarea></div>'+
  '<div class="field"><label for="tpl-ann">For an announcement <span class="muted">(optional)</span></label><select id="tpl-ann"><option value="">Not linked to an announcement</option>'+
   state.announcements.filter(a=>['open','closed'].includes(a.status)).map(a=>'<option value="'+esc(a.id)+'">'+esc((a.announcement_code?a.announcement_code+' — ':'')+a.title)+'</option>').join('')+'</select>'+
   '<p class="small muted">Linked templates also appear next to that requirement for schools.</p></div>'+
  '<div class="field"><label for="tpl-file">File</label><input id="tpl-file" type="file" accept=".doc,.docx,.xls,.xlsx,.ppt,.pptx,.pdf,.jpg,.jpeg,.png">'+
   (window.ITRACK_SCAN?'<div class="sample-pick"><button type="button" class="btn alt" data-a="tpl-scan">'+ico('camera')+'Or scan paper with camera</button>'+
    '<span class="small muted" id="tpl-file-name">'+(state.templateFile?esc(state.templateFile.name+' · '+fileSize(state.templateFile.size)):'')+'</span></div>':'')+'</div>'+
  '<div class="toolbar"><button type="button" class="btn" data-a="template-upload">'+ico('upload')+'Upload template</button></div></div></details>':'';
 const card=t=>{const ann=annOf(t);
  return '<div class="file-card template-card" data-template-search="'+esc([t.title,t.description,t.file_name,ann?.announcement_code,ann?.title].join(' ').toLowerCase())+'">'+
   '<span class="template-kind" data-kind="'+templateKind(t)+'">'+templateKind(t)+'</span>'+
   '<div class="file-card-main"><strong>'+esc(t.title)+'</strong>'+
   (t.description?'<span class="file-card-file">'+esc(t.description)+'</span>':'')+
   (ann?'<span class="file-card-ann">For '+esc((ann.announcement_code?ann.announcement_code+' · ':'')+ann.title)+'</span>':'')+
   '<small>'+esc(t.file_name)+' · '+fileSize(t.file_size)+' · added '+esc(short(t.uploaded_at))+'</small></div>'+
   '<div class="file-card-side"><button type="button" class="btn" data-a="template-download" data-id="'+esc(t.id)+'">'+ico('download')+'Download</button>'+
   (yesAdmin()?'<button type="button" class="btn tiny alt" data-a="template-remove" data-id="'+esc(t.id)+'">Remove</button>':'')+'</div></div>';};
 return head+upload+
  (forAnn?'<div class="connected-filter-banner"><strong>Templates for '+esc((forAnn.announcement_code?forAnn.announcement_code+' · ':'')+forAnn.title)+'</strong>'+
   '<button type="button" class="btn tiny alt" data-a="templates-all">Show all templates</button></div>':'')+
  (!forAnn&&all.length>6?'<div class="toolbar template-search"><input type="search" id="template-search" placeholder="Search templates by name or announcement"></div>':'')+
  '<section class="panel"><div class="panel-head"><h3>'+(forAnn?'Templates':'All templates')+(list.length?' <span class="home-badge archive-badge">'+list.length+'</span>':'')+'</h3></div>'+
  (list.length?'<div class="file-cards" id="template-list">'+list.map(card).join('')+'</div>':
   '<p class="empty">'+(yesAdmin()?'No templates yet. Upload the first one above.':'No templates yet. The District Office will add them here.')+'</p>')+'</section>';
}
function districtReportPage(){
 if(!districtOversight())return '<div class="notice danger">District oversight access required.</div>';
 const reports=state.districtReport||[];
 const liveAnnouncements=new Set((state.announcements||[]).map(a=>a.id));
 const allUploads=(state.oversightUploads||[]).filter(f=>liveAnnouncements.has(f.announcement_id));
 const uploadAnn=state.reportUploadAnnouncement||'';
 const uploads=uploadAnn?allUploads.filter(f=>f.announcement_id===uploadAnn):allUploads;
 const showAll=state.oversightShowAllUploads||!!uploadAnn;
 const uploadRows=(showAll?uploads:uploads.slice(0,20)).map(f=>uploadFileCard(f,{showAnnouncement:!uploadAnn})).join('');
 const total=reports.reduce((sum,r)=>({
  required:sum.required+Number(r.required_schools||0),
  onTime:sum.onTime+Number(r.submitted_count||0),
  late:sum.late+Number(r.late_count||0),
  pending:sum.pending+Number(r.pending_count||0)
 }),{required:0,onTime:0,late:0,pending:0});
 const complete=total.required?Math.round(((total.onTime+total.late)/total.required)*100):0;
 const filteredReports=reports.filter(r=>{
  if(!state.reportFilter)return true;
  const count=state.reportFilter==='late'?r.late_count:state.reportFilter==='pending'?r.pending_count:
   state.reportFilter==='onTime'?r.submitted_count:r.required_schools;
  return Number(count||0)>0;
 });
 const rows=filteredReports.map(r=>{
  const required=Number(r.required_schools||0);
  const onTime=Number(r.submitted_count||0);
  const late=Number(r.late_count||0);
  const pending=Number(r.pending_count||0);
  const percent=required?Math.round(((onTime+late)/required)*100):0;
  return '<tr><td><strong>'+esc(r.announcement_code)+'</strong><div class="small muted">'+esc(r.title)+'</div></td>'+
    '<td>'+esc(short(r.deadline_at))+'</td>'+
    '<td>'+esc(required)+'</td><td>'+esc(onTime)+'</td><td>'+esc(late)+'</td>'+
    '<td>'+esc(pending)+'</td><td><strong>'+esc(percent)+'%</strong></td></tr>';
 });
 return '<div class="sectionhead"><div><div class="eyebrow">District-wide reporting</div>'+
  '<h1>District Reports</h1><p class="sub">How each announcement is going, and every file the schools uploaded. Times are in Philippine time (PHT).</p></div>'+
  '<div class="toolbar">'+(yesAdmin()?'<button type="button" class="btn" data-a="nav" data-page="feedback-admin">Reports & Suggestions</button>':'')+
  '<button class="btn alt" data-a="export-district-report"'+(!reports.length?' disabled':'')+'>'+ico('download')+'Export CSV</button></div></div>'+
  (window.ITRACK_CHARTS&&reports.length?'<section class="panel ch-panel"><div class="panel-head"><h3>Submission status</h3>'+
   '<span class="small muted">'+esc(reports.length)+' announcement'+(reports.length===1?'':'s')+' · '+esc(total.required)+' school requirements</span></div>'+
   '<div class="ch-split">'+window.ITRACK_CHARTS.donut(window.ITRACK_CHARTS.totals(reports),{centerLabel:'submitted',unit:'school requirement'})+
   '<div class="ch-split-rows"><h4>By announcement <small>Tap one to see its uploaded files</small></h4>'+
   window.ITRACK_CHARTS.stackedRows(reports,{action:'report-uploads',limit:8})+'</div></div></section>':
   '<div class="stats">'+stat('Announcements',reports.length,'Published district requests','report-stat','all')+
   stat('Completion',complete+'%','Submitted on time or late','report-stat','all')+'</div>')+
  onTimePanel()+
  '<details class="panel report-table-toggle"'+(state.reportFilter?' open':'')+'><summary><strong>Show as a table</strong><span class="small muted">Every announcement with its counts</span></summary>'+
  (state.reportFilter?'<div class="toolbar"><button type="button" class="btn tiny alt" data-a="report-stat" data-filter="all">Show All Announcements</button></div>':'')+
  table(['Announcement','Deadline','Required','On Time','Late','Pending','Completion'],rows)+
  '<p class="note">Counts are based on each school’s first securely received submission and the current official deadline.</p></details>'+
  '<section class="panel" id="report-uploads"><div class="panel-head"><h3>Uploaded files</h3>'+
  (!uploadAnn&&uploads.length>20?'<button type="button" class="btn tiny alt" data-a="oversight-toggle-uploads">'+(showAll?'Show Latest 20':'Show All ('+uploads.length+')')+'</button>':'')+
  '</div><div class="field report-upload-filter"><label for="report-upload-ann">Announcement</label><select id="report-upload-ann"><option value="">All announcements</option>'+
  reports.map(r=>'<option value="'+esc(r.announcement_id)+'"'+(r.announcement_id===uploadAnn?' selected':'')+'>'+esc((r.announcement_code?r.announcement_code+' — ':'')+r.title)+'</option>').join('')+'</select></div>'+
  '<p class="note">Every file a school uploaded, newest first, with the exact time (PHT). Previous versions are kept. Opening a file is recorded.</p>'+
  (uploads.length?'<p class="small muted file-card-count">'+esc(uploads.length)+' file'+(uploads.length===1?'':'s')+(showAll||uploads.length<=20?'':' · showing the latest 20')+'</p><div class="file-cards">'+uploadRows+'</div>':
   '<p class="empty">'+(uploadAnn?'No file has been uploaded for this announcement yet.':'No announcement attachments have been uploaded yet.')+'</p>')+'</section>';
}
function exportDistrictReport(){
 if(!districtOversight())throw new Error('District oversight access required.');
 const rows=state.districtReport||[];
 if(!rows.length)throw new Error('There are no district reports to export.');
 const csvCell=value=>{
  const content=String(value??'');
  const protectedValue=/^[=+\-@\t\r]/.test(content.trimStart())?"'"+content:content;
  return '"'+protectedValue.replaceAll('"','""')+'"';
 };
 const head=['Announcement Reference','Announcement Title','Deadline (PHT)','Required Schools','On Time','Late','Pending','Completion Percent'];
 const lines=[head.map(csvCell).join(',')];
 for(const row of rows){
  const required=Number(row.required_schools||0);
  const received=Number(row.submitted_count||0)+Number(row.late_count||0);
  lines.push([row.announcement_code,row.title,date(row.deadline_at),required,
   Number(row.submitted_count||0),Number(row.late_count||0),Number(row.pending_count||0),
   required?Math.round(received/required*100):0].map(csvCell).join(','));
 }
 const blob=new Blob(['\ufeff'+lines.join('\r\n')],{type:'text/csv;charset=utf-8'});
 const url=URL.createObjectURL(blob);
 const link=document.createElement('a');link.href=url;
 link.download='SRII_District_Compliance_Report_'+new Date().toISOString().slice(0,10)+'.csv';
 document.body.appendChild(link);link.click();link.remove();
 setTimeout(()=>URL.revokeObjectURL(url),2000);
}
function announcementPage(){
 const filter=state.connectedFilter;
 const assignedIds=new Set((state.schoolAssignments||[]).map(x=>x.announcement_id));
 const filtered=state.announcements.filter(a=>{
  if(filter==='open')return a.status==='open';
  if(['required','submitted','pending','late'].includes(filter)&&!yesAdmin()&&!isOic())
   return a.status!=='draft'&&a.status!=='cancelled'&&assignedIds.has(a.id)&&
    (filter==='required'||schoolAnnouncementStatus(a.id)===filter);
  return true;
 });
 const rows=filtered.map(a=>{
  const canManage=yesAdmin()&&a.status!=='cancelled';
  const activity=yesAdmin()?state.announcementActivity?.get(a.id):null;
  const used=activity&&(Number(activity.files)+Number(activity.records))>0;
  const actions='<button class="btn tiny alt" data-a="monitor" data-id="'+esc(a.id)+'">Monitor</button>'+
   (canManage?'<button class="btn tiny alt" data-a="edit-announcement" data-id="'+esc(a.id)+'">Edit</button>'+
    '<button class="btn tiny alt" data-a="manage-approvers" data-id="'+esc(a.id)+'">Approvers</button>'+
    '<button class="btn tiny danger" data-a="cancel-announcement" data-id="'+esc(a.id)+'">Cancel Announcement</button>':'')+
   (activity?(used?'<button class="btn tiny alt" data-a="announcement-remove" data-id="'+esc(a.id)+'">'+ico('archive')+'Archive</button>':
    '<button class="btn tiny danger" data-a="announcement-remove" data-id="'+esc(a.id)+'">'+ico('trash')+'Delete</button>'):'');
  const cancellation=a.status==='cancelled'?'<div class="announcement-cancelled-note"><strong>Cancelled '+esc(date(a.cancelled_at))+'</strong> · '+esc(a.cancellation_reason||'Cancelled by district administrator')+'</div>':'';
  return '<tr><td><span class="ann-ref">'+esc(a.announcement_code||'')+'</span>'+
   '<button type="button" class="connected-ann-title" data-a="announcement-focus" data-id="'+esc(a.id)+'">'+esc(a.title)+'</button>'+
   '<div class="small muted">'+esc(a.description||'')+'</div>'+cancellation+'</td>'+
   '<td>'+pTag(a.status)+'</td><td>'+esc(short(a.deadline_at))+'</td>'+
   '<td><div class="announcement-admin-actions">'+actions+'</div></td></tr>';
 });
 let todoPanel='';
 if(!yesAdmin()&&!isOic()){
  const sent=new Set((state.schoolSubmissions||[]).map(x=>x.assignment_id));
  const todo=(state.schoolAssignments||[]).map(x=>({asg:x,ann:state.announcements.find(a=>a.id===x.announcement_id)}))
   .filter(x=>x.ann?.status==='open'&&!sent.has(x.asg.id))
   .sort((x,y)=>new Date(x.ann.deadline_at||8.64e15)-new Date(y.ann.deadline_at||8.64e15));
  const now=Date.now();
  todoPanel='<section class="panel ann-todo"><div class="panel-head"><h3>Your school still needs to submit'+(todo.length?' <span class="home-badge">'+todo.length+'</span>':'')+'</h3></div>'+
   (todo.length?'<div class="home-list">'+todo.map(({asg,ann})=>{
    const overdue=ann.deadline_at&&new Date(ann.deadline_at).getTime()<now;
    const tpls=(state.templates||[]).filter(x=>x.announcement_id===ann.id);
    const tplButton=tpls.length===1?'<button type="button" class="btn alt" data-a="template-download" data-id="'+esc(tpls[0].id)+'">'+ico('download')+'Template</button>':
     tpls.length>1?'<button type="button" class="btn alt" data-a="templates-for" data-id="'+esc(ann.id)+'">'+ico('folder')+'Templates ('+tpls.length+')</button>':'';
    return '<div class="home-row ann-todo-row"><span class="home-row-main"><strong>'+esc(ann.title)+'</strong>'+
     '<small>'+esc((ann.announcement_code?ann.announcement_code+' · ':'')+'Due '+date(ann.deadline_at))+'</small></span>'+
     (overdue?'<span class="home-due is-overdue">Overdue</span>':'')+tplButton+
     '<button type="button" class="btn" data-a="announcement-submit" data-id="'+esc(asg.id)+'">'+ico('upload')+'Submit</button></div>';
   }).join('')+'</div>':
   '<div class="home-clear">'+ico('checkCircle')+'<div><strong>Nothing left to submit</strong><span>Your school has sent something for every open announcement.</span></div></div>')+'</section>';
 }
 return '<div class="sectionhead"><div><div class="eyebrow">District requirements</div><h1>Announcements</h1>'+
  '<p class="sub">What the District asked schools to submit, and the deadlines. To send your own letter, request or form, use <button type="button" class="link-button" data-a="send">Route a document</button>.</p></div>'+
  (yesAdmin()?'<button class="btn" data-a="new-announcement">+ New Announcement</button>':'')+'</div>'+
  todoPanel+'<div id="iu-anchor" hidden></div>'+
  (connectedFilterLabel(filter)?'<div class="connected-filter-banner"><strong>'+esc(connectedFilterLabel(filter))+' ('+filtered.length+')</strong><button type="button" class="btn tiny alt" data-a="connected-clear">Show All</button></div>':'')+
  '<div class="panel"><h3>Announcement Board</h3>'+table(['Announcement','Status','Deadline','Actions'],rows)+'</div>';
}
function monitorPage(){
 const currentAnnouncement=state.announcements.find(a=>a.id===state.selectedId);
 const isCancelledAnnouncement=currentAnnouncement?.status==='cancelled';
 const opts=state.announcements.filter(a=>a.status!=='draft').map(a=>
  '<option value="'+esc(a.id)+'"'+(a.id===state.selectedId?' selected':'')+'>'+esc(announcementName(a))+'</option>').join('');
 const n=x=>state.monitor.filter(s=>s.submission_status===x).length;
 const rows=state.monitor.filter(x=>{
  if(!state.monitorStatusFilter||state.monitorStatusFilter==='all')return true;
  if(state.monitorStatusFilter==='verified')return ['Submitted','Late'].includes(x.submission_status);
  return x.submission_status===state.monitorStatusFilter;
 }).map(x=>{
  const status=String(x.submission_status||'Pending');
  const school=state.schools.find(s=>s.name===x.school_name);
  if(!school)return '';
  const uploads=districtOversight()?state.oversightUploads.filter(f=>f.school_id===school.id):[];
  const latest=uploads[0];
  const reminded=['Pending','Returned for Correction'].includes(status)?state.lastReminders?.get(school.id):null;
  return '<button type="button" class="status-school-row" data-a="monitor-school" data-school-id="'+esc(school.id)+'" '+
   'aria-label="Open '+esc(school.name)+' — '+esc(status)+'">'+
   '<span class="status-school-name">'+esc(school.name)+
   (districtOversight()?'<small class="oversight-upload-time">'+(latest?'Latest file: '+esc(date(latest.uploaded_at))+' · '+uploads.length+' version(s)':'No file uploaded')+'</small>':'')+
   (reminded?'<small class="reminded-at">'+ico('bell')+'Reminded '+esc(date(reminded))+'</small>':'')+
   '</span>'+pTag(status)+
   '<span class="status-school-chevron" aria-hidden="true">'+ico('chevronRight')+'</span></button>';
 }).join('');
 const notYet=(state.monitor||[]).filter(x=>['Pending','Returned for Correction'].includes(x.submission_status)).length;
 const reminderBar=districtOversight()&&currentAnnouncement?.status==='open'?
  '<div class="remind-bar">'+ico('bell')+'<div><strong>'+(notYet?notYet+' school'+(notYet===1?' has':'s have')+' not sent anything yet':'Every school has sent something')+'</strong>'+
  '<span>'+(notYet?'Send a friendly reminder. It stays on their Home page until they submit.':'No reminder needed.')+'</span></div>'+
  (notYet?'<button type="button" class="btn" data-a="send-reminders">'+ico('bell')+'Remind '+notYet+'</button>':'')+'</div>':'';
 return '<div class="eyebrow">District-wide visibility</div><h1>Submission Monitoring</h1>'+
  '<p class="sub">Tap any school to view its submission status.'+
   (isAoII()?' As an approved AO II, you may submit for another school when its AO II is unavailable.':'')+
   ' Only district administrators and assigned approvers can verify submissions. File access remains restricted.</p>'+
  (yesAdmin()?'<div class="school-files-monitor-link"><button type="button" class="btn alt" data-a="nav" data-page="school-files">'+ico('paperclip')+'View All School Attachments</button></div>':'')+
  '<div class="panel"><div class="field"><label for="pick-ann">Announcement</label><select id="pick-ann"><option value="">Choose an announcement</option>'+opts+'</select></div></div>'+
  (state.selectedId?(isCancelledAnnouncement?'<div class="notice warn"><strong>Cancelled announcement.</strong> '+esc(currentAnnouncement?.cancellation_reason||'This announcement was cancelled by the district administrator.')+' New submissions are disabled; existing records are retained.</div>':'')+'<div class="stats">'+(isCancelledAnnouncement?stat('Status','Cancelled','No pending compliance required')+stat('Previously assigned schools',state.monitor.length,'Historical record','monitor-stat','all'):stat('Required Schools',state.monitor.length,'For selected announcement','monitor-stat','all')+
   stat('Verified',n('Submitted')+n('Late'),'Admin approved','monitor-stat','verified')+stat('Awaiting Review',n('Pending Verification'),'Pending approval','monitor-stat','Pending Verification')+stat('Returned',n('Returned for Correction'),'Needs correction','monitor-stat','Returned for Correction')+
   stat('Pending',n('Pending'),'Not yet submitted','monitor-stat','Pending'))+'</div>'+
   reminderBar+
   '<div class="panel"><div class="panel-head"><h3>School Status</h3>'+
   (state.monitorStatusFilter?'<button type="button" class="btn tiny alt" data-a="monitor-stat" data-filter="all">Show All Schools</button>':'')+
   '</div><div class="status-school-list">'+(rows||'<p class="empty">No schools match this status.</p>')+'</div></div>':
   '<div class="panel empty">Choose an announcement to view status.</div>')+
  '<div class="notice">Privacy: Everyone can see submission completion; file access remains restricted. Only district administrators and assigned approvers can verify submissions.</div>';
}
function monitorSchoolVisibleFilesHtml(){
 const files=state.monitorSchoolFiles||[];
 if(!files.length)return '<p class="note">No uploaded files are visible to this account for the selected school and announcement.</p>';
 return files.map(f=>
  '<div class="monitor-visible-file"><div><strong>'+esc(f.original_filename)+'</strong>'+
  '<div class="small muted">Uploaded by '+esc(f.uploader_name)+' · '+esc(f.uploader_school_name)+
  ' · '+esc(date(f.submitted_at))+' · '+esc(label(f.verification_status))+'</div></div>'+
  '<button class="btn tiny alt" type="button" data-a="monitor-open-school-file" data-id="'+esc(f.assignment_id)+'">View</button></div>'
 ).join('');
}
function monitorSchoolModal(){
 const item=state.monitorSchool;
 if(!item)return '<p class="notice">School status is not available.</p>';
 const oversightHistory=districtOversight()?(state.oversightUploads||[]).filter(f=>f.school_id===item.schoolId&&f.announcement_id===item.announcementId):[];
 const latestSchoolUpload=oversightHistory.slice().sort((a,b)=>new Date(b.uploaded_at||0)-new Date(a.uploaded_at||0))[0]||null;
 const oversightDetails=districtOversight()?state.monitorSchoolDetails:null;
 const oversightFiles=districtOversight()?'<section class="monitor-visible-files"><h4>Announcement File Upload History ('+oversightHistory.length+')</h4>'+
  '<p class="note">Upload times use Philippine time (PHT). Opening a file is recorded.</p>'+
  (oversightHistory.length?'<div class="file-cards">'+oversightHistory.map(f=>uploadFileCard(f,{showSchool:false})).join('')+'</div>':
   '<p class="note">No file attached to this announcement by this school. A submission may have been recorded without a file.</p>')+'</section>':'';
 const info='<div class="monitor-file-summary">'+
  '<div><span class="small muted">School</span><strong>'+esc(item.schoolName)+'</strong></div>'+
  '<div><span class="small muted">Submission Status</span><span id="monitor-school-current-status">'+pTag(item.status)+'</span></div>'+
  '<div><span class="small muted">Announcement</span><strong>'+esc(item.announcementName)+'</strong></div>'+
  '<div><span class="small muted">Deadline</span><strong>'+esc(date(item.deadlineAt))+'</strong></div>'+
  (districtOversight()?'<div><span class="small muted">Compliance Submitted On (PHT)</span><strong>'+esc(oversightDetails?.submitted_at?date(oversightDetails.submitted_at):'Not recorded')+'</strong></div>'+
   '<div><span class="small muted">Compliance Submitted By</span><strong>'+esc(oversightDetails?.submitted_at?oversightDetails.submitted_by_name||'Submitter name unavailable':'—')+'</strong></div>'+
   (latestSchoolUpload?'<div><span class="small muted">File Uploaded On (PHT)</span><strong>'+esc(date(latestSchoolUpload.uploaded_at))+'</strong></div>'+
    '<div><span class="small muted">File Uploaded By</span><strong>'+esc(latestSchoolUpload.uploader_name||'Uploader name unavailable')+'</strong></div>':''):'')+
  '</div>';
 const adminButton=yesAdmin()&&['Submitted','Late'].includes(item.status)?
  '<div class="toolbar"><button class="btn alt" data-a="monitor-submission" data-school-id="'+esc(item.schoolId)+'">View Uploaded Files (Admin)</button></div>':'';
 const alreadyHasSubmission=oversightHistory.length>0||
  !!oversightDetails?.submitted_at||
  (state.monitorSchoolFiles||[]).length>0||
  ['Submitted','Late','Pending Verification','Verified'].includes(item.status);
 const action=item.canSubmit?
  '<div class="panel"><h3>Submit Compliance</h3>'+
  (alreadyHasSubmission?'<p class="notice">A submission for this school and announcement is already recorded. Its files and verification history are retained. Do not mark it as submitted again; wait for review or upload a corrected version if needed.</p>':
   '<p class="note">For compliance without an attachment. Administrator verification is required.</p><button class="btn" data-a="mark-compliance" data-assignment="'+esc(item.assignmentId)+'">Mark as Submitted</button>')+
  '</div>'+ 
  '<div id="monitor-school-upload-host" data-announcement-id="'+esc(item.announcementId)+'" data-school-id="'+esc(item.schoolId)+'" data-assignment-id="'+esc(item.assignmentId)+'" data-school-name="'+esc(item.schoolName)+'"></div>'+
  '<p class="note">The actual uploader and represented school are recorded automatically. A submission requires district administrator verification; the represented school does not approve it.</p>':
  '<p class="note">'+(isOic()?(oversightHistory.some(f=>f.submission_id)?'Oversight account: you can open every uploaded file above, but not submit or verify.':'Oversight account: view status only.'):
    item.announcementOpen?'Only approved AO II accounts and district administrators can submit for another school.':
    'This announcement is closed or cancelled; new submissions are unavailable.')+'</p>';
 const existing=!isOic()&&!yesAdmin()?'<section class="monitor-visible-files"><h4>Files You Can Access</h4>'+ 
  '<div id="monitor-visible-school-uploads">'+monitorSchoolVisibleFilesHtml()+'</div></section>':'';
 return info+oversightFiles+adminButton+existing+action;
}
async function openMonitorSchool(schoolId){
 if(!active()||state.view!=='monitoring')throw new Error('Open Submission Monitoring first.');
 const school=state.schools.find(s=>s.id===schoolId);
 const ann=state.announcements.find(a=>a.id===state.selectedId);
 if(!school||!ann)throw new Error('School or announcement was not found.');
 const entry=state.monitor.find(x=>x.school_name===school.name);
 if(!entry)throw new Error('This school is not assigned to the selected announcement.');
 let assignmentId=null;
 if((yesAdmin()||isAoII())&&ann.status==='open'){
  const {data,error}=await db.rpc('i_track_status_school_upload_target',{p_announcement_id:ann.id,p_school_id:school.id});
  if(error)throw error;
  assignmentId=data?.[0]?.assignment_id||null;
 }
 state.monitorSchoolFiles=[];
 state.monitorSchoolDetails=null;
 if(districtOversight()){
  const {data,error}=await db.rpc('i_track_oversight_school_submission_details',{
   p_announcement_id:ann.id,p_school_id:school.id
  });
  if(error)throw error;
  state.monitorSchoolDetails=(data||[])[0]||null;
 }
 if(!isOic()&&!yesAdmin()){
  const {data,error}=await db.rpc('i_track_my_school_submission_documents');
  if(error)throw error;
  state.monitorSchoolFiles=(data||[]).filter(f=>f.school_id===school.id&&f.announcement_id===ann.id);
 }
 state.monitorSchool={schoolId:school.id,schoolName:school.name,announcementId:ann.id,
  announcementName:announcementName(ann),deadlineAt:ann.deadline_at,
  status:entry.submission_status||'Pending',assignmentId,
  canSubmit:!!assignmentId,announcementOpen:ann.status==='open'};
 state.modal='monitor-school';show();
}
async function openMonitorSubmission(schoolId){
 if(!yesAdmin()||!active()||state.view!=='monitoring')throw new Error('District administrator access required.');
 const school=state.schools.find(s=>s.id===schoolId);
 if(!school||!state.selectedId)throw new Error('Select an announcement and school first.');
 const ann=state.announcements.find(a=>a.id===state.selectedId);
 if(!ann)throw new Error('The announcement is no longer available.');
 // Query only the selected school and requirement. Database RLS independently
 // restricts access to active district administrators.
 const {data:assignments,error:assignmentError}=await db.from('announcement_assignments')
  .select('id').eq('announcement_id',ann.id).eq('school_id',school.id)
  .eq('obligation_status','required');
 if(assignmentError)throw assignmentError;
 if(!assignments?.length)throw new Error('No required assignment exists for this school.');
 const ids=assignments.map(a=>a.id),files=[];
 for(let offset=0;;offset+=200){
  const {data,error}=await db.from('submissions')
   .select('id,assignment_id,original_filename,content_type,file_size_bytes,first_received_at,stored_at,version_number,verification_status,verified_at,storage_status,copy_type,batch_id')
   .in('assignment_id',ids).in('storage_status',['uploaded','archived'])
   .order('first_received_at',{ascending:false}).order('id',{ascending:false})
   .range(offset,offset+199);
  if(error)throw error;
  files.push(...(data||[]));
  if(!data||data.length<200)break;
  if(offset>=9800)throw new Error('Submission history is too large to display in one panel.');
 }
 if(!files.length)throw new Error('No stored uploads were found for this school. Refresh monitoring.');
 state.monitorFiles=files.sort((a,b)=>Number(b.version_number)-Number(a.version_number)||
   new Date(b.first_received_at)-new Date(a.first_received_at));
 state.monitorDetail={schoolName:school.name,announcementName:announcementName(ann),deadlineAt:ann.deadline_at};
 state.modal='monitor-submission';show();
}
function monitorSubmissionModal(){
 if(!yesAdmin()||!state.monitorDetail)return '<div class="notice danger">District administrator access required.</div>';
 const detail=state.monitorDetail,files=state.monitorFiles||[];
 const first=files.reduce((old,f)=>!old||new Date(f.first_received_at)<new Date(old.first_received_at)?f:old,null);
 const status=first&&new Date(first.first_received_at)>new Date(detail.deadlineAt)?'Late':'Submitted';
 const newest=files[0];
 return '<div class="monitor-file-summary"><div><span class="small muted">School</span><strong>'+esc(detail.schoolName)+'</strong></div>'+
  '<div><span class="small muted">Announcement</span><strong>'+esc(detail.announcementName)+'</strong></div>'+
  '<div><span class="small muted">Current status</span>'+pTag(status)+'</div>'+
  '<div><span class="small muted">Official deadline</span><strong>'+esc(date(detail.deadlineAt))+'</strong></div>'+
  '<div><span class="small muted">First submission received</span><strong>'+esc(date(first?.first_received_at))+'</strong></div>'+
  '<div><span class="small muted">Latest upload</span><strong>'+esc(date(newest?.first_received_at))+'</strong></div></div>'+
  '<h3 class="monitor-file-heading">Uploaded Attachments ('+files.length+')</h3>'+
  '<p class="note">All submission versions are shown, newest first. Received times use Philippine time. A later revision does not change the original on-time or late status.</p>'+
  '<div class="monitor-file-list">'+files.map((f,i)=>{
   const vstatus=['verified','pending','rejected'].includes(f.verification_status)?f.verification_status:'pending';
   const name=String(f.original_filename||'Unnamed file');
   return '<section class="monitor-file-entry">'+
    '<div class="monitor-file-entry-head"><strong>Version '+esc(f.version_number)+(i===0?' · Latest':'')+'</strong>'+
    '<span class="verify-status verify-status-'+esc(vstatus)+'">'+esc(label(vstatus))+'</span></div>'+
    '<div class="monitor-file-name">'+esc(name)+(window.ITRACK_UPLOAD?.copyTag?.(f.copy_type)||'')+'</div>'+
    '<div class="monitor-file-meta"><span>Received: '+esc(date(f.first_received_at))+'</span>'+
    '<span>Stored: '+esc(date(f.stored_at))+'</span>'+
    '<span>Size: '+esc((Number(f.file_size_bytes||0)/1024).toFixed(1))+' KB</span>'+
    (f.verified_at?'<span>Reviewed: '+esc(date(f.verified_at))+'</span>':'')+'</div>'+
    reviewFileActions(f,true)+'</section>';
  }).join('')+'</div>';
}

async function loadRoutingHistory(){
 const {data,error}=await db.rpc('i_track_document_route_history');
 if(error)throw error;
 const visible=new Set(state.docs.map(d=>d.id));
 state.routeHistory=(data||[]).filter(r=>visible.has(r.document_id));
}
function documentRoutes(id){return (state.routeHistory||[]).filter(r=>r.document_id===id)
 .sort((a,b)=>new Date(a.sent_at)-new Date(b.sent_at)||String(a.route_id).localeCompare(String(b.route_id)));}
function routeState(r){
 if(!r)return {label:'Not routed',kind:'muted'};
 if(r.route_status==='received'&&!r.processed_at&&receiptFor(r.route_id))return {label:'Received (photo of stamped copy) · Awaiting action',kind:'received'};
 if(r.route_status==='withdrawn')return {label:'Delivery withdrawn',kind:'muted'};
 if(r.processed_at)return {label:'Processed · See History',kind:'received'};
 if(r.route_status==='awaiting_ack')return {label:'Not yet received',kind:'pending'};
 if(r.route_status==='received')return {label:'Receipt acknowledged · Awaiting action',kind:'received'};
 return {label:label(r.route_status),kind:'muted'};
}
function routePerson(name,office){
 return '<strong>'+esc(name||'Unnamed personnel')+'</strong><span class="small muted">'+esc(office||'District Office')+'</span>';
}
function routingOverview(d){
 const steps=documentRoutes(d.id),last=steps.at(-1);
 const division=divisionStatusForDocument(d.id);
 if(division&&division.division_status!=='received_by_sender'&&d.status!=='completed')
  return '<div class="routing-overview"><span class="routing-status routing-status-received">'+esc(divisionStageLabel(division.division_status))+'</span>'+
   '<span class="small muted">Transmittal '+esc(division.transmittal_number)+' · Routing history remains available below.</span></div>';
 const district=districtStatusForDocument(d.id);
 if(district&&d.status!=='completed')
  return '<div class="routing-overview"><span class="routing-status routing-status-received">'+
   esc(districtStageLabel(district.item_status))+'</span><span class="small muted">Transmittal '+
   esc(district.transmittal_number)+' · Full District history appears below.</span></div>';
 if(d.status==='completed')return '<div class="routing-overview"><span class="routing-status routing-status-received">Completed'+(d.completion_kind==='personal_record'?' · Personal Record':d.completion_kind==='filed_district'?' · Filed at District':d.completion_kind==='filed_division'?' · Filed at Division':d.completion_kind==='returned_owner'?' · Returned to Owner':'')+'</span><span class="small muted">Document purpose completed. Previous route cycles remain in History.</span></div>';
 if(d.status==='in_school')return '<div class="routing-overview"><span class="routing-status routing-status-received">In School</span><span class="small muted">Saved in My Documents. No recipient acknowledgment or transmittal is required. You may forward it later.</span></div>';
 if(!last)return '<div class="routing-overview"><span class="routing-status routing-status-received">No Recipient</span><span class="small muted">Use the Division Transmittals page if this document is intended for Division.</span></div>';
 const status=routeState(last);
 return '<div class="routing-overview"><span class="routing-status routing-status-'+status.kind+'">'+esc(status.label)+'</span>'+
  '<span class="small muted">'+esc(label(last.route_action))+' · '+esc(date(last.sent_at))+
  (steps.length>1?' · '+(steps.length-1)+' earlier handoff(s)':'')+'</span>'+
  '<div class="routing-people"><div><small>Sender</small>'+routePerson(last.sender_name,last.sender_office)+'</div>'+
  '<div><small>Recipient</small>'+routePerson(last.recipient_name,last.recipient_office)+'</div></div>'+
  (last.acknowledged_at?'<span class="small muted">'+(receiptFor(last.route_id)?'Received '+esc(date(last.acknowledged_at))+' · photo of the stamped copy':'Acknowledged '+esc(date(last.acknowledged_at)))+'</span>':'')+'</div>';
}
function routingTimeline(routes,approvals=[],divisionEvents=[],districtEvents=[]){
 if(!routes.length&&!approvals.length&&!divisionEvents.length&&!districtEvents.length)return '<p class="note">No routing events recorded yet.</p>';
 const events=[];
 routes.forEach((r,i)=>{
  const sender=r.sender_name||'Unknown sender',recipient=r.recipient_name||'Unknown recipient';
  const action=r.route_action==='sent'?'Document sent':r.route_action==='forwarded'?'Document forwarded':r.route_action==='returned'?'Returned for correction':label(r.route_action);
  if(r.sent_at)events.push({when:r.sent_at,title:action,who:sender,detail:'To: '+recipient+(r.recipient_office?' · '+r.recipient_office:''),note:r.route_note||''});
  const photo=r.acknowledged_at&&receiptFor(r.route_id);
  if(photo)events.push({when:r.acknowledged_at,title:'Received · photo of the stamped copy',who:photo.taken_by_name||sender,detail:'Received by: '+photo.receiver_name+(photo.receiver_position?' · '+photo.receiver_position:''),note:''});
  else if(r.acknowledged_at)events.push({when:r.acknowledged_at,title:'Receipt acknowledged',who:recipient,detail:'Received from: '+sender,note:''});
  if(r.processed_at&&!approvals.some(a=>a.route_id===r.route_id))events.push({when:r.processed_at,title:r.route_status==='withdrawn'?'Pending delivery withdrawn':i<routes.length-1?'Routing processed':'Document processing recorded',who:r.route_status==='withdrawn'?sender:recipient,detail:'Route status: '+routeState(r).label,note:''});
 });
 approvals.forEach(a=>{const route=routes.find(r=>r.route_id===a.route_id);events.push({when:a.approved_at,title:'Document approved',who:route?.recipient_name||'Assigned recipient',detail:'Approval recorded and current route closed',note:a.remarks||''});});
 const divisionTitles={created:'Division transmittal prepared',accept:'Division assignment accepted',submit:'Submitted to Division',retrieve:'Retrieved from Division',forward:'Forwarded within district',district_ack:'District receipt acknowledged',district_receive:'Received by district',final_receive:'Received by sender',lost:'Document reported lost',recover:'Document recovered',not_for_return:'Marked not for return'};
 divisionEvents.forEach(e=>{if(e.happened_at)events.push({when:e.happened_at,title:divisionTitles[e.event_type]||('Division: '+label(e.event_type)),who:e.actor_name||'District personnel',detail:'Transmittal '+(e.transmittal_number||''),note:''});});
 const districtTitles={created:'School-to-District transmittal prepared',
  submitted_for_return:'Submitted to District · For Return',filed_at_district:'Completed · Filed at District',
  ready_for_owner:'Returned from District · Ready for Owner',received_by_owner:'Final receipt confirmed',
  draft_item_removed:'Removed from draft District transmittal',rightful_owner_assigned:'Rightful owner assigned'};
 districtEvents.forEach(e=>{if(e.happened_at)events.push({when:e.happened_at,
  title:districtTitles[e.event_type]||('District: '+label(e.event_type)),
  who:e.actor_name||'School personnel',detail:'District transmittal '+(e.transmittal_number||''),note:''});});
 events.sort((a,b)=>new Date(a.when).getTime()-new Date(b.when).getTime());
 return '<ol class="routing-timeline">'+events.map((e,i)=>
  '<li class="routing-step'+(i===events.length-1?' routing-step-current':'')+'">'+
  '<div class="routing-step-head"><strong>'+esc(e.title)+'</strong><span class="small muted">'+esc(date(e.when))+'</span></div>'+
  '<div class="routing-people"><div><small>Handled by</small>'+routePerson(e.who,'')+'</div><div><small>Details</small><span>'+esc(e.detail)+'</span></div></div>'+
  (e.note?'<p class="routing-note">'+esc(e.note)+'</p>':'')+'</li>'
 ).join('')+'</ol>';
}

function schoolSubmissionDetailModal(){
 const files=(state.schoolSubmissionDocs||[]).filter(f=>f.assignment_id===state.selectedSchoolSubmission)
  .sort((a,b)=>new Date(b.submitted_at)-new Date(a.submitted_at)||b.version_number-a.version_number);
 if(!files.length)return '<p class="notice">This submission is not available to your account. Reopen My Documents to refresh.</p>';
 const first=files[0];
 const relation=first.is_my_school?'This is a submission belonging to your school.':
  first.is_my_upload?'You uploaded this on behalf of another school.':'District submission record.';
 return '<div class="monitor-file-summary">'+
  '<div><span class="small muted">School Represented</span><strong>'+esc(first.school_name)+'</strong></div>'+
  '<div><span class="small muted">Announcement</span><strong>'+esc(first.announcement_title)+'</strong></div>'+
  '<div><span class="small muted">Reference</span><strong>'+esc(first.announcement_code||'School submission')+'</strong></div>'+
  '<div><span class="small muted">Versions Visible</span><strong>'+files.length+'</strong></div></div>'+
  '<p class="notice">'+esc(relation)+' The uploader is identified on every version. Only district administrators approve or reject submissions.</p>'+
  '<div class="school-doc-versions">'+files.map(f=>{
   const preview=['application/pdf','image/jpeg','image/png','image/webp'].includes(f.content_type);
   const available=f.storage_status==='uploaded';
   const name=f.original_filename||'Unnamed submitted file';
   const data=' data-kind="announcement" data-id="'+esc(f.submission_id)+'" data-name="'+esc(name)+'"';
   const actions=available?'<div class="doc-att-actions">'+
     (preview?'<button type="button" class="btn tiny alt iu-file-action" data-mode="view"'+data+'>View</button>':'')+
     '<button type="button" class="btn tiny alt iu-file-action" data-mode="download"'+data+'>Download</button></div>':
     '<span class="small muted">Archived offline · Ask the District Administrator</span>';
   const verification=f.verification_status==='verified'?'Verified by district administrator':
      f.verification_status==='rejected'?'Returned / Rejected by district administrator':
      'Pending district administrator verification';
   return '<section class="school-doc-version"><div class="school-doc-version-head"><strong>Version '+esc(f.version_number)+'</strong>'+
     pTag(f.verification_status||'pending')+'</div>'+
    '<p class="school-doc-filename">'+esc(name)+'</p>'+
    '<p class="school-doc-credit"><strong>Uploaded by '+esc(f.uploader_name)+'</strong>'+
     ' · '+esc(f.uploader_school_name||'District Office')+'</p>'+
    '<p class="small muted">Uploaded: '+esc(date(f.submitted_at))+' · '+esc(verification)+'</p>'+actions+
    '</section>';
  }).join('')+'</div>';
}
function documentPage(){
 const routed=[...state.docs].map(d=>{
  const last=documentRoutes(d.id).at(-1);
  const division=divisionStatusForDocument(d.id);
  const district=districtStatusForDocument(d.id);
  const filterStatus=division?.division_status==='in_transmittal'?'in_transmittal':district?.item_status==='in_transmittal'?'district_draft':district?.item_status==='submitted_for_return'?'district_submitted':d.status==='in_school'?'in_school':last?.processed_at?'processed':last?.route_status||'none';
  return {when:d.created_at,markup:'<button type="button" class="compact-doc-row" data-document-row data-a="detail" data-id="'+esc(d.id)+'" '+
   'data-route-status="'+esc(filterStatus)+'" data-created="'+esc((d.created_at||'').slice(0,10))+'" '+
   'aria-label="Open files and routing history for '+esc(d.tracking_number)+' · '+esc(d.subject)+'">'+
   '<span class="compact-doc-id">'+esc(d.tracking_number)+'</span>'+
   '<span class="compact-doc-name" title="'+esc(d.subject)+'">'+esc(d.subject)+(division?'<span class="small muted doc-division-tag">'+esc(divisionStageLabel(division.division_status))+'</span>':district?'<span class="small muted doc-division-tag">'+esc(districtStageLabel(district.item_status))+'</span>':'')+'</span>'+
   '<span class="compact-doc-arrow" aria-hidden="true">'+ico('chevronRight')+'</span></button>'};
 });
 const newestSchoolFiles=new Map();
 for(const f of (state.schoolSubmissionDocs||[])){
  if(!newestSchoolFiles.has(f.assignment_id))newestSchoolFiles.set(f.assignment_id,f);
 }
 const schoolRows=[...newestSchoolFiles.values()].map(f=>{
  const id=state.compliances.find(c=>c.assignment_id===f.assignment_id)?.number||f.announcement_code||'School Submission';
  const name=f.school_name+' · '+f.announcement_title;
  return {when:f.submitted_at,markup:'<button type="button" class="compact-doc-row" data-document-row '+
   'data-a="school-submission-detail" data-id="'+esc(f.assignment_id)+'" '+
   'data-route-status="submission" data-created="'+esc((f.submitted_at||'').slice(0,10))+'" '+
   'aria-label="Open submitted files for '+esc(name)+'">'+
   '<span class="compact-doc-id">'+esc(id)+'</span>'+
   '<span class="compact-doc-name" title="'+esc(name)+'">'+esc(name)+'</span>'+
   '<span class="compact-doc-arrow" aria-hidden="true">'+ico('chevronRight')+'</span></button>'};
 });
 const fileless=(state.compliances||[]).filter(c=>!newestSchoolFiles.has(c.assignment_id)).map(c=>({
  when:c.submitted_at,markup:'<button type="button" class="compact-doc-row" data-document-row data-a="open-compliance" data-id="'+esc(c.id)+'" data-route-status="submission" data-created="'+esc((c.submitted_at||'').slice(0,10))+'">'+
  '<span class="compact-doc-id">'+esc(c.number)+'</span><span class="compact-doc-name">'+esc(c.school_name+' · '+c.announcement_title+' · '+label(c.status))+'</span><span class="compact-doc-arrow" aria-hidden="true">'+ico('chevronRight')+'</span></button>'
 }));
 const rows=[...routed,...schoolRows,...fileless].sort((a,b)=>new Date(b.when)-new Date(a.when)).map(r=>r.markup);
 return '<div class="sectionhead"><div><div class="eyebrow">Routing, files and school submissions</div><h1>My Documents</h1>'+
  '<p class="sub">One document per line. Tap a tracking number or school submission to see its files, uploader, and history.</p></div>'+
  '<div class="sectionhead-actions"><button type="button" class="btn alt" data-a="scan-qr">'+ico('qr')+'Scan QR</button>'+
  '<button class="btn" data-a="send">+ Route Document</button></div></div>'+
  '<div class="panel compact-doc-panel"><h3>Documents and School Submissions</h3>'+
  '<div class="field"><label for="document-search">Search documents</label><input id="document-search" type="search" placeholder="Tracking number, document name or school" autocomplete="off"></div>'+
  '<div class="document-filter-row"><div class="field"><label for="document-status-filter">Document status</label>'+
  '<select id="document-status-filter"><option value="">All statuses</option><option value="submission">School submissions</option>'+
  '<option value="awaiting_ack">Awaiting acknowledgment</option>'+
  '<option value="received">Acknowledged · Awaiting action</option><option value="processed">Processed</option>'+
  '<option value="in_transmittal">In Transmittal to Division</option><option value="district_draft">In District Transmittal</option><option value="district_submitted">Submitted to District</option><option value="in_school">In School</option><option value="none">No route</option></select></div>'+
  '<div class="field"><label for="document-date-filter">Created on or after</label><input id="document-date-filter" type="date"></div>'+
  '<button type="button" class="btn alt tiny" data-a="clear-document-filters">Clear Filters</button></div>'+
  '<div id="document-search-count" class="small muted" aria-live="polite"></div>'+
  '<div class="compact-doc-list">'+(rows.join('')||'<p class="empty">No documents or school submissions found.</p>')+'</div></div>';
}

function districtPage(){return window.ITRACK_DISTRICT_VIEW?.(state,{esc,date,label,proofBox,receiptBox,receiptButton,otherReturnPick,otherFrom})||'<p class="note">District transmittal module could not load. Refresh.</p>';}
function documentTypesAdminPage(){return window.ITRACK_TYPES_VIEW?.(state,{esc,date})||'<p class="note">Document Types module could not load. Refresh.</p>';}
function retrievalPage(){return window.ITRACK_RETRIEVAL_VIEW?.(state,{esc,date,label,divisionStageLabel,receiptBox,receiptButton})||'<p class="note">Retrieval module did not load. Refresh the application.</p>';}
// Documents saved for "My school" or as a record that may also go on a transmittal (v104).
async function loadOtherEligible(){
 const {data,error}=await db.rpc('i_track_transmittal_other_eligible');
 return error?[]:(Array.isArray(data)?data:[]);
}
// "Comes back?" Yes / No beside a document that is not going to the District or Division yet.
function otherReturnPick(d){
 const yes=state.otherReturn?.[d.id]??true,name='other-return-'+esc(d.id); // starts on Yes: the paper comes back to its owner
 return '<fieldset class="pick-return"><legend>Comes back to you?</legend>'+
  '<label><input type="radio" class="other-return" name="'+name+'" value="yes" data-id="'+esc(d.id)+'"'+(yes?' checked':'')+'><span>Yes, it comes back</span></label>'+
  '<label><input type="radio" class="other-return" name="'+name+'" value="no" data-id="'+esc(d.id)+'"'+(yes?'':' checked')+'><span>No, the office keeps it</span></label></fieldset>';
}
const otherFrom=d=>d.destination==='personal'?'Saved as a record':'Saved for '+(d.school_name||'the school');
function otherPicks(sel){
 const list=state.otherEligible||[];
 return [...document.querySelectorAll(sel)].map(box=>{
  const d=list.find(x=>x.id===box.value);if(!d)return null;
  return {id:d.id,return_required:(state.otherReturn?.[d.id]??true)===true};
 }).filter(Boolean);
}
function updatePickList(list){
 if(!list)return;
 const boxes=[...list.querySelectorAll('input[type="checkbox"]:not(:disabled)')];
 const on=boxes.filter(b=>b.checked).length;
 const count=list.dataset.count&&document.getElementById(list.dataset.count);
 if(count)count.textContent=on+' of '+boxes.length+' included';
 const btn=list.dataset.button&&document.getElementById(list.dataset.button);
 if(btn){btn.disabled=!on;const n=btn.querySelector('.pick-n');if(n)n.textContent='('+on+')';}
}
/* ---- proof of handover photos (proof.js draws them; this loads and saves) ---- */
const PROOF_BUCKET='proof-photos';
async function signProofs(list,bucket=PROOF_BUCKET){
 if(!list.length)return list;
 const {data}=await db.storage.from(bucket).createSignedUrls(list.map(p=>p.file_path),3600);
 const byPath=new Map((data||[]).map(u=>[u.path,u.signedUrl]));
 list.forEach(p=>{p.url=byPath.get(p.file_path)||'';});
 return list;
}
function proofBox(kind,t){
 if(!t?.id||!window.ITRACK_PROOF)return '';
 const key=kind+':'+t.id,me=state.profile?.id,st=state.proofs[key];
 const canAdd=kind==='division'?t.status!=='cancelled'&&(t.prepared_by===me||t.assigned_submitter===me||yesAdmin()):
  (t.prepared_by===me||yesAdmin());
 state.proofArgs[key]={key,kind,id:t.id,number:t.transmittal_number||t.number||'',canAdd};
 if(!st||(!st.loading&&Date.now()-(st.loadedAt||0)>45*60*1000)){
  state.proofs[key]={...(st||{}),loading:true};setTimeout(()=>loadProofs(kind,t.id),0);
 }
 return window.ITRACK_PROOF.panel({...state.proofArgs[key],st:state.proofs[key]});
}
async function loadProofs(kind,id){
 const key=kind+':'+id;let next;
 try{
  const {data,error}=await db.rpc('i_track_proof_photos',{p_kind:kind,p_transmittal:id});
  if(error)throw error;
  next={list:await signProofs(data||[]),loadedAt:Date.now()};
 }catch(e){next={list:[],loadedAt:Date.now(),error:e?.code==='PGRST202'?'unavailable':(e?.message||String(e))};}
 state.proofs[key]=next;
 const box=document.querySelector('[data-proof-box="'+CSS.escape(key)+'"]'),args=state.proofArgs[key];
 if(box&&args){const html=window.ITRACK_PROOF.panel({...args,st:next});if(html)box.outerHTML=html;else box.remove();}
}
/* ---- stamped-copy photos: a photo of the receiving copy counts as received ---- */
const RECEIPT_BUCKET='receipt-proofs';
const receiptFor=routeId=>(state.detailReceipts||[]).find(p=>p.kind==='route'&&p.target_id===routeId&&p.counted_as_receipt);
const receiptButton=(kind,id,number,receiver,cls)=>'<button type="button" class="btn '+(cls||'')+'" data-a="receipt-take" data-kind="'+esc(kind)+'" data-id="'+esc(id)+'"'+
 ' data-number="'+esc(number||'')+'" data-receiver="'+esc(receiver||'')+'">'+ico('camera')+'Photo of stamped copy</button>';
// A list of the receipt photos for some District or Division items; shows nothing until one exists.
function receiptBox(kind,key,ids,title){
 if(!ids?.length||!window.ITRACK_PROOF)return '';
 const st=state.receipts[key],sig=ids.slice().sort().join(',');
 state.receiptArgs[key]={kind,ids,title};
 if(!st||st.sig!==sig||(!st.loading&&Date.now()-(st.loadedAt||0)>45*60*1000)){
  state.receipts[key]={...(st||{}),sig,loading:true};setTimeout(()=>loadReceipts(key),0);
 }
 return receiptPanel(key);
}
function receiptPanel(key){
 const st=state.receipts[key]||{},list=st.list||[],args=state.receiptArgs[key]||{};
 if(!list.length)return '<div data-receipt-box="'+esc(key)+'" hidden></div>';
 return '<section class="proof-box receipt-box" data-receipt-box="'+esc(key)+'"><div class="proof-head"><span class="proof-icon" aria-hidden="true">'+ico('checkCircle')+'</span>'+
  '<div class="proof-title"><strong>'+esc(args.title||'Proof of receipt')+'</strong><small>Photos of the stamped or signed receiving copies.</small></div></div>'+
  window.ITRACK_PROOF.thumbs(list,key,'receipt-view')+'</section>';
}
async function loadReceipts(key){
 const args=state.receiptArgs[key];if(!args)return;
 const prev=state.receipts[key]||{};let next;
 try{
  const {data,error}=await db.rpc('i_track_receipt_photos',{p_kind:args.kind,p_targets:args.ids});
  if(error)throw error;
  next={sig:prev.sig,list:await signProofs(data||[],RECEIPT_BUCKET),loadedAt:Date.now()};
 }catch(e){next={sig:prev.sig,list:[],loadedAt:Date.now(),error:e?.message||String(e)};}
 state.receipts[key]=next;
 const box=document.querySelector('[data-receipt-box="'+CSS.escape(key)+'"]');
 if(box)box.outerHTML=receiptPanel(key);
}
const letterText=html=>{const d=document.createElement('div');d.innerHTML=String(html||'').replace(/<br>/g,' ');return (d.textContent||'').trim();};
function divisionPage(){
 const data=state.divisionData||{},ts=data.transmittals||[],items=data.items||[],people=data.people||[];
 const activeId=state.divisionSelected&&ts.some(t=>t.id===state.divisionSelected)?state.divisionSelected:ts[0]?.id;
 const t=ts.find(x=>x.id===activeId);
 const retainedItems=items.filter(i=>i.transmittal_id===activeId&&i.division_status!=='cancelled');
 const activeItems=retainedItems.filter(i=>!i.admin_removed);
 const removedItems=items.filter(i=>i.transmittal_id===activeId&&(i.division_status==='cancelled'||i.admin_removed));
 const transmittalLocked=!!t&&(!!t.dispatched_at||t.status!=='draft'||
  retainedItems.some(i=>i.submitted_at||i.division_status!=='in_transmittal'));
 const canEditDraft=!!t&&!transmittalLocked&&(t.prepared_by===state.profile.id||yesAdmin());
 const mineId=state.profile.id;
 const personName=id=>people.find(p=>p.id===id)?.name||'';
 const ownerPeople=people.filter(p=>p.id).slice().sort((a,b)=>String(a.name||'').localeCompare(String(b.name||'')));
 const ownerSelect=(selected,id,cssClass)=>'<select id="'+esc(id)+'" class="'+esc(cssClass||'')+'" aria-label="Rightful document owner">'+
  '<option value="">Select rightful owner</option>'+
  ownerPeople.map(p=>'<option value="'+esc(p.id)+'"'+(p.id===selected?' selected':'')+'>'+
   esc(p.name||'Registered personnel')+' — '+esc(p.school_name||'District Office')+'</option>').join('')+'</select>';
 const opts=people.map(p=>'<option value="'+esc(p.id)+'" '+(p.id===mineId?'selected':'')+'>'+esc(p.name)+' — '+esc(p.position||'')+'</option>').join('');
 const iAmSubmitter=!!t&&t.assigned_submitter===mineId;
 const submitterName=personName(t?.assigned_submitter)||'the assigned submitter';
 const creating=state.divisionNew||!ts.length;
 const today=new Date(Date.now()+8*60*60*1000).toISOString().slice(0,10);
 const plural=(n,word)=>n+' '+word+(n===1?'':'s');

 /* ---- my transmittals ---- */
 const itemCount=id=>items.filter(i=>i.transmittal_id===id&&i.division_status!=='cancelled'&&!i.admin_removed).length;
 const lockedOf=x=>!!x.dispatched_at||x.status!=='draft'||items.some(i=>i.transmittal_id===x.id&&(i.submitted_at||(i.division_status!=='in_transmittal'&&i.division_status!=='cancelled')));
 const stateOf=x=>x.status==='completed'?['Completed','good']:lockedOf(x)?['Handed to Division','info']:['Not yet handed over','warn'];
 const listRows=ts.map(x=>{const [text,kind]=stateOf(x);const n=itemCount(x.id);
  return '<button type="button" class="rt-item rt-pick'+(!creating&&x.id===activeId?' is-current':'')+'" data-a="division-open" data-id="'+esc(x.id)+'">'+
   '<span class="rt-item-main"><strong>'+esc(x.transmittal_number)+'</strong><small>'+plural(n,'document')+' · Prepared '+esc(date(x.created_at))+'</small></span>'+
   '<span class="tag" data-tone="'+kind+'">'+text+'</span><span class="compact-doc-arrow" aria-hidden="true">'+ico('chevronRight')+'</span></button>';}).join('');
 const myList='<section class="panel rt-panel"><div class="panel-head"><h3>My transmittals</h3>'+
  '<button class="btn'+(creating?' alt':'')+'" data-a="division-new">'+ico('plus')+'New Transmittal</button></div>'+
  (ts.length?'<div class="rt-list guide-list">'+listRows+'</div>':'<p class="empty">No transmittal yet. The steps below start your first one.</p>')+'</section>';

 /* ---- guide: one step at a time ---- */
 const has=activeItems.length>0;
 const pendingItems=activeItems.filter(i=>i.division_status==='in_transmittal');
 const allOut=has&&!pendingItems.length;
 const printed=!!state.divisionPrinted?.[activeId];
 const step=creating?1:Math.min(3,Math.max(1,Number(state.divisionStep?.[activeId])||(transmittalLocked||allOut?3:has?2:1)));
 const done=n=>!creating&&(n===1?has:n===2?(transmittalLocked||printed):allOut);
 const stepper='<ol class="guide-steps" aria-label="Steps">'+[[1,'Choose documents'],[2,'Print the forms'],[3,'Hand over']].map(([n,name])=>
  '<li><button type="button" class="guide-step'+(n===step?' is-current':'')+(done(n)?' is-done':'')+'" data-a="division-step" data-step="'+n+'"'+
  (creating&&n>1?' disabled':'')+(n===step?' aria-current="step"':'')+'><span class="guide-step-no">'+(done(n)&&n!==step?ico('check'):n)+'</span>'+
  '<span class="guide-step-name">'+name+'</span></button></li>').join('')+'</ol>';
 const pickCard=(cls,value,title,meta,checked=true)=>
  '<label class="pick-card"><input type="checkbox" class="'+cls+'" value="'+esc(value)+'"'+(checked?' checked':'')+'>'+
  '<span class="pick-tick" aria-hidden="true">'+ico('check')+'</span>'+
  '<span class="pick-main"><strong>'+esc(title)+'</strong><small>'+meta+'</small></span></label>';
 const pickBar=(countId,total,scope,on=total)=>'<div class="pick-toolbar"><span id="'+countId+'">'+on+' of '+total+' included</span>'+
  '<span class="pick-toolbar-links"><button type="button" class="link-button" data-a="pick-all" data-scope="'+scope+'">Include all</button>'+
  '<button type="button" class="link-button" data-a="pick-none" data-scope="'+scope+'">Leave all out</button></span></div>';
 const foot=(left,right)=>'<div class="guide-foot">'+(left||'<span></span>')+right+'</div>';
 const back=n=>'<button type="button" class="btn alt" data-a="division-step" data-step="'+n+'">'+ico('chevronLeft')+'Back</button>';
 const statusRow=i=>'<div class="rt-row"><div class="rt-item-main"><strong>'+esc(i.document_label)+'</strong>'+
  '<small>'+esc(i.tracking_number)+' · Returns to '+esc(i.rightful_owner_name||'the original sender')+' · '+(i.effective_return_required?'For Return':'No Return')+'</small></div>'+
  pTag(i.division_status==='received_by_sender'&&i.retrieved_from_division_at?'completed':i.division_status)+'</div>';

 let body='',head='';
 if(creating){
  const eligibleDocs=data.eligible||[],eligibleComps=data.eligible_compliances||[],others=state.otherEligible||[];
  const otherKey=others.map(d=>d.id).join(',');
  if(state.divisionOtherKey!==otherKey){state.divisionOtherPicked=new Set([...(state.divisionOtherPicked||[])].filter(id=>others.some(d=>d.id===id)));state.divisionOtherKey=otherKey;}
  const regular=eligibleDocs.length+eligibleComps.length,total=regular+others.length;
  const on=regular+others.filter(d=>state.divisionOtherPicked.has(d.id)).length;
  const ownerPick=d=>'<details class="pick-change"'+(d.default_owner_id?'':' open')+'><summary>Returns to <strong>'+esc(personName(d.default_owner_id)||'— choose a person')+'</strong> <span>Change</span></summary>'+
   ownerSelect(d.default_owner_id,'division-owner-new-'+d.id,'division-owner-choice')+'</details>';
  const docCards=eligibleDocs.map(d=>'<div class="pick-row division-owner-choice-row">'+
   pickCard('division-pick',d.id,d.subject,esc(d.tracking_number)+' · '+esc(d.document_type||'Document'))+ownerPick(d)+'</div>').join('');
  const compCards=eligibleComps.map(d=>'<div class="pick-row division-owner-choice-row">'+
   pickCard('division-compliance-pick',d.id,d.subject,esc(d.school_name)+' · '+esc(d.tracking_number))+ownerPick(d)+'</div>').join('');
  // Saved for the school or as a record: start left out; when added they go to Division and ask if they come back.
  const otherCards=others.map(d=>'<div class="pick-row pick-other division-owner-choice-row">'+
   pickCard('division-other-pick',d.id,d.subject,esc(d.tracking_number)+' · '+esc(otherFrom(d)),state.divisionOtherPicked.has(d.id))+otherReturnPick(d)+ownerPick(d)+'</div>').join('');
  head='<div class="guide-head"><div><span class="small muted">Starting a</span><strong>New transmittal</strong></div></div>';
  body=total?(regular?'<p class="guide-lead">'+plural(regular,'document')+' '+(regular===1?'is':'are')+' ready to go to Division, and '+(regular===1?'it is':'all are')+' included. <strong>Tap a document to leave it out.</strong></p>':
    '<p class="guide-lead">Nothing was routed to the Division yet. <strong>Tap a document below to add it.</strong></p>')+
   pickBar('division-pick-count',total,'#division-create-list',on)+
   '<div class="pick-list" id="division-create-list" data-count="division-pick-count" data-button="division-create-btn">'+
    (docCards?(compCards||otherCards?'<h4 class="pick-group">My documents</h4>':'')+docCards:'')+
    (compCards?'<h4 class="pick-group">Verified school submissions</h4>'+compCards:'')+
    (otherCards?'<h4 class="pick-group">Other documents you can add</h4>'+
     '<p class="pick-group-note">Saved for your school or as a record. Tap one to add it; it will then be going to the Division.</p>'+otherCards:'')+'</div>'+
   '<div class="guide-who">'+ico('user')+'<span><strong id="division-submitter-name">You</strong> will bring them to the Division Office.</span>'+
   '<details class="pick-change"><summary><span>Someone else will</span></summary><select id="division-submitter" aria-label="Who will bring them to Division">'+opts+'</select></details></div>'+
   foot('','<button class="btn" id="division-create-btn" data-a="division-create"'+(on?'':' disabled')+'>Create transmittal <span class="pick-n">('+on+')</span>'+ico('chevronRight')+'</button>'):
   '<div class="guide-empty">'+ico('inbox')+'<div><strong>Nothing to send to Division yet</strong>'+
   '<span>Documents routed to the Division and verified school submissions appear here automatically.</span></div></div>';
 }else{
  const [text,kind]=stateOf(t);
  head='<div class="guide-head"><div><span class="small muted">Transmittal</span><strong>'+esc(t.transmittal_number)+'</strong></div>'+
   '<span class="tag" data-tone="'+kind+'">'+text+'</span></div>';
  if(step===1){
   const canRule=i=>i.division_status==='in_transmittal'&&(t.prepared_by===mineId||iAmSubmitter||yesAdmin());
   const editMenu=i=>{
    const parts=[];
    if(canEditDraft)parts.push('<div class="pick-edit-owner"><label for="division-owner-edit-'+esc(i.id)+'">Returns to</label>'+
     ownerSelect(i.rightful_owner_id,'division-owner-edit-'+i.id,'division-owner-edit-select')+
     '<button class="btn tiny alt" data-a="division-owner-save" data-id="'+esc(i.id)+'">Save</button></div>');
    const buttons=[];
    if(canRule(i))buttons.push('<button class="btn tiny alt" data-a="division-item-rule" data-id="'+esc(i.id)+'" data-return="'+(i.effective_return_required?'no':'yes')+'">'+(i.effective_return_required?'Make it No Return':'Make it For Return')+'</button>');
    if(canEditDraft)buttons.push('<button class="btn tiny alt" data-a="transmittal-rename" data-id="'+esc(i.id)+'">Rename on the form</button>');
    if(canEditDraft)buttons.push('<button class="btn tiny danger" data-a="draft-remove-item" data-id="'+esc(i.id)+'">Remove</button>');
    if(buttons.length)parts.push('<div class="rt-row-actions">'+buttons.join('')+'</div>');
    return parts.length?'<details class="pick-change pick-edit"><summary><span>Edit</span></summary>'+parts.join('')+'</details>':'';
   };
   const docRows=activeItems.map(i=>'<div class="rt-row guide-doc"><div class="rt-item-main"><strong>'+esc(i.document_label)+'</strong>'+
    '<small>'+esc(i.tracking_number||'')+' · '+esc(i.document_type||'Document')+' · Returns to '+esc(i.rightful_owner_name||'the original sender')+' · '+(i.effective_return_required?'For Return':'No Return')+'</small></div>'+
    (transmittalLocked?pTag(i.division_status==='received_by_sender'&&i.retrieved_from_division_at?'completed':i.division_status):'')+editMenu(i)+'</div>').join('');
   const addable=[...(data.eligible||[]).map(d=>({kind:'document',id:d.id,title:d.subject,meta:esc(d.tracking_number)+' · '+esc(d.document_type||'Document')})),
    ...(data.eligible_compliances||[]).map(d=>({kind:'compliance',id:d.id,title:d.subject,meta:esc(d.school_name)+' · '+esc(d.tracking_number)}))];
   const otherAdd=(state.otherEligible||[]).map(d=>'<div class="rt-row other-add-row"><div class="rt-item-main"><strong>'+esc(d.subject)+'</strong><small>'+esc(d.tracking_number)+' · '+esc(otherFrom(d))+'</small></div>'+
    '<div class="rt-row-actions"><button class="btn tiny" data-a="draft-add-other" data-id="'+esc(d.id)+'">'+ico('plus')+'Add</button></div>'+otherReturnPick(d)+'</div>').join('');
   const addCount=addable.length+(state.otherEligible||[]).length;
   const addMore=canEditDraft&&addCount?'<details class="guide-add"><summary>'+ico('plus')+'Add more documents <span class="small muted">'+addCount+' available</span></summary>'+
    (addable.length?'<div class="rt-rows">'+addable.map(x=>'<div class="rt-row"><div class="rt-item-main"><strong>'+esc(x.title)+'</strong><small>'+x.meta+'</small></div>'+
    '<div class="rt-row-actions"><button class="btn tiny" data-a="draft-add-one" data-kind="'+x.kind+'" data-id="'+esc(x.id)+'">'+ico('plus')+'Add</button></div></div>').join('')+'</div>':'')+
    (otherAdd?'<h4 class="pick-group">Other documents you can add</h4><p class="pick-group-note">Saved for your school or as a record. Adding one sends it to the Division.</p><div class="rt-rows">'+otherAdd+'</div>':'')+'</details>':'';
   const removedHistory=removedItems.length?'<details class="draft-removed-history"><summary>Removed items ('+removedItems.length+')</summary>'+
    removedItems.map(i=>'<p class="small muted">'+esc(i.tracking_number)+' — '+esc(i.document_label)+
     (i.admin_removed?' (moved to recoverable Trash; original physical history retained)':' (removed before submission)')+'</p>').join('')+'</details>':'';
   body='<p class="guide-lead">'+(transmittalLocked?'These documents were handed to Division, so the list can no longer change.':
     has?'Check the list. Use <strong>Edit</strong> on a document to change who it returns to, its return rule, or to remove it.':'This transmittal has no documents yet. Add some below.')+'</p>'+
    (has?'<div class="rt-rows">'+docRows+'</div>':'')+addMore+removedHistory+
    foot('',has?'<button class="btn" data-a="division-step" data-step="2">Next: print the forms'+ico('chevronRight')+'</button>':'');
  }else if(step===2){
   const PSDS=window.ITRACK_PRINT?.ENDORSER||{name:'SHERILL E. CORTEJO, PhD',position:'School Principal II',office:'OIC, Office of the Public Schools District Supervisor'};
   const isPsds=!t.signer_name||t.signer_name===PSDS.name;
   const signerLocked=!!t.dispatched_at||!(t.prepared_by===mineId||yesAdmin());
   const sub=people.find(p=>p.id===t.assigned_submitter);
   const pe=t.print_edits||{},plain=k=>Object.prototype.hasOwnProperty.call(pe,k)?letterText(pe[k]):'';
   const bearerName=plain('bearer.name'),bearerPos=plain('bearer.position');
   const bearerSchool=Object.prototype.hasOwnProperty.call(pe,'bearer.school')?plain('bearer.school'):(t.authorized_school_name||'');
   body='<p class="guide-lead">Check and edit the endorsement and the transmittal, print them, sign them, and bring them with the documents. Printing never changes a document\'s status.</p>'+
    '<div class="sign-grid">'+
     '<div class="sign-card"><small>Transmittal is signed by</small><strong>The person bringing the documents</strong><span>'+(bearerName?esc(bearerName):'Blank, to write by hand')+'</span></div>'+
     '<div class="sign-card"><label for="trans-signer-choice"><small>Endorsement is signed by</small></label>'+
      '<select id="trans-signer-choice"'+(signerLocked?' disabled':'')+'>'+
       '<option value="psds"'+(isPsds?' selected':'')+'>OIC-PSDS · '+esc(PSDS.name)+'</option>'+
       '<option value="other"'+(!isPsds?' selected':'')+'>Someone else…</option></select>'+
      '<span class="signer-default"'+(isPsds?'':' hidden')+'>'+esc(PSDS.position)+' · '+esc(PSDS.office)+'</span>'+
      '<div class="signer-other"'+(isPsds?' hidden':'')+'>'+
       '<input id="trans-signer-name" placeholder="Full name, e.g. JUAN A. DELA CRUZ" maxlength="120" value="'+esc(isPsds?'':t.signer_name)+'"'+(signerLocked?' disabled':'')+'>'+
       '<input id="trans-signer-position" placeholder="Position, e.g. School Principal I" maxlength="120" value="'+esc(isPsds?'':t.signer_position)+'"'+(signerLocked?' disabled':'')+'>'+
       '<input id="trans-signer-office" placeholder="Office or designation" maxlength="150" value="'+esc(isPsds?'':t.signer_office)+'"'+(signerLocked?' disabled':'')+'></div>'+
      (signerLocked&&!t.dispatched_at?'<span class="small muted">Only the person who prepared this transmittal can change the signer.</span>':'')+
     '</div></div>'+
    '<fieldset class="letter-names"><legend>Names on the letters</legend>'+
     '<p class="small muted">Leave any of them blank to write it by hand after printing. You can also change any wording on the next screen.</p>'+
     '<div class="letter-names-grid">'+
      '<div class="field"><label for="letter-bearer-name">Person bringing the documents</label><input id="letter-bearer-name" maxlength="120" value="'+esc(bearerName)+'" placeholder="Blank"></div>'+
      '<div class="field"><label for="letter-bearer-position">Position</label><input id="letter-bearer-position" maxlength="120" value="'+esc(bearerPos)+'" placeholder="Blank"></div>'+
      '<div class="field"><label for="letter-bearer-school">School</label><input id="letter-bearer-school" maxlength="150" value="'+esc(bearerSchool)+'" placeholder="Blank"></div>'+
     '</div>'+
     (sub?'<button type="button" class="link-button" data-a="letter-fill-bearer">Fill in '+esc(sub.name)+'</button>':'')+
    '</fieldset>'+
    (activeItems.length?'<fieldset class="letter-names letter-doc-names"><legend>Document names on the letters</legend>'+
     '<p class="small muted">Change how each document is named on the endorsement and the transmittal. Clear a box to use the original name.</p>'+
     activeItems.map(i=>{
      const origin=state.schools.find(x=>x.id===i.school_id)?.name||'',original=origin?origin+' — '+i.document_label:i.document_label;
      const current=Object.prototype.hasOwnProperty.call(pe,'item:'+i.id)?letterText(pe['item:'+i.id]):original;
      return '<div class="field"><label for="letter-doc-'+esc(i.id)+'">'+esc(i.tracking_number||'Document')+'</label>'+
       '<input id="letter-doc-'+esc(i.id)+'" class="letter-doc-name" data-id="'+esc(i.id)+'" data-default="'+esc(original)+'" maxlength="300" value="'+esc(current)+'"></div>';
     }).join('')+'</fieldset>':'')+
    foot(back(1),'<button class="btn" data-a="division-print"'+(!has?' disabled':'')+'>'+ico('file')+'Edit and print the letters</button>')+
    '<details class="rt-more rt-more-block"><summary>More print options</summary>'+
    '<div class="field"><label for="division-print-kind">Print only one form</label><select id="division-print-kind"><option value="both" selected>Both (default)</option><option value="endorsement">Endorsement only</option><option value="transmittal">Transmittal only</option></select></div>'+
    '<div class="toolbar"><button class="btn alt" data-a="division-word"'+(!has?' disabled':'')+'>Download editable Word file</button>'+
    '<button class="btn alt" data-a="division-step" data-step="3">I already printed them'+ico('chevronRight')+'</button></div>'+
    (canEditDraft&&t.prepared_by===mineId?'<div class="field rt-reassign"><label for="division-reassign">Someone else will bring them</label><div class="toolbar"><select id="division-reassign">'+opts+'</select><button class="btn alt" data-a="division-act" data-act="reassign">Change</button></div></div>':'')+
    '</details>';
  }else{
   const handed=activeItems.filter(i=>i.division_status!=='in_transmittal');
   const adminRows=yesAdmin()&&has?'<details class="rt-more rt-more-block"><summary>Administrator: resolve a document</summary><div class="rt-rows">'+activeItems.map(i=>
    '<div class="rt-row"><div class="rt-item-main"><strong>'+esc(i.document_label)+'</strong><small>'+esc(i.tracking_number)+'</small></div><div class="rt-row-actions">'+
    '<button class="btn tiny alt" data-a="division-act" data-act="admin_received" data-id="'+esc(i.id)+'">Resolve Received</button>'+
    '<button class="btn tiny alt" data-a="division-act" data-act="lost" data-id="'+esc(i.id)+'">Lost</button>'+
    '<button class="btn tiny alt" data-a="division-act" data-act="not_for_return" data-id="'+esc(i.id)+'">Not for Return</button>'+
    (i.division_status==='lost'?'<button class="btn tiny alt" data-a="division-act" data-act="recovered" data-id="'+esc(i.id)+'">Recovered</button>':'')+
    (['lost','not_for_return','received_by_sender'].includes(i.division_status)?'<button class="btn tiny alt" data-a="division-act" data-act="correct" data-id="'+esc(i.id)+'">Correct</button>':'')+
    '</div></div>').join('')+'</div></details>':'';
   if(!has){
    body='<p class="empty">Add documents in step 1 first.</p>'+foot(back(1),'');
   }else if(allOut){
    body='<div class="guide-success">'+ico('checkCircle')+'<div><strong>All '+plural(activeItems.length,'document')+' were handed to Division.</strong>'+
     '<span>When Division returns them, pick them up in Division Retrieval. No Return documents are already complete.</span></div>'+
     '<button class="btn alt" data-a="nav" data-page="retrieval">Open Division Retrieval</button></div>'+
     '<div class="rt-rows">'+activeItems.map(statusRow).join('')+'</div>'+proofBox('division',t)+adminRows;
   }else if(iAmSubmitter){
    body=(!t.assignment_accepted_at&&t.prepared_by!==mineId?'<div class="notice warn guide-notice"><span><strong>You were asked to bring these to Division.</strong> Let the preparer know you will.</span>'+
      '<button class="btn tiny" data-a="division-act" data-act="accept">I will bring them</button></div>':'')+
     '<p class="guide-lead">After you hand the documents to the Division Office, record it here. '+
     (pendingItems.length>1?'<strong>All '+pendingItems.length+' are included</strong>; leave out any that you did not hand over yet.':'')+'</p>'+
     (pendingItems.length>1?pickBar('division-handover-count',pendingItems.length,'#division-handover-list'):'')+
     '<div class="pick-list" id="division-handover-list" data-count="division-handover-count" data-button="division-handover-btn">'+
      pendingItems.map(i=>pickCard('division-handover-pick',i.id,i.document_label,esc(i.tracking_number)+' · '+(i.effective_return_required?'For Return':'No Return, completes once handed over'))).join('')+'</div>'+
     foot('<label class="guide-date">Date handed over<input type="date" id="division-handover-date" value="'+today+'" max="'+today+'"></label>',
      '<button class="btn" id="division-handover-btn" data-a="division-handover">'+ico('check')+'Record handover <span class="pick-n">('+pendingItems.length+')</span></button>')+
     proofBox('division',t)+
     (handed.length?'<h4 class="pick-group">Already handed over</h4><div class="rt-rows">'+handed.map(statusRow).join('')+'</div>':'')+adminRows;
   }else{
    body='<div class="notice guide-notice"><span><strong>'+esc(submitterName)+'</strong> will bring these to Division and records the handover on their own account.</span></div>'+
     '<div class="rt-rows">'+activeItems.map(statusRow).join('')+'</div>'+proofBox('division',t)+adminRows;
   }
  }
 }
 const guide='<section class="panel guide">'+head+stepper+'<div class="guide-body">'+body+'</div></section>';
 const adminTools=yesAdmin()?'<details class="panel rt-panel"><summary><strong>Administrator: search and resolve any document</strong></summary>'+
  '<p class="note">Search any tracking number or document title. A written reason is required for manual changes.</p><div class="toolbar"><input id="division-admin-query" placeholder="Tracking number or document name" value="'+esc(state.divisionQuery||'')+'"><button class="btn alt" data-a="division-admin-search">Search</button></div>'+
  table(['Tracking #','Document','Status','Resolution'],(state.divisionSearchResults||[]).map(d=>'<tr><td>'+esc(d.tracking_number)+'</td><td>'+esc(d.subject)+'</td><td>'+esc(d.resolution||d.status)+'</td><td>'+(['received','lost','not_for_return','recovered','corrected'].map(a=>'<button class="btn tiny alt" data-a="division-admin-resolve" data-id="'+esc(d.id)+'" data-act="'+a+'">'+esc(label(a))+'</button>').join(' '))+'</td></tr>'))+'</details>':'';
 return '<div class="sectionhead"><div><div class="eyebrow">Physical document custody</div><h1>Division Transmittals</h1>'+
  '<p class="sub">The app guides you through three steps: choose the documents, print the forms, then record the handover.</p></div></div>'+
  myList+guide+adminTools;
}
function divisionPrintHtml(t,items,qrImage=''){
 const sorted=[...items].sort((a,b)=>String(a.document_type||'').localeCompare(String(b.document_type||''))||String(state.schools.find(s=>s.id===a.school_id)?.name||'').localeCompare(String(state.schools.find(s=>s.id===b.school_id)?.name||''))||String(a.tracking_number).localeCompare(String(b.tracking_number)));let heading='';const rows=sorted.map((i,n)=>{const section=(i.document_type||'Document')+' — '+(state.schools.find(s=>s.id===i.school_id)?.name||'School');const head=section===heading?'':'<tr><th colspan="4" style="background:#eee;text-align:left">'+esc(section)+'</th></tr>';heading=section;return head+'<tr><td>'+(n+1)+'</td><td>'+esc(i.tracking_number)+'</td><td>'+esc(i.document_label)+'</td><td>'+esc(i.division_status)+'</td></tr>';}).join('');
 return '<!doctype html><html><head><meta charset="utf-8"><title>'+esc(t.transmittal_number)+'</title><style>body{font:14px Arial;padding:30px}table{border-collapse:collapse;width:100%}td,th{border:1px solid #777;padding:9px}h1{color:#173e88}</style></head><body><h1>SRII i-TRACK — Division Transmittal</h1><h2>'+esc(t.transmittal_number)+'</h2><p>Prepared: '+esc(date(t.created_at))+'</p><p>QR / Live checklist link: '+esc(location.origin+location.pathname+'?view=division&transmittal='+encodeURIComponent(t.id))+'</p><table><tr><th>#</th><th>Tracking Number</th><th>Document</th><th>Status</th></tr>'+rows+'</table><p>Received by: _______________________ Date: ______________</p></body></html>';
}

function approvalPage(){
 if(!yesAdmin())return '<div class="notice danger">Administrator access required.</div>';
 const emailById=new Map(state.accountEmails.map(r=>[r.user_id,r]));
 const removedCount=state.profiles.filter(p=>p.account_status==='deleted').length;
 const rows=state.profiles.filter(p=>(state.showRemovedAccounts||p.account_status!=='deleted')&&(state.connectedFilter!=='pending'||p.account_status==='pending')).map(p=>{
  const oversight=p.role==='oic_psds';
  const school=oversight?'District Office (no school)':state.schools.find(s=>s.id===(p.school_id||p.requested_school_id))?.name||'Unassigned';
  const pending=p.account_status==='pending';
  const canReview=pending&&(!oversight||isMain());
  const emailRecord=emailById.get(p.id),email=emailRecord?.email||'';
  const canAssist=(p.role!=='main_admin'&&p.id!==state.session?.user?.id)&&
    (p.role!=='backup_admin'||isMain())&&(!oversight||isMain());
  const actions=[];
  if(canReview){
   actions.push('<button class="btn tiny" data-a="account-approve" data-id="'+esc(p.id)+'">Approve</button>');
   actions.push('<button class="btn tiny danger" data-a="reject" data-id="'+esc(p.id)+'">Reject</button>');
  }else if(pending&&oversight){
   actions.push('<span class="small muted">Main Administrator approval only</span>');
  }
  if(isMain()&&p.account_status==='active'&&p.role!=='main_admin'&&p.role!=='oic_psds')
   actions.push('<button class="btn tiny alt" data-a="backup" data-id="'+esc(p.id)+'" data-enable="'+(p.role==='backup_admin'?'false':'true')+'">'+
   (p.role==='backup_admin'?'Remove Backup':'Make Backup')+'</button>');
  const canDelete=(p.account_status!=='deleted'&&p.role!=='main_admin'&&p.id!==state.session?.user?.id)&&
    (isMain()||p.role==='school_user');
  if(canDelete)actions.push('<button type="button" class="btn tiny danger" data-a="admin-delete-user" data-id="'+esc(p.id)+'">Delete User</button>');
  if(canAssist&&email&&p.account_status!=='deleted'){
   actions.push('<button type="button" class="btn tiny alt" data-a="admin-password-reset" data-id="'+esc(p.id)+'">Send Password Reset</button>');
   if(emailRecord?.email_confirmed===false)
    actions.push('<button type="button" class="btn tiny alt" data-a="admin-email-confirmation" data-id="'+esc(p.id)+'">Resend Verification</button>');
  }
  const roleLabel=oversight?'OIC-PSDS · Read Only':label(p.role);
  const emailStatus=p.account_status==='deleted'?'<span class="small muted">Account access removed</span>':emailRecord?.email_confirmed===true?'<span class="account-email-state is-confirmed">Email verified</span>':
     emailRecord?.email_confirmed===false&&p.account_status==='active'?'<span class="account-email-state is-unconfirmed">Approved — Email verification pending</span>':
     emailRecord?.email_confirmed===false?'<span class="account-email-state is-unconfirmed">Email verification pending</span>':
     '<span class="small muted">Email status unavailable</span>';
  return '<tr><td><strong>'+esc(p.display_name||'Unnamed user')+'</strong>'+
   '<div class="small muted">'+esc(p.position_title||'')+'</div></td>'+
   '<td>'+esc(school)+'</td><td>'+pTag(p.account_status)+'</td>'+
   '<td>'+esc(roleLabel)+'</td><td><div class="account-email">'+
     (email?'<span>'+esc(email)+'</span>':'<span class="small muted">Email unavailable</span>')+
     emailStatus+'</div></td>'+
   '<td><div class="actionbuttons account-recovery-actions">'+actions.join('')+'</div></td></tr>';
 });
 return '<div class="eyebrow">Administrator controls</div><h1>Account Approvals</h1>'+
  '<p class="sub">Approve personnel, check who is awaiting email verification, or send a password-reset link. Resetting a password preserves all documents and account history. The Main Administrator approves OIC-PSDS accounts.</p>'+
  '<div class="notice"><strong>Looking for school announcement submissions?</strong> This page approves personnel accounts only. Open <button type="button" class="btn tiny alt" data-a="nav" data-page="verification">Submission Verification</button> to review pending reports from every announcement.</div>'+
  '<div class="notice warn"><strong>Approval and email verification are separate.</strong> An approved account marked “Email verification pending” cannot sign in until the user verifies their email. Use <strong>Resend Verification</strong> to request a fresh link if the previous one expired. Do not delete or recreate the account.</div>'+
  '<div class="notice">Delete User removes SRII i-TRACK access and retains the historical account ID, document routing, uploader attribution, and all Google Drive files. It does not erase the underlying Supabase Auth login record or free the email address. Do not use Delete User for forgotten passwords.</div>'+
  (state.connectedFilter==='pending'?'<div class="connected-filter-banner"><strong>Pending account approvals</strong><button class="btn tiny alt" data-a="connected-clear">Show All Accounts</button></div>':'')+
  '<div class="account-delete-toolbar"><button type="button" class="btn alt tiny" data-a="toggle-removed-users">'+
   (state.showRemovedAccounts?'Hide Deleted Accounts':'Show Deleted Accounts ('+removedCount+')')+'</button></div>'+
  '<div class="toolbar"><button type="button" class="btn alt" data-a="admin-set-display-name">Set My Official Display Name</button></div>'+
  (state.profile.display_name?'':'<div class="notice warn">Your administrator profile needs an official display name so earlier activity can be attributed accurately.</div>')+
  '<div class="panel">'+table(['Name','School / Office','Status','Role','Email verification','Actions'],rows)+'</div>'+
  '<section class="panel"><h3>Registration Email Queue</h3>'+
  '<p class="note">Waiting-list tickets are not registered accounts and cannot be approved here. These are estimated two-per-hour signup windows, not confirmed email deliveries. The provider email quota is also used for password resets and other messages.</p>'+
  table(['Queue #','Applicant / Email','School','Status','Estimated Time (PHT)','Recovery'],
  state.adminRegistrationQueue.map(q=>{
   const current=String(q.queue_status||'waiting');
   const status=current==='waiting'&&new Date(q.ready_at)<=new Date()?'Ready to register':label(current);
   return '<tr><td><strong>#'+esc(q.queue_number)+'</strong></td>'+
    '<td><strong>'+esc(q.full_name)+'</strong><div class="small muted">'+esc(q.email)+'</div></td>'+
    '<td>'+esc(q.school_name)+'</td>'+
    '<td>'+esc(status)+'</td>'+
    '<td>'+esc(date(q.ready_at))+'</td>'+
    '<td>'+((['waiting','claimed'].includes(current)&&Number.isFinite(Date.parse(q.ready_at))&&Date.parse(q.ready_at)+30*60000>Date.now())?
    '<button type="button" class="btn tiny alt" data-a="queue-admin-reissue" data-queue-number="'+esc(q.queue_number)+'">Reissue Private Link</button>':'—')+'</td></tr>';
  }))+'</section>';
}

function documentControlPage(){
 if(!isMain())return '<div class="notice danger">Only the Main Administrator can access Document Control.</div>';
 const data=state.docAdminData||{},docs=data.documents||[];
 const scope=state.docAdminScope||'active';
 const search=state.docAdminSearch||'';
 const scopeButtons=[['active','Active Documents'],['trash','Recoverable Trash'],['all','All Documents']].map(([id,name])=>
  '<button type="button" class="btn tiny '+(scope===id?'':'alt')+'" data-a="doc-control-scope" data-scope="'+id+'">'+name+'</button>').join('');
 const sampleCandidates=docs.filter(d=>!d.admin_removed_at&&/^\s*(sample|test|trial)(\s|$)/i.test(d.subject||''));
 const rows=docs.map(d=>{
  const removed=!!d.admin_removed_at;
  return '<div class="doc-control-item"><div class="doc-control-item-body">'+
   '<div><strong>'+esc(d.tracking_number)+'</strong> '+pTag(removed?'removed':d.status)+'</div>'+
   '<h4>'+esc(d.subject||'Untitled document')+'</h4>'+
   '<p class="small muted">'+esc(d.document_type||'Document')+' · '+esc(d.school_name||'District Office')+
   ' · Uploaded by '+esc(d.uploader_name||'Unknown')+'</p>'+
   '<p class="small muted">Created '+esc(date(d.created_at))+
   ' · '+Number(d.route_count||0)+' routing step(s) · '+Number(d.file_count||0)+' attachment(s)'+
   ' · '+Number(d.division_count||0)+' Division transmittal item(s)'+
   ' · '+Number(d.district_count||0)+' District transmittal item(s)</p>'+
   (removed?'<p class="small muted"><strong>In Trash since '+esc(date(d.admin_removed_at))+'</strong> · '+esc(d.admin_removed_reason||'Reason not recorded')+'</p>':'')+
   '</div><div class="doc-control-item-actions">'+
   '<button type="button" class="btn tiny '+(removed?'alt danger':'danger')+'" data-a="doc-control-open" data-id="'+esc(d.id)+'">'+
   (removed?'Review & Restore':'Review & Remove')+'</button></div></div>';
 }).join('');
 const target=state.docAdminTarget ? docs.find(d=>d.id===state.docAdminTarget):null;
 const action=target?.admin_removed_at?'restore':'remove',isRemove=action==='remove';
 const phrase=target?(isRemove?'REMOVE ':'RESTORE ')+target.tracking_number:'';
 const warnings=target?
  '<ul><li>Confirm this is the correct tracking number, title and school.</li>'+
  '<li>Related route history, transmittals, and uploaded attachments remain preserved for audit purposes.</li>'+
  '<li>Removal hides this record from the active document register. It does not erase physical custody records or Drive files.</li></ul>':'';
 const checks=target?(isRemove?[
   'I verified the tracking number, title, and school.',
   'I checked the number of attachments and linked transmittal records.',
   'I understand this is a reversible administrative removal, not permanent erasure.'
 ]:[
   'I understand that restoring the document makes it visible in normal document lists again.'
 ]).map((v,i)=>'<label class="doc-control-check"><input type="checkbox" class="doc-control-check-input" value="'+i+'"> '+esc(v)+'</label>').join(''):'';
 const selectedSamples=docs.filter(d=>state.docAdminSampleIds.includes(d.id));
 const samplePhrase='MOVE '+selectedSamples.length+' SAMPLES TO TRASH';
 const sampleDialog=state.docAdminSampleMode?
  '<div class="doc-control-backdrop"><section class="doc-control-dialog" role="dialog" aria-modal="true" aria-labelledby="sample-removal-title">'+
  '<div class="doc-control-dialog-head"><h3 id="sample-removal-title">Batch Sample Cleanup · Step '+state.docAdminSampleStage+' of 2</h3>'+
  '<button type="button" class="btn tiny alt" data-a="doc-sample-close">Cancel</button></div>'+
  '<div class="doc-control-dialog-body"><p><strong>'+selectedSamples.length+' clearly labeled sample/test documents</strong> will be moved to recoverable Trash.</p>'+
  (state.docAdminSampleStage===1?
   '<p class="note">Review every title below and check each one individually before continuing. This does not delete attached files or physical tracking history.</p>'+
   '<div class="doc-control-checks">'+selectedSamples.map(d=>
    '<label class="doc-control-check"><input type="checkbox" class="doc-sample-pick" value="'+esc(d.id)+'"> '+
    '<span><strong>'+esc(d.tracking_number)+'</strong> · '+esc(d.subject)+' · '+esc(d.school_name||'District Office')+'</span></label>').join('')+
   '<hr><label class="doc-control-check"><input type="checkbox" class="doc-sample-warning"> I have reviewed all selected sample document titles and their schools.</label>'+
   '<label class="doc-control-check"><input type="checkbox" class="doc-sample-warning"> I understand attachments and historical transmittals will remain saved.</label>'+
   '<label class="doc-control-check"><input type="checkbox" class="doc-sample-warning"> I understand this action is recoverable and will be audited.</label></div>'+
   '<button class="btn" type="button" data-a="doc-sample-next">All Reviewed — Next Step</button>':
   '<p class="note">Type the exact phrase <strong>'+esc(samplePhrase)+'</strong> and provide a reason.</p>'+
   '<div class="field"><label for="doc-sample-phrase">Exact confirmation phrase</label><input id="doc-sample-phrase" autocomplete="off" placeholder="'+esc(samplePhrase)+'"></div>'+
   '<div class="field"><label for="doc-sample-reason">Administrative reason (15–1000 characters)</label>'+
   '<textarea id="doc-sample-reason" rows="3" maxlength="1000" placeholder="Explain why these sample records should be removed from active lists"></textarea></div>'+
   '<button type="button" class="btn danger" data-a="doc-sample-execute">Confirm Sample Cleanup</button>')+
  '</div></section></div>':'';
 const dialog=target?
  '<div class="doc-control-backdrop"><section class="doc-control-dialog" role="dialog" aria-modal="true" aria-labelledby="doc-control-dialog-title">'+
  '<div class="doc-control-dialog-head"><h3 id="doc-control-dialog-title">'+(isRemove?'Remove Document':'Restore Document')+' · Step '+state.docAdminStage+' of 2</h3>'+
  '<button type="button" class="btn tiny alt" data-a="doc-control-close">Cancel</button></div>'+
  '<div class="doc-control-dialog-body"><p><strong>'+esc(target.tracking_number)+'</strong> · '+esc(target.subject)+'</p>'+
  '<p class="small muted">'+esc(target.school_name||'District Office')+' · '+esc(target.uploader_name||'')+'</p>'+
  (state.docAdminStage===1?
    warnings+'<div class="doc-control-checks">'+checks+'</div>'+
    '<button type="button" class="btn" data-a="doc-control-next">I Understand — Next Step</button>':
    '<p class="note">For protection, type the exact tracking number and confirmation phrase. A written reason is required.</p>'+
    '<div class="field"><label for="doc-control-tracking">Type exact tracking number</label><input id="doc-control-tracking" autocomplete="off" placeholder="'+esc(target.tracking_number)+'"></div>'+
    '<div class="field"><label for="doc-control-phrase">Type exact phrase: <strong>'+esc(phrase)+'</strong></label><input id="doc-control-phrase" autocomplete="off" placeholder="'+esc(phrase)+'"></div>'+
    '<div class="field"><label for="doc-control-reason">Reason for this '+(isRemove?'removal':'restoration')+' (minimum 15 characters)</label>'+
    '<textarea id="doc-control-reason" rows="3" maxlength="1000" placeholder="Explain why this administrative action is necessary"></textarea></div>'+
    '<button type="button" class="btn danger" data-a="doc-control-execute">'+(isRemove?'Confirm Move to Trash':'Confirm Restore Document')+'</button>')+
  '</div></section></div>':'';
 return '<div class="sectionhead"><div><div class="eyebrow">Main Administrator · Restricted</div><h1>Document Control & Recoverable Trash</h1>'+
 '<p class="sub">Manage any district document with a recorded administrator action. Original tracking numbers, attachments, transmittals, and routing history remain preserved.</p></div></div>'+
 '<section class="panel"><h3>Protected Management</h3>'+
 '<div class="notice warn">The system deliberately does not offer one-click permanent deletion. Only the Main Administrator can move a document to Trash or restore it; every action requires an exact confirmation phrase and a reason.</div>'+
 '<div class="toolbar">'+scopeButtons+'</div>'+
 (sampleCandidates.length?'<div class="notice"><strong>'+sampleCandidates.length+' clearly labeled sample/test documents found.</strong> '+
 '<button type="button" class="btn tiny alt" data-a="doc-sample-open">Review Sample Cleanup</button>'+
 '<p class="small muted">Only titles beginning with Sample, Test, or Trial are included. You must approve every document individually in the next screen.</p></div>':'')+
 '<div class="toolbar"><input type="search" id="doc-control-search" placeholder="Search tracking number or document title" value="'+esc(search)+'">'+
 '<button type="button" class="btn alt" data-a="doc-control-search">Search</button></div>'+
 '<p class="small muted">'+Number(data.total_matching||0)+' matching document(s) · Showing up to 200 most recent records in this view</p>'+
 '<div class="doc-control-list">'+(rows||'<p class="note">No documents match the current search.</p>')+'</div></section>'+
 '<section class="panel"><h3>Test Announcements Are Separate</h3>'+
 '<p class="note">Sample or system-test announcements are managed in the Announcements module, not Document Trash. Cancel those notices to stop new submissions while preserving any real uploaded records and response history.</p>'+
 '<button type="button" class="btn alt" data-a="nav" data-page="announcements">Review Announcements</button></section>'+
 (state.docAdminSampleMode?sampleDialog:dialog);
}

function archivePage(){
 const head='<div class="sectionhead"><div><div class="eyebrow">Administrator controls</div><h1>Archive</h1>'+
  '<p class="sub">Announcements you archived or deleted. Nothing here is erased: files stay in Google Drive, every record is kept, and you can restore any of them.</p></div></div>';
 if(!yesAdmin())return head+'<div class="notice danger">District administrator access required.</div>';
 const list=state.archivedAnnouncements;
 if(list===null)return head+'<div class="notice warn">The archive needs the latest database update. Ask the person who maintains SRII i-TRACK to apply it.</div>';
 const all=list||[];
 const plural=(n,word)=>n+' '+word+(n===1?'':'s');
 const card=x=>{
  const open=state.archiveOpenId===x.id;
  const files=(state.archiveFiles||{})[x.id];
  const counts=[Number(x.files)?plural(Number(x.files),'file'):'',Number(x.records)?plural(Number(x.records),'submission record'):''].filter(Boolean).join(' · ');
  return '<div class="archive-item"><div class="file-card"><div class="file-card-main">'+
   '<strong>'+esc((x.announcement_code?x.announcement_code+' · ':'')+x.title)+'</strong>'+
   '<span class="file-card-file">'+(x.archive_kind==='removed'?'Deleted':'Archived')+' '+esc(date(x.archived_at))+' by '+esc(x.archived_by_name)+(counts?' · '+esc(counts):'')+'</span>'+
   (x.archive_reason?'<small>Reason: '+esc(x.archive_reason)+'</small>':'')+'</div>'+
   '<div class="file-card-side">'+
    (Number(x.files)?'<button type="button" class="btn tiny alt" data-a="archive-files" data-id="'+esc(x.id)+'">'+(open?'Hide files':'Show files')+'</button>':'')+
    '<button type="button" class="btn tiny" data-a="announcement-restore" data-id="'+esc(x.id)+'">'+ico('refresh')+'Restore</button></div></div>'+
   (open?'<div class="archive-files">'+(files===undefined?'<p class="note">Loading files…</p>':
     files.length?'<div class="file-cards">'+files.map(f=>uploadFileCard(f)).join('')+'</div>':'<p class="note">No files.</p>')+'</div>':'')+
   '</div>';
 };
 const section=(title,note,items,empty)=>'<section class="panel"><div class="panel-head"><h3>'+title+(items.length?' <span class="home-badge archive-badge">'+items.length+'</span>':'')+'</h3></div>'+
  '<p class="note">'+note+'</p>'+(items.length?'<div class="archive-list">'+items.map(card).join('')+'</div>':'<p class="empty">'+empty+'</p>')+'</section>';
 return head+
  section('Archived announcements','They had files or submission records. Opening a file here is recorded, as everywhere else.',all.filter(x=>x.archive_kind==='archived'),'Nothing archived.')+
  section('Deleted announcements','No school had sent anything for them.',all.filter(x=>x.archive_kind==='removed'),'Nothing deleted.');
}
/* ---- Route a document: attachments stack up, with the same tools as the upload panels:
   camera that stays open, pictures over 2 MB made smaller, pictures into one PDF,
   help when over 30 MB. Kept in state so the list survives a redraw. ---- */
const ROUTE_LIMIT=30*1024*1024;
/* Route a document: first "Where is it going?", then only the fields that
   place needs. The hidden radios keep the form's destination value. */
const ROUTE_PLACES={
 district:{name:'District office',icon:'building',who:'Give it to someone at the District?',
  note:'Leave it blank if you will bring it with a District transmittal (Send papers to the District).'},
 division:{name:'Division office',icon:'send',who:'',
  note:''},
 school:{name:'My school',icon:'school',who:'Give it to',
  note:'They see it in i-TRACK. Leave it blank to just save it in your school records.'},
 personal:{name:'Just a record for myself',icon:'folder',who:'',note:''}
};
function routeRecipientOptions(dest){
 const me=state.session?.user?.id;
 const mySchool=state.schools.find(x=>x.id===state.profile?.school_id)?.name||'';
 const people=(state.recipients||[]).filter(x=>x.user_id!==me);
 const first=dest==='district'?'District Office':dest==='school'?mySchool:'';
 const opt=x=>'<option value="'+esc(x.user_id)+'">'+esc(x.display_name)+(x.school_name&&x.school_name!==first?' · '+esc(x.school_name):'')+'</option>';
 const blank='<option value="">'+(dest==='district'?'No one, I will bring it with a transmittal':dest==='school'?'No one, just save it':'No one')+'</option>';
 if(!first)return blank+people.map(opt).join('');
 const top=people.filter(x=>x.school_name===first),rest=people.filter(x=>x.school_name!==first);
 if(!top.length)return blank+people.map(opt).join('');
 return blank+(top.length?'<optgroup label="'+esc(first)+'">'+top.map(opt).join('')+'</optgroup>':'')+
  (rest.length?'<optgroup label="Others">'+rest.map(opt).join('')+'</optgroup>':'');
}
function routeSubmitLabel(dest,recipient){
 if(recipient)return 'Send';
 return dest==='district'?'Save for the District':dest==='division'?'Save for the Division':dest==='personal'?'Save record':'Save';
}
function setRouteDest(dest){
 const form=document.getElementById('form-doc');if(!form)return;
 state.routeDest=dest||null;
 const place=ROUTE_PLACES[dest];
 const submit=document.getElementById('doc-submit-btn');
 const tip=document.querySelector('.route-type-suggestion');
 if(!place){
  delete form.dataset.dest;if(submit)submit.hidden=true;if(tip)tip.hidden=true;
  form.querySelector('.route-where-btn')?.focus();return;
 }
 form.dataset.dest=dest;
 const radio=form.querySelector('input[name="destination"][value="'+dest+'"]');if(radio)radio.checked=true;
 form.querySelector('.route-going-name').textContent=place.name;
 form.querySelector('.route-going-icon').innerHTML=ico(place.icon);
 const who=form.querySelector('#doc-recipient');
 if(who){
  const keep=who.value;
  who.innerHTML=routeRecipientOptions(dest);
  if(place.who&&keep&&who.querySelector('option[value="'+CSS.escape(keep)+'"]'))who.value=keep;
  if(!place.who)who.value='';
 }
 form.querySelector('.route-recipient-label').textContent=place.who||'Give it to';
 form.querySelector('.route-recipient-note').textContent=place.note;
 if(submit){submit.hidden=false;submit.textContent=routeSubmitLabel(dest,who?.value);}
 if(tip)tip.hidden=false;
 const title=form.querySelector('[name="subject"]');
 if(title&&!title.value)title.focus();
}
const routeIsPic=x=>/^image\//.test(window.ITRACK_UPLOAD?.mimeFor(x.file)||'');
function routeAttachHtml(){
 const H=window.ITRACK_UPLOAD,list=state.routeFiles||[],fmt=b=>H?H.fmt(b):Math.round(b/1024)+' KB';
 const total=list.reduce((sum,x)=>sum+x.file.size,0),over=total>ROUTE_LIMIT;
 const pics=list.filter(routeIsPic).length,untyped=list.filter(x=>!x.type).length,msg=state.routeMsg||{};
 const combine=pics>=2&&window.ITRACK_SCAN?'<button type="button" class="btn'+(over?'':' alt')+'" data-a="route-combine">'+ico('fileText')+'Make the '+pics+' pictures one PDF</button>':'';
 const squeeze=pics?'<button type="button" class="btn alt" data-a="route-compress">Compress all pictures</button>':'';
 const help=over?'<div class="iu-help is-over" role="alert"><p><strong>'+esc(fmt(total))+' is more than the 30 MB limit.</strong> '+
   (pics?'Compress all pictures, put them into one PDF, or remove some files above.':'Remove some files above, or make a large PDF smaller first.')+'</p>'+
   (combine||squeeze?'<div class="iu-help-actions">'+combine+squeeze+'</div>':'')+'</div>':
  combine?'<div class="iu-help"><p>You have <strong>'+pics+' pictures</strong>. One PDF is easier to check, and usually smaller.</p><div class="iu-help-actions">'+combine+'</div></div>':'';
 return '<div class="route-attach" id="route-attach">'+
  '<div class="route-attach-pick"><label class="btn alt route-choose">'+ico('upload')+'Choose files'+
   '<input type="file" id="route-file" multiple accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.jpg,.jpeg,.png,.webp" hidden></label>'+
   (window.ITRACK_SCAN?'<button type="button" class="btn alt" data-a="route-scan">'+ico('camera')+'Scan paper with camera</button>':'')+'</div>'+
  '<p class="route-field-note">PDF, Word, Excel, PowerPoint or pictures. Add as many as you like, 30 MB together. Pictures over 2 MB are made smaller automatically.</p>'+
  (list.length?'<div class="iu-files">'+list.map((x,i)=>'<div class="iu-file-row"><div class="iu-file-name"><strong>'+esc(x.file.name)+'</strong>'+
    '<small>'+esc(fmt(x.file.size))+(x.file.size<x.original.size?' · compressed from '+esc(fmt(x.original.size)):'')+'</small></div>'+
    (H?H.copySelect('class="route-copy" data-i="'+i+'"',x.type):'')+
    '<button type="button" class="btn tiny alt" data-a="route-file-remove" data-i="'+i+'">Remove</button></div>').join('')+'</div>'+
   '<p class="iu-total'+(over?' is-over':'')+'">'+list.length+' file'+(list.length===1?'':'s')+' · <strong>'+esc(fmt(total))+'</strong> of 30 MB'+
    (over?' · over the limit':untyped?' · choose a copy type for '+(untyped===1?'the remaining file':untyped+' files'):'')+'</p>'+help:'')+
  '<p class="route-attach-msg'+(msg.bad?' is-bad':'')+'" id="route-attach-msg" role="status"'+(msg.text?'':' hidden')+'>'+esc(msg.text||'')+'</p></div>';
}
function refreshRouteAttach(msg){
 if(msg!==undefined)state.routeMsg=msg;
 const box=document.getElementById('route-attach');if(box)box.outerHTML=routeAttachHtml();
}
async function addRouteFiles(files,type=''){
 const H=window.ITRACK_UPLOAD;if(!H)throw Error('Refresh the page, then try again.');
 const usable=files.filter(f=>H.mimeFor(f)&&f.size>0),skipped=files.length-usable.length;
 const big=usable.filter(f=>H.mimeFor(f).startsWith('image/')&&f.size>H.TWO_MB);
 state.routePreparing=true;const added=[];let n=0;
 try{
  for(const original of usable){
   let file=original;
   if(big.includes(original)){
    n++;refreshRouteAttach({text:'Making pictures over 2 MB smaller on your device… '+n+' of '+big.length});
    try{file=await Promise.race([H.shrinkPicture(original,H.TWO_MB),new Promise(done=>setTimeout(()=>done(original),15000))]);}catch(_){file=original;}
   }
   added.push({original,file,type});
  }
 }finally{state.routePreparing=false;}
 const known=new Set((state.routeFiles||[]).map(x=>x.original.name+':'+x.original.size));
 state.routeFiles=[...(state.routeFiles||[]),...added.filter(x=>!known.has(x.original.name+':'+x.original.size))];
 const saved=added.reduce((sum,x)=>sum+(x.original.size-x.file.size),0);
 refreshRouteAttach(skipped?{text:'Skipped '+skipped+' unsupported or empty file(s). Choose PDF, Word, Excel, PowerPoint, JPG, PNG or WebP.',bad:true}:
  big.length?{text:big.length+' picture'+(big.length===1?' was':'s were')+' over 2 MB and made smaller (saved '+H.fmt(saved)+'). Check that the text is still readable.'}:{text:''});
}
function modalHtml(){
 const m=state.modal;let title='',body='',footer='';
 if(m==='submit-pick'){
  title='Which requirement?';
  const sent=new Set((state.schoolSubmissions||[]).map(x=>x.assignment_id));
  const due=(state.schoolAssignments||[]).map(x=>({x,ann:state.announcements.find(a=>a.id===x.announcement_id)}))
   .filter(({x,ann})=>ann&&ann.status==='open'&&!sent.has(x.id))
   .sort((p,q)=>new Date(p.ann.deadline_at||8.64e15)-new Date(q.ann.deadline_at||8.64e15));
  const row=(attrs,head,sub)=>'<button type="button" class="scan-choice" '+attrs+'><span class="scan-choice-icon" aria-hidden="true">'+ico('megaphone')+'</span>'+
   '<span><strong>'+esc(head)+'</strong><small>'+esc(sub)+'</small></span>'+ico('chevronRight')+'</button>';
  body='<div class="scan-choice-list">'+
   due.map(({x,ann})=>row('data-a="announcement-submit" data-id="'+esc(x.id)+'"',ann.title,'Due '+short(ann.deadline_at))).join('')+
   row('data-a="choice-announcement"',due.length?'Another requirement':'See all requirements','Already sent, or not listed here')+'</div>';
  footer='<button type="button" class="btn alt" data-a="close">Cancel</button>';
 }else if(m==='scan-choice'){
  title='What are these papers for?';
  const sent=new Set((state.schoolSubmissions||[]).map(x=>x.assignment_id));
  const school=!yesAdmin()&&!isOic();
  const due=school?(state.schoolAssignments||[]).map(x=>({x,ann:state.announcements.find(a=>a.id===x.announcement_id)}))
   .filter(({x,ann})=>ann&&ann.status==='open'&&!sent.has(x.id))
   .sort((p,q)=>new Date(p.ann.deadline_at||8.64e15)-new Date(q.ann.deadline_at||8.64e15)):[];
  const choice=(attrs,icon,head,sub)=>'<button type="button" class="scan-choice" data-a="quick-scan-go" '+attrs+'><span class="scan-choice-icon" aria-hidden="true">'+ico(icon)+'</span>'+
   '<span><strong>'+esc(head)+'</strong><small>'+esc(sub)+'</small></span>'+ico('chevronRight')+'</button>';
  body='<p class="sub">Choose first, then take the photos. The app makes one PDF and puts it where it belongs.</p>'+
   (due.length?'<h3 class="scan-choice-head">A requirement from the District</h3><div class="scan-choice-list">'+
    due.map(({x,ann})=>choice('data-for="announcement" data-id="'+esc(x.id)+'"','megaphone',ann.title,(ann.announcement_code?ann.announcement_code+' · ':'')+'due '+short(ann.deadline_at))).join('')+'</div>':'')+
   '<h3 class="scan-choice-head">Something else</h3><div class="scan-choice-list">'+
   choice('data-for="document"','send','My own document','A letter, request or form to route')+
   (school?choice('data-for="announcement"','megaphone','Another requirement','Choose it on the next screen'):'')+'</div>';
  footer='<button type="button" class="btn alt" data-a="close">Cancel</button>';
 }else if(m==='samples'){
  const doc=window.ITRACK_REQUIREMENTS?.docs?.[state.sampleDoc];
  title=(doc?.label||'Document')+' samples';
  body=samplesModalBody();
  footer='<button type="button" class="btn alt" data-a="close">Close</button>';
 }else if(m==='submit-choice'){
  const sent=new Set((state.schoolSubmissions||[]).map(x=>x.assignment_id));
  const left=(state.schoolAssignments||[]).filter(x=>state.announcements.find(a=>a.id===x.announcement_id)?.status==='open'&&!sent.has(x.id)).length;
  title='What are you submitting?';
  body='<div class="choice-grid">'+
   '<button type="button" class="choice-card" data-a="choice-announcement"><span class="choice-icon" aria-hidden="true">'+ico('megaphone')+'</span>'+
    '<strong>A requirement the District asked for</strong><span>Something every school must send for an announcement, such as SF4 or a quarterly report.</span>'+
    (left?'<small class="choice-count">'+left+' still to submit</small>':'<small>Nothing pending right now</small>')+'</button>'+
   '<button type="button" class="choice-card" data-a="send"><span class="choice-icon" aria-hidden="true">'+ico('send')+'</span>'+
    '<strong>My own document</strong><span>A letter, request, leave form or any paper you send to a person, the District or the Division, or keep as a personal record.</span>'+
    '<small>Opens Route a Document</small></button></div>';
  footer='<button class="btn alt" data-a="close">Cancel</button>';
 }else if(m==='new-announcement'){
  title='Create Announcement';
  body=`<form id="form-ann">${field('Title','title')}<div class="field"><label>Description / Instructions</label><textarea name="description" placeholder="What should schools submit?"></textarea></div>${field('Deadline (Philippine time)','deadline','datetime-local')}<div class="field"><label>Required schools</label><label class="small"><input type="checkbox" id="all-schools" checked> Select all schools</label><div class="school-grid">${state.schools.filter(x=>x.is_active).map(x=>`<label><input class="school-checkbox" type="checkbox" value="${x.id}" checked> ${esc(x.name)}</label>`).join('')}</div></div></form>`;
  body=body.replace('</form>','<div class="field"><label>Assigned Approvers (optional)</label>'+
   '<p class="note">Any one assigned approver may approve or return a school submission. District administrators retain oversight.</p>'+
   '<div class="approver-list">'+state.recipients.map(u=>'<label><input type="checkbox" class="announcement-approver-pick" value="'+esc(u.user_id)+'"> '+esc(u.display_name)+'</label>').join('')+'</div></div></form>');
  footer='<button class="btn alt" data-a="close">Cancel</button><button class="btn" type="submit" form="form-ann">Publish</button>';
 }else if(m==='edit-announcement'){
  const ann=state.announcements.find(x=>x.id===state.announcementEditId);
  const editor=state.announcementEditorData||{};
  const selected=new Set(editor.school_ids||[]);
  const protectedIds=new Set(editor.protected_school_ids||[]);
  const schools=state.schools.filter(x=>x.is_active);
  const allSelected=schools.length>0&&schools.every(x=>selected.has(x.id));
  title='Edit Announcement';
  body='<form id="form-ann-edit">'+
   '<p class="note"><strong>'+esc(ann?.announcement_code||'Announcement')+'</strong> · '+esc(ann?.status||'')+
   '. Editing preserves existing submission IDs, uploaded files, and the original publication history.</p>'+
   '<div class="field"><label for="edit-ann-title">Announcement Title</label><input id="edit-ann-title" name="title" type="text" maxlength="180" required value="'+esc(ann?.title||'')+'"></div>'+
   '<div class="field"><label for="edit-ann-description">Description / Instructions</label><textarea id="edit-ann-description" name="description" rows="4" maxlength="5000">'+esc(ann?.description||'')+'</textarea></div>'+
   '<div class="field"><label for="edit-ann-deadline">Submission Deadline (Philippine time)</label><input id="edit-ann-deadline" name="deadline" type="datetime-local" required value="'+esc(phtDatetimeLocal(ann?.deadline_at))+'"></div>'+
   '<p class="note">Original deadline: '+esc(date(ann?.original_deadline_at))+' (kept in the audit record). The announcement remains '+esc(ann?.status||'open')+' after editing.</p>'+
   '<div class="field"><label>Required Schools</label><label class="small"><input id="all-schools" type="checkbox"'+(allSelected?' checked':'')+'> Select all available schools</label>'+
   '<p class="note">Schools that already submitted are locked to protect their compliance. To stop an entire announcement, use Cancel Announcement instead.</p>'+
   '<div class="school-grid">'+schools.map(sc=>'<label><input type="checkbox" class="school-checkbox" value="'+esc(sc.id)+'"'+(selected.has(sc.id)?' checked':'')+(protectedIds.has(sc.id)?' disabled':'')+'> '+esc(sc.name)+(protectedIds.has(sc.id)?' <span class="small muted">(submitted — cannot remove)</span>':'')+'</label>').join('')+'</div></div>'+
   '<div class="field"><label>Assigned Approvers (optional)</label><p class="note">Any one assigned approver may approve a school submission. Administrators retain verification rights.</p>'+
   '<div class="approver-list">'+state.recipients.map(u=>'<label><input type="checkbox" class="announcement-approver-pick" value="'+esc(u.user_id)+'"'+((editor.approver_ids||[]).includes(u.user_id)?' checked':'')+'> '+esc(u.display_name)+'</label>').join('')+'</div></div>'+
   '</form>';
  footer='<button class="btn alt" data-a="close">Cancel</button><button class="btn" type="submit" form="form-ann-edit">Save Announcement Changes</button>';
 }else if(m==='cancel-announcement'){
  const ann=state.announcements.find(x=>x.id===state.announcementCancelId);
  title='Cancel Announcement';
  body='<div class="notice warn"><strong>Cancel '+esc(ann?.announcement_code||'this announcement')+'?</strong>'+
   '<p>School submissions will stop. The announcement, existing attachments, tracking IDs, and verification history will be preserved. Cancellation cannot be reversed here.</p></div>'+
   '<p><strong>'+esc(ann?.title||'Announcement')+'</strong></p>'+
   '<div class="field"><label for="cancel-ann-reason">Reason for Cancellation (required)</label>'+
   '<textarea id="cancel-ann-reason" rows="4" minlength="5" maxlength="1000" placeholder="State why this announcement is being cancelled"></textarea></div>';
  footer='<button class="btn alt" data-a="close">Keep Announcement</button><button class="btn danger" data-a="confirm-cancel-announcement">Confirm Cancellation</button>';
 }else if(m==='announcement-approvers'){
  const ann=state.announcements.find(a=>a.id===state.announcementApproverEditing);
  title='Manage Assigned Approvers';
  const assigned=new Set(state.approverAssignments.filter(x=>x.announcement_id===ann?.id).map(x=>x.user_id));
  body='<p class="note">Announcement: <strong>'+esc(ann?.title||'Selected announcement')+'</strong></p>'+
   '<p class="note">Any one assigned approver may verify or return a pending response. Only email-verified, approved, active accounts are eligible. District administrators retain oversight.</p>'+
   '<div class="approver-list">'+state.recipients.map(u=>'<label><input type="checkbox" class="announcement-approver-pick" value="'+esc(u.user_id)+'"'+(assigned.has(u.user_id)?' checked':'')+'> '+esc(u.display_name)+'</label>').join('')+'</div>';
  footer='<button class="btn alt" data-a="close">Cancel</button><button class="btn" data-a="save-approvers">Save Approvers</button>';
 }else if(m==='send'){
  title='Route a document';
  const dest=state.routeDest||'';
  const where=(d,icon,name,sub)=>'<button type="button" class="route-where-btn" data-a="route-dest" data-dest="'+d+'">'+
   '<span class="route-where-icon" aria-hidden="true">'+ico(icon)+'</span><span><strong>'+name+'</strong><small>'+sub+'</small></span>'+
   '<span class="route-where-go" aria-hidden="true">'+ico('chevronRight')+'</span></button>';
  body='<form id="form-doc" class="route-document-form"'+(dest?' data-dest="'+esc(dest)+'"':'')+'>'+
   '<div class="route-where" role="group" aria-labelledby="route-where-title">'+
    '<h3 id="route-where-title" class="route-where-title">Where is it going?</h3>'+
    '<div class="route-where-grid">'+
     where('district','building','District office','Papers for the District')+
     where('division','send','Division office','Goes with a Division transmittal')+
     where('school','school','My school','Give it to someone in your school')+
    '</div>'+
    '<button type="button" class="route-where-link" data-a="route-dest" data-dest="personal">Just keep a record for myself</button>'+
    ((state.routeFiles||[]).length?'<p class="route-where-ready">'+ico('paperclip')+'<span>'+state.routeFiles.length+' file'+(state.routeFiles.length===1?' is':'s are')+' ready to attach.</span></p>':'')+
   '</div>'+
   '<div class="route-step2">'+
    '<div class="route-going"><span class="route-going-icon" aria-hidden="true"></span><span>Going to <strong class="route-going-name"></strong></span>'+
     '<button type="button" class="btn alt tiny" data-a="route-dest-change">Change</button></div>'+
    '<div class="route-destination-radios" hidden>'+['school','district','division','personal'].map(d=>
     '<input type="radio" name="destination" value="'+d+'" tabindex="-1"'+(d===(dest||'school')?' checked':'')+'>').join('')+'</div>'+
    '<div class="route-form-grid">'+field('Document Title','subject')+
    '<div class="field"><label for="doc-type">Document Type</label><select name="type" id="doc-type" required>'+
     '<option value="">Select document type</option>'+
     state.docTypes.map(x=>'<option value="'+esc(x.name)+'">'+esc(x.name)+'</option>').join('')+
    '</select></div></div>'+
    '<div class="field route-recipient-field"><label for="doc-recipient"><span class="route-recipient-label">Give it to</span> <span class="route-optional">(optional)</span></label>'+
     '<select name="recipient" id="doc-recipient">'+routeRecipientOptions(dest)+'</select>'+
     '<p class="route-field-note route-recipient-note"></p></div>'+
    '<div id="doc-return-field" class="field route-return-field"><label>Will it come back to you?</label>'+
     '<label class="small"><input type="radio" name="return_required" value="yes" checked> Yes, I need it back</label>'+
     '<label class="small"><input type="radio" name="return_required" value="no"> No, the office keeps it</label>'+
     '<p class="route-field-note">If it comes back, whoever hands it to you can take a photo of your stamped or signed copy. That counts as received.</p></div>'+
    '<div class="field route-instructions-field"><label for="doc-notes">Instructions / Remarks <span class="route-optional">(optional)</span></label>'+
     '<textarea name="notes" id="doc-notes" rows="3" placeholder="Type your instructions or other details here…"></textarea></div>'+
    '<div class="field route-attachment-field"><label>Attachments <span class="route-optional">(optional)</span></label>'+
     routeAttachHtml()+'</div>'+
    '<p id="doc-save-message" class="route-save-message" role="status" aria-live="polite"></p>'+
   '</div></form>'+
   '<details class="route-type-suggestion"'+(dest?'':' hidden')+'><summary>Missing a document type?</summary>'+
    '<div class="field"><label for="suggested-doc-type">Suggest a document type</label>'+
     '<input id="suggested-doc-type" type="text" maxlength="140" placeholder="Enter new document type"></div>'+
    '<button type="button" class="btn alt tiny" data-a="suggest-doc-type">Submit Type Suggestion</button>'+
    '<p id="type-suggestion-feedback" class="small muted" aria-live="polite">New types require District Administrator approval before use.</p></details>';
  footer='<button class="btn alt" data-a="close">Cancel</button>'+
   '<button class="btn" id="doc-submit-btn" type="submit" form="form-doc"'+(dest?'':' hidden')+'>'+esc(routeSubmitLabel(dest,''))+'</button>';
 }else if(m==='school-submission-detail'){
  const selected=(state.schoolSubmissionDocs||[]).find(f=>f.assignment_id===state.selectedSchoolSubmission);
  title=selected?(selected.announcement_code||'School Submission')+' · '+selected.school_name:'School Submission';
  body=schoolSubmissionDetailModal();
  footer='<button type="button" class="btn alt" data-a="close">Close</button>';
 }else if(m==='monitor-school'){
  title='School Submission Status';
  body=monitorSchoolModal();
  footer='<button type="button" class="btn alt" data-a="close">Close</button>';
 }else if(m==='monitor-submission'){
  title='School Submission Details';
  body=monitorSubmissionModal();
  footer='<button type="button" class="btn alt" data-a="close">Close</button>';
 }else if(m==='detail'){
  const d=state.detail;title=d.tracking_number;
  const routes=state.routes,last=routes.at(-1),mine=last?.to_user_id===state.session.user.id;
  const canAck=mine&&last.route_status==='awaiting_ack';
  const canForward=mine&&last.route_status==='received'&&!last.processed_at;
  const awaitingDecision=mine&&last.route_status==='received'&&!last.processed_at;
  const canApprove=awaitingDecision;
  const canChangePending=!!last&&last.from_user_id===state.session.user.id&&last.route_status==='awaiting_ack'&&!last.acknowledged_at&&!last.processed_at;
  const canForwardSaved=d.status==='in_school'&&d.created_by===state.session.user.id;
  body='<h3>'+esc(d.subject)+'</h3><div class="detail-sub-row"><p class="sub">'+esc(d.document_type)+' · Created '+esc(date(d.created_at))+'</p>'+
   (window.ITRACK_QR?'<button type="button" class="btn alt tiny" data-a="doc-qr">'+ico('qr')+'QR code</button>':'')+'</div>'+
   '<section class="routing-current-panel"><h3>Current Whereabouts / Responsible Handler</h3>'+routingOverview(d)+'</section>'+
   (canChangePending&&window.ITRACK_PROOF?'<section class="receipt-ask"><span class="receipt-ask-icon" aria-hidden="true">'+ico('camera')+'</span>'+
    '<div><strong>No need to wait for '+esc(last.recipient_name||'the receiver')+' to tap Acknowledge</strong>'+
    '<small>Hand it over, ask them to stamp or sign your receiving copy, then take a photo of it. That counts as received.</small></div>'+
    receiptButton('route',last.route_id,d.tracking_number,last.recipient_name)+'</section>':'')+
   '<section class="doc-detail-attachments"><h3>Attached Files</h3><div data-doc-files="'+esc(d.id)+'">'+attachmentListHtml(d.id)+'</div></section>'+
   (state.detailReceipts?.length&&window.ITRACK_PROOF?'<section class="doc-detail-proof"><h3>Proof of receipt</h3>'+window.ITRACK_PROOF.thumbs(state.detailReceipts,'receipt-detail','receipt-view')+'</section>':'')+
   (state.detailProofs?.length&&window.ITRACK_PROOF?'<section class="doc-detail-proof"><h3>Proof of handover</h3>'+window.ITRACK_PROOF.thumbs(state.detailProofs,'detail')+'</section>':'')+
   '<details class="routing-history-collapse" open><summary><strong>Routing History</strong><span class="small muted"> Routing, approval and Division events · Tap to view complete journey</span></summary>'+routingTimeline(routes,state.approvals,state.divisionHistory,state.districtHistory)+'</details>';
  const editablePersonal=d.destination==='personal'&&d.completion_kind==='personal_record'&&
   d.status==='completed'&&d.created_by===state.session.user.id;
  if(editablePersonal){
   body+='<details class="panel" open><summary><strong>Edit Personal Record</strong></summary>'+
    '<p class="small muted">Changes are audited. Existing tracking number remains unchanged.</p>'+
    '<div class="field"><label>Document Title</label><input id="personal-edit-title" value="'+esc(d.subject)+'" maxlength="240"></div>'+
    '<div class="field"><label>Document Type</label><select id="personal-edit-type">'+state.docTypes.map(x=>
      '<option value="'+esc(x.name)+'"'+(x.name===d.document_type?' selected':'')+'>'+esc(x.name)+'</option>').join('')+'</select></div>'+
    '<div class="field"><label>Remarks</label><textarea id="personal-edit-notes" rows="2">'+esc(d.notes||'')+'</textarea></div>'+
    '<button class="btn alt" data-a="personal-save" data-id="'+esc(d.id)+'">Save Personal Changes</button></details>'+
    '<details class="panel"><summary><strong>Forward This Personal Record</strong></summary>'+
    '<p class="small muted">Reopens the original tracking number as In Progress. The personal-completion event remains in History.</p>'+
    '<div class="field"><label>New Destination</label><select id="personal-forward-destination">'+
     '<option value="district">District Office</option><option value="division">Division Office</option>'+
     '<option value="school">School Only</option></select></div>'+
    '<div class="field"><label>Return Rule</label><select id="personal-forward-return">'+
     '<option value="yes">For Return — owner confirms final receipt</option>'+
     '<option value="no">No Return — complete on confirmed submission</option></select></div>'+
    '<div class="field"><label>Recipient (optional)</label><select id="personal-forward-recipient">'+
     '<option value="">No recipient — use transmittal when applicable</option>'+
     state.recipients.filter(x=>x.user_id!==state.session.user.id).map(x=>
      '<option value="'+esc(x.user_id)+'">'+esc(x.display_name)+'</option>').join('')+'</select></div>'+
    '<button class="btn" data-a="personal-forward" data-id="'+esc(d.id)+'">Forward and Reopen Routing</button></details>';
  }
    if(d.status!=='completed'&&(d.created_by===state.session.user.id || (last?.to_user_id===state.session.user.id&&last.acknowledged_at)))body+='<div class="field"><label for="document-destination">Document Destination</label><select id="document-destination"><option value="school"'+(d.destination==='school'?' selected':'')+'>School Only</option><option value="district"'+(d.destination==='district'?' selected':'')+'>District</option><option value="division"'+(d.destination==='division'?' selected':'')+'>Division</option></select><button class="btn tiny alt" data-a="document-change-destination" data-id="'+esc(d.id)+'">Save Destination</button><p class="small muted">Forward to Division by selecting Division here. No recipient approval is required for transmittal eligibility.</p></div>';
  const maySetReturn=d.status!=='completed'&&['district','division'].includes(d.destination)&&
    (d.created_by===state.session.user.id||yesAdmin()||(last?.to_user_id===state.session.user.id&&last?.acknowledged_at));
  if(maySetReturn)body+='<div class="field"><label>Document Return Rule (until physical submission)</label>'+
    '<select id="document-return-rule"><option value="no"'+(!d.return_required?' selected':'')+'>No Return — Complete upon confirmed physical submission</option>'+
    '<option value="yes"'+(d.return_required?' selected':'')+'>For Return — Owner confirms final receipt</option></select>'+
    '<button class="btn tiny alt" data-a="document-save-return-rule" data-id="'+esc(d.id)+'">Save Return Rule</button>'+
    '<p class="small muted">The rule is locked once actually submitted to District or Division. Each change is audited.</p></div>';
    if(canAck)body+='<p class="notice">Acknowledging confirms that you received this document. It does not mean the document has been approved. Review the attachment and sender details before acknowledging.</p>';
  if(awaitingDecision)body+='<p class="notice">Receipt acknowledged. You may approve, forward, or return this document. Approval is recorded separately.</p>';
  if(canForward)body+='<div class="field"><label>Recipient for forwarding or return</label><p class="small muted">For Return for Correction, select the person who must correct the document (normally its original sender). For Forward, select the next handler.</p><select id="next-person"><option value="">Choose recipient</option>'+
    state.recipients.filter(x=>x.user_id!==state.session.user.id).map(x=>
     '<option value="'+esc(x.user_id)+'">'+esc(x.display_name)+' · '+esc(x.school_name)+'</option>').join('')+
    '</select></div><div class="field"><label>Remarks (required for Return for Correction)</label><input id="route-note" placeholder="Explain the correction needed, or add forwarding instructions"></div>';
  if(canChangePending||canForwardSaved)body+='<div class="field"><label for="pending-new-recipient">'+(canForwardSaved?'Recipient for Forwarding':'Change Pending Recipient')+'</label><select id="pending-new-recipient"><option value="">Choose approved recipient</option>'+state.recipients.filter(x=>x.user_id!==state.session.user.id).map(x=>'<option value="'+esc(x.user_id)+'">'+esc(x.display_name)+'</option>').join('')+'</select></div>';
  footer='<button class="btn alt" data-a="close">Close</button>'+ 
   (d.destination!=='division'&&d.status!=='completed'&&(d.created_by===state.session.user.id||(last?.to_user_id===state.session.user.id&&last?.acknowledged_at))?'<button class="btn alt" data-a="direct-division" data-id="'+esc(d.id)+'">Forward to Division</button>':'')+
   (canChangePending?'<button class="btn alt" data-a="pending-route-action" data-act="change" data-id="'+esc(d.id)+'">Change Recipient</button><button class="btn alt" data-a="pending-route-action" data-act="cancel" data-id="'+esc(d.id)+'">Cancel Sending</button>':'')+
   (canForwardSaved?'<button class="btn" data-a="pending-route-action" data-act="forward_saved" data-id="'+esc(d.id)+'">Forward Document</button>':'')+
   (canAck?'<button class="btn" data-a="ack" data-id="'+esc(last.route_id)+'">Acknowledge Receipt</button>':'')+
   (canApprove?'<button class="btn" data-a="document-approve" data-id="'+esc(last.route_id)+'">Approve Document</button>':'')+
   (canForward?'<button class="btn alt" data-a="route" data-id="'+esc(last.route_id)+'" data-return="true">Return for Correction</button>'+
    '<button class="btn" data-a="route" data-id="'+esc(last.route_id)+'" data-return="false">Forward</button>':'');

 }
 return `<div class="dialog-backdrop"><div class="dialog${m==='send'?' route-document-dialog':''}" role="dialog" aria-modal="true" aria-label="${esc(title)}"><header><div><h2>${esc(title)}</h2>${m==='send'?'<p class="route-dialog-subtitle">Document Tracking · SRII i-TRACK</p>':''}</div><button class="btn alt tiny dialog-close" data-a="close" aria-label="Close dialog">${ico('x')}</button></header>${m==='send'?'<div class="route-dialog-content">'+body+'</div>':body}<footer>${footer}</footer></div></div>`;
}
async function openDetail(id){
 const d=state.docs.find(x=>x.id===id);if(!d)return;
 const [routes,approvals,division,district,proofs,receipts]=await Promise.all([
  db.rpc('i_track_document_route_history',{p_document_id:id}),
  db.rpc('i_track_document_approvals',{p_document_id:id}),
  db.rpc('i_track_document_division_events',{p_document_id:id}),
  db.rpc('i_track_document_district_events',{p_document_id:id}),
  db.rpc('i_track_document_proof_photos',{p_document:id}).then(r=>r,()=>({data:[]})),
  db.rpc('i_track_document_receipt_photos',{p_document:id}).then(r=>r,()=>({data:[]}))
 ]);
 if(routes.error)throw routes.error;
 if(approvals.error)throw approvals.error;
 if(division.error)throw division.error;
 if(district.error)throw district.error;
 state.detailProofs=proofs?.error?[]:await signProofs(proofs?.data||[]).catch(()=>[]);
 state.detailReceipts=receipts?.error?[]:await signProofs(receipts?.data||[],RECEIPT_BUCKET).catch(()=>[]);
 state.detail=d;state.routes=routes.data||[];state.approvals=approvals.data||[];state.divisionHistory=division.data||[];state.districtHistory=district.data||[];
 await loadRecipients();state.modal='detail';show();
}
/* ---- QR codes ----
   A printed QR holds only a link with a number (?t=SRII-2026-01188). Opening it,
   or scanning it with Scan QR, finds that number among what this account may
   see: a document opens its details (with Acknowledge or the stamped-copy photo
   when it is the person's turn), a transmittal opens its page. Nothing is
   changed by scanning. */
function startScan(){
 if(!window.ITRACK_QR)throw Error('The QR scanner did not load. Refresh i-TRACK.');
 window.ITRACK_QR.scan({onCode:p=>openScanned(p).catch(err)});
}
window.ITRACK_SCAN_QR=()=>{try{startScan();}catch(e){err(e);}};
const sameCode=(a,b)=>String(a||'').trim().toUpperCase()===String(b||'').trim().toUpperCase();
async function openLinkedCode(){
 const url=new URL(location.href),raw=url.searchParams.get('t');
 if(!raw)return;
 url.searchParams.delete('t');history.replaceState(null,'',url);
 const parsed=window.ITRACK_QR?.parse(raw)||{code:String(raw).trim().toUpperCase()};
 await openScanned(parsed).catch(err);
}
function searchDocuments(code){
 const box=document.getElementById('document-search');
 if(!box)return;
 box.value=code;box.dispatchEvent(new Event('input',{bubbles:true}));
 box.scrollIntoView({block:'center'});
}
async function openScanned(p){
 if(!p)return;
 if(!state.session||!active()){pop('Sign in first, then scan the QR again.',true);return;}
 if(isOic()){pop('QR codes open documents and transmittals for school and District accounts.',true);return;}
 state.modal=null;state.phoneAll=false;
 const top=()=>window.scrollTo(0,0);
 if(p.transmittalId){
  state.divisionSelected=p.transmittalId;rememberView('division');await load();top();
  if(!(state.divisionData?.transmittals||[]).some(t=>t.id===p.transmittalId))pop('That Division transmittal is not open to your account.',true);
  return;
 }
 const code=String(p.code||'').trim().toUpperCase();
 if(!code)return;
 if(/^SRII-TR-/.test(code)){
  rememberView('division');await load();top();
  const t=(state.divisionData?.transmittals||[]).find(x=>sameCode(x.transmittal_number,code));
  if(t){state.divisionSelected=t.id;show();pop('Opened Division transmittal '+code+'.');}
  else pop('Division transmittal '+code+' is not open to your account.',true);
  return;
 }
 if(/^SRII-DT-/.test(code)){
  rememberView('district');await load();top();
  const t=(state.districtData?.transmittals||[]).find(x=>sameCode(x.number||x.transmittal_number,code));
  if(t){state.districtSelected=t.id;state.districtNew=false;state.districtSubmitKey=null;show();pop('Opened District transmittal '+code+'.');}
  else pop('District transmittal '+code+' is not open to your account.',true);
  return;
 }
 if(/^SRII-(TOV|RET)-/.test(code)){
  rememberView('retrieval');await load();top();
  pop('Opened Division retrieval. '+code+' is listed here.');
  return;
 }
 // A document: the list already loaded first, else ask the database, which
 // only answers with documents this account may see.
 let d=state.docs.find(x=>sameCode(x.tracking_number,code));
 if(!d&&!/^SRII-SUB-/.test(code)){
  const {data,error}=await db.from('documents').select(DOC_COLUMNS).eq('tracking_number',code).is('admin_removed_at',null).limit(1);
  if(error)throw error;
  d=data&&data[0];
  if(d)state.docs=[d,...state.docs.filter(x=>x.id!==d.id)];
 }
 if(d){await openDetail(d.id);return;}
 // A school submission (or a number not found): the documents list, searched for it.
 rememberView('documents');state.connectedFilter='';await load();
 setTimeout(()=>searchDocuments(code),60);
 if(/^SRII-SUB-/.test(code))pop('School submission '+code+'. Tap it in the list to open it.');
 else pop('No document '+code+' is open to your account. Check the number, or ask the sender.',true);
}
async function executeRetrievalAction(action,args,message){
 state.busy=true;
 try{
  const {data,error}=await db.rpc('i_track_retrieval_action',{p_action:action,...args});
  if(error)throw error;
  await load();
  pop(typeof message==='function'?message(data):(message||'Document custody updated.'));
  return data;
 }finally{state.busy=false;}
}
function refreshRetrievalCheckboxCounters(){
 const pairs=[
  ['retrieval-pick-count','retrieval-pickup-btn',state.retrievalPicked],
  ['retrieval-turnover-count','retrieval-prepare-btn',state.retrievalTurnoverPicked],
  ['retrieval-district-count','retrieval-district-btn',state.retrievalDistrictPicked],
  ['retrieval-slip-count','retrieval-slip-print-btn',state.retrievalSlipPicked]
 ];
 for(const [textId,btnId,chosen] of pairs){
  const el=document.getElementById(textId),btn=document.getElementById(btnId);
  if(el)el.textContent=chosen.size+' checked';
  if(btn)btn.disabled=!chosen.size;
 }
}
function filterRetrievalAvailable(){
 const q=document.getElementById('retrieval-search')?.value.trim().toLowerCase()||'';
 state.retrievalSearch=q;
 document.querySelectorAll('#retrieval-available-list [data-retrieval-search]').forEach(el=>{
  el.hidden=!!q&&!el.dataset.retrievalSearch.includes(q);
 });
}
async function click(e){
 const t=e.target.closest('[data-a]');if(!t||state.busy)return;
 const a=t.dataset.a;
 try{
  if(a==='doc-sample-open'){
   if(!isMain()||state.view!=='document-control')throw Error('Main Administrator access required.');
   const docs=(state.docAdminData.documents||[]).filter(d=>!d.admin_removed_at&&/^\s*(sample|test|trial)(\s|$)/i.test(d.subject||''));
   if(!docs.length)throw Error('No clearly labeled sample documents available in this view.');
   state.docAdminTarget=null;state.docAdminSampleIds=docs.map(d=>d.id);
   state.docAdminSampleMode=true;state.docAdminSampleStage=1;state.actionPopupOpen=false;show();return;
  }
  if(a==='doc-sample-close'){
   state.docAdminSampleMode=false;state.docAdminSampleIds=[];state.docAdminSampleStage=0;show();return;
  }
  if(a==='doc-sample-next'){
   if(!isMain()||state.view!=='document-control'||!state.docAdminSampleMode||state.docAdminSampleStage!==1)
     throw Error('Invalid batch cleanup action.');
   const ids=state.docAdminSampleIds||[];
   const checked=[...document.querySelectorAll('.doc-sample-pick:checked')].map(x=>x.value);
   const warnings=[...document.querySelectorAll('.doc-sample-warning')];
   if(checked.length!==ids.length||ids.some(id=>!checked.includes(id))||warnings.length!==3||warnings.some(x=>!x.checked))
     throw Error('Check every sample document and all three warnings before proceeding.');
   state.docAdminSampleStage=2;show();return;
  }
  if(a==='doc-sample-execute'){
   if(!isMain()||state.view!=='document-control'||!state.docAdminSampleMode||state.docAdminSampleStage!==2)
    throw Error('Invalid batch cleanup action.');
   const ids=state.docAdminSampleIds||[];
   const phrase=document.getElementById('doc-sample-phrase')?.value.trim();
   const reason=document.getElementById('doc-sample-reason')?.value.trim();
   if(!ids.length||phrase!=='MOVE '+ids.length+' SAMPLES TO TRASH')throw Error('Type the exact sample cleanup confirmation phrase.');
   if(!reason||reason.length<15||reason.length>1000)throw Error('Enter a detailed reason between 15 and 1000 characters.');
   if(!confirm('FINAL REVIEW: Move '+ids.length+' explicitly labeled sample/test documents into recoverable Trash? Attached files and routing histories are preserved.'))return;
   state.busy=true;
   try{
    const {data,error}=await db.rpc('i_track_admin_clean_sample_documents',{p_documents:ids,p_confirmation:phrase,p_reason:reason});
    if(error)throw error;
    state.docAdminSampleMode=false;state.docAdminSampleIds=[];state.docAdminSampleStage=0;
    await load();pop((data?.moved_to_trash||ids.length)+' sample/test document(s) moved to recoverable Trash.');
   }finally{state.busy=false;}
   return;
  }
  if(a==='doc-control-scope'){
   if(!isMain()||state.view!=='document-control')throw Error('Main Administrator access required.');
   state.docAdminScope=t.dataset.scope||'active';state.docAdminTarget=null;await load();return;
  }
  if(a==='doc-control-search'){
   if(!isMain()||state.view!=='document-control')throw Error('Main Administrator access required.');
   state.docAdminSearch=String(document.getElementById('doc-control-search')?.value||'').trim();
   state.docAdminTarget=null;await load();return;
  }
  if(a==='doc-control-open'){
   if(!isMain()||state.view!=='document-control')throw Error('Main Administrator access required.');
   const d=(state.docAdminData.documents||[]).find(x=>x.id===t.dataset.id);
   if(!d)throw Error('Document not available. Refresh the administrator list.');
   state.docAdminTarget=d.id;state.docAdminStage=1;state.actionPopupOpen=false;show();return;
  }
  if(a==='doc-control-close'){state.docAdminTarget=null;state.docAdminStage=0;show();return;}
  if(a==='doc-control-next'){
   if(!isMain()||state.view!=='document-control'||state.docAdminStage!==1)throw Error('Invalid document control action.');
   const checks=[...document.querySelectorAll('.doc-control-check-input')];
   if(!checks.length||checks.some(x=>!x.checked))throw Error('Read and check every confirmation before proceeding.');
   state.docAdminStage=2;show();return;
  }
  if(a==='doc-control-execute'){
   if(!isMain()||state.view!=='document-control'||state.docAdminStage!==2)throw Error('Invalid document control action.');
   const d=(state.docAdminData.documents||[]).find(x=>x.id===state.docAdminTarget);
   if(!d)throw Error('Document selection changed. Refresh and choose again.');
   const action=d.admin_removed_at?'restore':'remove';
   const tracking=document.getElementById('doc-control-tracking')?.value.trim();
   const phrase=document.getElementById('doc-control-phrase')?.value.trim();
   const reason=document.getElementById('doc-control-reason')?.value.trim();
   const expected=(action==='remove'?'REMOVE ':'RESTORE ')+d.tracking_number;
   if(tracking!==d.tracking_number||phrase!==expected)throw Error('Tracking number or confirmation phrase does not match.');
   if(!reason||reason.length<15||reason.length>1000)throw Error('Enter a meaningful reason of 15–1000 characters.');
   if(!confirm((action==='remove'?'Move ':'Restore ')+d.tracking_number+
    (action==='remove'?' to recoverable Trash? Routing records, attachments, and Division/District histories are preserved.':' back into normal document lists?')+
    '\n\nFinal administrator confirmation.'))return;
   state.busy=true;
   try{
    const {error}=await db.rpc('i_track_admin_document_control',{
     p_document:d.id,p_action:action,p_tracking:tracking,p_confirm:phrase,p_reason:reason
    });
    if(error)throw error;
    state.docAdminTarget=null;state.docAdminStage=0;await load();
    pop(action==='remove'?'Document moved to recoverable Trash.':'Document restored from Trash.');
   }finally{state.busy=false;}
   return;
  }
  if(a==='action-close'){state.actionPopupOpen=false;show();return;}
  if(a==='action-open'){state.actionPopupOpen=true;show();return;}
  if(a==='action-refresh'){await loadActionInbox();state.actionPopupOpen=true;show();return;}
  if(a==='action-go'){
   const item=state.actionItems[Number(t.dataset.index)];
   if(!item||!knownViews.has(item.page))throw Error('This action is no longer available. Refresh to check again.');
   state.actionPopupOpen=false;
   state.modal=null;
   if(item.announcementId){
    state.reviewSelectedId=item.announcementId;
    rememberAnnouncement(item.announcementId,true);
   }
   if(item.transmittalId){state.divisionSelected=item.transmittalId;state.divisionNew=false;}
   // A reminder opens the upload box with that requirement already chosen.
   if(item.assignmentId)window.ITRACK_UPLOAD_TARGET=item.assignmentId;
   if(item.filter)state.connectedFilter=item.filter;
   if(item.page==='retrieval'&&item.section)state.retrievalTab='receive';
   rememberView(item.page);
   await load();
   if(item.page==='documents'&&item.documentId&&state.docs.some(d=>d.id===item.documentId))
    await openDetail(item.documentId);
   if(item.assignmentId)setTimeout(()=>window.dispatchEvent(new CustomEvent('itrack:upload-target',{detail:{id:item.assignmentId}})),60);
   if(item.page==='retrieval'){
    if(item.section==='district'){
     const advanced=document.querySelector('.retrieval-advanced');
     if(advanced)advanced.open=true;
     document.querySelector('.retrieval-advanced .retrieval-district-pick')?.closest('.retrieval-panel')?.scrollIntoView({behavior:'smooth',block:'start'});
    }else document.querySelector('.retrieval-claim-list')?.scrollIntoView({behavior:'smooth',block:'start'});
   }
   if(item.page==='division')document.getElementById('division-current')?.scrollIntoView({behavior:'smooth',block:'start'});
   return;
  }
  if(a==='recovery-scan'){
   if(!districtOversight()||state.view!=='system-recovery')throw Error('District oversight required.');
   state.busy=true;
   try{
    const [standard,misfiled,integrity]=await Promise.all([
     db.rpc('i_track_recovery_scan'),
     db.rpc('i_track_recovery_review_assignments'),
     yesAdmin()?db.rpc('i_track_integrity_overview'):Promise.resolve({data:null,error:null})
    ]);
    if(standard.error||misfiled.error||integrity.error)throw standard.error||misfiled.error||integrity.error;
    state.recoveryScan=standard.data;
    state.misfiledReview=misfiled.data;
    if(yesAdmin())state.integrityOverview=integrity.data||null;
    show();
    pop('Record and announcement-assignment checks completed. No files or records were changed.');
   }finally{state.busy=false;}
   return;
  }
  if(a==='recovery-reassign'){
   if(!yesAdmin()||state.view!=='system-recovery')throw Error('Administrator required.');
   const item=(state.misfiledReview?.items||[]).find(x=>x.submission_id===t.dataset.id);
   if(!item)throw Error('Run the missing-record check again.');
   const destination=document.getElementById('repair-dest-'+item.submission_id)?.value||'';
   const target=(item.target_options||[]).find(x=>x.assignment_id===destination);
   if(!target)throw Error('Select the correct available announcement before continuing.');
   if(!confirm('Confirm the existing file "'+item.filename+'" belongs under '+target.announcement_code+' — '+target.announcement+' for '+item.school_name+'? Do not move a real submission without reviewing it.'))return;
   const reason=prompt('Explain why this file belongs to the selected announcement (at least 15 characters):');
   if(!reason||reason.trim().length<15)return;
   if(!confirm('Correct the announcement association without reuploading? Original receipt time and pending-verification status remain unchanged.'))return;
   state.busy=true;
   try{
    const move=await db.rpc('i_track_recovery_reassign',{
     p_submission_id:item.submission_id,p_target_assignment_id:destination,p_reason:reason.trim()
    });
    if(move.error)throw move.error;
    const [normal,recheck,updates]=await Promise.all([
      db.rpc('i_track_recovery_scan'),
      db.rpc('i_track_recovery_review_assignments'),
      db.rpc('i_track_system_updates')
    ]);
    if(normal.error||recheck.error||updates.error)throw normal.error||recheck.error||updates.error;
    state.recoveryScan=normal.data;state.misfiledReview=recheck.data;state.systemUpdates=updates.data||[];
    show();pop('Announcement association corrected. File and original upload timestamp preserved. Approval remains pending.');
   }finally{state.busy=false;}
   return;
  }
  if(a==='recovery-approve'){
   if(!yesAdmin()||state.view!=='system-recovery')throw Error('Administrator required.');
   const item=(state.recoveryScan?.findings||[]).find(x=>x.id===t.dataset.id&&x.recoverable);
   if(!item)throw Error('Item no longer eligible. Run the scan again.');
   if(!confirm('Have you personally verified that the original file still exists in the private district Drive, with the correct uploader and destination? Do not proceed without checking.'))return;
   const reason=prompt('Describe how you verified the Drive file and original submission (minimum 10 characters):');
   if(!reason||reason.trim().length<10)return;
   if(!confirm('Recover ONLY this verified record? The original tracking and receipt time will be preserved. Announcement approvals remain pending.'))return;
   state.busy=true;
   try{
    const {error}=await db.rpc('i_track_recovery_apply',{p_attempt_id:item.id,p_confirm_drive:true,p_reason:reason.trim()});
    if(error)throw error;
    const [scan,updates]=await Promise.all([db.rpc('i_track_recovery_scan'),db.rpc('i_track_system_updates')]);
    if(scan.error||updates.error)throw scan.error||updates.error;
    state.recoveryScan=scan.data;state.systemUpdates=updates.data||[];
    show();pop('Verified record recovered. Review the corresponding document and approval status.');
   }finally{state.busy=false;}
   return;
  }
  if(a==='recovery-publish'){
   if(!yesAdmin()||state.view!=='system-recovery')throw Error('Administrator required.');
   const title=document.getElementById('recovery-update-title')?.value.trim()||'';
   const summary=document.getElementById('recovery-update-summary')?.value.trim()||'';
   if(title.length<3||summary.length<3)throw Error('Enter the update title and completed change details.');
   if(!confirm('Publish this update to all active SRII i-TRACK users? Only publish changes already verified live.'))return;
   const {error}=await db.rpc('i_track_system_publish_update',{p_title:title,p_summary:summary});
   if(error)throw error;
   const updates=await db.rpc('i_track_system_updates');if(updates.error)throw updates.error;
   state.systemUpdates=updates.data||[];show();pop('Verified system update published.');
   return;
  }
  if(a==='maintenance-refresh'){await readMaintenance();show();return;}
  if(a==='maintenance-toggle'){if(!yesAdmin())throw Error('Admin only');const next=!state.maintenance.enabled;if(!confirm(next?'Turn ON Maintenance Mode? Regular users will see a maintenance notice.':'Turn OFF Maintenance Mode and reopen the app for regular users?'))return;const {error}=await db.rpc('i_track_set_maintenance',{p_enabled:next});if(error)throw error;await readMaintenance();show();pop(next?'Maintenance Mode enabled.':'Maintenance Mode disabled.');return;}
  if(state.maintenance.enabled&&!yesAdmin()&&a!=='logout'){await readMaintenance();show();return;}
  if(a==='retrieval-refresh'){await load();return;}
  if(a==='retrieval-tab'){
   if(!['division','mine','receive'].includes(t.dataset.tab))return;
   state.retrievalTab=t.dataset.tab;show();return;
  }
  if(a==='retrieval-dismiss-recent'){state.retrievalRecent=[];show();return;}
  if(a==='retrieval-slip-clear'||a==='retrieval-slip-my'||a==='retrieval-slip-others'){
   const all=state.retrievalData.my_batch_items||[];
   if(a==='retrieval-slip-clear')state.retrievalSlipPicked.clear();
   else {
    const pickMine=a==='retrieval-slip-my';
    for(const i of all)if((i.owner_id===state.session.user.id)===pickMine)state.retrievalSlipPicked.add(i.item_id);
   }
   document.querySelectorAll('.retrieval-slip-pick').forEach(c=>c.checked=state.retrievalSlipPicked.has(c.value));
   refreshRetrievalCheckboxCounters();return;
  }
  if(a==='retrieval-print-pickup'){
   const eligible=state.retrievalData.my_batch_items||[];
   // The slip offered right after a pickup covers exactly the documents just retrieved.
   const wanted=t.dataset.recent?new Set(state.retrievalRecent||[]):state.retrievalSlipPicked;
   const chosen=eligible.filter(i=>wanted.has(i.item_id));
   if(!chosen.length)throw Error('Select at least one previously retrieved document.');
   if(!window.ITRACK_PRINT?.renderPickupSlip)throw Error('Refresh: the optional retrieval slip template was not loaded.');
   const html=window.ITRACK_PRINT.renderPickupSlip({name:state.profile.display_name,position:state.profile.position_title},chosen);
   const win=window.open('','_blank');if(!win)throw Error('Allow popups to print the optional retrieval slip.');
   win.document.write(html);win.document.close();
   await Promise.all([...win.document.images].map(img=>img.complete?Promise.resolve():new Promise(resolve=>{
     img.onload=resolve;img.onerror=resolve;setTimeout(resolve,3500);
   })));
   await win.document.fonts?.ready;win.focus();win.print();return;
  }
  if(a==='retrieval-pickup-group'){
   const items=state.retrievalData.available||[];
   const number=t.dataset.trans||'';
   const ids=items.filter(x=>(x.transmittal_number||'')===number).map(x=>x.item_id);
   if(!ids.length)throw Error('Nothing from this transmittal is waiting at Division any more. Refresh the page.');
   if(!confirm('Confirm you physically collected '+(ids.length===1?'this document':'all '+ids.length+' documents')+(number?' of '+number:'')+' from the Division Office?'))return;
   state.retrievalPicked.clear();
   state.retrievalRecent=ids;
   try{await executeRetrievalAction('pickup',{p_item_ids:ids},result=>{
     const completed=Number(result?.auto_completed||0);
     return 'Retrieved '+ids.length+' document(s). '+
       (completed?completed+' of yours were completed automatically. ':'')+
       'You can print a retrieval slip now.';
    });}catch(error){state.retrievalRecent=[];throw error;}
   return;
  }
  if(a==='retrieval-pickup'){
   const items=state.retrievalData.available||[];
   const checked=[...state.retrievalPicked].filter(id=>items.some(x=>x.item_id===id));
   if(!checked.length)throw Error('Check at least one document currently submitted to Division.');
   if(!confirm('Confirm you physically collected '+checked.length+' document(s) from the Division Office? This cannot be undone by clicking Back.'))return;
   state.retrievalPicked.clear();
   state.retrievalRecent=checked;
   try{await executeRetrievalAction('pickup',{p_item_ids:checked},result=>{
     const completed=Number(result?.auto_completed||0);
     return 'Retrieved '+checked.length+' document(s). '+
       (completed?completed+' document(s) personally retrieved by their rightful owner were automatically completed. ':
       'Documents collected for others remain in the retriever\'s custody. ')+
       'You can print a retrieval slip now.';
    });}catch(error){state.retrievalRecent=[];throw error;}
   return;
  }
  if(a==='retrieval-prepare'){
   const candidate=state.retrievalData.my_batch_items||[];
   const activeTurnover=new Set((state.retrievalData.turnover_items||[]).map(x=>x.item_id));
   const checked=[...state.retrievalTurnoverPicked].filter(id=>candidate.some(x=>x.item_id===id&&x.division_status==='retrieved_from_division'&&!activeTurnover.has(id)));
   if(!checked.length)throw Error('Check one or more documents in your retrieval batches.');
   const recipient=document.getElementById('retrieval-district-recipient')?.value;
   const district=state.retrievalData.district_recipients?.find(x=>x.id===recipient);
   if(!district)throw Error('Select an approved District receiving person.');
   if(!confirm('Prepare one turnover slip for '+checked.length+' selected document(s) addressed to '+district.name+'? No physical handoff is recorded yet.'))return;
   state.retrievalTurnoverPicked.clear();
   await executeRetrievalAction('prepare',{p_item_ids:checked,p_recipient:recipient},'Turnover slip prepared. Print it before confirming physical handoff.');
   return;
  }
  if(a==='retrieval-handoff'){
   const turnover=state.retrievalData.turnovers?.find(x=>x.id===t.dataset.id);
   if(!turnover||turnover.retriever_id!==state.session.user.id||turnover.status!=='prepared')throw Error('Only your prepared turnover can be handed over.');
   if(!confirm('Have you physically handed the documents on '+turnover.number+' to '+turnover.recipient_name+'? The District must acknowledge them separately.'))return;
   await executeRetrievalAction('handoff',{p_turnover:turnover.id},'Physical handoff recorded. Waiting for District acknowledgment.');
   return;
  }
  if(a==='retrieval-discard'){
   const turnover=state.retrievalData.turnovers?.find(x=>x.id===t.dataset.id);
   if(!turnover||turnover.retriever_id!==state.session.user.id||turnover.status!=='prepared')throw Error('Only your prepared slip can be discarded.');
   if(!confirm('Discard draft turnover slip '+turnover.number+'? Its documents remain with the retriever and can be selected again.'))return;
   await executeRetrievalAction('discard',{p_turnover:turnover.id},'Prepared slip discarded. Documents remain available for another slip.');
   return;
  }
  if(a==='retrieval-district-ack'){
   const current=state.retrievalData.district_queue||[];
   const checked=[...state.retrievalDistrictPicked].filter(id=>current.some(x=>x.item_id===id));
   if(!checked.length)throw Error('Check documents physically received at District.');
   if(!confirm('Acknowledge actual District custody of '+checked.length+' selected document(s)? They will still require rightful-owner receipt.'))return;
   state.retrievalDistrictPicked.clear();
   await executeRetrievalAction('district_ack',{p_item_ids:checked},'District receipt recorded for '+checked.length+' document(s).');
   return;
  }
  if(a==='retrieval-claim'){
   const item=state.retrievalData.claimable?.find(x=>x.item_id===t.dataset.id);
   if(!item)throw Error('Only your own claimable document can be confirmed.');
   if(!confirm('Confirm you personally received '+item.document_label+' ('+item.tracking_number+')? This completes the physical document routing.'))return;
   await executeRetrievalAction('claim',{p_item:item.item_id},'Final receipt confirmed. Document routing completed.');
   return;
  }
  if(a==='retrieval-set-owner'){
   const item=state.retrievalData.manageable_owners?.find(x=>x.item_id===t.dataset.id);
   if(!item)throw Error('You are not authorized to designate this document owner.');
   const ownerId=document.getElementById('retrieval-owner-'+item.item_id)?.value;
   const owner=state.retrievalData.claimant_accounts?.find(x=>x.id===ownerId);
   if(!owner)throw Error('Choose an approved registered rightful owner.');
   if(ownerId===item.owner_id)throw Error('That person is already the rightful owner.');
   if(!confirm('Designate '+owner.name+' as the rightful owner of '+item.tracking_number+'? They alone can confirm final receipt.'))return;
   await executeRetrievalAction('set_owner',{p_item:item.item_id,p_owner:ownerId},'Rightful owner updated; original sender and history remain unchanged.');
   return;
  }
  if(a==='retrieval-print'){
   const turnover=state.retrievalData.turnovers?.find(x=>x.id===t.dataset.id);
   if(!turnover)throw Error('Turnover slip not found. Refresh the list.');
   const list=(state.retrievalData.turnover_items||[]).filter(x=>x.turnover_id===turnover.id);
   if(!list.length)throw Error('No documents on this turnover slip.');
   if(!window.ITRACK_PRINT?.renderRetrievalSlip)throw Error('Retrieval print template not loaded. Refresh the app.');
   const turnoverNo=turnover.number||turnover.turnover_number||'';
   const html=window.ITRACK_PRINT.renderRetrievalSlip(turnover,list,{qr:turnoverNo?window.ITRACK_QR?.forCode(turnoverNo,360)||'':'',qrCode:turnoverNo});
   const win=window.open('','_blank');
   if(!win)throw Error('Allow popups to print the turnover slip.');
   win.document.write(html);win.document.close();
   await Promise.all([...win.document.images].map(img=>img.complete?Promise.resolve():new Promise(resolve=>{
    img.onload=resolve;img.onerror=resolve;setTimeout(resolve,3500);
   })));
   await win.document.fonts?.ready;win.focus();win.print();return;
  }
  if(a==='types-review'){
   if(!yesAdmin())throw Error('Administrator required');
   const id=Number(t.dataset.id),approved=t.dataset.decision==='approve';
   const entry=state.adminDocumentTypes.requests?.find(x=>Number(x.id)===id);
   if(!entry)throw Error('This suggestion is no longer pending. Refresh.');
   const reason=approved?null:prompt('Reason for rejecting '+entry.name+' (optional)');
   if(reason===null&&!approved)return;
   if(!confirm((approved?'Approve':'Reject')+' the document type "'+entry.name+'"?'))return;
   state.busy=true;try{
    const {error}=await db.rpc('i_track_review_document_type_request',{p_request_id:id,p_approve:approved,p_note:reason||null});
    if(error)throw error;await load();pop('Document type '+(approved?'approved':'rejected')+'.');
   }finally{state.busy=false;}return;
  }
  if(a==='types-add'||a==='types-toggle'){
   if(!yesAdmin())throw Error('Administrator required');
   const action=a==='types-add'?'add':t.dataset.act;
   const name=a==='types-add'?clean(document.getElementById('types-new-name')?.value):t.dataset.name;
   if(name.length<2)throw Error('Enter a document type with at least two characters.');
   if(!confirm((action==='add'?'Add':action==='deactivate'?'Deactivate':'Reactivate')+' document type "'+name+'"?'))return;
   state.busy=true;try{
    const {error}=await db.rpc('i_track_document_type_manage',{p_action:action,p_name:name});
    if(error)throw error;await load();pop('Document type '+(action==='add'?'added':action==='deactivate'?'deactivated':'reactivated')+'.');
   }finally{state.busy=false;}return;
  }
  if(a==='district-open'){
   if(!state.districtData.transmittals?.some(x=>x.id===t.dataset.id))throw Error('Transmittal not found. Reopen District Transmittals.');
   state.districtSelected=t.dataset.id;state.districtNew=false;state.districtSubmitKey=null;show();return;
  }
  if(a==='district-new'){state.districtNew=true;show();return;}
  if(a==='district-step'){
   const id=state.districtSelected||state.districtData?.transmittals?.[0]?.id;
   if(!id||state.districtNew)return;
   state.districtStep={...(state.districtStep||{}),[id]:Number(t.dataset.step)||1};show();
   document.querySelector('.guide')?.scrollIntoView({behavior:'smooth',block:'start'});return;
  }
  if(a==='district-create'){
   const school=state.schools.find(x=>x.id===state.districtSchoolId);
   if(!school||!school.is_active)throw Error('Choose an active school.');
   const eligible=state.districtData.eligible||[];
   const checked=[...state.districtPicked].filter(id=>eligible.some(x=>x.id===id&&x.school_id===school.id));
   const others=otherPicks('#district-create-list .district-other-pick:checked');
   if(!checked.length&&!others.length)throw Error('Check the documents to bring to the District Office.');
   const addr=clean(document.getElementById('district-address')?.value);
   state.busy=true;try{
    const {data,error}=others.length?
     await db.rpc('i_track_district_create_with_others',{p_school:school.id,p_address:addr,p_document_ids:checked,p_others:others}):
     await db.rpc('i_track_district_action',{p_action:'create',p_school:school.id,p_address:addr,p_document_ids:checked});
    if(error)throw error;
    state.districtPicked.clear();state.districtOtherPicked?.clear();state.districtSelected=data.id;state.districtNew=false;
    state.districtStep={...(state.districtStep||{}),[data.id]:2};
    await load();pop('District transmittal '+data.number+' created. Next: print the slip.');
   }finally{state.busy=false;}return;
  }
  if(a==='district-submit'){
   const trans=state.districtData.transmittals?.find(x=>x.id===state.districtSelected)||
    state.districtData.transmittals?.[0];
   if(!trans||trans.prepared_by!==state.session.user.id)throw Error('Only the preparer may submit this transmittal.');
   const items=state.districtData.items||[];
   const checked=[...state.districtSubmitPicked].filter(id=>items.some(i=>i.id===id&&i.transmittal_id===trans.id&&i.item_status==='in_transmittal'));
   if(!checked.length)throw Error('Check the documents actually submitted to the District Office.');
   const day=document.getElementById('district-actual-date')?.value;
   if(!day)throw Error('Enter actual physical submission date.');
   const noReturn=items.filter(i=>checked.includes(i.id)&&!i.return_required).length;
   if(!confirm('Confirm you physically submitted '+checked.length+' selected document(s) on '+day+
      '? '+noReturn+' No Return document(s) will become Completed immediately. This action is audited.'))return;
   state.busy=true;try{
    const {error}=await db.rpc('i_track_district_action',{p_action:'submit',p_transmittal:trans.id,
     p_item_ids:checked,p_actual_date:day});
    if(error)throw error;state.districtSubmitPicked.clear();await load();
    pop('Actual District submission recorded. '+noReturn+' No Return document(s) completed.');
   }finally{state.busy=false;}return;
  }
  if(a==='district-cancel-item'){
   const it=state.districtData.items?.find(x=>x.id===t.dataset.id);
   if(!it||it.item_status!=='in_transmittal')throw Error('Only draft items can be removed.');
   if(!confirm('Remove '+it.tracking_number+' from this draft transmittal? It remains in My Documents.'))return;
   state.busy=true;try{
    const {error}=await db.rpc('i_track_district_action',{p_action:'cancel',p_transmittal:it.transmittal_id,p_item:it.id});
    if(error)throw error;await load();pop('Draft item removed.');
   }finally{state.busy=false;}return;
  }
  if(a==='district-ready'||a==='district-claim'){
   const it=(a==='district-ready'?state.districtData.items:state.districtData.claimable)?.find(x=>x.id===t.dataset.id);
   if(!it)throw Error('Document not found in your District queue.');
   if(!confirm(a==='district-ready'?'Confirm the physical document '+it.tracking_number+' has returned from District and is now ready for its rightful owner?':
    'Confirm you personally received '+it.tracking_number+' from District? This completes its routing.'))return;
   state.busy=true;try{
    const {error}=await db.rpc('i_track_district_action',{p_action:a==='district-ready'?'ready':'claim',p_item:it.id});
    if(error)throw error;await load();pop(a==='district-ready'?'Ready for rightful owner confirmation.':'Final District document receipt confirmed.');
   }finally{state.busy=false;}return;
  }
  if(a==='district-assign-owner'){
   const it=state.districtData.items?.find(x=>x.id===t.dataset.id);
   if(!it)throw Error('District document not available.');
   const people=state.districtData.people||[];
   const chosen=prompt('Choose rightful owner for '+it.tracking_number+' (enter number):\\n'+
    people.map((p,i)=>(i+1)+'. '+p.name+' — '+(p.position||'')).join('\\n'));
   if(!chosen)return;
   const person=people[Number(chosen)-1];
   if(!person)throw Error('Choose a valid registered user number.');
   if(!confirm('Set '+person.name+' as the rightful owner of '+it.tracking_number+'?'))return;
   state.busy=true;try{
    const {error}=await db.rpc('i_track_district_action',{p_action:'set_owner',p_item:it.id,p_owner:person.id});
    if(error)throw error;await load();pop('Rightful owner assigned; document history preserved.');
   }finally{state.busy=false;}return;
  }
  if(a==='district-print'){
   const trans=state.districtData.transmittals?.find(x=>x.id===t.dataset.id);
   if(!trans)throw Error('Choose District transmittal to print.');
   const docs=(state.districtData.items||[]).filter(x=>x.transmittal_id===trans.id&&x.item_status!=='cancelled');
   if(!docs.length)throw Error('No active documents on the slip.');
   if(!window.ITRACK_DISTRICT_PRINT?.render)throw Error('District printable form not loaded. Refresh.');
   const html=window.ITRACK_DISTRICT_PRINT.render(trans,docs,{qr:window.ITRACK_QR?.forCode(trans.number||trans.transmittal_number,360)||''});
   const win=window.open('','_blank');if(!win)throw Error('Allow popups to print your transmittal.');
   win.document.write(html);win.document.close();
   await Promise.all([...win.document.images].map(img=>img.complete?Promise.resolve():new Promise(resolve=>{
     img.onload=resolve;img.onerror=resolve;setTimeout(resolve,4000);
   })));
   win.focus();win.print();
   state.districtPrinted={...(state.districtPrinted||{}),[trans.id]:true};
   state.districtStep={...(state.districtStep||{}),[trans.id]:3};show();return;
  }
  if(a==='document-save-return-rule'){
   const d=state.docs.find(x=>x.id===t.dataset.id);
   if(!d||d.status==='completed'||!['district','division'].includes(d.destination))
    throw Error('Only unfinished District/Division documents may change their return rule.');
   const required=document.getElementById('document-return-rule')?.value==='yes';
   if(!confirm('Set '+d.tracking_number+' to '+(required?'For Return':'No Return')+'? This affects when routing becomes Completed.'))return;
   state.busy=true;try{
    const {error}=await db.rpc('i_track_set_document_return_rule',{p_document:d.id,p_return_required:required});
    if(error)throw error;await load();await openDetail(d.id);pop('Return rule saved for '+d.tracking_number+'.');
   }finally{state.busy=false;}return;
  }
    if(a==='personal-save'){
   const d=state.docs.find(x=>x.id===t.dataset.id);
   if(!d||d.destination!=='personal'||d.completion_kind!=='personal_record'||d.created_by!==state.session.user.id)
    throw Error('Only your completed personal record can be edited.');
   const title=clean(document.getElementById('personal-edit-title')?.value);
   const type=clean(document.getElementById('personal-edit-type')?.value);
   const notes=clean(document.getElementById('personal-edit-notes')?.value);
   if(!title||!state.docTypes.some(x=>x.name===type))throw Error('Enter a title and approved document type.');
   if(!confirm('Save changes to '+d.tracking_number+'? Original tracking number and audit history will remain.'))return;
   state.busy=true;try{
    const {error}=await db.rpc('i_track_edit_personal',{p_document:d.id,p_subject:title,p_document_type:type,p_notes:notes});
    if(error)throw error;
    await load();await openDetail(d.id);pop('Personal record updated; tracking ID unchanged.');
   }finally{state.busy=false;}return;
  }
  if(a==='personal-forward'){
   const d=state.docs.find(x=>x.id===t.dataset.id);
   if(!d||d.destination!=='personal'||d.completion_kind!=='personal_record'||d.created_by!==state.session.user.id)
    throw Error('Only your completed personal record can be forwarded.');
   const destination=document.getElementById('personal-forward-destination')?.value;
   const recipient=document.getElementById('personal-forward-recipient')?.value||null;
   const returns=document.getElementById('personal-forward-return')?.value==='yes';
   if(!['school','district','division'].includes(destination))throw Error('Choose destination.');
   if(!confirm('Reopen '+d.tracking_number+' for '+destination+'? It will become In Progress and preserve the original tracking ID and history.'))return;
   state.busy=true;try{
    const {error}=await db.rpc('i_track_forward_personal',{
     p_document:d.id,p_destination:destination,p_recipient_id:recipient,p_return_required:returns});
    if(error)throw error;
    state.modal=null;await load();pop('Personal document forwarded. Continue in '+(destination==='district'?'District Transmittals':destination==='division'?'Division Transmittals':'My Documents')+'.');
   }finally{state.busy=false;}return;
  }
  if(a==='division-item-rule'){
   const i=state.divisionData.items?.find(x=>x.id===t.dataset.id);
   if(!i||i.division_status!=='in_transmittal')throw Error('Return rule cannot change after physical submission.');
   const required=t.dataset.return==='yes';
   if(!confirm('Set '+i.tracking_number+' to '+(required?'For Return':'No Return')+'? This choice determines its completion at actual Division submission.'))return;
   state.busy=true;try{
    const {error}=await db.rpc('i_track_division_item_rule',{p_item:i.id,p_return_required:required});
    if(error)throw error;await load();pop('Division transmittal item return rule saved.');
   }finally{state.busy=false;}return;
  }
  if(a==='division-admin-search'){if(!yesAdmin())throw Error('Admin only');const query=document.getElementById('division-admin-query')?.value?.trim()||'';if(query.length<2)throw Error('Enter at least two characters.');const {data,error}=await db.rpc('i_track_division_admin_find',{p_query:query});if(error)throw error;state.divisionQuery=query;state.divisionSearchResults=data||[];show();return;}
  if(a==='division-admin-resolve'){if(!yesAdmin())throw Error('Admin only');const d=state.divisionSearchResults.find(x=>x.id===t.dataset.id);if(!d)throw Error('Document not found');const reason=prompt('Reason for '+t.dataset.act+' (required)');if(!reason?.trim())return;if(!confirm('Apply '+t.dataset.act+' to '+d.tracking_number+'?'))return;const {error}=d.last_item_id?await db.rpc('i_track_division_action',{p_action:t.dataset.act==='received'?'admin_received':t.dataset.act==='corrected'?'correct':t.dataset.act,p_transmittal:d.last_transmittal_id,p_item:d.last_item_id,p_reason:reason.trim()}):await db.rpc('i_track_division_admin_resolve',{p_document:d.id,p_resolution:t.dataset.act,p_reason:reason.trim()});if(error)throw error;state.divisionSearchResults=[];await load();pop('Resolution recorded.');return;}
  if(a==='direct-division'){
   if(!confirm('Forward this document to Division transmittals? The tracking number will remain unchanged.'))return;
   const {error}=await db.rpc('i_track_change_document_destination',{p_document:t.dataset.id,p_destination:'division'});
   if(error)throw error;state.modal=null;await load();pop('Document is ready for any authorized Division transmittal.');return;
  }
  if(a==='document-change-destination'){
   const dest=document.getElementById('document-destination')?.value;
   const {error}=await db.rpc('i_track_change_document_destination',{p_document:t.dataset.id,p_destination:dest});
   if(error)throw error;state.modal=null;await load();pop('Destination updated.');return;
  }
  if(a==='oversight-toggle-uploads'){if(!districtOversight()||state.view!=='reports')throw Error('District oversight reports required.');state.oversightShowAllUploads=!state.oversightShowAllUploads;show();return;}
  if(a==='report-uploads'){
   state.reportUploadAnnouncement=t.dataset.id||'';show();
   document.getElementById('report-uploads')?.scrollIntoView({behavior:'smooth',block:'start'});return;
  }
  if(a==='transmittal-rename'){
   const item=state.divisionData.items.find(x=>x.id===t.dataset.id);if(!item)throw Error('Transmittal item not found.');
   const newName=prompt('Edit the printed document name (tracking ID stays unchanged):',item.document_label);
   if(!newName||newName.trim()===item.document_label)return;
   const {error}=await db.rpc('i_track_edit_transmittal_item',{p_item:item.id,p_label:newName.trim()});if(error)throw error;
   await load();pop('Printed document name updated.');return;
  }
  if(a==='draft-remove-item'){
   const trans=state.divisionData.transmittals.find(x=>x.id===state.divisionSelected)||state.divisionData.transmittals[0];
   const item=state.divisionData.items.find(x=>x.id===t.dataset.id);
   if(!trans||!item||item.transmittal_id!==trans.id)throw Error('Item not found in selected transmittal.');
   if(!confirm('Remove '+item.document_label+' from this draft? It will become selectable in transmittals again.'))return;
   const {error}=await db.rpc('i_track_edit_draft_transmittal',{p_transmittal:trans.id,p_action:'remove',p_item:item.id});
   if(error)throw error;
   await load();pop('Removed from draft. The original tracking ID is unchanged.');return;
  }
  if(a==='division-step'){
   const id=state.divisionSelected||state.divisionData?.transmittals?.[0]?.id;
   if(!id||state.divisionNew)return;
   state.divisionStep={...(state.divisionStep||{}),[id]:Number(t.dataset.step)||1};show();
   document.querySelector('.guide')?.scrollIntoView({behavior:'smooth',block:'start'});return;
  }
  if(a==='draft-add-other'){
   const trans=state.divisionData.transmittals.find(x=>x.id===state.divisionSelected)||state.divisionData.transmittals[0];
   const d=(state.otherEligible||[]).find(x=>x.id===t.dataset.id);
   if(!trans||!d)throw Error('Select a transmittal and a document.');
   const back=(state.otherReturn?.[d.id]??true)===true;
   state.busy=true;try{
    const {error}=await db.rpc('i_track_division_add_other',{p_transmittal:trans.id,p_document:d.id,p_return_required:back});
    if(error)throw error;
   }finally{state.busy=false;}
   await load();pop('Added to '+trans.transmittal_number+' ('+(back?'For Return':'No Return')+').');return;
  }
  if(a==='draft-add-one'){
   const trans=state.divisionData.transmittals.find(x=>x.id===state.divisionSelected)||state.divisionData.transmittals[0];
   if(!trans)throw Error('Select a transmittal.');
   const compliance=t.dataset.kind==='compliance';
   state.busy=true;try{
    const {error}=await db.rpc('i_track_edit_draft_transmittal',compliance?
     {p_transmittal:trans.id,p_action:'add_compliance',p_compliance:t.dataset.id}:
     {p_transmittal:trans.id,p_action:'add_document',p_document:t.dataset.id});
    if(error)throw error;
   }finally{state.busy=false;}
   await load();pop('Added to '+trans.transmittal_number+'.');return;
  }
  if(a==='proof-take'){
   const kind=t.dataset.kind,id=t.dataset.id,number=t.dataset.number||'';
   if(!window.ITRACK_PROOF)throw Error('Refresh the page, then try again.');
   window.ITRACK_PROOF.open({number,taker:state.profile?.display_name||'',
    save:async(blob,f)=>{
     const path=kind+'/'+id+'/'+crypto.randomUUID()+'.jpg';
     const put=await db.storage.from(PROOF_BUCKET).upload(path,blob,{contentType:'image/jpeg',upsert:false});
     if(put.error)throw put.error;
     const {error}=await db.rpc('i_track_add_proof_photo',{p_kind:kind,p_transmittal:id,p_file_path:path,
      p_receiver_name:f.receiver,p_receiver_position:f.position||null,p_receiver_agreed:true,p_file_size:blob.size});
     if(error)throw error;
    },
    onSaved:async()=>{await loadProofs(kind,id);pop('Proof photo saved. Thank you!');}});
   return;
  }
  if(a==='receipt-take'){
   const kind=t.dataset.kind,id=t.dataset.id,number=t.dataset.number||'';
   if(!window.ITRACK_PROOF)throw Error('Refresh the page, then try again.');
   const docId=state.modal==='detail'?state.detail?.id:null;
   window.ITRACK_PROOF.open({mode:'receipt',number,taker:state.profile?.display_name||'',receiver:t.dataset.receiver||'',
    save:async(blob,f)=>{
     const path=kind+'/'+id+'/'+crypto.randomUUID()+'.jpg';
     const put=await db.storage.from(RECEIPT_BUCKET).upload(path,blob,{contentType:'image/jpeg',upsert:false});
     if(put.error)throw put.error;
     const {data,error}=await db.rpc('i_track_record_receipt_photo',{p_kind:kind,p_target:id,p_file_path:path,
      p_receiver_name:f.receiver,p_receiver_position:f.position||null,p_file_size:blob.size});
     if(error)throw error;
     return data;
    },
    onSaved:async()=>{
     await load();
     if(docId&&state.docs.some(d=>d.id===docId))await openDetail(docId);
     pop('Photo saved. It now counts as received.');
    }});
   return;
  }
  if(a==='receipt-view'){
   const key=t.dataset.key;
   const list=key==='receipt-detail'?(state.detailReceipts||[]):(state.receipts[key]?.list||[]);
   const p=list.find(x=>x.id===t.dataset.id);
   if(!p||!window.ITRACK_PROOF)throw Error('Photo not found. Refresh the page.');
   window.ITRACK_PROOF.view({...p,title:'Proof of receipt'},{canRemove:yesAdmin(),
    onDownload:async()=>{
     const {data,error}=await db.storage.from(RECEIPT_BUCKET).download(p.file_path);
     if(error)throw error;
     const url=URL.createObjectURL(data),link=document.createElement('a');
     const day=new Date(new Date(p.taken_at).getTime()+8*60*60*1000).toISOString().slice(0,10);
     link.href=url;link.download='Receipt_'+String(p.receiver_name||'copy').replace(/[^A-Za-z0-9-]+/g,'_')+'_'+day+'.jpg';
     document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
    },
    onRemove:async()=>{
     const reason=prompt('Why remove this photo? It still counts as received. (required)');if(!reason?.trim())return false;
     const {error}=await db.rpc('i_track_hide_receipt_photo',{p_photo:p.id,p_reason:reason});
     if(error)throw error;
     if(key==='receipt-detail'){state.detailReceipts=state.detailReceipts.filter(x=>x.id!==p.id);show();}
     else await loadReceipts(key);
     pop('Photo removed.');return true;
    }});
   return;
  }
  if(a==='proof-view'){
   const key=t.dataset.key;
   const list=key==='detail'?(state.detailProofs||[]):(state.proofs[key]?.list||[]);
   const p=list.find(x=>x.id===t.dataset.id);
   if(!p||!window.ITRACK_PROOF)throw Error('Photo not found. Refresh the page.');
   const recent=!!p.mine&&Date.now()-new Date(p.taken_at).getTime()<14*60*1000;
   window.ITRACK_PROOF.view({...p,transmittal_number:p.transmittal_number||state.proofArgs[key]?.number||''},{canRemove:yesAdmin()||recent,
    onDownload:async()=>{
     const {data,error}=await db.storage.from(PROOF_BUCKET).download(p.file_path);
     if(error)throw error;
     const url=URL.createObjectURL(data),link=document.createElement('a');
     const day=new Date(new Date(p.taken_at).getTime()+8*60*60*1000).toISOString().slice(0,10);
     link.href=url;link.download='Proof_'+String(p.transmittal_number||state.proofArgs[key]?.number||'handover').replace(/[^A-Za-z0-9-]+/g,'_')+'_'+day+'.jpg';
     document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
    },
    onRemove:async()=>{
     let reason=null;
     if(recent){if(!confirm('Remove this proof photo? You can take a new one.'))return false;}
     else{reason=prompt('Why remove this proof photo? (required)');if(!reason?.trim())return false;}
     const {error}=await db.rpc('i_track_hide_proof_photo',{p_photo:p.id,p_reason:reason});
     if(error)throw error;
     if(key==='detail'){state.detailProofs=state.detailProofs.filter(x=>x.id!==p.id);show();}
     else{const [kind,id]=key.split(':');await loadProofs(kind,id);}
     pop('Proof photo removed.');return true;
    }});
   return;
  }
  if(a==='division-handover'){
   const trans=state.divisionData.transmittals.find(x=>x.id===state.divisionSelected)||state.divisionData.transmittals[0];
   if(!trans)throw Error('Choose a transmittal.');
   const pending=(state.divisionData.items||[]).filter(i=>i.transmittal_id===trans.id&&i.division_status==='in_transmittal'&&!i.admin_removed);
   const chosen=[...document.querySelectorAll('.division-handover-pick:checked')].map(x=>x.value).filter(id=>pending.some(i=>i.id===id));
   if(!chosen.length)throw Error('Include at least one document that you handed over.');
   const day=document.getElementById('division-handover-date')?.value||'';
   const today=new Date(Date.now()+8*60*60*1000).toISOString().slice(0,10);
   if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||day>today)throw Error('Enter the date you handed them over (today or earlier).');
   if(!confirm('Record '+chosen.length+' document(s) as handed to the Division Office on '+short(day+'T12:00:00+08:00')+'?\n\nThis locks the transmittal and cannot be undone.'))return;
   state.busy=true;let recorded=0;
   try{
    if(!trans.assignment_accepted_at){
     const {error}=await db.rpc('i_track_division_action',{p_action:'accept',p_transmittal:trans.id});
     if(error&&!/already accepted/i.test(error.message||''))throw error;
    }
    for(const id of chosen){
     const {error}=await db.rpc('i_track_division_action',{p_action:'submit',p_transmittal:trans.id,p_item:id,p_actual_date:day});
     if(error)throw error;recorded++;
    }
   }catch(ex){
    await load();throw Error(recorded?recorded+' of '+chosen.length+' recorded before an error: '+ex.message:ex.message);
   }finally{state.busy=false;}
   await load();pop(recorded+' document(s) recorded as handed to Division.');return;
  }
  if(a==='pick-all'||a==='pick-none'){
   const scope=document.querySelector(t.dataset.scope||'');
   if(!scope)return;
   const on=a==='pick-all';
   scope.querySelectorAll('input[type="checkbox"]:not(:disabled)').forEach(box=>{
    if(box.checked!==on){box.checked=on;box.dispatchEvent(new Event('change',{bubbles:true}));}
   });
   updatePickList(scope);return;
  }
  if(a==='division-open'){
   if(!state.divisionData.transmittals?.some(x=>x.id===t.dataset.id))throw Error('Transmittal not found. Reopen Division Transmittals.');
   state.divisionSelected=t.dataset.id;state.divisionNew=false;state.transmittalEditing=false;show();return;
  }
  if(a==='division-new'){state.divisionNew=true;state.transmittalEditing=false;show();return;}
  if(a==='division-create'){
   const selected=[...document.querySelectorAll('.division-pick:checked,.division-compliance-pick:checked,.division-other-pick:checked')];
   const docs=selected.filter(c=>c.classList.contains('division-pick')).map(c=>c.value);
   const others=otherPicks('#division-create-list .division-other-pick:checked');
   const compliances=selected.filter(c=>c.classList.contains('division-compliance-pick')).map(c=>c.value);
   const submitter=document.getElementById('division-submitter')?.value;
   if(!selected.length)throw Error('Select a document or verified school submission.');
   if(!submitter)throw Error('Choose a Division submitter.');
   const owners=selected.map(c=>{
    const chosen=c.closest('.division-owner-choice-row')?.querySelector('.division-owner-choice')?.value;
    if(!chosen)throw Error('Choose a rightful owner for each selected document before creating the transmittal.');
    return {kind:c.classList.contains('division-compliance-pick')?'compliance':'document',source_id:c.value,owner_id:chosen};
   });
   state.busy=true;try{
    const {data,error}=others.length?
     await db.rpc('i_track_division_create_with_others',{p_documents:docs,p_compliances:compliances,p_submitter:submitter,p_owners:owners,p_others:others}):
     await db.rpc('i_track_create_mixed_transmittal_with_owners',{p_documents:docs,p_compliances:compliances,p_submitter:submitter,p_owners:owners});
    if(error)throw error;state.divisionOtherPicked?.clear();state.divisionSelected=data.id;state.divisionNew=false;state.transmittalEditing=false;
    // Bringing them yourself needs no separate "accept" click.
    if(submitter===state.profile.id)await db.rpc('i_track_division_action',{p_action:'accept',p_transmittal:data.id});
    state.divisionStep={...(state.divisionStep||{}),[data.id]:2};
    await load();pop('Transmittal '+(data.number||'')+' created. Next: print the forms.');
   }finally{state.busy=false;}return;
  }
  if(a==='division-owner-save'){
   const item=(state.divisionData.items||[]).find(x=>x.id===t.dataset.id);
   const trans=(state.divisionData.transmittals||[]).find(x=>x.id===item?.transmittal_id);
   if(!item||!trans||item.division_status!=='in_transmittal')throw Error('Choose an unsubmitted Division document.');
   const ownerId=document.getElementById('division-owner-edit-'+item.id)?.value;
   const owner=(state.divisionData.people||[]).find(x=>x.id===ownerId);
   if(!owner)throw Error('Choose an approved rightful owner.');
   if(ownerId===item.rightful_owner_id){pop('This person is already the rightful owner.');return;}
   if(!confirm('Assign '+owner.name+' ('+(owner.school_name||'District Office')+') as rightful owner of '+item.tracking_number+'? This determines who will confirm final receipt.'))return;
   state.busy=true;try{
    const {error}=await db.rpc('i_track_assign_division_owner',{p_item:item.id,p_owner:ownerId});
    if(error)throw error;
    await load();pop('Rightful owner updated. Original uploader and document history remain unchanged.');
   }finally{state.busy=false;}return;
  }
  if(a==='letter-fill-bearer'){
   const tr=state.divisionData.transmittals.find(x=>x.id===state.divisionSelected)||state.divisionData.transmittals[0];
   const person=(state.divisionData.people||[]).find(p=>p.id===tr?.assigned_submitter);if(!person)return;
   const set=(id,v)=>{const el=document.getElementById(id);if(el)el.value=v||'';};
   set('letter-bearer-name',person.name);set('letter-bearer-position',person.position);set('letter-bearer-school',person.school_name);
   return;
  }
  if(a==='division-print'||a==='division-word'){
   const t=state.divisionData.transmittals.find(x=>x.id===state.divisionSelected)||state.divisionData.transmittals[0];if(!t)throw Error('Choose a transmittal.');
   if(!state.divisionData.items.some(item=>item.transmittal_id===t.id&&item.division_status!=='cancelled'))throw Error('Add at least one document before printing the transmittal.');
   const PSDS=window.ITRACK_PRINT?.ENDORSER||{name:'SHERILL E. CORTEJO, PhD',position:'School Principal II',office:'OIC, Office of the Public Schools District Supervisor'};
   const signerChoice=document.getElementById('trans-signer-choice')?.value;
   const field=id=>document.getElementById(id)?.value?.trim()||'';
   let signer={name:t.signer_name||PSDS.name,position:t.signer_position||PSDS.position,office:t.signer_office||PSDS.office};
   if(signerChoice==='psds')signer={...PSDS};
   else if(signerChoice==='other'){
    signer={name:field('trans-signer-name'),position:field('trans-signer-position'),office:field('trans-signer-office')};
    if(signer.name.length<2||signer.position.length<2||signer.office.length<2)throw Error('Enter the endorsement signer\'s name, position and office, or choose the OIC-PSDS.');
   }
   const bearer={name:field('letter-bearer-name'),position:field('letter-bearer-position'),school:field('letter-bearer-school')};
   const edits={p_transmittal:t.id,p_name:signer.name,p_position:signer.position,p_office:signer.office,p_school:bearer.school||null};
   const signerChanged=edits.p_name!==t.signer_name||edits.p_position!==t.signer_position||edits.p_office!==t.signer_office;
   if((signerChanged||edits.p_school!==(t.authorized_school_name||null))&&!t.dispatched_at){
     const saved=await db.rpc('i_track_edit_transmittal_signer',edits);if(saved.error)throw saved.error;
     Object.assign(t,{signer_name:edits.p_name,signer_position:edits.p_position,signer_office:edits.p_office,authorized_school_name:edits.p_school});
   }
   // Letter wording: saved changes plus the names typed above (blank stays blank).
   const base=Object.fromEntries(Object.entries(t.print_edits||{}).filter(([k])=>!(signerChanged&&k.startsWith('end.sig.'))));
   base['bearer.name']=esc(bearer.name);base['bearer.position']=esc(bearer.position);base['bearer.school']=esc(bearer.school);
   // Document names typed in the list (an empty box or the original name means no change).
   document.querySelectorAll('.letter-doc-name').forEach(input=>{
    const key='item:'+input.dataset.id,value=input.value.trim();
    if(!value||value===input.dataset.default)delete base[key];else base[key]=esc(value);
   });
   const qrImage=window.ITRACK_QR?.forCode(t.transmittal_number,360)||'';const kind=document.getElementById('division-print-kind')?.value||'both';if(!window.ITRACK_PRINT?.render)throw Error('Official print templates are not loaded. Refresh SRII i-TRACK.');
   const letterItems=state.divisionData.items.filter(i=>i.transmittal_id===t.id),build=(e,editable)=>window.ITRACK_PRINT.render(t,letterItems,kind,state.divisionData.people||[],state.schools,{edits:e,editable,qr:qrImage,qrCode:t.transmittal_number});
   const html=build(base,false);
   if(a==='division-print'&&window.ITRACK_PRINT.editLetters){
    const me=state.profile.id,canSave=t.prepared_by===me||t.assigned_submitter===me||yesAdmin();
    // Keep the names right away, even if the editor is closed without printing.
    if(canSave&&JSON.stringify(base)!==JSON.stringify(t.print_edits||{})){
     const kept=await db.rpc('i_track_save_transmittal_print_edits',{p_transmittal:t.id,p_edits:base});
     if(!kept.error)t.print_edits={...base};
    }
    window.ITRACK_PRINT.editLetters({build,base,canSave,title:'Check and edit the letters · '+t.transmittal_number,
     onSave:async e=>{const {error}=await db.rpc('i_track_save_transmittal_print_edits',{p_transmittal:t.id,p_edits:e});if(error)throw error;t.print_edits=e;},
     onPrint:async(e,w)=>{
      w.document.write(build(e,false));w.document.close();
      await Promise.all([...w.document.images].map(img=>img.complete?Promise.resolve():new Promise(done=>{img.onload=done;img.onerror=done;setTimeout(done,3500);})));
      await w.document.fonts?.ready;w.focus();w.print();
      state.divisionPrinted={...(state.divisionPrinted||{}),[t.id]:true};
      state.divisionStep={...(state.divisionStep||{}),[t.id]:3};show();
     }});
    return;
   }
   if(a==='division-word'){const link=document.createElement('a'),url=URL.createObjectURL(new Blob(['\\ufeff'+html],{type:'application/msword'}));link.href=url;link.download=t.transmittal_number+'.doc';link.click();setTimeout(()=>URL.revokeObjectURL(url),2000);}else{const w=window.open('','_blank');if(!w)throw Error('Allow popups for printing.');w.document.write(html);w.document.close();await Promise.all([...w.document.images].map(img=>img.complete?Promise.resolve():new Promise(done=>{img.onload=done;img.onerror=done;setTimeout(done,3500);})));await w.document.fonts?.ready;w.focus();w.print();
    state.divisionPrinted={...(state.divisionPrinted||{}),[t.id]:true};
    state.divisionStep={...(state.divisionStep||{}),[t.id]:3};show();}return;
  }
  if(a==='division-act'){
   const action=t.dataset.act,trans=state.divisionData.transmittals.find(x=>x.id===state.divisionSelected)||state.divisionData.transmittals[0];if(!trans&&!t.dataset.trans)throw Error('Select a transmittal.');
   const args={p_action:action,p_transmittal:t.dataset.trans||trans.id};if(t.dataset.id)args.p_item=t.dataset.id;
   if(action==='submit'){const day=prompt('Actual date submitted (YYYY-MM-DD)',new Date().toLocaleDateString('en-CA'));if(!day)return;args.p_actual_date=day;}
   if(['reassign','forward'].includes(action)){const people=state.divisionData.people||[];const pick=action==='forward'?prompt('District recipient number:\n'+people.map((p,i)=>(i+1)+'. '+p.name+' — '+(p.position||'')).join('\n')):null;const selected=action==='reassign'?document.getElementById('division-reassign')?.value:people[Number(pick)-1]?.id;if(!selected)return;args[action==='reassign'?'p_submitter':'p_recipient']=selected;}
   if(['sender_received','admin_received','lost','not_for_return','recovered','correct'].includes(action)){const reason=prompt('Written reason (required)');if(!reason?.trim())return;args.p_reason=reason.trim();}
   if(!confirm('Confirm '+action.replaceAll('_',' ')+'? This action is recorded permanently.'))return;
   state.busy=true;try{const {error}=await db.rpc('i_track_division_action',args);if(error)throw error;await load();pop('Document status updated.');}finally{state.busy=false;}return;
  }
  if(a==='retry'){location.reload();return;}
  if(a==='switch'){
   if(state.authMode==='login'&&state.queueTicket){await queueRead();return;}
   state.authMode=state.authMode==='login'?'register':'login';show();return;
  }
  if(a==='queue-copy-link'){await copyPrivateQueueLink();return;}
  if(a==='queue-admin-reissue'){
   if(!yesAdmin())throw Error('Only approved district administrators may reissue queue links.');
   const number=Number(t.dataset.queueNumber);
   const item=state.adminRegistrationQueue.find(x=>Number(x.queue_number)===number);
   if(!item)throw Error('Queue record is no longer on the administrator screen. Refresh Account Approvals.');
   if(!confirm('Reissue PRIVATE access for queue #'+number+' ('+item.full_name+')? The old private link will stop working. Only share the replacement with the correct applicant.'))return;
   const {data,error}=await db.rpc('i_track_admin_reissue_queue_access',{p_queue_number:number});
   if(error)throw error;
   await copyPrivateQueueLink(String(data));
   return;
  }
  if(a==='queue-check'){await queueRead();return;}
  if(a==='queue-rejoin'){queueClear();state.authMode='register';show();return;}
  if(a==='queue-reminder'){queueReminder();pop('Calendar reminder prepared. Import it into your calendar and allow notifications.');return;}
  if(a==='queue-cancel'){
   if(!state.queueTicket)return;
   if(!confirm('Cancel your registration queue place? You will need to join again later.'))return;
   const {data,error}=await db.rpc('i_track_registration_queue_cancel',{p_ticket:state.queueTicket});
   if(error)throw error;
   if(!data)throw Error('This place is no longer cancelable. Check your queue status.');
   queueClear();state.authMode='register';show();pop('Queue place cancelled.');return;
  }
  if(a==='queue-claim'){
   if(!state.queueTicket)throw Error('Queue ticket is missing. Join the registration list again.');
   const {data,error}=await db.rpc('i_track_registration_queue_claim',{p_ticket:state.queueTicket});
   if(error){await queueRead();throw error;}
   if(data!==true)throw Error('This queue slot is not available yet.');
   await queueRead();state.authMode='queue-complete';show();return;
  }
  if(a==='resend-help'){state.authMode='resend';show();return;}
  if(a==='forgot-help'){state.emailHelpReason='';state.authMode='forgot';show();return;}
  if(a==='toggle-password'){
   const fieldId=t.dataset.for;
   const input=fieldId?document.getElementById(fieldId):null;
   if(!input||input.type!=='password'&&input.type!=='text')return;
   const visible=input.type==='password';
   input.type=visible?'text':'password';
   t.setAttribute('aria-pressed',String(visible));
   t.setAttribute('aria-label',(visible?'Hide ':'Show ')+(input.labels?.[0]?.textContent||'password').trim().toLowerCase());
   t.setAttribute('title',visible?'Hide password':'Show password');
   t.innerHTML=visible?eyeOffIcon:eyeIcon;
   input.focus({preventScroll:true});return;
  }
  if(a==='back-to-login'){state.emailHelpReason='';state.authMode='login';show();return;}
  if(a==='theme'){state.theme=state.theme==='dark'?'light':'dark';localStorage.setItem('srii-theme',state.theme);document.documentElement.dataset.theme=state.theme;show();return;}
  if(a==='logout'){try{sessionStorage.removeItem('srii-action-seen-'+state.session?.user?.id);}catch(_){}state.actionItems=[];state.actionPopupOpen=false;await db.auth.signOut();state.session=null;state.profile=null;state.recoveryReady=false;rememberView('dashboard');localStorage.removeItem('srii-current-view');sessionStorage.removeItem('srii-last-announcement');sessionStorage.removeItem('srii-review-announcement');state.modal=null;state.schoolFiles=[];state.accountEmails=[];show();return;}
  if(a==='refresh'){await sync();return;}
  if(a==='export-district-report'){exportDistrictReport();pop('District compliance report prepared.');return;}
  if(a==='notifications-more'){
   if(state.view!=='notifications')return;
   state.notificationLimit+=50;await load();return;
  }
  if(a==='notifications-refresh'){
   if(state.view!=='notifications')return;
   state.notificationLimit=50;await load();return;
  }
  if(a==='go-back'){
   const prev=state.navTrail.pop();
   if(prev&&knownViews.has(prev.page)){
    rememberView(prev.page,{recordHistory:false});
    state.connectedFilter=prev.filter||'';
    if(prev.announcement)state.selectedId=prev.announcement;
   }else{rememberView('dashboard',{recordHistory:false});state.connectedFilter='';}
   state.modal=null;await load();return;
  }
  if(a==='connected-clear'){state.connectedFilter='';show();return;}
  if(a==='monitor-stat'){if(state.view!=='monitoring')throw Error('Open Submission Monitoring first.');state.monitorStatusFilter=t.dataset.filter==='all'?'':t.dataset.filter||'';show();return;}
  if(a==='report-stat'){if(state.view!=='reports')throw Error('Open District Reports first.');state.reportFilter=t.dataset.filter==='all'?'':t.dataset.filter||'';show();return;}
  if(a==='version-order'){
   if(state.view!=='system-updates')throw Error('Open System Updates first.');
   state.versionHistoryLatestFirst=!state.versionHistoryLatestFirst;
   show();return;
  }
  if(a==='version-docs-only'){
   if(state.view!=='system-updates')throw Error('Open System Updates first.');
   state.versionHistoryDocumentedOnly=!state.versionHistoryDocumentedOnly;
   show();return;
  }
  if(a==='feedback-filter'){
   if(!yesAdmin()||state.view!=='feedback-admin')throw Error('Administrator access required.');
   state.feedbackFilter=t.dataset.filter||'all';show();return;
  }
  if(a==='feedback-save'){
   if(!yesAdmin()||state.view!=='feedback-admin')throw Error('Administrator access required.');
   const id=String(t.dataset.id||''),source=t.dataset.source;
   if(!['user','administrator'].includes(source))throw Error('Unrecognized feedback source.');
   const entry=(source==='user'?state.feedbackInbox:state.adminFeedbackEntries).find(f=>String(f.id)===id);
   if(!entry)throw Error('Feedback no longer available. Refresh the inbox.');
   const status=document.getElementById('fb-status-'+source+'-'+id)?.value||'';
   const response=document.getElementById('fb-reply-'+source+'-'+id)?.value.trim()||'';
   if(!['submitted','reviewing','resolved'].includes(status))throw Error('Invalid feedback status.');
   if(response.length>2000)throw Error('Response is too long.');
   const {error}=source==='user'?
    await db.rpc('i_track_admin_feedback_respond',
     {p_feedback_id:entry.id,p_status:status,p_response:response||null}):
    await db.from('i_track_admin_feedback_entries')
     .update({status,admin_response:response||null,updated_at:new Date().toISOString()}).eq('id',entry.id);
   if(error)throw error;
   await load();pop('Feedback status and reply saved.');return;
  }
  if(a==='feedback-delete'){
   if(!yesAdmin()||state.view!=='feedback-admin')throw Error('Administrator access required.');
   const id=Number(t.dataset.id);
   const entry=state.adminFeedbackEntries.find(f=>f.id===id);
   if(!entry)throw Error('Administrator entry not found.');
   if(!confirm('Remove this administrator-entered feedback reference? This will not delete any actual user-submitted report.'))return;
   const {error}=await db.from('i_track_admin_feedback_entries').delete().eq('id',id);
   if(error)throw error;
   await load();pop('Administrator-entered reference removed.');return;
  }
  if(a==='tpl-scan'){
   window.ITRACK_SCAN?.open({onDone:file=>{
    state.templateFile=file;const input=document.getElementById('tpl-file');if(input)input.value='';
    const el=document.getElementById('tpl-file-name');if(el)el.textContent=file.name+' · '+fileSize(file.size);
   }});
   return;
  }
  if(a==='templates-tab'){state.templatesTab=t.dataset.tab==='forms'?'forms':'checklists';state.templateFilterAnn='';show();return;}
  if(a==='samples-open'){
   state.sampleDoc=t.dataset.doc;state.sampleFile=null;
   await signSampleUrls(state.sampleDoc).catch(()=>{});
   state.modal='samples';show();return;
  }
  if(a==='sample-scan'){
   window.ITRACK_SCAN?.open({onDone:file=>{
    state.sampleFile=file;const el=document.getElementById('sample-file-name');
    if(el)el.textContent=file.name+' · '+fileSize(file.size);
   }});
   return;
  }
  if(a==='sample-share'){
   if(isOic())throw Error('OIC-PSDS accounts can open samples but not share them.');
   const key=state.sampleDoc,doc=window.ITRACK_REQUIREMENTS?.docs?.[key];
   if(!doc||doc.personal)throw Error('Samples are not collected for this document.');
   const file=state.sampleFile;
   if(!file)throw Error('Choose the sample file first, or scan the paper.');
   const ext=(/\.[^.]+$/.exec(file.name)||[''])[0].toLowerCase();
   const contentType=SAMPLE_TYPES[ext];
   if(!contentType)throw Error('Use a PDF, Word, Excel, JPG or PNG file.');
   if(file.size<1||file.size>10*1024*1024)throw Error('The file must be smaller than 10 MB. Scan it with the camera or compress it first.');
   if(!document.getElementById('sample-privacy')?.checked)throw Error('Cover or remove personal details first, then tick the box.');
   const note=clean(document.getElementById('sample-note')?.value)||null;
   const safe=file.name.replace(/[^A-Za-z0-9._-]+/g,'_').replace(/^\.+/,'_').slice(-120)||('sample'+ext);
   const path=key+'/'+crypto.randomUUID()+'/'+safe;
   const label=t.innerHTML;state.busy=true;t.disabled=true;t.textContent='Sharing…';
   let version=null;
   try{
    const put=await db.storage.from(SAMPLE_BUCKET).upload(path,file,{contentType,upsert:false});
    if(put.error)throw put.error;
    const {data,error}=await db.rpc('i_track_add_requirement_sample',{p_doc_key:key,p_file_path:path,
     p_file_name:file.name.slice(0,180),p_content_type:contentType,p_note:note,p_privacy_checked:true});
    if(error)throw error;
    version=data?.version??null;
   }catch(err){t.disabled=false;t.innerHTML=label;throw err;}
   finally{state.busy=false;}
   state.sampleFile=null;await loadSamples();await signSampleUrls(key).catch(()=>{});show();
   pop('Thank you! Your sample is shared'+(version?' as Version '+version:'')+'.');return;
  }
  if(a==='sample-download'){
   const x=(state.samples||[]).find(y=>y.id===t.dataset.id);
   if(!x)throw Error('Sample not found. Refresh the page.');
   const label=t.innerHTML;t.disabled=true;t.textContent='Downloading…';
   try{
    const {data,error}=await db.storage.from(SAMPLE_BUCKET).download(x.file_path);
    if(error)throw error;
    const url=URL.createObjectURL(data),link=document.createElement('a');
    link.href=url;link.download=x.file_name||'sample';
    document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
   }finally{t.disabled=false;t.innerHTML=label;}
   return;
  }
  if(a==='sample-remove'){
   const x=(state.samples||[]).find(y=>y.id===t.dataset.id);
   if(!x)throw Error('Sample not found. Refresh the page.');
   let reason=null;
   if(x.mine){if(!confirm('Remove Version '+x.version+'? Other people will no longer see it.'))return;}
   else{reason=prompt('Why remove Version '+x.version+' shared by '+x.uploader_name+'? (required)');if(!reason?.trim())return;}
   const {error}=await db.rpc('i_track_remove_requirement_sample',{p_sample:x.id,p_reason:reason});
   if(error)throw error;
   await loadSamples();await signSampleUrls(state.sampleDoc).catch(()=>{});show();pop('Sample removed.');return;
  }
  if(a==='template-upload'){
   if(!yesAdmin())throw Error('District administrator access required.');
   const title=clean(document.getElementById('tpl-title')?.value);
   const description=clean(document.getElementById('tpl-desc')?.value)||null;
   const announcementId=document.getElementById('tpl-ann')?.value||null;
   let file=state.templateFile||document.getElementById('tpl-file')?.files?.[0];
   if(title.length<2)throw Error('Give the template a title.');
   if(!file)throw Error('Choose the template file.');
   const ext=(/\.[^.]+$/.exec(file.name)||[''])[0].toLowerCase();
   const contentType=TEMPLATE_TYPES[ext];
   if(!contentType)throw Error('Use a Word, Excel, PowerPoint, PDF, JPG or PNG file.');
   const H=window.ITRACK_UPLOAD;
   if(H&&contentType.startsWith('image/')&&file.size>H.TWO_MB){t.textContent='Making the picture smaller…';file=await H.shrinkPicture(file,H.TWO_MB,'image/jpeg');}
   if(file.size<1||file.size>30*1024*1024)throw Error('The file must be smaller than 30 MB.');
   const kept=(/\.[^.]+$/.exec(file.name)||[''])[0].toLowerCase(),upType=TEMPLATE_TYPES[kept]||contentType;
   const safe=file.name.replace(/[^A-Za-z0-9._-]+/g,'_').replace(/^\.+/,'_').slice(-120)||'template'+ext;
   const path=crypto.randomUUID()+'/'+safe;
   state.busy=true;t.disabled=true;t.textContent='Uploading…';
   try{
    const put=await db.storage.from('templates').upload(path,file,{contentType:upType,upsert:false});
    if(put.error)throw put.error;
    const {error}=await db.from('templates').insert({title,description,announcement_id:announcementId,
     file_path:path,file_name:file.name.slice(0,180),content_type:upType,file_size:file.size,uploaded_by:state.profile.id});
    if(error)throw error;
   }finally{state.busy=false;}
   state.templateFile=null;await load();pop('Template uploaded. Everyone can download it now.');return;
  }
  if(a==='template-download'){
   const tpl=(state.templates||[]).find(x=>x.id===t.dataset.id);
   if(!tpl)throw Error('Template not found. Refresh the page.');
   const label=t.innerHTML;t.disabled=true;t.textContent='Downloading…';
   try{
    const {data,error}=await db.storage.from('templates').download(tpl.file_path);
    if(error)throw error;
    const url=URL.createObjectURL(data);
    const link=document.createElement('a');link.href=url;link.download=tpl.file_name||'template';
    document.body.append(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),60000);
   }finally{t.disabled=false;t.innerHTML=label;}
   return;
  }
  if(a==='template-remove'){
   if(!yesAdmin())throw Error('District administrator access required.');
   const tpl=(state.templates||[]).find(x=>x.id===t.dataset.id);
   if(!tpl)throw Error('Template not found. Refresh the page.');
   if(!confirm('Remove "'+tpl.title+'" from Templates? People will no longer see it.'))return;
   const {error}=await db.rpc('i_track_remove_template',{p_template:tpl.id});
   if(error)throw error;
   await load();pop('Template removed.');return;
  }
  if(a==='templates-for'){state.templateFilterAnn=t.dataset.id;state.templatesTab='forms';rememberView('templates');await load();return;}
  if(a==='templates-all'){state.templateFilterAnn='';state.templatesTab='forms';show();return;}
  if(a==='send-reminders'){
   if(!districtOversight())throw Error('District administrator or OIC-PSDS access required.');
   const ann=state.announcements.find(x=>x.id===state.selectedId);
   if(!ann)throw Error('Choose an announcement first.');
   const notYet=(state.monitor||[]).filter(x=>['Pending','Returned for Correction'].includes(x.submission_status)).length;
   const note=prompt('Remind the '+notYet+' school(s) that have not sent "'+ann.title+'"?\n\nThe reminder shows on their Home page and in Actions until they submit.\n\nShort message (optional):','');
   if(note===null)return;
   state.busy=true;try{
    const {data,error}=await db.rpc('i_track_send_reminders',{p_announcement:ann.id,p_message:note.trim()||null});
    if(error)throw error;
    await loadMonitor();show();
    pop(Number(data?.sent)?'Reminder sent to '+data.sent+' school'+(data.sent===1?'':'s')+'.'+(Number(data.recently_reminded)?' '+data.recently_reminded+' had already been reminded in the last 12 hours.':''):
     'Those schools were already reminded in the last 12 hours. Try again later.');
   }finally{state.busy=false;}
   return;
  }
  if(a==='announcement-remove'){
   if(!yesAdmin())throw Error('District administrator access required.');
   const ann=state.announcements.find(x=>x.id===t.dataset.id);
   if(!ann)throw Error('Announcement not found. Refresh the page.');
   const activity=state.announcementActivity?.get(ann.id);
   const files=Number(activity?.files||0),records=Number(activity?.records||0);
   const name=(ann.announcement_code?ann.announcement_code+' — ':'')+ann.title;
   const reason=prompt(files+records>0?
    'Archive "'+name+'"?\n\nIt has '+files+' file(s)'+(records?' and '+records+' submission record(s)':'')+'. Everything is kept and the files stay in Google Drive. '+
    'It leaves the board, Home, reports and the schools\' lists, and stops accepting uploads. You can restore it from the Archive page.\n\nReason (optional):':
    'Delete "'+name+'"?\n\nNo school has sent anything for it. It leaves every list. You can still restore it from the Archive page.\n\nReason (optional):','');
   if(reason===null)return;
   state.busy=true;try{
    const {data,error}=await db.rpc('i_track_archive_announcement',{p_announcement:ann.id,p_reason:reason.trim()||null});
    if(error)throw error;
    if(state.selectedId===ann.id){state.selectedId='';try{sessionStorage.removeItem('srii-last-announcement');}catch(_){}}
    await load();
    pop((data?.kind==='removed'?'Deleted':'Archived')+': '+name+'. It can be restored from the Archive page.');
   }finally{state.busy=false;}
   return;
  }
  if(a==='announcement-restore'){
   if(!yesAdmin())throw Error('District administrator access required.');
   const item=(state.archivedAnnouncements||[]).find(x=>x.id===t.dataset.id);
   if(!item)throw Error('Announcement not found. Refresh the page.');
   const name=(item.announcement_code?item.announcement_code+' — ':'')+item.title;
   if(!confirm('Restore "'+name+'"?\n\nIt goes back on the board as '+label(item.previous_status||'closed')+'.'))return;
   state.busy=true;try{
    const {error}=await db.rpc('i_track_restore_announcement',{p_announcement:item.id});
    if(error)throw error;
    if(state.archiveOpenId===item.id)state.archiveOpenId='';
    await load();pop('Restored: '+name+'.');
   }finally{state.busy=false;}
   return;
  }
  if(a==='archive-files'){
   const id=t.dataset.id;
   if(state.archiveOpenId===id){state.archiveOpenId='';show();return;}
   state.archiveOpenId=id;state.archiveFiles=state.archiveFiles||{};show();
   const {data,error}=await oversightUploadList(id);
   if(error)throw error;
   state.archiveFiles[id]=data||[];show();return;
  }
  if(a==='announcement-submit'){
   const id=t.dataset.id;
   window.ITRACK_UPLOAD_TARGET=id;
   if(state.modal){state.modal=null;}
   if(state.view!=='announcements'){rememberView('announcements');state.connectedFilter='';await load();}
   else show();
   setTimeout(()=>window.dispatchEvent(new CustomEvent('itrack:upload-target',{detail:{id}})),60);
   return;
  }
  if(a==='submit-choice'){state.modal='submit-choice';show();return;}
  if(a==='quick-scan'){
   if(isOic())throw Error('OIC-PSDS accounts can view but not submit or route documents.');
   state.modal='scan-choice';show();return;
  }
  if(a==='quick-scan-go'){
   const target=t.dataset.for,id=t.dataset.id||'';
   state.modal=null;show();
   if(!window.ITRACK_SCAN)throw Error('The camera is still loading. Try again in a moment.');
   window.ITRACK_SCAN.open({onDone:async(file,info)=>{
    const item={original:file,file,type:'scanned_copy'};
    const note=(info?.pages?info.pages+' page'+(info.pages===1?'':'s')+', ':'')+(window.ITRACK_UPLOAD?.fmt(file.size)||'');
    try{
     if(target==='document'){
      await Promise.all([loadRecipients(),loadDocumentTypes()]);
      state.routeFiles=[item];state.routeMsg={text:'Scanned PDF added ('+note+'). Choose where it is going, then fill in the details.'};
      state.routeDest=null;state.modal='send';show();
     }else{
      window.ITRACK_PENDING_FILES={kind:'announcement',items:[item]};
      if(id)window.ITRACK_UPLOAD_TARGET=id;
      rememberView('announcements');state.connectedFilter='';await load();
      if(id)setTimeout(()=>window.dispatchEvent(new CustomEvent('itrack:upload-target',{detail:{id}})),60);
      else setTimeout(()=>document.querySelector('.itrack-upload')?.scrollIntoView({behavior:'smooth',block:'start'}),60);
     }
    }catch(e2){err(e2);}
   }});
   return;
  }
  if(a==='phone-submit'){
   const sent=new Set((state.schoolSubmissions||[]).map(x=>x.assignment_id));
   const due=(state.schoolAssignments||[]).filter(x=>!sent.has(x.id)&&state.announcements.find(n=>n.id===x.announcement_id)?.status==='open');
   if(!due.length){state.modal=null;rememberView('announcements');state.connectedFilter='';await load();return;}
   state.modal='submit-pick';show();return;
  }
  if(a==='phone-all'){state.phoneAll=true;show();window.scrollTo(0,0);return;}
  if(a==='scan-qr'){startScan();return;}
  if(a==='doc-qr'){
   const d=state.detail;if(!d||!window.ITRACK_QR)return;
   const school=state.schools.find(x=>x.id===d.origin_school_id)?.name;
   window.ITRACK_QR.show({code:d.tracking_number,title:d.subject,lines:[[d.document_type,school].filter(Boolean).join(' · '),'Created '+date(d.created_at)]});
   return;
  }
  if(a==='phone-home'){
   state.phoneAll=false;state.modal=null;
   if(state.view!=='dashboard'){rememberView('dashboard');await load();}else show();
   window.scrollTo(0,0);return;
  }
  if(a==='find-document'){
   rememberView('documents');state.connectedFilter='';await load();
   setTimeout(()=>{const box=document.getElementById('document-search');if(box){box.scrollIntoView({block:'center'});box.focus();}},80);
   return;
  }
  if(a==='choice-announcement'){
   state.modal=null;rememberView('announcements');state.connectedFilter='';await load();
   setTimeout(()=>document.querySelector('.ann-todo')?.scrollIntoView({behavior:'smooth',block:'start'}),60);return;
  }
  if(a==='announcement-focus'){
   const announcement=state.announcements.find(x=>x.id===t.dataset.id);
   if(!announcement||announcement.status==='draft')throw Error('Announcement not available.');
   state.selectedId=announcement.id;rememberAnnouncement(announcement.id);
   rememberView('monitoring');state.connectedFilter='';state.monitorStatusFilter='';state.modal=null;await load();return;
  }
  if(a==='open-transmittal'){
   if(isOic())throw Error('Division transmittals are restricted to authorized routing personnel.');
   rememberView('division');state.connectedFilter='';state.modal=null;
   if(t.dataset.id)state.divisionSelected=t.dataset.id;
   await load();
   if(t.dataset.id&&!(state.divisionData.transmittals||[]).some(x=>x.id===t.dataset.id))
    pop('This transmittal is not available to your account. Showing the authorized Division records.',true);
   return;
  }
  if(a==='nav'||a==='connected-nav'){
   if(!knownViews.has(t.dataset.page))throw new Error('Unknown navigation destination.');
   if(['school-files','approvals','archive','feedback-admin'].includes(t.dataset.page)&&!yesAdmin())throw new Error('District administrator access required.');
   if(t.dataset.page==='verification'&&!yesAdmin()&&!state.approverAssignments.some(x=>x.user_id===state.session.user.id))throw new Error('Not an assigned approver.');
   if(['reports','system-recovery'].includes(t.dataset.page)&&!districtOversight())throw new Error('District oversight access required.');
   if(['settings','feedback'].includes(t.dataset.page)&&yesAdmin())throw new Error('Reports & Suggestions Consolidation is available to administrators.');
   if(isOic()&&!['dashboard','announcements','templates','notifications','monitoring','reports','settings','system-recovery','system-updates','feedback'].includes(t.dataset.page))throw new Error('This OIC-PSDS account is read-only.');
   rememberView(t.dataset.page);state.connectedFilter=a==='connected-nav'?(t.dataset.filter||''):'';
   if(t.dataset.page==='monitoring')state.monitorStatusFilter='';
   state.modal=null;await load();return;
  }
  if(a==='refresh-verification'){
   if(!yesAdmin()&&!state.approverAssignments.some(x=>x.user_id===state.session.user.id))throw new Error('Assigned approver required.');
   await loadVerification();show();pop('Verification list refreshed.');return;
  }
  if(a==='review-pending'){
   if(!yesAdmin()||state.view!=='verification')throw Error('District administrator access required.');
   const c=(state.reviewAllCompliances||[]).find(x=>x.id===t.dataset.id);
   if(!c)throw Error('School submission is not in the current list. Refresh the page.');
   if(!state.announcements.some(x=>x.id===c.announcement_id))throw Error('Announcement is not accessible.');
   state.reviewSelectedId=c.announcement_id;
   rememberAnnouncement(state.reviewSelectedId,true);
   await loadVerification();show();
   document.getElementById('verification-selected-panel')?.scrollIntoView({behavior:'smooth',block:'start'});
   return;
  }
  if(a==='verify-submission'||a==='reject-submission'){
   if(!yesAdmin()||state.view!=='verification')throw new Error('Administrator access required.');
   const submission=state.reviewRows.find(x=>x.id===t.dataset.id);
   if(!submission||submission.verification_status!=='pending')throw new Error('Submission is no longer pending. Refresh the list.');
   const approving=a==='verify-submission';
   const confirmation=approving?
    'Have you opened and inspected "'+submission.original_filename+'" from '+submission.school_name+'? Verify Version '+submission.version_number+'?':
    'Reject "'+submission.original_filename+'" from '+submission.school_name+'? Its original upload and audit history will remain saved.';
   if(!confirm(confirmation))return;
   state.busy=true;t.disabled=true;
   try{
    const compliance=(state.reviewCompliances||[]).find(c=>
     c.current_submission_id===submission.id&&c.status==='pending_verification');
    const reason=approving||!compliance?null:prompt('Reason for rejecting/returning this school compliance:');
    if(compliance&&!approving&&!reason?.trim())return;
    // Keep the linked compliance status synchronized with the file review.
    const {error}=compliance?
      await db.rpc('i_track_verify_compliance',{p_compliance:compliance.id,p_approve:approving,p_reason:reason||null}):
      await db.rpc('i_track_verify_submission',{p_submission_id:submission.id,p_approved:approving});
    if(error)throw error;
    await loadVerification();show();
    pop(approving?'Submission verified.':'Submission rejected. A corrected version can be uploaded.');
   }finally{state.busy=false;t.disabled=false;}
   return;
  }
  if(a==='mark-compliance'){
   if(!confirm('Submit this school’s compliance? No attachment required.'))return;
   const {data,error}=await db.rpc('i_track_mark_compliance_submitted',{p_assignment:t.dataset.assignment});if(error)throw error;
   state.modal=null;await loadMonitor();show();pop('Submission '+data+' recorded. Awaiting verification.');return;
  }
  if(a==='compliance-verify'||a==='compliance-return'){
   if(!yesAdmin()&&!state.approverAssignments.some(x=>x.announcement_id===state.reviewSelectedId&&x.user_id===state.session.user.id))throw Error('Not an assigned approver');const reason=a==='compliance-return'?prompt('Reason for returning this submission:'):null;
   if(a==='compliance-return'&&!reason?.trim())return;
   if(a==='compliance-verify'&&!confirm('Approve school submission?'))return;
   const {error}=await db.rpc('i_track_verify_compliance',{p_compliance:t.dataset.id,p_approve:a==='compliance-verify',p_reason:reason||null});if(error)throw error;
   await loadVerification();show();pop(a==='compliance-verify'?'Submission verified.':'Submission returned.');return;
  }
  if(a==='monitor'){state.selectedId=t.dataset.id;rememberAnnouncement(state.selectedId);rememberView('monitoring');await load();return;}
  if(a==='open-compliance'){
    const c=state.compliances.find(x=>x.id===t.dataset.id);if(!c)throw Error('Submission not found.');
    state.selectedId=c.announcement_id;rememberAnnouncement(state.selectedId);rememberView('monitoring');
    await load();await openMonitorSchool(c.school_id);return;
  }
  if(a==='monitor-school'){await openMonitorSchool(t.dataset.schoolId);return;}
  if(a==='monitor-submission'){
   if(!yesAdmin()||state.view!=='monitoring')throw new Error('District administrator access required.');
   await openMonitorSubmission(t.dataset.schoolId);return;
  }
  if(a==='close'){const refreshStatus=state.modal==='monitor-school';state.modal=null;state.monitorSchool=null;state.monitorSchoolFiles=[];state.monitorDetail=null;state.monitorFiles=[];if(refreshStatus&&state.view==='monitoring')await loadMonitor();show();return;}
  if(a==='new-announcement'){state.modal='new-announcement';show();return;}
  if(a==='home-new-announcement'){if(!yesAdmin())throw Error('District administrator access required.');await loadRecipients();state.modal='new-announcement';show();return;}
  if(a==='edit-announcement'){
   await openAnnouncementEditor(t.dataset.id);return;
  }
  if(a==='cancel-announcement'){
   if(!yesAdmin())throw Error('District administrator required');
   const ann=state.announcements.find(x=>x.id===t.dataset.id);
   if(!ann||ann.status==='cancelled')throw Error('Announcement is already cancelled or unavailable');
   state.announcementCancelId=ann.id;
   state.modal='cancel-announcement';show();return;
  }
  if(a==='confirm-cancel-announcement'){
   if(!yesAdmin())throw Error('District administrator required');
   const reason=clean(document.getElementById('cancel-ann-reason')?.value);
   if(reason.length<5||reason.length>1000)throw Error('Provide a cancellation reason between 5 and 1,000 characters.');
   const ann=state.announcements.find(x=>x.id===state.announcementCancelId);
   if(!ann||ann.status==='cancelled')throw Error('Announcement unavailable');
   if(!confirm('Cancel '+ann.title+'? New submissions will stop. Existing submissions and files will remain saved.'))return;
   const {data,error}=await db.rpc('i_track_cancel_announcement',{p_announcement:ann.id,p_reason:reason});
   if(error)throw error;
   state.modal=null;state.announcementCancelId=null;
   await load();pop('Announcement cancelled; '+(data?.preserved_responses||0)+' existing compliance record(s) preserved.');return;
  }

  if(a==='manage-approvers'){
   if(!yesAdmin())throw Error('District administrator required');
   state.announcementApproverEditing=t.dataset.id;state.modal='announcement-approvers';show();return;
  }
  if(a==='save-approvers'){
   if(!yesAdmin())throw Error('District administrator required');
   const chosen=[...document.querySelectorAll('.announcement-approver-pick:checked')].map(x=>x.value);
   const {error}=await db.rpc('i_track_set_announcement_approvers',{p_announcement:state.announcementApproverEditing,p_user_ids:chosen});
   if(error)throw error;state.modal=null;await load();pop('Assigned approvers updated.');return;
  }

  if(a==='suggest-doc-type'){
   if(!active()||isOic())throw new Error('Only active routing users may suggest document types.');
   const name=clean(document.getElementById('suggested-doc-type')?.value);
   if(name.length<2||name.length>140)throw new Error('Enter a document type between 2 and 140 characters.');
   if(state.docTypes.some(x=>x.name.toLowerCase()===name.toLowerCase()))throw new Error('This document type already exists in the approved list.');
   if(state.docTypeRequests.some(x=>x.status==='pending'&&x.requested_name.toLowerCase()===name.toLowerCase()))throw new Error('You already suggested this type, and it is pending review.');
   const {error}=await db.from('document_type_requests').insert({suggested_by:state.session.user.id,requested_name:name});
   if(error)throw error;
   state.docTypeRequests.unshift({requested_name:name,status:'pending',submitted_at:new Date().toISOString()});
   const info=document.getElementById('type-suggestion-feedback');
   if(info)info.textContent='Suggestion submitted: '+name+'. It will appear in the dropdown only after administrator approval.';
   const field=document.getElementById('suggested-doc-type');if(field)field.value='';
   pop('Document type suggestion submitted for review.');return;
  }
  if(a==='send'){if(isOic())throw new Error('OIC-PSDS accounts cannot route documents.');await Promise.all([loadRecipients(),loadDocumentTypes()]);state.routeFiles=[];state.routeMsg=null;state.routeDest=ROUTE_PLACES[t.dataset.dest]?t.dataset.dest:null;state.modal='send';show();return;}
  if(a==='route-dest'){setRouteDest(t.dataset.dest);return;}
  if(a==='route-dest-change'){setRouteDest(null);return;}
  if(a==='route-file-remove'){state.routeFiles?.splice(Number(t.dataset.i),1);refreshRouteAttach({text:''});return;}
  if(a==='route-scan'){
   if(!window.ITRACK_SCAN)throw Error('The camera scan is still loading. Try again in a moment.');
   window.ITRACK_SCAN.open({onDone:(file,info)=>{
    state.routeFiles=[...(state.routeFiles||[]),{original:file,file,type:'scanned_copy'}];
    refreshRouteAttach({text:'Scanned PDF added: '+(info?.pages?info.pages+' page'+(info.pages===1?'':'s')+', ':'')+window.ITRACK_UPLOAD.fmt(file.size)+(info?.smaller?', made smaller to fit 30 MB':'')+'.'});
   }});
   return;
  }
  if(a==='route-combine'){
   const pics=(state.routeFiles||[]).filter(routeIsPic);
   if(!pics.length||!window.ITRACK_SCAN)return;
   window.ITRACK_SCAN.open({files:pics.map(x=>x.file),clean:false,namePrefix:'Pictures',doneLabel:'Make one PDF',
    title:'Put '+pics.length+' pictures into one PDF',intro:'Check the order. Turn or take out pages, then make the PDF. It replaces the pictures in your list.',
    onDone:(file,info)=>{
     const types=[...new Set(pics.map(x=>x.type).filter(Boolean))];
     state.routeFiles=[...(state.routeFiles||[]).filter(x=>!pics.includes(x)),{original:file,file,type:types.length===1?types[0]:''}];
     refreshRouteAttach({text:'Done: '+(info?.pages||pics.length)+' pictures are now one PDF ('+window.ITRACK_UPLOAD.fmt(file.size)+'). Choose its copy type.'});
    }});
   return;
  }
  if(a==='route-compress'){
   const H=window.ITRACK_UPLOAD,pics=(state.routeFiles||[]).filter(routeIsPic);if(!pics.length)return;
   state.busy=true;let saved=0;
   try{
    for(let i=0;i<pics.length;i++){
     refreshRouteAttach({text:'Compressing pictures… '+(i+1)+' of '+pics.length});
     const smaller=await H.shrinkPicture(pics[i].original,1024*1024);
     if(smaller.size<pics[i].file.size){saved+=pics[i].file.size-smaller.size;pics[i].file=smaller;}
    }
   }finally{state.busy=false;}
   refreshRouteAttach({text:saved?'Compression complete: saved '+H.fmt(saved)+'. Check that the text is still readable.':'The pictures are already as small as they can be.'});
   return;
  }
  if(a==='doc-notice-read'){
   const source=t.dataset.source;
   if(!['routing','division'].includes(source))throw new Error('Unknown notification type.');
   const notice=(state.documentNotices||[]).find(n=>String(n.id)===t.dataset.id&&n.source===source);
   if(!notice)return;
   const tableName=source==='division'?'document_division_notifications':'document_notifications';
   const readAt=new Date().toISOString();
   const {error}=await db.from(tableName).update({read_at:readAt}).eq('id',notice.id);
   if(error)throw error;
   notice.read_at=readAt;show();return;
  }
  if(a==='doc-notice-open'){
   if(isOic())throw new Error('You cannot open private documents.');
   rememberView('documents');await load();
   if(!state.docs.some(d=>d.id===t.dataset.id))throw new Error('This document is not available to your account.');
   await openDetail(t.dataset.id);return;
  }
  if(a==='monitor-open-school-file'){
   const id=t.dataset.id;
   if(!(state.monitorSchoolFiles||[]).some(f=>f.assignment_id===id))
    throw new Error('This school submission is not available to your account.');
   state.modal=null;state.monitorSchool=null;state.monitorSchoolFiles=[];
   rememberView('documents');await load();
   if(!(state.schoolSubmissionDocs||[]).some(f=>f.assignment_id===id))
    throw new Error('You do not have permission to open those files.');
   state.selectedSchoolSubmission=id;state.modal='school-submission-detail';show();return;
  }
  if(a==='school-submission-detail'){
   if(isOic()||state.view!=='documents')throw new Error('This account cannot open private school submission files.');
   if(!(state.schoolSubmissionDocs||[]).some(f=>f.assignment_id===t.dataset.id))
    throw new Error('This submission is not available to your account.');
   state.selectedSchoolSubmission=t.dataset.id;state.modal='school-submission-detail';show();return;
  }
  if(a==='detail'){if(isOic())throw new Error('OIC-PSDS accounts cannot view private documents.');await openDetail(t.dataset.id);return;}
  if(a==='toggle-removed-users'){
   if(!yesAdmin()||state.view!=='approvals')throw new Error('Administrator access required.');
   state.showRemovedAccounts=!state.showRemovedAccounts;show();return;
  }
  if(a==='admin-delete-user'){
   if(!yesAdmin()||!active()||state.view!=='approvals')
     throw new Error('Only an active district administrator can remove an account.');
   const user=state.profiles.find(p=>p.id===t.dataset.id);
   if(!user)throw new Error('User not found. Refresh the accounts.');
   if(user.id===state.session.user.id||user.role==='main_admin')
     throw new Error('Your own account and Main Administrator are protected.');
   if(!isMain()&&user.role!=='school_user')
     throw new Error('Only the Main Administrator may remove privileged accounts.');
   if(user.account_status==='deleted')throw new Error('This user is already removed.');
   const labelName=user.display_name||'Unnamed account';
   const confirmation=prompt('DELETE USER: '+labelName+'\\n\\nThis removes access to SRII i-TRACK. Google Drive files, document history, and uploader records remain unchanged. The underlying Supabase Auth login record is retained for history, so this does NOT free the email for re-registration.\\n\\nType DELETE to confirm:');
   if(confirmation===null)return;
   if(confirmation!=='DELETE')throw new Error('Deletion canceled. You must type DELETE exactly.');
   if(!confirm('Remove SRII i-TRACK access for '+labelName+' now? You cannot use this to reset a password.'))return;
   state.busy=true;t.disabled=true;
   try{
    const {error}=await db.rpc('i_track_admin_remove_user',{p_target:user.id,p_confirm:'DELETE'});
    if(error)throw error;
    await load();pop('User access removed. Google Drive files and document history were preserved.');
   }finally{state.busy=false;t.disabled=false;}
   return;
  }
  if(a==='admin-password-reset'||a==='admin-email-confirmation'){
   if(!yesAdmin()||!active()||state.view!=='approvals')
    throw new Error('Administrator access required.');
   const target=state.profiles.find(p=>p.id===t.dataset.id);
   const record=state.accountEmails.find(p=>p.user_id===target?.id);
   if(!target||!record?.email)throw new Error('An account with a valid email must be selected.');
   if(target.id===state.session.user.id||target.role==='main_admin')
    throw new Error('Main Administrator and own-account resets must use Forgot Password.');
   if((target.role==='backup_admin'||target.role==='oic_psds')&&!isMain())
    throw new Error('Only the Main Administrator can assist this account.');
   if(a==='admin-email-confirmation'&&record.email_confirmed)
    throw new Error('This email is already confirmed.');
   const verify=a==='admin-email-confirmation';
   const labelText=verify?'verification':'password-reset';
   if(!confirm('Request a '+labelText+' email for '+(target.display_name||'this user')+
    ' at '+record.email+'? Email sending must be working. The administrator cannot view or change the password.'))return;
   state.busy=true;t.disabled=true;
   try{
    const url=location.origin+location.pathname;
    const {error}=verify?await db.auth.resend({
      type:'signup',email:record.email,options:{emailRedirectTo:url}
    }):await db.auth.resetPasswordForEmail(record.email,{redirectTo:url});
    if(error)throw emailQuotaError(error,verify?'Verification':'Password reset');
    if(!verify){
     const audit=await db.rpc('i_track_log_password_reset_request',{p_target_user_id:target.id});
     if(audit.error)console.warn('Password-reset request accepted; audit logging failed',audit.error);
    }
    pop((verify?'Verification':'Password reset')+
       ' email request accepted for '+record.email+'. Recipient should check Inbox and Spam; delivery depends on SMTP.');
   }finally{
    state.busy=false;t.disabled=false;
   }
   return;
  }
  if(a==='admin-set-display-name'){
   if(!yesAdmin())throw Error('Administrator account required.');
   const proposed=prompt('Enter your official name for SRII i-TRACK:',state.profile.display_name||'');
   if(proposed===null)return;
   const clean=proposed.trim().replace(/\s+/g,' ');
   if(clean.length<3||clean.length>120)throw Error('Name must be 3 to 120 characters.');
   if(!confirm('Use "'+clean+'" as your official administrator name? Existing records remain linked to the same account.'))return;
   const {error}=await db.rpc('i_track_admin_set_self_display_name',{p_display_name:clean});
   if(error)throw error;
   await sync();pop('Official administrator name updated.');return;
  }
  if(a==='account-approve'||a==='reject'){
   const user=state.profiles.find(p=>p.id===t.dataset.id);if(!user)return;
   if(user.role==='oic_psds'&&!isMain())throw new Error('Only the Main Administrator can review OIC-PSDS registration.');
   if(!confirm(`${a==='account-approve'?'Approve':'Reject'} ${user.role==='oic_psds'?'the read-only OIC-PSDS District Office account':'this school user'}?`))return;
   const {error}=await db.rpc('i_track_review_account',{p_user_id:user.id,p_approve:a==='account-approve',p_school_id:user.requested_school_id||null});if(error)throw error;
   await load();
   if(a==='account-approve'&&state.accountEmails.some(r=>r.user_id===user.id&&r.email_confirmed===false))
    pop('Account approved. Email verification is still pending; use Resend Verification if the original link expired.');
   else pop('Account reviewed.');return;
  }
  if(a==='backup'){
   if(!confirm('Change Backup Administrator permissions?'))return;
   const {error}=await db.rpc('i_track_set_backup_admin',{p_user_id:t.dataset.id,p_enable:t.dataset.enable==='true'});if(error)throw error;
   await load();pop('Permissions updated.');return;
  }
  if(a==='clear-document-filters'){
   for(const id of ['document-search','document-status-filter','document-date-filter']){const field=document.getElementById(id);if(field)field.value='';}
   filterDocumentRegistry();return;
  }
  if(a==='pending-route-action'){
   const action=t.dataset.act,docId=t.dataset.id;
   const recipient=action==='cancel'?null:document.getElementById('pending-new-recipient')?.value;
   if(action!=='cancel'&&!recipient)throw Error('Choose a recipient.');
   const message=action==='cancel'?'Cancel this pending delivery? The document will return to In School.':
    action==='change'?'Change the recipient without changing the tracking number?':'Forward this saved document?';
   if(!confirm(message))return;
   state.busy=true;
   try{
    const {error}=await db.rpc('i_track_pending_route_action',{p_document:docId,p_action:action,p_recipient:recipient});
    if(error)throw error;
    state.modal=null;await load();pop(action==='cancel'?'Pending delivery canceled. Document is In School.':action==='change'?'Recipient changed. Tracking number retained.':'Document forwarded.');
   }finally{state.busy=false;}
   return;
  }
  if(a==='document-approve'){
   if(!confirm('Approve this document? This records your final approval and closes the current route.'))return;
   const {error}=await db.rpc('i_track_approve_route',{p_route_id:t.dataset.id});
   if(error)throw error;
   state.modal=null;await load();pop('Document approved.');return;
  }
  if(a==='ack'){
   const {error}=await db.rpc('i_track_acknowledge_route',{p_route_id:t.dataset.id});if(error)throw error;state.modal=null;await load();pop('Receipt acknowledged.');return;
  }
  if(a==='route'){
   const next=document.getElementById('next-person')?.value,note=document.getElementById('route-note')?.value||'';
   if(t.dataset.return==='true'&&!note.trim())throw new Error('Enter the reason for returning this document for correction.');
   if(!next)throw new Error('Select the recipient who will receive this document.');
   if(next===state.session.user.id)throw new Error('Select a different recipient.');
   if(!confirm(t.dataset.return==='true'?'Return this document for correction?':'Forward this document to the selected recipient?'))return;
   const {error}=await db.rpc('i_track_route_document',{p_route_id:t.dataset.id,p_next_user_id:next,p_return:t.dataset.return==='true',p_note:note});if(error)throw error;
   state.modal=null;await load();pop(t.dataset.return==='true'?'Document returned for correction.':'Document forwarded.');return;
  }
 }catch(e){err(e);}
}
async function uploadNewDocumentAttachment(documentId,file,copyType,onProgress){
 const upload=window.ITRACK_UPLOAD;
 if(!upload?.mimeFor(file))throw Error('Unsupported attachment format: '+file.name);
 const {data:{session},error:sessionError}=await db.auth.getSession();
 if(sessionError||!session?.access_token)throw Error('Login expired while uploading. Document record may already be saved; sign in again and check attachments.');
 return await upload.upload({file,targetType:'document',targetId:documentId,
  token:session.access_token,url:window.ITRACK_CONFIG.url,apikey:window.ITRACK_CONFIG.publishableKey,onProgress,copyType});
}
async function submit(e){
 const form=e.target;if(!['queue-join','queue-complete','login','resend-email','forgot-password','set-password','form-ann','form-ann-edit','form-doc','settings-email-form','settings-password-form','settings-profile-form','settings-private-form','settings-feedback-form','admin-feedback-form'].includes(form.id))return;
 e.preventDefault();if(state.maintenance.enabled&&!yesAdmin()&&state.session){await readMaintenance();show();return;}if(state.busy)return;state.busy=true;form.querySelectorAll('button[type=submit]').forEach(x=>x.disabled=true);
 try{
  const fd=new FormData(form);
  if(form.id==='admin-feedback-form'){
   if(!yesAdmin()||state.view!=='feedback-admin'||!state.session?.user?.id)throw Error('Administrator access required.');
   const referenced_user_id=clean(fd.get('referenced_user_id'));
   const category=clean(fd.get('category')),subject=clean(fd.get('subject')),message=clean(fd.get('message'));
   const status=clean(fd.get('status')),admin_response=clean(fd.get('admin_response'));
   const person=state.feedbackAuthors.find(p=>p.id===referenced_user_id&&p.account_status==='active'&&p.role==='school_user');
   if(!person)throw Error('Select an active registered school user as the reference.');
   if(!['problem','suggestion'].includes(category)||!['submitted','reviewing','resolved'].includes(status))throw Error('Invalid category or status.');
   if(subject.length<3||subject.length>180||message.length<10||message.length>4000||admin_response.length>2000)throw Error('Please complete the fields within their character limits.');
   const {error}=await db.from('i_track_admin_feedback_entries').insert({
    referenced_user_id,entered_by:state.session.user.id,category,subject,message,status,admin_response:admin_response||null
   });
   if(error)throw error;
   await load();pop('Administrator-entered feedback reference added.');return;
  }
  if(form.id==='settings-feedback-form'){
   if(yesAdmin()||!state.session?.user?.id)throw new Error('Feedback form is available to active non-admin users.');
   const category=clean(fd.get('category')),subject=clean(fd.get('subject')),message=clean(fd.get('message'));
   if(!['problem','suggestion'].includes(category))throw new Error('Choose a report category.');
   if(subject.length<3||subject.length>180||message.length<10||message.length>4000)throw new Error('Complete the report subject and details.');
   const {error}=await db.from('user_feedback').insert({submitted_by:state.session.user.id,category,subject,message});
   if(error)throw error;
   await load();pop('Report submitted to the District Administrator.');return;
  }
  if(form.id==='settings-private-form'){
   if(yesAdmin()||!state.session?.user?.id)throw new Error('Personal settings are available to active non-admin users.');
   const columns=['employee_id','birthdate','plantilla_item','messenger_url','prc_id','bachelors_degree'];
   const values=Object.fromEntries(columns.map(name=>[name,clean(fd.get(name))||null]));
   if(values.messenger_url&&!/^https:\/\//i.test(values.messenger_url))throw new Error('Messenger link must begin with https://');
   if(values.birthdate&&new Date(values.birthdate)>new Date())throw new Error('Birth date cannot be in the future.');
   const {error}=await db.from('user_private_details').upsert({user_id:state.session.user.id,...values},{onConflict:'user_id'});
   if(error)throw error;
   await load();pop('Your private details were saved.');return;
  }
  if(form.id==='settings-profile-form'){
   if(yesAdmin()||!state.session?.user?.id)throw new Error('Account profile request is not available.');
   if((state.profileRequests||[]).some(r=>r.status==='pending'))throw new Error('A profile correction request is already pending administrator review.');
   const name=clean(fd.get('full_name')),position=clean(fd.get('position_title'));
   const school=isOic()?null:(clean(fd.get('school_id'))||state.profile.school_id);
   if(!name)throw new Error('Enter your full name.');
   const request={requested_by:state.session.user.id,
    requested_name:name!==clean(state.profile.display_name)?name:null,
    requested_position:position!==clean(state.profile.position_title)?position:null,
    requested_school_id:school!==state.profile.school_id?school:null};
   if(!request.requested_name&&!request.requested_position&&!request.requested_school_id)
    throw new Error('No changes were found in your official profile.');
   if(!confirm('Send these official profile changes to the District Administrator for review? They will not take effect immediately.'))return;
   const {error}=await db.from('profile_change_requests').insert(request);
   if(error)throw error;
   await load();pop('Profile change request submitted for administrator review.');return;
  }
  if(form.id==='settings-email-form'){
   if(yesAdmin()||!state.session?.user?.id)throw new Error('Account settings are not available.');
   const email=clean(fd.get('email')).toLowerCase();
   if(!email||!email.includes('@'))throw new Error('Enter a valid email address.');
   if(email===String(state.session.user.email||'').toLowerCase())throw new Error('This is already your registered email.');
   if(!confirm('Request a change of your login email address? You may need to verify it from email confirmation links.'))return;
   const {error}=await db.auth.updateUser({email},{emailRedirectTo:location.origin+location.pathname});
   if(error)throw emailQuotaError(error,'Email change');
   pop('Email change requested. Check your email accounts for confirmation instructions.');return;
  }
  if(form.id==='settings-password-form'){
   if(yesAdmin()||!state.session?.user?.id)throw new Error('Account settings are not available.');
   const password=String(fd.get('new_password')||'');
   if(password.length<8)throw new Error('New password must have at least 8 characters.');
   if(password!==String(fd.get('confirm_password')||''))throw new Error('Passwords do not match.');
   if(!confirm('Change your login password now? You will need to sign in again.'))return;
   const {error}=await db.auth.updateUser({password});if(error)throw error;
   const {error:signoutError}=await db.auth.signOut();
   if(signoutError)console.warn('Password changed but signout returned an error.',signoutError);
   state.session=null;state.profile=null;state.modal=null;rememberView('dashboard');show();
   pop('Password updated. Sign in again using your new password.');return;
  }
  if(form.id==='forgot-password'){
   const email=clean(fd.get('email'));
   if(!email)throw new Error('Enter your registered email address.');
   state.lastSignupEmail=email;
   const {error}=await db.auth.resetPasswordForEmail(email,{
    redirectTo:location.origin+location.pathname
   });
   if(error)throw emailQuotaError(error,'Password reset');
   state.authMode='login';show();
   pop('If this email belongs to a registered account and sending is available, a password reset link has been requested. Check Inbox and Spam.');return;
  }
  if(form.id==='set-password'){
   if(!state.recoveryReady||!state.session?.user?.id)
    throw new Error('The recovery link is missing or expired. Please request a new password-reset email.');
   const newPassword=String(fd.get('new_password')||''),
         confirmPassword=String(fd.get('confirm_password')||'');
   if(newPassword.length<8)throw new Error('The new password must be at least 8 characters.');
   if(newPassword!==confirmPassword)throw new Error('The two passwords must match.');
   const {error}=await db.auth.updateUser({password:newPassword});
   if(error)throw error;
   // Clearing the recovery session forces the owner to sign in explicitly
   // with the new password. Administrator approval and data remain untouched.
   state.recoveryReady=false;state.authMode='login';
   const {error:outError}=await db.auth.signOut();
   if(outError)console.warn('Password changed but signout was unsuccessful',outError);
   state.session=null;state.profile=null;show();
   pop('Your password was updated. Sign in with the new password.');return;
  }
  if(form.id==='resend-email'){
   const email=clean(fd.get('email'));
   if(!email)throw new Error('Enter your registered email address.');
   state.lastSignupEmail=email;
   if(Date.now()<state.emailRetryAt)
    throw new Error('The district email service reached its quota. Please wait until approximately '+
     date(new Date(state.emailRetryAt).toISOString())+
     ' to request confirmation again. Waiting does not guarantee delivery without custom SMTP.');
   const {error}=await db.auth.resend({
    type:'signup',email,options:{emailRedirectTo:location.origin+location.pathname}
   });
   if(error)throw emailQuotaError(error,'Verification');
   state.emailHelpReason='';
   state.authMode='login';show();
   pop('New verification email requested. Open the newest link promptly; older links may be expired. Your administrator approval stays intact. Check Inbox or Spam for delivery.');return;
  }
  if(form.id==='queue-join'){
   const email=clean(fd.get('email')),name=clean(fd.get('full_name')),
    school=clean(fd.get('school')),role=clean(fd.get('registration_type'))||'school_user';
   const position=clean(fd.get('position_title'));
   if(!email||!name||(role==='school_user'&&!school))throw Error('Complete your name, email, and school.');
   if(state.queueTicket)throw Error('You already have a queue ticket. Check your existing place first.');
   const {data,error}=await db.rpc('i_track_registration_queue_join',{
    p_email:email,p_full_name:name,p_position_title:position,p_registration_type:role,
    p_school_id:role==='oic_psds'?null:school
   });
   if(error){
    if(/already queued/i.test(error.message||''))throw Error('This email already has a queue place. Do not register again. Open your original private queue link, or ask the District Administrator to reissue a private link.');
    throw error;
   }
   if(!data)throw Error('No registration ticket was created. Please try again.');
   state.queueTicket=String(data);
   localStorage.setItem('srii-registration-queue-ticket',state.queueTicket);
   state.lastSignupEmail=email;
   await queueRead();
   pop('Your queue number is saved on this device. Check your position or add a calendar reminder.');return;
  }
  if(form.id==='queue-complete'){
   const q=state.queueInfo;
   if(!q||!state.queueTicket||q.queue_status!=='claimed')
    throw Error('Your private registration slot is not active. Check the queue.');
   if(new Date(q.expires_at).getTime()<=Date.now()){
    await queueRead();throw Error('Your registration window expired. Join the queue again.');
   }
   const password=String(fd.get('password')||'');
   if(password.length<8)throw Error('Your password must contain at least 8 characters.');
   const {error}=await db.auth.signUp({
    email:q.email,password,
    options:{emailRedirectTo:location.origin+location.pathname,
     data:{full_name:q.full_name,position_title:q.position_title||'',
      registration_type:q.registration_type,requested_school_id:q.registration_type==='oic_psds'?null:q.school_id}}
   });
   if(error){
    if(error.code==='over_email_send_rate_limit'||error.status===429){
     // A failed Supabase email attempt may count against the configured email sending limit.
     // Put the applicant back into a later numbered slot, without saving
     // or resending the password.
     const retry=await db.rpc('i_track_registration_queue_retry',{p_ticket:state.queueTicket});
     if(retry.error)throw Error('Email sending was limited and the queue could not be rebooked: '+retry.error.message);
     state.queueTicket=String(retry.data);
     localStorage.setItem('srii-registration-queue-ticket',state.queueTicket);
     await queueRead();
     pop('Supabase email sending is still limited. A new queue place was assigned; your password was not retained.',true);
     return;
    }
    if(error.code==='email_address_not_authorized'){
     await queueRead();
     throw Error('Supabase’s built-in sender cannot deliver to this address. The District Administrator must configure SMTP. Your password was not saved in the queue.');
    }
    throw error;
   }
   const finished=await db.rpc('i_track_registration_queue_finish',{p_ticket:state.queueTicket});
   if(finished.error)console.warn('Signup succeeded; queue finalization will reconcile later',finished.error);
   queueClear();state.authMode='login';show();
   pop('Account created. Check your email for verification, then wait for district approval.');return;
  }
  if(form.id==='login'){
   const email=clean(fd.get('email'));
   const {error}=await db.auth.signInWithPassword({email,password:String(fd.get('password')||'')});
   if(error){
    if(error.code==='email_not_confirmed'||/email not confirmed/i.test(error.message||'')){
     state.lastSignupEmail=email;
     state.emailHelpReason='unverified';
     state.authMode='resend';show();return;
    }
    throw error;
   }
   state.emailHelpReason='';
   await sync();pop('Signed in.');return;
  }
  if(form.id==='form-ann-edit'){
   if(!yesAdmin())throw Error('District administrator required');
   const ann=state.announcements.find(x=>x.id===state.announcementEditId);
   if(!ann||ann.status==='cancelled')throw Error('This announcement is cancelled or unavailable');
   const title=clean(fd.get('title')),description=clean(fd.get('description'));
   if(title.length<2||title.length>180)throw Error('Enter a title between 2 and 180 characters.');
   if(description.length>5000)throw Error('Description must be at most 5,000 characters.');
   const selected=[...form.querySelectorAll('.school-checkbox:checked')].map(c=>c.value);
   if(!selected.length)throw Error('At least one school must remain assigned.');
   const locked=state.announcementEditorData?.protected_school_ids||[];
   if(locked.some(id=>!selected.includes(id)))throw Error('Schools with existing submissions cannot be removed.');
   const raw=clean(fd.get('deadline'));
   if(!raw)throw Error('Enter the deadline.');
   const deadline=new Date(raw+'+08:00');
   if(Number.isNaN(deadline.getTime()))throw Error('Invalid Philippine-time deadline.');
   const approvers=[...form.querySelectorAll('.announcement-approver-pick:checked')].map(c=>c.value);
   const {data,error}=await db.rpc('i_track_update_announcement',{
    p_announcement:ann.id,p_title:title,p_description:description,
    p_deadline_at:deadline.toISOString(),p_school_ids:selected,p_approver_ids:approvers
   });
   if(error)throw error;
   state.modal=null;state.announcementEditId=null;state.announcementEditorData=null;
   await load();
   pop('Announcement updated. '+(data?.required_school_count||selected.length)+' school(s) assigned; previous submissions preserved.');
   return;
  }
  if(form.id==='form-ann'){
   const selected=[...form.querySelectorAll('.school-checkbox:checked')].map(c=>c.value);
   if(!selected.length)throw new Error('Select at least one school.');
   const raw=clean(fd.get('deadline'));if(!raw)throw new Error('Enter a deadline.');
   const localTime=new Date(raw+'+08:00');if(Number.isNaN(localTime.getTime()))throw new Error('Invalid deadline.');
   const approvers=[...form.querySelectorAll('.announcement-approver-pick:checked')].map(x=>x.value);
   const {error}=await db.rpc('i_track_create_announcement_with_approvers',{p_title:clean(fd.get('title')),p_description:clean(fd.get('description')),p_deadline_at:localTime.toISOString(),p_school_ids:selected,p_approver_ids:approvers});if(error)throw error;
   state.modal=null;rememberView('announcements');await load();pop('Announcement created.');return;
  }
  if(form.id==='form-doc'){
   const helper=window.ITRACK_UPLOAD;
   if(!helper)throw Error('Upload controls did not load. Refresh the app.');
   let overlay=null;
   try{
    const params={p_subject:clean(fd.get('subject')),p_document_type:clean(fd.get('type')),
     p_recipient_id:clean(fd.get('recipient'))||null,p_destination:clean(fd.get('destination'))||'school',
     p_return_required:['district','division'].includes(clean(fd.get('destination')))?clean(fd.get('return_required'))==='yes':true,p_notes:clean(fd.get('notes'))};
    if(!form.dataset.dest)throw Error('Choose where it is going first.');
    if(['personal','division'].includes(params.p_destination))params.p_recipient_id=null;
    if(params.p_recipient_id===state.session.user.id)params.p_recipient_id=null;
    if(!params.p_subject||!params.p_document_type)throw Error('Enter the document title and type.');
    if(!state.docTypes.some(x=>x.name===params.p_document_type))throw Error('Choose an approved document type.');
    if(!['school','district','division','personal'].includes(params.p_destination))throw Error('Choose a destination.');
    if(state.routePreparing)throw Error('Wait a moment: the pictures are still being made smaller.');
    const items=state.routeFiles||[];
    const files=items.map(x=>x.file),originals=items.map(x=>x.original);
    const sum=files.reduce((total,f)=>total+f.size,0);
    if(sum>ROUTE_LIMIT)throw Error('The attachments are '+helper.fmt(sum)+', more than 30 MB. Use Compress all pictures or Make one PDF, or remove some files.');
    if(files.some(f=>!helper.mimeFor(f)||f.size<1))throw Error('Select nonempty PDF, Word, Excel, PowerPoint or image files only.');
    const copyTypes=items.map(x=>x.type||'');
    if(copyTypes.some(x=>!x))throw Error('Choose a copy type (Scanned copy, Soft copy or Proof) for every attachment.');
    let tracking=form.dataset.savedTracking||'';
    const report=form.querySelector('#doc-save-message');
    if(!tracking){
     const recipientName=state.recipients.find(x=>x.user_id===params.p_recipient_id)?.display_name;
     if(!confirm(params.p_destination==='personal'?'Save this document as a Completed Personal Record? It can be edited or forwarded later.':
      params.p_recipient_id?'Route this document to '+recipientName+'?':
      'Save this document '+(params.p_destination==='district'?'for District transmittal':params.p_destination==='division'?'for Division transmittal':'In School')+' with no recipient?'))return;
    }
    overlay=helper.progressDialog(files.length?'Routing and uploading document':'Saving document');
    overlay.update('Saving document details and tracking number…');
    if(!tracking){
     const {data,error}=await db.rpc('i_track_create_document',params);
     if(error)throw error;
     tracking=data;form.dataset.savedTracking=tracking;
    }
    if(report)report.textContent='Saved as '+tracking+'. Preparing attachments…';
    let docId=form.dataset.savedDocumentId;
    if(!docId){
     const found=await db.from('documents').select('id').eq('tracking_number',tracking).eq('created_by',state.session.user.id).single();
     if(found.error)throw Error('Document '+tracking+' was saved, but its ID could not be loaded. Check My Documents. '+found.error.message);
     docId=found.data.id;form.dataset.savedDocumentId=docId;
    }
    if(!form._uploadedAttachments)form._uploadedAttachments=new Set();
    const totalBytes=files.reduce((sum,f)=>sum+f.size,0);
    let uploadedBytes=0;
    for(let n=0;n<files.length;n++){
     const file=files[n],original=originals[n]||file;
     const key=n+':'+original.name+':'+original.size;
     if(form._uploadedAttachments.has(key)){uploadedBytes+=file.size;continue;}
     if(report)report.textContent='Document '+tracking+' saved. Uploading attachment '+(n+1)+' of '+files.length+': '+file.name;
     overlay.update('Preparing attachment '+(n+1)+' of '+files.length+': '+file.name);
     await uploadNewDocumentAttachment(docId,file,copyTypes[n],stage=>{
      if(stage.phase==='transferring'){
       const ratio=totalBytes?100*(uploadedBytes+file.size*stage.percent/100)/totalBytes:0;
       overlay.update('Uploading attachment '+(n+1)+' of '+files.length+': '+file.name,Math.round(ratio));
      }else if(stage.phase==='reading')overlay.update('Preparing '+file.name+' on your device…');
      else if(stage.phase==='confirming')overlay.update('Confirming the Google Drive receipt for '+file.name+'…');
     });
     form._uploadedAttachments.add(key);uploadedBytes+=file.size;
    }
    overlay.update('All files confirmed. Refreshing routing history…',100);
    state.modal=null;rememberView('documents');await load();
    pop('Document '+tracking+' saved and routed'+(files.length?' with '+files.length+' attachment(s)':'')+'.');
    return;
   }catch(error){
    const tracking=form.dataset.savedTracking,report=form.querySelector('#doc-save-message');
    if(report&&tracking)report.textContent='Document '+tracking+' exists but one or more attachments are not confirmed. Check My Documents or the upload log before retrying. '+(error.message||error);
    throw error;
   }finally{overlay?.close();}
  }
 }catch(e){err(e);}finally{state.busy=false;form.querySelectorAll('button[type=submit]').forEach(x=>{x.disabled=false;});}
}
$.addEventListener('click',click);
$.addEventListener('submit',submit);
function filterDocumentRegistry(){
 const input=document.getElementById('document-search');
 if(!input)return;
 const query=input.value.trim().toLocaleLowerCase();
 const status=document.getElementById('document-status-filter')?.value||'';
 const dateMin=document.getElementById('document-date-filter')?.value||'';
 let visible=0;
 input.closest('.panel')?.querySelectorAll('[data-document-row]').forEach(row=>{
  const match=(!query||row.textContent.toLocaleLowerCase().includes(query))&&(!status||row.dataset.routeStatus===status)&&(!dateMin||row.dataset.created>=dateMin);
  row.hidden=!match;
  if(match)visible++;
 });
 const count=document.getElementById('document-search-count');
 if(count)count.textContent=visible+' matching document(s)';
}
$.addEventListener('input',e=>{
 if(['document-search','document-date-filter'].includes(e.target.id))filterDocumentRegistry();
 if(e.target.id==='retrieval-search')filterRetrievalAvailable();
 if(e.target.id==='checklist-search')filterChecklists();
 if(e.target.id==='template-search'){
  const q=e.target.value.trim().toLowerCase();
  document.querySelectorAll('#template-list [data-template-search]').forEach(el=>{el.hidden=!!q&&!el.dataset.templateSearch.includes(q);});
 }
});
$.addEventListener('change',async e=>{
 if(e.target.id==='route-file'){
  const files=[...(e.target.files||[])];e.target.value='';
  if(files.length)await addRouteFiles(files).catch(err=>refreshRouteAttach({text:err?.message||String(err),bad:true}));
  return;
 }
 if(e.target.matches('.route-copy')){
  const item=state.routeFiles?.[Number(e.target.dataset.i)];if(item)item.type=e.target.value;
  refreshRouteAttach();return;
 }
 if(e.target.id==='sample-file'){
  const file=e.target.files?.[0];if(!file)return;
  const el=document.getElementById('sample-file-name'),H=window.ITRACK_UPLOAD;
  let use=file;
  if(H&&H.mimeFor(file).startsWith('image/')&&file.size>H.TWO_MB){
   if(el)el.textContent='Making the picture smaller…';
   try{use=await H.shrinkPicture(file,H.TWO_MB,'image/jpeg');}catch(_){use=file;}
  }
  state.sampleFile=use;
  if(el)el.textContent=use.name+' · '+fileSize(use.size)+(use.size<file.size?' (made smaller from '+fileSize(file.size)+')':'');
  return;
 }
 if(e.target.id==='tpl-file'){
  state.templateFile=null;const el=document.getElementById('tpl-file-name');if(el)el.textContent='';
  return;
 }
 if(e.target.id==='district-school'&&state.view==='district'){
  state.districtSchoolId=e.target.value;state.districtPickKey=null;show();return;
 }
 if(e.target.id==='district-current'&&state.view==='district'){
  state.districtSelected=e.target.value;state.districtSubmitKey=null;show();return;
 }
 if(state.view==='district'&&e.target.matches('input[type="checkbox"].district-eligible-pick')){
  if(e.target.checked)state.districtPicked.add(e.target.value);else state.districtPicked.delete(e.target.value);
  updatePickList(e.target.closest('.pick-list'));
  return;
 }
 if(e.target.matches('input[type="checkbox"].district-other-pick,input[type="checkbox"].division-other-pick')){
  const store=e.target.classList.contains('district-other-pick')?(state.districtOtherPicked||=new Set()):(state.divisionOtherPicked||=new Set());
  if(e.target.checked)store.add(e.target.value);else store.delete(e.target.value);
  updatePickList(e.target.closest('.pick-list'));
  return;
 }
 if(e.target.matches('input[type="radio"].other-return')){
  state.otherReturn={...(state.otherReturn||{}),[e.target.dataset.id]:e.target.value==='yes'};
  const row=e.target.closest('.pick-row');const meta=row?.querySelector('.pick-return-note');
  if(meta)meta.textContent=e.target.value==='yes'?'For Return':'No Return';
  return;
 }
 if(state.view==='district'&&e.target.matches('input[type="checkbox"].district-submit-pick')){
  if(e.target.checked)state.districtSubmitPicked.add(e.target.value);else state.districtSubmitPicked.delete(e.target.value);
  updatePickList(e.target.closest('.pick-list'));
  return;
 }
 if(e.target.matches('input[name="destination"]')&&e.target.closest('#form-doc')){setRouteDest(e.target.value);return;}
 if(e.target.id==='doc-recipient'&&e.target.closest('#form-doc')){
  const submit=document.getElementById('doc-submit-btn');
  if(submit)submit.textContent=routeSubmitLabel(e.target.closest('#form-doc').dataset.dest,e.target.value);
  return;
 }
 if(state.view==='retrieval'&&e.target.matches('input[type="checkbox"].retrieval-check')){
  const cls=e.target.classList;
  const store=cls.contains('retrieval-pick')?state.retrievalPicked:
              cls.contains('retrieval-turnover-pick')?state.retrievalTurnoverPicked:
              cls.contains('retrieval-district-pick')?state.retrievalDistrictPicked:
              cls.contains('retrieval-slip-pick')?state.retrievalSlipPicked:null;
  if(store){
   if(e.target.checked)store.add(e.target.value);else store.delete(e.target.value);
   refreshRetrievalCheckboxCounters();return;
  }
 }
 if(['document-status-filter','document-date-filter'].includes(e.target.id)){filterDocumentRegistry();return;}
 if(e.target.id==='division-current'){state.divisionSelected=e.target.value;state.transmittalEditing=false;show();return;}
 if(e.target.id==='registration-type'){
  const oic=e.target.value==='oic_psds';
  const group=document.getElementById('register-school-field');
  const select=document.getElementById('school');
  const info=document.getElementById('oic-register-note');
  if(group)group.hidden=oic;
  if(select){select.required=!oic;if(oic)select.value='';}
  const position=document.getElementById('position_title');
  if(position){
   position.placeholder=oic?'OIC-PSDS':'Administrative Officer II';
   if(oic&&!position.value)position.value='OIC-PSDS';
   else if(!oic&&position.value==='OIC-PSDS')position.value='';
  }
  if(info)info.hidden=!oic;
 }
 if(e.target.id==='all-schools')document.querySelectorAll('.school-checkbox:not(:disabled)').forEach(c=>c.checked=e.target.checked);
 if(e.target.id==='fb-type-filter'&&yesAdmin()&&state.view==='feedback-admin'){
  state.feedbackType=e.target.value;show();return;
 }
 const pickList=e.target.closest?.('.pick-list');
 if(pickList&&e.target.matches('input[type="checkbox"]'))updatePickList(pickList);
 if(e.target.id==='trans-signer-choice'){
  const card=e.target.closest('.sign-card');const other=e.target.value==='other';
  card?.querySelector('.signer-other')?.toggleAttribute('hidden',!other);
  card?.querySelector('.signer-default')?.toggleAttribute('hidden',other);
  if(other)document.getElementById('trans-signer-name')?.focus();
  return;
 }
 if(e.target.id==='division-submitter'){
  const who=document.getElementById('division-submitter-name');
  if(who)who.textContent=e.target.value===state.profile.id?'You':(e.target.selectedOptions[0]?.textContent||'').split(' — ')[0];
  return;
 }
 if(e.target.matches?.('.division-owner-choice')){
  const label=e.target.closest('details')?.querySelector('summary strong');
  if(label)label.textContent=e.target.value?(e.target.selectedOptions[0]?.textContent||'').split(' — ')[0]:'— choose a person';
  return;
 }
 if(e.target.id==='report-upload-ann'){state.reportUploadAnnouncement=e.target.value;show();return;}
 if(e.target.id==='pick-ann'){state.selectedId=e.target.value;state.monitorStatusFilter='';rememberAnnouncement(state.selectedId);try{await loadMonitor();show();}catch(ex){err(ex);}}
 if(['school-files-filter-school','school-files-filter-ann','school-files-filter-versions'].includes(e.target.id)&&yesAdmin()&&state.view==='school-files'){
  if(e.target.id==='school-files-filter-school')state.schoolFilesSchool=e.target.value;
  if(e.target.id==='school-files-filter-ann')state.schoolFilesAnnouncement=e.target.value;
  if(e.target.id==='school-files-filter-versions')state.schoolFilesVersions=e.target.value;
  show();return;
 }
 if(e.target.id==='review-ann'&&(yesAdmin()||state.approverAssignments.some(x=>x.user_id===state.session.user.id))){state.reviewSelectedId=e.target.value;rememberAnnouncement(state.reviewSelectedId,true);try{await loadVerification();show();}catch(ex){err(ex);}}
});
// A gentle live countdown works while the registration page is open.
// Returning after the reminder remains the user's choice; browser timers and
// notifications cannot be relied on when a mobile PWA is closed.
let queueBoundaryChecked='';
setInterval(()=>{
 if(state.authMode!=='queue'||!state.queueInfo||state.session)return;
 const remaining=document.querySelector('[data-queue-countdown]');
 if(remaining)remaining.textContent=queueTimeText(state.queueInfo.ready_at);
 if(state.queueInfo.queue_status==='waiting' &&
   new Date(state.queueInfo.ready_at).getTime()<=Date.now() &&
   queueBoundaryChecked!==state.queueTicket){
   queueBoundaryChecked=state.queueTicket;
   queueRead().catch(e=>console.warn('Queue time reached; use Check Queue to refresh',e));
 }
},15000);
setInterval(async()=>{if(!state.session||!active())return;const was=state.maintenance.enabled;await readMaintenance();if(was!==state.maintenance.enabled)show();},20000);
initial();
})();
