/* Editable A4 PowerPoint export. Native rich text plus original artwork. */
(()=>{
'use strict';
const MM_PER_INCH=25.4;
const W=210/MM_PER_INCH,H=297/MM_PER_INCH;
const libraries=[
 ['PptxGenJS','https://cdn.jsdelivr.net/gh/gitbrent/pptxgenjs@3.12.0/dist/pptxgen.bundle.js']
];
const pending=new Map();
function loadLibrary([key,url]){
 if(typeof window[key]==='function')return Promise.resolve();
 if(pending.has(key))return pending.get(key);
 const promise=new Promise((resolve,reject)=>{
  const script=document.createElement('script');script.src=url;script.async=true;
  const finish=error=>{clearTimeout(timer);script.onload=script.onerror=null;
   if(error){script.remove();reject(error);}else resolve();};
  const timer=setTimeout(()=>finish(Error('PowerPoint tools timed out. Check your internet connection and try again.')),20000);
  script.onload=()=>finish(typeof window[key]==='function'?null:Error('PowerPoint tool could not be initialized.'));
  script.onerror=()=>finish(Error('PowerPoint tools could not load. Check your internet connection and try again.'));
  document.head.append(script);
 }).catch(err=>{pending.delete(key);throw err;});
 pending.set(key,promise);return promise;
}
function timeout(promise,ms,message){
 let timer;
 return Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error(message)),ms);})]).finally(()=>clearTimeout(timer));
}
const pageCSS='html,body{margin:0!important;padding:0!important;background:#fff!important;width:210mm!important}'+
 '.ppt-page{box-sizing:border-box;width:210mm;height:297mm;padding:12mm 16mm;background:white;overflow:hidden;margin:0;position:relative}'+
 '.ppt-page>.sheet{box-sizing:border-box;width:178mm!important;height:273mm!important;padding:0!important;margin:0!important;box-shadow:none!important;background:white!important;overflow:hidden}'+
 '.ppt-page .footer{left:0!important;right:0!important;bottom:0!important}'+
 '.ppt-page .signature{bottom:31mm!important;width:70%!important;left:50%!important;right:auto!important;transform:translateX(-50%)!important}'+
 '.ppt-page .qr-mark{bottom:27mm!important}.ppt-page .qr-mark.qr-right{right:0!important}.ppt-page .qr-mark.qr-left{left:0!important}';

