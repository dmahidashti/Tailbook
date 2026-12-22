import {DatabaseSync} from 'node:sqlite'
import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import {homedir} from 'node:os'
import {resolve,extname} from 'node:path'
import {fileURLToPath} from 'node:url'
import {log} from './worker/log.mjs'
import {flight} from './worker/live.mjs'
import {nearby} from './worker/near.mjs'
import {createSchedule,parseKey} from './worker/aerodatabox.mjs'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const sql=new DatabaseSync('tailbook-local.sqlite')
if(!sql.prepare("SELECT name FROM sqlite_master WHERE name='flight_versions'").get()){
 sql.exec('BEGIN')
 sql.exec(readFileSync('schema/flight_versions.sql','utf8'))
 if(!process.argv.includes('--empty')){
  const examples=JSON.parse(readFileSync('examples.json','utf8'))
  sql.prepare('INSERT INTO flight_versions VALUES(?,?,?,?)')
   .run(1,new Date().toISOString(),'initialize',JSON.stringify(examples))
 }
 sql.exec('COMMIT')
}
const db={prepare(q){const s=sql.prepare(q);return {all:()=>({results:s.all()}),bind:(...a)=>({run:()=>s.run(...a)})}}}
// The AeroDataBox key lives outside the repo (~/.config/tailbook/secrets.json) or in git-ignored tailbook-secrets.json. Read on each lookup so adding it needs no restart.
const keyFiles=[resolve(homedir(),'.config/tailbook/secrets.json'),resolve('tailbook-secrets.json')]
const schedule=createSchedule({readKey:()=>{for(const f of keyFiles){try{const k=parseKey(readFileSync(f,'utf8'));if(k)return k}catch{}}return null}})
const host='127.0.0.1:8787',base='http://'+host
async function route(req){
 const u=new URL(req.url),p=decodeURIComponent(u.pathname)
 if(p==='/api/log')return log(req,db)
 if(p==='/api/flight')return flight(u.searchParams.get('reg')||'',schedule)
 if(p==='/api/nearby')return nearby(req)
 const path=resolve('public','.'+p)
 if(p!=='/'&&!path.startsWith(resolve('public')+'/'))return new Response('',{status:404})
 const file=p==='/'?'worker/index.html':path
 const type={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript; charset=utf-8','.png':'image/png','.json':'application/json','.svg':'image/svg+xml','.webp':'image/webp'}[extname(file)]
 try{return new Response(readFileSync(file),{headers:{'Content-Type':type||'application/octet-stream'}})}catch{return new Response('',{status:404})}
}
createServer(async (r,w)=>{
 try{
 if(r.headers.host!==host||!r.url.startsWith('/')||r.url.startsWith('//')||(r.headers.origin&&r.headers.origin!==base)||r.headers['sec-fetch-site']==='cross-site')return w.writeHead(403).end()
 const req=new Request(base+r.url,{headers:r.headers,method:r.method,...(r.method==='POST'?{body:r,duplex:'half'}:{})})
 const res=await route(req)
 w.writeHead(res.status,Object.fromEntries(res.headers));w.end(Buffer.from(await res.arrayBuffer()))
 }catch(e){console.error(e.message);w.writeHead(500).end()}
}).listen(8787,'127.0.0.1',()=>console.log('Open '+base))
