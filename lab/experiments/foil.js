import {deckOpts} from '../data.js';
const R=(label,min,max,value,step=.05)=>({type:'range',label,min,max,step,value});
export default {name:'Foil cards',controls:{deck:{type:'select',label:'Card',options:deckOpts,value:deckOpts[0][0]},strength:R('Strength',0,1.6,.8),scale:R('Pattern size',.3,3,1),sparkle:R('Sparkle',0,1.5,.6),tilt:R('Tilt',0,30,12,1)},
 mount(st,s,{deck}){const d=deck(s.deck);st.innerHTML=`<h2>Move over each card</h2><div class="row">${UI.foil.patterns.map(p=>`<div style="width:250px" data-p="${p}">${UI.card(d.id,d.col)}<div class="cap">${p}</div></div>`).join('')}</div>`;this.st=st;this.update(s);UI.foil.play(st.querySelector('.rc'))},
 update(s,k){if(k==='deck')return this.mount(this.st,s,{deck:id=>{const r=RAW.find(x=>x[0]==id);return {id:r[0],col:r[2]}}});
  this.st.querySelectorAll('[data-p]').forEach(e=>e.querySelector('.rc').foilOpts={pattern:e.dataset.p,strength:s.strength,scale:s.scale,sparkle:s.sparkle,tilt:s.tilt});UI.foil.redraw()}};
