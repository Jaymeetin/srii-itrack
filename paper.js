/* SRII i-TRACK paper tools, used by the camera scan.
 * - detect(): finds the sheet of paper in a photo (its 4 corners), or says it is not sure.
 * - warp():   cuts the paper out and straightens it, as if scanned from straight above.
 * - enhance(): "color" makes the paper pure white (so a printer prints no grey background)
 *              but keeps blue ink, stamps and logos in color; "bw" makes a black and white copy.
 * Everything runs on the phone. Nothing is sent anywhere.
 * Corners are kept as fractions of the picture (0..1), in the order
 * top-left, top-right, bottom-right, bottom-left.
 *
 * How the paper is found: a sheet of paper, a card or a receipt has 4 straight edges.
 * 1. The photo is made small and soft, so letters and table grain fade but edges stay.
 * 2. Every place where brightness or color changes is marked, with the direction of the change.
 * 3. The marks that line up in long straight lines are counted (a Hough transform).
 * 4. Every 4 lines that could close a sheet (two roughly facing pairs) are tried. A side counts only
 *    if, along most of its length, there really is an edge, the two sides of it look different and
 *    stay that way (a tile joint or a drawn line fails), and the edge runs right into its corners.
 *    Clear edges count more than size. Then, when a slightly weaker shape wraps right around the
 *    winner (a coloured band or a printed box inside the page), the outer one is taken: a page's
 *    edge is its outermost one.
 * 5. Each side is then measured again on the bigger picture and fitted exactly.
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

/* ---------- geometry ---------- */
const cross=(o,a,b)=>(a.x-o.x)*(b.y-o.y)-(a.y-o.y)*(b.x-o.x);
function polyArea(p){let s=0;for(let i=0;i<p.length;i++){const a=p[i],b=p[(i+1)%p.length];s+=a.x*b.y-b.x*a.y;}return Math.abs(s)/2;}
// Put 4 corners in the order top-left, top-right, bottom-right, bottom-left.
function order(q){
 if(!q||q.length!==4)return null;
 const cx=(q[0].x+q[1].x+q[2].x+q[3].x)/4,cy=(q[0].y+q[1].y+q[2].y+q[3].y)/4;
 const s=q.map(p=>({x:p.x,y:p.y})).sort((a,b)=>Math.atan2(a.y-cy,a.x-cx)-Math.atan2(b.y-cy,b.x-cx));
 let k=0;for(let i=1;i<4;i++)if(s[i].x+s[i].y<s[k].x+s[k].y)k=i;
 return [0,1,2,3].map(i=>s[(k+i)%4]);
}
function cornerAngles(q){
 const out=[];
 for(let i=0;i<4;i++){
  const a=q[(i+3)%4],b=q[i],c=q[(i+1)%4];
  const v1x=a.x-b.x,v1y=a.y-b.y,v2x=c.x-b.x,v2y=c.y-b.y;
  const cos=(v1x*v2x+v1y*v2y)/(Math.hypot(v1x,v1y)*Math.hypot(v2x,v2y)||1);
  out.push(Math.acos(clamp(cos,-1,1))*180/Math.PI);
 }
 return out;
}
function convex(q){
 let sign=0;
 for(let i=0;i<4;i++){const c=cross(q[i],q[(i+1)%4],q[(i+2)%4]);if(!c)continue;const s=c>0?1:-1;if(sign&&s!==sign)return false;sign=s;}
 return true;
}
// A line is kept as: c*x + s*y = r, with (c,s) the unit direction across it.
function meet(a,b){
 const det=a.c*b.s-a.s*b.c;if(Math.abs(det)<1e-6)return null;
 return {x:(a.r*b.s-a.s*b.r)/det,y:(a.c*b.r-a.r*b.c)/det};
}
function lineThrough(a,b){
 const len=Math.hypot(b.x-a.x,b.y-a.y)||1,c=-(b.y-a.y)/len,s=(b.x-a.x)/len;
 return {c,s,r:c*a.x+s*a.y};
}

