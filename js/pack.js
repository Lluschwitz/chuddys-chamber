/* The Deck Picker's booster pack, drawn on one canvas.
   Still: a foil wrapper whose light follows the mouse. Opening: the top tears from left to right, by a click or by dragging.
   Light in the commander's colors leaks out as it tears, the strip snaps off, and one card rises out as a dark shape and lights up.
   Nothing is drawn while nothing moves. */
const PACK=(()=>{
const PW=248,PH=392,TY=48,CR=24,M=44,MT=190,CW=232,CH=CW*680/488,GW=124,GH=196;
const reduce=matchMedia('(prefers-reduced-motion:reduce)').matches;
const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v)),mix=(a,b,t)=>a+(b-a)*t,ease=t=>t<.5?4*t*t*t:1-(-2*t+2)**3/2,out=t=>1-(1-t)**3,seg=(t,a,b)=>clamp((t-a)/(b-a));
let seed=11;const rnd=()=>{seed=seed*16807%2147483647;return seed/2147483647};
const rgba=(h,a)=>`rgba(${parseInt(h.slice(1,3),16)},${parseInt(h.slice(3,5),16)},${parseInt(h.slice(5,7),16)},${a})`;
const make=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c};

/* ---------- FOIL ----------
   A height map of the wrapper: puffed in the middle, gathered at the sealed ends, a few creases. Light falls on its slopes. */
let NX=null,NY=null;
function relief(){const h=new Float32Array(GW*GH),cr=Array.from({length:13},()=>({x:rnd()*PW,y:CR+rnd()*(PH-2*CR),a:rnd()*Math.PI,l:34+rnd()*80,w:2.2+rnd()*4,k:(rnd()-.35)*2.6})),ph=Array.from({length:12},()=>rnd()*7);
  for(let j=0;j<GH;j++)for(let i=0;i<GW;i++){const x=i*2,y=j*2,u=clamp(x/PW,.004,.996),v=clamp((y-CR)/(PH-2*CR),.002,.998);
    let z=17*Math.sin(Math.PI*u)**.42*Math.sin(Math.PI*v)**.3+1.3*Math.sin(x*.031+ph[0])*Math.cos(y*.023+ph[1])+.8*Math.sin(x*.05-y*.043+ph[2]);
    for(const [d,o] of [[Math.max(0,y-CR),3],[Math.max(0,PH-CR-y),6]]){const f=Math.exp(-d/30);if(f>.02)z+=f*.8*(1.7*Math.sin(x*.21+ph[o]+Math.sin(d*.05)*.8)+1.1*Math.sin(x*.37+ph[o+1])+.7*Math.sin(x*.59+ph[o+2]+d*.04))}
    for(const c of cr){const dx=x-c.x,dy=y-c.y,al=dx*Math.cos(c.a)+dy*Math.sin(c.a),ac=-dx*Math.sin(c.a)+dy*Math.cos(c.a)+al*al*.0016;if(Math.abs(al)<c.l*2&&Math.abs(ac)<c.w*4)z+=c.k*Math.exp(-((ac/c.w)**2)-(al/c.l)**2)}
    h[j*GW+i]=z}
  NX=new Float32Array(GW*GH);NY=new Float32Array(GW*GH);
  for(let j=0;j<GH;j++)for(let i=0;i<GW;i++){const a=j*GW,l=h[a+Math.max(0,i-1)],r=h[a+Math.min(GW-1,i+1)],t=h[Math.max(0,j-1)*GW+i],b=h[Math.min(GH-1,j+1)*GW+i],nx=(l-r)/4,ny=(t-b)/4,n=1/Math.hypot(nx,ny,1);NX[a+i]=nx*n;NY[a+i]=ny*n}}
