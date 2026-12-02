/* A4 PowerPoint export: one print-layout page per slide, rendered locally. */
(()=>{
'use strict';
const MM_PER_INCH=25.4;
const W=210/MM_PER_INCH,H=297/MM_PER_INCH;
const libraries=[
 ['html2canvas','https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js'],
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
 '.ppt-page .signature{bottom:31mm!important;width:70%!important;left:50%!important;right:auto!important;transform:translateX(-50%)!important}';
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
  // Use a smaller canvas on mobile to avoid device canvas memory limits.
  const scale=/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)||(navigator.maxTouchPoints>1&&/Mac/i.test(navigator.platform))?1.75:3;
  for(let i=0;i<pages.length;i++){
   onProgress('Preparing page '+(i+1)+' of '+pages.length+'…');
   const canvas=await window.html2canvas(pages[i],{scale,backgroundColor:'#ffffff',logging:false,useCORS:true,allowTaint:false,windowWidth:Math.ceil(210*96/MM_PER_INCH),windowHeight:Math.ceil(297*96/MM_PER_INCH)});
   try{
    if(!canvas.width||!canvas.height)throw Error('Could not render page '+(i+1)+'.');
    const data=canvas.toDataURL('image/png');
    if(data==='data:,')throw Error('Could not render page '+(i+1)+'.');
    const slide=ppt.addSlide();
    slide.addImage({data,x:0,y:0,w:W,h:H,altText:'Official letter, page '+(i+1)});
   }finally{canvas.width=0;canvas.height=0;}
  }
  onProgress('Preparing PowerPoint download…');
  const safe=String(fileName||'SRII-iTRACK-Official-Letters').replace(/[<>:"/\\|?*\x00-\x1f]/g,'-').slice(0,120);
  await ppt.writeFile({fileName:safe+'.pptx',compression:true});
 }finally{frame.remove();}
}
window.ITRACK_LETTER_PPTX={download};
})();
