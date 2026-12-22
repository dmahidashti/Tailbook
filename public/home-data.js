// Pure logic for the Home view. Loaded as a classic script in the browser and under node:vm in tests.
;(()=>{
const H=globalThis.TailbookHome=globalThis.TailbookHome||{}
const fallback=local=>new Date(local).getTime()
// Wall-clock time in `tz` for an instant, read back as if it were UTC.
function wall(ms,tz){
 const parts={}
 for(const p of new Intl.DateTimeFormat('en-US',{timeZone:tz,hourCycle:'h23',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit'}).formatToParts(ms))parts[p.type]=p.value
 return Date.UTC(+parts.year,parts.month-1,+parts.day,+parts.hour,+parts.minute,+parts.second)
}
// "YYYY-MM-DDTHH:mm" in an airport's zone -> epoch ms. Unknown zones fall back to device-local parsing.
H.localToEpoch=(local,tz)=>{
 if(!local)return NaN
 if(!tz)return fallback(local)
 try{
  const target=Date.parse(local+'Z')
  let guess=target
  for(let i=0;i<2;i++)guess+=target-wall(guess,tz)
  return guess
 }catch{return fallback(local)}
}
H.arrivalMs=(f,tzOf)=>H.localToEpoch(f.arrival||f.due,tzOf(f.dest))
H.departureMs=(f,tzOf)=>H.localToEpoch(f.departure||f.scheduled,tzOf(f.origin))
const WINDOW=48*3600e3
// Last (arrived within 48 h), in the air (departed, not arrived) and next (earliest future departure).
H.pickFlights=(flights,now,tzOf)=>{
 const r={last:null,lastArrived:null,inAir:null,next:null,nextDeparts:null}
 let inAirDep=-Infinity
 for(const f of flights||[]){
  if(f.cancelled)continue
  const dep=H.departureMs(f,tzOf),arr=H.arrivalMs(f,tzOf)
  if(!Number.isFinite(dep)||!Number.isFinite(arr))continue
  if(arr<=now){if(r.lastArrived===null||arr>r.lastArrived){r.last=f;r.lastArrived=arr}}
  else if(dep<=now){if(dep>inAirDep){r.inAir=f;inAirDep=dep}}
  else if(dep>now&&(r.nextDeparts===null||dep<r.nextDeparts)){r.next=f;r.nextDeparts=dep}
 }
 if(r.last&&now-r.lastArrived>WINDOW){r.last=null;r.lastArrived=null}
 return r
}
H.modelFamily=m=>{const s=String(m||'').trim(),x=/^(Boeing \d{3}|Airbus A\d{3})/.exec(s);return x?x[1]:s}
const ordinal=n=>{const t=n%100,e=n%10;return n+(t>10&&t<14?'th':e===1?'st':e===2?'nd':e===3?'rd':'th')}
const milestone=n=>[10,25,50,100].includes(n)
const comparisons=[[60,'about a marathon and a half, without the blisters'],[300,'roughly the length of Lake Michigan'],[800,'about two Grand Canyons end to end'],[1500,'about the length of the Mississippi from St. Louis to the Gulf'],[3000,'roughly New York to Los Angeles, give or take'],[6000,'about a quarter of the way around the Earth'],[Infinity,'a serious chunk of the planet']]
// Up to two playful facts about the last flight, from flown records only. Deterministic for a given input.
H.funStats=(last,flights,now,ctx)=>{
 const flown=(flights||[]).filter(f=>!f.cancelled&&H.arrivalMs(f,ctx.tzOf)<=now)
 const lastArr=H.arrivalMs(last,ctx.tzOf)
 const pair=f=>[f.origin,f.dest].sort().join('-'),fam=H.modelFamily(last.model)
 const c=[]
 const add=(kind,score,big,text)=>c.push({kind,score,order:c.length,big,text})
 if(last.verified&&last.tail){
  const n=flown.filter(f=>f.verified&&f.tail===last.tail).length
  if(n>=2)add('tail',milestone(n)?3:2,ordinal(n),'time aboard '+last.tail+'. You two keep running into each other.')
 }
 const route=flown.filter(f=>pair(f)===pair(last)).length
 if(route>=2)add('route',milestone(route)?3:1,ordinal(route),'time flying '+last.origin+'–'+last.dest+', either direction.')
 if(fam){
  const n=flown.filter(f=>H.modelFamily(f.model)===fam).length
  if(n>=1)add('type',milestone(n)?3:1,ordinal(n),'flight on a '+fam+(n===1?'. A new one for the logbook!':'.'))
 }
 if(!flown.some(f=>f!==last&&H.arrivalMs(f,ctx.tzOf)<lastArr&&(f.origin===last.dest||f.dest===last.dest)))add('firstAirport',3,'1st','visit to '+last.dest+'. Welcome!')
 if(last.verified&&Number.isFinite(ctx.buildYear)){
  const age=ctx.year-ctx.buildYear
  if(age>=0&&age<120)add('age',age>=30||age<=2?2:1,age+' yr','old, built in '+ctx.buildYear+(age>=30?'. A true classic.':age<=2?'. Practically new-plane smell.':'.'))
 }
 const mi=ctx.miles(last.origin,last.dest)
 if(Number.isFinite(mi)&&mi>0)add('distance',.5,Math.round(mi).toLocaleString('en-US'),'miles, '+comparisons.find(([max])=>mi<=max)[1]+'.')
 return c.sort((a,b)=>b.score-a.score||a.order-b.order).slice(0,2).map(({kind,big,text})=>({kind,big,text}))
}
H.airlineName=(code,table)=>{const c=String(code||'').trim().toUpperCase();return c?(table?.[c]||c):''}
H.airlineFromCallsign=(call,table)=>{const m=/^([A-Z]{3})\d/.exec(String(call||'').trim().toUpperCase());return m&&table?.[m[1]]?{code:m[1],name:table[m[1]]}:null}
// Per-airline totals: flown (not cancelled, arrived) and booked (future, not cancelled).
H.airlineStats=(flights,now,ctx)=>{
 const by=new Map()
 for(const f of flights||[]){
  if(f.cancelled)continue
  const code=String(f.airline||'').trim().toUpperCase()
  const dep=H.departureMs(f,ctx.tzOf),arr=H.arrivalMs(f,ctx.tzOf)
  if(!by.has(code))by.set(code,{code,name:code?H.airlineName(code,ctx.table):'Unknown airline',flown:0,booked:0,miles:0,first:null,latest:null,topRoute:null,longest:null,routes:new Map()})
  const r=by.get(code)
  if(Number.isFinite(arr)&&arr<=now){
   r.flown++
   const mi=ctx.miles(f.origin,f.dest),route=[f.origin,f.dest].sort().join('–')
   if(Number.isFinite(mi)){r.miles+=mi;if(!r.longest||mi>r.longest.miles)r.longest={miles:mi,route:f.origin+'–'+f.dest}}
   if(!r.first||f.day<r.first)r.first=f.day
   if(!r.latest||f.day>r.latest)r.latest=f.day
   const x=r.routes.get(route)||{n:0,last:''};x.n++;if(f.day>x.last)x.last=f.day;r.routes.set(route,x)
  }else if(Number.isFinite(dep)&&dep>now)r.booked++
 }
 const rows=[...by.values()].map(({routes,...r})=>{
  let best=null
  for(const [route,x] of routes)if(!best||x.n>best.n||(x.n===best.n&&x.last>best.last))best={route,...x}
  return {...r,miles:Math.round(r.miles),topRoute:best?.route??null}
 })
 return rows.sort((a,b)=>b.flown-a.flown||b.booked-a.booked||a.name.localeCompare(b.name))
}
// Up to three playful lines about airlines.
H.airlineFunLines=rows=>{
 const lines=[],flown=rows.filter(r=>r.flown>0),fmt=n=>Math.round(n).toLocaleString('en-US')
 if(flown[0]?.flown>=2)lines.push({big:String(flown[0].flown),text:'flights on '+flown[0].name+'. Your most loyal pairing.'})
 const far=flown.filter(r=>r.longest).sort((a,b)=>b.longest.miles-a.longest.miles)[0]
 if(far)lines.push({big:fmt(far.longest.miles),text:'miles in one go on '+far.name+' ('+far.longest.route+'), your longest single flight.'})
 const booked=[...rows].filter(r=>r.booked>0).sort((a,b)=>b.booked-a.booked)[0]
 if(booked)lines.push({big:String(booked.booked),text:(booked.booked===1?'flight':'flights')+' booked on '+booked.name+'. Next up!'})
 if(flown.length>=2){const newest=[...flown].sort((a,b)=>b.first.localeCompare(a.first))[0];lines.push({big:'New',text:newest.name+' joined your logbook on '+newest.first+'.'})}
 return lines.slice(0,3)
}
})()