/* ---------- 1. small, soft color layers ---------- */
function soften(src,w,h,sigma){
 const r=Math.max(1,Math.ceil(sigma*2.5)),k=new Float32Array(2*r+1);let sum=0;
 for(let i=-r;i<=r;i++){k[i+r]=Math.exp(-i*i/(2*sigma*sigma));sum+=k[i+r];}
 for(let i=0;i<k.length;i++)k[i]/=sum;
 const tmp=new Float32Array(w*h),out=new Float32Array(w*h);
 for(let y=0;y<h;y++){const row=y*w;for(let x=0;x<w;x++){let a=0;for(let i=-r;i<=r;i++){let xx=x+i;xx=xx<0?0:xx>=w?w-1:xx;a+=src[row+xx]*k[i+r];}tmp[row+x]=a;}}
 for(let y=0;y<h;y++){for(let x=0;x<w;x++){let a=0;for(let i=-r;i<=r;i++){let yy=y+i;yy=yy<0?0:yy>=h?h-1:yy;a+=tmp[yy*w+x]*k[i+r];}out[y*w+x]=a;}}
 return out;
}
// Brightness plus two color layers: a white page on a cream table, or a pink page on a white one, still shows an edge.
function layers(px,w,h,sigma){
 const n=w*h,L=new Float32Array(n),A=new Float32Array(n),B=new Float32Array(n);
 for(let i=0,j=0;j<n;i+=4,j++){const r=px[i],g=px[i+1],b=px[i+2];L[j]=0.299*r+0.587*g+0.114*b;A[j]=(r-g)*0.9;B[j]=((r+g)*0.5-b)*0.9;}
 return [soften(L,w,h,sigma),soften(A,w,h,sigma),soften(B,w,h,sigma)];
}

/* ---------- 2. edges, with their direction ---------- */
function edgesOf(ch,w,h,faint){
 const n=w*h,gx=new Float32Array(n),gy=new Float32Array(n),mag=new Float32Array(n);
 for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
  const j=y*w+x;let bx=0,by=0,bm=-1;
  for(let k=0;k<3;k++){
   const c=ch[k],a=c[j-w-1],b=c[j-w],d=c[j-w+1],e=c[j-1],f=c[j+1],g=c[j+w-1],hh=c[j+w],q=c[j+w+1];
   const sx=(d+2*f+q-a-2*e-g)/8,sy=(g+2*hh+q-a-2*b-d)/8,m=sx*sx+sy*sy;
   if(m>bm){bm=m;bx=sx;by=sy;}
  }
  gx[j]=bx;gy[j]=by;mag[j]=Math.sqrt(bm);
 }
 const sample=[];for(let j=0;j<n;j+=5)sample.push(mag[j]);sample.sort((a,b)=>a-b);
 const floor=sample[sample.length>>2],tau=faint?Math.max(0.3,Math.min(2*sample[sample.length>>1],6*floor+1,2.2*floor)):Math.max(1,Math.min(2.5*sample[sample.length>>1],6*floor+1)); // floor: how grainy plain areas are
 // thin: keep a pixel only where the change is strongest across the edge
 const edge=new Uint8Array(n);
 for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
  const j=y*w+x,m=mag[j];if(m<tau)continue;
  const o=Math.round(gy[j]/m)*w+Math.round(gx[j]/m);
  if(m>=mag[j+o]&&m>mag[j-o])edge[j]=1;
 }
 return {gx,gy,mag,edge,tau,floor};
}

