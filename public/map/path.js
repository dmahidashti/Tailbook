const nearLng=(lon,ref)=>lon+360*Math.round((ref-lon)/360)
// Spherical interpolation keeps transoceanic routes continuous at the date line.
function arc(start,end){
 const rad=Math.PI/180
 function vector([lat,lon]){
  const c=Math.cos(lat*rad)
  return [c*Math.cos(lon*rad),c*Math.sin(lon*rad),Math.sin(lat*rad)]
 }
 const a=vector(start),b=vector(end)
 const angle=Math.acos(Math.max(-1,Math.min(1,a.reduce((s,v,i)=>s+v*b[i],0))))
 if(angle<1e-7||angle>Math.PI-1e-7)return []
 let lon=start[1],out=[]
 for(let i=0;i<=128;i++){
  const f=i/128
  const [x,y,z]=a.map((v,j)=>v*Math.sin((1-f)*angle)+b[j]*Math.sin(f*angle))
  lon=nearLng(Math.atan2(y,x)/rad,lon)
  out.push([Math.atan2(z,Math.hypot(x,y))/rad,lon])
 }
 return out
}
function flightPoints(fix,previous){
 const clock=f=>f.time-(f.signal.age??f.signal.seen??0)*1000
 const t=clock(fix),s=fix.signal
 const same=previous?.signal&&s.hex&&s.hex===previous.signal.hex&&fix.call===previous.call&&t-clock(previous)<20*60000&&t>=clock(previous)
 const rows=[...(same?previous.trail||[]:[]),...(fix.trail||[]),[t,s.lat,s.lon]]
 const sorted=rows.filter(([ts,y,x])=>Number.isFinite(ts)&&ts<=t&&t-ts<=20*3600000&&Number.isFinite(y)&&Math.abs(y)<=90&&Number.isFinite(x)&&Math.abs(x)<=180).sort((a,b)=>a[0]-b[0])
 const points=[]
 for(const p of sorted){
  const last=points.at(-1)
  if(last&&p[0]-last[0]<3000)points.pop()
  points.push(p)
 }
 return points.slice(-7600)
}
function segments(rows,lon){
 const out=[]
 let last,chunk=[]
 for(let i=rows.length-1;i>=0;i--){
  const [t,y,x]=rows[i],dt=last?last[0]-t:0
  if(last&&(dt>600000||km(y,x,last[1],last[2])>2+dt*.00042)){
    if(chunk.length>1)out.push(chunk)
    chunk=[]
  }
  lon=nearLng(x,lon)
  chunk.push([y,lon])
  last=rows[i]
 }
 if(chunk.length>1)out.push(chunk)
 return out
}