const shadeC=make(GW,GH),glossC=make(GW,GH),sa=shadeC.getContext('2d'),ga=glossC.getContext('2d'),AD=sa.createImageData(GW,GH),BD=ga.createImageData(GW,GH);
/* Shadows and highlights for a light at (lx, ly), each from -1 to 1 across the pack. */
function relight(lx,ly){const p=AD.data,q=BD.data;
  for(let j=0,k=0;j<GH;j++)for(let i=0;i<GW;i++,k++){const nx=NX[k],ny=NY[k],nz=Math.sqrt(Math.max(0,1-nx*nx-ny*ny)),dx=lx-(i/GW*2-1),dy=(ly-(j/GH*2-1))*1.5,n=1/Math.hypot(dx,dy,1.5),d=(nx*dx+ny*dy+nz*1.5)*n,
      hx=dx*n,hy=dy*n,hz=1.5*n+1,hn=1/Math.hypot(hx,hy,hz),s=Math.max(0,(nx*hx+ny*hy+nz*hz)*hn),s2=s*s,s4=s2*s2,s8=s4*s4,s32=s8*s8*s8*s8,tight=s32*s32,o=k*4;
    p[o]=8;p[o+1]=4;p[o+2]=26;p[o+3]=clamp((.9-d)*.95,0,.56)*255;
    const t=(nx*1.9+ny*1.3+i/GW*.35+j/GH*.5+lx*.25)*6.283,sheen=s8*.17,w=tight*.5;
    q[o]=255*Math.min(1,(.55+.45*Math.cos(t))*sheen+w);q[o+1]=255*Math.min(1,(.55+.45*Math.cos(t-2.1))*sheen+w);q[o+2]=255*Math.min(1,(.6+.4*Math.cos(t-4.2))*sheen+w);q[o+3]=255}
  sa.putImageData(AD,0,0);ga.putImageData(BD,0,0)}

