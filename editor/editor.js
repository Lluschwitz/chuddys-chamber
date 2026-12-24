/* Deck editor. Archidekt stays the home of every deck: load it, change it, copy it back.
   Letters always search. Every other key acts on the card under the mouse, or on the selected cards. */
import {fromScryfall,toText,parseText} from './data.js';
import {guide} from './guide.js';
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],{esc,shot,reduce,foil}=UI;
const wide=matchMedia('(min-width:900px)'),hover=matchMedia('(hover:hover)').matches;
const mana=s=>(s||'').replace(/\{([^}]+)\}/g,(_,x)=>{const k=x.replace('/','').toLowerCase();return `<i class="ms ms-${{t:'tap',q:'untap'}[k]||k} ms-cost"></i>`});
const store={get(k,d){try{return JSON.parse(localStorage.getItem('ed-'+k))??d}catch{return d}},set(k,v){try{localStorage.setItem('ed-'+k,JSON.stringify(v))}catch{}}};

/* ---------- STATE ----------
   hist holds every version of the cards this session, so undo and "Changes" can go to any of them. */
let deck=null,hist=[],at=0,cards=[],sel=new Set(),hot=null;
const view=Object.assign({by:['cat'],sort:['mv'],look:'grid',wide:4,phone:4},store.get('view3',{}));const keepView=()=>store.set('view3',view);
const isOut=n=>!!deck.cats[n]?.out,inDeck=c=>!isOut(c.cats[0]),lead=c=>c.cats[0]==='Commander',get=k=>cards.find(c=>c.k===k);
const total=l=>l.reduce((n,c)=>n+c.qty,0),identity=()=>[...new Set(cards.filter(lead).flatMap(c=>[...c.ci]))].join('');
const role=c=>c.cats.find(n=>n!=='Maybeboard'&&n!=='Sideboard')||c.type,bare=n=>n.replace(/^z+(?=[A-Z])/,''),nice=n=>{const s=bare(n);return s!==n&&Object.keys(deck.cats).some(x=>x!==n&&bare(x)===s)?n:s};
const same=(a,b)=>{if(a.length!==b.length)return false;const m=new Map(a.map(c=>[c.k,c])),id=c=>[c.qty,inDeck(c),lead(c),...c.cats.filter(n=>!isOut(n))].join('|');return b.every(c=>{const p=m.get(c.k);return p===c||(p&&id(p)===id(c))})};
function commit(label,next,{quiet}={}){const undone=at>0&&same(hist[at-1].cards,next);if(undone){hist=hist.slice(0,at);at--;cards=hist[at].cards}else{hist=hist.slice(0,at+1);hist.push({label,cards:next});at=hist.length-1;cards=next}save();draw();if(!quiet)toast(label,!undone)}
function go(i,quiet){if(i<0||i>=hist.length||i===at)return;const l=i<at?`Undid: ${hist[at].label}`:`Redid: ${hist[i].label}`;at=i;cards=hist[i].cards;save();draw();if(!quiet)toast(l)}
/* A backup for this tab only, in case of a refresh or crash. */
const save=()=>{arm();try{at?sessionStorage.setItem('ed-'+deck.id,JSON.stringify({updated:deck.updated,cards,cats:deck.cats})):sessionStorage.removeItem('ed-'+deck.id)}catch{}};
const some=(ks,f)=>cards.map(c=>ks.includes(c.k)?f({...c,cats:[...c.cats]}):c),names=ks=>ks.length===1?get(ks[0]).name:`${ks.length} cards`;
const toMaybe=c=>{c.cats=['Maybeboard',...c.cats.filter(n=>n!=='Maybeboard'&&n!=='Commander')];return c},toDeck=c=>{c.cats=c.cats.filter(n=>!isOut(n));if(!c.cats.length)c.cats=[c.type];return c};
function move(ks,where){ks=ks.filter(k=>{const c=get(k);return c&&inDeck(c)===(where==='maybe')});if(!ks.length)return;
  const from=ks.slice(0,6).map(k=>[k,tiles.get(k)?.getBoundingClientRect()]);commit(`${names(ks)} to ${where==='maybe'?'Maybe':'the deck'}`,some(ks,where==='maybe'?toMaybe:toDeck));fly(from,where);sel.clear();drawSel()}
const flip=ks=>{const c=get(ks[0]);if(c)move(ks,inDeck(c)?'maybe':'deck')};
function remove(ks){ks=ks.filter(get);if(!ks.length)return;const l=`Removed ${names(ks)}`;commit(l,cards.filter(c=>!ks.includes(c.k)));sel.clear();drawSel()}
/* File under a category. In Maybe the card stays in Maybe and only its role changes. */
function file(ks,n){ks=ks.filter(get);if(!ks.length||!n)return;if(!deck.cats[n])deck.cats[n]={out:false,noPrice:false,top:false};
  commit(`${names(ks)} under ${nice(n)}`,some(ks,c=>{if(lead(c)){c.cats=['Commander',n,...c.cats.filter(x=>x!=='Commander'&&x!==n)];return c}const out=c.cats.filter(isOut),rest=c.cats.filter(x=>!isOut(x)&&x!==n);c.cats=inDeck(c)?[n,...rest,...out]:[...out,n,...rest];return c}));sel.clear();drawSel()}
/* Dropped on a group: that group's side and category. */
function place(ks,side,n){ks=ks.filter(k=>get(k)&&!(lead(get(k))&&side==='deck'));if(!ks.length)return;if(!deck.cats[n])deck.cats[n]={out:false,noPrice:false,top:false};
  commit(`${names(ks)} under ${nice(n)}${side==='maybe'?' in Maybe':''}`,some(ks,c=>{const out=c.cats.filter(isOut),own=c.cats.filter(x=>!isOut(x)&&x!==n&&x!=='Commander'),was=inDeck(c);if(isOut(n)){c.cats=[n,...out.filter(x=>x!==n),...own]}else c.cats=side==='maybe'?[...(was?['Maybeboard',...out.filter(x=>x!=='Maybeboard')]:out),n,...own]:[n,...own,...(was?out:[])];return c}));sel.clear();drawSel()}
const qty=(k,d)=>{const c=get(k);if(!c||c.qty+d<1)return d<0&&c?flip([k]):0;commit(`${c.name} ×${c.qty+d}`,some([k],c=>{c.qty+=d;return c}))};
/* A deck can start without a commander, and he can choose one at any point. */
const couldLead=c=>/^Legendary\b.*(Creature|Vehicle|Spacecraft)/.test(c.tline)||/can be your commander/i.test(c.text);
function makeLead(k){const c=get(k),on=lead(c);deck.cats.Commander={out:false,noPrice:false,top:true};commit(on?`${c.name} is no longer the commander`:`${c.name} is the commander`,some([k],c=>{c.cats=on?c.cats.filter(x=>x!=='Commander'):['Commander',...toDeck(c).cats.filter(x=>x!=='Commander')];if(!c.cats.length)c.cats=[c.type];return c}))}
function add(card,where,under){const c={...card,cats:[under||card.type]};if(where==='maybe')toMaybe(c);commit(`Added ${c.name}${where==='maybe'?' to Maybe':''}`,[...cards,c]);return c}

/* ---------- GROUPS ---------- */
const COLN={W:'White',U:'Blue',B:'Black',R:'Red',G:'Green'},RAR=['mythic','rare','uncommon','common','special','bonus'],TY=['Commander','Creature','Planeswalker','Battle','Instant','Sorcery','Artifact','Enchantment','Land','Other'];
const mvk=c=>c.type==='Land'?'Lands':c.mv>=7?'7+':String(Math.floor(c.mv));
const BY={cat:['Category',role],type:['Type',c=>c.type],mv:['Mana cost',mvk],color:['Color',c=>c.colors.length>1?'Several colors':COLN[c.colors]||(c.type==='Land'?'Lands':'Colorless')],rarity:['Rarity',c=>c.rarity||'other']};
const CO=['White','Blue','Black','Red','Green','Several colors','Colorless','Lands'],SORT={mv:['Mana cost',(a,b)=>(a.type==='Land')-(b.type==='Land')||a.mv-b.mv],name:['Name',(a,b)=>a.name.localeCompare(b.name)],color:['Color',(a,b)=>CO.indexOf(BY.color[1](a))-CO.indexOf(BY.color[1](b))],type:['Type',(a,b)=>TY.indexOf(a.type)-TY.indexOf(b.type)],rarity:['Rarity',(a,b)=>RAR.indexOf(a.rarity)-RAR.indexOf(b.rarity)],price:['Price',(a,b)=>b.price-a.price],added:['Newest',(a,b)=>b.added-a.added]};
const title=(by,k)=>by==='mv'&&/^\d/.test(k)?`Mana cost ${k}`:by==='type'?({Sorcery:'Sorceries',Other:'Other',Commander:'Commander'}[k]||k+'s'):nice(k).replace(/^./,x=>x.toUpperCase());
function groups(list,by){const m=new Map(),f=BY[by][1];for(const c of list){const k=f(c);m.get(k)?.push(c)||m.set(k,[c])}
  const rank=(k,l)=>by==='type'?TY.indexOf(k):by==='mv'?(k==='Lands'?99:parseInt(k)):by==='color'?CO.indexOf(k):by==='rarity'?RAR.indexOf(k):/^z*(basic )?lands?$/i.test(k)?1e5:-total(l);
  return [...m].sort((a,b)=>rank(...a)-rank(...b)||a[0].localeCompare(b[0]))}
const sorted=l=>[...l].sort((a,b)=>{for(const k of view.sort){const d=SORT[k][1](a,b);if(d)return d}return a.name.localeCompare(b.name)});
const shown=()=>cards.filter(c=>!lead(c));
/* Nine category slots for the number keys. They start as his biggest categories, then stay put for this deck. */
let slots=[];const loadSlots=()=>{const big=groups(cards.filter(c=>inDeck(c)&&!lead(c)),'cat').map(g=>g[0]),was=store.get('slots-'+deck.id,null);slots=Array.from({length:9},(_,i)=>was?was[i]||'':big[i]||'')};
const allCats=()=>[...new Set([...groups(cards.filter(c=>!lead(c)),'cat').map(g=>g[0]),...Object.keys(deck.cats).filter(n=>!isOut(n)&&n!=='Commander')])];

/* ---------- DRAWING ----------
   Tiles are kept and moved, never rebuilt, so pictures do not flash and moves can glide. */
const tiles=new Map();let order=[];
function tile(c){let t=tiles.get(c.k);if(!t){t=document.createElement('div');t.className='tile';t.dataset.k=c.k;t.tabIndex=0;t.setAttribute('role','button');t.draggable=hover;
    t.innerHTML=`<span class="tn">${esc(c.name)}</span><img loading="lazy" decoding="async" draggable="false" alt="" src="${shot(c)}"><span class="tc">${mana(c.cost)}</span><span class="tq"></span><i class="ck"></i>`;tiles.set(c.k,t)}
  if(t._s!==c.qty){t._s=c.qty;t.setAttribute('aria-label',`${c.name}${c.qty>1?', '+c.qty+' copies':''}`);t.querySelector('.tq').textContent=c.qty>1?`×${c.qty}`:''}t.style.transform='';
  t.classList.toggle('on',sel.has(c.k));return t}
