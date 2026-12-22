'use strict';
{
/* ---------- TEST MODE ----------
   ?test makes renders repeatable for screenshot tests: seeded randomness, no live sheet fetch.
   Tests also freeze time with Playwright's clock. See CLAUDE.md. */
const TEST=new URLSearchParams(location.search).has('test');
if(TEST){let a=0x9e3779b9;Math.random=()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};document.documentElement.classList.add('test')}
/* ---------- DATA ---------- */

// His "Finished Decks" Archidekt folder: [id, name, colors, art ref, themes]

/* ---------- HELPERS ---------- */
const $=s=>document.querySelector(s);
const norm=s=>String(s).toLowerCase().replace(/[^a-z0-9]/g,'');
const {esc,MC,orbs,sig,reduce,foil}=UI,{fx,tapFx,scr}=FXL;
document.addEventListener('error',e=>{if(e.target.tagName==='IMG')e.target.remove()},true);
const pct=(a,b)=>b?Math.round(a/b*100):0;
const vibe=s=>{s=s.toLowerCase();
  if(/^amazing/.test(s))return 5;
  if(/^(really (good|solid|intense)|great)/.test(s))return 4.5;
  if(/^(good|pretty (solid|good))/.test(s))return 4;
  if(/^(not bad|fine|pretty alright|not the worst|not terrible)/.test(s))return 3;
  if(/^(ok|meh|mid)/.test(s))return 2;
  return 1.5};
const satLabel=s=>s.split('(')[0].trim()||s;

let DECKS=[],G=[];
function compute(){
  G=GAMES.map((r,i)=>({i,date:r[0],deck:r[1],win:/^w/i.test(r[2]),place:+r[3]||0,turns:+r[4]||0,sat:r[5]||'',why:r[6]||''}));
  DECKS=RAW.map(([id,name,col,art,tags],order)=>{const games=G.filter(g=>norm(g.deck)===norm(name));const w=games.filter(g=>g.win).length;
    const last=G.reduce((a,g)=>norm(g.deck)===norm(name)?g.i:a,-1);
    return {id,name,col,art,tags:tags.split(' '),order,games,last,w,l:games.length-w,rate:games.length?w/games.length:-1,
      turns:games.length?games.reduce((a,g)=>a+g.turns,0)/games.length:0,place:games.length?games.reduce((a,g)=>a+g.place,0)/games.length:0,vibe:games.length?games.reduce((a,g)=>a+vibe(g.sat),0)/games.length:0}});
  G.forEach(g=>{g.d=DECKS.find(d=>norm(d.name)===norm(g.deck))});
}
const deckColor=d=>MC[d?d.col[0]:'C'];

/* ---------- HERO ---------- */
function renderHero(){
  const pl=DECKS.filter(d=>d.games.length),n=G.length,pick=[];
  /* Four facts, never a wrong one: if one deck holds two of them it shows once with both.
     A tie goes to a deck that is not up there yet. Win rate counts decks with at least 3 games. */
  const add=(tag,list,score,only)=>{if(!list.length)return;const best=Math.max(...list.map(score)),tied=list.filter(d=>score(d)===best).sort((a,b)=>b.games.length-a.games.length||b.last-a.last);
    const d=tied.find(x=>!pick.some(p=>p.d===x));if(d)pick.push({tags:[tag],d});else if(!only)pick.find(p=>p.d===tied[0]).tags.push(tag)};
  const some=pl.filter(d=>d.games.length>=3);
  add('Last played',pl,d=>d.last);add('Most played',pl,d=>d.games.length);add('Highest win rate',some.length?some:pl,d=>d.rate);add('Highest rated',pl,d=>d.vibe);
  if(pick.length<3)add('Most wins',pl,d=>d.w,true);
  /* The live game log arrives a moment after the page. Leave the boxes alone unless they really changed, or they blink. */
  const box=$('#heroDecks'),key=pick.map(p=>[p.tags,p.d.id,p.d.w,p.d.l].join()).join('|');
  if(box.dataset.key!==key){const first=!box.dataset.key;box.dataset.key=key;box.dataset.n=pick.length;box.innerHTML=pick.map((p,i)=>UI.deck(p.d,{tag:p.tags,delay:first?150+i*110:-1})).join('')}
  const ten=G.slice(-10);
  $('#heroStats').innerHTML=`<span><b>${n}</b> games played</span><span class="form" role="img" aria-label="Last ${ten.length} games: ${ten.map(g=>g.win?'win':'loss').join(', ')}">Last ${ten.length}<span>${ten.map(g=>`<i class="${g.win?'w':''}" title="${esc(UI.dateText(g.date)+', '+g.deck+', '+(g.win?'win':'loss'))}"></i>`).join('')}</span></span>`;
}
/* The mana circle lights up in the colors of a deck only while it is being looked at. */
const light=c=>{$('#top').dataset.lit=c},heroDeck=e=>e.target.closest?.('#heroDecks .dk');
for(const [on,off] of [['pointerover','pointerout'],['focusin','focusout']]){
  document.addEventListener(on,e=>{const k=heroDeck(e);if(k&&(on!=='focusin'||e.target.matches(':focus-visible')))light(k.dataset.col)},{passive:true});
  document.addEventListener(off,e=>{const k=heroDeck(e);if(k&&!k.contains(e.relatedTarget))light('')},{passive:true})}

