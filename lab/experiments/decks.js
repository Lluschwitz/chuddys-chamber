const LOOKS=[['box','Deck box'],['tome','Spellbook'],['mat','Playmat']];
export default {name:'Deck looks',controls:{size:{type:'range',min:120,max:360,step:10,value:220,label:'Size'},count:{type:'range',min:2,max:40,step:1,value:4,label:'Decks per look'},open:{type:'check',value:false,label:'Show opened'}},
 mount(st,s,{DECKS}){st.innerHTML=LOOKS.map(([k,n])=>`<section><h2>${n}</h2><div class="row">${DECKS.slice(0,s.count).map(d=>`<div style="width:${s.size}px">${UI.deck(d,{style:k,open:s.open})}</div>`).join('')}</div></section>`).join('')}};
