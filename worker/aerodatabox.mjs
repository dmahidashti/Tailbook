// AeroDataBox flight schedules by registration. Runs on the local server only, so the key never reaches the browser.
const ROUTES={
 rapidapi:{base:'https://aerodatabox.p.rapidapi.com',headers:k=>({'X-RapidAPI-Key':k,'X-RapidAPI-Host':'aerodatabox.p.rapidapi.com'})},
 apimarket:{base:'https://prod.api.market/api/v1/aedbx/aerodatabox',headers:k=>({'x-magicapi-key':k})}
}
const TTL=10*60000,BACKOFF=30*60000

export function parseKey(text) {
 try {
  const c=JSON.parse(text)?.aerodatabox,key=String(c?.key||'').trim(),via=c?.via||'rapidapi'
  return key&&ROUTES[via]?{key,via}:null
 } catch { return null }
}

export function endpoint({key,via},reg) {
 const r=ROUTES[via]
 return {url:r.base+'/flights/reg/'+encodeURIComponent(reg)+'?withAircraftImage=false&withLocation=false',headers:{...r.headers(key),Accept:'application/json'}}
}

const ms=t=>{const v=t?.utc?Date.parse(String(t.utc).replace(' ','T')):NaN;return Number.isFinite(v)?v:null}
const when=m=>ms(m?.runwayTime)??ms(m?.revisedTime)??ms(m?.scheduledTime)
const AIRBORNE=new Set(['EnRoute','Departed','Approaching'])

export function pickFlight(list,now) {
 if(!Array.isArray(list))return null
 const legs=list.filter(f=>f&&!/^Canceled/.test(f.status||'')).map(f=>({f,dep:when(f.departure),arr:when(f.arrival),landed:ms(f.arrival?.runwayTime)!=null||f.status==='Arrived'}))
 const current=legs.find(l=>AIRBORNE.has(l.f.status)&&!l.landed)||legs.find(l=>!l.landed&&l.dep!=null&&l.arr!=null&&l.dep<=now&&now<=l.arr)
 if(current)return {flight:current.f,phase:'current'}
 const done=legs.filter(l=>(l.arr??l.dep)!=null&&(l.arr??l.dep)<=now).sort((a,b)=>(b.arr??b.dep)-(a.arr??a.dep))[0]
 if(done)return {flight:done.f,phase:'last'}
 const next=legs.filter(l=>l.dep!=null&&l.dep>now).sort((a,b)=>a.dep-b.dep)[0]
 return next?{flight:next.f,phase:'next'}:null
}

const port=a=>a?{iata_code:a.iata||null,icao_code:a.icao||null,name:a.name||null,municipality:a.municipalityName||a.shortName||null,latitude:a.location?.lat??null,longitude:a.location?.lon??null}:null
const times=m=>({scheduled:m?.scheduledTime?.local||null,revised:m?.revisedTime?.local||null,actual:m?.runwayTime?.local||null})

export function toSchedule(pick) {
 if(!pick)return null
 const f=pick.flight
 return {phase:pick.phase,status:f.status||'Unknown',number:String(f.number||'').replace(/\s+/g,''),call:f.callSign||null,
  airline:f.airline?.name||null,reg:f.aircraft?.reg||null,model:f.aircraft?.model||null,
  from:port(f.departure?.airport),to:port(f.arrival?.airport),departs:times(f.departure),arrives:times(f.arrival)}
}

const clean=x=>String(x||'').replace(/[^0-9a-z]/gi,'').toUpperCase()
export function currentRoute(s,call) {
 if(s?.phase!=='current')return null
 if(call&&s.call&&clean(call)!==clean(s.call))return null
 return {from:s.from,to:s.to,number:s.number}
}

export function createSchedule({fetch=globalThis.fetch,now=Date.now,readKey}) {
 const cache=new Map()
 let blocked=0
 return async function schedule(reg) {
  const key=readKey()
  if(!key)return {state:'nokey',schedule:null}
  const t=now(),hit=cache.get(reg)
  if(hit&&t-hit.at<TTL)return hit.value
  if(t<blocked)return {state:'limited',schedule:null}
  let value
  try {
   const {url,headers}=endpoint(key,reg)
   const r=await fetch(url,{headers,signal:AbortSignal.timeout(6000)})
   if([401,403,429].includes(r.status)){blocked=t+BACKOFF;return {state:'limited',schedule:null}}
   if(r.status===204||r.status===404)value={state:'none',schedule:null}
   else if(!r.ok)return {state:'error',schedule:null}
   else {const s=toSchedule(pickFlight(await r.json(),t));value={state:s?'ok':'none',schedule:s}}
  } catch { return {state:'error',schedule:null} }
  cache.set(reg,{at:t,value})
  return value
 }
}
