let airports
const km=(a,b,c,d)=>{const r=Math.PI/180;return 12742*Math.asin(Math.min(1,Math.sqrt(Math.sin((a-c)*r/2)**2+Math.cos(a*r)*Math.cos(c*r)*Math.sin((b-d)*r/2)**2)))}
async function place(a,b){
 try{
 airports ||=fetch('/ports.json').then(r=>r.json())
 let best=Infinity,near
 for(let x of await airports){let n=km(a,b,x[0],x[1]);if(n<best){best=n;near=x}}
 return best<4?'Near '+near[3]+' ('+near[2]+')':Math.round(best)+' km from '+near[3]+', '+near[4]+' ('+near[2]+')'
 }catch{airports=null;return 'View coordinates'}
}
// One line from the airline schedule (AeroDataBox): times are the airports' local times.
function scheduleNote(s,current){
 if(!s||!s.from||!s.to)return ''
 const hm=t=>{const m=/[ T](\d\d):(\d\d)/.exec(t||'');if(!m)return '';const h=+m[1];return (h%12||12)+':'+m[2]+(h<12?' AM':' PM')}
 const code=p=>p.iata_code||p.icao_code||'?'
 const dep=s.departs||{},arr=s.arrives||{}
 const status={EnRoute:'En route',Departed:'Departed',Approaching:'Approaching',Arrived:'Arrived',Delayed:'Delayed',Diverted:'Diverted',Expected:'Scheduled',CheckIn:'Check-in',Boarding:'Boarding',GateClosed:'Gate closed'}[s.status]||''
 const leg=(s.number||'Flight')+' '+code(s.from)+' → '+code(s.to)
 const times=s.phase==='last'?(hm(arr.actual||arr.revised||arr.scheduled)?'landed '+hm(arr.actual||arr.revised||arr.scheduled):'')
  :s.phase==='next'?(hm(dep.revised||dep.scheduled)?'departs '+hm(dep.revised||dep.scheduled):'')
  :[hm(dep.actual||dep.revised||dep.scheduled)&&'left '+hm(dep.actual||dep.revised||dep.scheduled),hm(arr.revised||arr.scheduled)&&'due '+hm(arr.revised||arr.scheduled)].filter(Boolean).join(', ')
 const head=current?'Airline schedule':s.phase==='last'?'Last scheduled flight':s.phase==='next'?'Next scheduled flight':'Airline schedule'
 return '<p class="schedule"><b>'+esc(head)+':</b> '+esc([leg,status,times&&times+' (airport times)'].filter(Boolean).join(' · '))+'</p>'
}
function trackPlane(reg,hex='',type=''){
 const box=$('#live')
 let timer,last
 const draw=aircraftMap()
 const positioned=a=>Number.isFinite(a?.lat)&&Number.isFinite(a?.lon)&&Math.abs(a.lat)<=90&&Math.abs(a.lon)<=180
 const key='last:'+reg
 async function refresh(){
 clearTimeout(timer)
 if(!box.isConnected)return
 if(document.hidden||document.getElementById("lookupView")?.hidden){timer=setTimeout(refresh,15000);return}
 if(box.querySelector('.livehead button')){let b=box.querySelector('.livehead button');b.disabled=true;b.textContent='Updating…'}else box.innerHTML='<article>Checking flight data for '+esc(reg)+'…</article>'
 let d={},old=false,checked=Date.now()
 try{
 let r=await fetch('/api/flight?reg='+encodeURIComponent(reg),{signal:AbortSignal.timeout(18500),cache:'no-store'})
 if(r.ok)d=await r.json()
 }catch{}
 if(!box.isConnected)return
 const nearby=window.nearbyFix
 if(!positioned(d.signal)&&nearby?.reg===reg&&Math.abs(Date.now()-nearby.time)<120000&&(!hex||hex.toLowerCase()===nearby.signal.hex.toLowerCase())){
  d={...d,...nearby,available:true,route:d.call===nearby.call?d.route:null,operator:d.call===nearby.call?d.operator:null}
 }
 const feedUp=!!d.available
 const warning=!d.available?'Flight feed unavailable. ':!d.signal?'No current signal for this registration.':''
 try{
 if(positioned(d.signal)&&d.time){
   if(!last){try{last=JSON.parse(localStorage.getItem(key))}catch{}}
   d.trail=flightPoints(d,last)
   last=d;localStorage.setItem(key,JSON.stringify(d))}
 else if(!d.signal&&localStorage.getItem(key)){d={...JSON.parse(localStorage.getItem(key)),plane:d.plane||JSON.parse(localStorage.getItem(key)).plane};old=true}
 }catch{}
 if(!last){try{last=JSON.parse(localStorage.getItem(key))}catch{}}
 if(!d.signal&&last){d=last;old=true}
 const a=d.signal||{},p=d.plane||{},route=d.route||{},from=route.from,to=route.to
 const fix=positioned(a)?d:last
 const pos=fix?.signal||{}
 const when=d.time-(a.seen||0)*1000,positionTime=fix?.time-1000*(pos.age??pos.seen??0)
 const fresh=!old&&!!d.signal&&Math.abs(Date.now()-when)<120000
 const mismatch=(hex&&a.hex&&hex.toUpperCase()!==a.hex.toUpperCase())||(type&&a.type&&type!==a.type)
 const hasPos=positioned(pos)
 const livePos=fix===d&&fresh&&hasPos&&Math.abs(Date.now()-positionTime)<120000
 const stamp=t=>t?new Date(t).toLocaleString('en-US',{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit',second:'2-digit',timeZoneName:'short'}):'Time unknown'
 const label=(l,v)=>'<div><small>'+esc(l)+'</small><b>'+esc(v||'Unavailable')+'</b></div>'
 const num=(x,u)=>Number.isFinite(x)?Math.round(x).toLocaleString()+u:'—'
 const location=hasPos?await place(pos.lat,pos.lon):''
 const port=x=>x?((x.municipality||x.name||'')+' ('+(x.iata_code||x.icao_code)+')'):''
 let number=route.number
 let fl=[number,d.call].filter((x,i,l)=>x&&l.indexOf(x)===i).join(' · ')
 let phase=a.alt==='ground'?'On ground':Number.isFinite(a.alt)?(a.rate>300?'Climbing':a.rate< -300?'Descending':'Airborne'):'Signal received'
 let dest=port(to),dist=livePos&&to&&Number.isFinite(to.latitude)&&Number.isFinite(to.longitude)?km(a.lat,a.lon,to.latitude,to.longitude):null
 const sched=d.schedule,airlineRoute=d.routeSource==='aerodatabox'
 let unlikely=!!(!airlineRoute&&livePos&&to&&!TailbookSky.routePlausible(a,from,to,d.trail||[])),listed=to&&(to.iata_code||to.icao_code)
 if(unlikely){dest='Unknown';dist=null}
 const csAirline=!d.operator&&TailbookAirlines.fromCallsign(d.call)?.name
 const operator=d.operator||csAirline||p.company
 if(!box.isConnected)return
 box.innerHTML='<article><div class="row livehead"><h2>'+icon('plane')+'Flight details</h2><button>Refresh</button></div>'+
 '<div class="row status"><strong class="'+(fresh?'fresh':'')+'">'+(fresh?phase:d.signal?'Last seen':'No live data')+'</strong> '+esc(warning)+' '+(d.signal?esc((old?'Saved position from ':'')+stamp(when)):'')+'</div>'+
 '<p class=checked>Checked '+esc(new Date(checked).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit',second:'2-digit'}))+(fresh?'':' · '+(feedUp?'aircraft not currently broadcasting':'live feeds did not respond'))+'</p>'+
 (mismatch?'<p>Reported type or transponder differs from the archive. This flight may belong to a different aircraft.</p>':'')+
 (!hex||mismatch?'<p>'+esc([p.make,p.type||a.type,a.hex||p.hex].filter(Boolean).join(' · '))+'</p>':'')+
 '<div class="flightfields">'+label(d.operator?(fresh?'Current operator':'Last flight operator'):csAirline?'Airline · from callsign':'Listed operator / owner',operator)+label('Flight / callsign',fl)+label(airlineRoute?'Origin · airline schedule':unlikely?'Origin · as listed':'Origin',port(from))+label(airlineRoute?'Destination · airline schedule':unlikely?'Destination · unconfirmed':fresh?'Next destination · inferred':'Last route destination',dest)+'</div>'+
 scheduleNote(sched,airlineRoute)+
 (hasPos?'<div class="maptarget"></div>':'<p>No position has been reported for this aircraft yet.</p>')+
 '<div class="flightfields lower"><div><small>'+(livePos?'Current location':'Last known location')+'</small><b>'+(hasPos?link('https://www.google.com/maps?q='+pos.lat+','+pos.lon,location):'Unavailable')+'</b>'+(hasPos?'<small>'+pos.lat.toFixed(3)+', '+pos.lon.toFixed(3)+' · '+esc(stamp(positionTime))+'</small>':'')+'</div>'+
 label('Altitude',a.alt==='ground'?'Ground':num(a.alt,' ft'))+label('Ground speed',num(a.speed,' kt'))+label('Track',num(a.track,'°'))+'</div>'+
 (unlikely?'<p>The route listing for '+esc(d.call||'this flight')+' says '+esc(listed)+', but the aircraft’s position, heading and recent track don’t fit it. The listing may be out of date, so origin and destination are unconfirmed.</p>':dist!=null&&livePos&&a.alt!=='ground'?'<p>'+num(dist,' km')+' straight-line distance to '+esc(to.iata_code||to.icao_code)+'.</p>':'')+
 '<p class=more>'+(['adsb.fi','opensky-network.org','avioadsb.org'].includes(d.source)?link('https://'+d.source+'/',d.source):link('https://adsb.lol/','adsb.lol'))+' · '+link('https://www.adsbdb.com/','ADSBdb')+(sched?' · '+link('https://aerodatabox.com/','AeroDataBox'):'')+(airlineRoute?' · Route from the airline schedule. ':' · Routes inferred from callsigns can change. ')+(d.scheduleState==='limited'?'AeroDataBox allowance reached for now. ':d.scheduleState==='error'?'AeroDataBox did not respond. ':'')+link('https://www.flightradar24.com/data/aircraft/'+encodeURIComponent(reg.toLowerCase()),'Check schedule')+'</p></article>'
 box.querySelector('.livehead button').onclick=refresh
 if(hasPos)draw(box.querySelector('.maptarget'),pos,reg,fix===d?[from,unlikely?null:to]:[],livePos,positionTime,stamp,fix.trail||[])
 timer=setTimeout(()=>{if(!box.isConnected)return;if(!document.hidden)refresh();else document.addEventListener('visibilitychange',refresh,{once:true})},90000)
 }
 refresh()
}
