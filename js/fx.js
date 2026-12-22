/* Color effects and the tap spark, drawn on the #fx canvas. Shared by the site and the lab. */
const FXL=(()=>{
const $=s=>document.querySelector(s),reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
/* ---------- COLOR FX ---------- */
const fxc=$('#fx');let fc=fxc.getContext('2d'),FX=[],fxOn=false,FW=0,FH=0,fxT=0,FD=1; /* FD: time since last frame, in 60ths of a second. Multiply all motion by it. */
const rnd=(a,b)=>a+Math.random()*(b-a),add=o=>FX.push(Object.assign({t:0},o)),arc=(x,y,r)=>{fc.beginPath();fc.arc(x,y,r,0,7)};
const fdelta=(ts,last)=>last?Math.min(6,Math.max(0,(ts-last)*.06)):1;
function fxSize(){const r=Math.min(1.5,devicePixelRatio||1);FW=innerWidth;FH=innerHeight;const w=Math.round(FW*r),h=Math.round(FH*r);if(fxc.width!==w||fxc.height!==h){fxc.width=w;fxc.height=h}fc.setTransform(r,0,0,r,0,0)}
function fxStart(){if(!fxOn){fxOn=true;fxT=0;fxSize();requestAnimationFrame(fxLoop)}}
function fxLoop(ts){FD=fdelta(ts,fxT);fxT=ts;fc.clearRect(0,0,FW,FH);FX=FX.filter(p=>{p.t+=FD;if(p.t>p.life)return false;fc.save();p.draw(p,p.t/p.life);fc.restore();return true});
  sparks();
  if(FX.length||SP.length)requestAnimationFrame(fxLoop);else{fxOn=false;fc.clearRect(0,0,FW,FH)}}
/* Glow without live shadowBlur, which is very slow: a cached soft dot, and a wide faint under-stroke. */
const GLOW={};
function glowDot(x,y,r,c){let s=GLOW[c];if(!s){s=GLOW[c]=document.createElement('canvas');s.width=s.height=64;const g=s.getContext('2d'),q=g.createRadialGradient(32,32,0,32,32,32);q.addColorStop(0,c);q.addColorStop(.35,c+'66');q.addColorStop(1,c+'00');g.fillStyle=q;g.fillRect(0,0,64,64)}fc.drawImage(s,x-r,y-r,r*2,r*2)}
function glowStroke(c,b){const w=fc.lineWidth,a=fc.globalAlpha,s=fc.strokeStyle;fc.strokeStyle=c;fc.globalAlpha=a*.12;fc.lineWidth=w+b;fc.stroke();fc.globalAlpha=a*.22;fc.lineWidth=w+b*.45;fc.stroke();fc.strokeStyle=s;fc.globalAlpha=a;fc.lineWidth=w;fc.stroke()}

/* ---------- FRAME EFFECTS ----------
   fx(colors, el): a thin line of light runs around the edge of el and each color leaves its own mark on it.
     W small suns, U curling waves and drops, B thorns and crescent moons, R flames and embers, G vine and leaves, C facets.
   Two or more colors are braided: one strand each, crossing over and under all the way around, and every strand
   carries its own mark where it swings outward, so the marks take turns.
   The canvas is a child of el, so it scrolls, tilts and moves with the frame, and it is only as big as the frame. */
const HUE={W:'#ffe9a8',U:'#6cbcff',B:'#b98cff',R:'#ff7d4d',G:'#62df94',C:'#d5dbe8'},PAD=54,LIFE=150;
const ease=x=>1-(1-x)**3,cl=x=>Math.max(0,Math.min(1,x)),LIVE=new Set();let fRaf=0,fT=0;
function frame(w,h,r){const sx=w-2*r,sy=h-2*r,q=Math.PI*r/2,L=2*(sx+sy)+4*q;
  /* starts at the top left corner and runs clockwise */
  const seg=[[sx,d=>[r+d,0,0,-1]],[q,d=>c(w-r,r,-Math.PI/2+d/r)],[sy,d=>[w,r+d,1,0]],[q,d=>c(w-r,h-r,d/r)],[sx,d=>[w-r-d,h,0,1]],[q,d=>c(r,h-r,Math.PI/2+d/r)],[sy,d=>[0,h-r-d,-1,0]],[q,d=>c(r,r,Math.PI+d/r)]];
  const c=(x,y,a)=>[x+Math.cos(a)*r,y+Math.sin(a)*r,Math.cos(a),Math.sin(a)];
  return {L,at(s){s=((s%L)+L)%L;for(const [l,f] of seg){if(s<=l)return f(s);s-=l}return [r,0,0,-1]}}}
function many(s0,s1,gap,f){const n=Math.max(1,Math.round((s1-s0)/gap)),o=[];for(let i=0;i<n;i++)o.push({s:s0+(i+.5)*(s1-s0)/n,i,k:Math.random(),j:Math.random(),...(f?f(i):{})});return o}
function stroke(g,c,w,a){g.strokeStyle=c;g.globalAlpha=a*.12;g.lineWidth=w+8;g.stroke();g.globalAlpha=a*.25;g.lineWidth=w+3;g.stroke();g.globalAlpha=a;g.lineWidth=w;g.stroke()}
/* off(s,t) pushes the line in or out from the edge */
function trace(g,P,s0,s1,off,c,w,a,step=4){if(s1-s0<1)return;g.beginPath();for(let s=s0;;s=Math.min(s1,s+step)){const [x,y,nx,ny]=P.at(s),o=off(s);g.lineTo(x+nx*o,y+ny*o);if(s>=s1)break}stroke(g,c,w,a)}
const dot=(g,x,y,r,c,a)=>{const k=fc;fc=g;g.globalAlpha=a;glowDot(x,y,r,c);fc=k};
/* One mark of each color. Drawn at a point on the edge: +x is outward, +y runs along the edge. v grows from 0 to 1, m is the mark's own numbers. */
const shape=(g,c,f,fill=.2,w=1)=>{if(fill){g.fillStyle=c;g.globalAlpha=f*fill;g.fill()}stroke(g,c,w,f*.9)};
const gem=(g,x,y,r)=>{g.beginPath();g.moveTo(x-r,y);g.lineTo(x,y-r*.6);g.lineTo(x+r,y);g.lineTo(x,y+r*.6);g.closePath()};
const MOTIF={
 W(g,v,t,m,f){if(m.i%2){gem(g,7*v,0,3.6*v);shape(g,HUE.W,f,.3);g.beginPath();g.arc(15*v,0,1.1*v,0,7);g.fillStyle=HUE.W;g.globalAlpha=f*.9;g.fill();return}
  const big=m.i%4===0,r=big?6:4.6;g.beginPath();g.arc(0,0,r*v,-1.571,1.571);shape(g,HUE.W,f,.4);
  for(let k=-2;k<=2;k++){const a=k*.6,l=((big?15:9)-Math.abs(k)*(big?3.2:1.8))*v*(.9+.1*Math.sin(t/13+m.i+k*1.7)),o=r+3.5,x=Math.cos(a),y=Math.sin(a),w=1.5;g.beginPath();g.moveTo(x*o-y*w,y*o+x*w);g.lineTo(x*(o+l),y*(o+l));g.lineTo(x*o+y*w,y*o-x*w);g.closePath();shape(g,k%2?'#ffd27a':HUE.W,f,.35,.8)}},
 U(g,v,t,m,f){const h=(m.i%2?9:15)*v,rk=Math.sin(t/15+m.i*1.3)*.8*v;g.beginPath();g.moveTo(0,-13*v);g.bezierCurveTo(h*.12,-6*v,h*.75,-9*v,h+rk,-1*v);g.bezierCurveTo(h*1.08+rk,5*v,h*.6,8*v,h*.5,3.6*v);g.bezierCurveTo(h*.46,.6*v,h*.8,.4*v,h*.76,3*v);
  stroke(g,HUE.U,1.2,f*.95);g.beginPath();g.moveTo(h*.16,-5*v);g.bezierCurveTo(h*.5,-5*v,h*.24,6*v,0,11*v);g.lineTo(0,-10*v);g.fillStyle=HUE.U;g.globalAlpha=f*.16;g.fill();g.beginPath();g.moveTo(h*.3,-3*v);g.bezierCurveTo(h*.2,3*v,h*.3,7*v,0,11*v);stroke(g,'#a9dcff',.8,f*.7);
  if(m.i%2===0&&v>.6){const d=(t/85+m.k)%1,x=h+4+d*17,r=2.3*Math.sin(d*3.14);g.beginPath();g.moveTo(x+r*2.1,2);g.quadraticCurveTo(x+r*.4,2+r*1.2,x-r*.5,2+r*.7);g.quadraticCurveTo(x-r*1.3,2,x-r*.5,2-r*.7);g.quadraticCurveTo(x+r*.4,2-r*1.2,x+r*2.1,2);shape(g,'#bfe6ff',f*Math.sin(d*3.14),.3,.8)}},
 B(g,v,t,m,f){if(m.i%5===2){const x=(13+Math.sin(t/24+m.i)*1.5)*v,r=5.4*v;g.beginPath();g.arc(x,0,r,.75,5.53);g.bezierCurveTo(x-r*.25,-r*.45,x-r*.25,r*.45,x+Math.cos(.75)*r,Math.sin(.75)*r);g.closePath();shape(g,'#d9c4ff',f,.3);return}
  const h=(m.i%2?8:15)*v,k=(m.k<.5?1:-1)*h*.55;g.beginPath();g.moveTo(-.5,-4.2*v);g.quadraticCurveTo(h*.62,-2.6*v+k*.05,h,k);g.quadraticCurveTo(h*.42,1.2*v+k*.25,-.5,4.2*v);g.closePath();shape(g,HUE.B,f,.26);
  if(m.i%5===0&&v>.6){const d=(t/110+m.k)%1,a=f*Math.sin(d*3.14);g.beginPath();for(let i=0;i<=8;i++){const z=i/8;g.lineTo(h+2+d*14+z*9,Math.sin(z*5+t/16+m.i)*3*z)}g.lineWidth=1;g.strokeStyle=HUE.B;g.globalAlpha=a*.7;g.stroke();dot(g,h+2+d*14,0,5,HUE.B,a*.8)}},
 R(g,v,t,m,f){const h=[17,10,13][m.i%3]*v*(.92+.08*Math.sin(t/5+m.i*2)),s=Math.sin(t/8+m.i*1.9)*2.4,k=m.j<.5?1:-1,fl=(z,c,a)=>{const H=h*z,w=5*z*v;g.beginPath();g.moveTo(-.5,-w*k);g.bezierCurveTo(H*.3,-w*1.7*k,H*.55,-w*.1*k,H,(s+3*z)*k);g.bezierCurveTo(H*.72,w*1.25*k,H*.34,w*1.75*k,-.5,w*k);g.closePath();shape(g,c,f,a)};
  fl(1,HUE.R,.24);if(m.i%3!==1)fl(.48,'#ffc46b',.3);
  if(m.i%3===0&&v>.6){const d=(t/62+m.k)%1;g.save();g.translate(h+3+d*17,Math.sin(t/11+m.i)*4);g.rotate(d*3);gem(g,0,0,2.6*(1-d)+.8);shape(g,'#ffb765',f*Math.sin(d*3.14),.4,.7);g.restore()}},
 G(g,v,t,m,f){const l=(m.i%2?10:15)*v;g.rotate((m.i%2?.5:-.5)+Math.sin(t/22+m.i)*.07);g.beginPath();g.moveTo(0,0);g.quadraticCurveTo(l*.5,-l*.42,l,0);g.quadraticCurveTo(l*.5,l*.42,0,0);shape(g,m.i%4===3?'#c5f59a':HUE.G,f,.22)}
};
const mark=(g,P,c,s,o,v,t,m,f)=>{const [x,y,nx,ny]=P.at(s);g.save();g.lineCap=g.lineJoin='round';g.transform(nx,ny,-ny,nx,x+nx*o,y+ny*o);MOTIF[c](g,v,t,m,f);g.restore()};
const solo=(c,P,a,b,gap,off)=>{const M=many(a,b,gap);return (g,s,t,f)=>{trace(g,P,a,s,q=>off(q,t),HUE[c],1.5,f);for(const m of M){const v=ease(cl((s-m.s)/80));if(v)mark(g,P,c,m.s,off(m.s,t),v,t,m,f)}}};
/* The braid: strands cross over and under. The half in front is bright, the half behind is faint. */
function braid(P,cs){const n=cs.length,K=Math.max(2,Math.round(P.L/(n*31))),wl=P.L/K,A=n>3?5.5:4.4,ph=(s,i)=>(s/wl-i/n)*6.2832;
  const M=cs.map((c,i)=>Array.from({length:K},(_,k)=>({s:((k+i/n+.25)%K)*wl,i:k*(n%2?1:1)+i,k:Math.random(),j:Math.random()})));
  return (g,s,t,f)=>{for(const front of [0,1])cs.forEach((c,i)=>{g.beginPath();let pen=false;for(let q=0;q<=s;q+=3.5){const z=Math.cos(ph(q,i));if((z>=-.12)===!!front||Math.abs(z)<.12){const [x,y,nx,ny]=P.at(q),o=A*Math.sin(ph(q,i));pen?g.lineTo(x+nx*o,y+ny*o):g.moveTo(x+nx*o,y+ny*o);pen=true}else pen=false}
      if(front)stroke(g,HUE[c],1.6,f);else{g.strokeStyle=HUE[c];g.lineWidth=1.2;g.globalAlpha=f*.62;g.stroke()}});
    cs.forEach((c,i)=>{for(const m of M[i]){const v=ease(cl((s-m.s)/80));if(v)mark(g,P,c,m.s,A,v,t,m,f)}})}}
const MARK={
 W:(P,a,b)=>solo('W',P,a,b,33,()=>0),
 U:(P,a,b)=>solo('U',P,a,b,31,(q,t)=>Math.sin(q/15-t/16)*2.2),
 B:(P,a,b)=>solo('B',P,a,b,21,q=>Math.sin(q/17)*2.6+Math.sin(q/7)*.7),
 R:(P,a,b)=>solo('R',P,a,b,19,(q,t)=>Math.sin(q/11+t/9)*1.1),
 G:(P,a,b)=>{const M=many(a,b,17),of=q=>Math.sin(q/19)*4;return (g,s,t,f)=>{trace(g,P,a,s,of,HUE.G,1.7,f);
   for(const m of M){const v=cl((s-m.s)/75);if(!v)continue;const [x,y,nx,ny]=P.at(m.s),o=of(m.s),d=m.i%2?1:-1,an=Math.atan2(ny,nx)+(m.i%2?.55:-.55)+Math.sin(t/22+m.i)*.07,l=(9+m.k*7)*ease(v);g.save();g.translate(x+nx*o,y+ny*o);g.rotate(d>0||m.k>.3?an:an+Math.PI);
    g.beginPath();g.moveTo(0,0);g.quadraticCurveTo(l*.5,-l*.42,l,0);g.quadraticCurveTo(l*.5,l*.42,0,0);g.fillStyle=HUE.G;g.globalAlpha=f*.22;g.fill();stroke(g,m.i%5?HUE.G:'#c5f59a',1,f*.9);g.restore();
    if(m.i%6===0){const w=cl((t-60)/90);if(w)dot(g,x+nx*(14+w*22)+Math.sin(t/12+m.i)*5,y+ny*(14+w*22)+w*10,3.4,'#c5f59a',f*Math.sin(w*3.14))}}}},
 C:(P,a,b)=>{const M=many(a,b,44);return (g,s,t,f)=>{g.lineCap='butt';g.setLineDash([16,5]);trace(g,P,a,s,()=>0,HUE.C,1.5,f);g.setLineDash([3,11]);trace(g,P,a,s,()=>9,HUE.C,1,f*.55);g.setLineDash([]);
   for(const m of M){const v=ease(cl((s-m.s)/80));if(!v)continue;const [x,y,nx,ny]=P.at(m.s),r=(m.i%3?4.5:9)*v,o=m.i%3?17:20,X=x+nx*o,Y=y+ny*o,tw=.65+.35*Math.sin(t/11+m.i*1.7);g.beginPath();for(let k=0;k<4;k++){const q=k*1.5708+Math.atan2(ny,nx),R=k%2?r*.62:r*1.25;g.lineTo(X+Math.cos(q)*R,Y+Math.sin(q)*R)}g.closePath();g.fillStyle='#fff';g.globalAlpha=f*.1;g.fill();stroke(g,HUE.C,1,f*tw);if(m.i%3===0){g.beginPath();g.moveTo(X+nx*r*1.25,Y+ny*r*1.25);g.lineTo(X-nx*r*1.25,Y-ny*r*1.25);g.globalAlpha=f*.45;g.lineWidth=.8;g.stroke()}}}}
};
function fx(col,el){if(reduce||!el||!el.isConnected)return;const w=el.offsetWidth,h=el.offsetHeight;if(!w||!h)return;
  for(const o of LIVE)if(o.el===el){o.cv.remove();LIVE.delete(o)}
  const cv=document.createElement('canvas'),r=Math.min(1.75,devicePixelRatio||1);cv.className='fxc';cv.setAttribute('aria-hidden','true');cv.width=(w+PAD*2)*r;cv.height=(h+PAD*2)*r;cv.style.cssText=`left:${-PAD-el.clientLeft}px;top:${-PAD-el.clientTop}px;width:${w+PAD*2}px;height:${h+PAD*2}px`;el.append(cv);
  const P=frame(w,h,Math.min(w,h)*.047),cs=[...col].filter(c=>MARK[c]),n=cs.length,part=[{cs,a:0,b:P.L,draw:n>1?braid(P,cs):MARK[cs[0]](P,0,P.L)}];
  LIVE.add({el,cv,g:cv.getContext('2d'),r,P,part,t:0});if(!fRaf){fT=0;fRaf=requestAnimationFrame(fLoop)}}
function fLoop(ts){const d=fdelta(ts,fT);fT=ts;for(const o of LIVE){o.t+=d;const u=o.t/LIFE,{g}=o;if(u>=1||!o.cv.isConnected){o.cv.remove();LIVE.delete(o);continue}
    g.setTransform(o.r,0,0,o.r,0,0);g.clearRect(0,0,o.cv.width,o.cv.height);g.translate(PAD,PAD);g.globalCompositeOperation='lighter';
    const run=ease(cl(u/.42)),f=u>.66?1-(u-.66)/.34:1;for(const q of o.part){const s=q.a+(q.b-q.a)*run;g.save();q.draw(g,s,o.t,f);g.restore();if(run<.995){const [x,y]=o.P.at(s);q.cs.forEach((c,i)=>dot(g,x+(i-(q.cs.length-1)/2)*5,y,14,HUE[c],.9))}}}
  fRaf=LIVE.size?requestAnimationFrame(fLoop):0}
addEventListener('resize',()=>{if(fxOn)fxSize()});
/* tap spark: small ring + four-point star + sparks wherever you tap */
const TAPC={W:'#fff1c2',U:'#7cc4ff',B:'#c9a0ff',R:'#ff8a5c',G:'#6fe39a',C:'#dfe6f2'};
function star4(r,w){fc.beginPath();for(let i=0;i<8;i++){const a=i*Math.PI/4,rr=i%2?r*w:r;fc.lineTo(Math.cos(a)*rr,Math.sin(a)*rr)}fc.closePath()}
const scr=el=>el?[el.scrollLeft,el.scrollTop]:[scrollX,scrollY];
/* ---------- CLICK SPARKS ----------
   Sparks spiral outward from a click. They look at what is around them as they fly: frames, buttons, pictures, bars, dividers,
   the outline and folds of deck boxes, the mana circle, the bottom of every line of text, and the edges of the window. One that
   comes near an edge is pulled onto it, corkscrews along it away from the click, then lets go and carries on outward.
   It takes the color of that thing only if the thing has a color of its own. Dark frames and the window edge change nothing.
   All positions are in scroll coordinates, so sparks scroll with the page. */
const SP=[],MAXSP=110,DIM=.74;let EDG=new Map(),EL=[],edSc=null,edT=0,chain=0,lastTap=-1e9,probes=0,last0=null;
const hex=v=>'#'+v.map(x=>Math.round(x).toString(16).padStart(2,'0')).join('');
/* The bright version of a css color. null if it is see-through or too dark to read as a color, near-white if it is grey. */
const rgba=s=>{const m=/rgba?\(([\d.]+),? ([\d.]+),? ([\d.]+)(?:(?:,| \/) ([\d.]+))?\)/.exec(s||'');return m&&[+m[1],+m[2],+m[3],m[4]===undefined?1:+m[4]]};
const lit=s=>{const v=rgba(s);if(!v||v[3]<.2)return null;const c=v.slice(0,3),k=Math.max(...c);return k<130?null:(k-Math.min(...c))/k<.3?'#f3f0fa':hex(c.map(x=>x*238/k))};
const seen=s=>{const v=rgba(s);return !!v&&v[3]>.02};
/* Colors of whatever is at e: a mana symbol, then a card or deck, then its own border, fill or text. */
function tint(e){const pip=!e.closest('.pack')&&(e.closest('.ms')||e.closest('.mn,.chip')?.querySelector('.ms')),m=pip&&/\bms-([wubrgc])(?![\w-])/.exec(pip.className);if(m)return [TAPC[m[1].toUpperCase()]];
  const k=e.closest('[data-col]');if(k?.dataset.col)return [...k.dataset.col].map(c=>TAPC[c]);
  for(let n=e,i=0;n&&n!==document.body&&i<3;n=n.parentElement,i++){const c=getComputedStyle(n),t=[...n.childNodes].some(x=>x.nodeType===3&&x.data.trim())&&lit(c.color);if(t&&i===0)return [t];const q=edgeTint(c);if(q)return [q]}return null}
const edgeTint=c=>(parseFloat(c.borderTopWidth)>=1&&c.borderTopStyle!=='none'&&lit(c.borderTopColor))||(parseFloat(c.borderTopLeftRadius)>0&&(lit(c.backgroundColor)||lit(c.backgroundImage)))||null;
/* Paths a spark can follow. poly: straight pieces through a list of points. ring: an ellipse. */
const poly=(pts,closed)=>{const g=[];let L=0;for(let i=0;i<pts.length-(closed?0:1);i++){const [x,y]=pts[i],[X,Y]=pts[(i+1)%pts.length],l=Math.hypot(X-x,Y-y);if(l>.5){g.push([x,y,(X-x)/l,(Y-y)/l,l]);L+=l}}
  return {L,g,at(s){s=closed?((s%L)+L)%L:Math.max(0,Math.min(L,s));for(const [x,y,a,b,l] of g){if(s<=l)return [x+a*s,y+b*s,b,-a];s-=l}const q=g[g.length-1];return [q[0]+q[2]*q[4],q[1]+q[3]*q[4],q[3],-q[2]]}}};
const path=(pts,closed,c)=>{const xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]),x=Math.min(...xs),y=Math.min(...ys);return {x,y,w:Math.max(...xs)-x,h:Math.max(...ys)-y,line:1,open:!closed,P:poly(pts.map(p=>[p[0]-x,p[1]-y]),closed),c}};
const ring=(cx,cy,a,b)=>{const o=path(Array.from({length:72},(_,i)=>[cx+a*Math.cos(i/36*Math.PI),cy+b*Math.sin(i/36*Math.PI)]),true,null);o.ell=[a,b];return o};
const SIDES=['Top','Right','Bottom','Left'];
/* Every edge one element has. */
function learn(el,sx,sy){if(EDG.has(el))return;const got=[];EDG.set(el,got);const r=el.getBoundingClientRect();if(r.width<1&&r.height<1)return;
  const c=getComputedStyle(el),x=r.left+sx,y=r.top+sy,w=r.width,h=r.height,own=el.matches('.rc'),pic=/^(IMG|svg|CANVAS|INPUT|SELECT)$/i.test(el.tagName);
  const pc=el.closest('.chip,.mn')?.querySelector('.ms')||el.closest('.ms')?tint(el):null; /* a mana symbol, or a button with one, is that color */
  if(el.matches('.dk-edge')){const k=tint(el)||null,mini=w<60,d=w*17/70,X=x+w,Y=y+h; /* a deck box: its outline, then its folds */
    got.push(path([[x,y],[x+d,y-d],[X+d,y-d],[X+d,Y-d],[X,Y],[x,Y]],true,k));if(!mini)got.push(path([[x,y],[X,y],[X,Y]],false,k),path([[X,y],[X+d,y-d]],false,k),path([[x,y+h*21/80],[X,y+h*21/80],[X+d,y+h*21/80-d]],false,k))}
  else if(el.matches('.mcirc')){const g=[w/1000,h/340],p=q=>q.map(([a,b])=>[x+w/2+a*g[0],y+h/2+b*g[1]]),v=[[0,-157],[455,-48],[281,127],[-281,127],[-455,-48]];
    got.push(...[[488,160],[372,121],[190,62]].map(([a,b])=>ring(x+w/2,y+h/2,a*g[0],b*g[1])),path(p(v),true,null),path(p([0,2,4,1,3].map(i=>v[i])),true,null))}
  else{const full=w>innerWidth*.97,side=SIDES.map(k=>parseFloat(c['border'+k+'Width'])>=1&&c['border'+k+'Style']!=='none'&&seen(c['border'+k+'Color'])),all=side.every(Boolean);
    const fill=!full&&(pic||own||seen(c.backgroundColor)||c.backgroundImage!=='none'),q=own?tint(el):pc||(all?lit(c.borderTopColor):null)||(fill&&!pic?lit(c.backgroundColor)||lit(c.backgroundImage):null),col=Array.isArray(q)?q:q?[q]:null;
    if((all&&!full)||fill){if(Math.min(w,h)>=7){const rr=parseFloat(c.borderTopLeftRadius)||0,rad=el.tagName==='svg'?Math.min(w,h)/2:Math.max(1,Math.min(w/2,h/2,c.borderTopLeftRadius.includes('%')?w*rr/100:rr));got.push({x,y,w,h,rad,P:frame(w,h,rad),c:col})}
      else if(Math.max(w,h)>=16)got.push(w>h?path([[x,y+h/2],[x+w,y+h/2]],false,col):path([[x+w/2,y],[x+w/2,y+h]],false,col))}
    else side.forEach((on,i)=>{if(!on)return;const l=[[[x,y],[x+w,y]],[[x+w,y],[x+w,y+h]],[[x,y+h],[x+w,y+h]],[[x,y],[x,y+h]]][i],z=lit(c['border'+SIDES[i]+'Color']);if((i%2?h:w)>=16)got.push(path(l,false,z?[z]:null))});
    if(el.matches('.tline'))got.push(path([[x+11,y+8],[x+11,y+h-8]],false,null));
    if(!own){const z=pc?pc[0]:lit(c.webkitTextFillColor||c.color);for(const n of el.childNodes)if(n.nodeType===3&&n.data.trim()){const g=document.createRange();g.selectNodeContents(n);for(const b of [...g.getClientRects()].slice(0,10))if(b.width>9){const Y=b.bottom-b.height*.1+sy;got.push(path([[b.left+sx,Y],[b.right+sx,Y]],false,z?[z]:null))}}}}
  EL.push(...got)}