/* ---------- WRAPPER ---------- */
let el,cv,c,dpr=1,W=0,H=0,tex=null,skin=null,mask=null,strip=null,body=null,jag=[],face=null,ready=false,near=false,L=[-.45,-.6],LT=[-.45,-.6];
function outline(g){g.beginPath();for(let x=0;x<=PW;x+=4)g.lineTo(x,(x/4)%2?3:0);for(let y=0;y<=PH;y+=14)g.lineTo(PW-1.4-1.4*Math.sin(y/PH*Math.PI),clamp(y,3,PH-3));for(let x=PW;x>=0;x-=4)g.lineTo(x,PH-((x/4)%2?3:0));for(let y=PH;y>=0;y-=14)g.lineTo(1.4+1.4*Math.sin(y/PH*Math.PI),clamp(y,3,PH-3));g.closePath()}
const load=src=>new Promise(r=>{const i=new Image();i.onload=()=>i.decode().catch(()=>{}).then(()=>r(i));i.onerror=()=>r(null);i.src=src});
const glyph=k=>{const i=document.createElement('i');i.className='ms ms-'+k;document.body.append(i);const v=getComputedStyle(i,'::before').content;i.remove();return /^["'].["']$/u.test(v)?v[1]:''};
/* The symbols come from a style sheet that loads after the page. Wait for it, but not for long. */
const sheets=new Promise(r=>{document.readyState==='complete'?r():addEventListener('load',r,{once:true});setTimeout(r,4000)});
async function paint(){const f=face;if(!f||!near)return;await sheets;if(f!==face)return;const [img]=await Promise.all([load(f.art),document.fonts.load('800 40px Eczar').catch(()=>{}),document.fonts.load('600 13px Figtree').catch(()=>{}),document.fonts.load('20px Mana').catch(()=>{})]);if(f!==face)return;
  if(!NX)relief();const t=make(PW*dpr,PH*dpr),g=t.getContext('2d');g.scale(dpr,dpr);outline(g);g.clip();
  g.fillStyle='#17102f';g.fillRect(0,0,PW,PH);
  if(img){const ih=PH-2*CR-46,k=Math.max(PW/img.width,ih/img.height),w=img.width*k,h=img.height*k;g.drawImage(img,(PW-w)/2,CR+8+(ih-h)*.25,w,h)}
  const wash=(y0,y1,a,b)=>{const q=g.createLinearGradient(0,y0,0,y1);q.addColorStop(0,a);q.addColorStop(1,b);g.fillStyle=q;g.fillRect(0,Math.min(y0,y1),PW,Math.abs(y1-y0))};
  wash(CR+8,CR+88,'#120b28','#120b2800');wash(PH-170,PH-88,'#120b2800','#120b28f2');g.fillStyle='#120b28f2';g.fillRect(0,PH-88.5,PW,90);
  for(const [x,col] of [[0,f.a],[PW,f.b]]){const q=g.createRadialGradient(x,PH-60,0,x,PH-60,200);q.addColorStop(0,rgba(col,.5));q.addColorStop(1,rgba(col,0));g.fillStyle=q;g.fillRect(0,0,PW,PH)}
  /* sealed ends */
  for(const y of [0,PH-CR]){g.fillStyle='#241a4d';g.fillRect(0,y,PW,CR);for(let x=0;x<PW;x+=4){g.fillStyle='#ffffff30';g.fillRect(x,y,1.3,CR);g.fillStyle='#0006';g.fillRect(x+1.9,y,1.5,CR)}}
  g.fillStyle='#ffcf6b';g.fillRect(0,CR,PW,1.2);g.fillRect(0,PH-CR-1.2,PW,1.2);
  /* title */
  g.textAlign='center';g.textBaseline='alphabetic';const word=(s,y,px)=>{g.font=`800 ${px}px Eczar,Georgia,serif`;g.lineJoin='round';g.lineWidth=7;g.strokeStyle='#120b28';g.strokeText(s,PW/2,y);const q=g.createLinearGradient(0,y-px*.72,0,y);q.addColorStop(0,'#fffdf4');q.addColorStop(.45,'#ffdf97');q.addColorStop(.52,'#d8923a');q.addColorStop(1,'#ffe9b4');g.fillStyle=q;g.fillText(s,PW/2,y)};
  word("Chuddy's",PH-116,46);word('Chamber',PH-79,46);
  g.font='600 12.5px Figtree,sans-serif';g.fillStyle='#fff';g.fillText(f.label,PW/2,PH-44);
  /* the five colors on a gold line; the chosen ones are lit */
  const cy=CR+24;g.fillStyle='#ffcf6b99';g.fillRect(34,cy-.5,PW-68,1);[...'WUBRG'].forEach((k,i)=>{const x=PW/2+(i-2)*30,on=!f.on.length||f.on.includes(k);g.beginPath();g.arc(x,cy,10.5,0,7);g.fillStyle=on?f.mc[k]:'#2a2150';g.fill();g.lineWidth=1.2;g.strokeStyle='#ffcf6b';g.stroke();const ch=glyph(k.toLowerCase());if(ch){g.font='14px Mana';g.fillStyle=on?'#160d2c':'#8d84b5';g.textBaseline='middle';g.fillText(ch,x,cy+.5);g.textBaseline='alphabetic'}});
  tex=t;relight(...L);dress();ready=true;if(!run)draw(rest);cv.dataset.ready=''}
/* The wrapper with its light, then the two parts it tears into. */
function dress(){if(!tex)return;if(!skin||skin.width!==tex.width)skin=make(tex.width,tex.height);const g=skin.getContext('2d');g.clearRect(0,0,skin.width,skin.height);g.drawImage(tex,0,0);g.imageSmoothingQuality='high';g.globalCompositeOperation='source-atop';g.drawImage(shadeC,0,0,skin.width,skin.height);
  /* highlights add light, but only on the wrapper */
  if(!mask||mask.width!==GW){mask=make(GW,GH);mask.getContext('2d').drawImage(tex,0,0,GW,GH)}const q=glossC.getContext('2d');q.globalCompositeOperation='destination-in';q.drawImage(mask,0,0);q.globalCompositeOperation='source-over';g.globalCompositeOperation='lighter';g.drawImage(glossC,0,0,skin.width,skin.height);g.globalCompositeOperation='source-over'}
function cut(){seed=23;let v=0;jag=Array.from({length:PW/2+1},(_,i)=>{v=v*.8+(rnd()-.5)*2.6;return TY+v+(i%2?1.1:-1.1)});const part=top=>{const p=make(skin.width,skin.height),g=p.getContext('2d');g.scale(dpr,dpr);g.beginPath();g.moveTo(-2,top?-2:PH+2);jag.forEach((y,i)=>g.lineTo(i*2,y));g.lineTo(PW+2,top?-2:PH+2);g.closePath();g.clip();g.drawImage(skin,0,0,PW,PH);return p};strip=part(true);body=part(false)}

/* ---------- ONE FRAME ----------
   p: how far it is torn. leak: light. fly: the strip leaving. by, ba: the wrapper dropping away. card, dark, flash: the card. */
const rest={p:0,leak:0,fly:0,by:0,ba:1,x:0,rot:0,k:1,card:null,dark:1,flash:0};let cols=['#ffcf6b'],img=null,rays=[],bits=[],clock=0;
const col=i=>cols[i%cols.length];
function draw(s){if(!c||!skin)return;c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,W,H);c.translate(W/2+s.x,(H-MT-M)/2+MT);c.rotate(s.rot);c.scale(s.k,s.k);c.translate(-PW/2,-PH/2);
  const glow=(x,y,r,h,a)=>{if(a<=0)return;const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,rgba(h,a));g.addColorStop(1,rgba(h,0));c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2)},tx=s.p*PW;
  /* behind */
  glow(PW/2,PH/2,250,face.a,.2*s.ba);if(s.leak)cols.forEach((h,i)=>glow(PW*(i+1)/(cols.length+1),TY+(s.card?s.card.y*.6:0),190,h,.34*s.leak));
  if(s.p>0&&s.ba>0){c.globalAlpha=s.ba;c.fillStyle='#0a0618';c.beginPath();c.moveTo(1.5,TY+16+s.by);c.quadraticCurveTo(PW/2,TY-13+s.by,PW-1.5,TY+16+s.by);c.lineTo(PW-3,TY+90+s.by);c.lineTo(3,TY+90+s.by);c.fill();c.globalAlpha=1}
  if(s.leak&&s.p>0){c.globalCompositeOperation='lighter';for(const r of rays){const x=r.u*PW;if(x>tx)continue;const y=TY+4+s.by*.3,h=r.h*(50+250*s.leak)*(.78+.22*Math.sin(clock*r.f+r.q)),lean=(r.u-.5)*h*.75,g=c.createLinearGradient(x,y,x+lean,y-h);g.addColorStop(0,rgba(col(r.c),.5*s.leak));g.addColorStop(1,rgba(col(r.c),0));c.fillStyle=g;c.beginPath();c.moveTo(x-r.w,y);c.lineTo(x+r.w,y);c.lineTo(x+lean+r.w*2.6,y-h);c.lineTo(x+lean-r.w*2.6,y-h);c.fill()}c.globalCompositeOperation='source-over'}
  if(s.card&&img){const {y,k}=s.card,w=CW*k,h=CH*k,x=(PW-w)/2,Y=PH/2+y-h/2,R=w*.047,box=()=>{c.beginPath();c.roundRect?c.roundRect(x,Y,w,h,R):c.rect(x,Y,w,h)};
    if(s.dark>0){box();c.lineJoin='round';for(const [lw,a] of [[34,.05],[22,.08],[13,.13],[7,.24],[3,.8]]){const g=c.createLinearGradient(x,Y,x+w,Y+h);cols.forEach((q,i)=>g.addColorStop(cols.length>1?i/(cols.length-1):0,rgba(q,a*s.dark)));if(cols.length<2)g.addColorStop(1,rgba(cols[0],a*s.dark));c.strokeStyle=g;c.lineWidth=lw;c.stroke()}}
    c.save();box();c.clip();c.drawImage(img,x,Y,w,h);if(s.dark>0){c.fillStyle=`rgba(9,5,24,${s.dark*.985})`;c.fillRect(x,Y,w,h)}if(s.flash>0){c.fillStyle=`rgba(255,246,222,${s.flash})`;c.fillRect(x,Y,w,h)}c.restore()}
  /* the wrapper */
  if(s.p<=0){c.drawImage(skin,0,0,PW,PH);return}
  c.globalAlpha=s.ba;c.drawImage(body,0,s.by,PW,PH);
  /* bright torn edge */
  if(tx>2&&s.ba>0){c.lineJoin='round';c.beginPath();for(let i=0;i*2<=tx;i++)c.lineTo(i*2,jag[i]+s.by);c.strokeStyle='#f4ecff';c.lineWidth=1.6;c.stroke();if(s.leak){c.globalCompositeOperation='lighter';c.strokeStyle=rgba(col(0),.55*s.leak);c.lineWidth=7;c.stroke();c.strokeStyle=rgba('#fff3cf',.6*s.leak);c.lineWidth=2.6;c.stroke();c.globalCompositeOperation='source-over'}}
  c.globalAlpha=1;
  /* the strip: flat ahead of the tear, curling back on itself behind it */
  if(s.fly<1){c.save();if(s.fly>0){const t=s.fly;c.globalAlpha=1-seg(t,.55,1);c.translate(PW*.8+90*t,TY/2-190*t+250*t*t);c.rotate(1.9*t);c.translate(-PW*.8,-TY/2)}
    if(tx<PW)c.drawImage(strip,tx*dpr,0,(PW-tx)*dpr,(TY+8)*dpr,tx,0,PW-tx,TY+8);
    let x=tx,y=TY/2,th=0;const n=Math.floor(tx/2),A=c.globalAlpha;for(let i=0;i<n;i++){const sx=tx-(i+1)*2;th+=2/(36+i*.34);x-=2*Math.cos(th);y-=2*Math.sin(th);c.save();c.translate(x,y);c.rotate(th);c.drawImage(strip,sx*dpr,0,2.4*dpr,(TY+8)*dpr,-1.2,-TY/2,4.6,TY+8);const back=Math.cos(th);
      c.fillStyle=back<0?`rgba(196,188,226,${.2+.3*-back})`:`rgba(8,4,24,${.24*(1-back)})`;if(back<0||back<.97){c.fillRect(-1.2,-TY/2+2.5,4.4,TY-5)}c.restore();c.globalAlpha=A}
    c.restore()}
  if(s.p<1&&tx>2&&s.leak){c.globalCompositeOperation='lighter';glow(tx,TY,30,'#ffffff',.7);glow(tx,TY,64,col(1),.5);c.globalCompositeOperation='source-over'}
  for(const b of bits){c.save();c.globalAlpha=clamp(b.t*2.2);c.translate(b.x,b.y);c.rotate(b.r);c.fillStyle=b.h;c.fillRect(-b.s/2,-b.s/4,b.s,b.s/2);c.restore()}}