/* ---------- VAULT ---------- */
const colorSel=new Set();let showOnly='all',expanded=false;
function renderChips(){
  const opts=[['W','White'],['U','Blue'],['B','Black'],['R','Red'],['G','Green'],['C','Colorless']];
  $('#colorChips').innerHTML=opts.map(([k,n])=>`<button class="chip" data-c="${k}" aria-pressed="false">${orbs(k)}${n}</button>`).join('')+
    `<button class="chip" data-s="played" aria-pressed="false">Played</button><button class="chip" data-s="new" aria-pressed="false">Never played</button>`;
}
let gridKey='';
function renderGrid(live){
  const q=norm($('#q').value),sort=$('#sort').value;
  let list=DECKS.filter(d=>(!q||norm(d.name).includes(q))&&[...colorSel].every(c=>d.col.includes(c))&&(showOnly==='all'||(showOnly==='played'?d.games.length:!d.games.length)));
  const by={recent:(a,b)=>b.last-a.last||a.order-b.order,played:(a,b)=>b.games.length-a.games.length||b.w-a.w,wins:(a,b)=>b.w-a.w||b.rate-a.rate,rate:(a,b)=>b.rate-a.rate||b.games.length-a.games.length,name:(a,b)=>a.name.localeCompare(b.name)};
  list.sort(by[sort]);
  const total=list.length,lim=!expanded&&!q&&total>4;if(lim)list=list.slice(0,4);
  const key=list.map(d=>[d.id,d.w,d.l].join()).join('|')+list.length;if(live===true&&key===gridKey)return;gridKey=key;
  $('#grid').innerHTML=list.length?list.map((d,i)=>UI.deck(d,{delay:live===true?-1:Math.min(i,12)*40})).join('')
    :'<p class="empty">No decks match.</p>';
  $('#more').hidden=!!q||total<=4;$('#more').textContent=expanded?'Show fewer':`Show all ${total} decks`;
  $('#vaultSub').textContent=`${DECKS.length} finished decks, ${DECKS.filter(d=>d.games.length).length} with logged games. Sorted by most recently played.`;
}

/* ---------- MODAL ---------- */
function openDeck(id){
  const d=DECKS.find(x=>x.id==id);if(!d)return;
  const ov=$('#ov'),m=$('#modal');
  m.setAttribute('style',sig(d.col));
  m.innerHTML=`<button class="close" id="mclose" aria-label="Close">×</button>
   <div class="mart" data-col="${d.col}" data-art="${d.id}" role="button" tabindex="0" aria-label="View art full screen"><img decoding="async" src="art/hd/${d.id}.jpg" alt="Commander art for ${esc(d.name)}"></div>
   <div class="mhead"><div class="mcard">${UI.card(d.id,d.col)}</div><div><div class="pips">${orbs(d.col)}</div><h2>${esc(d.name)}</h2><p>${esc(UI.cardName(d.id))}</p></div><button class="btn gold" id="seeCards" data-list="${d.id}"><span class="fan3" aria-hidden="true"><i></i><i></i><i></i></span>View all cards</button></div>
   <div class="mbody">
   ${d.games.length?`<div class="mstats"><div><b>${d.w}–${d.l}</b><span>record</span></div><div><b>${pct(d.w,d.games.length)}%</b><span>win rate</span></div><div><b>${d.turns.toFixed(1)}</b><span>avg turns</span></div><div><b>${'★'.repeat(Math.round(d.vibe))}</b><span>fun rating</span></div></div>
   <h3>Timeline</h3>${UI.timeline(d)}`
   :`<p style="color:var(--mute);margin-top:18px">No games logged yet.</p>`}
   <p style="margin-top:24px"><a href="https://archidekt.com/decks/${d.id}">Open this deck on Archidekt ↗</a></p></div>`;
  ov.classList.add('on');document.body.style.overflow='hidden';$('#mclose').focus();setTimeout(()=>{const c=m.querySelector('.rc');if(c?.isConnected&&ov.classList.contains('on')){fx(d.col,c);foil.play(c)}},380);
}
/* The page behind stays still while any full-screen layer is open. */
const unlock=()=>{if(!['#ov','#dv','#av'].some(s=>$(s).classList.contains('on')))document.body.style.overflow=''};
function closeDeck(){foil.release();$('#ov').classList.remove('on');unlock()}