/* ---------- 3. long straight lines ---------- */
// Each edge mark votes for the lines that could pass through it. The strongest line is taken, its own marks
// take their votes back (so a bold printed line does not drown a faint paper edge right next to it), and so on.
const NT=180,COS=new Float32Array(NT),SIN=new Float32Array(NT);
for(let i=0;i<NT;i++){COS[i]=Math.cos(i*Math.PI/NT);SIN[i]=Math.sin(i*Math.PI/NT);}
function linesOf(E,w,h,most){
 const D=Math.ceil(Math.hypot(w,h))+1,NR=2*D+2,acc=new Float32Array(NT*NR),{gx,gy,mag,edge}=E;
 let n=0;for(let j=0;j<w*h;j++)if(edge[j])n++;
 const ex=new Int16Array(n),ey=new Int16Array(n),ec=new Int16Array(n),ek=new Int8Array(n),ew=new Float32Array(n),gone=new Uint8Array(n);
 n=0;
 for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
  const j=y*w+x;if(!edge[j])continue;
  let a=Math.atan2(gy[j],gx[j]);if(a<0)a+=Math.PI;
  const m=mag[j];ex[n]=x;ey[n]=y;ec[n]=Math.round(a*NT/Math.PI)%NT;ew[n]=Math.sqrt(Math.min(m,40));
  ek[n]=m>12?2:m>5?4:6; // a faint edge knows its direction less exactly, so it votes over more directions
  n++;
 }
 const vote=(i,sign)=>{
  const x=ex[i],y=ey[i],c=ec[i],k=ek[i],wt=ew[i]*sign;
  for(let d=-k;d<=k;d++){
   const t=((c+d)%NT+NT)%NT,rf=x*COS[t]+y*SIN[t]+D,r0=Math.floor(rf),f=rf-r0,v=wt*(1-Math.abs(d)/(k+1)),row=t*NR;
   acc[row+r0]+=v*(1-f);acc[row+r0+1]+=v*f;
  }
 };
 for(let i=0;i<n;i++)vote(i,1);
 const minVotes=0.05*Math.min(w,h)*1.2,lines=[];
 for(let round=0;round<most*3&&lines.length<most;round++){
  let bi=-1,bv=minVotes;
  for(let i=0;i<acc.length;i++)if(acc[i]>bv){bv=acc[i];bi=i;}
  if(bi<0)break;
  const t=(bi/NR)|0,r0=bi-t*NR;
  const lo=acc[bi-1]||0,hi=acc[bi+1]||0,r=r0-D+(hi-lo)/(2*(bv+Math.max(lo,hi))||1); // a little finer than one pixel
  let took=0;
  for(let i=0;i<n;i++){
   if(gone[i])continue;
   let dc=Math.abs(ec[i]-t);if(dc>NT/2)dc=NT-dc;if(dc>ek[i])continue;
   if(Math.abs(ex[i]*COS[t]+ey[i]*SIN[t]-r)>1.6)continue;
   vote(i,-1);gone[i]=1;took++;
  }
  if(took<minVotes/4){acc[bi]=0;continue;} // only a smear of votes, not a real line
  lines.push({c:COS[t],s:SIN[t],r,th:t*Math.PI/NT,v:bv});
 }
 return lines;
}

