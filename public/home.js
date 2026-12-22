// Home view: what's overhead now, plus the last, in-the-air and next flights from the log.
;(()=>{
const home=document.createElement('section')
home.id='home';home.hidden=true
$('#lookupView').before(home)
home.innerHTML=`<p class="hello" id="homeHello"></p>
<div class="grid">
 <div class="card overhead"><h2><span>Overhead now · 15 mi</span><span class="tools"><em id="homeCount"></em><button class="toNear" id="homeRefresh">Refresh</button><span class="toggle" role="group" aria-label="Map style"><button data-style="retro">Retro</button><button data-style="real">Real</button></span><button class="toNear" id="homeToNear">Open in Nearby</button></span></h2>
  <div class="askWhere" id="homeAsk" hidden><p>Where are you? Enter an airport to see the planes overhead.</p><form class="where" id="homeWhere"><input id="homeCode" aria-label="Airport code" placeholder="Airport, e.g. IAH" maxlength="3" autocapitalize="characters" autocomplete="off" required><button>Go</button></form><p class="note" id="homeAskMsg" role="alert"></p></div>
  <div class="scope" id="homeScope"><div id="homeMap" role="region" aria-label="Aircraft near you"></div></div>
  <ul class="board" id="homeBoard"></ul>
  <div class="foot"><span id="homeWhereName"></span><span id="homeUpdated" role="status"></span></div>
 </div>
 <div class="side" id="homeSide"></div>
</div>`
const RADIUS=15,POLL=60000
let map,markers,ring,dot,center=null,area=null,timer,request=0,lastItems=[],selected=null,byId=new Map()
const fmtTime=ms=>new Date(ms).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})
const altText=a=>a.alt==='ground'?'On ground':Number.isFinite(a.alt)?Math.round(a.alt).toLocaleString()+' ft':'Alt unknown'
const ident=a=>a.call||a.reg||a.id.toUpperCase()
const visible=()=>!home.hidden&&!document.hidden

function getState(){try{return JSON.parse(localStorage.tailbook||'{}')}catch{return {}}}
function setState(patch){try{localStorage.tailbook=JSON.stringify({...getState(),...patch})}catch{}}
function mapStyle(){return getState().homeMap==='real'?'real':'retro'}
function applyStyle(){
 const s=mapStyle()
 $('#homeMap').classList.toggle('retro',s==='retro')
 document.querySelector('#skyMap')?.classList.toggle('retro',s==='retro')
 home.querySelectorAll('.toggle button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.style===s))
}
home.querySelectorAll('.toggle button').forEach(b=>b.addEventListener('click',()=>{setState({homeMap:b.dataset.style});applyStyle()}))

function greet(){
 const d=new Date(),h=d.getHours()
 $('#homeHello').textContent=d.toLocaleDateString('en-US',{weekday:'long'})+' · '+d.getDate()+' '+d.toLocaleDateString('en-US',{month:'long'})+' · Good '+(h<12?'morning':h<18?'afternoon':'evening')
}

function initMap(){
 map=L.map('homeMap',{scrollWheelZoom:false,zoomSnap:.25,minZoom:3,maxZoom:15,worldCopyJump:true,attributionControl:true}).setView([35,-25],3)
 map.attributionControl.setPrefix(false)
 L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:17,attribution:'© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors'}).addTo(map)
 markers=L.layerGroup().addTo(map)
 map.on('zoomend moveend',()=>{if(area)draw()})
 new ResizeObserver(()=>{if(!home.hidden)map.invalidateSize()}).observe($('#homeMap'))
 applyStyle()
}
function useCenter(point,name){
 center=point;area=null;lastItems=[]
 TailbookSky.saveCenter(point,name)
 $('#homeAsk').hidden=true;$('#homeScope').hidden=false
 $('#homeWhereName').textContent=name
 if(!map)initMap()
 map.invalidateSize()
 if(ring)ring.remove()
 if(dot)dot.remove()
 ring=L.circle(point,{radius:RADIUS*1609.344,weight:1.5,color:'#d9572b',fillOpacity:.04,dashArray:'6 6',interactive:false}).addTo(map)
 dot=L.marker(point,{icon:L.divIcon({className:'centerDot',iconSize:[14,14]}),interactive:false,zIndexOffset:-2000}).addTo(map)
 map.fitBounds(ring.getBounds(),{padding:[10,10],animate:false})
 board([],'Checking the sky…')
 load()
}
function askWhere(msg=''){
 $('#homeScope').hidden=true;$('#homeAsk').hidden=false
 $('#homeAskMsg').textContent=msg
 board([],'Choose a center to see aircraft.')
}
$('#homeWhere').addEventListener('submit',async e=>{
 e.preventDefault()
 const code=$('#homeCode').value.trim().toUpperCase()
 try{
  const a=(await (await fetch('/ports.json')).json()).find(p=>p[2]===code)
  if(!a){$('#homeAskMsg').textContent='Enter a listed three-letter airport code, such as IAH, DTW or YYZ.';return}
  useCenter([a[0],a[1]],a[2]+' · '+a[3])
 }catch{$('#homeAskMsg').textContent='Airport list unavailable.'}
})
function locate(){
 if(!navigator.geolocation)return askWhere()
 navigator.geolocation.getCurrentPosition(({coords:c})=>{if(!center)useCenter([c.latitude,c.longitude],'Your location')},()=>{if(!center)askWhere()},{enableHighAccuracy:false,timeout:12000,maximumAge:300000})
}
function startOverhead(){
 if(center){map.invalidateSize();if(area)draw();load();return}
 const saved=TailbookSky.savedCenter()
 if(saved)useCenter(saved.point,saved.name)
 else locate()
}

