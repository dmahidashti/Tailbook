let land
function aircraftMap(){
 const wrap=document.createElement('section')
 wrap.className='locator'
 wrap.innerHTML='<div class="chart" role="region" aria-label="Aircraft position map"></div><div class="maptools"><button aria-pressed="true">Aircraft</button><button aria-pressed="false">Route</button></div><div class="paths"></div><div class="readout"></div>'
 const chart=wrap.firstChild,[follow,route]=wrap.querySelectorAll('button')
 const hiddenPaths=new Set()
 let map,layers,mode='aircraft',point,ends,bounds,zoom=7,expiry
 function select(next){
   mode=next
   follow.setAttribute('aria-pressed',mode==='aircraft')
   route.setAttribute('aria-pressed',mode==='route')
   if(mode==='aircraft')map.setView(point,zoom,{animate:false})
   if(mode==='route'&&bounds.length>1)map.fitBounds(bounds,{paddingTopLeft:[40,94],paddingBottomRight:[40,75],maxZoom:10,animate:false})
 }
 follow.onclick=()=>select('aircraft')
 route.onclick=()=>select('route')
 function create(){
  map=L.map(chart,{scrollWheelZoom:false,minZoom:0,zoomSnap:0.25,maxZoom:17,zoomAnimation:false,attributionControl:true,worldCopyJump:true})
  map.attributionControl.setPrefix(false)
  map.setView(point,zoom)
  layers=L.layerGroup().addTo(map)
  let tiles=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:17,attribution:'© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors'})
  let loaded=0,failed=0
  tiles.on('tileload',()=>loaded++)
  tiles.on('tileerror',()=>{failed++;if(failed>=3&&!loaded&&map.hasLayer(tiles)){map.removeLayer(tiles);fallback(map)}})
  tiles.addTo(map)
  map.on('dragstart',()=>select('free'))
  map.on('zoomend',()=>{if(mode==='aircraft')zoom=map.getZoom()})
  new ResizeObserver(()=>{if(chart.isConnected)map.invalidateSize({pan:false})}).observe(chart)
 }
 async function fallback(m){
  land ||=fetch('/map/base.json').then(r=>r.json())
  const [shapes,cities]=await land
  if(!chart.isConnected)return
  m.setMaxZoom(10)
  m.attributionControl.addAttribution('Natural Earth · overview')
  const fill=L.canvas({padding:.35})
  for(const shape of shapes)L.geoJSON(shape,{interactive:false,renderer:fill,color:'#93acbe',weight:.8,fillColor:'#f3f4eb',fillOpacity:1}).addTo(m)
  const labels=L.layerGroup().addTo(m)
  const label=()=>{
   labels.clearLayers()
   const seen=[]
   for(const [name,x,y,rank] of cities){
    if(rank>m.getZoom()+2||!m.getBounds().contains([y,x]))continue
    let p=m.latLngToContainerPoint([y,x])
    if(seen.some(q=>Math.abs(p.x-q.x)<98&&Math.abs(p.y-q.y)<28))continue
    seen.push(p)
    L.marker([y,x],{interactive:false,keyboard:false,zIndexOffset:-3000,icon:L.divIcon({className:'town',iconSize:[96,20],html:esc(name)})}).addTo(labels)
   }
  }
  label();m.on('moveend',label)
 }
 return (target,pos,reg,ports,live,time,stamp,rows=[])=>{
   if(!target.isConnected)return
   target.replaceWith(wrap)
   point=[pos.lat,pos.lon]
   ends=[]
   if(!map){zoom=pos.alt==='ground'?12:7;create()}
   map.invalidateSize()
   layers.clearLayers()
   for(const airport of ports){
     if(!Number.isFinite(airport?.latitude)||!Number.isFinite(airport?.longitude))continue
     const xy=[airport.latitude,airport.longitude+360*Math.round((pos.lon-airport.longitude)/360)]
     ends.push(xy)
     const code=airport.iata_code||airport.icao_code
     L.marker(xy,{title:airport.name,icon:L.divIcon({className:'hub',iconSize:[15,15],html:'<b>'+esc(code)+'</b>'})}).bindPopup(esc(airport.name)).addTo(layers)
   }
   const observed=segments(rows,pos.lon)
   const expected=ends.length===2?arc(...ends):[]
   bounds=[point,...ends,...expected,...observed.flat()]
   const legend=wrap.querySelector('.paths')
   legend.replaceChildren()
   function path(coords,color,dash,name){
     if(!coords.length)return
     const group=L.layerGroup().addTo(layers)
     const style={interactive:false,dashArray:dash,lineCap:'round',smoothFactor:.35}
     L.polyline(coords,{...style,color:'white',opacity:.88,weight:dash?5:7}).addTo(group)
     L.polyline(coords,{...style,color,weight:dash?3:4}).addTo(group)
     const b=document.createElement('button')
     b.type='button'
     b.innerHTML='<span style="border-top:3px '+(dash?'dashed':'solid')+' '+color+'"></span>'+name
     if(hiddenPaths.has(name))layers.removeLayer(group)
     b.setAttribute('aria-pressed',layers.hasLayer(group))
     b.onclick=()=>{
       if(layers.hasLayer(group))layers.removeLayer(group)
       else layers.addLayer(group)
       if(layers.hasLayer(group))hiddenPaths.delete(name);else hiddenPaths.add(name)
       b.setAttribute('aria-pressed',layers.hasLayer(group))
     }
     legend.append(b)
   }
   path(expected,'#8142ae','8 8','Expected · direct route')
   path(observed,'#005ce6',null,'Observed track')
   if(!observed.length){
     const text=document.createElement('small')
     text.textContent=live?'Waiting for more positions':'No continuous track available'
     legend.append(text)
   }
   route.hidden=bounds.length<2
   route.style.display=bounds.length>1?'':'none'
   const plane=L.marker(point,{title:reg,zIndexOffset:3000,icon:L.divIcon({className:"marker"})}).addTo(layers)
   const paint=current=>{
    const message=current?'Live position':'Last known position'
    const glyph=Number.isFinite(pos.track)?'<svg viewBox="0 0 40 40" style="transform:rotate('+pos.track+'deg)" aria-hidden="true"><path fill="currentColor" stroke="white" stroke-width="1.8" stroke-linejoin="round" d="M20 1Q24 1 24 14L38 23V28L24 23L23 32L29 36V39L20 37L11 39V36L17 32L16 23L2 28V23L16 14Q16 1 20 1Z"/></svg>':'<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="10" stroke="white" stroke-width="3" fill="currentColor"/></svg>'
    plane.setIcon(L.divIcon({className:'marker'+(current?'':' archived'),iconSize:[38,38],html:glyph+'<b>'+esc(reg)+'</b>'}))
    plane.bindPopup('<b>'+esc(reg)+'</b><br>'+message+'<br>'+esc(stamp(time))+'<br>'+pos.lat.toFixed(4)+', '+pos.lon.toFixed(4))
    wrap.lastChild.innerHTML='<strong class="'+(current?'current':'')+'">'+message+'</strong>'+esc(stamp(time))+link('https://www.google.com/maps?q='+pos.lat+','+pos.lon,'Open in Maps')
   }
   clearTimeout(expiry);paint(live)
   if(live)expiry=setTimeout(()=>paint(false),Math.max(0,time+120000-Date.now()))
   select(mode==='route'&&bounds.length<2?'aircraft':mode)
 }
}