/* ---------- OPENING ---------- */
let run=false,raf=0,last=0,state={...rest},torn=0,want=0,auto=0,pend=null,hooks={},gen=0;
const spill=n=>{for(let i=0;i<n&&bits.length<110;i++)bits.push({x:torn*PW,y:TY,vx:(Math.random()-.62)*260,vy:-60-Math.random()*260,r:Math.random()*6,w:(Math.random()-.5)*14,s:2+Math.random()*4.5,t:.5+Math.random()*.7,h:Math.random()<.35?'#fff1c9':col(Math.floor(Math.random()*cols.length))})};
const fall=dt=>{for(const b of bits){b.x+=b.vx*dt;b.y+=b.vy*dt;b.vy+=620*dt;b.r+=b.w*dt;b.t-=dt}bits=bits.filter(b=>b.t>0)};
const begin=()=>{if(pend)return true;const d=hooks.begin?.();if(!d)return false;cols=d.cols;seed=5;rays=Array.from({length:26},(_,i)=>({u:clamp((i+.2+rnd()*.6)/26),h:.45+rnd()*.75,w:2+rnd()*6,f:3+rnd()*6,q:rnd()*6,c:i}));img=null;pend=load(d.src).then(i=>img=i);cut();return true};
/* The tear on a click: quick, then it catches, runs on, almost stops just before the end, and snaps. */
const KEYS=[[0,0],[.12,0],[.3,.3],[.42,.35],[.66,.7],[.94,.79],[1,1]],tear=t=>{for(let i=1;i<KEYS.length;i++)if(t<=KEYS[i][0]){const [a,b]=KEYS[i-1],[d,e]=KEYS[i];return mix(b,e,i===KEYS.length-1?((t-a)/(d-a))**2:ease((t-a)/(d-a))*.6+(t-a)/(d-a)*.4)}return 1};
function tick(now){if(!run)return;const dt=Math.min(.05,(now-last)/1000||0);last=now;clock+=dt;const before=torn;
  if(auto){auto+=dt/1.95;torn=Math.max(torn,tear(clamp(auto-1)))}else torn+=(want-torn)*Math.min(1,dt*16);
  const v=(torn-before)/Math.max(dt,.001);if(v>.05)spill(Math.random()<.7?Math.ceil(v*1.6):0);fall(dt);
  const a=auto?clamp(auto-1):0,amp=torn>0?.5+torn*1.6+(a>.66&&a<.94?2.2*seg(a,.66,.94):0):seg(a,0,.12)*1.2;Object.assign(state,rest,{p:torn,leak:torn?.18+.5*torn+.12*seg(a,.66,.94):0,k:1+.025*torn-.03*Math.sin(Math.PI*seg(a,0,.2)),x:Math.sin(clock*71)*amp*.6*(auto||v>.05?1:0),rot:Math.sin(clock*57)*amp*.0035*(auto||v>.05?1:0)});draw(state);
  if(torn>=.985||auto>=2)return snap();
  if(!auto&&Math.abs(want-torn)<.002&&!bits.length){run=false;draw(state);return}
  raf=requestAnimationFrame(tick)}