async function load(){
 clearTimeout(timer)
 if(!center||!visible())return
 const id=++request,btn=$('#homeRefresh')
 btn.disabled=true;btn.textContent='Updating…'
 const d=await TailbookSky.fetchArea(center,RADIUS,()=>id===request&&visible())
 if(id!==request)return
 btn.disabled=false;btn.textContent='Refresh'
 if(d){area=d;draw()}
 else{
  $('#homeUpdated').textContent='No live data right now'+(area?' · last update '+fmtTime(area.time):'')
  if(!area)board([],'No live data right now.')
 }
 if(visible()){timer=setTimeout(load,POLL);refreshCards()}
}
function draw(){
 if(Date.now()-area.time>120000){$('#homeUpdated').textContent='No live data right now · last update '+fmtTime(area.time);board(lastItems.slice(0,5),'');return}
 const items=TailbookSky.nearest(area,center,RADIUS,Date.now())
 lastItems=items
 redrawing=true;map.closePopup();markers.clearLayers();byId.clear();redrawing=false
 const pts=items.map((a,i)=>{const p=map.latLngToContainerPoint([a.lat,nearLng(a.lon,center[1])]);return {x:p.x+14,y:p.y-7,priority:i}})
 const keep=TailbookSky.placeLabels(pts,{w:112,h:16})
 items.forEach((a,i)=>{
  const ll=[a.lat,nearLng(a.lon,center[1])]
  const m=L.marker(ll,{icon:L.divIcon({className:'skyIcon',iconSize:[26,26],html:TailbookSky.planeIcon(a,{air:'#f2c14e',ground:'#8a948c'})}),title:ident(a),bubblingMouseEvents:false,zIndexOffset:i===0?500:0}).addTo(markers)
  m.bindPopup(()=>popup(a),{className:'homePopup',autoPan:a.id!==selected})
  m.on('popupopen',()=>{selected=a.id}).on('popupclose',()=>{if(selected===a.id&&!redrawing)selected=null})
  byId.set(a.id,m)
  if(keep[i])L.marker(ll,{icon:L.divIcon({className:'homeLabel',iconSize:null,iconAnchor:[-14,8],html:esc(ident(a)+(a.type?' · '+a.type:''))}),interactive:false,keyboard:false}).addTo(markers)
 })
 if(selected&&byId.has(selected)){redrawing=true;byId.get(selected).openPopup();redrawing=false}
 else selected=null
 $('#homeCount').textContent=items.length===1?'● 1 aircraft':'● '+items.length+' aircraft'
 $('#homeUpdated').textContent='Updated '+fmtTime(area.time)+' · '+area.source
 board(items.slice(0,5),items.length?'':'Quiet skies. No aircraft within 15 miles right now.')
}
function board(items,msg){
 const ul=$('#homeBoard');ul.replaceChildren()
 for(const a of items){
  const li=document.createElement('li'),b=document.createElement('button')
  b.innerHTML='<span>'+esc(ident(a))+'</span><span>'+esc(a.type||'—')+'</span><span>'+esc(altText(a))+'</span><span>'+a.d.toFixed(1)+' mi</span>'
  b.title='Show on the map'
  b.addEventListener('click',()=>{
   selected=a.id
   map.setView([a.lat,nearLng(a.lon,center[1])],Math.max(map.getZoom(),11),{animate:false})
   byId.get(a.id)?.openPopup()
   $('#homeMap').scrollIntoView({block:'center'})
  })
  li.append(b);ul.append(li)
 }
 if(msg){const li=document.createElement('li');li.className='msg';li.textContent=msg;ul.append(li)}
}
$('#homeToNear').addEventListener('click',()=>switchArea(true))
$('#homeRefresh').addEventListener('click',()=>{if(!$('#homeRefresh').disabled)load()})
let redrawing=false
function popup(a){
 const box=document.createElement('div'),line=t=>{const d=document.createElement('div');d.textContent=t;return d}
 const head=document.createElement('b');head.textContent=ident(a);box.append(head)
 const airline=TailbookAirlines.fromCallsign(a.call)?.name
 if(airline)box.append(line(airline))
 const sub=[a.reg&&a.reg!==ident(a)?a.reg:'',a.type].filter(Boolean).join(' · ');if(sub)box.append(line(sub))
 box.append(line([altText(a),Number.isFinite(a.speed)?Math.round(a.speed)+' kt':'',Number.isFinite(a.d)?a.d.toFixed(1)+' mi away':''].filter(Boolean).join(' · ')))
 box.append(line('Seen '+fmtTime(a.seen)))
 if(a.reg){const go=document.createElement('button');go.textContent='View aircraft';go.addEventListener('click',()=>lookup(a.reg));box.append(go)}
 return box
}

