const digits=v=>typeof v==='string'?v.trim().slice(0,18):''
function parseArea(payload,source,now=Date.now()){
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
