/* The lab. Each experiment is one file in lab/experiments exporting:
     {name, controls:{key:{type:'range'|'select'|'check',...,value}}, mount(stage,state,lab), update?(state)}
   To add one: create the file and list it in EXPS. Settings live in the URL, so a reload keeps them. */
import {DECKS} from './data.js';
const EXPS=['decks','foil','timeline','vfx','sfx','layout'];
const $=s=>document.querySelector(s);
const mods=Object.fromEntries(await Promise.all(EXPS.map(async k=>[k,(await import(`./experiments/${k}.js`)).default])));
let cur,state;
const read=()=>{const [k,q]=location.hash.slice(1).split('?');return [mods[k]?k:EXPS[0],new URLSearchParams(q||'')]};
const save=()=>history.replaceState(null,'','#'+cur+'?'+new URLSearchParams(state));
const mount=()=>{UI.foil.release();const s=$('#stage');s.replaceChildren();mods[cur].mount(s,state,{DECKS,deck:id=>DECKS.find(d=>d.id==id)||DECKS[0]})};
function open(){const [k,q]=read();cur=k;const m=mods[k];state={};
  for(const [n,c] of Object.entries(m.controls||{})){const v=q.get(n);state[n]=v===null?c.value:c.type==='range'?+v:c.type==='check'?v==='true':v}
  $('#exps').innerHTML=EXPS.map(x=>`<a href="#${x}"${x===k?' aria-current="page"':''}>${mods[x].name}</a>`).join('');
  $('#ctl').innerHTML=Object.entries(m.controls||{}).map(([n,c])=>`<label><span>${c.label||n}${c.type==='range'?`<output>${state[n]}</output>`:''}</span>${c.type==='range'?`<input type="range" name="${n}" min="${c.min}" max="${c.max}" step="${c.step}" value="${state[n]}">`:c.type==='check'?`<input type="checkbox" name="${n}"${state[n]?' checked':''}>`:`<select name="${n}">${c.options.map(o=>{const [v,l]=Array.isArray(o)?o:[o,o];return `<option value="${v}"${v==state[n]?' selected':''}>${UI.esc(l)}</option>`}).join('')}</select>`}</label>`).join('');
  mount()}
$('#ctl').addEventListener('input',e=>{const c=mods[cur].controls[e.target.name];if(!c)return;state[e.target.name]=c.type==='range'?+e.target.value:c.type==='check'?e.target.checked:e.target.value;
  if(c.type==='range')e.target.parentNode.querySelector('output').textContent=e.target.value;save();mods[cur].update?mods[cur].update(state,e.target.name):mount()});
$('#replay').onclick=mount;addEventListener('keydown',e=>{if(e.key==='r'&&!e.ctrlKey&&!e.metaKey&&!e.target.matches('input,select'))mount()});
$('#copy').onclick=async()=>{const t=`${mods[cur].name}: ${JSON.stringify(state)}`;try{await navigator.clipboard.writeText(t);$('#copy').textContent='Copied'}catch{prompt('Settings',t)}setTimeout(()=>$('#copy').textContent='Copy settings',1200)};
addEventListener('hashchange',open);open();
/* Performance readout. The meter itself runs every frame, so the page is never fully idle in the lab. */
let last=0,ds=[],long=0;try{new PerformanceObserver(l=>{long+=l.getEntries().length}).observe({entryTypes:['longtask']})}catch{}
requestAnimationFrame(function f(t){if(last)ds.push(t-last);last=t;requestAnimationFrame(f)});
setInterval(()=>{if(!ds.length)return;const s=ds.reduce((a,b)=>a+b,0),w=Math.max(...ds),fps=Math.round(1000*ds.length/s);$('#hud').innerHTML=`fps    <b class="${fps<50?'bad':''}">${fps}</b>\nworst  <b class="${w>34?'bad':''}">${w.toFixed(0)}ms</b>\nstalls <b class="${long?'bad':''}">${long}</b>\nmoving ${document.getAnimations().filter(a=>a.playState==='running').length}`;ds=[];long=0},1000);
/* Live reload, when served by npm run lab */
if(location.hostname==='localhost'||location.hostname==='127.0.0.1'){const es=new EventSource('/__live');es.onerror=()=>{if(es.readyState===2)es.close()};es.onmessage=e=>{if(e.data==='css')document.querySelectorAll('link[rel=stylesheet]').forEach(l=>{const u=new URL(l.href);if(u.origin!==location.origin)return;u.searchParams.set('v',Date.now());l.href=u});else location.reload()}}
