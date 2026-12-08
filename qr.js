/* SRII i-TRACK QR codes.
 * A printed paper carries a QR that holds only a link with its tracking or
 * transmittal number (…/?t=SRII-2026-01188). Nothing else is in the code, so
 * a lost paper tells a stranger nothing; i-TRACK still decides who may see it.
 * "Scan QR" reads the code with the camera inside the app. Phones with a
 * built-in reader (Android Chrome) use it; others (iPhone) load jsQR from
 * vendor/ the first time. A photo of the code, or typing the number, works
 * when the camera cannot open.
 */
(()=>{
'use strict';
const icon=n=>typeof window.ITRACK_ICON==='function'?window.ITRACK_ICON(n):'';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const JSQR_SRC='./vendor/jsqr-1.4.0.js';
const CODE_RE=/\b(SRII-[A-Z0-9]+(?:-[A-Z0-9]+){1,3})\b/i;
const canLive=()=>!!(navigator.mediaDevices&&navigator.mediaDevices.getUserMedia)&&window.isSecureContext!==false;

/** The link a QR holds: this app's address plus the number. */
function link(code){return location.origin+location.pathname.replace(/index\.html$/,'')+'?t='+encodeURIComponent(String(code||'').trim());}

/** What a scanned or typed text points to: {code} or, for older Division
 * transmittal QRs, {transmittalId}. Anything else gives null. */
function parse(raw){
 const text=String(raw??'').trim();
 if(!text)return null;
 if(/^https?:\/\//i.test(text)){
  try{
   const u=new URL(text);
   const t=(u.searchParams.get('t')||'').trim();
   if(t&&t.length<=60)return {code:t.toUpperCase()};
   const old=u.searchParams.get('transmittal');
   if(old&&/^[0-9a-f-]{36}$/i.test(old))return {transmittalId:old.toLowerCase()};
  }catch(_){/* not a link after all */}
  return null;
 }
 const m=text.match(CODE_RE);
 if(m)return {code:m[1].toUpperCase()};
 if(/^[A-Za-z0-9][A-Za-z0-9-]{3,40}$/.test(text))return {code:text.toUpperCase()};
 return null;
}

/** A QR picture (PNG data URL) made with the qrcodejs library the app already loads. */
function dataUrl(text,size=320){
 if(!window.QRCode||!text)return '';
 const box=document.createElement('div');
 box.style.cssText='position:absolute;left:-9999px;top:0;width:'+size+'px';
 document.body.append(box);
 try{
  new window.QRCode(box,{text:String(text),width:size,height:size,colorDark:'#000000',colorLight:'#ffffff',correctLevel:window.QRCode.CorrectLevel.M});
  const canvas=box.querySelector('canvas');
  if(canvas)return canvas.toDataURL('image/png');
  return box.querySelector('img')?.getAttribute('src')||'';
 }catch(_){return '';}
 finally{box.remove();}
}
/** The QR for a number, ready to put in printed HTML ('' when the library is missing). */
const forCode=(code,size)=>code?dataUrl(link(code),size):'';

/* ---- Reading codes ---- */
let jsqrLoading=null;
function loadJsQR(){
 if(typeof window.jsQR==='function')return Promise.resolve();
 if(!jsqrLoading)jsqrLoading=new Promise((resolve,reject)=>{
  const s=document.createElement('script');s.src=JSQR_SRC;s.async=true;
  s.onload=()=>typeof window.jsQR==='function'?resolve():reject(Error('QR reader missing'));
  s.onerror=()=>{jsqrLoading=null;s.remove();reject(Error('QR reader could not load'));};
  document.head.append(s);
 });
 return jsqrLoading;
}
let nativeReader;
async function native(){
 if(nativeReader!==undefined)return nativeReader;
 nativeReader=null;
 if('BarcodeDetector' in window){
  try{
   const formats=await window.BarcodeDetector.getSupportedFormats?.();
   if(!formats||formats.includes('qr_code'))nativeReader=new window.BarcodeDetector({formats:['qr_code']});
  }catch(_){nativeReader=null;}
 }
 return nativeReader;
}
const work=document.createElement('canvas');
/** Reads a QR from a video, picture or bitmap; '' when none is found. */
async function read(source,{maxSide=800,both=false}={}){
 const reader=await native();
 if(reader){
  try{const found=await reader.detect(source);if(found&&found[0])return found[0].rawValue||'';}
  catch(_){/* fall through to jsQR */}
  if(!both)return '';
 }
 await loadJsQR();
 const w=source.videoWidth||source.naturalWidth||source.width,h=source.videoHeight||source.naturalHeight||source.height;
 if(!w||!h)return '';
 const scale=Math.min(1,maxSide/Math.max(w,h)),cw=Math.round(w*scale),ch=Math.round(h*scale);
 work.width=cw;work.height=ch;
 const ctx=work.getContext('2d',{willReadFrequently:true});
 ctx.drawImage(source,0,0,cw,ch);
 const found=window.jsQR(ctx.getImageData(0,0,cw,ch).data,cw,ch,{inversionAttempts:both?'attemptBoth':'dontInvert'});
 return found?found.data||'':'';
}
async function readFile(file){
 let image;
 if('createImageBitmap' in window){try{image=await createImageBitmap(file);}catch(_){image=null;}}
 if(!image)image=await new Promise((resolve,reject)=>{
  const url=URL.createObjectURL(file),img=new Image();
  img.onload=()=>{resolve(img);setTimeout(()=>URL.revokeObjectURL(url),1000);};
  img.onerror=()=>{URL.revokeObjectURL(url);reject(Error('That picture could not be opened.'));};
  img.src=url;
 });
 // Try a normal size first, then larger for a small code far from the camera.
 return await read(image,{maxSide:1000,both:true})||await read(image,{maxSide:2000,both:true});
}

/** Opens the scanner. onCode(parsed, rawText) runs once with what was found;
 * the scanner closes itself first. */
function scan({onCode,hint}={}){
 if(document.querySelector('.qr-scan'))return;
 let stream=null,timer=0,done=false,busy=false,lastBad='';
 const prior=document.activeElement;
 const box=document.createElement('div');
 box.className='qr-scan';box.setAttribute('role','dialog');box.setAttribute('aria-modal','true');box.setAttribute('aria-label','Scan a QR code');
 box.innerHTML='<video playsinline muted autoplay></video>'+
  '<div class="qr-frame" aria-hidden="true"><span></span></div>'+
  '<div class="cam-top"><p class="cam-hint">'+esc(hint||'Point the camera at the QR code on the paper. It opens by itself.')+'</p>'+
  '<button type="button" class="cam-x" data-qr="close" aria-label="Close the scanner">'+icon('x')+'</button></div>'+
  '<div class="qr-bottom">'+
   '<p class="qr-status" aria-live="polite"></p>'+
   '<div class="qr-alt">'+
    '<label class="qr-alt-btn">'+icon('camera')+'<span>Use a photo of the QR</span><input type="file" accept="image/*" class="qr-file"></label>'+
    '<button type="button" class="qr-alt-btn" data-qr="type">'+icon('search')+'<span>Type the number</span></button>'+
   '</div>'+
   '<form class="qr-type" hidden><label for="qr-type-input">Tracking or transmittal number</label>'+
    '<div class="qr-type-row"><input id="qr-type-input" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="SRII-2026-01188" maxlength="60">'+
    '<button type="submit" class="qr-open">Open</button></div></form>'+
  '</div>';
 document.body.append(box);
 document.documentElement.classList.add('qr-scanning');
 document.getElementById('toast')?.classList.remove('show');
 const video=box.querySelector('video'),status=box.querySelector('.qr-status');
 const say=(text,bad)=>{status.textContent=text||'';status.classList.toggle('is-bad',!!bad);};
 const stop=()=>{clearTimeout(timer);timer=0;if(stream){stream.getTracks().forEach(t=>t.stop());stream=null;}};
 const close=()=>{
  if(!box.isConnected)return;
  done=true;stop();box.remove();document.removeEventListener('keydown',onKey,true);
  document.documentElement.classList.remove('qr-scanning');
  if(prior&&prior.isConnected&&typeof prior.focus==='function')prior.focus();
 };
 const finish=(text)=>{
  const parsed=parse(text);
  if(!parsed){
   if(text!==lastBad){lastBad=text;say('This QR is not from SRII i-TRACK. Scan the QR printed by i-TRACK, or type the number.',true);}
   return false;
  }
  if(done)return true;
  try{navigator.vibrate?.(60);}catch(_){}
  close();
  if(typeof onCode==='function')Promise.resolve().then(()=>onCode(parsed,text));
  return true;
 };
 const tick=async()=>{
  if(done||!stream)return;
  if(!busy&&video.readyState>=2&&video.videoWidth){
   busy=true;
   try{const text=await read(video);if(text&&finish(text))return;}
   catch(err){say('The QR reader could not load. Check the internet, or type the number.',true);}
   finally{busy=false;}
  }
  if(!done)timer=setTimeout(tick,220);
 };
 const noCamera=(why)=>{
  box.classList.add('no-camera');
  box.querySelector('.cam-hint').textContent='Open the document or transmittal printed with a QR.';
  say(why+' Use a photo of the QR, or type the number.',true);
 };
 const onKey=e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close();}};
 document.addEventListener('keydown',onKey,true);
 box.addEventListener('click',e=>{
  const b=e.target.closest('[data-qr]');if(!b)return;
  if(b.dataset.qr==='close')close();
  if(b.dataset.qr==='type'){
   const form=box.querySelector('.qr-type');form.hidden=false;
   box.querySelector('.qr-alt').hidden=true;box.classList.add('is-typing');
   form.querySelector('input').focus();
  }
 });
 box.querySelector('.qr-type').addEventListener('submit',e=>{
  e.preventDefault();
  const value=box.querySelector('#qr-type-input').value.trim();
  if(!value){say('Type the number printed under the QR.',true);return;}
  if(!finish(value))say('That does not look like an i-TRACK number. It looks like SRII-2026-01188.',true);
 });
 box.querySelector('.qr-file').addEventListener('change',async e=>{
  const file=e.target.files&&e.target.files[0];e.target.value='';
  if(!file)return;
  say('Reading the photo…');
  try{
   const text=await readFile(file);
   if(!text){say('No QR was found in that photo. Take it closer, flat and in good light.',true);return;}
   finish(text);
  }catch(err){say((err&&err.message)||'That picture could not be read.',true);}
 });
 box.querySelector('.cam-x').focus();
 if(!canLive()){noCamera('The camera cannot open here.');return {close};}
 say('Starting the camera…');
 navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:720}}})
  .then(async s=>{
   if(done){s.getTracks().forEach(t=>t.stop());return;}
   stream=s;video.srcObject=s;
   await video.play().catch(()=>{});
   say('');
   // Start loading jsQR now on phones without a built-in reader.
   if(!(await native()))loadJsQR().catch(()=>say('The QR reader could not load. Check the internet, or type the number.',true));
   tick();
  })
  .catch(err=>noCamera(err&&err.name==='NotAllowedError'?'Camera access was not allowed.':'The camera could not open.'));
 return {close};
}