/* ---------- 4. which lines close a sheet ---------- */
// Walk along a line once and remember, step by step: (a) is there an edge in the same direction here,
// (b) do the two sides look different a little way off (a thin drawn line or tile joint has the same
// color on both sides, a paper edge does not), and (c) is it plain just inside (the paper's margin) on
// each side. Running totals make any stretch of the line quick to check.
function walk(l,E,ch,w,h,kappa,calm){
 const {c,s,r}=l;let t0=-Infinity,t1=Infinity;
 const clip=(p0,dp,lo,hi)=>{
  if(Math.abs(dp)<1e-9){if(p0<lo||p0>hi){t0=1;t1=0;}return;}
  let a=(lo-p0)/dp,b=(hi-p0)/dp;if(a>b){const z=a;a=b;b=z;}t0=Math.max(t0,a);t1=Math.min(t1,b);
 };
 clip(r*c,-s,0,w-1);clip(r*s,c,0,h-1);
 if(!(t1>t0+2))return null;
 t0=Math.ceil(t0);t1=Math.floor(t1);
 const n=t1-t0+1,H=new Float32Array(n+1),K=new Float32Array(n+1),NR=new Float32Array(n+1),MP=new Float32Array(n+1),MN=new Float32Array(n+1),Sp=new Float32Array(n+1),Sn=new Float32Array(n+1);
 // running sums of (one side minus the other side): along a real edge it keeps the same sign
 const DL=new Float32Array(n+1),DA=new Float32Array(n+1),DB=new Float32Array(n+1),DN=new Float32Array(n+1);
 const {gx,gy,mag,edge}=E,[L,A,B]=ch,k=Math.min(w,h)/270,off=Math.max(4,Math.round(5*k)),in0=Math.max(3,Math.round(4*k)),in1=in0+Math.max(3,Math.round(3*k));
 const at=(x,y)=>{const xx=Math.round(x),yy=Math.round(y);return xx<0||yy<0||xx>=w||yy>=h?-1:yy*w+xx;};
 for(let i=0;i<n;i++){
  const t=t0+i,x=r*c-t*s,y=r*s+t*c;
  let hit=0;
  for(let o=-2;o<=2&&!hit;o++){
   const j=at(x+o*c,y+o*s);if(j>=0&&edge[j]&&Math.abs(gx[j]*c+gy[j]*s)>=0.9*mag[j])hit=1;
  }
  // the two sides must differ a little way off (a drawn line or a tile joint has the same color on both
  // sides); close up as well, as a printed box may sit just inside the paper's edge
  let con=0.5,step0=0,dl0=0,da0=0,db0=0,dn0=0;
  const ja=at(x+off*c,y+off*s),jb=at(x-off*c,y-off*s),jc=at(x+3*c,y+3*s),jd=at(x-3*c,y-3*s);
  if(ja>=0&&jb>=0){dl0=L[ja]-L[jb];da0=A[ja]-A[jb];db0=B[ja]-B[jb];dn0=Math.sqrt(dl0*dl0+da0*da0+db0*db0);}
  if(ja>=0&&jb>=0&&jc>=0&&jd>=0){
   const dist=(p,q)=>{const dl=L[p]-L[q],da=A[p]-A[q],db=B[p]-B[q];return Math.sqrt(dl*dl+da*da+db*db);};
   let far=dist(ja,jb);const near=dist(jc,jd);
   for(const o of [off+3,off+6]){const p=at(x+o*c,y+o*s),q=at(x-o*c,y-o*s);if(p>=0&&q>=0)far=Math.max(far,dist(p,q));}
   const step=Math.max(far,near);
   let dip=0; // darker (or lighter) in the middle than on both sides: a line, not an edge
   const ml=(L[ja]+L[jb])/2,ma=(A[ja]+A[jb])/2,mb=(B[ja]+B[jb])/2;
   for(let q=-2;q<=2;q++){const jm=at(x+q*c,y+q*s);if(jm<0)continue;
    const u=L[jm]-ml,v=A[jm]-ma,z=B[jm]-mb,d=Math.sqrt(u*u+v*v+z*z);if(d>dip)dip=d;}
   con=far>=0.6*kappa&&step>=kappa&&!(dip>kappa&&dip>2*far)?1:0;
   step0=near>=0.25*kappa&&near>=0.9*dip?1:0; // a step right at the line, not a thin line
  }
  // plain just beside the edge, on either side: in a near band, or a little further out
  // (past a printed box just inside the paper, or past the paper's shadow just outside)
  let cp=0,cn=0,bp=0,bn=0;
  for(let band=0;band<2&&!(cp&&cn);band++){
   const o0=band?in1+1:in0,o1=band?in1+1+(in1-in0):in1;
   let mp=0,np=0,mn=0,nn=0;
   for(let o=o0;o<=o1;o++){
    const jp=at(x+o*c,y+o*s),jn=at(x-o*c,y-o*s);
    if(jp>=0){mp+=mag[jp];np++;}if(jn>=0){mn+=mag[jn];nn++;}
   }
   if(np&&mp/np<calm)cp=1;if(nn&&mn/nn<calm)cn=1;
   if(!band){bp=np?mp/np:99;bn=nn?mn/nn:99;}
  }
  H[i+1]=H[i]+hit;K[i+1]=K[i]+con;NR[i+1]=NR[i]+step0;MP[i+1]=MP[i]+Math.min(bp,30);MN[i+1]=MN[i]+Math.min(bn,30);
  Sp[i+1]=Sp[i]+cp;Sn[i+1]=Sn[i]+cn;
  DL[i+1]=DL[i]+dl0;DA[i+1]=DA[i]+da0;DB[i+1]=DB[i]+db0;DN[i+1]=DN[i]+dn0;
 }
 return {floor:E.floor,t0,n,H,K,NR,MP,MN,Sp,Sn,DL,DA,DB,DN};
}
// How well the stretch of line l between corners P and Q works as a side.
function side(l,P,Q){
 if(l.border)return {cov:1,con:1,calm:1,same:1,endP:1,endQ:1,near:1,plain:1,q:0.75};
 const info=l.info;if(!info)return {cov:0,con:0,calm:0,same:0,endP:0,endQ:0,q:0};
 const tp=-P.x*l.s+P.y*l.c-info.t0,tq=-Q.x*l.s+Q.y*l.c-info.t0,dir=tq>=tp?1:-1,len=Math.abs(tq-tp);
 const idx=v=>clamp(Math.round(v),0,info.n);
 const frac=(arr,u,v)=>{if(u>v){const z=u;u=v;v=z;}return (arr[idx(v)]-arr[idx(u)])/Math.max(1,v-u);};
 // only the part inside the photo is judged: a corner may sit just past the photo's edge
 let a=tp+dir*len*0.03,b=tq-dir*len*0.03;
 const lo=Math.max(Math.min(a,b),0),hi=Math.min(Math.max(a,b),info.n);
 if(hi-lo<0.6*Math.abs(b-a))return {cov:0,con:0,calm:0,same:0,endP:0,endQ:0,q:0};
 if(dir>0){a=lo;b=hi;}else{a=hi;b=lo;}
 const cov=frac(info.H,a,b),con=frac(info.K,a,b),calm=Math.max(frac(info.Sp,a,b),frac(info.Sn,a,b));
 // same side brighter (or more colored) all along? a tile joint or a checked cloth flips back and forth
 // (one change along the way is fine: a card's dark header band sits darker than the table, its
 // white body lighter)
 const vec=(u,v)=>{const ia=idx(Math.min(u,v)),ib=idx(Math.max(u,v));const x=info.DL[ib]-info.DL[ia],y=info.DA[ib]-info.DA[ia],z=info.DB[ib]-info.DB[ia];return Math.sqrt(x*x+y*y+z*z);};
 const sn=info.DN[idx(Math.max(a,b))]-info.DN[idx(Math.min(a,b))];
 let same=0;
 if(sn>0){same=vec(a,b)/sn;for(let f=0.15;f<0.86;f+=0.05){const m=a+(b-a)*f;same=Math.max(same,0.9*(vec(a,m)+vec(m,b))/sn);}}
 // is the edge still there right next to each corner? (if not, the side runs on past the paper's corner)
 const end=(u,v)=>{const l2=Math.max(Math.min(u,v),0),h2=Math.min(Math.max(u,v),info.n);return h2-l2<0.5*Math.abs(v-u)?1:frac(info.H,l2,h2);};
 const endP=end(tp+dir*len*0.02,tp+dir*len*0.14),endQ=end(tq-dir*len*0.14,tq-dir*len*0.02);
 const near=frac(info.NR,a,b),rough=Math.min(frac(info.MP,a,b),frac(info.MN,a,b));
 // busy on both sides (a checked cloth, a woven mat): a paper's own side is plain
 const plain=clamp(1-(rough-1.5-info.floor)/4,0.5,1);
 return {cov,con,calm,same,endP,endQ,near,plain,q:cov*(0.35+0.65*con)*(0.55+0.45*calm)*(0.5+0.5*same)*(0.8+0.2*near)*plain};
}
const sideOk=(l,v)=>l.border||(v.cov>=0.6&&v.con>=0.35&&v.calm>=0.25&&v.same>=0.5);
const DEG=Math.PI/180;
function bestQuad(lines,w,h,floor,ch,maxBorders){
 const m=lines.length,minSide=0.05*Math.min(w,h),pairs=[];
 const apart=(a,b)=>{let d=Math.abs(a.th-b.th);return d>Math.PI/2?Math.PI-d:d;};
 const mid=(a,b)=>{let x=a.th,y=b.th;if(Math.abs(x-y)>Math.PI/2){if(x<y)x+=Math.PI;else y+=Math.PI;}return ((x+y)/2)%Math.PI;};
 const far=(a,b)=>{ // how far apart two near-parallel lines are, near the middle of the photo
  const px=a.r*a.c,py=a.r*a.s,t=-(w/2-px)*a.s+(h/2-py)*a.c,qx=px-t*a.s,qy=py+t*a.c;
  return Math.abs(b.c*qx+b.s*qy-b.r);
 };
 for(let i=0;i<m;i++)for(let j=i+1;j<m;j++){
  const a=lines[i],b=lines[j];
  if(apart(a,b)>50*DEG||(a.border&&b.border&&apart(a,b)>DEG)||far(a,b)<minSide)continue;
  pairs.push({a:i,b:j,th:mid(a,b)});
 }
 const area=w*h,inside=k=>k&&k.x>=-0.03*w&&k.y>=-0.03*h&&k.x<=w*1.03&&k.y<=h*1.03;
 let best=null;const all=[];
 for(const P of pairs){
  const A=lines[P.a],C=lines[P.b],cross=[];
  // lines that join A and C with a real edge all the way across
  for(let k=0;k<m;k++){
   if(k===P.a||k===P.b)continue;
   const B=lines[k];let d=Math.abs(B.th-P.th);if(d>Math.PI/2)d=Math.PI-d;if(d<40*DEG)continue;
   const ka=meet(A,B),kc=meet(C,B);if(!inside(ka)||!inside(kc))continue;
   if(Math.hypot(ka.x-kc.x,ka.y-kc.y)<minSide)continue;
   const v=side(B,ka,kc);if(!sideOk(B,v))continue;
   cross.push({k,B,ka,kc,v});
  }
  if(cross.length>20){cross.sort((u,v)=>v.v.q-u.v.q);cross.length=20;} // busy cloth: keep the work bounded
  for(let i=0;i<cross.length;i++)for(let j=i+1;j<cross.length;j++){
   const X=cross[i],Y=cross[j];
   if(apart(X.B,Y.B)>50*DEG||(X.B.border&&Y.B.border&&apart(X.B,Y.B)>DEG)||far(X.B,Y.B)<minSide)continue;
   const S=[A,X.B,C,Y.B],nb=(A.border?1:0)+(X.B.border?1:0)+(C.border?1:0)+(Y.B.border?1:0);
   if(nb>maxBorders||nb===4)continue;
   const K=[Y.ka,X.ka,X.kc,Y.kc]; // side i runs from corner i to corner i+1
   if(!convex(K))continue;
   const Ar=polyArea(K);if(Ar<0.015*area||Ar>0.985*area)continue;
   const len=[0,1,2,3].map(i=>Math.hypot(K[(i+1)%4].x-K[i].x,K[(i+1)%4].y-K[i].y));
   if(Math.min(...len)<minSide||Math.min(len[0],len[2])/Math.max(len[0],len[2])<0.3||Math.min(len[1],len[3])/Math.max(len[1],len[3])<0.3)continue;
   const ang=cornerAngles(K);if(Math.min(...ang)<35||Math.max(...ang)>145)continue;
   const vA=side(A,K[0],K[1]);if(!sideOk(A,vA))continue;
   const vC=side(C,K[2],K[3]);if(!sideOk(C,vC))continue;
   const st=[vA,X.v,vC,{...Y.v,endP:Y.v.endQ,endQ:Y.v.endP}]; // Y runs from its C end to its A end
   let sum=0,tot=0,low=1;
   for(let i=0;i<4;i++){sum+=st[i].q*len[i];tot+=len[i];if(!S[i].border&&st[i].q<low)low=st[i].q;}
   // corners: where a side meets the photo's border, the edge must run right into it; elsewhere
   // at most one corner may be missing (a folded corner or a thumb), and it costs a little
   let corners=0,weak=0,lost=false;
   for(let i=0;i<4;i++){
    const e1=st[(i+3)%4].endQ,e2=st[i].endP,b1=S[(i+3)%4].border,b2=S[i].border;
    if((b1&&!b2&&e2<0.4)||(b2&&!b1&&e1<0.4)){lost=true;break;}
    const c=(e1+e2)/2;corners+=c;if(c<0.3)weak++;
   }
   if(lost||weak>1)continue;
   const quality=(0.6*sum/tot+0.4*low)*(0.6+0.4*Math.min(1,corners/4));if(quality<floor)continue;
   const score=quality*quality*Math.pow(Ar/area,0.6)*Math.pow(0.85,nb); // clear edges count more than size
   const cand={score,quality,corners:K,lines:S,st,borders:S.map(l=>!!l.border),Ar,nb};all.push(cand);
   if(!best||score>best.score)best=cand;
  }
 }
 if(!best)return null;
 // a paper's edge is its outermost rectangle: a coloured header band, a printed box or a photo
 // inside the sheet can look like a side. When a slightly weaker quad shares sides with the best
 // one and wraps all the way around it, that bigger one is the sheet itself.
 // (but not when the extra strip is just more table: then the bigger quad has a tile line or a
 // desk edge for a side)
 const out=(K,x,y)=>{let o=-1e9;const sg=Math.sign(cross(K[0],K[1],K[2])||1); // how far outside (minus = inside)
  for(let i=0;i<4;i++){const a=K[i],b=K[(i+1)%4],l=Math.hypot(b.x-a.x,b.y-a.y)||1;
   const d=-((b.x-a.x)*(y-a.y)-(b.y-a.y)*(x-a.x))/l*sg;if(d>o)o=d;}return o;};
 const ring=Math.max(4,0.04*Math.min(w,h));
 const strip=(big,small)=>{ // middle colour of the strip between the quads, and of the table just outside
  let x0=w,y0=h,x1=0,y1=0;for(const k of big.corners){x0=Math.min(x0,k.x);y0=Math.min(y0,k.y);x1=Math.max(x1,k.x);y1=Math.max(y1,k.y);}
  x0=Math.max(0,Math.floor(x0-ring));y0=Math.max(0,Math.floor(y0-ring));x1=Math.min(w-1,Math.ceil(x1+ring));y1=Math.min(h-1,Math.ceil(y1+ring));
  const A=[[],[],[]],B=[[],[],[]];
  for(let y=y0;y<=y1;y+=2)for(let x=x0;x<=x1;x+=2){
   const ob=out(big.corners,x,y),j=y*w+x;
   if(ob<-1.5&&out(small.corners,x,y)>1.5)for(let c=0;c<3;c++)A[c].push(ch[c][j]);
   else if(ob>1.5&&ob<=ring)for(let c=0;c<3;c++)B[c].push(ch[c][j]);
  }
  if(A[0].length<6||B[0].length<6)return 0;
  const med=v=>{v.sort((a,b)=>a-b);return v[v.length>>1];};
  let d=0;for(let c=0;c<3;c++){const e=med(A[c])-med(B[c]);d+=e*e;}return Math.sqrt(d);
 };
 let pick=best;
 for(const c of all){
  if(c===best||c.Ar<=pick.Ar||c.Ar>1.8*best.Ar||c.nb>best.nb||c.quality<Math.max(floor,0.78*best.quality))continue;
  let shared=0;for(const l of c.lines)if(best.lines.includes(l))shared++;
  if(shared<2||!best.corners.every(p=>out(c.corners,p.x,p.y)<=1.5))continue;
  if(c.lines.some((l,i)=>!best.lines.includes(l)&&(c.st[i].near<0.5||c.st[i].plain<0.8)))continue; // a new side must be a real step
  if(strip(c,best)<10)continue;
  pick=c;
 }
 return pick;
}

