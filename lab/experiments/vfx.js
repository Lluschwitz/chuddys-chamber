import {deckOpts} from '../data.js';
const SETS=['W','U','B','R','G','C','WU','UB','BR','RG','WUB','URG','WUBRG'];
export default {name:'Color effects',controls:{deck:{type:'select',label:'Card',options:deckOpts,value:deckOpts[0][0]},size:{type:'range',label:'Card size',min:120,max:420,step:10,value:190}},
 mount(st,s){st.innerHTML=`<h2>Click a card to play it again</h2><div class="row" style="gap:80px 90px;padding:40px">${SETS.map(c=>`<div style="width:${s.size}px" data-c="${c}"><div class="rc" data-col="${c}"><img src="../art/card/${s.deck}.jpg" alt=""></div><div class="cap" style="margin-top:44px">${UI.orbs(c)}</div></div>`).join('')}</div>`;
  const go=e=>FXL.fx(e.dataset.c,e.firstElementChild);st.onclick=e=>{const c=e.target.closest('[data-c]');if(c)go(c);else FXL.tapFx(e.clientX,e.clientY,null,null)};st.querySelectorAll('[data-c]').forEach(go)}};