const el=(tag,cls,html)=>{const e=document.createElement(tag);e.className=cls;if(html!==undefined)e.innerHTML=html;return e};
/* A group is rebuilt only when its cards change, so one move touches two groups and leaves the rest alone. */
const secs=new Map(),onScreen=()=>$$('#list .gr').filter(g=>{const r=g.getBoundingClientRect();return r.bottom>0&&r.top<innerHeight});
const CW=[54,70,90,112,140,172,212,264,330],szKey=()=>wide.matches?'wide':'phone',szMax=()=>wide.matches?8:6;
function size(){const L=$('#list').style,v=Math.min(szMax(),view[szKey()]);if(L.getPropertyValue('--w')===CW[v]+'px'&&L.getPropertyValue('--n')===String(7-v))return;L.setProperty('--w',CW[v]+'px');L.setProperty('--n',String(7-v))}
function section(side,k,l){let sig='';const tree=(l,d)=>d<view.by.length?groups(l,view.by[d]).map(([n,m])=>[n,m,tree(m,d+1),view.by[d]]):(l=sorted(l),l.forEach(c=>{tile(c);order.push(c.k);sig+=c.k+c.qty+' '}),sig+='/',l),body=tree(l,1),id=side+'|'+k;sig=JSON.stringify([view.by,view.sort,view.look])+sig;
  let s=secs.get(id);if(s?._sig===sig)return s;s=el('section','gr');s._sig=sig;s._id=id;s.dataset.g=k;s.dataset.side=side;secs.set(id,s);const t=view.by.length?title(view.by[0],k):side==='deck'?'Deck':'Cards';
  s.append(el('h2','gh',`<span>${esc(t)}</span><em>${total(l)}</em>`));
  const cells=z=>{const g=el('div','cells');if(view.look==='stack'){const per=Math.ceil(z.length/Math.ceil(z.length/9));for(let i=0;i<z.length;i+=per){const p=el('div','pile');p.append(...z.slice(i,i+per).map(tile));g.append(p)}}else g.append(...z.map(tile));return g};
  const build=(b,d)=>{if(d>=view.by.length)return cells(b);const w=el('div','subs d'+d);for(const [n,m,kids,by] of b){const x=el('div','sub');x.append(el('h3','',`${esc(title(by,n))} <em>${total(m)}</em>`),build(kids,d+1));w.append(x)}return w};
  s.append(build(body,1));return s}
function draw(){if(!deck)return;closePile();const y=innerHeight,old=new Map(),vis=onScreen();
  if(!reduce)for(const t of vis.flatMap(g=>[...g.querySelectorAll('.tile')])){const r=t.getBoundingClientRect();if(r.bottom>0&&r.top<y)old.set(t.dataset.k,[r.left,r.top])}
  const pin=scrollY>0&&vis.filter(g=>g.getBoundingClientRect().top<y/2).pop(),pinId=pin&&pin._id,pinY=pin&&pin.getBoundingClientRect().top;
  const L=$('#list'),list=shown(),used=new Set();order=[];if(L.className!=='look-'+view.look)L.className='look-'+view.look;size();
  for(const side of ['deck','maybe']){const l=list.filter(c=>inDeck(c)===(side==='deck')),box=$('#s-'+side),out=(view.by.length?groups(l,view.by[0]):l.length?[['',l]]:[]).map(([k,m])=>section(side,k,m));out.forEach(s=>used.add(s._id));
    if(!out.length)out.push(el('p','none',side==='deck'?'No cards yet.':'Cards you take out of the deck wait here.'));
    if(out.length!==box.children.length||out.some((s,i)=>box.children[i]!==s))box.replaceChildren(...out)}
  for(const k of secs.keys())if(!used.has(k))secs.delete(k);for(const k of tiles.keys())if(!get(k))tiles.delete(k);
  /* Hold the group he is looking at in place when something above it grows or shrinks. */
  const at2=pinId&&secs.get(pinId);if(at2){const d=at2.getBoundingClientRect().top-pinY;if(Math.abs(d)>1)scrollBy({top:d,behavior:'instant'})}
  let n=0;if(old.size)for(const t of onScreen().flatMap(g=>[...g.querySelectorAll('.tile')])){const o=old.get(t.dataset.k);if(!o||n>70)continue;const r=t.getBoundingClientRect(),dx=o[0]-r.left,dy=o[1]-r.top;if((Math.abs(dx)>1||Math.abs(dy)>1)&&r.top<y+300&&r.bottom>-300){n++;t.animate([{transform:`translate(${dx}px,${dy}px)`},{transform:'none'}],{duration:260,easing:'cubic-bezier(.2,.8,.2,1)'})}}
  drawHead();if(!$('#find').hidden)marks()}
function drawHead(){const d=cards.filter(inDeck),n=total(d),m=total(cards)-n;$('#nd').textContent=n;$('#nm').textContent=$('#mh em').textContent=m;$('#nc').textContent=at||'';$('#log').title=at?`Changes (${at})`:'Changes';
  const cm=cards.filter(lead),ck=cm.map(c=>c.uid).join(),C=$('#cmd');if(C.dataset.k!==ck){C.dataset.k=ck;C.hidden=!ck;C.innerHTML=cm.map(c=>`<img alt="${esc(c.name)}" src="${shot(c)}">`).join('')+`<span>${esc(cm.map(c=>c.name).join(' and '))}</span>`;$('#bar2').style.setProperty('--art',ck?`url(${shot(cm[0],'art_crop')})`:'none')}
  stale=true;if(atStats)drawStats();  drawOpts();$('#done').classList.toggle('dirty',at>0)}
/* A cut or added card flies to the tab it went to. */
function ghost(r,src,where){if(reduce||!r.width)return;const to=$(where==='deck'?'#nd':'#nm'),t=to.getBoundingClientRect(),g=el('img','ghost');g.src=src;g.style.cssText=`left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px`;document.body.append(g);
  const dx=t.left+t.width/2-r.left-r.width/2,dy=t.top+t.height/2-r.top-r.height/2;g.animate([{transform:'none',opacity:1},{transform:`translate(${dx*.55}px,${dy*.55-40}px) scale(.55) rotate(${dx>0?7:-7}deg)`,opacity:1,offset:.55},{transform:`translate(${dx}px,${dy}px) scale(.08)`,opacity:.3}],{duration:440,easing:'cubic-bezier(.45,.05,.4,1)'}).onfinish=()=>{g.remove();to.animate([{transform:'scale(1)'},{transform:'scale(1.5)'},{transform:'scale(1)'}],{duration:220})}}
/* Cards that land off screen fly to the Deck or Maybe button; the rest glide to their new place. */
function fly(from,where){for(const [k,r] of from){const t=tiles.get(k);if(!r||!t?.isConnected||r.bottom<0||r.top>innerHeight)continue;const n=t.getBoundingClientRect();if(n.bottom<60||n.top>innerHeight-40)ghost(r,shot(get(k)),where)}}
let tt;function toast(t,undo){const e=$('#toast');e.innerHTML=`<span>${esc(t)}</span>${undo?'<button data-undo>Undo</button>':''}`;e.hidden=false;clearTimeout(tt);tt=setTimeout(()=>e.hidden=true,undo?4200:2400)}

/* ---------- STATS ----------
   About the deck only, not Maybe. Drawn when the bottom of the page is near the screen. Every row opens its cards. */
