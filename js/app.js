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
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm=s=>String(s).toLowerCase().replace(/[^a-z0-9]/g,'');
const MC={W:'#fbe9b7',U:'#4fa8ff',B:'#b388ff',R:'#ff5a3c',G:'#3fd17a',C:'#cfc8e2'};
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
const store={get(k,d){try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch{}}};
const ART_BASE=window.ART_BASE||'';
const artUrl=a=>{if(!a)return '';if(ART_BASE)return ART_BASE+a.slice(2).split('/').pop()+'.jpg';
  if(a[0]==='w'){const u=a.slice(2);return `https://card-images.archidekt.com/art/front/${u[0]}/${u[1]}/${u}.webp`}
  return `https://storage.googleapis.com/archidekt-card-images/${a.slice(2)}_art_crop.jpg`};
const MN={W:'White',U:'Blue',B:'Black',R:'Red',G:'Green',C:'Colorless'};
const orbs=c=>[...c].map(k=>`<i class="ms ms-${k.toLowerCase()} ms-cost ms-shadow" role="img" aria-label="${MN[k]}"></i>`).join('');
const sig=c=>{const cs=[...c].map(k=>MC[k]);const a=cs[0],b=cs[1]||cs[0],d=cs[2]||b;
  return `--sig:radial-gradient(circle at 25% 30%,${a}cc,transparent 55%),radial-gradient(circle at 80% 70%,${b}bb,transparent 55%),radial-gradient(circle at 50% 110%,${d}99,transparent 60%),#140f2b;--glow:${a}88;--rim:linear-gradient(135deg,${cs.join(',')}${cs.length<2?','+a+'55':''})`};
const artHTML=(d,big)=>`<div class="sigil" aria-hidden="true">${esc(d.name.replace(/[^A-Za-z]/g,'')[0]||'?')}</div><img src="art/${big?'hd/':''}${d.id}.jpg" alt="Commander art for ${esc(d.name)}" ${big?'':'loading="lazy"'}>`;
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
const toast=(m,ms=3500)=>{const t=$('#toast');t.textContent=m;t.classList.add('on');clearTimeout(toast.t);toast.t=setTimeout(()=>t.classList.remove('on'),ms)};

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

/* ---------- CARD FRAME ---------- */
const CN={W:'White',U:'Blue',B:'Black',R:'Red',G:'Green',C:'Colorless'};
const FT={W:['#f3ecd2','#b3a57e'],U:['#5ea4ec','#1c4a88'],B:['#776a80','#221c27'],R:['#ef6a4b','#8a2916'],G:['#52c176','#1d5c34'],C:['#cdcad6','#7b7886']};
const frameBg=c=>{const k=[...c];return k.length>1?`linear-gradient(135deg,${k.map(x=>FT[x][0]).join(',')})`:`linear-gradient(160deg,${FT[k[0]][0]},${FT[k[0]][1]})`};
const VAULT_SVG='<svg viewBox="0 0 40 40" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="2.4"><circle cx="20" cy="20" r="17"/><path d="M20 4 34 27H6Z"/><path d="M20 36 6 13h28Z"/></g><circle cx="20" cy="20" r="4.5" fill="currentColor"/></svg>';
function mtgCard(d,label,artOnly){const g=d.games,lg=g[g.length-1];
  const pips=orbs(d.col);
  const rows=g.length?[['Record',`${d.w}–${d.l}`],['Win rate',pct(d.w,g.length)+'%'],['Avg turns',d.turns.toFixed(1)],['Last played',lg.date]].map(([a,b])=>`<div class="r"><span>${a}</span><b>${esc(b)}</b></div>`).join(''):'<div class="none">No games logged yet</div>';
  return `<div class="mtg" style="--frame:${frameBg(d.col)};${sig(d.col)}"><div class="fr">
   <div class="nb"><b style="font-size:${d.name.length>26?4.3:d.name.length>20?4.6:d.name.length>16?5.1:5.6}cqw${d.name.length>26?';white-space:normal;line-height:1.1':''}">${esc(d.name)}</b><span class="mp">${pips}</span></div>
   <div class="ab" data-art="${d.id}"${artOnly?' data-artonly="1"':''} role="button" tabindex="0" aria-label="View ${esc(d.name)} art full screen"><div class="sigil" aria-hidden="true">${esc(d.name.replace(/[^A-Za-z]/g,'')[0]||'?')}</div><img src="art/hd/${d.id}.jpg" alt="Commander art for ${esc(d.name)}"></div>
   <div class="tb"><span>Commander Deck — ${[...d.col].map(k=>CN[k]).join(' ')}</span><span style="color:#8a6a1e;display:flex">${VAULT_SVG}</span></div>
   <div class="tx">${rows}</div>
   <span class="cl">${esc(label)}</span>${g.length?`<span class="pt">${d.w}/${d.l}</span>`:''}
   <span class="sh"></span><span class="gl"></span></div></div>`}
const cardBack=()=>`<div class="mtg cback"><div class="fr"><div class="ov"><span style="color:#ffcf6b;display:contents">${VAULT_SVG.replace('<svg','<svg style="width:45%;color:#ffcf6b"')}</span></div><span class="gl"></span></div></div>`;

/* ---------- HERO ---------- */
function renderHero(){
  const n=G.length,w=G.filter(g=>g.win).length,rate=pct(w,n);
  const played=DECKS.filter(d=>d.games.length).length;
  const avgT=n?(G.reduce((a,g)=>a+g.turns,0)/n).toFixed(1):'0';
  let streak=0;for(let i=G.length-1;i>=0&&G[i].win;i--)streak++;
  $('#heroStats').innerHTML=[[n,'games logged'],[w,'victories'],[rate+'%','win rate'],[streak?streak:avgT,streak?'current win streak':'avg turns per game']]
    .map(([b,s])=>`<div class="stat"><b data-count="${parseInt(b)||0}">${esc(b)}</b><span>${esc(s)}</span></div>`).join('');
  const best=[...DECKS].filter(d=>d.games.length).sort((a,b)=>b.w-a.w||b.rate-a.rate||b.games.length-a.games.length)[0];
  if(best){const lg=best.games[best.games.length-1];$('#holo').style.setProperty('--glow',MC[best.col[0]]+'66');
  $('#holo').innerHTML=`<div class="tilt"><div class="flipper hero-f" id="holoCard" role="button" tabindex="0" aria-label="${esc(best.name)}, your deck with the most wins. Tap to flip.">
   <div class="face front">${mtgCard(best,'Most wins',true)}</div>
   <div class="face back"><div class="mtg bk" style="--edge:${MC[best.col[0]]}"><div class="fr">
     <div><h4>${esc(best.name)}</h4><div class="sub">Deck with the most wins</div></div>
     <div class="bg"><div><b>${best.w}–${best.l}</b><span>record</span></div><div><b>${pct(best.w,best.games.length)}%</b><span>win rate</span></div><div><b>${best.place.toFixed(1)}</b><span>avg finish</span></div><div><b>${best.turns.toFixed(1)}</b><span>avg turns</span></div><div><b>${best.games.length}</b><span>games</span></div><div><b>${best.vibe.toFixed(1)}/5</b><span>fun rating</span></div></div>
     <div class="lg"><b>Last game, ${esc(lg.date)}:</b> ${lg.win?'Win':'Loss'}, ${lg.turns} turns. ${esc(lg.why)}</div>
     <button class="btn gold" data-id="${best.id}">Open deck</button>
     <span class="gl"></span></div></div></div></div></div>`;
  const hc=$('#holoCard');hc.addEventListener('click',e=>{if(e.target.closest('[data-id],[data-art]'))return;hc.classList.toggle('flipped');fx(best.col,hc,$('#holo'))});
  setTimeout(()=>fx(best.col,hc,$('#holo')),900);
  hc.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target===hc){e.preventDefault();hc.classList.toggle('flipped')}})}
  countUp(document.querySelectorAll('.hero [data-count]'));
}
function countUp(els){els.forEach(el=>{const t=+el.dataset.count;if(reduce||!t)return;const suf=el.textContent.replace(/^\d+/,'');let s=null;
  const step=ts=>{s??=ts;const p=Math.min(1,(ts-s)/1400);el.textContent=Math.round(t*(1-(1-p)**3))+suf;if(p<1)requestAnimationFrame(step)};requestAnimationFrame(step)})}

