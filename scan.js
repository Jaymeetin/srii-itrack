/* SRII i-TRACK camera scan: photos of paper pages become one PDF, in the browser.
 * Nothing leaves the phone until the person uploads the PDF the usual way.
 * "Open camera" keeps the camera open inside the app: every tap of the round
 * button adds a page to the stack, and a gold outline shows the paper it found.
 * Each page is cut to the paper and straightened by itself (paper.js); the
 * 4 corner dots can be dragged when it guesses wrong. Pages can be added,
 * turned, reordered and removed. Three looks: Original, Color clean (pure white
 * paper so printers print no grey background, colors kept) and Black & white.
 * The same window also turns pictures already chosen into one PDF.
 * A PDF over 30 MB is made smaller automatically before giving up.
 */
(()=>{
'use strict';
const icon=n=>typeof window.ITRACK_ICON==='function'?window.ITRACK_ICON(n):'';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const MAX_SIDE=1700;              // long side of each page image, in pixels
const WORK_SIDE=960;              // picture kept for finding the paper and for the crop screen (small: phones keep one per page)
const THUMB_SIDE=440;
const SMALLER={maxSide:1300,quality:.6};
const A4=[595.28,841.89];         // points
const MARGIN=18;                  // points around each picture
const LIMIT=30*1024*1024;
const LOOKS=[
 {id:'original',label:'Original',hint:'The pictures stay as taken.'},
 {id:'color',label:'Color clean',hint:'The paper turns pure white, so the printer prints no grey background. Blue ink, stamps and logos keep their color.'},
 {id:'bw',label:'Black & white',hint:'Like a photocopy: black writing on white paper.'}
];
const FULL=()=>[{x:0,y:0},{x:1,y:0},{x:1,y:1},{x:0,y:1}];
const num=v=>Number(v.toFixed(2)).toString();
const mb=b=>(b/1048576).toFixed(1)+' MB';
const canLive=()=>!!(navigator.mediaDevices&&navigator.mediaDevices.getUserMedia)&&window.isSecureContext!==false;
const paper=()=>window.ITRACK_PAPER||null;
const lookOf=v=>v===true?'bw':v===false||v==null?'original':LOOKS.some(l=>l.id===v)?v:'original';
const isFull=q=>!q||q.every((p,i)=>{const f=FULL()[i];return Math.abs(p.x-f.x)<0.004&&Math.abs(p.y-f.y)<0.004;});

async function readImage(file){
 if('createImageBitmap' in window){
  try{return await createImageBitmap(file,{imageOrientation:'from-image'});}catch(_){/* fall back */}
 }
 return new Promise((resolve,reject)=>{
  const url=URL.createObjectURL(file);const img=new Image();
  img.onload=()=>{resolve(img);setTimeout(()=>URL.revokeObjectURL(url),1000);};
  img.onerror=()=>{URL.revokeObjectURL(url);reject(Error('One of the photos could not be read. Try taking it again.'));};
  img.src=url;
 });
}
function canvasOf(w,h){const c=document.createElement('canvas');c.width=Math.max(1,Math.round(w));c.height=Math.max(1,Math.round(h));return c;}
// A copy of a picture, at most maxSide on its long side, on white (for see-through pictures).
function scaled(img,maxSide){
 const iw=img.width,ih=img.height,s=Math.min(1,maxSide/Math.max(iw,ih));
 const c=canvasOf(iw*s,ih*s),ctx=c.getContext('2d');
 ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.imageSmoothingQuality='high';ctx.drawImage(img,0,0,c.width,c.height);
 return c;
}
function turned(c,turn){
 turn=((turn%360)+360)%360;if(!turn)return c;
 const side=turn===90||turn===270,o=canvasOf(side?c.height:c.width,side?c.width:c.height),ctx=o.getContext('2d');
 ctx.translate(o.width/2,o.height/2);ctx.rotate(turn*Math.PI/180);ctx.drawImage(c,-c.width/2,-c.height/2);
 return o;
}
// Cut to the paper (if a cut is set), turn, then apply the look.
function finish(src,page,look,maxSide){
 const P=paper();
 let c=page.quad&&P?P.warp(src,page.quad,maxSide):(Math.max(src.width,src.height)>maxSide?scaled(src,maxSide):src);
 if(c===src){const copy=canvasOf(src.width,src.height);copy.getContext('2d').drawImage(src,0,0);c=copy;}
 c=turned(c,page.turn);
 if(look!=='original'&&P)P.enhance(c.getContext('2d',{willReadFrequently:true}),c.width,c.height,look);
 return c;
}
const toBlob=(c,quality)=>new Promise((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(Error('Could not prepare a page.')),'image/jpeg',quality));

async function renderPage(page,look,opt={}){
 look=lookOf(look);
 const maxSide=opt.maxSide||MAX_SIDE,quality=opt.quality||(look==='bw'?0.72:0.8);
 const img=await readImage(page.file);
 let src;
 if(page.quad&&paper()){
  // Keep enough of the photo that the cut-out page still has maxSide pixels on its long side.
  const {W,H}=paper().outSize(page.quad,img.width,img.height);
  const s=Math.min(1,maxSide/Math.max(W,H,1));
  src=scaled(img,Math.max(img.width,img.height)*s);
 }else src=scaled(img,maxSide);
 if(img.close)img.close();
 const canvas=finish(src,page,look,maxSide);
 src.width=src.height=0;
 const blob=await toBlob(canvas,quality);
 return {bytes:new Uint8Array(await blob.arrayBuffer()),width:canvas.width,height:canvas.height};
}

// A small PDF writer: one A4 page per picture (landscape pictures get a landscape page).
function buildPdf(images){
 const enc=new TextEncoder(),parts=[],offsets=[];let length=0;
 const add=x=>{const b=typeof x==='string'?enc.encode(x):x;parts.push(b);length+=b.length;};
 const obj=(n,body)=>{offsets[n]=length;add(n+' 0 obj\n');if(typeof body==='function')body();else add(body);add('\nendobj\n');};
 add('%PDF-1.4\n');add(new Uint8Array([0x25,0xE2,0xE3,0xCF,0xD3,0x0A]));
 obj(1,'<< /Type /Catalog /Pages 2 0 R >>');
 obj(2,'<< /Type /Pages /Kids ['+images.map((_,i)=>(3+i*3)+' 0 R').join(' ')+'] /Count '+images.length+' >>');
 images.forEach((im,i)=>{
  const wide=im.width>im.height,pw=wide?A4[1]:A4[0],ph=wide?A4[0]:A4[1];
  const s=Math.min((pw-2*MARGIN)/im.width,(ph-2*MARGIN)/im.height);
  const dw=im.width*s,dh=im.height*s,x=(pw-dw)/2,y=(ph-dh)/2;
  const pageN=3+i*3,imgN=pageN+1,drawN=pageN+2;
  obj(pageN,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+num(pw)+' '+num(ph)+'] /Resources << /XObject << /Im0 '+imgN+' 0 R >> >> /Contents '+drawN+' 0 R >>');
  obj(imgN,()=>{add('<< /Type /XObject /Subtype /Image /Width '+im.width+' /Height '+im.height+
   ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+im.bytes.length+' >>\nstream\n');add(im.bytes);add('\nendstream');});
  const draw='q '+num(dw)+' 0 0 '+num(dh)+' '+num(x)+' '+num(y)+' cm /Im0 Do Q';
  obj(drawN,'<< /Length '+draw.length+' >>\nstream\n'+draw+'\nendstream');
 });
 const count=3+images.length*3,start=length;
 let table='xref\n0 '+count+'\n0000000000 65535 f \n';
 for(let k=1;k<count;k++)table+=String(offsets[k]).padStart(10,'0')+' 00000 n \n';
 add(table+'trailer\n<< /Size '+count+' /Root 1 0 R >>\nstartxref\n'+start+'\n%%EOF\n');
 return new Blob(parts,{type:'application/pdf'});
}

// look: "original", "color" or "bw" (true/false still work: true = black and white).
// opt: {maxSide, quality, namePrefix}
async function makePdf(pages,look,onProgress,opt={}){
 const images=[];
 for(let i=0;i<pages.length;i++){onProgress?.(i+1,pages.length);images.push(await renderPage(pages[i],look,opt));}
 const blob=buildPdf(images);
 const day=new Date(Date.now()+8*60*60*1000).toISOString().slice(0,10);
 const prefix=String(opt.namePrefix||'Scanned').replace(/[^A-Za-z0-9-]+/g,'_');
 return new File([blob],prefix+'_'+day+'_'+pages.length+'-page'+(pages.length===1?'':'s')+'.pdf',{type:'application/pdf'});
}

// Under 30 MB if at all possible: normal quality first, then smaller pages.
async function makeFittingPdf(pages,look,onProgress,opt={}){
 let file=await makePdf(pages,look,onProgress,opt);
 if(file.size<=LIMIT)return {file,smaller:false};
 onProgress?.(0,pages.length,'smaller');
 file=await makePdf(pages,look,(n,t)=>onProgress?.(n,t,'smaller'),{...opt,...SMALLER});
 if(file.size<=LIMIT)return {file,smaller:true};
 throw Error('Even made smaller, the PDF is '+mb(file.size)+', more than 30 MB. Take out some pages, or make two PDFs.');
}

let opened=0;
/* opts: onDone(file), files (pictures to start with), look ("original" | "color" | "bw"),
   autoCrop (cut each page to the paper by itself), clean (older option: false = Original, no auto cut),
   title, intro, doneLabel, namePrefix */
function open({onDone,files,look:startLook,autoCrop,clean:oldClean,title,intro,doneLabel,namePrefix}={}){
 if(document.querySelector('.scan-backdrop'))return;
 const pages=[];
 let look=startLook?lookOf(startLook):oldClean===false?'original':'color';
 const cutAuto=autoCrop!=null?!!autoCrop:oldClean!==false;
 let busy=false,stream=null,cam=null,shooting=false,cropView=null,guideTimer=0,guideCost=0,nextId=1,queue=Promise.resolve();
 const doneText=doneLabel||'Make PDF and add it';
 const live=canLive(),uid='scan'+(++opened);
 const back=document.createElement('div');back.className='scan-backdrop';
 back.innerHTML='<div class="scan-dialog scan-main" role="dialog" aria-modal="true" aria-labelledby="'+uid+'-title">'+
  '<header class="scan-head"><div><h3 id="'+uid+'-title">'+esc(title||'Scan paper with camera')+'</h3>'+
  '<p>'+esc(intro||'Take a photo of each page, flat and in good light. Each page is cut to the paper by itself, then joined into one PDF.')+'</p></div>'+
  '<button type="button" class="scan-close" data-scan="close" aria-label="Close">'+icon('x')+'</button></header>'+
  '<div class="scan-body">'+
  '<div class="scan-add">'+
   (live?'<button type="button" class="btn" data-scan="live">'+icon('camera')+'Open camera</button>':
    '<label class="btn">'+icon('camera')+'Take a photo of a page<input type="file" accept="image/*" capture="environment" data-scan="camera" hidden></label>')+
   '<label class="btn alt">'+icon('upload')+'Choose photos<input type="file" accept="image/*" multiple data-scan="pick" hidden></label>'+
   (live?'<label class="btn alt scan-native" hidden>'+icon('camera')+'Use the phone camera app<input type="file" accept="image/*" capture="environment" data-scan="camera" hidden></label>':'')+
  '</div>'+
  '<div class="scan-pages" aria-live="polite"></div>'+
  '<p class="scan-message" hidden></p>'+
  '</div>'+
  '<footer class="scan-foot">'+
   '<fieldset class="scan-look"><legend>How the pages look</legend><div class="scan-look-options">'+
   LOOKS.map(l=>'<label><input type="radio" name="'+uid+'-look" value="'+l.id+'" data-scan="look"'+(l.id===look?' checked':'')+'><span>'+esc(l.label)+'</span></label>').join('')+
   '</div><p class="scan-look-hint"></p></fieldset>'+
   '<div class="scan-foot-row"><span class="scan-count">No pages yet</span>'+
   '<button type="button" class="btn alt" data-scan="close">Cancel</button>'+
   '<button type="button" class="btn" data-scan="done" disabled>'+icon('check')+esc(doneText)+'</button></div>'+
  '</footer></div>';
 document.body.append(back);document.body.classList.add('scan-open');
 const $=sel=>back.querySelector(sel);
 const message=(text,bad)=>{const m=$('.scan-message');m.hidden=!text;m.textContent=text||'';m.classList.toggle('is-bad',!!bad);};
 const plural=n=>n+' page'+(n===1?'':'s');
 const hint=()=>{$('.scan-look-hint').textContent=(LOOKS.find(l=>l.id===look)||LOOKS[0]).hint;};
 const pageEl=p=>back.querySelector('.scan-page[data-id="'+p.id+'"]');
 const tag=p=>p.quad?'<span class="scan-tag">'+icon('crop')+(p.auto?'Cut to paper':'Cut by you')+'</span>':'';

 const draw=()=>{
  $('.scan-add').classList.toggle('has-pages',pages.length>0);$('.scan-main').classList.toggle('has-pages',pages.length>0);
  $('.scan-pages').innerHTML=pages.length?pages.map((p,i)=>'<figure class="scan-page'+(p.ready?'':' is-working')+'" data-id="'+p.id+'">'+
   '<button type="button" class="scan-thumb" data-scan="crop" data-i="'+i+'" aria-label="Page '+(i+1)+': check the cut">'+
   '<img src="'+(p.thumb||p.url)+'" alt="Page '+(i+1)+'"'+(p.thumb?'':' style="transform:rotate('+p.turn+'deg)"')+'><span class="scan-spin" aria-hidden="true"></span></button>'+
   '<figcaption><span>Page '+(i+1)+'</span>'+tag(p)+'</figcaption><div class="scan-tools">'+
   '<button type="button" data-scan="turn" data-i="'+i+'" aria-label="Turn page '+(i+1)+'">'+icon('refresh')+'</button>'+
   '<button type="button" data-scan="left" data-i="'+i+'" aria-label="Move page '+(i+1)+' earlier"'+(i?'':' disabled')+'>'+icon('chevronLeft')+'</button>'+
   '<button type="button" data-scan="right" data-i="'+i+'" aria-label="Move page '+(i+1)+' later"'+(i<pages.length-1?'':' disabled')+'>'+icon('chevronRight')+'</button>'+
   '<button type="button" data-scan="drop" data-i="'+i+'" aria-label="Take out page '+(i+1)+'">'+icon('x')+'</button></div>'+
   '<button type="button" class="scan-crop" data-scan="crop" data-i="'+i+'">'+icon('crop')+(p.quad?'Fix the cut':'Cut to paper')+'</button></figure>').join(''):
   '<p class="scan-empty">'+icon('camera')+'<span>Your pages will appear here.</span></p>';
  $('.scan-count').textContent=pages.length?plural(pages.length):'No pages yet';
  $('[data-scan="done"]').disabled=!pages.length||busy;
  updateCam();
 };
 // Refresh one page card without redrawing the list (keeps focus and scroll).
 const refreshCard=p=>{
  const el=pageEl(p);if(!el)return;
  const img=el.querySelector('img');if(img&&p.thumb){img.src=p.thumb;img.style.transform='';}
  el.classList.toggle('is-working',!p.ready);
  const cap=el.querySelector('figcaption');if(cap)cap.innerHTML='<span>'+esc(cap.firstChild?.textContent||'')+'</span>'+tag(p);
  const cb=el.querySelector('.scan-crop');if(cb)cb.innerHTML=icon('crop')+(p.quad?'Fix the cut':'Cut to paper');
  updateCam();
 };

 /* ---- each page: find the paper once, then keep a small preview in the chosen look ---- */
 async function workOf(p){
  if(p.work)return p.work;
  const img=await readImage(p.file);p.work=scaled(img,WORK_SIDE);if(img.close)img.close();
  return p.work;
 }
 async function prepare(p){
  if(!pages.includes(p))return;
  try{
   const work=await workOf(p);
   if(cutAuto&&!p.checked&&paper()){p.checked=true;const q=paper().detect(work);if(q){p.quad=q;p.auto=true;}}
   const key=look+'|'+p.turn+'|'+JSON.stringify(p.quad);
   if(p.thumbKey!==key){
    const c=finish(work,p,look,THUMB_SIDE),blob=await toBlob(c,0.85);
    if(p.thumb)URL.revokeObjectURL(p.thumb);
    p.thumb=URL.createObjectURL(blob);p.thumbKey=key;
   }
  }catch(_){/* the PDF step will say if the photo cannot be read */}
  p.ready=true;refreshCard(p);
 }
 const schedule=p=>{p.ready=false;refreshCard(p);queue=queue.then(()=>prepare(p));return queue;};
 const addPage=(file,work)=>{const p={id:nextId++,file,url:URL.createObjectURL(file),turn:0,quad:null,work:work||null};pages.push(p);return p;};
 const addFiles=list=>{
  const pictures=[...list].filter(f=>/^image\//.test(f.type)||/\.(jpe?g|png|webp|heic|heif)$/i.test(f.name));
  if(pictures.length<list.length)message('Only photos can be added here.',true);else message('');
  const added=pictures.map(f=>addPage(f));
  draw();added.forEach(schedule);
 };

 /* ---- camera that stays open: every tap adds a page ---- */
 function updateCam(){
  if(!cam)return;
  const n=pages.length,last=pages[n-1];
  cam.querySelector('.cam-count').textContent=n?plural(n)+' taken':'Tap the round button for each page';
  const thumb=cam.querySelector('.cam-last');
  thumb.style.backgroundImage=last?'url("'+(last.thumb||last.url)+'")':'none';
  thumb.innerHTML=n?'<span>'+n+'</span>':'';
  cam.querySelector('.cam-done').textContent=n?'Done ('+n+')':'Done';
 }
 // Gold outline around the paper the camera sees, a few times a second.
 function guide(){
  clearTimeout(guideTimer);
  if(!cam)return;
  const video=cam.querySelector('video'),g=cam.querySelector('.cam-guide');
  if(video&&g&&video.videoWidth&&!shooting&&cutAuto&&paper()&&!document.hidden){
   const t0=performance.now();let q=null;try{q=paper().detect(video,{live:true});}catch(_){q=null;}
   guideCost=performance.now()-t0;
   const r=g.getBoundingClientRect(),dpr=Math.min(2,window.devicePixelRatio||1);
   g.width=Math.round(r.width*dpr);g.height=Math.round(r.height*dpr);
   const ctx=g.getContext('2d');ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,r.width,r.height);
   const s=Math.min(r.width/video.videoWidth,r.height/video.videoHeight),vw=video.videoWidth*s,vh=video.videoHeight*s,ox=(r.width-vw)/2,oy=(r.height-vh)/2;
   cam.classList.toggle('has-paper',!!q);
   if(q){
    ctx.beginPath();q.forEach((p,i)=>{const x=ox+p.x*vw,y=oy+p.y*vh;if(i)ctx.lineTo(x,y);else ctx.moveTo(x,y);});ctx.closePath();
    ctx.fillStyle='rgba(212,175,55,.16)';ctx.fill();ctx.lineWidth=3;ctx.strokeStyle='#e7c45a';ctx.stroke();
    for(const p of q){ctx.beginPath();ctx.arc(ox+p.x*vw,oy+p.y*vh,6,0,Math.PI*2);ctx.fillStyle='#e7c45a';ctx.fill();}
   }
  }
  guideTimer=setTimeout(guide,Math.max(380,guideCost*3)); // a slow phone looks less often, so the camera stays smooth
 }
 function stopCam(){
  clearTimeout(guideTimer);
  if(stream)stream.getTracks().forEach(t=>t.stop());
  stream=null;if(cam){cam.remove();cam=null;}
 }
 async function openCam(){
  if(cam)return;
  cam=document.createElement('div');cam.className='scan-camera';cam.setAttribute('role','dialog');cam.setAttribute('aria-label','Camera');
  cam.innerHTML='<div class="cam-view"><video playsinline muted autoplay></video><canvas class="cam-guide" aria-hidden="true"></canvas></div>'+
   '<div class="cam-top"><p class="cam-hint">Put the page on a darker table, in good light. A gold outline shows the paper. Tap the round button for each page; the pages stack up.</p>'+
   '<button type="button" class="cam-x" data-cam="close" aria-label="Close the camera">'+icon('x')+'</button></div>'+
   '<p class="cam-count" aria-live="polite"></p>'+
   '<div class="cam-bottom"><button type="button" class="cam-last" data-cam="done" aria-label="See the pages"></button>'+
   '<button type="button" class="cam-shutter" data-cam="shot" aria-label="Take a photo of this page"><span></span></button>'+
   '<button type="button" class="cam-done" data-cam="done">Done</button></div>'+
   '<div class="cam-flash" aria-hidden="true"></div>';
  back.append(cam);updateCam();
  const video=cam.querySelector('video');
  try{
   stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:2560},height:{ideal:1920}}});
   if(!cam){stream.getTracks().forEach(t=>t.stop());stream=null;return;}
   video.srcObject=stream;
   await video.play().catch(()=>{});
   cam.querySelector('[data-cam="shot"]').focus();
   guide();
  }catch(err){
   stopCam();
   const native=$('.scan-native');if(native)native.hidden=false;
   message('The camera could not open inside the app'+(err&&err.name==='NotAllowedError'?' because camera access was not allowed':'')+
    '. Use "Use the phone camera app" instead, one photo at a time.',true);
  }
 }
 async function shoot(){
  const video=cam&&cam.querySelector('video');
  if(!video||!video.videoWidth||shooting)return;
  shooting=true;
  try{
   const c=canvasOf(video.videoWidth,video.videoHeight);
   c.getContext('2d').drawImage(video,0,0,c.width,c.height);
   const blob=await new Promise(resolve=>c.toBlob(resolve,'image/jpeg',.9));
   if(!blob)return;
   const file=new File([blob],'Page_'+(pages.length+1)+'.jpg',{type:'image/jpeg',lastModified:Date.now()});
   const p=addPage(file,scaled(c,WORK_SIDE));
   c.width=c.height=0;
   const flash=cam&&cam.querySelector('.cam-flash');
   if(flash){flash.classList.remove('go');void flash.offsetWidth;flash.classList.add('go');}
   draw();schedule(p);
  }finally{shooting=false;}
 }

 /* ---- cut to the paper: drag the 4 corner dots ---- */
 // Corners are kept on the photo as taken; the screen shows the page turned.
 const toView=(p,t)=>t===90?{x:1-p.y,y:p.x}:t===180?{x:1-p.x,y:1-p.y}:t===270?{x:p.y,y:1-p.x}:{x:p.x,y:p.y};
 const fromView=(p,t)=>t===90?{x:p.y,y:1-p.x}:t===180?{x:1-p.x,y:1-p.y}:t===270?{x:1-p.y,y:p.x}:{x:p.x,y:p.y};
 async function openCrop(i){
  const p=pages[i];if(!p||cropView)return;
  let work;try{work=await workOf(p);}catch(err){message(err?.message||String(err),true);return;}
  const P=paper(),t=((p.turn%360)+360)%360,shown=turned(work,t);
  let quad=(p.quad||FULL()).map(q=>({...q})),active=-1,box={w:0,h:0};
  const v=document.createElement('div');v.className='crop-view';
  v.setAttribute('role','dialog');v.setAttribute('aria-modal','true');v.setAttribute('aria-labelledby',uid+'-crop');
  v.innerHTML='<div class="crop-top"><div><h3 id="'+uid+'-crop">Cut page '+(i+1)+' to the paper</h3>'+
   '<p>Drag the 4 gold dots to the corners of the paper. The page is straightened when the PDF is made.</p></div>'+
   '<button type="button" class="cam-x" data-crop="cancel" aria-label="Close without changes">'+icon('x')+'</button></div>'+
   '<div class="crop-stage"><div class="crop-box"><canvas class="crop-pic"></canvas>'+
   '<svg class="crop-svg" aria-hidden="false"><path class="crop-shade" fill-rule="evenodd"/><polygon class="crop-line"/>'+
   [0,1,2,3].map(k=>'<g class="crop-dot" data-k="'+k+'" tabindex="0" role="button" aria-label="Corner dot '+(k+1)+' of 4. Use the arrow keys to move it.">'+
    '<circle class="crop-hit" r="26"/><circle class="crop-ring" r="12"/></g>').join('')+
   '</svg><canvas class="crop-loupe" width="240" height="240" hidden></canvas></div></div>'+
   '<p class="crop-msg" aria-live="polite"></p>'+
   '<div class="crop-bar"><div class="crop-quick">'+
    (P?'<button type="button" class="crop-chip" data-crop="auto">'+icon('search')+'Find the paper</button>':'')+
    '<button type="button" class="crop-chip" data-crop="whole">'+icon('file')+'Whole photo</button></div>'+
   '<div class="crop-main"><button type="button" class="btn alt" data-crop="cancel">Cancel</button>'+
   '<button type="button" class="btn" data-crop="ok">'+icon('check')+'Use this cut</button></div></div>';
  back.append(v);cropView=v;
  const pic=v.querySelector('.crop-pic'),svg=v.querySelector('.crop-svg'),loupe=v.querySelector('.crop-loupe'),say=v.querySelector('.crop-msg');
  const layout=()=>{
   const stage=v.querySelector('.crop-stage'),aw=Math.max(80,stage.clientWidth-40),ah=Math.max(80,stage.clientHeight-40);
   const s=Math.min(aw/shown.width,ah/shown.height);box={w:Math.round(shown.width*s),h:Math.round(shown.height*s)};
   const dpr=Math.min(2,window.devicePixelRatio||1),boxEl=v.querySelector('.crop-box');
   boxEl.style.width=box.w+'px';boxEl.style.height=box.h+'px';
   pic.width=Math.round(box.w*dpr);pic.height=Math.round(box.h*dpr);pic.style.width=box.w+'px';pic.style.height=box.h+'px';
   const ctx=pic.getContext('2d');ctx.imageSmoothingQuality='high';ctx.drawImage(shown,0,0,pic.width,pic.height);
   svg.setAttribute('viewBox','0 0 '+box.w+' '+box.h);svg.setAttribute('width',box.w);svg.setAttribute('height',box.h);
   paint();
  };
  const paint=()=>{
   const pts=quad.map(q=>{const s=toView(q,t);return {x:s.x*box.w,y:s.y*box.h};});
   const ring=pts.map(p=>p.x.toFixed(1)+','+p.y.toFixed(1)).join(' ');
   v.querySelector('.crop-shade').setAttribute('d','M0 0H'+box.w+'V'+box.h+'H0Z M'+pts.map(p=>p.x.toFixed(1)+' '+p.y.toFixed(1)).join(' L')+'Z');
   v.querySelector('.crop-line').setAttribute('points',ring);
   v.querySelectorAll('.crop-dot').forEach((g,k)=>g.setAttribute('transform','translate('+pts[k].x.toFixed(1)+' '+pts[k].y.toFixed(1)+')'));
   const ok=!P||P.convex(P.order(quad.map(q=>({...q}))));
   v.classList.toggle('is-bad',!ok);
  };
  const showLoupe=k=>{
   const s=toView(quad[k],t),x=s.x*box.w,y=s.y*box.h,L=120,zoom=2.4,src=L/zoom;
   const sx=s.x*pic.width,sy=s.y*pic.height,scale=pic.width/box.w;
   const ctx=loupe.getContext('2d');ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,240,240);
   ctx.fillStyle='#111';ctx.fillRect(0,0,240,240);
   ctx.drawImage(pic,sx-src*scale/2,sy-src*scale/2,src*scale,src*scale,0,0,240,240);
   ctx.strokeStyle='#e7c45a';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(120,96);ctx.lineTo(120,144);ctx.moveTo(96,120);ctx.lineTo(144,120);ctx.stroke();
   loupe.hidden=false;
   const left=x>box.w/2?x-L-30:x+30,top=y<L+40?y+30:y-L-30;
   loupe.style.left=Math.max(4,Math.min(box.w-L-4,left))+'px';loupe.style.top=Math.max(4,Math.min(box.h-L-4,top))+'px';
  };
  const moveTo=(k,clientX,clientY)=>{
   const r=svg.getBoundingClientRect();
   const view={x:Math.min(1,Math.max(0,(clientX-r.left)/r.width)),y:Math.min(1,Math.max(0,(clientY-r.top)/r.height))};
   quad[k]=fromView(view,t);paint();showLoupe(k);say.textContent='';
  };
  svg.addEventListener('pointerdown',e=>{
   const g=e.target.closest('.crop-dot');if(!g)return;
   e.preventDefault();active=Number(g.dataset.k);svg.setPointerCapture?.(e.pointerId);g.classList.add('is-active');showLoupe(active);
  });
  svg.addEventListener('pointermove',e=>{if(active>=0){e.preventDefault();moveTo(active,e.clientX,e.clientY);}});
  const up=()=>{if(active<0)return;v.querySelector('.crop-dot.is-active')?.classList.remove('is-active');active=-1;loupe.hidden=true;};
  svg.addEventListener('pointerup',up);svg.addEventListener('pointercancel',up);
  svg.addEventListener('keydown',e=>{
   const g=e.target.closest('.crop-dot');if(!g)return;
   const step=e.shiftKey?0.02:0.005,d={ArrowLeft:[-step,0],ArrowRight:[step,0],ArrowUp:[0,-step],ArrowDown:[0,step]}[e.key];
   if(!d)return;e.preventDefault();
   const k=Number(g.dataset.k),s=toView(quad[k],t);
   quad[k]=fromView({x:Math.min(1,Math.max(0,s.x+d[0])),y:Math.min(1,Math.max(0,s.y+d[1]))},t);paint();
  });
  const closeCrop=()=>{window.removeEventListener('resize',layout);v.remove();cropView=null;pageEl(p)?.querySelector('.scan-crop')?.focus();};
  v.addEventListener('click',e=>{
   const b=e.target.closest('[data-crop]');if(!b)return;
   const what=b.dataset.crop;
   if(what==='cancel'){closeCrop();return;}
   if(what==='whole'){quad=FULL();paint();say.textContent='The whole photo will be used.';return;}
   if(what==='auto'){
    const q=P&&P.detect(work,{loose:true});
    if(q){quad=q.map(x=>({...x}));paint();say.textContent='Found the paper. Drag a dot if a corner is off.';}
    else say.textContent='Could not find the paper’s edges here. Drag the 4 dots to the corners yourself.';
    return;
   }
   if(what==='ok'){
    const q=P?P.order(quad.map(x=>({...x}))):quad;
    const area=Math.abs((q[0].x*q[1].y-q[1].x*q[0].y)+(q[1].x*q[2].y-q[2].x*q[1].y)+(q[2].x*q[3].y-q[3].x*q[2].y)+(q[3].x*q[0].y-q[0].x*q[3].y))/2;
    if(P&&(!P.convex(q)||area<0.03)){say.textContent='The dots cross each other or are too close. Put one dot on each corner of the paper.';return;}
    p.quad=isFull(q)?null:q;p.auto=false;p.checked=true;
    closeCrop();schedule(p);
   }
  });
  window.addEventListener('resize',layout);
  requestAnimationFrame(layout);
  v.querySelector('.crop-dot')?.focus();
 }

 const close=()=>{stopCam();cropView?.remove();cropView=null;
  for(const p of pages){URL.revokeObjectURL(p.url);if(p.thumb)URL.revokeObjectURL(p.thumb);if(p.work)p.work.width=p.work.height=0;}
  back.remove();
  if(!document.querySelector('.scan-backdrop'))document.body.classList.remove('scan-open');
  document.removeEventListener('keydown',onKey);};
 const onKey=e=>{
  if(e.key!=='Escape'||busy)return;
  if(cropView){cropView.querySelector('[data-crop="cancel"]').click();return;}
  if(cam){stopCam();draw();}else close();
 };
 document.addEventListener('keydown',onKey);
 back.addEventListener('change',e=>{
  const what=e.target.dataset.scan;
  if(what==='camera'||what==='pick'){addFiles(e.target.files||[]);e.target.value='';}
  if(what==='look'&&e.target.checked){look=lookOf(e.target.value);hint();pages.forEach(schedule);}
 });
 back.addEventListener('click',async e=>{
  if(e.target.closest('.crop-view'))return;
  const c=e.target.closest('[data-cam]');
  if(c){
   if(c.dataset.cam==='shot')await shoot();
   else{stopCam();draw();$('[data-scan="done"]').focus();}
   return;
  }
  const b=e.target.closest('[data-scan]');if(!b||busy)return;
  const what=b.dataset.scan,i=Number(b.dataset.i);
  if(what==='close'){close();return;}
  if(what==='live'){message('');await openCam();return;}
  if(what==='crop'){await openCrop(i);return;}
  if(what==='turn'){pages[i].turn=(pages[i].turn+90)%360;schedule(pages[i]);return;}
  if(what==='left'&&i>0){[pages[i-1],pages[i]]=[pages[i],pages[i-1]];draw();return;}
  if(what==='right'&&i<pages.length-1){[pages[i+1],pages[i]]=[pages[i],pages[i+1]];draw();return;}
  if(what==='drop'){const [p]=pages.splice(i,1);URL.revokeObjectURL(p.url);if(p.thumb)URL.revokeObjectURL(p.thumb);draw();return;}
  if(what==='done'&&pages.length){
   busy=true;draw();b.textContent='Getting the pages ready…';message('');
   try{
    await queue; // every page has been checked for the paper's edges
    const {file,smaller}=await makeFittingPdf(pages,look,(n,total,phase)=>{
     b.textContent=(phase==='smaller'?'Over 30 MB, making it smaller… ':'Preparing page ')+(n?n+' of '+total:'')+(phase==='smaller'?'':'…');
    },{namePrefix});
    onDone?.(file,{pages:pages.length,smaller,look});close();
   }catch(err){busy=false;b.innerHTML=icon('check')+esc(doneText);draw();message(err?.message||String(err),true);}
  }
 });
 hint();
 if(files&&files.length)addFiles(files);else draw();
 $('[data-scan="close"]').focus();
}

window.ITRACK_SCAN=Object.freeze({open,makePdf,makeFittingPdf,buildPdf,LIMIT,LOOKS});
})();
