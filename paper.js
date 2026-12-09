/* SRII i-TRACK paper tools, used by the camera scan.
 * - detect(): finds the sheet of paper in a photo (its 4 corners), or says it is not sure.
 * - warp():   cuts the paper out and straightens it, as if scanned from straight above.
 * - enhance(): "color" makes the paper pure white (so a printer prints no grey background)
 *              but keeps blue ink, stamps and logos in color; "bw" makes a black and white copy.
 * Everything runs on the phone. Nothing is sent anywhere.
 * Corners are kept as fractions of the picture (0..1), in the order
 * top-left, top-right, bottom-right, bottom-left.
 */
(()=>{
'use strict';
const clamp=(v,a,b)=>v<a?a:v>b?b:v;

function pixelsOf(source,size){
 const sw=source.videoWidth||source.naturalWidth||source.width,sh=source.videoHeight||source.naturalHeight||source.height;
 if(!sw||!sh)return null;
 const s=Math.min(1,size/Math.max(sw,sh)),w=Math.max(8,Math.round(sw*s)),h=Math.max(8,Math.round(sh*s));
 const c=document.createElement('canvas');c.width=w;c.height=h;
 const ctx=c.getContext('2d',{willReadFrequently:true});ctx.imageSmoothingQuality='high';
 ctx.drawImage(source,0,0,w,h);
 return {w,h,px:ctx.getImageData(0,0,w,h).data};
}

/* ---------- binary mask helpers (1 = paper) ---------- */
function grow(mask,w,h,r,keep){ // keep=1: dilate (any 1 nearby), keep=0: erode (any 0 nearby)
 const tmp=new Uint8Array(w*h),out=new Uint8Array(w*h),pre=new Int32Array(Math.max(w,h)+1);
 const want=keep?1:0;
 for(let y=0;y<h;y++){
  pre[0]=0;for(let x=0;x<w;x++)pre[x+1]=pre[x]+(mask[y*w+x]===want?1:0);
  for(let x=0;x<w;x++){const a=Math.max(0,x-r),b=Math.min(w,x+r+1);const hit=pre[b]-pre[a]>0;tmp[y*w+x]=keep?(hit?1:0):(hit?0:1);}
 }
 for(let x=0;x<w;x++){
  pre[0]=0;for(let y=0;y<h;y++)pre[y+1]=pre[y]+(tmp[y*w+x]===want?1:0);
  for(let y=0;y<h;y++){const a=Math.max(0,y-r),b=Math.min(h,y+r+1);const hit=pre[b]-pre[a]>0;out[y*w+x]=keep?(hit?1:0):(hit?0:1);}
 }
 return out;
}

function otsu(hist,total){
 let sum=0;for(let i=0;i<256;i++)sum+=i*hist[i];
 let sumB=0,wB=0,best=-1,t=128;
 for(let i=0;i<256;i++){
  wB+=hist[i];if(!wB)continue;const wF=total-wB;if(!wF)break;
  sumB+=i*hist[i];const mB=sumB/wB,mF=(sum-sumB)/wF,between=wB*wF*(mB-mF)*(mB-mF);
  if(between>best){best=between;t=i;}
 }
 let a=0,na=0,b=0,nb=0;for(let i=0;i<256;i++){if(i<=t){a+=i*hist[i];na+=hist[i];}else{b+=i*hist[i];nb+=hist[i];}}
 return {t,gap:(nb?b/nb:0)-(na?a/na:0)};
}

/* ---------- geometry ---------- */
const cross=(o,a,b)=>(a.x-o.x)*(b.y-o.y)-(a.y-o.y)*(b.x-o.x);
const tri=(a,b,c)=>Math.abs(cross(a,b,c))/2;
function hull(points){
 const p=points.slice().sort((a,b)=>a.x-b.x||a.y-b.y);if(p.length<3)return p;
 const lower=[],upper=[];
 for(const q of p){while(lower.length>=2&&cross(lower[lower.length-2],lower[lower.length-1],q)<=0)lower.pop();lower.push(q);}
 for(let i=p.length-1;i>=0;i--){const q=p[i];while(upper.length>=2&&cross(upper[upper.length-2],upper[upper.length-1],q)<=0)upper.pop();upper.push(q);}
 upper.pop();lower.pop();return lower.concat(upper);
}
function polyArea(p){let s=0;for(let i=0;i<p.length;i++){const a=p[i],b=p[(i+1)%p.length];s+=a.x*b.y-b.x*a.y;}return Math.abs(s)/2;}
// Drop the least important points (smallest triangle with their neighbours) until few are left; corners stay.
function thin(p,max){
 p=p.slice();
 while(p.length>max){
  let k=0,least=Infinity;
  for(let i=0;i<p.length;i++){const v=tri(p[(i-1+p.length)%p.length],p[i],p[(i+1)%p.length]);if(v<least){least=v;k=i;}}
  p.splice(k,1);
 }
 return p;
}
// Biggest 4-corner shape that fits inside the convex outline.
function biggestQuad(p){
 const n=p.length;if(n<4)return null;
 let best=-1,q=null;
 for(let i=0;i<n;i++)for(let k=i+2;k<n;k++){
  if(i===0&&k===n-1)continue;
  let bj=-1,aj=-1;for(let j=i+1;j<k;j++){const v=tri(p[i],p[j],p[k]);if(v>aj){aj=v;bj=j;}}
  let bl=-1,al=-1;for(let l=k+1;l<n+i;l++){const m=l%n;const v=tri(p[k],p[m],p[i]);if(v>al){al=v;bl=m;}}
  if(bj<0||bl<0)continue;
  if(aj+al>best){best=aj+al;q=[p[i],p[bj],p[k],p[bl]];}
 }
 return q;
}
// Put 4 corners in the order top-left, top-right, bottom-right, bottom-left.
function order(q){
 if(!q||q.length!==4)return null;
 const cx=(q[0].x+q[1].x+q[2].x+q[3].x)/4,cy=(q[0].y+q[1].y+q[2].y+q[3].y)/4;
 const s=q.map(p=>({x:p.x,y:p.y})).sort((a,b)=>Math.atan2(a.y-cy,a.x-cx)-Math.atan2(b.y-cy,b.x-cx));
 let k=0;for(let i=1;i<4;i++)if(s[i].x+s[i].y<s[k].x+s[k].y)k=i;
 return [0,1,2,3].map(i=>s[(k+i)%4]);
}
function angleOk(q){
 for(let i=0;i<4;i++){
  const a=q[(i+3)%4],b=q[i],c=q[(i+1)%4];
  const v1x=a.x-b.x,v1y=a.y-b.y,v2x=c.x-b.x,v2y=c.y-b.y;
  const cos=(v1x*v2x+v1y*v2y)/(Math.hypot(v1x,v1y)*Math.hypot(v2x,v2y)||1);
  const deg=Math.acos(clamp(cos,-1,1))*180/Math.PI;
  if(deg<38||deg>142)return false;
 }
 return true;
}
function convex(q){
 let sign=0;
 for(let i=0;i<4;i++){const c=cross(q[i],q[(i+1)%4],q[(i+2)%4]);if(!c)continue;const s=c>0?1:-1;if(sign&&s!==sign)return false;sign=s;}
 return true;
}

/* ---------- finding the paper ---------- */
// Every side of the found shape that is not the border of the photo must be a clear edge:
// paper just inside, table just outside. A shadow across the page fades slowly instead.
function sharpEdges(q,soft,w,h){
 const cx=(q[0].x+q[1].x+q[2].x+q[3].x)/4,cy=(q[0].y+q[1].y+q[2].y+q[3].y)/4,off=Math.max(2,Math.round(Math.max(w,h)/100));
 const at=(x,y)=>soft[clamp(Math.round(y),0,h-1)*w+clamp(Math.round(x),0,w-1)];
 for(let i=0;i<4;i++){
  const a=q[i],b=q[(i+1)%4],near=v=>v<=1.5;
  const onBorder=(near(a.x)&&near(b.x))||(near(a.y)&&near(b.y))||(a.x>=w-1.5&&b.x>=w-1.5)||(a.y>=h-1.5&&b.y>=h-1.5);
  if(onBorder)continue;
  let nx=b.y-a.y,ny=a.x-b.x;const len=Math.hypot(nx,ny)||1;nx/=len;ny/=len;
  const mx=(a.x+b.x)/2,my=(a.y+b.y)/2;if((cx-mx)*nx+(cy-my)*ny<0){nx=-nx;ny=-ny;} // point inward
  const diffs=[];
  for(let k=1;k<20;k++){
   const t=k/20,x=a.x+(b.x-a.x)*t,y=a.y+(b.y-a.y)*t;
   const ix=x+nx*off,iy=y+ny*off,ox=x-nx*off,oy=y-ny*off;
   if(ox<0||oy<0||ox>w-1||oy>h-1)continue; // the outside point is off the photo
   diffs.push(at(ix,iy)-at(ox,oy));
  }
  if(diffs.length<5)continue;
  diffs.sort((u,v)=>u-v);
  if(diffs[Math.floor(diffs.length/2)]<22)return false;
 }
 return true;
}
// source: a canvas, image, ImageBitmap or playing video. Returns [tl,tr,br,bl] (0..1) or null when unsure.
function detect(source,{size=300}={}){
 const pic=pixelsOf(source,size);if(!pic)return null;
 const {w,h,px}=pic,n=w*h;
 // "Paper-like": bright and without much color.
 const score=new Uint8Array(n);
 for(let i=0,j=0;j<n;i+=4,j++){
  const r=px[i],g=px[i+1],b=px[i+2],mx=Math.max(r,g,b),mn=Math.min(r,g,b);
  score[j]=clamp((r*299+g*587+b*114)/1000-1.1*(mx-mn),0,255)|0;
 }
 // soften (3x3 average) so text and paper grain do not matter
 const soft=new Uint8Array(n),hist=new Uint32Array(256);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  let s=0,c=0;
  for(let dy=-1;dy<=1;dy++){const yy=y+dy;if(yy<0||yy>=h)continue;for(let dx=-1;dx<=1;dx++){const xx=x+dx;if(xx<0||xx>=w)continue;s+=score[yy*w+xx];c++;}}
  const v=(s/c)|0;soft[y*w+x]=v;hist[v]++;
 }
 const {t,gap}=otsu(hist,n);
 if(gap<34)return null; // paper and table look alike: do not guess
 let mask=new Uint8Array(n);for(let j=0;j<n;j++)mask[j]=soft[j]>t?1:0;
 const r=Math.max(1,Math.round(Math.max(w,h)/150));
 mask=grow(grow(mask,w,h,r*2,1),w,h,r*2,0); // fill gaps left by writing
 mask=grow(grow(mask,w,h,r,0),w,h,r,1);     // cut thin bright bits joined to the paper
 // biggest bright patch (a patch over the middle of the picture counts more)
 const label=new Int32Array(n),stack=new Int32Array(n);let best=null,next=0;
 for(let start=0;start<n;start++){
  if(!mask[start]||label[start])continue;
  next++;let top=0,area=0,mid=false;stack[top++]=start;label[start]=next;
  while(top){
   const j=stack[--top],x=j%w,y=(j/w)|0;area++;
   if(Math.abs(x-w/2)<w*0.12&&Math.abs(y-h/2)<h*0.12)mid=true;
   if(x>0&&mask[j-1]&&!label[j-1]){label[j-1]=next;stack[top++]=j-1;}
   if(x<w-1&&mask[j+1]&&!label[j+1]){label[j+1]=next;stack[top++]=j+1;}
   if(y>0&&mask[j-w]&&!label[j-w]){label[j-w]=next;stack[top++]=j-w;}
   if(y<h-1&&mask[j+w]&&!label[j+w]){label[j+w]=next;stack[top++]=j+w;}
  }
  const value=area*(mid?1.6:1);
  if(!best||value>best.value)best={id:next,area,value};
 }
 if(!best)return null;
 const share=best.area/n;
 if(share<0.12||share>0.965)return null; // too small to be the page, or the page already fills the photo
 const edge=[];
 for(let y=0;y<h;y++){
  let a=-1,b=-1;for(let x=0;x<w;x++)if(label[y*w+x]===best.id){if(a<0)a=x;b=x;}
  if(a>=0){edge.push({x:a,y},{x:b+1,y},{x:a,y:y+1},{x:b+1,y:y+1});}
 }
 const outline=hull(edge);if(outline.length<4)return null;
 const quad=order(biggestQuad(thin(outline,48)));if(!quad)return null;
 const qa=polyArea(quad),ha=polyArea(outline);
 if(qa/ha<0.9||qa/n<0.1||!convex(quad)||!angleOk(quad))return null; // not shaped like a sheet of paper
 if(!sharpEdges(quad,soft,w,h))return null; // a soft shadow is not the edge of the paper
 // a hair inside the edge, so no thin strip of table shows on the copy
 const cx=(quad[0].x+quad[1].x+quad[2].x+quad[3].x)/4,cy=(quad[0].y+quad[1].y+quad[2].y+quad[3].y)/4;
 return quad.map(p=>({x:clamp((p.x+(cx-p.x)*0.014)/w,0,1),y:clamp((p.y+(cy-p.y)*0.014)/h,0,1)}));
}

/* ---------- straightening ---------- */
// Maps the unit square onto the 4 corners (Heckbert's square-to-quad).
function squareToQuad(q){
 const [p0,p1,p2,p3]=q;
 const dx1=p1.x-p2.x,dx2=p3.x-p2.x,dx3=p0.x-p1.x+p2.x-p3.x;
 const dy1=p1.y-p2.y,dy2=p3.y-p2.y,dy3=p0.y-p1.y+p2.y-p3.y;
 if(Math.abs(dx3)<1e-9&&Math.abs(dy3)<1e-9)
  return {a:p1.x-p0.x,b:p3.x-p0.x,c:p0.x,d:p1.y-p0.y,e:p3.y-p0.y,f:p0.y,g:0,h:0};
 const det=dx1*dy2-dx2*dy1||1e-9,g=(dx3*dy2-dx2*dy3)/det,h=(dx1*dy3-dx3*dy1)/det;
 return {a:p1.x-p0.x+g*p1.x,b:p3.x-p0.x+h*p3.x,c:p0.x,d:p1.y-p0.y+g*p1.y,e:p3.y-p0.y+h*p3.y,f:p0.y,g,h};
}
const PAPER=[1.4142,1.2941,1.5294,1.6471]; // A4, short (8.5x11), long (8.5x13), legal (8.5x14)
// Size of the straightened page, in pixels of the given picture size.
function outSize(q,sw,sh){
 const P=q.map(p=>({x:p.x*sw,y:p.y*sh})),d=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
 let W=Math.max(d(P[0],P[1]),d(P[3],P[2])),H=Math.max(d(P[0],P[3]),d(P[1],P[2]));
 const tall=H>=W,long=Math.max(W,H),short=Math.min(W,H),ratio=long/(short||1);
 let snap=null;for(const s of PAPER)if(Math.abs(ratio-s)/s<0.06&&(!snap||Math.abs(ratio-s)<Math.abs(ratio-snap)))snap=s;
 if(snap){const s2=long/snap;if(tall)W=s2;else H=s2;}
 return {W,H};
}
// Cut out and straighten. src: canvas (any size); q: corners 0..1; maxSide: long side of the result.
function warp(src,q,maxSide){
 const sw=src.width,sh=src.height;
 const sctx=src.getContext('2d',{willReadFrequently:true}),sp=sctx.getImageData(0,0,sw,sh).data;
 let {W,H}=outSize(q,sw,sh);
 const s=Math.min(1,maxSide/Math.max(W,H));W=Math.max(2,Math.round(W*s));H=Math.max(2,Math.round(H*s));
 const m=squareToQuad(q.map(p=>({x:p.x*sw-0.5,y:p.y*sh-0.5})));
 const out=document.createElement('canvas');out.width=W;out.height=H;
 const octx=out.getContext('2d'),img=octx.createImageData(W,H),op=img.data;
 for(let y=0;y<H;y++){
  const v=(y+0.5)/H;
  for(let x=0;x<W;x++){
   const u=(x+0.5)/W,z=m.g*u+m.h*v+1;
   let fx=(m.a*u+m.b*v+m.c)/z,fy=(m.d*u+m.e*v+m.f)/z;
   fx=clamp(fx,0,sw-1.001);fy=clamp(fy,0,sh-1.001);
   const x0=fx|0,y0=fy|0,tx=fx-x0,ty=fy-y0,i00=(y0*sw+x0)*4,i10=i00+4,i01=i00+sw*4,i11=i01+4,o=(y*W+x)*4;
   for(let c=0;c<3;c++){
    const top=sp[i00+c]+(sp[i10+c]-sp[i00+c])*tx,bot=sp[i01+c]+(sp[i11+c]-sp[i01+c])*tx;
    op[o+c]=top+(bot-top)*ty;
   }
   op[o+3]=255;
  }
 }
 octx.putImageData(img,0,0);
 return out;
}

/* ---------- clean up ---------- */
// The paper's own brightness, area by area (so shadows and yellow light do not stay on the copy).
function paperLight(px,w,h){
 const long=Math.max(w,h),cells=Math.max(16,Math.min(200,Math.round(long/2)));
 const bs=long/cells,gw=Math.max(1,Math.ceil(w/bs)),gh=Math.max(1,Math.ceil(h/bs)),g=gw*gh;
 const sum=[new Float32Array(g),new Float32Array(g),new Float32Array(g)],cnt=new Float32Array(g);
 for(let y=0;y<h;y++){const gy=Math.min(gh-1,(y/bs)|0);for(let x=0;x<w;x++){
  const k=gy*gw+Math.min(gw-1,(x/bs)|0),i=(y*w+x)*4;sum[0][k]+=px[i];sum[1][k]+=px[i+1];sum[2][k]+=px[i+2];cnt[k]++;}}
 const R=Math.max(2,Math.round(Math.max(gw,gh)/36)); // about 1/18 of the page: wider than letters
 const ch=sum.map(a=>{for(let k=0;k<g;k++)a[k]/=cnt[k]||1;return a;});
 const maxPass=(a)=>{ // brightest nearby, rows then columns
  const t=new Float32Array(g),o=new Float32Array(g);
  for(let y=0;y<gh;y++)for(let x=0;x<gw;x++){let m=0;for(let d=-R;d<=R;d++){const xx=x+d;if(xx>=0&&xx<gw){const v=a[y*gw+xx];if(v>m)m=v;}}t[y*gw+x]=m;}
  for(let x=0;x<gw;x++)for(let y=0;y<gh;y++){let m=0;for(let d=-R;d<=R;d++){const yy=y+d;if(yy>=0&&yy<gh){const v=t[yy*gw+x];if(v>m)m=v;}}o[y*gw+x]=m;}
  return o;
 };
 const blur=(a)=>{ // two box passes
  let cur=a;
  for(let pass=0;pass<2;pass++){
   const t=new Float32Array(g),o=new Float32Array(g);
   for(let y=0;y<gh;y++)for(let x=0;x<gw;x++){let s=0,c=0;for(let d=-R;d<=R;d++){const xx=x+d;if(xx>=0&&xx<gw){s+=cur[y*gw+xx];c++;}}t[y*gw+x]=s/c;}
   for(let x=0;x<gw;x++)for(let y=0;y<gh;y++){let s=0,c=0;for(let d=-R;d<=R;d++){const yy=y+d;if(yy>=0&&yy<gh){s+=t[yy*gw+x];c++;}}o[y*gw+x]=s/c;}
   cur=o;
  }
  return cur;
 };
 const bg=ch.map(a=>blur(maxPass(a)));
 // A big dark logo or photo is not the paper: never let the paper estimate fall far below the page's usual white.
 const lum=new Float32Array(g);for(let k=0;k<g;k++)lum[k]=bg[0][k]*0.299+bg[1][k]*0.587+bg[2][k]*0.114;
 const sorted=Array.from(lum).sort((a,b)=>a-b),white=sorted[Math.floor(g*0.9)]||255;
 const k90=lum.indexOf(white),ref=[bg[0][k90],bg[1][k90],bg[2][k90]];
 for(let c=0;c<3;c++)for(let k=0;k<g;k++)bg[c][k]=Math.max(bg[c][k],ref[c]*0.7,24);
 return {bg,gw,gh,bs};
}

// look: "color" (white paper, colors kept) or "bw" (black and white). Works in place on a 2D context.
function enhance(ctx,w,h,look){
 if(look!=='color'&&look!=='bw')return;
 const image=ctx.getImageData(0,0,w,h),px=image.data;
 const {bg,gw,gh,bs}=paperLight(px,w,h);
 const at=(a,x,y)=>{ // smooth (bilinear) read of the paper map
  const gx=clamp(x/bs-0.5,0,gw-1),gy=clamp(y/bs-0.5,0,gh-1),x0=gx|0,y0=gy|0,x1=Math.min(gw-1,x0+1),y1=Math.min(gh-1,y0+1),tx=gx-x0,ty=gy-y0;
  const t=a[y0*gw+x0]+(a[y0*gw+x1]-a[y0*gw+x0])*tx,b=a[y1*gw+x0]+(a[y1*gw+x1]-a[y1*gw+x0])*tx;return t+(b-t)*ty;
 };
 const BLACK=0.1,WHITE=0.86;
 const curve=new Float32Array(1025); // level + a little deeper ink
 for(let i=0;i<=1024;i++){const t=clamp((i/1024-BLACK)/(WHITE-BLACK),0,1);curve[i]=Math.pow(t,1.25);}
 const lv=t=>curve[Math.round(clamp(t,0,1)*1024)];
 for(let y=0;y<h;y++){
  // the paper map changes slowly: read it once every 4 pixels along the row
  let br=0,bgc=0,bb=0;
  for(let x=0;x<w;x++){
   if((x&3)===0){br=at(bg[0],x,y);bgc=at(bg[1],x,y);bb=at(bg[2],x,y);}
   const i=(y*w+x)*4,r=px[i]/br,g=px[i+1]/bgc,b=px[i+2]/bb;
   const lum=r*0.299+g*0.587+b*0.114;
   if(look==='bw'){
    const t=clamp((lum-0.42)/(0.84-0.42),0,1),v=Math.round(255*Math.pow(t,1.45));
    px[i]=px[i+1]=px[i+2]=v;continue;
   }
   let R=lv(r),G=lv(g),B=lv(b);
   const grey=R*0.299+G*0.587+B*0.114;          // stronger colors for ink and stamps
   R=grey+(R-grey)*1.35;G=grey+(G-grey)*1.35;B=grey+(B-grey)*1.35;
   if(lum>=WHITE||(R>0.93&&G>0.93&&B>0.93)){R=G=B=1;} // paper and faint specks: pure white
   px[i]=clamp(R*255,0,255);px[i+1]=clamp(G*255,0,255);px[i+2]=clamp(B*255,0,255);
  }
 }
 ctx.putImageData(image,0,0);
}

window.ITRACK_PAPER=Object.freeze({detect,warp,enhance,order,convex,outSize});
})();