async function snap(){const g=gen;torn=1;hooks.lock?.();spill(60);const t0=performance.now();let hold=0;
  /* If the card's picture is still loading, the light stays on until it is here. */
  let late=false;pend.then(()=>late=true);
  const frame=now=>{if(g!==gen)return;const dt=Math.min(.05,(now-last)/1000||0);last=now;clock+=dt;fall(dt);let t=(now-t0)/1000-hold;if(!late&&t>.6){hold+=dt;t=.6}
    const up=ease(seg(t,.6,1.55)),down=ease(seg(t,1.45,2.05)),drop=seg(t,1.1,1.95),show=seg(t,2.15,2.5),end=seg(t,2.45,2.8),jolt=Math.exp(-t*9);
    Object.assign(state,rest,{p:1,fly:seg(t,0,.75),leak:mix(.8+.35*Math.exp(-t*5),0,end),k:mix(1.025+.05*jolt,1,seg(t,.2,.6)),x:Math.sin(clock*80)*5*jolt,by:430*drop*drop*drop,ba:1-seg(t,1.6,1.95),card:t>=.6?{y:mix(mix(34,-96,up),0,down),k:mix(.92,1,down)}:null,dark:1-show,flash:.75*Math.sin(Math.PI*seg(t,2.1,2.5))});draw(state);
    if(t<2.85)raf=requestAnimationFrame(frame);else{run=false;hooks.done?.()}};
  raf=requestAnimationFrame(frame)}