/* What is at a point, and what it sits in. */
function probe(x,y,sx,sy){let e=document.elementFromPoint(x,y);for(let n=0;e&&n<7&&e!==document.body&&e!==document.documentElement;n++){const k=e.closest('.dk-obj'),c=e.closest('.rc');if(c||k){learn(c||k.querySelector('.dk-edge'),sx,sy);e=(k||c).parentElement}else{learn(e,sx,sy);e=e.parentElement}}}
/* Everything visible within R of a click, however small. Piles of cards are left to probe(), because the cards hide each other. */
const LAYERS=['#av','#dv','#ov'];
function scan(x,y,R,sx,sy){const top=LAYERS.map($).find(l=>l?.classList.contains('on')),roots=top?[top]:[...document.body.children].filter(n=>!LAYERS.includes('#'+n.id));
  const walk=n=>{if(EDG.has(n)&&!n.children.length)return;const r=n.getBoundingClientRect(),near=r.right>x-R&&r.left<x+R&&r.bottom>y-R&&r.top<y+R;
    if(n.matches('.pile,.flat,.fxc,#fx,#sky,script,style'))return;if(n.matches('.rc')){if(near&&getComputedStyle(n).visibility!=='hidden')learn(n,sx,sy);return}if(n.matches('.dk-obj')){if(near)learn(n.querySelector('.dk-edge'),sx,sy);return}
    /* boxes far outside the click hold nothing near it, except ones with no size of their own */
    if(!near&&r.width&&r.height)return;const c=getComputedStyle(n);if(c.display==='none'||c.visibility==='hidden'||+c.opacity<.05)return;
    if(near&&!n.matches('.hg'))learn(n,sx,sy);if(n.tagName!=='svg')for(const k of n.children)walk(k)};
  roots.forEach(walk);return top}
