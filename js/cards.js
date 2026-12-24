/* Shared building blocks, used by the site (js/app.js) and the lab (lab/).
   UI.deck(d)      the one way a deck is drawn. A deck never looks like a single card.
   UI.card(id)     the one way a real card is drawn. Always clickable (data-card) to view it bigger.
   UI.timeline(d)  a deck's games in order.
   UI.foil         GPU foil on whichever real card is being touched. */
const UI=(()=>{
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const MC={W:'#fbe9b7',U:'#4fa8ff',B:'#b388ff',R:'#ff5a3c',G:'#3fd17a',C:'#cfc8e2'};
const MN={W:'White',U:'Blue',B:'Black',R:'Red',G:'Green',C:'Colorless'};
const EDGE={W:['#d9cda4','#8d8260'],U:['#2f73bd','#123561'],B:['#54475f','#1d1724'],R:['#b8432a','#5c1a0e'],G:['#2f8a50','#123f24'],C:['#918da0','#4b4857']};
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
const orbs=c=>[...c].map(k=>`<i class="ms ms-${k.toLowerCase()} ms-cost ms-shadow" role="img" aria-label="${MN[k]}"></i>`).join('');
const sig=c=>{const cs=[...c].map(k=>MC[k]);const a=cs[0],b=cs[1]||cs[0],d=cs[2]||b;
  return `--sig:radial-gradient(circle at 25% 30%,${a}cc,transparent 55%),radial-gradient(circle at 80% 70%,${b}bb,transparent 55%),radial-gradient(circle at 50% 110%,${d}99,transparent 60%),#140f2b;--glow:${a}88;--rim:linear-gradient(135deg,${cs.join(',')}${cs.length<2?','+a+'55':''})`};
const edge=c=>{const k=[...c],hi=k.map(x=>EDGE[x][0]),lo=k.map(x=>EDGE[x][1]);const g=(a,h)=>a.length>1?`linear-gradient(${h},${a.join(',')})`:`linear-gradient(${a[0]},${a[0]})`;return `--top:${g(hi,'90deg')};--side:${g(lo,'180deg')}`};
const BASE=window.ASSET_BASE||'';
/* A deck's commanders. The second of a pair is "{deck id}-2". */
const leads=id=>typeof ART_META!=='undefined'&&ART_META[id+'-2']?[String(id),id+'-2']:[String(id)];
const cardName=id=>(typeof ART_META!=='undefined'&&ART_META[id]||[''])[0]||'commander';

/* ---------- FOCUS ----------
   A clicked button lets go of the keyboard: no gold frame stays on it, and Space or Enter does not press it again.
   With the Tab key everything still shows where you are. focus(el) is for windows that open: it only matters with Tab. */
let keys=false;const letGo=()=>{const a=document.activeElement;if(!keys&&a&&a!==document.body&&!a.matches('input:not([type=checkbox]),select,textarea,[tabindex="-1"]'))a.blur()},focus=el=>{if(keys)el?.focus({preventScroll:true})};
addEventListener('pointerdown',()=>keys=false,{capture:true,passive:true});
addEventListener('keydown',e=>{if(e.key==='Tab'||e.target.matches?.('select'))keys=true},true);
addEventListener('click',()=>{letGo();setTimeout(letGo)},true);addEventListener('pointerup',()=>setTimeout(letGo),{passive:true});
addEventListener('change',e=>{if(!keys&&e.target.matches?.('select'))e.target.blur()});

/* ---------- DATES ----------
   The one way a date is shown: a small calendar tab. The year appears only when it is not this year. */
const day=s=>{const [m,d,y]=String(s).split('/').map(Number);return new Date(y,m-1,d)};
const MO=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const dateText=s=>{const d=s instanceof Date?s:day(s);return isNaN(d)?String(s):`${MO[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`};
const date=s=>{const d=s instanceof Date?s:day(s);if(isNaN(d))return esc(s);const y=d.getFullYear(),p=n=>String(n).padStart(2,'0');
  return `<time class="dt" datetime="${y}-${p(d.getMonth()+1)}-${p(d.getDate())}" title="${d.toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric',year:'numeric'})}"><b>${MO[d.getMonth()]}</b><i>${d.getDate()}</i>${y!==new Date().getFullYear()?`<small>${y}</small>`:''}</time>`};

/* ---------- PLACEMENT ----------
   The one way a finish is shown. Never mention how many players there were: the sheet does not track it. */
const ORD=['','1st','2nd','3rd','4th'];
const placeText=n=>ORD[n]||'';
const place=n=>ORD[n]?`<span class="pl pl-${n}">${ORD[n]}</span>`:'';

/* ---------- REAL CARD ---------- */
/* id: a deck id (its commander's own scan), or a card from a deck list: {name, uid}.
   focus: the big view, which is not a button because there is nothing bigger to open. */
const shot=(c,size='normal')=>typeof c==='object'?`https://cards.scryfall.io/${size}/front/${c.uid[0]}/${c.uid[1]}/${c.uid}.jpg`:`${BASE}art/card/${c}.jpg`;
const card=(id,col,{lazy=false,focus=false,extra=''}={})=>{const o=typeof id==='object',plain=o&&id.type!=='Commander'?' data-plain':'',n=esc(o?id.name:cardName(id)),img=(size,at='')=>`<img ${at} ${lazy?'data-src':'src'}="${shot(id,size)}" alt="${n}" decoding="async" draggable="false"${o?' crossorigin="anonymous"':''}>`;
  return focus?`<div class="rc focus"${plain} data-col="${col}"${o?` style="background-image:url(${shot(id)})"`:''}>${img('large')}</div>`
   :`<button type="button" class="rc"${plain} ${o?`data-i="${id.i}"`:`data-card="${id}"`} data-col="${col}" aria-label="View ${n} bigger">${o?`<span class="rc-n">${n}</span>`:''}${img('normal',o?'loading="lazy"':'')}${extra}</button>`};

/* ---------- DECK ---------- */
let look='box'; /* box | tome | mat. Compare them in the lab. */
const record=d=>d.games.length?`<span class="rec"><span class="w">${d.w}W</span> · ${d.l}L</span>`:'<span class="rec new">No games yet</span>';
/* mini: a small box to put beside a deck's name. No card inside, and it opens the deck like any other box. */
function deck(d,{open=false,info=true,mini=false,style=look,tag='',delay=0}={}){
  if(mini){info=false;delay=-1}
  const art=`<img src="${BASE}art/${mini?'':'hd/'}${d.id}.jpg" alt="" loading="lazy" draggable="false">`;
  return `<article class="dk dk-${style}${open?' open':''}${mini?' dk-mini':''}"${mini?' aria-hidden="true"':''} data-id="${d.id}" data-col="${d.col}" style="${sig(d.col)};${edge(d.col)};${delay<0?'animation:none':`animation-delay:${delay}ms`}">
  <div class="dk-obj"><i class="dk-in"></i>${mini?'':`<div class="dk-slot">${card(d.id,d.col,{lazy:!open})}</div>`}
   <i class="dk-edge"></i><div class="dk-body"><div class="dk-front">${art}</div><i class="dk-side"></i>${mini?'':`<span class="dk-pips">${orbs(d.col)}</span>`}</div>
   <div class="dk-lid"><div class="dk-front">${art}</div><i class="dk-side"></i><i class="dk-top"></i></div></div>
  ${info?`<div class="dk-info">${tag?`<span class="dk-tag">${[].concat(tag).map(t=>`<span>${esc(t)}</span>`).join('<i> · </i>')}</span>`:''}<button type="button" class="dk-name" data-id="${d.id}">${esc(d.name)}</button>${record(d)}</div>`:''}</article>`}
/* The card inside a closed deck loads the first time the deck is hovered or focused. */
const wake=e=>{const k=e.target.closest?.('.dk');k?.querySelectorAll('img[data-src]').forEach(i=>{i.src=i.dataset.src;i.removeAttribute('data-src')})};
document.addEventListener('pointerover',wake,{passive:true});document.addEventListener('focusin',wake);

/* ---------- DECK TIMELINE ---------- */
/* One line of facts worth knowing: the current streak, the fastest win, or the best finish without a win. */
function facts(d){const g=d.games,n=g.length;if(n<2)return '';const out=[],last=g[n-1].win;let k=0;for(let i=n-1;i>=0&&g[i].win===last;i--)k++;
  if(k>1)out.push(`${last?'Won':'Lost'} the last ${k}`);
  const w=g.filter(x=>x.win&&x.turns);if(w.length)out.push(`Fastest win: turn ${Math.min(...w.map(x=>x.turns))}`);else out.push(`Best finish: ${ORD[Math.min(...g.map(x=>x.place||4))]}`);
  return out.join(' · ')}
/* The one way a game's details are shown. full also shows what he wrote in parentheses about how it felt. */
function game(g,full){const m=/^([^(]*)(?:\(([^]*?)\)?\s*)?$/.exec(g.sat)||[],feel=(m[1]||'').trim()||(full?'':g.sat),more=full&&m[2]?m[2].trim():'';
  return `<div class="tl-h">${date(g.date)}${place(g.place)}</div><div class="tl-m"><span>${g.turns} turns</span>${feel?`<span>${esc(feel)}</span>`:''}</div>${g.why?`<p>${esc(g.why)}</p>`:''}${more?`<p>${esc(more[0].toUpperCase()+more.slice(1))}</p>`:''}`}
function timeline(d,{newest=true}={}){
  if(!d.games.length)return '<p class="tl-none">No games logged yet.</p>';
  const out=d.games.map(g=>`<li class="tl-g ${g.win?'w':'l'}"><i class="tl-n" aria-hidden="true"></i>${game(g)}</li>`);
  if(newest)out.reverse();const f=facts(d);
  return `${f?`<p class="tl-sum">${f}</p>`:''}<ol class="tline">${out.join('')}</ol>`}

/* ---------- FOIL ----------
   One small WebGL canvas for the whole page. It sits on the card being touched, draws only while
   something is moving, and goes away afterwards. With no WebGL the plain card image just stays. */
const foil=(()=>{
  const PAT={mana:0,rainbow:1,etched:2,galaxy:3,cracked:4};
  const NAMES={mana:'Mana',rainbow:'Rainbow',etched:'Etched',galaxy:'Galaxy',cracked:'Cracked ice',none:'No foil'};
  /* pattern: commanders. other: every other card, which has no foil and does not tilt unless he picks one for them. */
  const opts={pattern:'mana',other:'none',strength:.8,scale:1,sparkle:.6,tilt:12};try{const v=localStorage.getItem('foil');const w=localStorage.getItem('foil-other');if(!location.search.includes('test')){if(NAMES[v])opts.pattern=v;if(NAMES[w])opts.other=w}}catch{}
  const plainOf=el=>!!el?.hasAttribute('data-plain'),patOf=el=>el.foilOpts?.pattern||(plainOf(el)?opts.other:opts.pattern);let want=null; /* the card on show, foiled or not */
  let peek=null; /* pattern being previewed from the picker */
  const VS='attribute vec2 a;varying vec2 v;void main(){v=vec2(a.x*.5+.5,.5-a.y*.5);gl_Position=vec4(a,0.,1.);}';
  const FS=`precision highp float;varying vec2 v;uniform sampler2D t;uniform vec2 p,px;uniform vec3 c1,c2;uniform float on,st,sc,sp;uniform int pt;
float h(vec2 q){q=fract(q*vec2(123.34,456.21));q+=dot(q,q+45.32);return fract(q.x*q.y);}
float n(vec2 q){vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 q){return n(q)*.55+n(q*2.1+7.)*.3+n(q*4.3+3.)*.15;}
vec3 rb(float x){return .5+.5*cos(6.2832*(x+vec3(0.,.33,.67)));}
float L(vec2 q){return dot(texture2D(t,q).rgb,vec3(.3,.59,.11));}
void main(){vec3 b=texture2D(t,v).rgb;float l=dot(b,vec3(.3,.59,.11)),mx=max(b.r,max(b.g,b.b)),sa=mx>0.?(mx-min(b.r,min(b.g,b.b)))/mx:0.;
 vec2 q=vec2(v.x,v.y*1.4);float ph=(q.x*.8+q.y*.6)*1.6*sc+dot(p,vec2(.55,.45));vec3 f;float m=1.;
 if(pt==0){float w=ph+fb(q*3.*sc)*.35;float k=.5+.5*sin(6.2832*w);f=mix(c1,c2,smoothstep(.25,.75,k))*(.35+.9*pow(.5+.5*sin(6.2832*w*1.7+1.),2.))+rb(w*1.2)*.22;}
 else if(pt==1){f=rb(ph*1.3)*(.55+.45*sin(6.2832*ph*2.2));}
 else if(pt==2){vec2 g=vec2(L(v+vec2(px.x*2.,0.))-L(v-vec2(px.x*2.,0.)),L(v+vec2(0.,px.y*2.))-L(v-vec2(0.,px.y*2.)));float e=length(g);float a=dot(normalize(g+1e-4),normalize(p+vec2(.01,.3)));f=mix(rb(ph+a*.35),mix(c1,c2,.5+.5*a),.4)*(.25+.75*max(a,0.));m=smoothstep(.02,.22,e)*1.9+.15;}
 else if(pt==3){vec2 z=q*2.4*sc;float a=fb(z+vec2(fb(z+p*.4),fb(z+4.-p*.3))*1.6);f=mix(mix(c1,c2,a),rb(a*1.6+ph*.4),.5)*smoothstep(.28,.8,a)*1.5;}
 else{vec2 z=q*7.*sc,i=floor(z),r=fract(z);float d1=9.,d2=9.,id=0.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 o=vec2(float(x),float(y));vec2 k=o+vec2(h(i+o),h(i+o+9.))-r;float d=dot(k,k);if(d<d1){d2=d1;d1=d;id=h(i+o+3.);}else if(d<d2)d2=d;}
  f=mix(rb(id+ph*.9),mix(c1,c2,id),.35)*(.3+.9*pow(.5+.5*sin(6.2832*(id+dot(p,vec2(1.1,.8)))),2.))+(1.-smoothstep(0.,.05,sqrt(d2)-sqrt(d1)))*.25;}
 vec2 s=v/px/3.2,si=floor(s);float r=h(si),gl=pow(max(0.,sin(6.2832*(r+dot(p,vec2(1.3,1.7))*(.6+r)))),24.)*step(.86,h(si+5.))*(1.-smoothstep(.15,.5,length(fract(s)-.5)));
 float mask=m*mix(.35,1.,smoothstep(.04,.45,l))*mix(.32,1.,smoothstep(.06,.4,sa));
 vec3 o=b+f*mask*st*.62*(1.-b*.55)+gl*sp*mask*mix(vec3(1.),f+.4,.4)*1.3;
 float gr=1.-smoothstep(0.,.85,distance(vec2(v.x,v.y*1.4),vec2(.5+p.x*.5,.7+p.y*.7)));o+=gr*.16*st;o*=1.-.1*st*(1.-gr);
 gl_FragColor=vec4(mix(b,o,on),1.);}`;
  let cv,gl,U={},ok=null,cur=null,raf=0,tT=0,held=false,sweep=0;const TX=new Map();
  const s={x:0,y:0,on:0,vx:0,vy:0,tx:0,ty:0,to:0};
  function init(){if(ok!==null)return ok;cv=document.createElement('canvas');cv.className='rc-foil';cv.setAttribute('aria-hidden','true');
    gl=cv.getContext('webgl',{antialias:false,depth:false,powerPreference:'low-power'});if(!gl)return ok=false;
    cv.addEventListener('webglcontextlost',e=>{e.preventDefault();ok=false;cv.remove()});
    const P=gl.createProgram();for(const [ty,src] of [[gl.VERTEX_SHADER,VS],[gl.FRAGMENT_SHADER,FS]]){const o=gl.createShader(ty);gl.shaderSource(o,src);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS)){console.warn('foil:',gl.getShaderInfoLog(o));return ok=false}gl.attachShader(P,o)}
    gl.linkProgram(P);if(!gl.getProgramParameter(P,gl.LINK_STATUS))return ok=false;gl.useProgram(P);
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);const a=gl.getAttribLocation(P,'a');gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,2,gl.FLOAT,false,0,0);
    for(const k of ['p','px','c1','c2','on','st','sc','sp','pt'])U[k]=gl.getUniformLocation(P,k);return ok=true}
  /* The scan is shrunk to the drawn size first, so small cards stay sharp instead of shimmering. */
  function tex(img,w,hh){const key=img.src+w;let t=TX.get(key);if(t){gl.bindTexture(gl.TEXTURE_2D,t);return}
    if(TX.size>=6){const [k,o]=TX.entries().next().value;gl.deleteTexture(o);TX.delete(k)}
    t=gl.createTexture();TX.set(key,t);const sm=document.createElement('canvas');sm.width=w;sm.height=hh;const x=sm.getContext('2d');x.imageSmoothingQuality='high';x.drawImage(img,0,0,w,hh);gl.bindTexture(gl.TEXTURE_2D,t);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,sm);
    for(const [k,v] of [[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE],[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR]])gl.texParameteri(gl.TEXTURE_2D,k,v)}
  const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255);
  function draw(){const img=cur.querySelector('img');if(!ok||!img||!img.complete||!img.naturalWidth)return;
    if(cv.parentNode!==cur)cur.append(cv);
    const r=Math.min(2,devicePixelRatio||1),w=Math.min(1000,Math.round(cur.offsetWidth*r)),hh=Math.round(w*cur.offsetHeight/cur.offsetWidth);if(cv.width!==w||cv.height!==hh){cv.width=w;cv.height=hh}
    gl.viewport(0,0,w,hh);tex(img,w,hh);const o=cur.foilOpts?{...opts,...cur.foilOpts}:{...opts,pattern:peek||patOf(cur)},c=cur.dataset.col||'C';
    gl.uniform2f(U.p,s.x,s.y);gl.uniform2f(U.px,1/w,1/hh);gl.uniform3fv(U.c1,rgb(MC[c[0]]));gl.uniform3fv(U.c2,c[1]?rgb(MC[c[c.length-1]]):rgb(MC[c[0]]).map(x=>x*.45+.4));
    gl.uniform1f(U.on,o.pattern==='none'?0:s.on);gl.uniform1f(U.st,o.strength);gl.uniform1f(U.sc,o.scale);gl.uniform1f(U.sp,o.sparkle);gl.uniform1i(U.pt,PAT[o.pattern]||0);gl.drawArrays(gl.TRIANGLES,0,3)}
  function step(t){raf=0;if(!cur)return;const d=tT?Math.min(3,(t-tT)*.06):1;tT=t;
    if(sweep){sweep-=d/80;if(sweep<=0)sweep=peek?1:0;const u=1-sweep;s.tx=Math.sin(u*6.283)*.8;s.ty=Math.sin(u*6.283+1.2)*.45*(peek?1:1-u);if(!sweep&&!held){s.tx=s.ty=0;s.to=0}}
    s.vx=(s.vx+(s.tx-s.x)*.09*d)*.72**d;s.vy=(s.vy+(s.ty-s.y)*.09*d)*.72**d;s.x+=s.vx*d;s.y+=s.vy*d;s.on+=(s.to-s.on)*(1-.88**d);
    const T=(cur.foilOpts?.tilt??opts.tilt);cur.style.transform=`perspective(900px) rotateX(${(-s.y*T).toFixed(2)}deg) rotateY(${(s.x*T).toFixed(2)}deg)`;draw();
    const still=!sweep&&Math.abs(s.tx-s.x)+Math.abs(s.ty-s.y)+Math.abs(s.vx)+Math.abs(s.vy)<.003&&Math.abs(s.to-s.on)<.01;
    if(!still)go();else{tT=0;if(!s.to)drop()}}
  const go=()=>{if(!raf)raf=requestAnimationFrame(step)};
  function drop(){if(!cur)return;cur.style.transform='';cv?.remove();cur=null;held=false;sweep=0;peek=null;Object.assign(s,{x:0,y:0,on:0,vx:0,vy:0,tx:0,ty:0,to:0})}
  function take(el){if(reduce||(!peek&&patOf(el)==='none')||!init())return false;if(cur!==el){drop();cur=el}s.to=1;go();return true}
  const at=e=>{const r=cur.parentNode.getBoundingClientRect(),b=r.width?r:cur.getBoundingClientRect();s.tx=Math.max(-1,Math.min(1,((e.clientX-b.left)/b.width-.5)*2));s.ty=Math.max(-1,Math.min(1,((e.clientY-b.top)/b.height-.5)*2));sweep=0;go()};
  document.addEventListener('pointermove',e=>{const r=e.target.closest?.('.rc'),el=r&&patOf(r)!=='none'?r:null;if(el&&(el===cur||!held)){if(take(el))at(e)}else if(cur&&!held&&!sweep){s.tx=s.ty=0;s.to=0;go()}},{passive:true});
  document.addEventListener('pointerout',e=>{if(cur&&!sweep&&!e.relatedTarget){s.tx=s.ty=0;if(!held)s.to=0;go()}},{passive:true});
  addEventListener('deviceorientation',e=>{if(!held||!cur||e.gamma==null)return;s.tx=Math.max(-1,Math.min(1,e.gamma/25));s.ty=Math.max(-1,Math.min(1,(e.beta-45)/25));sweep=0;go()});
  /* preview(p): keep the focused card moving in that pattern while an option is hovered; preview(null) goes back. */
  const flat=()=>{held=false;sweep=0;s.tx=s.ty=0;s.to=0;go()};
  const preview=p=>{peek=p;const off=(p||(want||cur)&&patOf(want||cur))==='none';if(off){if(cur)flat();return}if(want&&p){take(want);held=true}if(!cur)return;s.to=1;sweep=p?1:0;if(!p)s.tx=s.ty=0;go()};
  const choose=p=>{const el=want||cur,pl=plainOf(el);opts[pl?'other':'pattern']=p;peek=null;try{localStorage.setItem(pl?'foil-other':'foil',p)}catch{}if(p==='none'){if(cur)flat();return}if(el&&take(el)){held=!!want;sweep=1;go()}};
  const picker=pl=>`<div class="fpick" role="group" aria-label="Foil"><span>${pl?'Foil for other cards':'Foil for commanders'}</span>${Object.entries(NAMES).map(([k,n])=>`<button type="button" data-foil="${k}" aria-pressed="${k===(pl?opts.other:opts.pattern)}"><i class="sw sw-${k}"></i>${n}</button>`).join('')}</div>`;
  /* Get the shader ready while the page is quiet, so the first foil card does not stutter. */
  if(!reduce)addEventListener('load',()=>setTimeout(()=>(window.requestIdleCallback||setTimeout)(()=>{if(init()){cv.width=cv.height=8;gl.uniform1i(U.pt,0);gl.drawArrays(gl.TRIANGLES,0,3)}}),1200),{once:true});
  return {opts,names:NAMES,picker,preview,choose,patterns:Object.keys(PAT),drop,redraw(){if(cur)go()},
    /* play(el): one pass of light. hold(el): stay foiled until release (the viewer). */
    play(el){const f=()=>{if(el.isConnected&&take(el)){sweep=1;tT=0}};const i=el.querySelector('img');i&&!i.complete?i.addEventListener('load',f,{once:true}):f()},
    hold(el){want=el;if(patOf(el)==='none')return;this.play(el);if(cur===el)held=true;else el.querySelector('img')?.addEventListener('load',()=>{if(cur===el)held=true},{once:true})},release(){want=null;drop()}}
})();
return {esc,focus,leads,date,dateText,place,placeText,game,shot,MC,MN,orbs,sig,reduce,card,cardName,deck,record,timeline,foil,get look(){return look},set look(v){look=v}};
})();
