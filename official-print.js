/* SRII i-TRACK faithful A4 print layouts. IDs belong to items, never to the visible transmittal heading. */
(()=>{
'use strict';
// Exact letterhead and footer artwork from the user's uploaded Word samples.
const baseUrl=new URL('./',location.href);
const templateAssets={
 endorsementHeader:new URL('assets/division-sample-endorsement-header.webp',baseUrl).href,
 endorsementFooter:new URL('assets/division-sample-endorsement-footer.webp',baseUrl).href,
 transmittalHeader:new URL('assets/division-sample-transmittal-header.webp',baseUrl).href,
 transmittalFooter:new URL('assets/division-sample-transmittal-footer.webp',baseUrl).href
};
const printFonts='';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ENDORSER={name:'SHERILL E. CORTEJO, PhD',position:'School Principal II',office:'OIC, Office of the Public Schools District Supervisor'};
const dt=x=>new Date(x||Date.now()).toLocaleDateString('en-PH',{year:'numeric',month:'long',day:'numeric',timeZone:'Asia/Manila'}).toUpperCase();
const CSS=`@page{size:A4;margin:12mm 16mm}*{box-sizing:border-box}body{margin:0;font:10.1pt Arial,sans-serif;color:#181818}
.sheet{height:272mm;position:relative;page-break-after:always;break-after:page;overflow:hidden}
.sheet:last-child{page-break-after:auto;break-after:auto}
.letterhead{text-align:center;font-size:9pt;line-height:1.25;margin:0 auto 10px}
.letterhead .deped{font-size:17pt;font-family:Georgia,serif;font-weight:700}
.letterhead .division{font-size:10pt;font-weight:700}
.letterhead .district{font-size:9pt}
.logo-head{display:block;object-fit:contain;width:55px;height:55px;margin:0 auto 5px}
.separator{border-top:2px solid #444;margin:6px 0 18px}
h1{font-size:12pt;margin:12px 0;text-align:center}
h2{font-size:11.3pt;margin:19px 0 12px;text-align:center}
.doc-date{text-align:center;margin:7px 0 22px;font-size:9.3pt}
.intro{line-height:1.54;text-align:justify;text-indent:22px;margin:0 6px 20px}
.category{font-weight:700;margin:16px 0 5px;font-size:9.5pt}
.item{line-height:1.6;padding-left:16px;break-inside:avoid}
.item strong{font-weight:600}
.item-sender{font-size:7.7pt;color:#424242;line-height:1.25;margin:1px 0 3px 16px}
.item-id{font-size:8pt;color:#89929e;font-weight:400;margin-left:7px;white-space:nowrap}
.signature{position:absolute;left:50%;right:auto;transform:translateX(-50%);bottom:38mm;text-align:center;width:66%;line-height:1.16;font-size:9pt}
.signature strong{display:block;text-decoration:underline;font-size:9pt}
.signature-caption{font-size:8.4pt;margin-bottom:7mm}
.sign-date{text-align:center;margin-top:30px;font-size:9pt}
.footer{position:absolute;bottom:0;left:0;right:0;border-top:1px solid #333;display:flex;align-items:center;gap:9px;padding-top:6px;height:18mm;font-size:8.5pt;line-height:1.3}
.footer img{object-fit:contain;flex-shrink:0}
.footer .brand-pair{height:14mm;width:22mm;max-width:22mm}
.footer .seal{height:15mm;width:15mm}
.footer .address{flex:1}
@media screen{body{background:#dedede;padding:14px}.sheet{width:210mm;padding:12mm 16mm;background:white;margin:0 auto 20px;box-shadow:0 2px 14px #0002;height:297mm}.footer{left:16mm;right:16mm;bottom:12mm}.signature{left:50%;right:auto;transform:translateX(-50%)}}

/* Sample-matched print layout: the original Word reference uses compact
   blackletter DepEd headers, plain numbered lines, and a distant signatory. */
body{font:9.7pt Arial,Helvetica,sans-serif;color:#161616}
.sheet{height:273mm}
.letterhead{font:9.8pt Georgia,"Times New Roman",serif;line-height:1.12;margin:0 auto 2mm}
.logo-head{width:18mm;height:18mm;object-fit:contain;margin:0 auto 1mm}
.letterhead .republic{font:700 12.5pt "UnifrakturCook","Old English Text MT",Georgia,serif}
.letterhead .deped{font:700 18.8pt "UnifrakturCook","Old English Text MT",Georgia,serif}
.letterhead .region,.letterhead .division{font:10.2pt Georgia,"Times New Roman",serif;font-weight:400}
.letterhead .district{font:9.6pt Georgia,"Times New Roman",serif}
.separator{height:2.3mm;margin:2mm 2mm 5mm;border-top:1px solid #555;border-bottom:1px solid #555}
h1{font-size:11.6pt;margin:5mm 0 4mm;text-align:center}
h2{font:700 11.8pt Arial,Helvetica,sans-serif;margin:2.8mm 0 8mm;text-align:center}
.doc-date{text-align:center;margin:0 0 11mm;font-size:9.4pt}
.intro{font-size:9.7pt;line-height:1.33;text-align:justify;text-indent:11mm;margin:0 0 5mm}
.intro.endorse-intro{font-size:10.7pt;line-height:1.4;margin-bottom:12mm}
.category{font-weight:700;margin:5mm 0 2mm;font-size:9.7pt}
.list-heading{font-size:9.6pt;font-weight:400;margin:5mm 0 4mm}
.item{line-height:1.28;padding-left:5mm;margin:1mm 0;break-inside:avoid}
.item strong{font-weight:400}
.item-sender{font-size:7.8pt;line-height:1.15;margin:0 0 1.5mm 6mm}
.item-id{font-size:7.2pt;color:#999}
.signature{bottom:31mm;width:70%;line-height:1.12}
.signature strong{font-size:9.2pt}
.signature.ao-signature{text-align:center;left:50%;right:auto;transform:translateX(-50%)}
.signature.ao-signature strong{text-decoration:underline;text-align:center}
.signature.endorse-signature strong{text-decoration:none}
.signature-caption{margin-bottom:6mm}
.sign-date{margin-top:7mm}
.footer{height:17mm;border-top:1px solid #222;padding-top:2mm;gap:8mm;font-size:8.4pt}
.footer .seal{height:15mm;width:16mm}
.footer .address{text-align:center}
.footer.endorse-footer{height:23mm;border:0;padding:0;display:block}
.footer .sample-footer{display:block;width:100%;height:23mm;object-fit:fill}

/* Native header and footer artwork imported from the provided Word originals. */
.letterhead.artwork-letterhead{margin:0 auto 2mm;text-align:center;line-height:normal}
.artwork-letterhead .sample-head-graphic{display:block;height:auto;object-fit:contain;margin:0 auto;max-width:100%}
.artwork-letterhead.transmittal .sample-head-graphic{width:172mm}
.artwork-letterhead.endorsement .sample-head-graphic{width:145mm}
.separator{display:none}
.footer.artwork-footer{height:auto;display:block;padding:0;border:0}
.footer.artwork-footer .sample-foot-graphic{display:block;width:100%;height:auto;object-fit:contain}
.footer.artwork-footer.endorsement .sample-foot-graphic{height:24mm;width:100%}
.footer.artwork-footer.transmittal .sample-foot-graphic{height:23mm;width:100%}
`;
function header(kind){
 const isEnd=kind==='endorsement';
 const url=isEnd?templateAssets.endorsementHeader:templateAssets.transmittalHeader;
 return '<div class="letterhead artwork-letterhead '+(isEnd?'endorsement':'transmittal')+'">'+
  '<img class="sample-head-graphic" src="'+url+'" alt="Original Department of Education letterhead from Word sample"></div>';
}
function footer(kind){
 const isEnd=kind==='endorsement';
 const url=isEnd?templateAssets.endorsementFooter:templateAssets.transmittalFooter;
 return '<div class="footer artwork-footer '+(isEnd?'endorsement':'transmittal')+'">'+
  '<img class="sample-foot-graphic" src="'+url+'" alt="Original '+(isEnd?'Bugo District':'Schools Division of Antique')+' footer from Word sample"></div>';
}
const BLANK=n=>'_'.repeat(n);
/* A small QR in a free bottom corner of each sheet. It holds only a link with
   the transmittal or turnover number; scanning it in i-TRACK opens that page. */
const QR_CSS=`
.qr-mark{position:absolute;bottom:27mm;width:24mm;text-align:center;font:5.8pt Arial,Helvetica,sans-serif;color:#333;line-height:1.2}
.qr-mark.qr-right{right:0}.qr-mark.qr-left{left:0}
.qr-mark img{display:block;width:17mm;height:17mm;margin:0 auto .8mm;image-rendering:pixelated}
.qr-mark span{display:block;white-space:nowrap}
@media screen{.qr-mark{bottom:39mm}.qr-mark.qr-right{right:16mm}.qr-mark.qr-left{left:16mm}}
`;
const qrMark=(opts,side='right')=>opts&&opts.qr&&/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(opts.qr)?
 '<div class="qr-mark qr-'+side+'"><img src="'+opts.qr+'" alt="QR code to open this in SRII i-TRACK"><span>Scan in i-TRACK</span>'+
 (opts.qrCode?'<span>'+esc(opts.qrCode)+'</span>':'')+'</div>':'';
const slug=x=>String(x).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,60)||'x';
// Saved letter changes are rebuilt from plain text plus bold, italic, underline
// and line breaks only, so nothing else can ever reach the printout.
function cleanHtml(html){
 const doc=new DOMParser().parseFromString('<div>'+String(html??'')+'</div>','text/html');
 const walk=node=>[...node.childNodes].map(n=>{
  if(n.nodeType===3)return esc(n.nodeValue);
  if(n.nodeType!==1)return '';
  const tag=n.tagName.toLowerCase(),inner=walk(n);
  if(tag==='br')return '<br>';
  if(tag==='b'||tag==='strong')return inner?'<strong>'+inner+'</strong>':'';
  if(tag==='i'||tag==='em')return inner?'<em>'+inner+'</em>':'';
  if(tag==='u')return inner?'<u>'+inner+'</u>':'';
  if(tag==='div'||tag==='p')return inner+'<br>';
  return inner;
 }).join('');
 return walk(doc.body.firstChild||doc.body).replace(/(<br>)+$/,'');
}
const EDIT_CSS=`
.ed{border-radius:2px;outline:1px dashed transparent;outline-offset:1px;cursor:text;transition:background-color .12s}
.ed:hover{outline-color:#8fb0e8;background:#f1f6ff}
.ed:focus{outline:2px solid #1f5fd1;outline-offset:1px;background:#fff}
.ed:empty::before{content:"(empty)";color:#b4b4b4;font-weight:400}
`;
/* opts.edits: saved changes, keyed by their place in the letter.
   opts.editable: mark every piece of text so it can be changed in the editor.
   The person bringing the documents, their position and school are blank
   lines unless filled in (bearer.*). */
function render(t,items,kind,people=[],schools=[],opts={}){
 const edits=opts.edits&&typeof opts.edits==='object'?opts.edits:{};
 const editable=!!opts.editable;
 const has=k=>Object.prototype.hasOwnProperty.call(edits,k);
 const wrap=(k,content,tag,cls)=>'<'+tag+((cls||editable)?' class="'+[cls,editable?'ed':''].filter(Boolean).join(' ')+'"':'')+
  (editable?' data-k="'+esc(k)+'" contenteditable="true" spellcheck="false"':'')+'>'+content+'</'+tag+'>';
 const E=(k,def,tag='span',cls='')=>wrap(k,has(k)?cleanHtml(edits[k]):def,tag,cls);
 const bearerDefault={'bearer.name':'','bearer.position':'','bearer.school':esc(t.authorized_school_name||'')};
 const B=(k,n,tag='span',cls='')=>{
  let content=has(k)?cleanHtml(edits[k]):bearerDefault[k];
  if(!String(content).replace(/<br>/g,'').trim())content=BLANK(n);
  return wrap(k,content,tag,cls);
 };
 const sorted=[...items].filter(i=>i.division_status!=='cancelled').sort((a,b)=>String(a.document_type||'').localeCompare(String(b.document_type||''))||String(a.document_label||'').localeCompare(String(b.document_label||'')));
 // Endorsement signer: the one saved on the transmittal (OIC-PSDS unless the preparer chose someone else).
 const endorser=t.signer_name&&t.signer_position&&t.signer_office?{name:t.signer_name,position:t.signer_position,office:t.signer_office}:ENDORSER;
 const pages=[];
 for(const type of (kind==='both'?['endorsement','transmittal']:[kind])){
  const chunks=[];for(let i=0;i<sorted.length;i+=12)chunks.push(sorted.slice(i,i+12));if(!chunks.length)chunks.push([]);
  chunks.forEach((list,idx)=>{
   let lastCat='',number=idx*12;
   const body=list.map(i=>{
    const cat=String(i.document_type||'DOCUMENTS').toUpperCase();
    const category=type==='endorsement'&&cat!==lastCat?'<div class="category">'+E('cat:'+slug(cat),esc(cat))+'</div>':'';lastCat=cat;
    const origin=schools.find(s=>s.id===i.school_id)?.name||'';
    return category+'<div class="item">'+(++number)+'. <strong>'+E('item:'+i.id,esc(origin?origin+' — '+i.document_label:i.document_label))+'</strong>'+
     '<span class="item-id">'+E('itemid:'+i.id,esc(i.tracking_number||''))+'</span>'+
     (type==='transmittal'?E('sender:'+i.id,esc((i.ao_sender_is_submitted?'Submitted by: ':'AO of record: ')+(i.ao_sender_name||'Not recorded')),'div','item-sender'):'')+'</div>';
   }).join('');
   const last=idx===chunks.length-1;
   const signature=!last?'':type==='endorsement'?
    '<div class="signature endorse-signature"><strong>'+E('end.sig.name',esc(endorser.name))+'</strong>'+
     E('end.sig.position',esc(endorser.position),'div')+E('end.sig.office',esc(endorser.office),'div')+'</div>':
    '<div class="signature ao-signature">'+E('tr.sig.caption','Prepared and Submitted By:','div','signature-caption')+
     '<strong>'+B('bearer.name',32)+'</strong>'+B('bearer.position',26,'div')+B('bearer.school',30,'div')+
     '<div class="sign-date">'+E('tr.sig.date',esc(dt(t.created_at)),'div')+E('tr.sig.datecap','Date','div')+'</div></div>';
   const content=type==='endorsement'?
    '<h1>'+E('end.title','ENDORSEMENT')+'</h1><div class="doc-date">'+E('end.date',esc('Date: '+dt(t.created_at)))+'</div>'+
    '<p class="intro endorse-intro">'+E('end.intro.a','Respectfully forwarded from the District of San Remigio II to the Schools Division Office, herein authorizing ')+
     '<strong>'+B('bearer.name',28)+'</strong>'+E('end.intro.b',', ')+B('bearer.position',22)+E('end.intro.c',' of ')+
     '<strong>'+B('bearer.school',26)+'</strong>'+E('end.intro.d',', San Remigio, Antique the following documents:')+'</p>':
    '<h2>'+E('tr.title','Transmittal of Documents for Submission to the Division Office')+'</h2>'+
    E('tr.intro','This is to certify that I personally checked the documents coming from our school/district for submission to the Division Office. This ensures that the undersigned did the document checking/examination in terms of completeness and accuracy, utilization of SDO prescribed templates/forms, and schedule of submission of documents, to wit:','p','intro')+
    E('tr.listhead','LIST OF DOCUMENTS FOR SUBMISSION:','div','list-heading');
   pages.push('<section class="sheet">'+header(type)+content+body+signature+qrMark(opts)+footer(type)+'</section>');
  });
 }
 return '<!doctype html><html><head><meta charset="utf-8"><title>Official Forms — SRII i-TRACK</title>'+printFonts+'<style>'+CSS+QR_CSS+(editable?EDIT_CSS:'')+'</style></head><body>'+pages.join('')+'</body></html>';
}
/* Letter editor: the letters in a frame where every marked piece of text can be
   changed. The same piece shown twice (a document name in both letters, the
   person's name) changes everywhere at once. Only changes from the original
   wording are kept, plus the names, which are always kept.
   build(edits, editable) -> html; onSave(edits); onPrint(edits, printWindow). */
function collectEdits(doc){
 const out={};
 doc.querySelectorAll('[data-k]').forEach(el=>{
  const k=el.dataset.k;if(Object.prototype.hasOwnProperty.call(out,k))return;
  let v=cleanHtml(el.innerHTML);
  if(k.startsWith('bearer.')&&/^[_\s]*$/.test(v.replace(/<br>/g,'')))v='';
  out[k]=v;
 });
 return out;
}
const parseHtml=html=>new DOMParser().parseFromString(html,'text/html');
function editLetters({build,base={},canSave=true,onSave,onPrint,title}={}){
 if(document.querySelector('.letter-editor'))return;
 const icon=n=>typeof window.ITRACK_ICON==='function'?window.ITRACK_ICON(n):'';
 const names=edits=>Object.fromEntries(Object.entries(edits).filter(([k])=>k.startsWith('bearer.')));
 const defaults=collectEdits(parseHtml(build(names(base),true)));
 let saved={...base},dirty=false,busy=false;
 const box=document.createElement('div');box.className='letter-editor';
 box.setAttribute('role','dialog');box.setAttribute('aria-modal','true');box.setAttribute('aria-label','Edit the letters before printing');
 box.innerHTML='<header class="le-bar"><div class="le-text"><strong>'+esc(title||'Check and edit the letters')+'</strong>'+
  '<span>Click any text to change it, for example how a document is named. Blank lines (____) stay blank for writing by hand.</span></div>'+
  '<div class="le-actions"><span class="le-status" aria-live="polite">'+(canSave?'':'Changes are for this printout only')+'</span>'+
  '<button type="button" class="btn alt" data-le="reset">Start over</button>'+
  (canSave?'<button type="button" class="btn alt" data-le="save">Save</button>':'')+
  '<button type="button" class="btn alt" data-le="pptx" title="Download editable A4 PowerPoint pages.">'+icon('download')+'Download PPTX</button>'+ 
  '<button type="button" class="btn" data-le="print">'+icon('file')+'Print</button>'+
  '<button type="button" class="le-close" data-le="close" aria-label="Close the editor">'+icon('x')+'</button></div></header>'+
  '<iframe class="le-frame" title="Letters to print"></iframe>';
 document.body.append(box);document.body.classList.add('scan-open');
 const frame=box.querySelector('.le-frame');
 const status=text=>{box.querySelector('.le-status').textContent=text||'';};
 const load=edits=>{frame.srcdoc=build(edits,true);};
 frame.addEventListener('load',()=>{
  const doc=frame.contentDocument;if(!doc)return;
  doc.addEventListener('input',e=>{
   const el=e.target.closest&&e.target.closest('[data-k]');if(!el)return;
   dirty=true;status(canSave?'Not saved yet':'Changes are for this printout only');
   doc.querySelectorAll('[data-k]').forEach(other=>{if(other!==el&&other.dataset.k===el.dataset.k)other.innerHTML=el.innerHTML;});
  });
  // Paste as plain text, so copied colours and fonts do not end up on the letter.
  doc.addEventListener('paste',e=>{
   if(!(e.target.closest&&e.target.closest('[data-k]')))return;
   e.preventDefault();
   doc.execCommand('insertText',false,(e.clipboardData||window.clipboardData).getData('text/plain'));
  });
 });
 const current=()=>{
  const now=collectEdits(frame.contentDocument||parseHtml(''));
  const out={};
  for(const [k,v] of Object.entries(saved))if(!Object.prototype.hasOwnProperty.call(now,k))out[k]=v;   // pieces not shown this time
  for(const [k,v] of Object.entries(now))if(k.startsWith('bearer.')||v!==defaults[k])out[k]=v;
  return out;
 };
 const close=()=>{box.remove();if(!document.querySelector('.scan-backdrop,.letter-editor'))document.body.classList.remove('scan-open');document.removeEventListener('keydown',onKey);};
 const tryClose=()=>{if(busy)return;if(dirty&&canSave&&!confirm('Close without saving your changes to the letters?'))return;close();};
 const onKey=e=>{if(e.key==='Escape')tryClose();};
 document.addEventListener('keydown',onKey);
 const save=async edits=>{await onSave(edits);saved=edits;dirty=false;status('Saved');};
 box.addEventListener('click',async e=>{
  const b=e.target.closest('[data-le]');if(!b||busy)return;
  const what=b.dataset.le;
  if(what==='close'){tryClose();return;}
  if(what==='reset'){
   if(!confirm('Go back to the original wording? The names you filled in stay.'))return;
   load(names(current()));dirty=true;status(canSave?'Not saved yet':'');return;
  }
  if(what==='save'){
   busy=true;status('Saving…');
   try{await save(current());}catch(err){status('Could not save: '+(err?.message||err));}
   busy=false;return;
  }
  if(what==='pptx'){
   if(!frame.contentDocument?.querySelector('.sheet')){status('Wait for the letter preview to load.');return;}
   if(!window.ITRACK_LETTER_PPTX){status('PowerPoint export is not loaded. Refresh SRII i-TRACK.');return;}
   busy=true;b.disabled=true;
   try{
    const html=build(current(),false),doc=parseHtml(html);
    const kinds=new Set([...doc.querySelectorAll('.artwork-letterhead')].map(el=>el.classList.contains('endorsement')?'Endorsement':'Transmittal'));
    const number=(title||'').split('·').slice(1).join('·').trim();
    await window.ITRACK_LETTER_PPTX.download(html,['SRII-iTRACK',number,[...kinds].join('-and-')].filter(Boolean).join('-'),status);
    status('Editable PowerPoint download ready.');
   }catch(err){status('Could not download PPTX: '+(err?.message||err));}
   finally{busy=false;b.disabled=false;}
   return;
  }
  if(what==='print'){
   const w=window.open('','_blank');          // opened now, so the browser allows it
   if(!w){status('Allow pop-ups for this site to print.');return;}
   busy=true;const edits=current();
   if(canSave&&(dirty||JSON.stringify(edits)!==JSON.stringify(saved))){
    status('Saving…');
    try{await save(edits);}catch(err){status('Not saved ('+(err?.message||err)+'). Printing anyway.');}
   }
   try{await onPrint(edits,w);busy=false;close();}
   catch(err){busy=false;w.close();status(err?.message||String(err));}
  }
 });
 load(base);
 box.querySelector('[data-le="print"]').focus();
}
// Retrieval uses the exact header and footer of the outgoing Division transmittal.
// Recorded AO of each item and individual receiver signatures remain visible.
const RETRIEVAL_CSS=`
.rslip-head{margin-bottom:9px}
.rslip-title{text-align:center;font-size:12pt;font-weight:700;margin:8px 0 7px}
.rslip-subtitle{text-align:center;font-size:8pt;margin:0 0 11px;color:#444}
.rslip-meta{display:flex;justify-content:space-between;gap:10px;font-size:8pt;margin:7px 0 10px}
.rslip-intro{font-size:8.2pt;line-height:1.2;margin:0 0 10px;text-align:justify}
.rslip-list{border-collapse:collapse;width:100%;table-layout:fixed}
.rslip-list th,.rslip-list td{border:1px solid #666;padding:2px 6px}
.rslip-list th{font-size:8pt;background:#f1f1f1;height:6.2mm}
.rslip-list td{height:5.2mm;vertical-align:middle;font-size:7.6pt;line-height:1.0}
.rslip-list td:first-child{width:69%}
.rslip-list td:last-child,.rslip-list th:last-child{width:31%;text-align:center}
.rslip-item-line{display:flex;align-items:baseline;gap:7px;min-width:0;overflow:hidden}
.rslip-item-title{font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.rslip-item-id{font-size:6.8pt;color:#555;white-space:nowrap;flex-shrink:0}
.rslip-sender{font-size:7.1pt;color:#444;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin:2px 0 0 17px}
.rslip-sigline{border-top:1px solid #555;margin:3mm 7px 0}
.rslip-retriever{position:absolute;bottom:40mm;left:50%;transform:translateX(-50%);width:61%;text-align:center;font-size:8.4pt}
.rslip-retriever .line{border-top:1px solid #222;margin:3mm 0 3px}
.rslip-retriever strong{display:block;font-size:9pt}
.rslip-retriever .tiny{font-size:7.4pt;margin-top:3px}
.rslip-pages{font-size:7.5pt;color:#666;text-align:center;position:absolute;right:0;bottom:20mm}
@media screen{.rslip-retriever{left:50%;transform:translateX(-50%)}.rslip-pages{right:16mm;bottom:32mm}}
`;
function renderRetrievalSlip(turnover,items,opts={}){
 if(!turnover||!Array.isArray(items)||!items.length)throw Error('A turnover slip needs at least one document.');
 const picked=items.filter(i=>i.division_status!=='cancelled');
 if(!picked.length)throw Error('No active documents are on this turnover slip.');
 const pages=[];
 for(let start=0;start<picked.length;start+=20){
  const group=picked.slice(start,start+20);
  const pageIndex=Math.floor(start/20)+1,totalPages=Math.ceil(picked.length/20);
  const docRows=group.map((i,idx)=>
   '<tr><td><div class="rslip-item-line"><span>'+(start+idx+1)+'.</span>'+
   '<span class="rslip-item-title">'+esc(i.document_label||'Document')+'</span>'+
   '<span class="rslip-item-id">'+esc(i.tracking_number||'')+'</span></div>'+
   '<div class="rslip-sender">'+(i.ao_sender_is_submitted?'Submitted by: ':'AO of record: ')+esc(i.ao_sender_name||'Not recorded')+'</div></td>'+
   '<td><div class="rslip-sigline"></div></td></tr>').join('');
  const retriever='<div class="rslip-retriever"><div>Retrieved / Handed Over By:</div>'+
   '<div class="line"></div><strong>'+esc(turnover.retriever_name||'________________________')+'</strong>'+
   '<div>'+esc(turnover.retriever_position||'Retriever')+'</div>'+
   '</div>';
  pages.push('<section class="sheet">'+header('transmittal')+
   '<h1 class="rslip-title">DOCUMENT TURNOVER AND RELEASE SLIP</h1>'+
   '<p class="rslip-subtitle">San Remigio II District · Schools Division of Antique</p>'+
   '<div class="rslip-meta"><span><b>Turnover No.:</b> '+esc(turnover.number||turnover.turnover_number||'—')+'</span>'+
   '<span><b>Date:</b> '+dt(turnover.created_at)+'</span></div>'+
   '<p class="rslip-intro">The following documents were retrieved from the Division Office and recorded for turnover and release. Each person receiving a document signs beside the corresponding entry.</p>'+
   '<table class="rslip-list"><thead><tr><th>DOCUMENT / TRACKING ID / SUBMITTING AO</th>'+
   '<th>RECEIVER\'S SIGNATURE</th></tr></thead><tbody>'+docRows+'</tbody></table>'+
   retriever+(totalPages>1?'<div class="rslip-pages">Page '+pageIndex+' of '+totalPages+'</div>':'')+
   qrMark(opts,'left')+footer('transmittal')+'</section>');
 }
 return '<!doctype html><html><head><meta charset="utf-8"><title>District Document Turnover and Release Slip</title>'+
  printFonts+'<style>'+CSS+RETRIEVAL_CSS+QR_CSS+'</style></head><body>'+pages.join('')+'</body></html>';
}
// Optional historical Division pickup slip: printing does not call any database action.
/* Compact physical-retrieval acknowledgment. */
const PICKUP_CSS=`
.rslip-pickup-list{width:100%;border-collapse:collapse;table-layout:fixed}
.rslip-pickup-list th,.rslip-pickup-list td{border:1px solid #666;padding:1.2mm 1.6mm;vertical-align:middle;overflow-wrap:anywhere}
.rslip-pickup-list th{height:6.8mm;background:#f1f1f1;font-size:7.6pt;text-align:left}
.rslip-pickup-list th:last-child{text-align:center}
.rslip-pickup-list td{height:7.6mm;font-size:7.3pt;line-height:1.12}
.rslip-pickup-name{font-weight:600}
.rslip-pickup-id{font-size:6.5pt;color:#909090;font-weight:400;margin:0.7mm 0 0 3mm;overflow-wrap:anywhere}
.rslip-pickup-school,.rslip-pickup-owner{font-size:7.2pt}
.rslip-pickup-signature-line{border-bottom:1px solid #777;height:4mm;margin:0 2mm}
`;
function renderPickupSlip(retriever,items){
 if(!Array.isArray(items)||!items.length)throw Error('Select at least one already retrieved document.');
 const pages=[],chunks=[];
 for(let n=0;n<items.length;n+=20)chunks.push(items.slice(n,n+20));
 for(let page=0;page<chunks.length;page++){
  const group=chunks[page];
  const rows=group.map((i,j)=>
   '<tr><td><div class="rslip-pickup-name">'+(page*20+j+1)+'. '+esc(i.document_label||'Document')+'</div>'+
   '<div class="rslip-pickup-id">'+esc(i.tracking_number||'—')+'</div></td>'+
   '<td class="rslip-pickup-school">'+esc(i.school_name||'District Office')+'</td>'+
   '<td class="rslip-pickup-owner">'+esc(i.owner_name||'Original sender')+'</td>'+
   '<td><div class="rslip-pickup-signature-line"></div></td></tr>'
  ).join('');
  const sig='<div class="rslip-retriever"><div>Physically retrieved from Division by:</div>'+
    '<div class="line"></div><strong>'+esc(retriever.name||'________________________')+'</strong>'+
    '<div>'+esc(retriever.position||'Retriever')+'</div></div>';
  pages.push('<section class="sheet">'+header('transmittal')+
   '<h1 class="rslip-title">DIVISION DOCUMENT RETRIEVAL SLIP</h1>'+
   '<p class="rslip-subtitle">San Remigio II District · Schools Division of Antique</p>'+
   '<div class="rslip-meta"><span><b>Retriever:</b> '+esc(retriever.name||'')+'</span>'+
   '<span><b>Printed:</b> '+dt(new Date())+'</span></div>'+
   '<table class="rslip-pickup-list"><colgroup><col style="width:36%"><col style="width:20%"><col style="width:24%"><col style="width:20%"></colgroup>'+
   '<thead><tr><th>DOCUMENT NAME / UNIQUE ID</th><th>SCHOOL</th><th>OWNER</th><th>SIGNATURE</th></tr></thead>'+
   '<tbody>'+rows+'</tbody></table>'+sig+
   (chunks.length>1?'<div class="rslip-pages">Page '+(page+1)+' of '+chunks.length+'</div>':'')+
   footer('transmittal')+'</section>');
 }
 return '<!doctype html><html><head><meta charset="utf-8"><title>Division Retrieval Slip — SRII i-TRACK</title>'+
  printFonts+'<style>'+CSS+RETRIEVAL_CSS+PICKUP_CSS+'</style></head><body>'+pages.join('')+'</body></html>';
}
window.ITRACK_PRINT={render,renderRetrievalSlip,renderPickupSlip,editLetters,cleanHtml,ENDORSER:Object.freeze({...ENDORSER})};
})();