/* ---------- VAULT ---------- */
const colorSel=new Set();let showOnly='all',expanded=false;
function renderChips(){
  const opts=[['W','White'],['U','Blue'],['B','Black'],['R','Red'],['G','Green'],['C','Colorless']];
  $('#colorChips').innerHTML=opts.map(([k,n])=>`<button class="chip" data-c="${k}" aria-pressed="false">${orbs(k)}${n}</button>`).join('')+
    `<button class="chip" data-s="played" aria-pressed="false">Played</button><button class="chip" data-s="new" aria-pressed="false">Never played</button>`;
}
function renderGrid(){
  const q=norm($('#q').value),sort=$('#sort').value;
  let list=DECKS.filter(d=>(!q||norm(d.name).includes(q))&&[...colorSel].every(c=>d.col.includes(c))&&(showOnly==='all'||(showOnly==='played'?d.games.length:!d.games.length)));
  const by={recent:(a,b)=>b.last-a.last||a.order-b.order,played:(a,b)=>b.games.length-a.games.length||b.w-a.w,wins:(a,b)=>b.w-a.w||b.rate-a.rate,rate:(a,b)=>b.rate-a.rate||b.games.length-a.games.length,name:(a,b)=>a.name.localeCompare(b.name)};
  list.sort(by[sort]);
  const total=list.length,lim=!expanded&&!q&&total>5;if(lim)list=list.slice(0,5);
  const topW=Math.max(...DECKS.map(d=>d.w));
  $('#grid').innerHTML=list.length?list.map((d,i)=>`<button class="deck" data-id="${d.id}" style="${sig(d.col)};animation-delay:${Math.min(i,12)*40}ms">
    <div class="art">${artHTML(d)}${d.w===topW&&d.w?'<span class="crown">♛ Top winner</span>':''}</div>
    <div class="body"><h3>${esc(d.name)}</h3><div class="row"><div class="pips">${orbs(d.col)}</div>
    ${d.games.length?`<span class="rec"><span class="w">${d.w}W</span> · ${d.l}L</span>`:'<span class="rec new">No games yet</span>'}</div>
    ${d.games.length?`<div class="bar"><i style="width:${pct(d.w,d.games.length)}%"></i></div>`:''}</div><span class="shine"></span></button>`).join('')
    :'<p class="empty">No decks match.</p>';
  $('#more').hidden=!!q||total<=5;$('#more').textContent=expanded?'Show fewer':`Show all ${total} decks`;
  $('#vaultSub').textContent=`${DECKS.length} finished decks, ${DECKS.filter(d=>d.games.length).length} with logged games. Sorted by most recently played.`;
}
function tilt(e){const c=e.target.closest('.deck');if(!c||reduce||e.pointerType==='touch')return;const r=c.getBoundingClientRect(),x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height;
  c.style.transform=`rotateY(${(x-.5)*14}deg) rotateX(${(.5-y)*14}deg) translateZ(10px)`;c.style.setProperty('--mx',x*100+'%');c.style.setProperty('--my',y*100+'%')}

/* ---------- MODAL ---------- */
function openDeck(id){
  const d=DECKS.find(x=>x.id==id);if(!d)return;
  const ov=$('#ov'),m=$('#modal');
  m.setAttribute('style',sig(d.col));
  m.innerHTML=`<button class="close" id="mclose" aria-label="Close">×</button>
   <div class="mart" data-fxb="74" data-art="${d.id}" role="button" tabindex="0" aria-label="View art full screen">${artHTML(d,true)}</div>
   <div class="mhead"><div class="pips" style="display:flex;gap:6px;margin-bottom:10px">${orbs(d.col)}</div><h2>${esc(d.name)}</h2></div>
   <div class="mbody">
   ${d.games.length?`<div class="mstats"><div><b>${d.w}–${d.l}</b><span>record</span></div><div><b>${pct(d.w,d.games.length)}%</b><span>win rate</span></div><div><b>${d.turns.toFixed(1)}</b><span>avg turns</span></div><div><b>${'★'.repeat(Math.round(d.vibe))}</b><span>fun rating</span></div></div>
   <h3>Battle reports</h3><div class="log">${d.games.map(g=>`<article style="--c:${g.win?'var(--G)':'#ff8f7a'}"><div class="meta"><span class="res ${g.win?'w':'l'}">${g.win?'Victory':'Defeat'}</span><span>${esc(g.date)}</span><span>Placed ${g.place}</span><span>${g.turns} turns</span><span>${esc(satLabel(g.sat))}</span></div><p>${esc(g.why)}</p></article>`).join('')}</div>`
   :`<p style="color:var(--mute);margin-top:18px">No games logged yet.</p>`}
   <p style="margin-top:24px"><a href="https://archidekt.com/decks/${d.id}">Open the full list on Archidekt ↗</a></p></div>`;
  ov.classList.add('on');syncHero();document.body.style.overflow='hidden';$('#mclose').focus();setTimeout(()=>fx(d.col,m.querySelector('.mart')),380);
}
function closeDeck(){$('#ov').classList.remove('on');syncHero();document.body.style.overflow=''}

