const digits=v=>typeof v==='string'?v.trim().slice(0,18):''
export function parseArea(payload,source,now=Date.now()){
 const rows=payload?.ac??payload?.aircraft
 const time=payload?.now<1e12?payload.now*1000:payload?.now
 if(!Array.isArray(rows)||!Number.isFinite(time)||time<now-120000||time>now+15000)return null
 const positions=new Map()
 for(const a of rows){
  if(!a||!Number.isFinite(a.lat)||!Number.isFinite(a.lon)||Math.abs(a.lat)>90||Math.abs(a.lon)>180||!Number.isFinite(a.seen_pos)||a.seen_pos<0)continue
  if(/^C[1-5]$/.test(a.category)||['TWR','GRND','GND','VEH'].includes(a.t))continue
  const seen=Math.round(time-a.seen_pos*1000)
  if(seen<now-120000)continue
  const id=digits(a.hex)||digits(a.r)||digits(a.flight)
  if(!id||positions.get(id)?.seen>=seen)continue
  const reg=digits(a.r).toUpperCase()
  positions.set(id,{id,reg:/^[A-Z0-9-]{2,12}$/.test(reg)?reg:'',call:digits(a.flight),type:digits(a.t),lat:a.lat,lon:a.lon,seen,alt:a.alt_baro==='ground'||Number.isFinite(a.alt_baro)?a.alt_baro:null,speed:Number.isFinite(a.gs)?a.gs:null,track:Number.isFinite(a.track)?a.track:null})
 }
 return {source,time,items:[...positions.values()]}
}
const pending=new Map()
const cooldown=new Map()
async function fetchArea(path){
 let empty=null
 const checks=[]
 const [,y,,x,,nm]=path.split('/').map(Number)
 const dy=nm/59,dx=dy/Math.max(.02,Math.cos(y*Math.PI/180))
 const open='https://opensky-network.org/api/states/all?lamin='+Math.max(-90,y-dy).toFixed(3)+'&lomin='+Math.max(-180,x-dx).toFixed(3)+'&lamax='+Math.min(90,y+dy).toFixed(3)+'&lomax='+Math.min(180,x+dx).toFixed(3)
 for(const [name,url] of [['adsb.lol','https://api.adsb.lol/v2/'],['adsb.fi','https://opendata.adsb.fi/api/v2/'],['opensky-network.org',open]]){
  try{
   if(cooldown.get(name)>Date.now()){checks.push([name,'cooldown']);continue}
   const res=await fetch(url===open?url:url+path,{signal:AbortSignal.timeout(url===open?12000:3800),headers:{accept:'application/json','User-Agent':'Tailbook/1.0 (personal flight log)'}})
   if(!res.ok){
    if(res.status===429||res.status===403)cooldown.set(name,Date.now()+1000*Math.max(60,Number(res.headers.get('retry-after'))||900))
    checks.push([name,res.status]);continue
   }
   let data=await res.json()
   if(url===open&&Number.isFinite(data.time)){
     data={now:data.time,ac:(data.states||[]).filter(r=>Number.isFinite(r[3])).map(r=>({hex:r[0],flight:r[1],lat:r[6],lon:r[5],alt_baro:r[8]?'ground':Number.isFinite(r[7])?r[7]*3.28084:null,gs:Number.isFinite(r[9])?r[9]*1.94384:null,track:r[10],seen_pos:Math.max(0,data.time-r[3])}))}
   }
   const area=parseArea(data,name)
   checks.push([name,res.status,Math.round(Date.now()/1000-(data.now<1e12?data.now:data.now/1000))])
   if(area?.items.length)return area
   if(area)empty=area
  }catch(err){checks.push([name,err.name])}
 }
 return empty||{error:"No current feed",checks}
}
export async function nearby(request){
 if(request.method!=='POST')return new Response(null,{status:405})
 const input=await request.json().catch(()=>null)
 const {lat,lon,miles}=input||{}
 if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180||![5,15,30,60].includes(miles))return new Response(null,{status:400})
 // Search beyond the chosen radius to account for rounding the center.
 const path='lat/'+lat.toFixed(1)+'/lon/'+lon.toFixed(1)+'/dist/'+(Math.ceil(miles/1.15078)+6)
 const now=Date.now()
 for(const [key,v] of pending)if(now-v.start>20000)pending.delete(key)
 if(!pending.has(path))pending.set(path,{start:now,promise:fetchArea(path)})
 const area=await pending.get(path).promise
 return Response.json(area||{error:'No current feed'},{status:area?.items?200:503,headers:{'Cache-Control':'no-store'}})
}