// Flight cards: last (within 48 h), in the air, next.
let tzMap,portMap,yearCache=new Map(),cardSeq=0
const tzOf=c=>tzMap?.[c]
const miles=(a,b)=>{const p=portMap?.get(a),q=portMap?.get(b);if(!p||!q)return null;const r=Math.PI/180;return 7917.5*Math.asin(Math.min(1,Math.sqrt(Math.sin((p[0]-q[0])*r/2)**2+Math.cos(p[0]*r)*Math.cos(q[0]*r)*Math.sin((p[1]-q[1])*r/2)**2)))}
const json=u=>fetch(u,{cache:'no-store'}).then(r=>{if(!r.ok)throw Error(u);return r.json()})
// Airport-local "YYYY-MM-DDTHH:mm" shown as written, e.g. "Fri 18 Dec, 8:35 PM".
const localText=s=>{if(!s)return '';const d=new Date(s+'Z');return d.toLocaleDateString('en-US',{weekday:'short',timeZone:'UTC'})+' '+d.getUTCDate()+' '+d.toLocaleDateString('en-US',{month:'short',timeZone:'UTC'})+', '+d.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit',timeZone:'UTC'})}
const ago=ms=>{const m=Math.max(0,Math.round(ms/60000));return m<60?m+(m===1?' minute':' minutes'):Math.round(m/60)+(Math.round(m/60)===1?' hour':' hours')}
const until=ms=>{const m=Math.max(0,Math.round(ms/60000));if(m<60)return m+' min';const h=Math.round(m/60);return h<36?h+(h===1?' hour':' hours'):Math.round(h/24)+' days'}
const span=ms=>{const m=Math.max(0,Math.round(ms/60000)),h=Math.floor(m/60);return (h?h+' h ':'')+(m%60)+' min'}
function flap(f){
 const word=w=>[...String(w||'???')].map(c=>'<i>'+esc(c)+'</i>').join('')
 return '<div class="flap" aria-label="'+esc((f.origin||'')+' to '+(f.dest||''))+'">'+word(f.origin)+'<b aria-hidden="true">→</b>'+word(f.dest)+'</div>'
}
const label=f=>[TailbookAirlines.name(f.airline),f.flight,f.model].filter(Boolean).map(esc).join(' · ')
function card(title,badge,body){return '<div class="card"><h2><span>'+esc(title)+'</span>'+(badge?'<em>'+esc(badge)+'</em>':'')+'</h2><div class="body">'+body+'</div></div>'}
async function buildYear(tail){
 const n=norm(tail)
 if(!yearCache.has(n))yearCache.set(n,registryRows(n).then(rows=>{const r=(rows||[]).find(x=>x[0]!=='D');const y=+(r?.[5]);return y>=1900?y:null}).catch(()=>null))
 return yearCache.get(n)
}
async function refreshCards(){
 const id=++cardSeq,side=$('#homeSide')
 let log
 try{
  ;[log,tzMap]=await Promise.all([json('/api/log'),tzMap?tzMap:json('/airport-tz.json').catch(()=>({}))])
  if(!portMap)portMap=new Map((await json('/ports.json').catch(()=>[])).map(p=>[p[2],p]))
 }catch{
  if(id===cardSeq)side.innerHTML=card('Next flight','','<p class="empty">No upcoming flight is being tracked.</p><p class="note">Couldn’t read your flight log.</p>')
  return
 }
 await TailbookAirlines.ready
 if(id!==cardSeq)return
 const now=Date.now(),flights=log.flights||[]
 const pick=TailbookHome.pickFlights(flights,now,tzOf)
 let html=''
 if(pick.last){
  const f=pick.last
  const year=f.verified&&f.tail?await buildYear(f.tail):null
  const stats=TailbookHome.funStats(f,flights,now,{tzOf,miles,buildYear:year,year:new Date(now).getFullYear()})
  const tail=f.tail?esc(f.tail)+(f.verified?' · Verified tail':' · Review'):'tail unknown'
  const landed=(f.arrival||f.observed?'Landed ':'Arrived ')+ago(now-pick.lastArrived)+' ago'+(f.arrival||f.observed?'':' (scheduled)')
  html+=card('Last flight',landed,flap(f)+'<p class="meta">'+label(f)+' · '+tail+'<br>'+esc(localText(f.departure||f.scheduled))+'</p>'+stats.map(s=>'<div class="stat"><b>'+esc(s.big)+'</b><span>'+esc(s.text)+'</span></div>').join(''))
 }
 if(pick.inAir){
  const f=pick.inAir,dep=TailbookHome.departureMs(f,tzOf),arr=TailbookHome.arrivalMs(f,tzOf)
  const pct=Math.min(100,Math.max(0,100*(now-dep)/(arr-dep)))
  html+=card('In the air','Lands in '+span(arr-now),flap(f)+'<p class="meta">'+label(f)+(f.tail?(f.verified?' · '+esc(f.tail):'<br>Expected aircraft · '+esc(f.tail)):'')+'</p><div class="progress" role="progressbar" aria-valuenow="'+Math.round(pct)+'" aria-valuemin="0" aria-valuemax="100"><span style="width:'+pct.toFixed(1)+'%"></span></div><p class="meta" id="homeLive">'+(f.tail?'Checking live position…':'Following the schedule. No aircraft registration to track yet.')+'</p>')
 }else if(pick.next){
  const f=pick.next
  html+=card('Next flight','in '+until(pick.nextDeparts-now),flap(f)+'<p class="meta">'+label(f)+'<br>'+esc(localText(f.departure||f.scheduled))+(f.tail?'<br>Expected aircraft · '+esc(f.tail):'')+'</p>')
 }else html+=card('Next flight','','<p class="empty">No upcoming flight is being tracked.</p>')
 if(id!==cardSeq)return
 side.innerHTML=html
 if(pick.inAir?.tail)live(pick.inAir,id)
}
async function live(f,id){
 let text='No live position right now. Following the schedule.'
 try{
  const d=await json('/api/flight?reg='+encodeURIComponent(norm(f.tail)))
  const s=d.signal
  if(s&&Number.isFinite(s.lat)){
   const seen=d.time-1000*(s.age||0),fresh=Date.now()-seen<60000
   const dest=portMap?.get(f.dest),left=dest?Math.round(7917.5*Math.asin(Math.min(1,Math.sqrt(Math.sin((s.lat-dest[0])*Math.PI/360)**2+Math.cos(s.lat*Math.PI/180)*Math.cos(dest[0]*Math.PI/180)*Math.sin((s.lon-dest[1])*Math.PI/360)**2)))):null
   text=(f.verified?(fresh?'Live':'Last seen '+fmtTime(seen)):'Expected aircraft: '+(fresh?'live':'last seen '+fmtTime(seen)))+' · '+(s.alt==='ground'?'on the ground':Number.isFinite(s.alt)?Math.round(s.alt).toLocaleString()+' ft':'altitude unknown')+(Number.isFinite(s.speed)?' · '+Math.round(s.speed)+' kt':'')+(left!==null?' · '+left.toLocaleString()+' mi to '+f.dest:'')
  }
 }catch{}
 if(id===cardSeq&&$('#homeLive'))$('#homeLive').textContent=text
}

// Navigation: Home is a fourth view. Every other view switch goes through switchArea, so wrap it to leave Home first.
const homeBtn=document.createElement('button')
homeBtn.id='homeView';homeBtn.textContent='Home';homeBtn.setAttribute('aria-pressed','false')
$('.views').prepend(homeBtn)
const baseSwitch=window.switchArea
function leaveHome(){
 if(home.hidden)return
 home.hidden=true;document.body.classList.remove('homeOn');homeBtn.setAttribute('aria-pressed','false')
 $('#lookupView').hidden=false;$('#regView').setAttribute('aria-pressed','true')
 request++;clearTimeout(timer)
}
window.switchArea=on=>{leaveHome();baseSwitch(on)}
window.showHome=()=>{
 baseSwitch(false)
 const journal=$('#journal')
 if(journal)journal.hidden=true
 $('#lookupView').hidden=true
 for(const id of ['#regView','#nearView','#logView'])$(id)?.setAttribute('aria-pressed','false')
 homeBtn.setAttribute('aria-pressed','true')
 home.hidden=false;document.body.classList.add('homeOn')
 greet();startOverhead();refreshCards()
 if(location.hash&&location.hash!=='#home')history.replaceState(null,'',location.pathname+location.search)
 window.scrollTo(0,0)
}
homeBtn.addEventListener('click',()=>showHome())
const brand=$('.brand')
brand.setAttribute('role','button');brand.tabIndex=0;brand.title='Home'
brand.addEventListener('click',()=>showHome())
brand.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();showHome()}})
addEventListener('hashchange',()=>{if(location.hash==='#home')showHome()})
document.addEventListener('visibilitychange',()=>{if(!home.hidden&&!document.hidden&&center)load()})
if(location.hash!=='#flights')showHome()
})()