/* ---------- BATTLES ---------- */
let pickedGame=G.length-1;
function renderBattles(){
  $('#tl').innerHTML=G.map(g=>`<button class="pip ${g.win?'win':''}" style="--c:${deckColor(g.d)}" data-g="${g.i}" aria-pressed="${g.i===pickedGame}" aria-label="${esc(g.date+' '+g.deck+' '+(g.win?'win':'loss'))}"></button>`).join('');
  showGame(pickedGame);
  const played=DECKS.filter(d=>d.games.length).sort((a,b)=>b.w-a.w||b.rate-a.rate||b.games.length-a.games.length);
  const mx=Math.max(...played.map(d=>d.games.length));
  $('#lb').innerHTML=played.map(d=>`<button class="lbr" data-id="${d.id}"><span title="${esc(d.name)}">${esc(d.name)}</span><span class="tr" style="width:${d.games.length/mx*100}%"><i class="w" style="width:${pct(d.w,d.games.length)}%"></i><i class="l" style="width:${100-pct(d.w,d.games.length)}%"></i></span><b>${d.w}–${d.l}</b></button>`).join('');
  const pc=[1,2,3,4].map(p=>G.filter(g=>g.place===p).length),pm=Math.max(...pc);
  const pcol=['var(--gold)','#c9d4e8','#d58a52','#6e6590'];
  $('#place').innerHTML=pc.map((c,i)=>`<div class="hr"><span>${['1st','2nd','3rd','4th'][i]}</span><span class="tr"><i style="width:${c/pm*100}%;background:${pcol[i]}"></i></span><b>${c}</b></div>`).join('');
  const tb=[['≤7',g=>g.turns<=7],['8–9',g=>g.turns>=8&&g.turns<=9],['10–11',g=>g.turns>=10&&g.turns<=11],['12+',g=>g.turns>=12]].map(([l,f])=>[l,G.filter(f).length,G.filter(g=>f(g)&&g.win).length]);
  const tm=Math.max(...tb.map(t=>t[1]));
  $('#turns').innerHTML=tb.map(([l,c,w])=>`<div class="hr"><span>${l}</span><span class="tr"><i style="width:${c/tm*100}%;background:linear-gradient(90deg,#4fa8ff,#b388ff)"></i></span><b>${c}</b></div>`).join('');
  const longest=G.reduce((a,g)=>g.turns>a.turns?g:a,G[0]||{turns:0,deck:''});
  const fun=G.filter(g=>vibe(g.sat)>=4).length;
  const fav=[...DECKS].sort((a,b)=>b.games.length-a.games.length)[0];
  $('#mini').innerHTML=`<div><b>${longest.turns}</b><span>longest game (${esc(longest.deck)})</span></div><div><b>${pct(fun,G.length)}%</b><span>games rated good or better</span></div><div><b>${fav?fav.games.length:0}×</b><span>most played: ${esc(fav?fav.name:'')}</span></div>`;
}
function showGame(i){const g=G[i];if(!g){$('#story').innerHTML='';return}pickedGame=i;
  document.querySelectorAll('.pip').forEach(p=>p.setAttribute('aria-pressed',+p.dataset.g===i));
  $('#story').innerHTML=`<div class="meta"><span class="res ${g.win?'w':'l'}">${g.win?'★ Victory':'Defeat'}</span><span>Game ${i+1} of ${G.length}</span><span>${esc(g.date)}</span><span>Placed ${g.place} of 4</span><span>${g.turns} turns</span></div>
   <h3>${esc(g.d?g.d.name:g.deck)}</h3><div>${esc(g.why)}</div><q>“${esc(g.sat)}”</q>`}

/* ---------- TONIGHT'S DECK (pack) ---------- */
const POOLS=[['all','Any deck',()=>true],['new','Never played',d=>!d.games.length],['hot','Winning record',d=>d.games.length&&d.rate>=.5],['redeem','No wins yet',d=>d.games.length&&!d.w],['W','White',d=>d.col.includes('W')],['U','Blue',d=>d.col.includes('U')],['B','Black',d=>d.col.includes('B')],['R','Red',d=>d.col.includes('R')],['G','Green',d=>d.col.includes('G')]];
let fatePool='all',ripping=false,opened=false;
function poolList(){return DECKS.filter(POOLS.find(p=>p[0]===fatePool)[2])}
function renderFateChips(){$('#fateChips').innerHTML=POOLS.map(([k,n])=>`<button class="chip" data-f="${k}" aria-pressed="${k===fatePool}">${/^[WUBRG]$/.test(k)?orbs(k):''}${n}</button>`).join('');
  const n=poolList().length;$('#poolLbl').textContent=`${POOLS.find(p=>p[0]===fatePool)[1]} · ${n} deck${n===1?'':'s'}`}
function ripPack(){if(ripping||opened)return;const list=poolList();if(!list.length){$('#pres').textContent='No decks in that pool.';return}
  ripping=true;const d=list[Math.floor(Math.random()*list.length)],st=$('#stage');
  $('#rflip').innerHTML=`<div class="face back">${cardBack()}</div><div class="face front">${mtgCard(d,"Tonight's deck")}</div>`;
  $('#pres').textContent='';
  const T=reduce?[0,0,0,0]:[0,520,950,1550];
  st.classList.add('shake');
  setTimeout(()=>{st.classList.remove('shake');st.classList.add('torn')},T[1]);
  setTimeout(()=>st.classList.add('rise'),T[2]);
  setTimeout(()=>{st.classList.add('out');const f=$('#flash');f.classList.remove('on');void f.offsetWidth;f.classList.add('on');
    setTimeout(()=>{fx(d.col,$('.rcard'));ripping=false;opened=true;
      $('#pres').innerHTML=d.games.length?`<b>${esc(d.name)}</b> · ${d.w}–${d.l} · last played ${esc(d.games[d.games.length-1].date)}`:`<b>${esc(d.name)}</b> · no games logged yet`;
      $('#openPick').dataset.id=d.id;$('#pacts').hidden=false},reduce?0:900)},T[3]);
}
function resetPack(){if(ripping)return;opened=false;$('#stage').className='stage';$('#rflip').innerHTML='';$('#pacts').hidden=true;$('#pres').textContent='Tap the pack to open it'}

/* ---------- CALENDAR ---------- */
const pd=s=>{const [m,d,y]=String(s).split('/').map(Number);return new Date(y,m-1,d)};
let calSel='';
function renderCal(){if(!G.length){$('#cal').innerHTML='';return}
  const by={};G.forEach(g=>{const k=pd(g.date).toDateString();(by[k]??=[]).push(g)});
  const first=pd(G[0].date),now=new Date(),todayK=now.toDateString();
  const last=pd(G[G.length-1].date),end=last>now?last:now;
  if(!calSel)calSel=last.toDateString();
  let out='';for(let y=first.getFullYear(),m=first.getMonth();y<end.getFullYear()||(y===end.getFullYear()&&m<=end.getMonth());m===11?(m=0,y++):m++){
    const days=new Date(y,m+1,0).getDate(),lead=new Date(y,m,1).getDay();
    let cells='SMTWTFS'.split('').map(c=>`<span class="dn">${c}</span>`).join('')+'<span></span>'.repeat(lead);
    for(let d=1;d<=days;d++){const dt=new Date(y,m,d),k=dt.toDateString(),gs=by[k]||[];
      const off=dt<first||dt>now,cls=`dc${off?' off':''}${k===todayK?' today':''}`;
      cells+=gs.length?`<button class="${cls} l${Math.min(4,gs.length)}" data-day="${k}" aria-pressed="${k===calSel}" aria-label="${dt.toLocaleDateString(undefined,{month:'long',day:'numeric'})}: ${gs.length} game${gs.length>1?'s':''}, ${gs.filter(g=>g.win).length} won">${d}<span class="dots">${gs.map(g=>`<i class="${g.win?'w':''}"></i>`).join('')}</span></button>`:`<span class="${cls}">${d}</span>`}
    out+=`<div class="mon"><h4>${new Date(y,m,1).toLocaleDateString(undefined,{month:'long',year:'numeric'})}</h4><div class="wk">${cells}</div></div>`}
  $('#cal').innerHTML=out;
  const gs=by[calSel]||[];
  $('#calday').innerHTML=gs.length?gs.map(g=>`<button data-g="${g.i}"><span>${esc(g.d?g.d.name:g.deck)}</span><span class="res ${g.win?'w':'l'}">${g.win?'Win':'Loss'} · ${['1st','2nd','3rd','4th'][g.place-1]||g.place} · ${g.turns} turns</span></button>`).join(''):'';
}