let oddsOf=null,odd={m:1,t:4};let stale=true,atStats=false,lists=[];
new IntersectionObserver(e=>{atStats=e[0].isIntersecting;if(atStats&&stale)drawStats()},{rootMargin:'600px'}).observe($('#stats'));
const pct=x=>x>0&&x<.005?'<1%':x<1&&x>.995?'>99%':Math.round(x*100)+'%';
const ways=(n,k)=>{if(k<0||k>n)return 0;let r=1;for(let i=1;i<=k;i++)r=r*(n-k+i)/i;return r};
/* Chance of at least m of K cards among n seen, from a library of N. */
const atLeast=(N,K,n,m)=>{n=Math.min(n,N);let p=0;for(let i=0;i<m;i++)p+=ways(K,i)*ways(N-K,n-i)/ways(N,n);return Math.max(0,1-p)};
const manaI=c=>`<i class="ms ms-${c.toLowerCase()} ms-cost"></i>`;
function drawStats(){if(!deck)return;stale=false;lists=[];const d=cards.filter(inDeck),lib=d.filter(c=>!lead(c)),N=total(lib),land=c=>c.type==='Land',sp=d.filter(c=>!land(c)),nl=total(lib.filter(land)),id=identity();
  const link=(t,l,tip='Show these cards')=>`data-list="${lists.push([t,l])-1}" title="${tip}"`,avg=l=>total(l)?(l.reduce((n,c)=>n+c.mv*c.qty,0)/total(l)).toFixed(2):'0',money=n=>'$'+n.toLocaleString('en-US',{maximumFractionDigits:n<100?2:0,minimumFractionDigits:n<100?2:0});
  /* Every type keeps its own color in all graphs. Muted, with light and dark taking turns in the order
     they are stacked, so neighbors stay apart for color-blind readers too. */
  const KIND=[['Creature','#5f82bb'],['Instant','#c99a80'],['Sorcery','#357673'],['Artifact','#bfa970'],['Enchantment','#95597e'],['Planeswalker','#8db07f'],['Battle','#7466ae'],['Other','#8d84b5']],kc=Object.fromEntries(KIND),kinds=KIND.filter(([k])=>sp.some(c=>c.type===k)),many=(k,n)=>`${n} ${(n===1?k:title('type',k)).toLowerCase()}`;
  const bk=['0','1','2','3','4','5','6','7+'].map(b=>{const l=sp.filter(c=>mvk(c)===b);return [b,l,kinds.map(([k,h])=>[k,h,total(l.filter(c=>c.type===k))]).filter(x=>x[2]),total(l)]}),bt=Math.max(1,...bk.map(b=>b[3]));
  /* Heights and gaps are whole screen pixels, so every gap is equally wide at any zoom. */
  const dp=devicePixelRatio||1,gp=Math.round(2*dp)/dp,un=Math.floor(138/bt*dp)/dp;
  const curve=`<div class="crv">${bk.map(([b,l,ks,n])=>{const t=ks.map(x=>many(x[0],x[2])).join(', ');return `<button ${link('Mana cost '+b,l,t)}${n?'':' disabled'} aria-label="Mana cost ${b}: ${t||'no cards'}"><b>${n}</b><span class="cbar pcs">${[...ks].reverse().map(([,h,m],i)=>`<i style="height:${(m*un-(i?gp:0)).toFixed(3)}px;margin-top:${i?gp:0}px;background:${h}"></i>`).join('')}</span><em>${b}</em></button>`}).join('')}</div><div class="lgk">${kinds.map(([k,h])=>{const l=sp.filter(c=>c.type===k);return `<button ${link(title('type',k),l)}><i style="background:${h}"></i>${title('type',k)} <b>${total(l)}</b></button>`}).join('')}</div>`;
  /* Color: symbols in mana costs, next to what makes each color. Lands that search count as what they can find. */
  const TYL={W:'Plains',U:'Island',B:'Swamp',R:'Mountain',G:'Forest'},makes=c=>c.makes||(land(c)?/basic land card/i.test(c.text)?id:Object.keys(TYL).filter(k=>c.text.includes(TYL[k])).join(''):''),pip={};for(const c of d)for(const m of c.cost.matchAll(/\{([^}]+)\}/g))for(const x of m[1])if('WUBRGC'.includes(x))pip[x]=(pip[x]||0)+c.qty;
  const isC=x=>x==='C'?c=>!c.colors:c=>c.colors.includes(x),by=Object.fromEntries([...'WUBRGC'].map(x=>[x,sp.filter(isC(x))])),cl=[...'WUBRGC'].filter(x=>x==='C'||by[x].length||id.includes(x)),sum=cl.reduce((n,x)=>n+total(by[x]),0)||1,live=cl.filter(x=>by[x].length);const nm=x=>COLN[x]||'Colorless';
  /* Slices with straight, parallel edges, so the gap is as wide at the inside as at the outside. */
  let off=-Math.PI/2;const RO=52,RI=32,G=1.6,pt=(r,a)=>`${(55+r*Math.cos(a)).toFixed(3)} ${(55+r*Math.sin(a)).toFixed(3)}`,slice=(a,b)=>{const o=Math.asin(G/RO),i=Math.asin(G/RI),mid=(a+b)/2,a1=Math.min(a+o,mid-.004),b1=Math.max(b-o,mid+.004),a2=Math.min(a+i,mid),b2=Math.max(b-i,mid),big=(x,y)=>y-x>Math.PI?1:0;return `M${pt(RO,a1)}A${RO} ${RO} 0 ${big(a1,b1)} 1 ${pt(RO,b1)}L${pt(RI,b2)}A${RI} ${RI} 0 ${big(a2,b2)} 0 ${pt(RI,a2)}Z`},whole=`M55 ${55-RO}A${RO} ${RO} 0 1 1 54.99 ${55-RO}ZM55 ${55-RI}A${RI} ${RI} 0 1 0 55.01 ${55-RI}Z`;
  const pie=`<svg class="pie" viewBox="0 0 110 110" role="group" aria-label="Cards by color">${live.map(x=>{const n=total(by[x]),f=n/sum*2*Math.PI,p=live.length>1?slice(off,off+f):whole,t=`${nm(x)}: ${n} card${n===1?'':'s'}`;off+=f;return `<path d="${p}" fill="${UI.MC[x]}" fill-rule="evenodd" role="button" tabindex="0" aria-label="${t}" ${link(nm(x)+' cards',by[x])}><title>${t}. Show these cards</title></path>`}).join('')}</svg>`;
  const has=x=>c=>makes(c).includes(x),td=(t,l,v)=>`<td><button ${link(t,l)}>${v}</button></td>`,colr=`<div class="cpie">${pie}<table><thead><tr><th></th><th>Cards</th><th>Mana symbols</th><th>Lands</th><th>Other sources</th></tr></thead><tbody>${cl.map(x=>{const b=d.filter(c=>land(c)&&has(x)(c)),o=sp.filter(has(x)),l=nm(x).toLowerCase();return `<tr><th><span class="sq" style="background:${UI.MC[x]}"></span>${manaI(x)}</th>${td(nm(x)+' cards',by[x],total(by[x]))}${td('Cards with '+l+' mana symbols',d.filter(c=>c.cost.includes(x)),pip[x]||0)}${td('Lands that make '+l+' mana',b,total(b))}${td('Other cards that make '+l+' mana',o,total(o))}</tr>`}).join('')}</tbody></table></div>`;
  const bars=(rows,pic)=>{const m=Math.max(1,...rows.map(r=>r[2]));return `<div class="hbs">${rows.map(([t,l,n,x,h])=>`<button ${link(t,l)}>${pic?`<img loading="lazy" alt="" src="${shot(l[0])}">`:''}<span>${esc(t)}</span><i><i style="width:${n/m*100}%${h?`;background:${h}`:''}"></i></i><b>${x??n}</b></button>`).join('')}</div>`};
  const types=groups(d,'type').map(([k,l])=>[title('type',k),l,total(l),undefined,kc[k]||'#8d84b5']).sort((a,b)=>b[2]-a[2]),rar=groups(d,'rarity').map(([k,l])=>[title('rarity',k),l,total(l)]);
  const hand=Array.from({length:8},(_,k)=>N>=7?ways(nl,k)*ways(N-nl,7-k)/ways(N,7):0),hm=Math.max(...hand,.01),ln=hand.slice(2,5).reduce((a,b)=>a+b,0);
  const open=`<div class="crv hand">${hand.map((p,k)=>`<div><b>${pct(p)}</b><span class="cbar" style="height:${(p/hm*138).toFixed(1)}px"><i class="${k>1&&k<5?'cr':'ot'}" style="flex:1"></i></span><em>${k}</em></div>`).join('')}</div><p class="lg"><i class="cr"></i>2 to 4 lands: ${pct(ln)}</p>`;
  /* Chance of having seen at least as many lands as the turn number: one land drop every turn. */
  const drops=[1,2,3,4,5,6,7,8].map(t=>N>=7+t?atLeast(N,nl,7+t,t):0),line=`<div class="ldr"><svg viewBox="0 0 800 100" preserveAspectRatio="none" aria-hidden="true"><path d="M50 100 ${drops.map((p,i)=>`L${50+i*100} ${(100-p*100).toFixed(1)}`).join(' ')} L750 100Z"/><polyline points="${drops.map((p,i)=>`${50+i*100},${(100-p*100).toFixed(1)}`).join(' ')}"/></svg>${drops.map((p,i)=>`<div><span style="bottom:${(p*100).toFixed(1)}%"><b>${pct(p)}</b><i></i></span></div>`).join('')}</div><div class="ldt">${drops.map((_,i)=>`<em>${i+1}</em>`).join('')}</div><p class="lg">Turn</p>`;
  /* Keywords a card has itself: a line of its text that is only keywords. Actions count wherever they appear. */
  const KW='Flying,First strike,Double strike,Deathtouch,Lifelink,Trample,Haste,Vigilance,Menace,Reach,Defender,Hexproof,Indestructible,Shroud,Flash,Fear,Intimidate,Ward,Protection,Prowess,Exalted,Infect,Toxic,Annihilator,Undying,Changeling,Convoke,Delve,Cycling,Kicker,Crew,Ninjutsu,Evolve,Unearth,Escape,Foretell,Morph,Improvise,Riot,Mutate,Disturb,Embalm,Eternalize,Backup,Blitz,Casualty,Offspring,Plot'.split(','),ACTW='Landfall,Proliferate,Surveil,Investigate,Explore,Goad,Amass,Discover,Constellation,Magecraft,Exploit,Fabricate,Mentor,Raid,Incubate'.split(','),ic=k=>k.toLowerCase().replace(/ /g,'-');
  const plain=c=>c.text.replace(/\([^)]*\)/g,''),own=new Map(d.map(c=>[c,plain(c).split('\n').flatMap(l=>l.split(/[,;]\s*/)).map(x=>x.trim())])),words=[...KW.map(k=>{const r=new RegExp('^'+(k==='Cycling'?'\\w*cycling':k)+'( [{\\d].*| from .*|—.*)?$','i');return [k,d.filter(c=>own.get(c).some(x=>r.test(x)))]}),...ACTW.map(k=>[k,d.filter(c=>new RegExp('\\b'+k+'s?\\b','i').test(plain(c)))])].filter(x=>x[1].length).sort((a,b)=>total(b[1])-total(a[1])||a[0].localeCompare(b[0])).slice(0,12);
  const kws=words.length?`<div class="kws">${words.map(([k,l])=>`<button ${link(k,l)}><i class="ms ms-ability-${ic(k)}"></i><b>${total(l)}</b><span>${k}</span></button>`).join('')}</div>`:'<p class="tl2">No keywords in this deck.</p>';
  const tally=f=>{const m=new Map();for(const c of d)for(const k of f(c))m.get(k)?.push(c)||m.set(k,[c]);return [...m].sort((a,b)=>total(b[1])-total(a[1])||a[0].localeCompare(b[0]))};
  const subs=tally(c=>{const t=c.tline.split('//')[0];return /Creature/.test(t)?new Set((t.split('—')[1]||'').trim().split(/ +/).filter(Boolean)):[]}).slice(0,6).map(([k,l])=>[k,l,total(l)]);
  /* Artists: different cards, not copies, so basic lands do not decide it. */
  const art=tally(c=>c.artist?[c.artist]:[]).map(([k,l])=>[k,[...new Map(l.map(c=>[c.name,c])).values()]]).sort((a,b)=>b[1].length-a[1].length).slice(0,4),arts=`<div class="arts">${art.map(([k,l])=>`<button ${link('Art by '+esc(k),l)}><span class="as">${l.slice(0,4).map(c=>`<img loading="lazy" decoding="async" alt="" src="${shot(c,'art_crop')}">`).join('')}</span><span class="an"><b>${esc(k)}</b>${l.length} card${l.length===1?'':'s'}</span></button>`).join('')}</div>`;
  const ct=new Map();for(const c of lib)for(const n of new Set(c.cats.filter(n=>!isOut(n)&&n!=='Commander')))ct.get(n)?.push(c)||ct.set(n,[c]);
  oddsOf={N,rows:[...ct].sort((a,b)=>total(b[1])-total(a[1])).map(([n,l])=>[nice(n),l,total(l),link(nice(n),l)])};
  const dear=[...d].sort((a,b)=>b.price-a.price).slice(0,6).filter(c=>c.price);
  const box=(cls,t,h,n='')=>`<div class="sbx ${cls}"><h3>${t}</h3>${n?`<p class="tl2">${n}</p>`:''}${h}</div>`;
  $('#stats').innerHTML=`<h2 class="mh">Stats</h2><div class="tls">${[[avg(sp),'average mana cost, without lands'],[total(d.filter(land)),'lands',d.filter(land),'Lands'],[total(sp.filter(makes)),'other cards that make mana',sp.filter(makes),'Other cards that make mana'],[money(d.reduce((n,c)=>n+c.price*c.qty,0)),'total price']].map(([v,t,l,h])=>l?`<button ${link(h,l)}><b>${v}</b><span>${t}</span></button>`:`<div><b>${v}</b><span>${t}</span></div>`).join('')}</div>
   <div class="sgr">${box('w2','Mana curve',curve)}${box('w2','Colors',colr,'Lands are not in the pie. A card with two colors counts once for each.')}${box('','Types',bars(types))}${box('','Rarity',bars(rar))}${box('w2','Lands in your opening hand',open)}<div class="sbx w4" id="odds"></div>${box('w2','Enough lands for each turn',line,'Chance to have drawn 1 land by turn 1, 2 by turn 2, and so on.')}${box('w2','Keywords',kws)}${box('w2','Most art by',arts)}${subs.length?box('','Creature types',bars(subs)):''}${box('','Highest prices',bars(dear.map(c=>[c.name,[c],c.price,money(c.price)]),true).replace('hbs','hbs pr'))}</div>`;drawOdds()}
/* Categories sorted into four columns by how likely he is to have drawn one. They slide to another column when the turn changes. */
const LIKELY=[['Almost always','90% or more',.895],['Usually','60 to 89%',.595],['Sometimes','30 to 59%',.295],['Rarely','under 30%',0]];
function drawOdds(){const {N,rows}=oddsOf,B=$('#odds'),seen=7+odd.t,stp=(k,n)=>`<span class="stp"><button data-odd="${k}:-1" aria-label="${n}: less">−</button><b></b><button data-odd="${k}:1" aria-label="${n}: more">+</button></span>`,first=!B.firstChild;
  if(first){B.innerHTML=`<h3>Chance to have drawn each category</h3><p class="oq">${stp('m','Cards')}<span class="by">by ${stp('t','Turn')}</span></p><div class="lk">${LIKELY.map(([n,r])=>`<section><h4>${n}<small>${r}</small></h4><div></div></section>`).join('')}</div>`;
    B._rows=rows.map(([n,,k,ln])=>{const e=el('div','lkr',`<button ${ln}><span>${esc(n)}</span><b></b><i><i></i></i></button>`);e._t=`${k} card${k===1?'':'s'} in the deck. Show these cards`;return e})}
  const [a,b]=B.querySelectorAll('.stp'),box=B.querySelectorAll('.lk section>div'),was=first||reduce?null:B._rows.map(e=>e.getBoundingClientRect());a.children[1].textContent=`${odd.m} or more`;b.children[1].textContent=odd.t?`turn ${odd.t}`:'your opening hand';a.children[0].disabled=odd.m<2;a.children[2].disabled=odd.m>4;b.children[0].disabled=odd.t<1;b.children[2].disabled=odd.t>9;
  const list=B._rows.map((e,i)=>({e,p:N>=seen?atLeast(N,rows[i][2],seen,odd.m):0})),put=[[],[],[],[]];for(const x of [...list].sort((a,b)=>b.p-a.p))put[LIKELY.findIndex(l=>x.p>=l[2])].push(x.e);
  for(const {e,p} of list){const c=e.firstChild;c.title=e._t;c.querySelector('b').textContent=pct(p);c.querySelector('i i').style.transform=`scaleX(${p.toFixed(4)})`}
  put.forEach((l,i)=>box[i].replaceChildren(...(l.length?l:[el('p','','None')])));
  was&&B._rows.forEach((e,i)=>{e.getAnimations().forEach(a=>a.cancel());const r=e.getBoundingClientRect(),dx=was[i].left-r.left,dy=was[i].top-r.top;if(Math.abs(dx)+Math.abs(dy)>1)e.animate([{transform:`translate(${dx}px,${dy}px)`},{transform:'none'}],{duration:340,easing:'cubic-bezier(.3,.7,.2,1)'})})}
