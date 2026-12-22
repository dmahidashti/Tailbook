import {trace} from "./trace.mjs"
import {currentRoute} from "./aerodatabox.mjs"
async function read(url) {
  try {
    const r=await fetch(url,{signal:AbortSignal.timeout(5500),headers:{Accept:'application/json'}})
    if(r.ok)return await r.json()
  } catch {}
  return null
}
const db=async path=>(await read('https://api.adsbdb.com/v0/'+path))?.response
const clean=x=>String(x||'').replace(/[^0-9a-z]/gi,'').toUpperCase()
export async function flight(reg,lookupSchedule) {
  if(!/^[A-Z0-9-]{2,12}$/.test(reg))return new Response('Invalid registration',{status:400})
  const scheduleTask=lookupSchedule?lookupSchedule(reg).catch(()=>({state:'error',schedule:null})):Promise.resolve({state:'off',schedule:null})
  let [feed,info]=await Promise.all([read('https://api.adsb.lol/v2/reg/'+reg),db('aircraft/'+reg)])
  let source='adsb.lol'
  if(!feed?.ac?.length){
    const backup=await read('https://opendata.adsb.fi/api/v2/registration/'+reg)
    if(backup?.ac){feed=backup;source='adsb.fi'}
  }
  const meta=clean(info?.aircraft?.registration)===clean(reg)?info.aircraft:null
  const a=feed?.ac?.find(x=>clean(x.r)===clean(reg))
  const call=clean(a?.flight)
  const prefix=/^[A-Z]{3}/.exec(call)?.[0]
  const routeTask=call&&call.length<=10?db('callsign/'+call):null
  const time=Number(feed?.now)
  const stamp=time>1e12?time:time*1000
  const [routes,trail,sched]=await Promise.all([routeTask,trace(a?.hex,reg,call,stamp),scheduleTask])
  const route=routes?.flightroute
  const confirmed=currentRoute(sched?.schedule,call)
  const op=(confirmed&&sched.schedule.airline?{name:sched.schedule.airline}:null) || route?.airline || (prefix?(await db("airline/"+prefix))?.find?.(x=>x.icao===prefix):null)
  return Response.json({
    trail,source,available:Array.isArray(feed?.ac),time:stamp,call,operator:op?.name,
    route:confirmed||(route?{from:route.origin,to:route.destination,number:route.callsign_iata}:null),
    routeSource:confirmed?'aerodatabox':'adsbdb',schedule:sched?.schedule||null,scheduleState:sched?.state||'off',
    plane:meta?{type:meta.type,make:meta.manufacturer,code:meta.icao_type,hex:meta.mode_s,company:meta.registered_owner_operator_flag_code?meta.registered_owner:null}:null,
    signal:a?{hex:a.hex,type:a.t,lat:a.lat,lon:a.lon,age:a.seen_pos,seen:a.seen,alt:a.alt_baro,speed:a.gs,track:a.track,rate:a.baro_rate}:null
  },{headers:{'Cache-Control':'private, no-store'}})
}
