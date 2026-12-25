/* Where the table's relay runs (see relay/). Empty would mean only practice games are offered.
   On this computer another relay can be tried by saving its address: localStorage['cc-relay']='http://127.0.0.1:8787' (cd relay, npm run dev). */
const RELAY=(/^(localhost|127\.)/.test(location.hostname)&&localStorage.getItem('cc-relay'))||'https://chuddys-table.hops-and-robbers.workers.dev';