/* ---------- ART VIEWER ---------- */
let avId=null,avView='art';
function setArt(){const d=DECKS.find(x=>x.id==avId);if(!d)return;const m=ART_META[d.id]||['',''];const s=$('#avs'),i=$('#avi');
  s.className='avs'+(avView==='card'?' card':'');i.src=avView==='card'?`art/card/${d.id}.jpg`:`art/hd/${d.id}.jpg`;i.alt=avView==='card'?`Full card image of ${m[0]}`:`Art from ${m[0]}`;
  $('#av').style.setProperty('--glow',MC[d.col[0]]+'55');$('#avt').textContent=d.name;$('#avc').textContent=m[0]?`${m[0]} · Illustrated by ${m[1]}`:'';
  document.querySelectorAll('#avseg button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.v===avView))}
function openArt(id,artOnly){avId=id;avView='art';$('#avseg').hidden=!!artOnly;setArt();$('#av').classList.add('on');syncHero();document.body.style.overflow='hidden';$('#avx').focus()}
function closeArt(){$('#av').classList.remove('on');syncHero();if(!$('#ov').classList.contains('on'))document.body.style.overflow=''}

/* ---------- COLOR FX ---------- */
const fxc=$('#fx'),fc=fxc.getContext('2d');let FX=[],fxOn=false,FW=0,FH=0,fxT=0,FD=1; /* FD: time since last frame, in 60ths of a second. Multiply all motion by it. */
const rnd=(a,b)=>a+Math.random()*(b-a),add=o=>FX.push(Object.assign({t:0},o)),arc=(x,y,r)=>{fc.beginPath();fc.arc(x,y,r,0,7)};
const fdelta=(ts,last)=>last?Math.min(6,Math.max(0,(ts-last)*.06)):1;
function fxSize(){const r=Math.min(1.5,devicePixelRatio||1);FW=innerWidth;FH=innerHeight;const w=Math.round(FW*r),h=Math.round(FH*r);if(fxc.width!==w||fxc.height!==h){fxc.width=w;fxc.height=h}fc.setTransform(r,0,0,r,0,0)}
function fxStart(){if(!fxOn){fxOn=true;fxT=0;fxSize();requestAnimationFrame(fxLoop)}}
function fxLoop(ts){FD=fdelta(ts,fxT);fxT=ts;fc.clearRect(0,0,FW,FH);FX=FX.filter(p=>{p.t+=FD;if(p.t>p.life)return false;fc.save();p.draw(p,p.t/p.life);fc.restore();return true});
  if(FX.length)requestAnimationFrame(fxLoop);else{fxOn=false;fc.clearRect(0,0,FW,FH)}}
function jolt(el,kind){if(!el||!el.animate)return;try{el.animate(kind==='shake'?[{transform:'translate(0,0)'},{transform:'translate(-7px,2px) rotate(-1deg)'},{transform:'translate(6px,-2px) rotate(1deg)'},{transform:'translate(-4px,1px)'},{transform:'translate(0,0)'}]:[{transform:'scale(1)'},{transform:'scale(1.035)'},{transform:'scale(1)'}],{duration:kind==='shake'?420:900,easing:'ease-out',composite:'add'})}catch{}}
/* Glow without live shadowBlur, which is very slow: a cached soft dot, and a wide faint under-stroke. */
const GLOW={};
function glowDot(x,y,r,c){let s=GLOW[c];if(!s){s=GLOW[c]=document.createElement('canvas');s.width=s.height=64;const g=s.getContext('2d'),q=g.createRadialGradient(32,32,0,32,32,32);q.addColorStop(0,c);q.addColorStop(.35,c+'66');q.addColorStop(1,c+'00');g.fillStyle=q;g.fillRect(0,0,64,64)}fc.drawImage(s,x-r,y-r,r*2,r*2)}
function glowStroke(c,b){const w=fc.lineWidth,a=fc.globalAlpha,s=fc.strokeStyle;fc.strokeStyle=c;fc.globalAlpha=a*.12;fc.lineWidth=w+b;fc.stroke();fc.globalAlpha=a*.22;fc.lineWidth=w+b*.45;fc.stroke();fc.strokeStyle=s;fc.globalAlpha=a;fc.lineWidth=w;fc.stroke()}
function leaf(x,y,s,r,c){fc.save();fc.translate(x,y);fc.rotate(r);fc.fillStyle=c;fc.beginPath();fc.moveTo(0,0);fc.quadraticCurveTo(s*.5,-s*.45,s,0);fc.quadraticCurveTo(s*.5,s*.45,0,0);fc.fill();fc.strokeStyle='#0003';fc.lineWidth=1;fc.beginPath();fc.moveTo(0,0);fc.lineTo(s*.9,0);fc.stroke();fc.restore()}
function gear(x,y,r,rot,n){fc.save();fc.translate(x,y);fc.rotate(rot);fc.beginPath();for(let i=0;i<n;i++){const a=i/n*6.283,w=6.283/n;[[a,r],[a+w*.15,r*1.25],[a+w*.45,r*1.25],[a+w*.6,r]].forEach(([q,rr])=>fc.lineTo(Math.cos(q)*rr,Math.sin(q)*rr))}fc.closePath();glowStroke('#ffffff',9);arc(0,0,r*.4);fc.stroke();fc.restore()}
const SPAWN={
 W(b,cx,cy,sz,k){
  add({life:95,draw(p,u){const a=Math.sin(u*Math.PI);fc.globalCompositeOperation='lighter';fc.translate(cx,cy);fc.rotate(u*.5);const L=sz*1.25;for(let i=0;i<12;i++){fc.rotate(Math.PI/6);const g=fc.createLinearGradient(0,0,L,0);g.addColorStop(0,`rgba(255,244,210,${.32*a})`);g.addColorStop(1,'rgba(255,244,210,0)');fc.fillStyle=g;fc.beginPath();fc.moveTo(0,0);fc.lineTo(L,-L*.07);fc.lineTo(L,L*.07);fc.fill()}}});
  add({life:60,draw(p,u){fc.globalCompositeOperation='lighter';fc.strokeStyle='rgb(255,240,190)';fc.globalAlpha=(1-u)*.7;fc.lineWidth=4*(1-u);arc(cx,cy,sz*(.3+u*.55));glowStroke('#ffe9a0',20)}});},
 U(b,cx,cy,sz,k){
  for(let i=0;i<3;i++)add({life:85,d:i*13,draw(p,u){const v=(p.t-p.d)/(p.life-p.d);if(v<0)return;const r=sz*(.18+v*.5);fc.strokeStyle='rgb(130,200,255)';fc.globalAlpha=(1-v)*.6;fc.lineWidth=2.4*(1-v)+.4;fc.beginPath();fc.ellipse(cx,cy,r,r*.62,0,0,7);glowStroke('#4fa8ff',12)}});
  for(let i=0;i<Math.round(24*k);i++)add({life:rnd(70,125),x:rnd(b.left,b.right),y:rnd(b.bottom-30,b.bottom+30),r:rnd(2,7),vx:rnd(-.3,.3),vy:rnd(-2.3,-1),draw(p,u){p.x+=(p.vx+Math.sin(p.t/10)*.4)*FD;p.y+=p.vy*FD;fc.globalAlpha=Math.sin(u*Math.PI)*.9;fc.strokeStyle='#bfe3ff';fc.lineWidth=1.2;fc.fillStyle='rgba(79,168,255,.25)';arc(p.x,p.y,p.r);fc.fill();fc.stroke();fc.fillStyle='#fff';arc(p.x-p.r*.35,p.y-p.r*.35,p.r*.25);fc.fill()}});
  for(let i=0;i<Math.round(9*k);i++)add({life:rnd(80,120),x:rnd(b.left,b.right),y:rnd(b.top,b.bottom),ch:'✧✦◇✶✧'[i%5],s:rnd(14,26),draw(p,u){p.y-=.6*FD;const a=Math.sin(u*Math.PI);fc.globalAlpha=a*.45;glowDot(p.x+p.s*.4,p.y-p.s*.35,p.s,'#4fa8ff');fc.globalAlpha=a;fc.font=`${p.s}px serif`;fc.fillStyle='#9fd3ff';fc.fillText(p.ch,p.x,p.y)}})},
 B(b,cx,cy,sz,k){
  add({life:105,draw(p,u){const a=Math.sin(u*Math.PI)*.5;const g=fc.createRadialGradient(cx,cy,sz*.4,cx,cy,Math.max(FW,FH));g.addColorStop(0,'rgba(8,3,16,0)');g.addColorStop(1,`rgba(8,3,16,${a})`);fc.fillStyle=g;fc.fillRect(0,0,FW,FH)}});
  for(let i=0;i<Math.round(18*k);i++){const a=rnd(0,6.28);add({life:rnd(90,140),x:cx+Math.cos(a)*sz*.45,y:cy+Math.sin(a)*sz*.45,vx:Math.cos(a)*rnd(.3,1),vy:Math.sin(a)*rnd(.3,1)-.3,r:rnd(22,48),draw(p,u){p.x+=p.vx*FD;p.y+=p.vy*FD;p.r+=.55*FD;const g=fc.createRadialGradient(p.x,p.y,0,p.x,p.y,p.r);g.addColorStop(0,`rgba(95,40,140,${.5*Math.sin(u*Math.PI)})`);g.addColorStop(1,'rgba(30,10,45,0)');fc.fillStyle=g;arc(p.x,p.y,p.r);fc.fill()}})}
  for(let i=0;i<Math.round(7*k);i++)add({life:rnd(95,135),x:rnd(b.left+12,b.right-12),y:b.top+rnd(4,14),len:0,sp:rnd(.7,1.7),w:rnd(3,6),dl:rnd(0,30),draw(p,u){if(p.t<p.dl)return;p.len+=p.sp*FD;const a=1-u*u;fc.globalAlpha=a*.55;glowDot(p.x,p.y+p.len,p.w*.6+8,'#b388ff');fc.globalAlpha=a*.2;fc.fillStyle='#b388ff';fc.fillRect(p.x-p.w/4-2.5,p.y,p.w/2+5,p.len);fc.globalAlpha=a;fc.fillStyle='#5a1886';fc.fillRect(p.x-p.w/4,p.y,p.w/2,p.len);arc(p.x,p.y+p.len,p.w*.6);fc.fill()}})},
 R(b,cx,cy,sz,k,el){jolt(el,'shake');
  const base=b.bottom-(+(el&&el.dataset.fxb)||0),H=Math.min(88,Math.max(50,b.width*.17)),n=Math.max(6,Math.round(b.width/30)),sp=b.width/n;
  function tongue(x,y,w,h,sw){fc.beginPath();fc.moveTo(x-w/2,y);fc.bezierCurveTo(x-w/2,y-h*.42,x-w*.2+sw*.4,y-h*.68,x+sw,y-h);fc.bezierCurveTo(x+w*.2+sw*.4,y-h*.68,x+w/2,y-h*.42,x+w/2,y);fc.quadraticCurveTo(x,y+w*.28,x-w/2,y);fc.closePath()}
  const env=u=>u<.25?u/.25:u>.7?Math.max(0,(1-u)/.3):1;
  add({life:80,draw(p,u){const a=env(u)*.6;fc.globalCompositeOperation='lighter';const g=fc.createRadialGradient(cx,base,0,cx,base,b.width*.75);g.addColorStop(0,`rgba(255,140,40,${a})`);g.addColorStop(.5,`rgba(255,70,20,${a*.4})`);g.addColorStop(1,'rgba(255,40,10,0)');fc.fillStyle=g;fc.fillRect(b.left-b.width*.3,base-b.width*.75,b.width*1.6,b.width)}});
  const T=[];for(let i=0;i<n;i++)T.push({x:b.left+sp*(i+.5)+rnd(-sp*.2,sp*.2),w:sp*rnd(1.5,2.1),h:H*rnd(.45,1),ph:rnd(0,6.28),f:rnd(.16,.32)});
  T.sort((a,c)=>c.h-a.h);
  add({life:80,draw(p,u){const e=env(u);if(e<=0)return;fc.beginPath();fc.rect(b.left,0,b.width,base+30);fc.clip();
    for(const t of T){const fl=.82+.18*Math.sin(p.t*t.f+t.ph)+.08*Math.sin(p.t*t.f*2.7+t.ph),h=t.h*e*fl,sw=Math.sin(p.t*.12+t.ph)*t.w*.35;
      [[1.3,'#ff5a1f',.16],[1,'#d8261a',.82],[.72,'#ff7a1c',.88],[.46,'#ffd34d',.9],[.24,'#fff6c8',.85]].forEach(([s,c,al],i)=>{const j=Math.max(0,i-1);fc.globalAlpha=al*Math.min(1,e*1.4);fc.fillStyle=c;tongue(t.x,base+2,t.w*s,h*(i?s:1.1)+h*.08*j,sw*s);fc.fill()})}}});
  for(let i=0;i<Math.round(34*k);i++)add({life:rnd(50,95),x:rnd(b.left,b.right),y:base-rnd(10,H*.6),vx:rnd(-.7,.7),vy:rnd(-3.2,-1.3),r:rnd(1.1,2.6),dl:rnd(0,30),draw(p,u){if(p.t<p.dl)return;p.x+=(p.vx+Math.sin(p.t/5)*.6)*FD;p.y+=p.vy*FD;p.vy*=.985**FD;fc.globalCompositeOperation='lighter';const a=(1-u)*(.7+.3*Math.random());fc.globalAlpha=a*.6;glowDot(p.x,p.y,p.r+6,'#ff6a2a');fc.globalAlpha=a;fc.fillStyle=u<.35?'#fff1a8':u<.7?'#ffa13c':'#ff4a2a';arc(p.x,p.y,p.r);fc.fill()}})},
 G(b,cx,cy,sz,k,el){jolt(el,'pulse');
  const pts=[],per=2*(b.width+b.height),N=180;for(let i=0;i<=N;i++){let d=i/N*per,x,y;if(d<b.width){x=b.left+d;y=b.top}else if((d-=b.width)<b.height){x=b.right;y=b.top+d}else if((d-=b.height)<b.width){x=b.right-d;y=b.bottom}else{d-=b.width;x=b.left;y=b.bottom-d}const w=Math.sin(i/4)*5;pts.push([x+w,y+w])}
  add({life:115,draw(p,u){const n=Math.floor(pts.length*Math.min(1,u*1.7));fc.globalAlpha=u>.75?(1-u)/.25:1;fc.strokeStyle='#3a9a52';fc.lineWidth=3;fc.lineCap='round';fc.beginPath();for(let i=0;i<n;i++)fc.lineTo(pts[i][0],pts[i][1]);glowStroke('#3fd17a',9);for(let i=6;i<n;i+=9){const[x,y]=pts[i],[x2,y2]=pts[i-1];leaf(x,y,Math.min(12,(n-i)*.8),Math.atan2(y-y2,x-x2)+(i%18?-1:1)*1.1,i%27?'#4fbf6a':'#8fe07a')}}});
  for(let i=0;i<Math.round(14*k);i++)add({life:rnd(110,160),x:rnd(b.left-30,b.right+30),y:rnd(b.top-120,b.top+20),r:rnd(0,6),s:rnd(9,15),sw:rnd(0,6),c:['#3fd17a','#7ad65a','#2f9e55','#b6e06a'][i%4],draw(p,u){p.y+=1.3*FD;p.x+=Math.sin(p.t/16+p.sw)*1.4*FD;fc.globalAlpha=Math.sin(u*Math.PI);leaf(p.x,p.y,p.s,p.r+p.t/25,p.c)}})},
 C(b,cx,cy,sz,k){
  add({life:55,draw(p,u){fc.beginPath();fc.rect(b.left,b.top,b.width,b.height);fc.clip();const x=b.left-b.width*.5+u*b.width*2,sk=b.height*.35;const g=fc.createLinearGradient(x-70,0,x+70,0);g.addColorStop(0,'rgba(255,255,255,0)');g.addColorStop(.5,'rgba(235,242,255,.6)');g.addColorStop(1,'rgba(255,255,255,0)');fc.globalCompositeOperation='lighter';fc.fillStyle=g;fc.beginPath();fc.moveTo(x-70+sk,b.top);fc.lineTo(x+70+sk,b.top);fc.lineTo(x+70-sk,b.bottom);fc.lineTo(x-70-sk,b.bottom);fc.fill()}});
  [[b.left,b.top],[b.right,b.top],[b.left,b.bottom],[b.right,b.bottom],[cx,b.top-10]].slice(0,Math.max(2,Math.round(5*k))).forEach(([x,y],i)=>add({life:110,x,y,r:rnd(14,26),dir:i%2?1:-1,draw(p,u){fc.globalAlpha=Math.sin(u*Math.PI)*.9;fc.strokeStyle='#d5dbe8';fc.lineWidth=2.2;gear(p.x,p.y,p.r,p.dir*p.t/18,10)}}));
  for(let i=0;i<Math.round(12*k);i++){const side=i%4,x0=side===1?b.right:side===3?b.left:rnd(b.left,b.right),y0=side===0?b.top:side===2?b.bottom:rnd(b.top,b.bottom),dx=side===1?1:side===3?-1:0,dy=side===0?-1:side===2?1:0,L=rnd(20,50),seg=[[x0,y0]];let x=x0,y=y0;[[dx,dy],[dy||rnd(-1,1)>0?1:-1,dx||0],[dx,dy]].forEach(([a,c],j)=>{x+=a*L*(j===1?.6:1);y+=c*L*(j===1?.6:1);seg.push([x,y])});
   add({life:rnd(70,100),seg,draw(p,u){const v=Math.min(1,u*2),n=v*3;fc.globalAlpha=u>.7?(1-u)/.3:1;fc.strokeStyle='#b9c4d8';fc.lineWidth=1.6;fc.beginPath();fc.moveTo(...p.seg[0]);for(let j=1;j<=Math.ceil(n);j++){const f=Math.min(1,n-(j-1)),[ax,ay]=p.seg[j-1],[bx,by]=p.seg[j];fc.lineTo(ax+(bx-ax)*f,ay+(by-ay)*f)}glowStroke('#e8f0ff',7);if(v>=1){fc.fillStyle='#fff';arc(...p.seg[3],2.6);fc.fill()}}})}}
};
function fx(col,el,jel){if(reduce||!el)return;const b=el.getBoundingClientRect();if(b.bottom<0||b.top>innerHeight||!b.width)return;
  const cs=[...col],k=Math.max(.45,1/cs.length),sz=Math.max(b.width,b.height);
  cs.forEach(c=>SPAWN[c]&&SPAWN[c](b,b.left+b.width/2,b.top+b.height/2,sz,k,jel||el));
  if(FX.length>700)FX=FX.slice(-700);
  fxStart()}
addEventListener('resize',()=>{if(fxOn)fxSize()});
/* tap spark: small ring + four-point star + sparks wherever you tap */
const TAPC={W:'#fff1c2',U:'#7cc4ff',B:'#c9a0ff',R:'#ff8a5c',G:'#6fe39a',C:'#dfe6f2'};
function star4(r,w){fc.beginPath();for(let i=0;i<8;i++){const a=i*Math.PI/4,rr=i%2?r*w:r;fc.lineTo(Math.cos(a)*rr,Math.sin(a)*rr)}fc.closePath()}
const scr=el=>el?[el.scrollLeft,el.scrollTop]:[scrollX,scrollY];
function tapFx(x0,y0,col,sc){const cs=col?[...col].map(k=>TAPC[k]):['#ffd98a'];const c=cs[0];const [sx,sy]=scr(sc),ax=x0+sx,ay=y0+sy,pos=()=>{const [a,b]=scr(sc);return [ax-a,ay-b]};
  add({life:26,draw(p,u){const [x,y]=pos();const e=1-(1-u)**3;fc.globalCompositeOperation='lighter';fc.strokeStyle=c;fc.globalAlpha=(1-u)*.9;fc.lineWidth=2*(1-u)+.4;arc(x,y,5+e*24);glowStroke(c,9);
    if(u>.15){const v=(u-.15)/.85;fc.globalAlpha=(1-v)*.45;fc.lineWidth=1;arc(x,y,4+(1-(1-v)**3)*36);fc.stroke()}
    fc.globalAlpha=(1-u)**1.5;fc.translate(x,y);fc.rotate(u*1.2);fc.scale(.6+e*.5,.6+e*.5);fc.fillStyle='#fff';star4(9,.22);fc.fill()}});
  for(let i=0;i<7;i++){const a=i/7*6.283+rnd(-.3,.3),sp=rnd(1.6,3.2),cc=cs[i%cs.length];add({life:rnd(18,28),ox:0,oy:0,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp,draw(p,u){p.ox+=p.vx*FD;p.oy+=p.vy*FD;p.vx*=.9**FD;p.vy*=.9**FD;const [x,y]=pos(),px=x+p.ox,py=y+p.oy;fc.globalCompositeOperation='lighter';fc.globalAlpha=1-u;fc.strokeStyle=cc;fc.lineWidth=1.6;fc.lineCap='round';fc.beginPath();fc.moveTo(px,py);fc.lineTo(px-p.vx*2.2,py-p.vy*2.2);glowStroke(cc,6)}})}
  fxStart()}
function colorAt(el){const t=el.closest&&el.closest('[data-id],[data-art],#holoCard,.rcard');if(!t)return null;
  const id=t.dataset.id||t.dataset.art||(t.id==='holoCard'?$('#holoCard [data-id]')?.dataset.id:$('#openPick').dataset.id);const d=DECKS.find(x=>x.id==id);return d?d.col:null}
let ptr=null;
function ptrMove(x,y){if(!ptr)return;if(!ptr.drag&&Math.hypot(x-ptr.x,y-ptr.y)>9)ptr.drag=true;}
addEventListener('pointerdown',e=>{if(reduce||e.button>0)return;const sc=e.target.closest?.('#ov,#avs')||null;ptr={id:e.pointerId,touch:e.pointerType==='touch',x:e.clientX,y:e.clientY,lx:e.clientX,ly:e.clientY,drag:false,col:colorAt(e.target),sc,s0:scr(sc)}},{passive:true,capture:true});
addEventListener('pointermove',e=>{if(ptr&&!ptr.touch&&e.pointerId===ptr.id)ptrMove(e.clientX,e.clientY)},{passive:true,capture:true});
addEventListener('touchmove',e=>{const t=e.touches[0];if(t&&ptr&&ptr.touch)ptrMove(t.clientX,t.clientY)},{passive:true,capture:true});
addEventListener('pointercancel',e=>{if(ptr){if(ptr.touch)ptr.drag=true;else ptr=null}},{passive:true,capture:true});
addEventListener('pointerup',e=>{if(!ptr||e.pointerId!==ptr.id)return;const [a,b]=scr(ptr.sc),moved=Math.abs(a-ptr.s0[0])+Math.abs(b-ptr.s0[1]);
  if(!ptr.drag&&moved<10)tapFx(e.clientX,e.clientY,ptr.col,ptr.sc);ptr=null},{passive:true,capture:true});
addEventListener('touchend',e=>{if(ptr&&ptr.touch&&ptr.drag)ptr=null},{passive:true,capture:true});
addEventListener('touchcancel',()=>{ptr=null},{passive:true,capture:true});

/* ---------- SKY ---------- */
const sky=$('#sky'),ctx=sky.getContext('2d');let P=[],mx=0,my=0,W=0,H=0,chud=false,skyOn=false,skyT=0,heroSeen=true,STAR={};
function size(){const r=Math.min(1.5,devicePixelRatio||1);STAR={};W=sky.clientWidth;H=sky.clientHeight;sky.width=W*r;sky.height=H*r;ctx.setTransform(r,0,0,r,0,0);
  P=Array.from({length:Math.round(W*H/9000)},()=>mote())}
function mote(burstCol,x,y){const cols=burstCol?[...burstCol]:'WUBRG';const c=MC[cols[Math.floor(Math.random()*cols.length)]];
  return burstCol?{x,y,vx:(Math.random()-.5)*6,vy:(Math.random()-.5)*6-2,r:Math.random()*3+1,c,life:60}:{x:Math.random()*W,y:Math.random()*H,vx:(Math.random()-.5)*.15,vy:-Math.random()*.3-.05,r:Math.random()*1.8+.3,c:Math.random()<.7?'#ffffff':c,tw:Math.random()*6}}
/* Each star color is blurred once into a sprite, then stamped every frame. */
function star(c){if(STAR[c])return STAR[c];const s=STAR[c]=document.createElement('canvas'),g=s.getContext('2d');s.width=s.height=128;g.fillStyle=g.shadowColor=c;g.shadowBlur=54/Math.min(1.5,devicePixelRatio||1);g.arc(64,64,9,0,7);g.fill();return s}
/* The hero only animates while it is on screen and nothing covers it. */
const heroLive=()=>heroSeen&&!document.querySelector('#ov.on,#av.on');
function syncHero(){const on=heroLive();$('.hero').toggleAttribute('data-idle',!on);if(on&&!skyOn&&!reduce){skyOn=true;skyT=0;requestAnimationFrame(draw)}}
function draw(t){if(!reduce&&!heroLive()){skyOn=false;return}
  const d=fdelta(t,skyT);skyT=t;follow(d);ctx.clearRect(0,0,W,H);
  for(const p of P){if(p.life!==undefined){p.x+=p.vx*d;p.y+=p.vy*d;p.vy+=.08*d;p.life-=d}else{p.x+=(p.vx+mx*1.1*p.r)*d;p.y+=(p.vy+my*.8*p.r)*d;if(p.y<-5){p.y=H+5;p.x=Math.random()*W}if(p.x<-5)p.x=W+5;if(p.x>W+5)p.x=-5}
    const a=p.life!==undefined?Math.max(0,p.life/60):.5+.5*Math.sin(t/700+p.tw);ctx.globalAlpha=a;const q=p.r*64/9;ctx.drawImage(star(chud&&p.life===undefined?'#7dff6b':p.c),p.x-q,p.y-q,q*2,q*2)}
  P=P.filter(p=>p.life===undefined||p.life>0);ctx.globalAlpha=1;if(!reduce)requestAnimationFrame(draw)}

/* ---------- CHUD MODE (Easter egg: type 'chud', Konami code, or tap the logo 5x) ---------- */
const CAB='<svg viewBox="0 0 40 40"><circle cx="20" cy="22" r="15" fill="#5fcf5a"/><path d="M20 7c-6 4-8 10-6 16M20 7c6 4 8 10 6 16M8 18c5 0 9 3 12 10 3-7 7-10 12-10" fill="none" stroke="#2c8a35" stroke-width="2"/><circle cx="20" cy="22" r="15" fill="none" stroke="#bff5a8" stroke-width="1.5"/></svg>';
function chudMode(){
  chud=!chud;document.body.classList.toggle('chud',chud);
  $('#kick').textContent=chud?'All hail':'Welcome back, Chuddy';
  $('#heroTitle').textContent=chud?'Chuddy the Great':'Your Commander Vault';
  $('#logoText').textContent=chud?'Chud HQ':"Chuddy's Chamber";
  $('#battleTitle').textContent=chud?'The Chud Chronicles':'The Battle Log';
  document.title=chud?"Chud HQ":"Chuddy's Chamber";
  toast(chud?'🥬 CHUD MODE ACTIVATED 🥬':'Chud mode off. Dignity restored. Mostly.');
  if(chud&&!reduce)for(let i=0;i<36;i++){const c=document.createElement('div');c.className='cab';c.innerHTML=CAB;c.style.left=Math.random()*100+'vw';c.style.animationDuration=2.5+Math.random()*3+'s';c.style.animationDelay=Math.random()*1.5+'s';document.body.appendChild(c);setTimeout(()=>c.remove(),7500)}
}
let keys='';const KON='ArrowUpArrowUpArrowDownArrowDownArrowLeftArrowRightArrowLeftArrowRightba';
addEventListener('keydown',e=>{if(e.key==='Escape'){if($('#av').classList.contains('on'))closeArt();else closeDeck()}if(e.target.matches('input,select'))return;keys=(keys+e.key).slice(-80);if(/chud$/i.test(keys)||keys.endsWith(KON)){keys='';chudMode()}});
let logoClicks=0,logoT;
$('#logo').addEventListener('click',()=>{clearTimeout(logoT);logoT=setTimeout(()=>logoClicks=0,1500);if(++logoClicks>=5){logoClicks=0;chudMode()}else scrollTo({top:0,behavior:'smooth'})});

/* ---------- LIVE MODE (works when hosted outside claude.ai) ---------- */
function tryLive(){
  window.__chuddySheet=res=>{try{const rows=res.table.rows.map(r=>r.c.map(c=>c?(c.f??c.v):''));
    const ok=rows.filter(r=>r[1]&&/^(win|lose|loss)/i.test(String(r[2]))).map(r=>[String(r[0]),String(r[1]),String(r[2]),+r[3],+r[4],String(r[5]||''),String(r[6]||'')]);
    if(ok.length){GAMES=ok;compute();renderAll();$('#sync').classList.add('live');$('#sync span').textContent='Live from your game log'}}catch(e){}};
  const s=document.createElement('script');s.src=`https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=responseHandler:__chuddySheet&sheet=Magic%20win%20Data`;s.onerror=()=>s.remove();document.body.appendChild(s);
}

/* ---------- WIRE UP ---------- */
function renderAll(){renderHero();renderGrid();pickedGame=G.length-1;renderBattles();renderCal()}
compute();renderChips();renderFateChips();renderAll();
const last=G[G.length-1];$('#sync span').textContent=`Game log through ${last?last.date:'—'}`;
size();addEventListener('resize',()=>{clearTimeout(size.t);size.t=setTimeout(size,200)});
let tx=0,ty=0,gyro=false;const hero=$('.hero');
addEventListener('pointermove',e=>{if(gyro)return;tx=(e.clientX/innerWidth-.5)*2;ty=(e.clientY/innerHeight-.5)*2});
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function onTilt(e){if(e.gamma==null||e.beta==null)return;gyro=true;tx=clamp(e.gamma/25,-1,1);ty=clamp((e.beta-50)/25,-1,1)}
function enableTilt(){try{if(typeof DeviceOrientationEvent!=='undefined'&&DeviceOrientationEvent.requestPermission){DeviceOrientationEvent.requestPermission().then(r=>{if(r==='granted')addEventListener('deviceorientation',onTilt)}).catch(()=>{})}else addEventListener('deviceorientation',onTilt)}catch{}}
enableTilt();addEventListener('pointerdown',function f(){enableTilt();removeEventListener('pointerdown',f)},{once:true});
addEventListener('scroll',()=>{if(!gyro)ty=clamp(scrollY/900,0,1)*2-1},{passive:true});
let gx='',gy='';
function follow(d){const k=1-.94**d;mx+=(tx-mx)*k;my+=(ty-my)*k;const a=mx.toFixed(3),b=my.toFixed(3);if(a!==gx)hero.style.setProperty('--gx',gx=a);if(b!==gy)hero.style.setProperty('--gy',gy=b)}
if(reduce)requestAnimationFrame(draw);else syncHero();
if('IntersectionObserver' in window){new IntersectionObserver(es=>{heroSeen=es[es.length-1].isIntersecting;syncHero()},{rootMargin:'-80px 0px 0px 0px'}).observe(hero); /* 80px: ignore the sliver left under the sticky nav when jumping to #vault */
  new IntersectionObserver(es=>$('#stage').toggleAttribute('data-idle',!es[es.length-1].isIntersecting)).observe($('#stage'))}
$('#q').addEventListener('input',renderGrid);$('#sort').addEventListener('change',renderGrid);
$('#colorChips').addEventListener('click',e=>{const b=e.target.closest('.chip');if(!b)return;
  if(b.dataset.c){const c=b.dataset.c;colorSel.has(c)?colorSel.delete(c):colorSel.add(c);b.setAttribute('aria-pressed',colorSel.has(c))}
  else{showOnly=showOnly===b.dataset.s?'all':b.dataset.s;document.querySelectorAll('[data-s]').forEach(x=>x.setAttribute('aria-pressed',x.dataset.s===showOnly))}
  renderGrid()});
$('#more').addEventListener('click',()=>{expanded=!expanded;renderGrid()});
$('#grid').addEventListener('pointermove',tilt);
$('#grid').addEventListener('pointerout',e=>{const c=e.target.closest('.deck');if(c&&!c.contains(e.relatedTarget))c.style.transform=''});
document.addEventListener('click',e=>{const av=e.target.closest('[data-art]');if(av){e.stopPropagation();openArt(av.dataset.art,!!av.dataset.artonly);return}const d=e.target.closest('[data-id]');if(d&&!e.target.closest('a')){openDeck(d.dataset.id);return}});
$('#ov').addEventListener('click',e=>{if(e.target.id==='ov'||e.target.closest('#mclose'))closeDeck()});
$('#tl').addEventListener('click',e=>{const p=e.target.closest('.pip');if(p)showGame(+p.dataset.g)});
$('#fateChips').addEventListener('click',e=>{const b=e.target.closest('.chip');if(!b)return;fatePool=b.dataset.f;renderFateChips();resetPack()});
$('#pack').addEventListener('click',ripPack);$('#again').addEventListener('click',()=>{resetPack();setTimeout(ripPack,reduce?0:650)});
$('#cal').addEventListener('click',e=>{const b=e.target.closest('[data-day]');if(!b)return;calSel=b.dataset.day;renderCal()});
$('#calday').addEventListener('click',e=>{const b=e.target.closest('[data-g]');if(!b)return;showGame(+b.dataset.g);$('#story').scrollIntoView({behavior:reduce?'auto':'smooth',block:'center'})});
$('#avx').addEventListener('click',closeArt);
addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.matches&&e.target.matches('[data-art]')){e.preventDefault();e.target.click()}});
$('#av').addEventListener('click',e=>{if(e.target.id==='av'||e.target.id==='avs')closeArt()});
$('#avi').addEventListener('click',e=>{const s=$('#avs');s.classList.toggle('z');if(s.classList.contains('z')){const r=e.target.getBoundingClientRect();requestAnimationFrame(()=>{s.scrollLeft=(s.scrollWidth-s.clientWidth)/2;s.scrollTop=(s.scrollHeight-s.clientHeight)/2})}});
$('#avseg').addEventListener('click',e=>{const b=e.target.closest('[data-v]');if(!b)return;avView=b.dataset.v;setArt()});
if(!TEST)tryLive();
}
