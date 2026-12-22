;(()=>{
const panel=$('#area'),reg=$('#lookupView'),title=$('#nearTitle'),status=$('#nearStatus'),warning=$('#nearWarning'),list=$('#nearList'),radius=$('#radius'),scan=$('#scan'),locate=$('#locate')
let map,center,ring,dot,markers,placeName='',area,request=0,timer,locating=0,expire,selected,searchId=0
const miles=()=>Number(radius.value)
const fmt=ms=>new Date(ms).toLocaleTimeString([],{hour:'numeric',minute:'2-digit',second:'2-digit'})
const airborne=a=>Number.isFinite(a.alt)
const altitude=a=>a.alt==='ground'?'On ground':airborne(a)?Math.round(a.alt).toLocaleString()+' ft':'Altitude unknown'
const identifier=a=>a.call||a.reg||a.id.toUpperCase()
const wrapped=a=>[a.lat,nearLng(a.lon,center[1])]
function init(){
 map=L.map('skyMap',{scrollWheelZoom:false,zoomSnap:.25,minZoom:2,maxZoom:17,worldCopyJump:true}).setView([35,-25],2)
 map.attributionControl.setPrefix(false)
 const tiles=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:17,attribution:'© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors'}).addTo(map)
 markers=L.layerGroup().addTo(map)
 try{$('#skyMap').classList.toggle('retro',JSON.parse(localStorage.tailbook||'{}').homeMap!=='real')}catch{$('#skyMap').classList.add('retro')}
 map.on('click',e=>{const p=e.latlng.wrap();if(Math.abs(p.lat)<=85)setCenter([p.lat,p.lng],'Map point')})
 map.on('popupclose',()=>{selected=null})
 new ResizeObserver(()=>{if(!panel.hidden)map.invalidateSize()}).observe($('#skyMap'))
}
function stop(){request++;clearTimeout(timer);clearTimeout(expire);scan.disabled=!center;scan.textContent='Refresh'}
window.switchArea=on=>{
 if ($("#journal")&&!$("#journal").hidden){$("#journal").hidden=true;$("#logView").setAttribute("aria-pressed",false);reg.hidden=false}
 if(on===!panel.hidden)return
 panel.hidden=!on;reg.hidden=on
 $('#regView').setAttribute('aria-pressed',!on)
 $('#nearView').setAttribute('aria-pressed',on)
 if(on){
  if(!map)init()
  map.invalidateSize()
  const saved=TailbookSky.savedCenter()
  if(saved&&String(saved.point)!==String(center))setCenter(saved.point,saved.name)
  else if(center){if(area)render();load()}
 }else{stop();regional(false);locating++;searchId++;locate.disabled=false;locate.textContent='Use my location'}
 window.scrollTo(0,0)
}
$('#regView').onclick=()=>switchArea(false)
$('#nearView').onclick=()=>switchArea(true)
function regional(on){
 const div=$('#regional')
 div.hidden=!on
 $('#skyMap').hidden=on
 $('.nearFoot').hidden=on
 $('#flying').disabled=on
 if(on){
  const url='https://avioadsb.org/embed/map?lat='+center[0].toFixed(1)+'&lon='+center[1].toFixed(1)+'&zoom='+({5:11,15:9,30:8,60:7}[miles()])
  if(div.firstChild?.src!==url){
   const radar=document.createElement('iframe')
   radar.src=url;radar.title='AvioADSB regional traffic';radar.referrerPolicy='no-referrer'
   radar.style='display:block;width:100%;height:480px;border:0'
   const button=document.createElement('button')
   button.textContent='Choose a different map point'
   button.style='margin:8px auto'
   button.onclick=()=>{regional(false);frame();status.textContent='Tap the map to choose a center.'}
   div.replaceChildren(radar,button)
  }
 }else{
  div.replaceChildren()
  if(map)map.invalidateSize()
 }
}
function frame(){if(ring)map.fitBounds(ring.getBounds(),{padding:[14,14],animate:false})}
function setCenter(point,name){
 if(panel.hidden)return
 stop();searchId++;locating++;locate.disabled=false;locate.textContent='Use my location'
 regional(false);center=point;placeName=name;TailbookSky.saveCenter(point,name);area=null;selected=null;warning.textContent=''
 markers.clearLayers();list.replaceChildren()
 if(ring)ring.remove()
 if(dot)dot.remove()
 ring=L.circle(point,{radius:miles()*1609.344,weight:1.5,color:'#d9572b',fillOpacity:.045,dashArray:'6 6',interactive:false}).addTo(map)
 dot=L.marker(point,{icon:L.divIcon({className:'centerDot',iconSize:[17,17]}),title:name,zIndexOffset:-2000}).bindTooltip(esc(name)).addTo(map)
 $('#recenter').disabled=false
 frame();load()
}
locate.onclick=()=>{
 let id=++locating;searchId++
 function fail(){
  if(id!==locating)return
  locate.disabled=false;locate.textContent='Use my location'
  warning.textContent='Location unavailable. Allow location access in your browser, try Safari, or choose an airport or map point.'
 }
 if(!navigator.geolocation)return fail()
 locate.disabled=true;locate.textContent='Locating…';warning.textContent=''
 navigator.geolocation.getCurrentPosition(({coords:c})=>{
  if(id!==locating||panel.hidden)return
  setCenter([c.latitude,c.longitude],'Your location')
  if(c.accuracy>1000)warning.textContent='Approximate device location. Accuracy within about '+Math.ceil(c.accuracy/1609.344)+' mi.'
 },fail,{enableHighAccuracy:false,timeout:12000,maximumAge:30000})
}
$('#airportSearch').onsubmit=async e=>{
 e.preventDefault()
 const id=++searchId,code=$('#airportCode').value.trim().toUpperCase()
 try{
  const airports=await (await fetch('/ports.json')).json()
  if(id!==searchId||panel.hidden)return
  const a=airports.find(p=>p[2]===code)
  if(!a){warning.textContent='Enter a listed three-letter airport code, such as IAH, DTW or YYZ.';return}
  setCenter([a[0],a[1]],a[2]+' · '+a[3])
 }catch{warning.textContent='Airport list unavailable. Tap the map to choose a point.'}
}
radius.onchange=()=>{if(center)setCenter(center,placeName)}
$('#recenter').onclick=frame
$('#flying').onchange=()=>{if(area)render()}
scan.onclick=()=>load()
async function load(){
 if(!center||panel.hidden||document.hidden)return
 stop();const id=request
 scan.disabled=true;scan.textContent='Updating…'
 title.textContent=placeName+' · '+miles()+' mi'
 if(!area&&$('#regional').hidden)status.textContent='Checking nearby receivers…'
 try{
  const d=await TailbookSky.fetchArea(center,miles(),()=>id===request&&!panel.hidden)
  if(id!==request)return
  if(!d)throw Error()
  regional(false);area=d
 }catch{
  if(id!==request)return
  area=null;markers.clearLayers();list.replaceChildren()
  regional(true);status.innerHTML='Detailed feed unavailable. Regional radar by AvioADSB uses approximate bounds. '+link('https://www.flightradar24.com/'+center[0].toFixed(1)+','+center[1].toFixed(1)+'/'+(miles()<=15?10:8),'Open regional map on Flightradar24')
 }finally{
  if(id===request){
   scan.disabled=false;scan.textContent='Refresh'
   timer=setTimeout(load,90000)
   if(area)render()
  }
 }
}
function render(){
 clearTimeout(expire)
 const now=Date.now(),chosen=selected||window.nearbyFocus
 markers.clearLayers();list.replaceChildren()
 const items=TailbookSky.nearest(area,center,miles(),now,$('#flying').checked)
 const stale=now-area.time>120000
 status.innerHTML=(stale?'Positions expired. Refresh to retry.':items.length?items.length+' aircraft shown':'No recent positions match this view.')+' · '+link('https://'+area.source+'/',area.source)+' · '+esc(fmt(area.time))
 if(stale)return
 let next=area.time+120001
 for(const a of items){
  next=Math.min(next,a.seen+120001)
  const svg=TailbookSky.planeIcon(a,{air:'#e2a720',ground:'#6d7a72'})
  const label=identifier(a),desc=[TailbookAirlines.fromCallsign(a.call)?.name,a.call&&a.reg!==a.call?a.reg:'',a.type].filter(Boolean).join(' · ')
  const info=a.d.toFixed(1)+' mi · '+altitude(a)
  const marker=L.marker(wrapped(a),{icon:L.divIcon({className:'skyIcon',iconSize:[31,31],html:svg}),title:label,zIndexOffset:airborne(a)?500:0,bubblingMouseEvents:false}).addTo(markers)
  marker.bindTooltip(esc(label)+' · '+esc(altitude(a)),{direction:'top',offset:[0,-12]})
  const content=document.createElement('div');content.className='skyPopup'
  content.innerHTML='<b>'+esc(label)+'</b><br>'+(desc?esc(desc)+'<br>':'')+esc(info)+(Number.isFinite(a.speed)?' · '+Math.round(a.speed)+' kt':'')+'<br>Seen '+esc(fmt(a.seen))
  if(!a.reg&&/^[a-f0-9]{6}$/i.test(a.id)){
   const ask=document.createElement('button')
   ask.textContent='Find registration'
   ask.onclick=async()=>{
    ask.disabled=true;ask.textContent='Checking…'
    try{
     const res=await fetch('https://api.adsbdb.com/v0/aircraft/'+a.id)
     const aircraft=(await res.json()).response?.aircraft
     if(aircraft?.registration&&aircraft.mode_s?.toLowerCase()===a.id.toLowerCase()){lookup(aircraft.registration);return}
    }catch{}
    ask.textContent='Registration unavailable'
   }
   content.append(ask)
  }else if(a.reg){
   const b=document.createElement('button');b.textContent='View '+a.reg
   b.onclick=()=>{
    window.nearbyFix={reg:a.reg,source:area.source,time:a.seen,call:a.call,signal:{...a,hex:a.id,age:0,seen:0}}
    lookup(a.reg)
   }
   content.append(b)
  }else content.append(document.createElement('br'),'Registration unavailable')
  marker.bindPopup(content).on('popupopen',()=>{selected=a.id;marker.closeTooltip()})
  const row=document.createElement('button');row.className='nearItem'
  row.innerHTML='<strong>'+esc(label)+'</strong>'+esc(desc)+'<small>'+esc(info)+' · '+esc(fmt(a.seen))+'</small>'
  row.onclick=()=>{map.setView(wrapped(a),Math.max(map.getZoom(),12),{animate:false});marker.openPopup();$('#skyMap').scrollIntoView({block:'center'})}
  list.append(row)
  if(chosen===a.id){marker.openPopup();window.nearbyFocus=null}
 }
 expire=setTimeout(()=>{if(area&&!panel.hidden)render()},Math.max(100,next-now))
}
document.addEventListener('visibilitychange',()=>{
 if(panel.hidden||!center)return
 if(document.hidden)stop()
 else{if(area)render();load()}
})
})()