/* ---------- BATTLES ---------- */
let pickedGame=G.length-1;
function renderBattles(){
  $('#tl').innerHTML=G.map(g=>`<button class="pip ${g.win?'win':''}" style="--c:${deckColor(g.d)}" data-g="${g.i}" aria-pressed="${g.i===pickedGame}" aria-label="${esc(UI.dateText(g.date)+' '+g.deck+' '+(g.win?'win':'loss'))}"></button>`).join('');
  showGame(pickedGame);
  const played=DECKS.filter(d=>d.games.length).sort((a,b)=>b.w-a.w||b.rate-a.rate||b.games.length-a.games.length);
  const mx=Math.max(...played.map(d=>d.games.length));
  $('#lb').innerHTML=played.map(d=>`<div class="lbr" data-id="${d.id}">${mini(d)}${nameBtn(d)}<span class="tr" style="width:${d.games.length/mx*100}%"><i class="w" style="width:${pct(d.w,d.games.length)}%"></i><i class="l" style="width:${100-pct(d.w,d.games.length)}%"></i></span><b>${d.w}–${d.l}</b></div>`).join('');
  const pc=[1,2,3,4].map(p=>G.filter(g=>g.place===p).length),pm=Math.max(...pc);
  const pcol=['var(--gold)','#c9d4e8','#d58a52','#6e6590'];
  $('#place').innerHTML=pc.map((c,i)=>`<div class="hr"><span>${UI.place(i+1)}</span><span class="tr"><i style="width:${c/pm*100}%;background:${pcol[i]}"></i></span><b>${c}</b></div>`).join('');
  const tb=[['≤7',g=>g.turns<=7],['8–9',g=>g.turns>=8&&g.turns<=9],['10–11',g=>g.turns>=10&&g.turns<=11],['12+',g=>g.turns>=12]].map(([l,f])=>[l,G.filter(f).length,G.filter(g=>f(g)&&g.win).length]);
  const tm=Math.max(...tb.map(t=>t[1]));
  $('#turns').innerHTML=tb.map(([l,c,w])=>`<div class="hr"><span>${l}</span><span class="tr"><i style="width:${c/tm*100}%;background:linear-gradient(90deg,#4fa8ff,#b388ff)"></i></span><b>${c}</b></div>`).join('');
  const longest=G.reduce((a,g)=>g.turns>a.turns?g:a,G[0]||{turns:0,deck:''});
  const fun=G.filter(g=>vibe(g.sat)>=4).length;
  const fav=[...DECKS].sort((a,b)=>b.games.length-a.games.length)[0];
  const tile=(d,n,b,t)=>`<div class="sd"${d?` data-id="${d.id}"`:''}>${mini(d)}<div><b>${b}</b><span>${t}</span>${d?nameBtn(d):esc(n)}</div></div>`;
  $('#mini').innerHTML=tile(longest.d,longest.deck,`${longest.turns} turns`,'Longest game')+(fav?tile(fav,'',`${fav.games.length} games`,'Most played'):'')+`<div class="sr"><b>${pct(fun,G.length)}%</b><span>of games rated good or better</span></div>`;
}
/* A deck's name that opens the deck. Plain text if the log names a deck that is not in his folder. */
const nameBtn=d=>`<button type="button" class="dn-b" data-id="${d.id}">${esc(d.name)}</button>`,deckName=g=>g.d?nameBtn(g.d):esc(g.deck),mini=d=>d?UI.deck(d,{mini:true}):'';
function showGame(i){const g=G[i];if(!g){$('#story').innerHTML='';return}pickedGame=i;
  document.querySelectorAll('.pip').forEach(p=>p.setAttribute('aria-pressed',+p.dataset.g===i));
  $('#story').innerHTML=`<div class="st"><div class="meta">${UI.date(g.date)}<span class="res ${g.win?'w':'l'}">${g.win?'Win':'Loss'}</span>${UI.place(g.place)}<span>${g.turns} turns</span><span>Game ${i+1} of ${G.length}</span></div>
   <h3>${deckName(g)}</h3><div>${esc(g.why)}</div><q>“${esc(g.sat)}”</q></div>${g.d?UI.deck(g.d,{info:false,delay:-1}):''}`}

/* ---------- TONIGHT'S DECK (pack) ---------- */
const POOLS=[['all','Any deck',()=>true],['new','Never played',d=>!d.games.length],['hot','Winning record',d=>d.games.length&&d.rate>=.5],['redeem','No wins yet',d=>d.games.length&&!d.w],['W','White',d=>d.col.includes('W')],['U','Blue',d=>d.col.includes('U')],['B','Black',d=>d.col.includes('B')],['R','Red',d=>d.col.includes('R')],['G','Green',d=>d.col.includes('G')]];
const fateSel=new Set();let ripping=false,opened=false;
function poolList(){return (()=>{const on=POOLS.filter(p=>fateSel.has(p[0]));return on.length?DECKS.filter(d=>on.some(p=>p[2](d))):DECKS})()}
function renderFateChips(){const box=$('#fateChips');if(!box.children.length)box.innerHTML=POOLS.map(([k,n])=>`<button class="chip" data-f="${k}">${/^[WUBRG]$/.test(k)?orbs(k):''}${n}</button>`).join('');
  for(const b of box.children){const k=b.dataset.f;b.setAttribute('aria-pressed',k==='all'?!fateSel.size:fateSel.has(k))}
  const n=poolList().length;const on=POOLS.filter(p=>fateSel.has(p[0])),pc=[...fateSel].filter(k=>MC[k]);$('#poolLbl').textContent=`${on.length>2?on.length+' groups':on.map(p=>p[1]).join(' + ')||'Any deck'} · ${n} deck${n===1?'':'s'}`;
  $('#stage').style.setProperty('--pk',MC[pc[0]]||'#8f6bff');$('#stage').style.setProperty('--pk2',MC[pc[pc.length-1]]||'#8f6bff')}