/* Signed distance to a rounded frame (negative inside, 0 on the edge), or distance to a line of text. */
const sdf=(o,x,y)=>{if(o.ell){const [a,b]=o.ell,u=x-o.x-o.w/2,v=y-o.y-o.h/2,k=Math.hypot(u/a,v/b);return k*(k-1)/(Math.hypot(u/a/a,v/b/b)||1e-6)}
  if(o.line){let m=1e9;const px=x-o.x,py=y-o.y;for(const [a,b,c,d,l] of o.P.g){const t=Math.max(0,Math.min(l,(px-a)*c+(py-b)*d));m=Math.min(m,Math.hypot(px-a-c*t,py-b-d*t))}return m}
  const qx=Math.abs(x-o.x-o.w/2)-o.w/2+o.rad,qy=Math.abs(y-o.y-o.h/2)-o.h/2+o.rad;return Math.hypot(Math.max(qx,0),Math.max(qy,0))+Math.min(Math.max(qx,qy),0)-o.rad};
/* Quick test: is a point within m of the box around an edge? */
const by=(o,x,y,m)=>x>o.x-m&&x<o.x+o.w+m&&y>o.y-m&&y<o.y+o.h+m;
const any=a=>a[Math.floor(Math.random()*a.length)],turnTo=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));
function tapFx(x0,y0,col,sc=null){const now=performance.now(),[sx,sy]=scr(sc),ax=x0+sx,ay=y0+sy;
  /* Clicking quickly makes sparks last longer: 0.2s, then +0.2s per click, up to 4s. Each spark is up to 0.1s off that. A pause starts over. */
  chain=now-lastTap<700?Math.min(19,chain+1):0;lastTap=now;const sec=.2+.2*chain,quick=chain<2;
  if(edSc!==sc||now-edT>1200){EDG=new Map();EL=[];edSc=sc;edT=now;last0=null}
  const W=document.documentElement.clientWidth,win={x:sx+2,y:sy+2,w:W-4,h:innerHeight-4,rad:2,win:1,P:frame(W-4,innerHeight-4,2),c:null};
  const R0=Math.min(340,120+chain*30),near=!last0||now-last0.t>1200||last0.sc!==sc||Math.hypot(ax-last0.x,ay-last0.y)>R0*.4||R0>last0.R+60;
  if(near){last0={t:now,sc,x:ax,y:ay,R:R0};const top=scan(x0,y0,R0,sx,sy);if(top?.id==='dv')for(const R of [40,90])for(let i=0;i<6;i++){const a=i*1.047+R;probe(x0+Math.cos(a)*R,y0+Math.sin(a)*R,sx,sy)}}
  const at=document.elementFromPoint(x0,y0),pipHit=!!at?.closest('.ms,.mn')||!!at?.closest('.chip')?.querySelector('.ms'),own=col?[...col].map(k=>TAPC[k]):(at&&tint(at))||['#ffd98a'],c=own[0],spin=rnd(1.8,3.2)*(Math.random()<.5?-1:1);
  add({life:quick?17:28,draw(p,u){const [a,b]=scr(sc),e=1-(1-u)**3;fc.globalCompositeOperation='lighter';fc.translate(ax-a,ay-b);fc.rotate(e*spin);fc.strokeStyle=c;fc.lineCap='round';
    for(let k=0;k<3;k++){fc.rotate(2.0944);fc.globalAlpha=(1-u)*.6;fc.lineWidth=1.5*(1-u)+.3;fc.beginPath();for(let i=0;i<=10;i++){const q=i/10*1.9,R=(5+e*20)*(.35+i/10*.75);fc.lineTo(Math.cos(q)*R,Math.sin(q)*R)}glowStroke(c,6)}
    fc.globalAlpha=(1-u)**1.5*DIM;fc.scale(.6+e*.5,.6+e*.5);fc.fillStyle='#fff';star4(8,.22);fc.fill()}});
  const N=Math.max(6,13-chain),a0=rnd(0,6.28);
  for(let i=0;i<N;i++){const a=a0+i/N*6.283+rnd(-.2,.2);let cc=any(own);
    if(!pipHit)look:for(const q of [16,34,56,82,112])for(const e of EL)if(e.c&&by(e,ax+Math.cos(a)*q,ay+Math.sin(a)*q,11)&&Math.abs(sdf(e,ax+Math.cos(a)*q,ay+Math.sin(a)*q))<11){cc=any(e.c);break look}
    SP.push({t:0,life:(sec+rnd(-.1,.1))*60,ax,ay,bx:ax,by:ay,a,v:quick?rnd(4.6,7.6):rnd(3.4,5.8),wa:rnd(0,6.28),R:rnd(4,9),w:rnd(.2,.36)*(Math.random()<.5?-1:1),ph:rnd(0,6.28),sp:rnd(.1,.26)*(Math.random()<.5?-1:1),c:cc,wild:i%4===0,sc,win,on:null,off:null,cool:quick?1.5:7,n:rnd(2,10),tr:[]})}
  for(let i=0,x=SP.length-MAXSP;i<x;i++)SP[i].life=Math.min(SP[i].life,SP[i].t+14);
  fxStart()}