/* ---------- 5. measure each side again, exactly ---------- */
function fitLine(pts){
 let keep=pts,line=null;
 for(let round=0;round<4;round++){
  let sw=0,mx=0,my=0;for(const p of keep){sw+=p.w;mx+=p.w*p.x;my+=p.w*p.y;}mx/=sw;my/=sw;
  let sxx=0,sxy=0,syy=0;for(const p of keep){const dx=p.x-mx,dy=p.y-my;sxx+=p.w*dx*dx;sxy+=p.w*dx*dy;syy+=p.w*dy*dy;}
  const th=0.5*Math.atan2(2*sxy,sxx-syy),c=-Math.sin(th),s=Math.cos(th);
  line={c,s,r:c*mx+s*my};
  const res=keep.map(p=>Math.abs(c*p.x+s*p.y-line.r)),sorted=res.slice().sort((a,b)=>a-b);
  const lim=Math.max(1.2,2.5*sorted[sorted.length>>1]),next=keep.filter((p,i)=>res[i]<=lim);
  if(next.length===keep.length||next.length<6)break;keep=next;
 }
 return line;
}
function refine(source,quad,borders,size){
 const pic=pixelsOf(source,size);if(!pic)return quad;
 const {w,h,px}=pic,tmp=[0,0,0];
 const val=(x,y)=>{ // smooth read at any point; pixel centres sit on whole numbers
  x=clamp(x,0,w-1.001);y=clamp(y,0,h-1.001);
  const x0=x|0,y0=y|0,tx=x-x0,ty=y-y0,i00=(y0*w+x0)*4,i10=i00+4,i01=i00+w*4,i11=i01+4;
  const f=k=>{const t=px[i00+k]+(px[i10+k]-px[i00+k])*tx,b=px[i01+k]+(px[i11+k]-px[i01+k])*tx;return t+(b-t)*ty;};
  const r=f(0),g=f(1),b=f(2);tmp[0]=0.299*r+0.587*g+0.114*b;tmp[1]=(r-g)*0.9;tmp[2]=((r+g)*0.5-b)*0.9;return tmp;
 };
 const P=quad.map(p=>({x:p.x*w-0.5,y:p.y*h-0.5})),half=Math.max(4,Math.round(Math.max(w,h)*0.0065)); // the first look is already within a few pixels
 const prof=new Float32Array((2*half+1)*3),d=new Float32Array(2*half+1),fitted=[];
 for(let i=0;i<4;i++){
  const a=P[i],b=P[(i+1)%4];
  if(borders[i]){fitted.push(lineThrough(a,b));continue;}
  const len=Math.hypot(b.x-a.x,b.y-a.y),dx=(b.x-a.x)/len,dy=(b.y-a.y)/len,nx=-dy,ny=dx;
  const K=Math.max(12,Math.min(64,Math.round(len/6))),pts=[];
  for(let k=0;k<K;k++){
   const t=0.07+0.86*k/(K-1),x0=a.x+(b.x-a.x)*t,y0=a.y+(b.y-a.y)*t;
   for(let o=-half;o<=half;o++){
    let l=0,u=0,v=0;
    for(let e=-2;e<=2;e++){const c=val(x0+o*nx+e*1.5*dx,y0+o*ny+e*1.5*dy);l+=c[0];u+=c[1];v+=c[2];}
    const z=(o+half)*3;prof[z]=l/5;prof[z+1]=u/5;prof[z+2]=v/5;
   }
   let bo=0,bv=-1;
   for(let o=-half+1;o<half;o++){
    const z1=(o+half+1)*3,z0=(o+half-1)*3,dl=prof[z1]-prof[z0],du=prof[z1+1]-prof[z0+1],dv=prof[z1+2]-prof[z0+2];
    d[o+half]=Math.sqrt(dl*dl+du*du+dv*dv)/2;
    const score=d[o+half]*(1-0.3*(o/half)*(o/half));if(score>bv){bv=score;bo=o;}
   }
   if(d[bo+half]<1.5)continue;
   let at=bo;
   if(bo>-half+1&&bo<half-1){const L=d[bo+half-1],C=d[bo+half],R=d[bo+half+1],den=L-2*C+R;if(den<0)at=bo+clamp(0.5*(L-R)/den,-0.5,0.5);}
   pts.push({x:x0+at*nx,y:y0+at*ny,w:d[bo+half]});
  }
  fitted.push(pts.length>=Math.max(6,K*0.45)?fitLine(pts):lineThrough(a,b));
 }
 const out=[];
 for(let i=0;i<4;i++){
  const c=meet(fitted[(i+3)%4],fitted[i]);
  if(!c||Math.hypot(c.x-P[i].x,c.y-P[i].y)>0.03*Math.max(w,h))return quad; // the fit went astray: keep the first answer
  out.push({x:(c.x+0.5)/w,y:(c.y+0.5)/h});
 }
 return out;
}