/* The pack holds commanders. It tears, up to five fan out, the light hops between them and settles on one,
   and that commander drops into its own deck box. */
const wait=ms=>new Promise(r=>setTimeout(r,reduce?0:ms));
async function ripPack(){if(ripping||opened)return;const list=poolList();if(!list.length){$('#pres').textContent='No decks in that pool.';return}
  ripping=true;const st=$('#stage'),fan=$('#fan'),mix=[...list];for(let i=mix.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[mix[i],mix[j]]=[mix[j],mix[i]]}
  const five=mix.slice(0,5),n=five.length,win=Math.floor(Math.random()*n),d=five[win],mid=(n-1)/2,gap=Math.min(74,(st.offsetWidth-178)/4);
  $('#pres').textContent='';
  fan.innerHTML=five.map((x,i)=>`<div class="pc" style="--x:${(i-mid)*gap}px;--y:${(i-mid)**2*7}px;--r:${(i-mid)*7}deg;transition-delay:${i*45}ms"><div class="rc" data-col="${x.col}"><img src="art/card/${x.id}.jpg" alt="" draggable="false"></div></div>`).join('');
  const pcs=[...fan.children];$('#rdeck').innerHTML=UI.deck(d,{info:false,open:true});
  st.classList.add('shake');await wait(420);st.classList.remove('shake');st.classList.add('torn');await wait(260);st.classList.add('fanned');await wait(850);
  pcs.forEach(p=>p.style.transitionDelay='0ms');
  if(n>1){const hops=n*2+win;for(let i=0;i<=hops;i++){pcs.forEach((p,k)=>p.classList.toggle('hl',k===i%n));await wait(55+(i/hops)**3*230)}}
  await wait(260);const w=pcs[win];w.classList.add('won');st.classList.add('chosen');await wait(620);
  /* land exactly on the card that sticks out of the box, then swap */
  const s=$('#rdeck .dk-slot').getBoundingClientRect(),f=fan.getBoundingClientRect();
  w.style.transform=`translate(${s.left+s.width/2-f.left}px,${s.top+s.height/2-f.top}px) scale(${s.width/w.offsetWidth})`;await wait(460);
  st.classList.add('boxed');fan.innerHTML='';const k=$('#rdeck .dk');await wait(60);k.classList.add('sealed');k.classList.remove('open');await wait(480);
  fx(d.col,k.querySelector('.dk-edge'));setTimeout(()=>k.classList.remove('sealed'),2600);
  ripping=false;opened=true;$('#pres').innerHTML=`<b>${esc(d.name)}</b><span>${d.games.length?`${d.w}–${d.l} · last played ${UI.date(d.games[d.games.length-1].date)}`:'No games logged yet'}</span>`;
  $('#openPick').dataset.id=d.id;$('#pacts').hidden=false;
}
function resetPack(){if(ripping)return;opened=false;$('#stage').className='stage';$('#rdeck').innerHTML='';$('#fan').innerHTML='';$('#pacts').hidden=true;$('#pres').textContent='Click the pack to open it'}

/* ---------- CALENDAR ---------- */
const pd=s=>{const [m,d,y]=String(s).split('/').map(Number);return new Date(y,m-1,d)};
let calSel='';
/* Exactly five weeks with this week in the middle. The games of the chosen day are listed beside it. */
function renderCal(){
  const by={};G.forEach(g=>{const k=pd(g.date).toDateString();(by[k]??=[]).push(g)});
  const now=new Date(),y=now.getFullYear(),m=now.getMonth(),start=now.getDate()-now.getDay()-14;
  const days=Array.from({length:35},(_,i)=>new Date(y,m,start+i)),keys=days.map(d=>d.toDateString());
  if(!keys.includes(calSel)||!by[calSel])calSel=keys.filter(k=>by[k]).pop()||'';
  $('#cal').innerHTML='SMTWTFS'.split('').map(c=>`<span class="dn">${c}</span>`).join('')+days.map((dt,i)=>{const k=keys[i],gs=by[k]||[],n=dt.getDate();
    const cls=`dc${dt>now?' off':''}${k===now.toDateString()?' today':''}`,lbl=`<span class="dcn">${i===0||n===1?`<small>${dt.toLocaleDateString('en-US',{month:'short'})}</small> `:''}${n}</span>`;
    return gs.length?`<button class="${cls} l${Math.min(4,gs.length)}" data-day="${k}" aria-pressed="${k===calSel}" aria-label="${dt.toLocaleDateString(undefined,{month:'long',day:'numeric'})}: ${gs.length} game${gs.length>1?'s':''}, ${gs.filter(g=>g.win).length} won">${lbl}<span class="dots">${gs.map(g=>`<i class="${g.win?'w':''}"></i>`).join('')}</span></button>`:`<span class="${cls}">${lbl}</span>`}).join('');
  const gs=by[calSel]||[];
  $('#calday').innerHTML=gs.length?`<div class="cdh">${UI.date(pd(gs[0].date))}<span>${gs.length} game${gs.length>1?'s':''}</span></div>${gs.map(g=>`<div class="cdr">${mini(g.d)}<button data-g="${g.i}" aria-label="Show this game: ${esc(g.d?g.d.name:g.deck)}"><b>${esc(g.d?g.d.name:g.deck)}</b><span><span class="res ${g.win?'w':'l'}">${g.win?'Win':'Loss'}</span>${UI.place(g.place)}<span>${g.turns} turns</span></span></button></div>`).join('')}`:'<p class="empty">No games in these five weeks.</p>';
}

