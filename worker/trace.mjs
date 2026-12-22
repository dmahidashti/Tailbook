// readsb stores seconds relative to a base time and marks new legs in flag bit 1.
export function currentLeg(data,hex,reg,call,now){
 if(!call||data?.icao?.toLowerCase()!==hex||data?.r?.trim().toUpperCase()!==reg||!Array.isArray(data.trace))return []
 let points=[],matched=false,last=0
 for(const row of data.trace){
  const [dt,lat,lon,,,,flags,,meta]=row
  const t=Math.round((data.timestamp+dt)*1000)
  if(!Number.isFinite(t)||t>now+3000||now-t>20*3600000)continue
  const sign=meta?.flight?.trim().toUpperCase()
  if((flags&2)||t-last>45*60000||(sign&&sign!==call)){points=[];matched=false}
  last=t
  if(sign)matched=sign===call
  if(!matched||!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180)continue
  if(!points.length||t-points.at(-1)[0]>=10000)points.push([t,lat,lon])
 }
 return now-last<20*60000?points:[]
}
export async function trace(hex,reg,call,now){
 hex=hex?.toLowerCase()
 if(!call||!Number.isFinite(now)||!/^[0-9a-f]{6}$/.test(hex))return []
 try{
  const response=await fetch('https://adsb.lol/data/traces/'+hex.slice(-2)+'/trace_full_'+hex+'.json',{signal:AbortSignal.timeout(3700)})
  if(response.ok)return currentLeg(await response.json(),hex,reg,call,now)
 }catch{}
 return []
}