function grab(p,e,d){let b=1e9;const st=Math.max(3,e.P.L/300);for(let s=0;s<=e.P.L;s+=st){const [x,y]=e.P.at(s),q=(e.x+x-p.bx)**2+(e.y+y-p.by)**2;if(q<b){b=q;p.s=s}}
  const [x1,y1,nx,ny]=e.P.at(p.s),[x2,y2]=e.P.at(Math.min(p.s+2,e.P.L)),tx=x2-x1,ty=y2-y1,side=(p.bx-p.ax)*tx+(p.by-p.ay)*ty;
  p.dir=Math.abs(side)<8?(Math.random()<.5?-1:1):Math.sign(side);p.v=Math.max(p.v*1.15,rnd(2.4,3.8));p.o=(p.bx-e.x-x1)*nx+(p.by-e.y-y1)*ny;p.go=e.win||e.open?1e9:Math.min(e.P.L*rnd(.22,.46),rnd(260,520));if(e.c&&!(e.c.includes(p.c)))p.c=any(e.c);p.on=e}
function sparks(){probes=0;let w=0;for(const p of SP){p.t+=FD;if(p.t>p.life)continue;SP[w++]=p;
  /* On a slow frame, take several small steps so trails stay curved. */
  const F=FD,n=Math.min(4,Math.max(1,Math.ceil(F/1.6)));FD=F/n;for(let i=1;i<=n;i++)move(p,i===n);FD=F}SP.length=w}
