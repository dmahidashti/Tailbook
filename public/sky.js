// Shared nearby-aircraft logic for the Nearby and Home views: fetching, filtering, icons, labels and the saved center.
;(()=>{
const S=globalThis.TailbookSky={}
const km=(a,b,c,d)=>{const r=Math.PI/180;return 12742*Math.asin(Math.min(1,Math.sqrt(Math.sin((a-c)*r/2)**2+Math.cos(a*r)*Math.cos(c*r)*Math.sin((b-d)*r/2)**2)))}
let directAfter=0,recentArea
// Browser-direct AvioADSB first (rate limited, 15 s cache), then the local /api/nearby proxy.
async function direct(center,miles,isCurrent){
 const url='https://avioadsb.org/v1/point/'+center[0].toFixed(1)+'/'+center[1].toFixed(1)+'/'+(Math.ceil(miles/1.15078)+6)
 if(recentArea&&Date.now()-recentArea.data.time<15000&&recentArea.url.slice(0,recentArea.url.lastIndexOf('/'))===url.slice(0,url.lastIndexOf('/'))&&recentArea.radius>=miles)return recentArea.data
 const delay=directAfter-Date.now()
 if(delay>11000)return null
 if(delay>0)await new Promise(resolve=>setTimeout(resolve,delay))
 if(!isCurrent())return null
 directAfter=Date.now()+10500
 try{
  const response=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(6500)})
  if(response.status===429)directAfter=Date.now()+1000*Math.max(15,Number(response.headers.get('retry-after'))||Number(response.headers.get('x-ratelimit-reset'))||300)
  if(!response.ok)return null
  const data=parseArea(await response.json(),'avioadsb.org')
  if(data)recentArea={url,data,radius:miles}
  return data
 }catch{return null}
}
S.fetchArea=async(center,miles,isCurrent=()=>true)=>{
 let d=await direct(center,miles,isCurrent)
 if(!isCurrent())return null
 if(!d){
  try{
   const r=await fetch('/api/nearby',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({lat:+center[0].toFixed(1),lon:+center[1].toFixed(1),miles}),signal:AbortSignal.timeout(25000)})
   if(!r.ok)return null
   d=await r.json()
  }catch{return null}
 }
 if(!d||!Array.isArray(d.items)||!Number.isFinite(d.time)||Math.abs(Date.now()-d.time)>120000)return null
 return d
}
const airborne=a=>Number.isFinite(a.alt)
S.nearest=(area,center,miles,now,airborneOnly=false)=>area.items
 .filter(a=>a.seen>=now-120000&&(!airborneOnly||airborne(a)))
 .map(a=>({...a,d:km(center[0],center[1],a.lat,a.lon)/1.609344}))
 .filter(a=>a.d<=miles).sort((a,b)=>a.d-b.d)
S.planeIcon=(a,colors)=>{
 const shape=Number.isFinite(a.track)?'<path d="M20 1Q24 1 24 14L38 23V28L24 23L23 32L29 36V39L20 37L11 39V36L17 32L16 23L2 28V23L16 14Q16 1 20 1Z"/>':'<circle cx="20" cy="20" r="10"/>'
 return '<svg viewBox="0 0 40 40" style="transform:rotate('+(a.track||0)+'deg)" stroke="white" stroke-width="1.9" fill="'+(airborne(a)?colors.air:colors.ground)+'">'+shape+'</svg>'
}
// Greedy: lowest priority number first; a label box sits to the right of its point.
S.placeLabels=(points,box)=>{
 const order=points.map((p,i)=>i).sort((a,b)=>points[a].priority-points[b].priority)
 const keep=points.map(()=>false),kept=[]
 for(const i of order){
  const p=points[i]
  if(kept.some(q=>Math.abs(q.x-p.x)<box.w&&Math.abs(q.y-p.y)<box.h))continue
  keep[i]=true;kept.push(p)
 }
 return keep
}
S.savedCenter=()=>{
 try{
  const c=JSON.parse(localStorage.getItem('tailbookCenter'))
  if(Array.isArray(c?.point)&&c.point.length===2&&c.point.every(Number.isFinite))return {point:c.point,name:String(c.name||'')}
 }catch{}
 return null
}
S.saveCenter=(point,name)=>{try{localStorage.setItem('tailbookCenter',JSON.stringify({point,name}))}catch{}}
// Is a callsign route believable for where the aircraft is and where it's pointing? Route databases can be stale.
// Pointing away alone isn't enough (departures turn away, approaches fly downwind, holds loop),
// so a route is rejected on heading only when the aircraft is clear of its origin, not climbing,
// and its track history shows it has actually moved well away from the listed destination.
S.routePlausible=(sig,from,to,trail=[])=>{
 const ok=p=>p&&Number.isFinite(p.latitude)&&Number.isFinite(p.longitude)
 if(!sig||!Number.isFinite(sig.lat)||!Number.isFinite(sig.lon)||!ok(to))return true
 const left=km(sig.lat,sig.lon,to.latitude,to.longitude)
 if(ok(from)&&km(sig.lat,sig.lon,from.latitude,from.longitude)+left>km(from.latitude,from.longitude,to.latitude,to.longitude)*1.35+250)return false
 if(!Number.isFinite(sig.alt)||!Number.isFinite(sig.track)||left<=25)return true
 if(Number.isFinite(sig.rate)&&sig.rate>300)return true
 if(ok(from)&&km(sig.lat,sig.lon,from.latitude,from.longitude)<150)return true
 const r=Math.PI/180,y=Math.sin((to.longitude-sig.lon)*r)*Math.cos(to.latitude*r),x=Math.cos(sig.lat*r)*Math.sin(to.latitude*r)-Math.sin(sig.lat*r)*Math.cos(to.latitude*r)*Math.cos((to.longitude-sig.lon)*r)
 const bearing=(Math.atan2(y,x)/r+360)%360,diff=Math.abs(((bearing-sig.track)%360+540)%360-180)
 if(diff<=90)return true
 const last=trail?.at?.(-1)
 if(!last)return true
 const before=[...trail].reverse().find(p=>last[0]-p[0]>=4*60000&&last[0]-p[0]<=12*60000)
 return !(before&&left-km(before[1],before[2],to.latitude,to.longitude)>15)
}
})()
