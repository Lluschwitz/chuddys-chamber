import {DECKS} from '../data.js';
const o=DECKS.filter(d=>d.games.length).map(d=>[d.id,`${d.name} (${d.games.length})`]);
export default {name:'Deck timeline',controls:{deck:{type:'select',label:'Deck',options:o,value:o[0][0]},newest:{type:'check',label:'Newest first',value:true}},
 mount(st,s,{deck}){const d=deck(s.deck);st.innerHTML=`<div class="sheet"><h2>${UI.esc(d.name)}</h2>${UI.timeline(d,s)}</div>`}};