// source: a canvas, image, ImageBitmap or playing video. Returns [tl,tr,br,bl] (0..1) or null when unsure.
// live: the quick look used a few times a second while the camera is open.
function detect(source,opt={}){
 const live=!!opt.live,size=opt.size||(live?300:360);
 const pic=pixelsOf(source,size);if(!pic)return null;
 const {w,h,px}=pic;
 const ch=layers(px,w,h,Math.max(0.9,Math.min(w,h)/230));
 const look=faint=>{
  const E=edgesOf(ch,w,h,faint),lines=linesOf(E,w,h,live?48:64);
  const kappa=faint?Math.max(3,Math.min(7,E.floor*10)):Math.max(7,E.floor*5),calm=Math.max(2.5,E.floor*3+1);
  for(const l of lines)l.info=walk(l,E,ch,w,h,kappa,calm);
  // the photo's own borders count as sides too, for a page that goes past the photo
  lines.push({c:1,s:0,r:0,th:0,border:1},{c:1,s:0,r:w-1,th:0,border:1},{c:0,s:1,r:0,th:Math.PI/2,border:1},{c:0,s:1,r:h-1,th:Math.PI/2,border:1});
  // how clear the edges must be: stricter for the quick live outline, looser when the person asks "Find the paper"
  return {E,lines,kappa,calm,found:bestQuad(lines,w,h,opt.loose?0.5:live?0.62:0.58,ch,faint?0:2)};
 };
 // First the usual look. White paper on a white table may show only a few shades of difference:
 // if nothing was found on a plain, clean background, look again for faint edges, but then only
 // for a sheet lying wholly inside the photo (a line of print on a page that fills the photo is not one).
 let pass=look(false);
 if(!pass.found&&pass.E.floor<0.6){const again=look(true);if(again.found)pass=again;}
 const {E,lines,kappa,calm,found}=pass;
 if(!found)return null;
 let q=found.corners.map(p=>({x:clamp((p.x+0.5)/w,0,1),y:clamp((p.y+0.5)/h,0,1)}));
 if(!live&&opt.refine!==false)q=refine(source,q,found.borders,Math.max(size,opt.fine||960));
 q=order(q);if(!q)return null;
 // a hair inside the edge, so no thin strip of table shows on the copy
 const cx=(q[0].x+q[1].x+q[2].x+q[3].x)/4,cy=(q[0].y+q[1].y+q[2].y+q[3].y)/4;
 const out=q.map(p=>({x:clamp(p.x+(cx-p.x)*0.008,0,1),y:clamp(p.y+(cy-p.y)*0.008,0,1)}));
 out.sure=Math.round(found.quality*100)/100; // how clear the 4 edges were (0..1)
 return out;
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