$('#stats').addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.matches('path[data-list]')){e.preventDefault();e.stopPropagation();e.target.dispatchEvent(new MouseEvent('click',{bubbles:true}))}});
{let r=devicePixelRatio;addEventListener('resize',()=>{if(r!==devicePixelRatio){r=devicePixelRatio;stale=true;if(atStats)drawStats()}})}
$('#stats').addEventListener('click',e=>{const b=e.target.closest('[data-odd]');if(!b)return;const [k,v]=b.dataset.odd.split(':');odd[k]=Math.max(k==='m'?1:0,Math.min(k==='m'?5:10,odd[k]+ +v));drawOdds()});
$('#stats').addEventListener('click',e=>{const b=e.target.closest('[data-list]');if(!b)return;const [t,l]=lists[b.dataset.list];if(!l.length)return;if(l.length===1)return openCard(l[0],[l[0].k]);menu(()=>{const z=l.map(c=>get(c.k)).filter(c=>c&&inDeck(c)),gs=groups(z,'type');sheet(`<h2>${esc(t)} <em>${total(z)}</em></h2>${gs.map(([k,m])=>`${gs.length>1?`<h3>${title('type',k)} <em>${total(m)}</em></h3>`:''}<div class="lsg">${sorted(m).map(c=>`<button data-see="${c.k}" aria-label="${esc(c.name)}"><img loading="lazy" alt="" src="${shot(c)}">${c.qty>1?`<b>×${c.qty}</b>`:''}</button>`).join('')}</div>`).join('')}`,'wide')})});

/* ---------- LAYERS ----------
   Search, sheets and "Go through" stack up. Escape and the phone's back button close the top one. */
const layers=[];let guard=!!history.state?.layer,leaving=false;
/* One spare history entry while anything is open or changes are not copied, so the phone's back button asks first. Pushing one per layer let a fast close-and-open leave the page. */
const arm=()=>{if(!guard&&!leaving&&(layers.length||dirty())){guard=true;history.pushState({layer:1},'')}};
function openLayer(name,close){$('#toast').hidden=true;layers.push({name,close});arm()}
function shut(name){shutFrom(layers.findIndex(l=>l.name===name))}
function shutFrom(i){if(i<0)return;layers.splice(i).reverse().forEach(l=>l.close());setTimeout(()=>{if(!layers.length&&guard&&!dirty()){guard=false;leaving=true;history.back()}},60)}
addEventListener('popstate',()=>{if(leaving){leaving=false;arm();return}guard=false;if(layers.length)layers.pop().close();else if(dirty())menu(doneSheet);else return history.back();arm()});
const closeTop=()=>shutFrom(layers.length-1);
const views=[];let back=null;const S0=$('#sheet');
function sheet(html,cls=''){S0.className='sheet '+cls;S0.innerHTML=`<i class="grip"></i><button class="close" data-close aria-label="${views.length>1?'Back':'Close'}">×</button>${html}`;S0.scrollTop=0;
  if(S0.hidden){back=document.activeElement;S0.hidden=$('#shade').hidden=false;document.documentElement.classList.add('lock')}S0.focus({preventScroll:true})}
function menu(fn){if(views.length)views[views.length-1].y=S0.scrollTop;views.push({fn,y:0});cur=null;fn();openLayer('sheet',unmenu)}
function unmenu(){views.pop();foil.release();cur=null;S0.style.transform='';const v=views[views.length-1];if(v){v.fn();S0.scrollTop=v.y;return}S0.hidden=$('#shade').hidden=true;if(wide.matches||$('#find').hidden)document.documentElement.classList.remove('lock');UI.focus(back)}

/* ---------- ONE CARD ---------- */
let cur=null,curList=null;
function openCard(c,list){menu(()=>{cur=c.k;curList=list||order;drawCard(get(c.k)||c,true)})}
/* Rules text, split into phrases he can search with. */
const phrases=c=>c.text.split('\n').map(l=>l.replace(/\([^)]*\)/g,'').split(/(?<=[.,:])\s+/).filter(Boolean).map(p=>{const q=p.replace(/[.,:]$/,'').trim();return q.replace(/\{[^}]+\}/g,'').trim().length>7?`<button data-say="${esc(q.split(c.name).join('~'))}">${mana(esc(p))}</button>`:`<span>${mana(esc(p))}</span>`}).join(' ')).map(l=>`<p>${l}</p>`).join('');
function drawCard(c,fresh){const own=get(c.k),inD=own&&inDeck(c),i=curList.indexOf(c.k),n=curList.length,mine=c.cats.filter(y=>!isOut(y)),cs=[...new Set([...allCats(),...mine])].filter(x=>x!=='Commander').sort((a,b)=>nice(a).localeCompare(nice(b))),old=$('#sheet .catb')?.scrollTop;
  const cats=own?`<h3>Categories</h3><div class="catb"><div class="cats">${cs.map(x=>{const j=mine.indexOf(x);return `<span class="ct${j===0||(j===1&&lead(c))?' main':j>0?' also':''}"><button data-cat="${esc(x)}">${esc(nice(x))}</button><button data-uncat="${esc(x)}" aria-label="Remove ${esc(nice(x))}"${j<0?' class="no" tabindex="-1" aria-hidden="true"':''}>×</button></span>`}).join('')}<button class="newcat" data-newcat>+ New</button></div></div>`:'';
  sheet(`<div class="cv"><div class="cvi">${UI.card({...c,type:lead(c)?'Commander':c.type},c.colors||'C',{focus:true})}<div class="cvn"${n>1?'':' style="visibility:hidden"'}><button data-step="-1" aria-label="Previous card">‹</button><span>${i+1} of ${n}</span><button data-step="1" aria-label="Next card">›</button></div></div>
   <div class="cvt"><div class="cvh"><h2 title="${esc(c.name)}">${esc(c.name)}</h2><span>${mana(c.cost)}</span></div><div class="cvl"><p class="tl2" title="${esc(c.tline)}">${c.price?`$${c.price.toFixed(2)} · `:''}${esc(c.tline)}</p>${own&&(lead(c)||couldLead(c))?`<button class="lnk" data-cmdr>${lead(c)?'Not the commander':'Make commander'}</button>`:''}</div>
   <div class="acts2">${own?`<button class="btn gold" data-flip>${inD?'Move to Maybe':'Add to deck'}</button><div class="qt"><button data-q="-1" aria-label="One fewer">−</button><b>${c.qty}</b><button data-q="1" aria-label="One more">+</button></div><button class="btn" data-rm>Remove</button>`:`<button class="btn gold" data-new="deck">Add to deck</button><button class="btn" data-new="maybe">Add to Maybe</button>`}</div>
   <div class="rules"><small>${c.text?'Click a phrase to find cards that say the same':'No rules text'}</small>${phrases(c)}</div>${cats}</div></div>`,'card');if(old&&!fresh&&$('#sheet .catb'))$('#sheet .catb').scrollTop=old;
  if(fresh||lead(c)){const r=$('#sheet .rc');if(lead(c))foil.hold(r);if(fresh&&own&&lead(c))FXL.fx(c.ci||'C',r)}}
const known=k=>get(k)||results.get(k);
function step(d){const i=curList.indexOf(cur);if(i<0)return;const k=curList[(i+d+curList.length)%curList.length],c=known(k);if(!c)return;foil.release();cur=k;drawCard(c);
  if(!reduce)$('#sheet .cvi .rc').animate([{transform:`translateX(${d*46}px)`,opacity:.2},{transform:'none',opacity:1}],{duration:190,easing:'ease-out'})}
$('#sheet').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const d=b.dataset,c=cur&&known(cur);
  if('close' in d)return closeTop();
  if(d.step)return step(+d.step);
  if('flip' in d){const i=curList.indexOf(cur),nx=curList[i+1]||curList[i-1];move([cur],inDeck(c)?'maybe':'deck');if(nx&&known(nx)&&nx!==cur){curList=curList.filter(k=>k!==cur);cur=nx;return drawCard(known(nx))}return closeTop()}
  if('cmdr' in d){makeLead(cur);return drawCard(get(cur))}
  if('rm' in d){remove([cur]);return closeTop()}
  if(d.new){add(c,d.new,under());return closeTop()}
  if(d.q){qty(cur,+d.q);return get(cur)&&drawCard(get(cur))}
  if(d.cat){const own=c.cats.filter(x=>!isOut(x));if(own[0]===d.cat)return;const k=cur;file([k],d.cat);cur=k;return drawCard(get(k))}
  if(d.uncat){const own=c.cats.filter(x=>!isOut(x));if(own.length<2)return toast('A card needs one category');commit(`${c.name} out of ${nice(d.uncat)}`,some([cur],x=>{x.cats=x.cats.filter(y=>y!==d.uncat);return x}));return drawCard(get(cur))}
  if('newcat' in d){const n=prompt('Name the new category');if(n?.trim()){const k=cur;file([k],n.trim().replace(/[\[\]{},^]/g,''));cur=k;drawCard(get(k))}return}
  if(d.say){const s=d.say;shut('sheet');return openFind(`o:"${s.replace(/"/g,'')}"`)}
  if(d.jump!==undefined){go(+d.jump,true);return logSheet()}
  if(d.see){const x=get(d.see);if(x)openCard(x,[...new Set($$('#sheet [data-see]').map(b=>b.dataset.see))].filter(get));return}
  if('keysheet' in d)return menu(()=>keySheet());if(d.show)return point(d.show);
  if(d.bind)return listen(b);if('unbind' in d){binds={...DEF};store.set('binds',binds);draw();return keySheet()}
  if(d.load){return load(d.load)}
  if('copy' in d)return copy(b);if('over' in d){go(0);hist=hist.slice(0,1);return shut('sheet')}});
/* Swipe sideways for the next card, pull down to close. */
{let s=null;const S=$('#sheet');S.addEventListener('touchstart',e=>{s=e.touches.length===1?{x:e.touches[0].clientX,y:e.touches[0].clientY,top:S.scrollTop<=0&&!e.target.closest('.rules,.catb'),img:!!e.target.closest('.cvi')}:null},{passive:true});
 S.addEventListener('touchmove',e=>{if(!s)return;const dy=e.touches[0].clientY-s.y,dx=Math.abs(e.touches[0].clientX-s.x);if(s.top&&dy>8&&dy>dx*1.5)s.pull=true;if(s.pull)S.style.transform=`translateY(${Math.max(0,dy)}px)`},{passive:true});
 S.addEventListener('touchend',e=>{if(!s)return;const t=e.changedTouches[0],dx=t.clientX-s.x,dy=t.clientY-s.y;if(s.pull){dy>110?closeTop():S.style.transform=''}else if(s.img&&cur&&Math.abs(dx)>45&&Math.abs(dx)>Math.abs(dy)*1.6)step(dx<0?1:-1);s=null},{passive:true})}
$('#shade').onclick=closeTop;

/* ---------- VIEW, CHANGES, DECKS, DONE ---------- */
const opt=o=>Object.entries(o).map(([k,v])=>[k,v[0]]),OPTS=[['look','View as',[['stack','Stacks'],['grid','Grid'],['list','Text']]],['by','Group by',opt(BY)],['sort','Sort',opt(SORT)]];
function drawOpts(){const V=$('#vopts');if(!V.firstChild)V.innerHTML=OPTS.map(([k,n,l])=>`<div class="vo" role="group" aria-label="${n}"><span>${n}</span><div class="os">${l.map(([v,x])=>`<button data-set="${k}:${v}"${k==='look'?'':' title="Click to add a level. Hold to use only this."'}><sup></sup>${x}</button>`).join('')}</div></div>`).join('');
  for(const b of V.querySelectorAll('[data-set]')){const [k,v]=b.dataset.set.split(':'),i=k==='look'?-1:view[k].indexOf(v),on=k==='look'?view.look===v:i>=0;b.setAttribute('aria-pressed',on);b.firstChild.textContent=i>=0?i+1:''}
  drawSizes()}
/* Card size: one button that opens a row of cards, small to large. It stays open while he tries them. */
function drawSizes(){const P=$('#szp'),n=szMax()+1,v=Math.min(szMax(),view[szKey()]),b=$('#szb');b.disabled=view.look==='list';if(b.disabled)sizes(false);
  if(P.children.length!==n)P.innerHTML=Array.from({length:n},(_,i)=>`<button data-size="${i}" aria-label="Card size ${i+1} of ${n}"><i style="height:${Math.round(13+i*29/(n-1))}px"></i></button>`).join('');[...P.children].forEach((x,i)=>x.setAttribute('aria-pressed',i===v))}
