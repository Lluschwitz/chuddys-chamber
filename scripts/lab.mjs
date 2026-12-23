// Fast iteration server for the lab. No dependencies.  npm run lab  ->  http://localhost:4174/lab/
// Any saved change reloads the open page; CSS changes swap in place without a reload.
import http from 'node:http';import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),port=+process.env.PORT||4174;
const T={'.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.jpg':'image/jpeg','.png':'image/png','.webp':'image/webp','.json':'application/json','.svg':'image/svg+xml'};
const live=new Set();
http.createServer((q,a)=>{const u=decodeURIComponent(q.url.split('?')[0]);
  if(u==='/__live'){a.writeHead(200,{'content-type':'text/event-stream','cache-control':'no-store'});a.write(':\n\n');live.add(a);q.on('close',()=>live.delete(a));return}
  /* The editor reads decks through here, because Archidekt does not let other sites read them from the browser. Deck ids only. */
  const dk=/^\/api\/deck\/(\d{1,12})$/.exec(u);
  if(dk){fetch(`https://archidekt.com/api/decks/${dk[1]}/`,{headers:{"User-Agent":"Mozilla/5.0"},signal:AbortSignal.timeout(15000)}).then(async r=>{const b=await r.text();a.writeHead(r.status,{"content-type":"application/json","cache-control":"no-store"});a.end(b)}).catch(()=>a.writeHead(502).end());return}
  let f=path.join(root,u);if(f!==root&&!f.startsWith(root+path.sep)){a.writeHead(403).end();return}
  if(u.endsWith('/'))f=path.join(f,'index.html');
  fs.readFile(f,(e,d)=>{a.writeHead(e?404:200,{'content-type':T[path.extname(f)]||'application/octet-stream','cache-control':'no-store'});a.end(e?'Not found':d)});
}).listen(port,'127.0.0.1',()=>console.log(`Lab:  http://localhost:${port}/lab/\nSite: http://localhost:${port}/`));
let t,css=true;for(const d of ['js','css','lab','.'])fs.watch(path.join(root,d),{recursive:d==='lab'},(_,f)=>{
  if(!f||!/\.(js|css|html)$/.test(f))return;css&&=f.endsWith('.css');clearTimeout(t);t=setTimeout(()=>{for(const a of live)a.write(`data: ${css?'css':'full'}\n\n`);css=true},60)});