function go(){if(run)return;run=true;last=performance.now();raf=requestAnimationFrame(tick)}
function open(){if(auto||torn>=1||!ready||!begin())return;if(reduce){pend.then(()=>{hooks.lock?.();hide();hooks.done?.()});return}
  hooks.lock?.();auto=1;if(torn)while(tear(auto-1)<torn&&auto<2)auto+=.01;go()}
function hide(){if(c){c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,cv.width,cv.height)}}
function reset(){gen++;cancelAnimationFrame(raf);run=false;torn=want=auto=0;pend=img=null;bits=[];state={...rest};if(ready)draw(state)}

/* ---------- LIGHT AND TOUCH ---------- */
let lr=0;function glide(){lr=0;if(run||torn||!ready)return;const dx=LT[0]-L[0],dy=LT[1]-L[1];if(Math.hypot(dx,dy)<.012)return;L=[L[0]+dx*.2,L[1]+dy*.2];relight(...L);dress();draw(rest);lr=requestAnimationFrame(glide)}
const aim=(x,y)=>{LT=[x,y];if(!lr)lr=requestAnimationFrame(glide)};
function fit(){const r=el.parentNode;W=r.clientWidth+M*2;H=r.clientHeight+M+MT;const d=Math.min(2,devicePixelRatio||1);if(cv.width!==W*d||cv.height!==H*d){cv.width=W*d;cv.height=H*d;cv.style.width=W+'px';cv.style.height=H+'px'}const again=d!==dpr;dpr=d;if(again)paint();else if(ready&&!run&&!hooks.hidden?.())draw(state)}
function init(button,canvas,h){el=button;cv=canvas;c=cv.getContext('2d');hooks=h;fit();addEventListener('resize',()=>{clearTimeout(fit.t);fit.t=setTimeout(fit,150)});
  new IntersectionObserver((e,o)=>{if(e.some(x=>x.isIntersecting)){o.disconnect();near=true;paint()}},{rootMargin:'900px'}).observe(el);
  el.addEventListener('pointermove',e=>{if(e.pointerType==='touch'||down||reduce)return;const r=el.getBoundingClientRect(),x=(e.clientX-r.left)/r.width*2-1,y=(e.clientY-r.top)/r.height*2-1;aim(x*1.1,y*1.1);if(!torn&&!run)cv.style.transform=`perspective(900px) rotateX(${(-y*7).toFixed(2)}deg) rotateY(${(x*9).toFixed(2)}deg)`},{passive:true});
  el.addEventListener('pointerleave',()=>{aim(-.45,-.6);cv.style.transform=''});
  let down=null,moved=false;
  el.addEventListener('pointerdown',e=>{if(e.button>0)return;moved=false;down={x:e.clientX,from:torn}},{passive:true});
  addEventListener('pointermove',e=>{if(!down||auto||torn>=1||reduce)return;const dx=e.clientX-down.x;if(!moved&&Math.abs(dx)<8)return;if(!ready||!begin()){down=null;return}moved=true;cv.style.transform='';want=Math.max(want,clamp(down.from+dx/(PW*.86)));if(want>torn)go()},{passive:true});
  const up=()=>{if(!down)return;down=null;if(moved&&want>.62)open();else if(moved)hooks.partly?.()};addEventListener('pointerup',up,{passive:true});addEventListener('pointercancel',up,{passive:true});
  el.addEventListener('click',e=>{if(moved&&e.detail){moved=false;return}cv.style.transform='';open()})}
return {init,open,reset,hide,look(f){face=f;paint()}}})();