function sizes(on){const P=$('#szp'),b=$('#szb');if(P.hidden===!on)return;P.hidden=!on;b.setAttribute('aria-expanded',on);if(on){const r=b.getBoundingClientRect(),w=P.offsetWidth;P.style.left=Math.max(8,Math.min(innerWidth-w-8,r.left+r.width/2-w/2))+'px'}}
$('#szb').onclick=()=>sizes($('#szp').hidden);$('#szp').addEventListener('click',e=>{const b=e.target.closest('[data-size]');if(b)resize(+b.dataset.size)});
addEventListener('pointerdown',e=>{if(!$('#szp').hidden&&!e.target.closest('#szp,#szb'))sizes(false)},{passive:true});
/* Click adds or removes a level, numbered in the order they were clicked. Holding keeps only that one. */
{let tm=0,did=false;const V=$('#vopts'),off=()=>{clearTimeout(tm);V.querySelector('.hold')?.classList.remove('hold')},set=(k,v)=>{view[k]=v;keepView();draw()};
 V.addEventListener('pointerdown',e=>{did=false;const b=e.target.closest('[data-set]');if(!b||b.dataset.set.startsWith('look'))return;const [k,v]=b.dataset.set.split(':');b.classList.add('hold');tm=setTimeout(()=>{did=true;off();set(k,[v]);navigator.vibrate?.(12)},420)});
 for(const n of ['pointerup','pointercancel','pointerleave'])V.addEventListener(n,off);V.addEventListener('contextmenu',e=>e.target.closest('[data-set]')&&!hover&&e.preventDefault());
 V.addEventListener('click',e=>{const b=e.target.closest('[data-set]');if(!b)return;if(did){did=false;return}const [k,v]=b.dataset.set.split(':');set(k,k==='look'?v:view[k].includes(v)?view[k].filter(x=>x!==v):[...view[k],v])})}
/* Keeps the card under the mouse, or the first one on screen, where it is while everything around it changes size. */
function resize(v){v=Math.max(0,Math.min(szMax(),v));if(v===view[szKey()]||view.look==='list')return;const top=$('.eh').offsetHeight,vis=t=>{const r=t?.getBoundingClientRect();return r&&r.bottom>top+20&&r.top<innerHeight},h=hot&&tiles.get(hot),t=scrollY>0&&(vis(h)?h:onScreen().flatMap(g=>[...g.querySelectorAll('.tile')]).find(vis));
  const parts=reduce?[]:[...$$('#list .gr'),...$$('#list .tile'),...$$('#list .gh,#list .sub h3,#mh')],from=parts.map(e=>e.classList.contains('gr')?groupBox(e):e.getBoundingClientRect()),y=t&&t.getBoundingClientRect().top;
  glides.forEach(a=>a.cancel());glides=[];$('#list').classList.add('still');closePile();view[szKey()]=v;keepView();size();drawSizes();if(t)scrollBy({top:t.getBoundingClientRect().top-y,behavior:'instant'});
  const to=parts.map(e=>e.getBoundingClientRect()),near=r=>r.bottom>-60&&r.top<innerHeight+60,o={duration:340,easing:'cubic-bezier(.3,.7,.2,1)'};
  parts.forEach((e,i)=>{const a=from[i],b=to[i];if(!(near(a)||near(b))||!b.width)return;const gr=e.classList.contains('gr'),card=e.classList.contains('tile'),m=`translate(${a.left-b.left}px,${a.top-b.top}px)`+(gr?` scale(${a.width/b.width},${a.height/b.height})`:card?` scale(${a.width/b.width})`:'');glides.push(e.animate([{transform:m,transformOrigin:'0 0'},{transform:gr||card?'translate(0,0) scale(1)':'translate(0,0)',transformOrigin:'0 0'}],gr?{...o,pseudoElement:'::before'}:o))});
  requestAnimationFrame(()=>$('#list').classList.remove('still'))}
/* Everything slides from where it is on screen right now, so quick clicks run on smoothly. A group's panel is its ::before, which stretches without stretching the cards. */
let glides=[];
function groupBox(g){const r=g.getBoundingClientRect(),m=getComputedStyle(g,'::before').transform;if(m==='none')return r;const k=new DOMMatrix(m);const left=r.left+k.e,top=r.top+k.f,width=r.width*k.a,height=r.height*k.d;return {left,top,width,height,right:left+width,bottom:top+height}}
/* What one step did, read from the cards before and after it. Cards that made the same trip share a row. */
const spot=c=>({side:inDeck(c)?'Deck':'Maybe',sub:nice(role(c))+(c.qty>1?` ×${c.qty}`:'')});
function step1(i){const a=new Map(hist[i-1].cards.map(c=>[c.k,c])),b=new Map(hist[i].cards.map(c=>[c.k,c])),m=new Map(),put=(c,f,t)=>{const k=JSON.stringify([f,t]);m.get(k)?.l.push(c)||m.set(k,{l:[c],f,t})};
  for(const [k,c] of b){const p=a.get(k);if(p===c)continue;if(!p)put(c,{side:'New'},spot(c));else{const f=spot(p),t=spot(c);if(JSON.stringify(f)===JSON.stringify(t)){const all=x=>x.cats.filter(n=>!isOut(n)).map(nice).join(', ');if(all(p)===all(c))continue;f.sub=all(p);t.sub=all(c)}put(c,f,t)}}
  for(const [k,c] of a)if(!b.has(k))put(c,spot(c),{side:'Removed'});return [...m.values()]}
const pill=(p,o)=>`<div class="hp ${p.side.toLowerCase()}"><b>${p.side}</b>${p.sub&&(p.sub!==o.sub||p.side===o.side||!o.sub)?`<small>${esc(p.sub)}</small>`:''}</div>`;
const stepRow=({l,f,t})=>`<div class="hr"><div class="hc"><div class="hi">${l.slice(0,4).map(c=>`<button data-see="${c.k}" aria-label="${esc(c.name)}"><img loading="lazy" alt="" src="${shot(c)}"></button>`).join('')}</div><span>${l.length===1?esc(l[0].name):`${l.length} cards<small>${esc(l.slice(0,6).map(c=>c.name).join(', '))}${l.length>6?` and ${l.length-6} more`:''}</small>`}</span></div>${pill(f,t)}<svg class="ha" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h15m-6-6 6 6-6 6"/></svg>${pill(t,f)}</div>`;
const RW='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5 4 9l4 4M4 9h10a6 6 0 0 1 0 12h-3"/></svg>';
function logSheet(){const un=hist.length-1-at,row=i=>{const r=i?step1(i):[],tip=i?'Put the deck back to how it was right after this change. Newer changes are undone.':'Undo every change and return to the deck as it was loaded.';return `<li class="${i===at?'now':''}"><div class="hs"><em>${i||''}</em>${i===at?'<b>Now</b>':`<button class="ic tip" data-jump="${i}" data-tip="${tip}" aria-label="${tip}">${RW}</button>`}</div><div class="hb">${i?r.map(stepRow).join('')||`<p>${esc(hist[i].label)}</p>`:`<p>${esc(hist[0].label)}</p>`}</div></li>`};
  sheet(`<h2>Changes</h2>${un?`<p class="un">${un} change${un>1?'s':''} undone <button class="btn" data-jump="${hist.length-1}">Redo ${un>1?'all':'it'}</button></p>`:''}${at?'<div class="hh"><span>Card</span><span>From</span><i></i><span>To</span></div>':un?'':'<p class="tl2">Nothing has changed yet.</p>'}<ol class="hist">${Array.from({length:at+1},(_,i)=>row(at-i)).join('')}</ol>`,'wide')}
function deckSheet(){sheet(`<h2>Your decks</h2><div class="dks">${[...RAW].sort((a,b)=>a[1].localeCompare(b[1])).map(r=>`<button data-load="${r[0]}"${r[0]==deck?.id?' aria-current="true"':''}>${UI.deck({id:r[0],name:r[1],col:r[2],games:[]},{mini:true})}<b>${esc(r[1])}</b></button>`).join('')}</div>`,'wide')}
function diff(){const a=new Map(hist[0].cards.map(c=>[c.k,c])),b=new Map(cards.map(c=>[c.k,c])),o={in:[],out:[],new:[],gone:[],ch:[]};
  for(const [k,c] of b){const p=a.get(k);if(!p)(inDeck(c)?o.in:o.new).push(c);else if(inDeck(p)!==inDeck(c))(inDeck(c)?o.in:o.out).push(c);else if(p.qty!==c.qty||p.cats.join()!==c.cats.join())o.ch.push(c)}
  for(const [k,c] of a)if(!b.has(k))(inDeck(c)?o.out:o.gone).push(c);return o}
function doneSheet(){const d=diff(),n=total(cards.filter(inDeck)),row=(t,l,s)=>l.length?`<div class="df"><h3>${t} <em>${l.length}</em></h3><p>${l.map(c=>`<span class="${s}">${esc(c.name)}</span>`).join('')}</p></div>`:'',any=Object.values(d).some(l=>l.length);
  sheet(`<h2>${any?'Take it back to Archidekt':'Nothing changed yet'}</h2>${any?`<p class="big"><b class="${n===100?'ok':''}">${n}</b> cards in the deck</p>${row('Into the deck',d.in,'p')}${row('Out of the deck',d.out,'m')}${row('New in Maybe',d.new,'')}${row('Removed from Maybe',d.gone,'m')}${row('Category or copies',d.ch,'')}${isToday(stamp.at)?'':`<div class="old"><p>These changes are on top of the copy from ${UI.date(new Date(stamp.at))}. If you changed the deck on Archidekt since then, import its list first. Your changes here are kept.</p>${IMP}</div>`}`:''}
   <ol class="steps"><li><button class="btn gold" data-copy>Copy decklist</button></li><li><a class="btn" href="https://archidekt.com/decks/${deck.id}" target="_blank" rel="noopener">Open on Archidekt ↗</a><span>Open Import, replace all the text with the copy, and save.</span></li></ol><div class="end"><button class="lnk" data-leave>${dirty()?'Leave without copying':'Close the editor'}</button>${any?'<button class="lnk" data-over>Start over</button>':''}</div>`,'opt done')}
let copied=null;const dirty=()=>at>0&&hist[at]!==copied;
async function copy(b){const t=toText(deck,[...cards].sort((a,b)=>a.name.localeCompare(b.name)));let ok=false;try{await navigator.clipboard.writeText(t);ok=true}catch{const a=el('textarea','');a.value=t;$('#sheet').append(a);a.select();try{ok=document.execCommand('copy')}catch{}a.remove()}b.textContent=ok?'Copied':'Copy failed';if(ok){copied=hist[at];lastCopy=t;if(at)keep('copy',cards);$('[data-leave]').textContent='Close the editor';FXL.fx(identity()||'C',b)}setTimeout(()=>b.isConnected&&(b.textContent='Copy decklist'),2200)}
/* Back to the site. Changes that were not copied get the copy window first. */
let bye=false;const quit=()=>{bye=true;try{sessionStorage.removeItem('ed-'+deck.id)}catch{}if(new URL(document.referrer||'about:blank').origin===location.origin&&history.length>1)history.go(guard?-2:-1);else location.href='../'},leave=()=>dirty()?menu(doneSheet):quit();
addEventListener('pagehide',()=>{try{if(deck)sessionStorage.setItem('cc-deck',deck.id)}catch{}});

/* ---------- CURRENT LIST ----------
   The site holds a copy of each deck from last night. A list copied from Archidekt brings it up to date in one click,
   and is remembered on this device until a newer nightly copy exists. Changes already made here are put back on top. */