// The print document is laid out by the browser before export. Use its actual
// element bounds (CSS px at 96dpi), not independently maintained coordinates.
const pxToIn=n=>n/96,pxToPt=n=>n*72/96;
const px=s=>parseFloat(s)||0;
function rgb(value){
 const match=String(value).match(/[\d.]+/g);
 return match&&match.length>=3?match.slice(0,3).map(v=>Math.max(0,Math.min(255,Math.round(Number(v)))).toString(16).padStart(2,'0')).join('').toUpperCase():'161616';
}
function textStyle(el,win){
 const s=win.getComputedStyle(el);
 let underline=false;
 for(let a=el;a&&a.nodeType===1;a=a.parentElement){
  if(win.getComputedStyle(a).textDecorationLine.includes('underline')){underline=true;break;}
  if(a.classList.contains('sheet'))break;
 }
 return {fontFace:s.fontFamily.split(',')[0].replace(/["']/g,'').trim()||'Arial',
  fontSize:pxToPt(px(s.fontSize)),color:rgb(s.color),
  bold:s.fontWeight==='bold'||Number(s.fontWeight)>=600,italic:s.fontStyle==='italic',
  underline:underline?{style:'sng'}:false};
}
function richText(el,win,skip){
 const runs=[];
 const push=(text,options)=>{
  if(!text)return;
  const last=runs[runs.length-1];
  if(last&&JSON.stringify(last.options)===JSON.stringify(options))last.text+=text;
  else runs.push({text,options});
 };
 function visit(node){
  if(node===skip)return;
  if(node.nodeType===3){
   push(node.nodeValue.replace(/[\t\r\n ]+/g,' '),textStyle(node.parentElement,win));return;
  }
  if(node.nodeType!==1)return;
  if(node.tagName==='BR'){push('\n',textStyle(node.parentElement,win));return;}
  // Tracking number is inline and has a left margin in the existing template.
  if(node.classList.contains('item-id')&&node.textContent.trim())push('\u00a0\u00a0\u00a0',textStyle(node,win));
  [...node.childNodes].forEach(visit);
 }
 visit(el);
 const first=runs[0],last=runs[runs.length-1];
 if(first)first.text=first.text.replace(/^ +/,'');
 if(last)last.text=last.text.replace(/ +$/,'');
 return runs.filter(r=>r.text.length);
}
function boxFor(el,page,win,stopAt){
 const r=el.getBoundingClientRect(),p=page.getBoundingClientRect(),s=win.getComputedStyle(el);
 const left=r.left+px(s.paddingLeft),top=r.top+px(s.paddingTop);
 const bottom=stopAt?stopAt.getBoundingClientRect().top:r.bottom-px(s.paddingBottom);
 return {x:pxToIn(left-p.left),y:pxToIn(top-p.top),
  w:pxToIn(r.right-px(s.paddingRight)-left),
  h:pxToIn(Math.max(bottom-top,px(s.lineHeight)||px(s.fontSize))+2)};
}
function addTextBox(slide,el,page,win,skip){
 const runs=richText(el,win,skip);
 if(!runs.length||!runs.some(r=>r.text.trim()))return;
 const s=win.getComputedStyle(el),bounds=boxFor(el,page,win,skip);
 if(bounds.w<=0||bounds.h<=0)return;
 // First-line indent is simulated with em spaces so the entire paragraph
 // remains a single editable PowerPoint text box and can still wrap naturally.
 const indent=px(s.textIndent);
 if(indent>0){
  const count=Math.max(1,Math.round(indent/px(s.fontSize)*2));
  runs.unshift({text:'\u2002'.repeat(count),options:textStyle(el,win)});
 }
 const align=['center','right','justify'].includes(s.textAlign)?s.textAlign:'left';
 const line=px(s.lineHeight);
 slide.addText(runs,{...bounds,...textStyle(el,win),margin:0,align,valign:'top',
  wrap:true,paraSpaceAfter:0,paraSpaceBefore:0,
  ...(line>0?{lineSpacing:pxToPt(line)}:{}),
  objectName:el.className||el.tagName});
}
function addArtwork(slide,img,page){
 const r=img.getBoundingClientRect(),p=page.getBoundingClientRect();
 if(!img.naturalWidth||!img.naturalHeight||!r.width||!r.height)throw Error('Missing official letter artwork.');
 // The source artwork is WebP. Embed lossless PNG for Office compatibility.
 // Preserve CSS object-fit:contain, including white space around the footer.
 const scale=Math.min(r.width/img.naturalWidth,r.height/img.naturalHeight);
 const w=img.naturalWidth*scale,h=img.naturalHeight*scale;
 const canvas=img.ownerDocument.createElement('canvas');
 canvas.width=img.naturalWidth;canvas.height=img.naturalHeight;
 try{
  const ctx=canvas.getContext('2d');if(!ctx)throw Error('Could not prepare letter artwork.');
  ctx.drawImage(img,0,0);
  slide.addImage({data:canvas.toDataURL('image/png'),x:pxToIn(r.left-p.left+(r.width-w)/2),
   y:pxToIn(r.top-p.top+(r.height-h)/2),w:pxToIn(w),h:pxToIn(h),
   altText:img.alt||'Official artwork'});
 }finally{canvas.width=0;canvas.height=0;}
}
function addPage(slide,page,win){
 const sheet=page.querySelector('.sheet');
 slide.background={color:'FFFFFF'};
 [...sheet.children].forEach(el=>{
  if(el.matches('.letterhead,.footer')){
   el.querySelectorAll('img').forEach(img=>addArtwork(slide,img,page));return;
  }
  // The small i-TRACK QR in the corner, with its two caption lines.
  if(el.matches('.qr-mark')){
   el.querySelectorAll('img').forEach(img=>addArtwork(slide,img,page));
   el.querySelectorAll('span').forEach(line=>addTextBox(slide,line,page,win));
   return;
  }
  if(el.matches('.signature')){
   [...el.children].forEach(child=>{
    if(child.matches('.sign-date'))[...child.children].forEach(line=>addTextBox(slide,line,page,win));
    else addTextBox(slide,child,page,win);
   });return;
  }
  if(el.matches('.item')){
   const sender=el.querySelector(':scope > .item-sender');
   addTextBox(slide,el,page,win,sender);
   if(sender)addTextBox(slide,sender,page,win);
   return;
  }
  if(el.matches('h1,h2,.doc-date,.intro,.category,.list-heading'))addTextBox(slide,el,page,win);
 });
}

async function download(html,fileName,onProgress=()=>{}){
 onProgress('Loading PowerPoint tools…');
 await Promise.all(libraries.map(loadLibrary));
 const frame=document.createElement('iframe');
 frame.setAttribute('aria-hidden','true');frame.tabIndex=-1;
 // Keep the print document laid out at full paper width, even on phones.
 frame.style.cssText='position:fixed;left:-10000px;top:0;width:210mm;height:297mm;border:0;pointer-events:none;';
 try{
  const loaded=new Promise((resolve,reject)=>{
   frame.addEventListener('load',resolve,{once:true});
   frame.addEventListener('error',()=>reject(Error('Could not open the letter layout.')),{once:true});
  });
  frame.srcdoc=html;document.body.append(frame);
  await timeout(loaded,15000,'The letter layout could not be loaded.');
  const doc=frame.contentDocument;
  const sheets=[...doc.querySelectorAll('section.sheet')];
  if(!sheets.length)throw Error('There are no letter pages to export.');
  const style=doc.createElement('style');style.textContent=pageCSS;doc.head.append(style);
  const pages=sheets.map(sheet=>{
   const page=doc.createElement('div');page.className='ppt-page';
   sheet.before(page);page.append(sheet);return page;
  });
  await timeout(Promise.all([...doc.images].map(async img=>{
   if(typeof img.decode==='function')await img.decode();
   else if(!img.complete)await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=reject;});
   if(!img.naturalWidth)throw Error('A letterhead or footer could not be loaded.');
  })).catch(()=>{throw Error('Could not load all official artwork. Please refresh and try again.');}),15000,'Official artwork took too long to load.');
  if(doc.fonts)await timeout(doc.fonts.ready,10000,'The letter fonts took too long to load.');
  const ppt=new window.PptxGenJS();
  ppt.defineLayout({name:'SRII_A4_PORTRAIT',width:W,height:H});
  ppt.layout='SRII_A4_PORTRAIT';ppt.title='SRII i-TRACK Official Letters';ppt.author='SRII i-TRACK';
  for(let i=0;i<pages.length;i++){
   onProgress('Preparing editable page '+(i+1)+' of '+pages.length+'…');
   addPage(ppt.addSlide(),pages[i],frame.contentWindow);
  }
  onProgress('Preparing PowerPoint download…');
  const safe=String(fileName||'SRII-iTRACK-Official-Letters').replace(/[<>:"/\\|?*\x00-\x1f]/g,'-').slice(0,120);
  await ppt.writeFile({fileName:safe+'.pptx',compression:true});
 }finally{frame.remove();}
}
window.ITRACK_LETTER_PPTX={download};
})();