/* ---- Showing and printing a code ---- */
function slipHtml({code,title,lines=[],qr}){
 const row='<div class="slip"><div class="slip-qr">'+(qr?'<img src="'+qr+'" alt="QR code for '+esc(code)+'">':'')+'</div>'+
  '<div class="slip-text"><div class="slip-brand">SRII i-TRACK · Document tracking</div>'+
  '<div class="slip-code">'+esc(code)+'</div>'+
  (title?'<div class="slip-title">'+esc(title)+'</div>':'')+
  lines.filter(Boolean).map(l=>'<div class="slip-line">'+esc(l)+'</div>').join('')+
  '<div class="slip-help">Scan with i-TRACK (Scan QR) to open, acknowledge or follow this document.</div></div></div>';
 return '<!doctype html><html><head><meta charset="utf-8"><title>QR slip '+esc(code)+'</title><style>'+
  '@page{size:A4;margin:12mm}*{box-sizing:border-box}body{margin:0;font:10pt Arial,Helvetica,sans-serif;color:#111}'+
  '.slip{display:flex;gap:5mm;align-items:center;width:120mm;min-height:52mm;padding:5mm;border:1px dashed #888;border-radius:2mm;break-inside:avoid}'+
  '.slip-qr{flex:none;width:40mm;height:40mm;padding:1.5mm;background:#fff}.slip-qr img{display:block;width:100%;height:100%;image-rendering:pixelated}'+
  '.slip-text{flex:1;min-width:0}.slip-brand{font-size:7.5pt;letter-spacing:.3px;color:#555;text-transform:uppercase}'+
  '.slip-code{font:700 14pt Arial,Helvetica,sans-serif;margin:1.5mm 0 1.5mm;letter-spacing:.3px}'+
  '.slip-title{font-weight:700;font-size:10pt;line-height:1.25;margin-bottom:1.5mm;overflow-wrap:anywhere}'+
  '.slip-line{font-size:8.5pt;color:#333;line-height:1.3}.slip-help{margin-top:2.5mm;font-size:7.5pt;color:#555;line-height:1.3}'+
  '.cut{margin:3mm 0 0;font-size:7pt;color:#888}'+
  '@media screen{body{background:#e5e5e5;padding:16px}.slip{background:#fff}}'+
  '</style></head><body>'+row+'<p class="cut">Cut along the dashed line and staple the slip to the paper.</p></body></html>';
}
async function printSlip(opts){
 const qr=forCode(opts.code,480);
 if(!qr)throw Error('The QR maker did not load. Check the internet and refresh i-TRACK.');
 const w=window.open('','_blank');
 if(!w)throw Error('Allow pop-ups to print the QR slip.');
 w.document.write(slipHtml({...opts,qr}));w.document.close();
 await Promise.all([...w.document.images].map(img=>img.complete?Promise.resolve():new Promise(done=>{img.onload=done;img.onerror=done;setTimeout(done,3000);})));
 w.focus();w.print();
}
/** A window with the big QR for one number: show it to the receiver, print a
 * slip to staple on the paper, or save the picture. */