let stamp={at:0},lastCopy='';const IMP='<button class="btn" data-import>Import from clipboard</button>',isToday=t=>new Date(t).toDateString()===new Date().toDateString();
function keep(kind,l){const v={at:new Date().toISOString(),cats:deck.cats,cards:l},k='ed-'+kind+'-'+deck.id,put=()=>localStorage.setItem(k,JSON.stringify(v));try{put()}catch{try{Object.keys(localStorage).filter(x=>/^ed-(base|copy)-/.test(x)).forEach(x=>localStorage.removeItem(x));put()}catch{}}return v.at}
const drop1=kind=>{try{localStorage.removeItem('ed-'+kind+'-'+deck.id)}catch{}};
function drawFresh(){const c=store.get('copy-'+deck.id,null);$('#fresh').innerHTML=`<span>${stamp.how} ${UI.date(new Date(stamp.at))}</span>${IMP}${c&&c.at>stamp.at&&at===0?'<button class="btn" data-mine>Use the list you last copied here</button>':''}`}
async function readClip(){let t='';try{t=await navigator.clipboard.readText()}catch{}if(parseText(t).cards.length)return bring(t);howSheet(t.trim()?'What you copied is not a decklist.':'')}
function howSheet(msg){menu(()=>{sheet(`<h2>Import the current list</h2>${msg?`<p class="tl2">${msg}</p>`:''}<ol class="steps"><li><a class="btn" href="https://archidekt.com/decks/${deck.id}" target="_blank" rel="noopener">Open on Archidekt ↗</a><span>Open Import, select all the text and copy it.</span></li><li><button class="btn gold" data-import>Import from clipboard</button><span>Or paste it below.</span></li></ol><textarea id="pt" rows="4" placeholder="Paste the decklist here" aria-label="Paste the decklist here"></textarea>`,'opt');$('#pt').addEventListener('input',e=>parseText(e.target.value).cards.length&&bring(e.target.value))})}
/* Ctrl+V anywhere does the same as the button. */
addEventListener('paste',e=>{if(e.target.matches?.('input,textarea'))return;const t=e.clipboardData?.getData('text/plain')||'';if(parseText(t).cards.length){e.preventDefault();bring(t)}});
const front=n=>n.split('//')[0].trim().toLowerCase(),print=c=>front(c.name)+'|'+c.set.toLowerCase()+'|'+c.num;
async function lookUp(l){const got=[],ask=async ids=>{for(let i=0;i<ids.length;i+=75){const r=await fetch('https://api.scryfall.com/cards/collection',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({identifiers:ids.slice(i,i+75)})});if(!r.ok)throw new Error(r.status);got.push(...(await r.json()).data.map(fromScryfall))}};
  const find=p=>got.find(c=>print(c)===print(p))||got.find(c=>front(c.name)===front(p.name));
  await ask(l.map(p=>p.set&&p.num?{set:p.set,collector_number:p.num}:{name:front(p.name)}));const miss=l.filter(p=>!find(p));if(miss.length)await ask(miss.map(p=>({name:front(p.name)})));return find}
let busy=false;const importing=on=>{busy=on;document.body.classList.toggle('busy',on);$('#done').disabled=on;for(const b of $$('[data-import],[data-copy]')){b.disabled=on;if('import' in b.dataset)b.textContent=on?'Importing':'Import from clipboard'}};
async function bring(text,sure){if(busy||!deck)return;if(lastCopy&&text.replace(/\r/g,'').trim()===lastCopy.trim())return toast('That is the list you just copied from here');
  const {cards:list,bad}=parseText(text),base=hist[0].cards,mineK=new Set(base.map(c=>c.k)),pool=[...base,...cards.filter(c=>!mineK.has(c.k))],have=new Set(pool.map(c=>front(c.name))),hit=list.filter(p=>have.has(front(p.name))).length;
  if(!sure&&hit<list.length*.4)return menu(()=>{sheet(`<h2>Is this the right deck?</h2><p class="tl2">Only ${hit} of the ${list.length} cards you copied are in ${esc(deck.name)}. Importing replaces the whole list.</p><div class="end"><button class="btn gold" data-sure>Import anyway</button><button class="btn" data-close>Cancel</button></div>`,'opt');$('[data-sure]').onclick=()=>{closeTop();bring(text,true)}});
  importing(true);try{
  const used=new Set(),take=f=>{const c=pool.find(c=>!used.has(c.k)&&f(c));if(c)used.add(c.k);return c},to=list.map(p=>[p,take(c=>print(c)===print(p))]);for(const x of to)if(!x[1])x[1]=take(c=>front(c.name)===front(x[0].name));
  const need=to.filter(([p,c])=>!c||(p.set&&print(c)!==print(p))).map(x=>x[0]);let find=()=>null;if(need.length){try{find=await lookUp(need)}catch{if(to.some(([p,c])=>!c))return toast('Could not look up the new cards. Check your connection and try again.')}}
  const cats={...deck.cats},flags=/\{(noDeck|noPrice|top)\}/i.test(text),tagged=list.some(p=>p.cats.length);let lost=0,n=0;
  for(const p of list)for(const {n:k,...f} of p.cats)if(!cats[k]||flags)cats[k]={...f,out:f.out||k==='Maybeboard'||k==='Sideboard'};
  const now=to.map(([p,c])=>{const f=need.includes(p)?find(p):null,d=f||c;if(!d)lost++;return {...(d||{type:'Other',tline:'',mv:0,cost:'',colors:'',ci:'',text:'',price:0,rarity:'',artist:'',makes:'',uid:'00000000-0000-0000-0000-000000000000',added:0}),k:c?c.k:'p'+Date.now().toString(36)+n++,added:c?c.added:Date.now(),name:d?d.name:p.name,qty:p.qty,foil:p.foil,set:p.set||d?.set||'',num:p.num||d?.num||'',label:p.label||c?.label||'',cats:tagged?p.cats.map(x=>x.n):c?.cats||(d?[d.type]:[])}});
  const byK=l=>new Map(l.map(c=>[c.k,c])),was=byK(base),is=byK(now),cur=byK(cards),key=c=>[c.qty,c.foil,c.set,c.num,c.cats.join()].join('|'),
    add=now.filter(c=>!was.has(c.k)).length,gone=base.filter(c=>!is.has(c.k)).length,ch=now.filter(c=>was.has(c.k)&&key(was.get(c.k))!==key(c)).length;
  /* His changes from before the import, put back on top. */
  let next=now;if(at){next=now.filter(c=>!was.has(c.k)||cur.has(c.k)).map(c=>{const o=was.get(c.k),m=cur.get(c.k);return o&&m&&m!==o&&key(m)!==key(o)?{...c,qty:m.qty,cats:m.cats}:c});next.push(...cards.filter(c=>!was.has(c.k)&&!is.has(c.k)))}
  deck.cats=cats;const t=keep('base',now);drop1('copy');deck.updated='i'+t;stamp={at:t,how:'Imported'};hist=[{label:'Imported from Archidekt',cards:now}];at=0;cards=now;copied=null;
  if(at===0&&next!==now&&!same(now,next)){hist.push({label:'Your changes from before the import',cards:next});at=1;cards=next}
  tiles.clear();secs.clear();sel.clear();loadSlots();save();while(layers.some(l=>l.name==='sheet')&&!$('#sheet.done'))closeTop();if($('#sheet.done')&&!$('#sheet').hidden)doneSheet();draw();drawSel();drawFresh();
  const bits=[add&&`${add} added`,gone&&`${gone} removed`,ch&&`${ch} changed`].filter(Boolean);toast((bits.length?'Imported: '+bits.join(', '):'Already up to date')+(lost?`. ${lost} not recognized, kept by name`:'')+(bad.length?`. ${bad.length} line${bad.length>1?'s':''} skipped`:''))}finally{importing(false)}}
function useMine(){const c=store.get('copy-'+deck.id,null);if(!c)return;deck.cats=c.cats;deck.updated='i'+c.at;stamp={at:c.at,how:'Copied'};hist=[{label:'The list you last copied here',cards:c.cards}];at=0;cards=c.cards;copied=null;keepAs(c);tiles.clear();secs.clear();loadSlots();draw();drawSel();drawFresh()}
const keepAs=c=>{try{localStorage.setItem('ed-base-'+deck.id,JSON.stringify({...c,how:'Copied'}))}catch{}drop1('copy')};
document.addEventListener('click',e=>{const b=e.target.closest('[data-import],[data-mine],[data-leave]');if(!b)return;if('leave' in b.dataset)quit();else if('mine' in b.dataset)useMine();else readClip()});

/* ---------- SEARCH ----------
   Plain words look in names and rules text. Scryfall's own codes (t:elf, mv<=2) work too. */
const results=new Map(),cache=new Map(),flt={type:'',mv:'',own:true,sort:'edhrec',under:''};let ctl=null,qt=0,next=null,shownQ='',hi=-1,ids=[];let pins=store.get('pins',[]);
const under=()=>flt.under;
function openFind(q,cat){const f=$('#find'),i=$('#q');if(cat!==undefined)flt.under=cat;if(f.hidden){f.hidden=false;document.body.classList.add('finding');if(!wide.matches)document.documentElement.classList.add('lock');openLayer('find',()=>{f.hidden=true;document.body.classList.remove('finding');i.blur();if($('#sheet').hidden)document.documentElement.classList.remove('lock')})}
  filters();if(q!==undefined){i.value=q;run()}if(document.activeElement!==i)i.focus();if(!i.value)idle()}
/* The one search box: in the header on a computer with results under it, at the bottom on a phone with results above it. */
const seat=()=>{const h=$('#fh'),to=wide.matches?$('#sb'):$('#find');if(h.parentNode!==to)to.append(h)};seat();
const vv=window.visualViewport,fit=()=>{const f=$('#find').style;if(wide.matches||!vv){f.height=f.top='';return}f.height=vv.height+'px';f.top=vv.offsetTop+'px'};vv?.addEventListener('resize',fit);vv?.addEventListener('scroll',fit);fit();
$('#q').addEventListener('focus',()=>{if($('#find').hidden)openFind()});
function filters(){const t=[['','Any type'],['creature','Creature'],['instant','Instant'],['sorcery','Sorcery'],['artifact','Artifact'],['enchantment','Enchantment'],['planeswalker','Planeswalker'],['land','Land']],m=[['','Any cost'],['<=1','0–1'],['=2','2'],['=3','3'],['=4','4'],['>=5','5+']],s=[['edhrec','Most played'],['name','Name'],['cmc','Mana cost'],['usd','Price'],['released','Newest']],o=(k,l,n)=>`<select data-f="${k}" aria-label="${n}" class="${flt[k]&&k!=='sort'?'on':''}">${l.map(([v,x])=>`<option value="${esc(v)}"${flt[k]===v?' selected':''}>${esc(x)}</option>`).join('')}</select>`;
  const id=identity();$('#ff').innerHTML=`${cards.some(lead)?`<button class="chip" data-own aria-pressed="${flt.own}">${id?UI.orbs(id):''}Only your colors</button>`:''}${o('type',t,'Type')}${o('mv',m,'Mana cost')}${o('sort',s,'Order')}${o('under',[['','File by type'],...allCats().map(c=>[c,'File under '+nice(c)])],'Category for new cards')}`;
  $('#pins').innerHTML=pins.map((p,i)=>`<span class="ct also"><button data-pin="${i}">${esc(p)}</button><button data-unpin="${i}" aria-label="Forget this search">×</button></span>`).join('')+($('#q').value.trim()&&!pins.includes($('#q').value.trim())?'<button class="newcat" data-keep>Keep this search</button>':'')}