/* ---------- ART VIEWER ---------- */
/* Shows a commander (deck id) or any card of a deck list. With a list, arrows, arrow keys and swipes move through it. */
let avList=[],avI=0,avView='card';
function setArt(first){const c=avList[avI];if(!c)return;const own=typeof c!=='object',d=own?DECKS.find(x=>x.id==c):null;if(own&&!d)return;
  const m=own?ART_META[c]||['','']:[c.name,c.artist],col=own?d.col:c.col||'C',s=$('#avs'),big=avView==='card';foil.release();
  s.innerHTML=big?`<div class="avcard">${UI.card(c,col,{focus:true})}</div>`:`<img src="${own?`art/hd/${c}.jpg`:UI.shot(c,'art_crop')}" alt="Art from ${esc(m[0])}">`;
  if(big){const r=s.querySelector('.rc');foil.hold(r);if(first)fx(col,r)}$('#avfoil').innerHTML=big?foil.picker(typeof c==='object'&&c.type!=='Commander'):'';
  $('#av').style.setProperty('--glow',MC[col[0]]+'55');$('#avt').textContent=m[0]||d?.name;$('#avc').textContent=[avList.length>1?`${avI+1} of ${avList.length}`:'',m[1]?`Illustrated by ${m[1]}`:''].filter(Boolean).join(' · ');
  $('#avprev').hidden=$('#avnext').hidden=avList.length<2;
  if(avList.length>1&&big)for(const k of [1,-1]){const n=avList[(avI+k+avList.length)%avList.length];const i=new Image();i.crossOrigin='anonymous';i.src=UI.shot(n,'large')}
  document.querySelectorAll('#avseg button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.v===avView))}
function openArt(c,view,list=[c]){avList=list;avI=Math.max(0,list.indexOf(c));avView=view;$('#av').classList.add('on');document.body.style.overflow='hidden';setArt(true);$('#avx').focus()}
const stepArt=k=>{if(avList.length<2)return;avI=(avI+k+avList.length)%avList.length;setArt()};
function closeArt(){foil.release();$('#av').classList.remove('on');unlock();if($('#dv').classList.contains('on'))peekCard(avList[avI]);}

/* ---------- ALL CARDS OF A DECK ----------
   Lists are snapshots from Archidekt (npm run lists), loaded when opened. Card images come from Scryfall as they scroll in. */
const LISTS={};let dvDeck=null,dvCards=[],dvBy='type',dvLay='stack',dvPeek=null;
const TYPE_ORDER=['Commander','Creature','Planeswalker','Battle','Instant','Sorcery','Artifact','Enchantment','Land','Other'],PLURAL={Commander:'Commander',Sorcery:'Sorceries',Other:'Other'};
async function openList(id){const d=DECKS.find(x=>x.id==id);if(!d)return;dvDeck=d;foil.release();
  const dv=$('#dv');dv.setAttribute('style',sig(d.col));$('#dvn').textContent=d.name;$('#dvc').textContent='Loading cards';$('#dvs').innerHTML='';$('#dvp').innerHTML='';dvPeek=null;dv.classList.add('on');document.body.style.overflow='hidden';$('#dvb').scrollTop=0;$('#dvx').focus();
  try{LISTS[id]??=(await (await fetch(`js/lists/${id}.json`)).json()).map(([name,uid,n,type,mv,col,cat,artist])=>({name,uid,n,type,mv,col,cat,artist}))}
  catch{$('#dvc').textContent='The card list did not load. Check your connection and open it again.';return}
  if(dvDeck!==d)return;dvCards=LISTS[id];renderList()}
/* Card size: nine steps on a laptop. On a phone the steps are 7 to 1 cards across. Remembered. */
const CW=[54,70,90,112,140,172,212,264,330],small=()=>innerWidth<700,szMax=()=>small()?6:8,szKey=()=>small()?'card-step-phone':'card-step';let szMem={};
function cardSize(){const v=szMem[szKey()]??(()=>{try{return TEST?null:localStorage.getItem(szKey())}catch{return null}})();return v===null?5:Math.min(+v,szMax())}
const cardWidth=room=>{if(!small())return Math.min(room,CW[cardSize()]);const n=7-cardSize(),g=n>4?6:12;return Math.floor((room-g*(n-1))/n)};
function renderList(){const z=$('#dvz');z.max=szMax();z.value=cardSize();const by=new Map(),put=(k,c)=>by.get(k)?.push(c)||by.set(k,[c]);
  for(const c of dvCards)put(c.type==='Commander'?'Commander':dvBy==='type'?c.type:dvBy==='mv'?(c.type==='Land'?'Lands':c.mv>=7?'7+':String(Math.floor(c.mv))):c.cat,c);
  const size=l=>l.reduce((n,c)=>n+c.n,0),rank=k=>k==='Commander'?-1:dvBy==='type'?TYPE_ORDER.indexOf(k):dvBy==='mv'?(k==='Lands'?99:parseInt(k)):/^lands?$/i.test(k)?1e4:-size(by.get(k))+1e3;
  const groups=[...by].sort((a,b)=>rank(a[0])-rank(b[0])||a[0].localeCompare(b[0]));
  const order=groups.flatMap(g=>g[1]);order.forEach((c,i)=>c.i=i);dvCards=order;
  const name=k=>dvBy==='type'?PLURAL[k]||k+'s':dvBy==='mv'&&/^\d/.test(k)?`Mana cost ${k}`:k;
  const lands=size(dvCards.filter(c=>c.type==='Land')),spells=dvCards.filter(c=>c.type!=='Land'),avg=spells.reduce((a,c)=>a+c.mv*c.n,0)/(size(spells)||1);
  const curve=Array(8).fill(0);for(const c of spells)curve[Math.min(7,Math.floor(c.mv))]+=c.n;const top=Math.max(...curve,1),lbl=i=>i===7?'7+':i;
  $('#dvc').innerHTML=`<span>${size(dvCards)} cards · ${lands} lands</span><span class="curve" role="img" aria-label="Average mana cost ${avg.toFixed(1)}. Cards at each mana cost: ${curve.map((n,i)=>`${lbl(i)}: ${n}`).join(', ')}">${curve.map((n,i)=>`<span title="Mana cost ${lbl(i)}: ${n} card${n===1?'':'s'}"><i style="height:${n?Math.max(1.5,Math.round(n/top*11)):1}px"></i><b>${lbl(i)}</b></span>`).join('')}<s title="Average mana cost: ${avg.toFixed(1)}" style="left:${(Math.min(avg,7)*16+6.5-4).toFixed(1)}px"></s></span>`;
  const one=c=>UI.card(c,c.col||'C',{extra:c.n>1?`<span class="qty">×${c.n}</span>`:''}),room=$('#dvs').clientWidth,cw=cardWidth(room),gap=cw<100?6:12,cols=Math.max(1,Math.min(6,Math.floor((room+gap)/(cw+gap))));$('#dvs').style.setProperty('--cw',cw+'px');$('#dvs').style.setProperty('--gap',gap+'px');
  $('#dvs').className='dvs '+dvLay+(cw<100?' tiny':'');
  $('#dvs').innerHTML=groups.map(([k,l])=>{let body;
    if(dvLay==='full')body=`<div class="flat">${l.map(one).join('')}</div>`;
    else{const n=Math.min(cols,Math.ceil(l.length/8)),h=Math.ceil(l.length/n);body=`<div class="piles" style="--n:${n}">${Array.from({length:n},(_,i)=>`<div class="pile">${l.slice(i*h,i*h+h).map(one).join('')}</div>`).join('')}</div>`}
    return `<section class="dvgp"><h3>${esc(name(k))}<span>${size(l)}</span></h3>${body}</section>`}).join('');
  document.querySelectorAll('#dvg button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.g===dvBy));document.querySelectorAll('#dvl button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.l===dvLay));
  peekCard(dvPeek&&dvCards.includes(dvPeek)?dvPeek:dvCards[0],true)}
/* Laptop: the card under the mouse shows large on the left. */
const wide=matchMedia('(min-width:1000px) and (hover:hover)');
function peekCard(c,force){if(!wide.matches||typeof c!=='object'||(c===dvPeek&&!force))return;dvPeek=c;
  document.querySelector('#dvs .rc.now')?.classList.remove('now');document.querySelector(`#dvs .rc[data-i="${c.i}"]`)?.classList.add('now');
  foil.release();$('#dvp').innerHTML=`${UI.card(c,c.col||'C')}<h3>${esc(c.name)}</h3><p>${esc(c.cat)}</p><p>Illustrated by ${esc(c.artist)}</p>`;clearTimeout(peekCard.t);peekCard.t=setTimeout(()=>{const r=$('#dvp .rc');if(r&&!$('#av').classList.contains('on'))foil.hold(r)},140)}
function closeList(){clearTimeout(peekCard.t);foil.release();$('#dv').classList.remove('on');unlock()}

/* ---------- TAP EFFECT (drawing lives in js/fx.js) ---------- */
let ptr=null;
function ptrMove(x,y){if(!ptr)return;if(!ptr.drag&&Math.hypot(x-ptr.x,y-ptr.y)>9)ptr.drag=true;}
addEventListener('pointerdown',e=>{if(reduce||e.button>0)return;const sc=e.target.closest?.('#dvb,#ov,#avs')||null;ptr={id:e.pointerId,touch:e.pointerType==='touch',x:e.clientX,y:e.clientY,lx:e.clientX,ly:e.clientY,drag:false,sc,s0:scr(sc)}},{passive:true,capture:true});
addEventListener('pointermove',e=>{if(ptr&&!ptr.touch&&e.pointerId===ptr.id)ptrMove(e.clientX,e.clientY)},{passive:true,capture:true});
addEventListener('touchmove',e=>{const t=e.touches[0];if(t&&ptr&&ptr.touch)ptrMove(t.clientX,t.clientY)},{passive:true,capture:true});
addEventListener('pointercancel',e=>{if(ptr){if(ptr.touch)ptr.drag=true;else ptr=null}},{passive:true,capture:true});
addEventListener('pointerup',e=>{if(!ptr||e.pointerId!==ptr.id)return;const [a,b]=scr(ptr.sc),moved=Math.abs(a-ptr.s0[0])+Math.abs(b-ptr.s0[1]);
  if(!ptr.drag&&moved<10)tapFx(e.clientX,e.clientY,null,ptr.sc);ptr=null},{passive:true,capture:true});
addEventListener('touchend',e=>{if(ptr&&ptr.touch&&ptr.drag)ptr=null},{passive:true,capture:true});
addEventListener('touchcancel',()=>{ptr=null},{passive:true,capture:true});

/* ---------- SKY ---------- */
/* Stars are painted once, not animated: a full-screen redraw every frame lagged on laptops. */
const sky=$('#sky'),ctx=sky.getContext('2d');let P=[],W=0,H=0;
function size(){const r=Math.min(1.5,devicePixelRatio||1);W=sky.clientWidth;H=sky.clientHeight;sky.width=W*r;sky.height=H*r;ctx.setTransform(r,0,0,r,0,0);
  P=Array.from({length:Math.round(W*H/9000)},()=>({x:Math.random()*W,y:Math.random()*H,r:Math.random()*1.8+.3,c:Math.random()<.7?'#ffffff':MC['WUBRG'[Math.floor(Math.random()*5)]],a:.25+Math.random()*.75}));drawSky()}
function drawSky(){ctx.clearRect(0,0,W,H);for(const p of P){ctx.globalAlpha=p.a;ctx.fillStyle=ctx.shadowColor=p.c;ctx.shadowBlur=p.r*6;ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,7);ctx.fill()}}

addEventListener('keydown',e=>{if(e.key==='Escape'){if($('#av').classList.contains('on'))closeArt();else if($('#dv').classList.contains('on'))closeList();else closeDeck()}if($('#av').classList.contains('on')&&/^Arrow(Left|Right)$/.test(e.key))stepArt(e.key==='ArrowLeft'?-1:1);});
$('#logo').addEventListener('click',()=>scrollTo({top:0,behavior:reduce?'auto':'smooth'}));

/* ---------- LIVE MODE (works when hosted outside claude.ai) ---------- */
function tryLive(){
  window.__chuddySheet=res=>{try{const rows=res.table.rows.map(r=>r.c.map(c=>c?(c.f??c.v):''));
    const ok=rows.filter(r=>r[1]&&/^(win|lose|loss)/i.test(String(r[2]))).map(r=>[String(r[0]),String(r[1]),String(r[2]),+r[3],+r[4],String(r[5]||''),String(r[6]||'')]);
    if(ok.length){GAMES=ok;compute();renderAll(true);$('#sync').classList.add('live');$('#sync span').innerHTML=`Last game ${UI.date(G[G.length-1].date)}`}}catch(e){}};
  const s=document.createElement('script');s.src=`https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=responseHandler:__chuddySheet&sheet=Magic%20win%20Data`;s.onerror=()=>s.remove();document.body.appendChild(s);
}

/* ---------- WIRE UP ---------- */
function renderAll(live){renderHero();renderGrid(live);pickedGame=G.length-1;renderBattles();renderCal()}
compute();renderChips();renderFateChips();renderAll();
const last=G[G.length-1];$('#sync span').innerHTML=last?`Last game ${UI.date(last.date)}`:'No games logged yet';
size();addEventListener('resize',()=>{clearTimeout(size.t);size.t=setTimeout(size,200)});
/* iPhones ask before sharing tilt, which moves the foil in the card viewer. Ask on the first card opened. */
let askedTilt=false;function askTilt(){if(askedTilt)return;askedTilt=true;try{if(typeof DeviceOrientationEvent!=='undefined'&&DeviceOrientationEvent.requestPermission)DeviceOrientationEvent.requestPermission().catch(()=>{})}catch{}}
if('IntersectionObserver' in window){
  new IntersectionObserver(es=>$('#stage').toggleAttribute('data-idle',!es[es.length-1].isIntersecting)).observe($('#stage'))}
$('#q').addEventListener('input',renderGrid);$('#sort').addEventListener('change',renderGrid);
$('#colorChips').addEventListener('click',e=>{const b=e.target.closest('.chip');if(!b)return;
  if(b.dataset.c){const c=b.dataset.c;colorSel.has(c)?colorSel.delete(c):colorSel.add(c);b.setAttribute('aria-pressed',colorSel.has(c))}
  else{showOnly=showOnly===b.dataset.s?'all':b.dataset.s;document.querySelectorAll('[data-s]').forEach(x=>x.setAttribute('aria-pressed',x.dataset.s===showOnly))}
  renderGrid()});
$('#more').addEventListener('click',()=>{expanded=!expanded;renderGrid()});
document.addEventListener('click',e=>{if(e.target.closest('#avs')){if(!e.target.closest('.rc,img'))closeArt();return}const li=e.target.closest('#dv [data-i]');if(li){askTilt();openArt(dvCards[+li.dataset.i],'card',dvCards);return}const ls=e.target.closest('[data-list]');if(ls){openList(ls.dataset.list);return}const cd=e.target.closest('[data-card]');if(cd){askTilt();openArt(cd.dataset.card,'card');return}const av=e.target.closest('[data-art]');if(av){openArt(av.dataset.art,'art');return}const d=e.target.closest('[data-id]');if(d&&!e.target.closest('a')){openDeck(d.dataset.id);return}});
$('#ov').addEventListener('click',e=>{if(e.target.id==='ov'||e.target.closest('#mclose'))closeDeck()});
$('#tl').addEventListener('click',e=>{const p=e.target.closest('.pip');if(p)showGame(+p.dataset.g)});
/* Click a group to turn it on or off. Hold one to turn it on by itself. */
{const box=$('#fateChips');let hold=0,held=false,x=0,y=0;const stop=()=>clearTimeout(hold),chip=e=>e.target.closest('.chip'),done=()=>{renderFateChips();resetPack()};
 box.addEventListener('pointerdown',e=>{held=false;stop();const b=chip(e);if(!b||e.button>0||ripping)return;x=e.clientX;y=e.clientY;hold=setTimeout(()=>{if(ripping)return;held=true;fateSel.clear();if(b.dataset.f!=='all')fateSel.add(b.dataset.f);done()},420)},{passive:true});
 box.addEventListener('pointermove',e=>{if(Math.hypot(e.clientX-x,e.clientY-y)>10)stop()},{passive:true});
 for(const n of ['pointerup','pointercancel','pointerleave'])box.addEventListener(n,stop,{passive:true});
 box.addEventListener('contextmenu',e=>{if(held)e.preventDefault()});
 box.addEventListener('click',e=>{const b=chip(e),was=held&&e.detail>0;held=false;stop();if(!b||ripping||was)return;const k=b.dataset.f;if(k==='all')fateSel.clear();else fateSel.has(k)?fateSel.delete(k):fateSel.add(k);done()})}
$('#pack').addEventListener('click',ripPack);$('#again').addEventListener('click',()=>{resetPack();setTimeout(ripPack,reduce?0:650)});
$('#cal').addEventListener('click',e=>{const b=e.target.closest('[data-day]');if(!b)return;calSel=b.dataset.day;renderCal();$(`#cal [data-day="${calSel}"]`)?.focus({preventScroll:true})});
$('#calday').addEventListener('click',e=>{const b=e.target.closest('[data-g]');if(!b)return;showGame(+b.dataset.g);$('#story').scrollIntoView({behavior:reduce?'auto':'smooth',block:'center'})});
$('#avx').addEventListener('click',closeArt);$('#avprev').addEventListener('click',()=>stepArt(-1));$('#avnext').addEventListener('click',()=>stepArt(1));
{let x0=null,y0=0;const v=$('#avs');v.addEventListener('touchstart',e=>{x0=e.touches.length===1?e.touches[0].clientX:null;y0=e.touches[0].clientY},{passive:true});
 v.addEventListener('touchend',e=>{if(x0===null)return;const t=e.changedTouches[0],dx=t.clientX-x0,dy=t.clientY-y0;x0=null;if(Math.abs(dx)>60&&Math.abs(dx)>Math.abs(dy)*2)stepArt(dx<0?1:-1)},{passive:true})}
$('#dvx').addEventListener('click',closeList);
$('#dvz').addEventListener('input',e=>{szMem[szKey()]=+e.target.value;try{localStorage.setItem(szKey(),e.target.value)}catch{}if(dvCards.length){const b=$('#dvb'),k=b.scrollTop/(b.scrollHeight||1);renderList();b.scrollTop=k*b.scrollHeight}});
$('#dvg').addEventListener('click',e=>{const b=e.target.closest('[data-g]');if(b&&dvCards.length){dvBy=b.dataset.g;renderList()}});
$('#dvl').addEventListener('click',e=>{const b=e.target.closest('[data-l]');if(b&&dvCards.length){dvLay=b.dataset.l;renderList()}});
for(const ev of ['pointerover','focusin'])$('#dvs').addEventListener(ev,e=>{const r=e.target.closest('.rc');if(r)peekCard(dvCards[+r.dataset.i])},{passive:true});
addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.matches&&e.target.matches('[data-art]')){e.preventDefault();e.target.click()}});
/* Foil picker: hover or focus an option to see it on the card, click to use it on every card. */
{const p=$('#avfoil'),b=e=>e.target.closest('[data-foil]');
 p.addEventListener('pointerover',e=>{const x=b(e);if(x&&e.pointerType!=='touch')foil.preview(x.dataset.foil)});p.addEventListener('pointerleave',()=>foil.preview(null));
 p.addEventListener('focusin',e=>{const x=b(e);if(x?.matches(':focus-visible'))foil.preview(x.dataset.foil)});p.addEventListener('focusout',()=>foil.preview(null));
 p.addEventListener('click',e=>{const x=b(e);if(!x)return;foil.choose(x.dataset.foil);p.querySelectorAll('[data-foil]').forEach(y=>y.setAttribute('aria-pressed',y===x))})}
$('#avseg').addEventListener('click',e=>{const b=e.target.closest('[data-v]');if(!b)return;avView=b.dataset.v;setArt()});
if(!TEST)tryLive();
}