function move(p,last){const [sx,sy]=scr(p.sc),u=p.t/p.life,e=p.on;p.ph+=p.w*FD;let X,Y;
  if(e){p.s+=p.dir*p.v*FD;p.go-=p.v*FD;p.v=Math.max(1.9,p.v*.99**FD);p.o*=.85**FD;const end=e.open&&(p.s<0||p.s>e.P.L),[x,y,nx,ny]=e.P.at(p.s);
    p.bx=e.x+x+nx*p.o;p.by=e.y+y+ny*p.o;const k=Math.sin(p.ph)*p.R*.75;X=p.bx+nx*k-ny*Math.cos(p.ph)*2;Y=p.by+ny*k+nx*Math.cos(p.ph)*2;
    if(end||p.go<0){p.on=null;p.off=e;p.cool=12;{const out=Math.atan2(p.by-p.ay,p.bx-p.ax);p.a=end?Math.atan2(nx*p.dir,-ny*p.dir)+rnd(-.5,.5):(Math.cos(Math.atan2(ny,nx)-out)<0?out:Math.atan2(ny,nx))+rnd(-.5,.5)};p.v=Math.max(p.v,rnd(2.4,3.6))}}
  else{const out=Math.atan2(p.by-p.ay,p.bx-p.ax);p.wa+=.05*FD;p.a+=Math.sin(p.wa)*.03*FD;if(p.t>4)p.a+=turnTo(p.a,out)*.05*FD;p.v=Math.max(1.8,p.v*.978**FD);p.cool-=FD;p.n-=FD;
    if(p.n<0&&p.life>45&&probes<2){probes++;p.n=16;probe(p.bx-sx+Math.cos(p.a)*30,p.by-sy+Math.sin(p.a)*30,sx,sy)}
    if(p.cool<0){let q=null,m=42;if(!p.wild)for(const k of EL){if(k===p.off||!by(k,p.bx,p.by,m))continue;const d=Math.abs(sdf(k,p.bx,p.by));if(d<m){m=d;q=k}}const dw=Math.abs(sdf(p.win,p.bx,p.by));if(dw<m||sdf(p.win,p.bx,p.by)>0){m=dw;q=p.win}
      if(q){const d=sdf(q,p.bx,p.by),g=-Math.sign(d)||1,to=Math.atan2(g*(sdf(q,p.bx,p.by+1)-sdf(q,p.bx,p.by-1)),g*(sdf(q,p.bx+1,p.by)-sdf(q,p.bx-1,p.by)));
        if(Math.cos(to-out)>-.25||q.win){p.a+=turnTo(p.a,to)*Math.min(1,(p.life<30?.24:.13)*FD);if(m<Math.max(5,p.v)||(q.win&&d>0))grab(p,q,d)}}}
    p.bx+=Math.cos(p.a)*p.v*FD;p.by+=Math.sin(p.a)*p.v*FD;const R=p.R*Math.min(1,p.t/12);X=p.bx+Math.cos(p.ph)*R;Y=p.by+Math.sin(p.ph)*R}
  const T=p.tr;T.push(X,Y);if(T.length>34)T.splice(0,2);if(!last)return;
  const f=(u<.6?1:1-(u-.6)/.4)*DIM,n=T.length/2;fc.save();fc.translate(-sx,-sy);fc.globalCompositeOperation='lighter';fc.strokeStyle=p.c;fc.lineCap=fc.lineJoin='round';
  for(let k=0;k<3;k++){const i0=Math.floor(n*k/3),i1=Math.min(n-1,Math.floor(n*(k+1)/3)),z=(k+1)/3;if(i1<=i0)continue;fc.beginPath();for(let i=i0;i<=i1;i++)fc.lineTo(T[i*2],T[i*2+1]);if(k===2){fc.globalAlpha=f*.18;fc.lineWidth=5.5;fc.stroke()}fc.globalAlpha=f*z*z*.85;fc.lineWidth=1.7*z;fc.stroke()}
  fc.globalAlpha=f*.6;glowDot(X,Y,7,p.c);fc.translate(X,Y);fc.rotate(p.t*p.sp);fc.fillStyle=p.c;fc.globalAlpha=f;star4(4.8,.28);fc.fill();fc.fillStyle='#fff';fc.globalAlpha=f*.75;star4(2.7,.3);fc.fill();fc.restore()}
return {fx,tapFx,scr};
})();