function query(q){q=q.trim();if(!q)return '';if(!/[:<>=]|^[-(!]/.test(q)){const w=q.replace(/"/g,'');q=`((${w.split(/\s+/).join(' ')}) or o:"${w}")`}
  const id=identity();return [q,'f:commander',flt.own&&cards.some(lead)?`id<=${id||'c'}`:'',flt.type&&'t:'+flt.type,flt.mv&&'mv'+flt.mv].filter(Boolean).join(' ')}
function idle(){ids=[];$('#fr').innerHTML='<p class="none">Search for a name, or for what a card does, like “whenever a creature dies”.<br>Scryfall codes such as t:goblin or mv&lt;=2 also work.</p>'}
function run(now){clearTimeout(qt);const raw=$('#q').value,q=query(raw);filters();hi=-1;if(!q){ctl?.abort();shownQ='';return idle()}near(raw);qt=setTimeout(()=>fetchPage(q+'|'+flt.sort,`https://api.scryfall.com/cards/search?order=${flt.sort}&dir=${flt.sort==='usd'||flt.sort==='released'?'desc':'auto'}&q=${encodeURIComponent(q)}`,raw),now?0:300)}
/* His own matching cards show at once, before the search answers. */
function near(raw){const w=raw.trim().toLowerCase();if(/[:<>=]/.test(w)||w.length<2){if(!ids.length)$('#fr').innerHTML='<p class="none">Searching</p>';return}
  const m=cards.filter(c=>c.name.toLowerCase().includes(w)||c.text.toLowerCase().includes(w)).slice(0,12);$('#fr').innerHTML=(m.length?`<h3>Already in this deck <em>${m.length}</em></h3><div class="res" id="mine">${m.map(cell).join('')}</div>`:'')+'<div id="web"><p class="none">Searching</p></div>';ids=m.map(c=>c.k);marks()}
async function fetchPage(key,url,raw,more){ctl?.abort();const c=ctl=new AbortController();try{let j=cache.get(url);if(!j){const r=await fetch(url,{signal:c.signal,headers:{Accept:'application/json'}});j=r.status===404?{data:[],total_cards:0}:r.ok?await r.json():Promise.reject(r.status);cache.set(url,j)}if(c.signal.aborted)return;
  let l=j.data.map(s=>{const f=fromScryfall(s);results.set(f.k,f);return f});if(!more){const w=raw.trim().toLowerCase();l=[...l.filter(x=>x.name.toLowerCase().startsWith(w)),...l.filter(x=>!x.name.toLowerCase().startsWith(w)&&x.name.toLowerCase().includes(w)),...l.filter(x=>!x.name.toLowerCase().includes(w))];$('#web')||($('#fr').innerHTML='<div id="web"></div>');if(!$('#mine'))ids=[];
    $('#web').innerHTML=l.length?`<h3>${j.total_cards.toLocaleString()} card${j.total_cards===1?'':'s'}</h3><div class="res" id="res"></div>`:'<p class="none">No cards match. Try fewer words, or turn off a filter.</p>'}
  $('#res')?.insertAdjacentHTML('beforeend',l.map(cell).join(''));ids.push(...l.map(x=>x.k));next=j.has_more?j.next_page:null;shownQ=key;marks()}catch(e){if(e.name!=='AbortError')($('#web')||$('#fr')).innerHTML='<p class="none">The search did not answer. Check your connection and try again.</p>'}}
const cell=c=>`<div class="rs" data-r="${c.k}"><button class="ri" data-open aria-label="${esc(c.name)}"><span>${esc(c.name)}</span><img loading="lazy" decoding="async" alt="" src="${shot(c)}"></button><div class="rb"><button data-to="deck">Deck</button><button data-to="maybe">Maybe</button></div></div>`;
const mine=c=>get(c.k)||cards.find(x=>x.name===c.name);
function marks(){for(const e of $$('#fr .rs')){const c=known(e.dataset.r),m=c&&mine(c),w=m?inDeck(m)?'deck':'maybe':'';if(e._w!==w){e._w=w;for(const b of e.querySelectorAll('[data-to]')){const on=b.dataset.to===w;b.setAttribute('aria-pressed',on);b.textContent=(on?'✓ ':'+ ')+(b.dataset.to==='deck'?'Deck':'Maybe')}}}$$('#fr .rs').forEach((e,i)=>e.classList.toggle('hi',i===hi))}
function put(e,where){const c=known(e.dataset.r),m=mine(c);if(m){if((where==='deck')===inDeck(m)){if(m.k[0]==='s')remove([m.k]);else move([m.k],where==='deck'?'maybe':'deck')}else move([m.k],where)}else{ghost(e.querySelector('img').getBoundingClientRect(),shot(c),where);add(c,where,under())}}
$('#fr').addEventListener('click',e=>{const r=e.target.closest('.rs');if(!r)return;const b=e.target.closest('[data-to]');if(b)return put(r,b.dataset.to);const c=known(r.dataset.r);openCard(mine(c)||c,ids.map(k=>mine(known(k))?.k||k))});
$('#fr').addEventListener('scroll',e=>{const f=e.target;if(next&&f.scrollTop+f.clientHeight>f.scrollHeight-900){const u=next;next=null;fetchPage(shownQ,u,'',true)}},{passive:true});
$('#q').addEventListener('input',()=>run());
$('#q').addEventListener('keydown',e=>{const n=$$('#fr .rs').length;if(e.key==='Enter'){e.preventDefault();const r=$$('#fr .rs')[hi];if(r)put(r,e.shiftKey?'maybe':'deck');else{run(true);if(!wide.matches)e.target.blur()}}
  else if(/^Arrow(Down|Up)$/.test(e.key)&&n){e.preventDefault();const row=Math.max(1,Math.round($('#fr').clientWidth/($('#fr .rs')?.offsetWidth+8||1)));hi=hi<0?0:Math.max(0,Math.min(n-1,hi+(e.key==='ArrowDown'?row:-row)));marks();$$('#fr .rs')[hi].scrollIntoView({block:'nearest'})}
  else if(/^Arrow(Left|Right)$/.test(e.key)&&hi>=0){e.preventDefault();hi=Math.max(0,Math.min(n-1,hi+(e.key==='ArrowRight'?1:-1)));marks();$$('#fr .rs')[hi].scrollIntoView({block:'nearest'})}});
$('#ff').addEventListener('change',e=>{flt[e.target.dataset.f]=e.target.value;e.target.dataset.f==='under'?filters():run(true)});$('#ff').addEventListener('click',e=>{if(e.target.closest('[data-own]')){flt.own=!flt.own;run(true)}});
$('#pins').addEventListener('click',e=>{const d=e.target.closest('button')?.dataset;if(!d)return;if(d.pin)openFind(pins[+d.pin]);else{if(d.unpin)pins.splice(+d.unpin,1);else pins.push($('#q').value.trim());store.set('pins',pins);filters()}});
$('#fx-x').onclick=()=>shut('find');$('#go').onclick=()=>openFind(undefined,'');

/* ---------- THE LIST: CLICK, HOLD TO SELECT, DRAG ---------- */
const L=$('#list');let hold=0,held=false;
const toggle=k=>{sel.has(k)?sel.delete(k):sel.add(k);tiles.get(k)?.classList.toggle('on',sel.has(k));drawSel()};
function drawSel(){const b=$('#selbar'),n=sel.size,inn=[...sel].some(k=>get(k)&&inDeck(get(k)));b.hidden=!n;document.body.classList.toggle('picking',!!n);for(const [k,t] of tiles)t.classList.toggle('on',sel.has(k));if(!n)return;
  b.innerHTML=`<b>${n}<span> selected</span></b><button class="btn gold" data-s="flip">${inn?'To Maybe':'To deck'}</button><select data-s="file" aria-label="File under a category"><option value="">File</option>${allCats().map(c=>`<option value="${esc(c)}">${esc(nice(c))}</option>`).join('')}</select><button class="btn" data-s="rm">Remove</button><button class="ic" data-s="x" aria-label="Clear selection">×</button>`}
$('#selbar').addEventListener('click',e=>{const s=e.target.closest('button')?.dataset.s,k=[...sel];if(s==='flip')move(k,k.some(x=>inDeck(get(x)))?'maybe':'deck');if(s==='rm')remove(k);if(s==='x'){sel.clear();drawSel()}});$('#selbar').addEventListener('change',e=>file([...sel],e.target.value));
/* Touch: hold to select, swipe sideways to move between the deck and Maybe. */
const canTouch=matchMedia('(pointer:coarse)').matches;$('#hint').hidden=!canTouch||store.get('swiped',false);
L.addEventListener('pointerdown',e=>{held=false;clearTimeout(hold);const t=e.target.closest('.tile');if(!t||e.pointerType==='mouse')return;const x=e.clientX,y=e.clientY,k=t.dataset.k,to=inDeck(get(k))?'maybe':'deck';let dx=0,sw=false;
  hold=setTimeout(()=>{held=true;toggle(k);navigator.vibrate?.(12)},380);
  const mv=v=>{dx=v.clientX-x;const dy=v.clientY-y;if(Math.hypot(dx,dy)>9)clearTimeout(hold);if(!sw&&!held&&!sel.size&&Math.abs(dx)>12&&Math.abs(dx)>Math.abs(dy)*1.3){sw=held=true;t.classList.add('slid');t.dataset.to=to==='maybe'?'Maybe':'Deck'}if(sw){t.style.transform=`translateX(${dx}px)`;t.classList.toggle('far',Math.abs(dx)>56)}};
  const end=v=>{clearTimeout(hold);removeEventListener('pointermove',mv);removeEventListener('pointerup',end);removeEventListener('pointercancel',end);if(!sw)return;t.classList.remove('slid','far');
    if(v.type==='pointerup'&&Math.abs(dx)>56){store.set('swiped',true);$('#hint').hidden=true;move([k],to)}else{t.style.transform='';if(!reduce)t.animate([{transform:`translateX(${dx}px)`},{transform:'none'}],{duration:160,easing:'ease-out'})}};
  addEventListener('pointermove',mv,{passive:true});addEventListener('pointerup',end);addEventListener('pointercancel',end)},{passive:true});
/* Stacks: the card under the mouse opens and the ones below slide down. What is open depends on where each title sat
   before anything moved, so going straight down the stack opens every card in turn. */
let pile=null,pi=-1;
function closePile(){if(!pile)return;for(const t of pile.children)t.style.transform='';pile.closest('.gr')?.classList.remove('up');pile=null;pi=-1}
L.addEventListener('pointermove',e=>{if(e.pointerType!=='mouse'||view.look!=='stack')return;const p=e.target.closest('.pile');if(p!==pile)closePile();if(!p)return;const w=p.clientWidth,strip=w*(680/488-1.21),i=Math.max(0,Math.min(p.children.length-1,Math.floor((e.clientY-p.getBoundingClientRect().top)/strip)));
  if(p===pile&&i===pi)return;pile=p;pi=i;p.closest('.gr').classList.add('up');[...p.children].forEach((t,j)=>t.style.transform=j>i?`translateY(${Math.round(w*1.21+5)}px)`:'');hot=p.children[i].dataset.k;peek()},{passive:true});
L.addEventListener('contextmenu',e=>{if(e.target.closest('.tile')&&(held||!hover))e.preventDefault()});
L.addEventListener('click',e=>{const t=e.target.closest('.tile');if(!t)return;if(held){held=false;return}const k=pile?.contains(t)&&hot?hot:t.dataset.k;if(sel.size||e.ctrlKey||e.metaKey||e.shiftKey)return toggle(k);openCard(get(k))});
L.addEventListener('pointerover',e=>{if(e.pointerType==='mouse'&&!e.target.closest('.pile')){closePile();hot=e.target.closest('.tile')?.dataset.k||null;peek()}},{passive:true});L.addEventListener('pointerleave',()=>{hot=null;closePile()});
L.addEventListener('focusin',e=>{const t=e.target.closest('.tile');if(t?.matches(':focus-visible'))hot=t.dataset.k});
let drag=[];L.addEventListener('dragstart',e=>{const k=(pile&&hot)||e.target.closest?.('.tile')?.dataset.k;if(!k)return;drag=sel.has(k)?[...sel]:[k];e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',get(k).name);setTimeout(()=>drag.length&&document.body.classList.add('dragging'))});
addEventListener('dragend',()=>{drag=[];document.body.classList.remove('dragging');$$('.over').forEach(x=>x.classList.remove('over'))});
const drop=e=>{if(!drag.length)return null;const t=e.target;return t.closest?.('#dz [data-tab]')||(view.by[0]==='cat'&&t.closest?.('.gr'))||t.closest?.('.side')};
addEventListener('dragover',e=>{const s=drop(e);$$('.over').forEach(x=>x!==s&&x.classList.remove('over'));if(s){e.preventDefault();s.classList.add('over')}});addEventListener('drop',e=>{const s=drop(e);if(!s)return;e.preventDefault();s.dataset.g!==undefined?place(drag,s.dataset.side,s.dataset.g):move(drag,s.dataset.tab||s.dataset.side)});

/* ---------- KEYS ---------- */
/* While the key is down the card under the mouse is shown large. Between two cards the last one stays, so nothing flickers. */
let peeking=false,seen=null,mx=0;
function peek(){const c=$('#sheet').hidden&&hot&&get(hot)||seen&&known(seen),p=$('#peek');if(!peeking||!c)return;p.classList.toggle('left',mx>innerWidth/2);if(!p.hidden&&p.dataset.k===c.uid)return;p.dataset.k=c.uid;p.hidden=false;p.innerHTML=`<img alt="" src="${shot(c,'large')}" style="background-image:url(${shot(c)})">`}
const unpeek=()=>{peeking=false;$('#peek').hidden=true};
addEventListener('pointermove',e=>{mx=e.clientX;const t=e.target.closest?.('[data-r],[data-see]');seen=t?t.dataset.r||t.dataset.see:null;if(peeking)peek()},{passive:true});
const ACT=[['move','Move a card between the deck and Maybe','Delete'],['more','One more copy','+'],['fewer','One fewer copy','-'],['remove','Remove a card completely','Shift+Delete'],['peek','Hold to see a card large','Space'],['open','Open a card','Enter'],['jump','Jump to the Maybeboard, stats, or back up','`'],['small','Smaller cards','['],['big','Bigger cards',']'],['search','Search','/'],['undo','Undo','Ctrl+Z'],['redo','Redo','Ctrl+Y'],['changes','See changes',''],['keys','See hotkeys','?']];
const DEF={...Object.fromEntries(ACT.map(a=>[a[0],a[2]])),...Object.fromEntries(Array.from({length:9},(_,i)=>['cat'+(i+1),String(i+1)])),any:true};let binds={...DEF,...store.get('binds',{})};
const show=k=>k||'';
function combo(e){let k=e.key;if(/^(Control|Shift|Alt|Meta|AltGraph|Dead)$/.test(k))return '';k={' ':'Space','=':'+',Backspace:'Delete'}[k]||k;const one=k.length===1,az=/^[a-z]$/i.test(k);if(az)k=k.toUpperCase();return (e.ctrlKey||e.metaKey?'Ctrl+':'')+(e.altKey?'Alt+':'')+(e.shiftKey&&(!one||az)?'Shift+':'')+k}
function keySheet(msg){const kb=(id)=>`<button class="kx" data-bind="${id}" aria-label="Change this hotkey">${esc(show(binds[id]))||'None'}</button>`,cs=allCats();sheet(`<h2>Hotkeys</h2><p class="tl2" id="kmsg">${esc(msg||'Click a key, then press the new one. Point at a card, or select several, to use them.')}</p><div class="kg"><div>${ACT.map(([id,n])=>`<div class="kr"><span>${n}</span>${kb(id)}</div>`).join('')}</div>
  <div><h3>File a card under</h3>${slots.map((c,i)=>`<div class="kr"><select data-slot="${i}" aria-label="Category for this key"><option value="">No category</option>${[...new Set([...cs,c])].filter(Boolean).map(x=>`<option value="${esc(x)}"${x===c?' selected':''}>${esc(nice(x))}</option>`).join('')}</select>${kb('cat'+(i+1))}</div>`).join('')}</div></div>
  <label class="kr any"><span>Typing any letter without a hotkey starts a search</span><input type="checkbox" id="kany"${binds.any?' checked':''}></label><button class="btn" data-unbind>Reset hotkeys</button>`,'wide')}
$('#sheet').addEventListener('change',e=>{const t=e.target;if(t.id==='kany'){binds.any=t.checked;store.set('binds',binds)}if(t.dataset.slot){const i=+t.dataset.slot;slots=slots.map((x,j)=>j===i?t.value:x===t.value?'':x);store.set('slots-'+deck.id,slots);draw();keySheet()}});
let hear=null;const quiet=()=>{hear=null;const w=$('.kx.wait');if(w){w.classList.remove('wait');w.textContent=binds[w.dataset.bind]||'None'}};
function listen(b){quiet();hear=b.dataset.bind;b.classList.add('wait');b.textContent='Press a key'}
$('#sheet').addEventListener('pointerdown',e=>{if(hear&&!e.target.closest('.kx.wait'))quiet()});
const nameOf=id=>id.startsWith('cat')?'File under '+(nice(slots[id.slice(3)-1])||'category '+id.slice(3)):ACT.find(a=>a[0]===id)[1];
addEventListener('keydown',e=>{if(!hear)return;if($('#sheet').hidden)return quiet();e.preventDefault();e.stopImmediatePropagation();if(e.key==='Escape')return quiet();const c=combo(e);if(!c||c==='Tab'||c==='Shift+Tab')return;const id=hear,had=Object.keys(binds).find(k=>k!=='any'&&k!==id&&binds[k]===c);hear=null;binds[id]=c;if(had)binds[had]='';store.set('binds',binds);draw();const y=$('#sheet').scrollTop;keySheet(had?`${c} moved here. “${nameOf(had)}” has no key now.`:`${nameOf(id)}: ${c}`);$('#sheet').scrollTop=y;UI.focus($(`[data-bind=${id}]`))},true);
addEventListener('keydown',e=>{const typing=e.target.matches?.('input,select,textarea'),k=e.key,c=combo(e),id=c&&Object.keys(binds).find(x=>x!=='any'&&binds[x]===c);
  if(k==='Escape'){if(!$('#szp').hidden)return sizes(false);if(sel.size&&!layers.length){sel.clear();drawSel()}else closeTop();return}
  if((id==='undo'||id==='redo')&&!typing){e.preventDefault();go(at+(id==='undo'?-1:1));if(!$('#sheet').hidden){if(cur)get(cur)?drawCard(get(cur)):closeTop();else if($('.hist'))logSheet()}return}
  if(id==='peek'&&!typing&&!e.target.closest?.('button,a')){e.preventDefault();if(!e.repeat){peeking=true;peek()}return}
  if(!$('#sheet').hidden){if(!typing&&cur&&/^Arrow(Left|Right)$/.test(k))step(k==='ArrowLeft'?-1:1);return}if(typing)return;
  const btn=e.target.closest?.('button,a');if(btn&&(k==='Enter'||k===' '))return;
  const on=sel.size?[...sel]:hot?[hot]:[],f=on[0]&&get(on[0]);
  if(id){e.preventDefault();if(id.startsWith('cat')){const n=slots[id.slice(3)-1];if(n&&f)file(on,n);return}
    if(id==='search')return openFind();if(id==='jump')return jump();if(id==='small'||id==='big')return resize(Math.min(szMax(),view[szKey()])+(id==='big'?1:-1));if(id==='changes')return menu(logSheet);if(id==='keys')return menu(()=>keySheet());if(!f)return;
    if(id==='move')move(on,inDeck(f)?'maybe':'deck');if(id==='remove')remove(on);if(id==='more'&&on.length===1)qty(f.k,1);if(id==='fewer'&&on.length===1)qty(f.k,-1);if(id==='open')openCard(f);return}
  if(binds.any&&/^[a-z]$/i.test(k)&&!e.ctrlKey&&!e.metaKey&&!e.altKey){e.preventDefault();const i=$('#q');openFind(k);i.setSelectionRange(1,1)}});
addEventListener('keyup',unpeek);addEventListener('blur',unpeek);

/* ---------- HELP ---------- */
const guideSheet=()=>sheet(guide({cards:[...cards.filter(lead),...sorted(cards.filter(c=>inDeck(c)&&!lead(c)&&c.type!=='Land'))].slice(0,8),shot,esc,key:id=>binds[id],touch:!hover,wide:wide.matches}),'guide wide');
/* Closes the guide and draws a frame around the real button for a moment. */
function point(id){while(layers.length)closeTop();setTimeout(()=>{const t=$('#'+id);if(!t)return;const top=$('.eh').offsetHeight;if(!t.closest('.eh')&&getComputedStyle(t).position!=='fixed')scrollTo({top:t.getBoundingClientRect().top+scrollY-top-24,behavior:'instant'});
  setTimeout(()=>{const r=t.getBoundingClientRect(),f=el('div','spot');f.style.cssText=`left:${r.left-6}px;top:${r.top-6}px;width:${r.width+12}px;height:${Math.min(r.height+12,innerHeight-r.top-8)}px`;document.body.append(f);const off=()=>{f.remove();removeEventListener('pointerdown',off);removeEventListener('scroll',off)};addEventListener('pointerdown',off);setTimeout(()=>addEventListener('scroll',off),100);
   f.animate(reduce?[{opacity:1},{opacity:1}]:[{opacity:0,transform:'scale(1.12)'},{opacity:1,transform:'none',offset:.12},{opacity:.35,offset:.3},{opacity:1,offset:.45},{opacity:.35,offset:.6},{opacity:1,offset:.75},{opacity:0}],{duration:3200}).onfinish=off},120)},160)}

/* ---------- WIRING ---------- */
function jump(){const top=$('.eh').offsetHeight+8,at=[...document.querySelectorAll('.mh')].map(h=>h.getBoundingClientRect().top+scrollY-top),end=document.documentElement.scrollHeight-innerHeight,y=at.find(v=>v>scrollY+8);scrollTo({top:y===undefined||scrollY>=end-4?0:y,behavior:reduce?'instant':'smooth'})}
$('#cmd').onclick=()=>{const l=cards.filter(lead);if(l[0])openCard(l[0],l.map(c=>c.k))};
$('#toast').onclick=e=>{if(e.target.closest('[data-undo]')){go(at-1);if(cur&&get(cur)&&!$('#sheet').hidden)drawCard(get(cur))}};
$('#back').onclick=leave;$('#help').onclick=()=>menu(guideSheet);$('#log').onclick=()=>menu(logSheet);$('#keys').onclick=()=>menu(()=>keySheet());$('#dn').onclick=()=>menu(deckSheet);$('#done').onclick=()=>menu(doneSheet);
addEventListener('beforeunload',e=>{if(!bye&&dirty())e.preventDefault()});
async function load(id){id=String(id).replace(/\D/g,'');if(dirty()&&!confirm('Leave this deck? Changes you have not copied are lost.'))return;if(!$('#sheet').hidden)shut('sheet');$('#dname').textContent='Loading';let d=null;
  const load1=async f=>{const r=await fetch(`decks/${f}.json`,{cache:'no-cache'});if(!r.ok)throw 0;return r.json()};let when=null;try{[d,when]=await Promise.all([load1(id),load1('saved').catch(()=>({}))])}catch{}
  if(!d){$('#dname').textContent=deck?.name||'No deck';return toast('That deck did not load. Check your connection and try again.')}
  if(deck)try{sessionStorage.removeItem('ed-'+deck.id)}catch{}
  let how='Saved',t=when[id]||d.updated,b0=store.get('base-'+id,null);if(b0&&b0.at>t){d.cats=b0.cats;d.cards=b0.cards;d.updated='i'+b0.at;t=b0.at;how=b0.how||'Imported'}
  deck=d;stamp={at:t,how};if(b0&&how==='Saved')drop1('base');if((store.get('copy-'+id,null)?.at||'')<=t)drop1('copy');tiles.clear();sel.clear();secs.clear();hist=[{label:'Loaded from Archidekt',cards:d.cards}];at=0;copied=null;lastCopy='';cards=d.cards;
  let b=null;try{b=JSON.parse(sessionStorage.getItem('ed-'+id))}catch{}
  $('#dname').textContent=d.name;document.title=d.name+' · Deck editor';
  history.replaceState(history.state,'','?deck='+id);
  if(b?.cards&&b.updated===d.updated){Object.assign(deck.cats,b.cats);hist.push({label:'Picked up where you left off',cards:b.cards});at=1;cards=b.cards;toast('Picked up where you left off',true)}
  loadSlots();draw();drawSel();drawFresh();arm();scrollTo(0,0)}
wide.addEventListener('change',()=>{seat();fit();document.documentElement.classList.toggle('lock',!wide.matches&&!$('#find').hidden);draw()});
load(new URLSearchParams(location.search).get('deck')||RAW[0][0]);