function show({code,title,lines=[],note}={}){
 if(!code||document.querySelector('.qr-show'))return;
 const qr=forCode(code,480);
 const prior=document.activeElement;
 const back=document.createElement('div');
 back.className='qr-show';back.setAttribute('role','dialog');back.setAttribute('aria-modal','true');back.setAttribute('aria-labelledby','qr-show-title');
 back.innerHTML='<div class="qr-card">'+
  '<div class="qr-card-head"><h3 id="qr-show-title">QR code</h3><button type="button" class="cam-x qr-card-x" data-qs="close" aria-label="Close">'+icon('x')+'</button></div>'+
  (qr?'<div class="qr-card-code"><img src="'+qr+'" alt="QR code for '+esc(code)+'"></div>':'<p class="qr-card-missing">The QR maker did not load. Check the internet and refresh i-TRACK.</p>')+
  '<div class="qr-card-number">'+esc(code)+'</div>'+
  (title?'<div class="qr-card-title">'+esc(title)+'</div>':'')+
  '<p class="qr-card-note">'+esc(note||'The receiver scans this with Scan QR in i-TRACK to open the document and tap Acknowledge. Print the slip and staple it to the paper so anyone can scan it later.')+'</p>'+
  '<div class="qr-card-actions">'+
   '<button type="button" class="btn primary" data-qs="print"'+(qr?'':' disabled')+'>'+icon('file')+'Print QR slip</button>'+
   (qr?'<a class="btn alt" download="QR_'+esc(code)+'.png" href="'+qr+'">'+icon('download')+'Save picture</a>':'')+
  '</div></div>';
 document.body.append(back);
 const close=()=>{back.remove();document.removeEventListener('keydown',onKey,true);if(prior&&prior.isConnected&&prior.focus)prior.focus();};
 const onKey=e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close();}};
 document.addEventListener('keydown',onKey,true);
 back.addEventListener('click',async e=>{
  if(e.target===back){close();return;}
  const b=e.target.closest('[data-qs]');if(!b)return;
  if(b.dataset.qs==='close')close();
  if(b.dataset.qs==='print'){
   try{await printSlip({code,title,lines});}
   catch(err){
    const t=document.getElementById('toast');
    if(t){t.textContent=err.message;t.style.background='#b3261e';t.classList.add('show');setTimeout(()=>t.classList.remove('show'),5000);}
   }
  }
 });
 back.querySelector('.qr-card-x').focus();
}

window.ITRACK_QR=Object.freeze({link,parse,dataUrl,forCode,scan,show,printSlip,slipHtml,read,canLive});
})();
