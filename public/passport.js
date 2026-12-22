;(()=>{
let map,layer,airports,ready,seq=0,fit
const box=document.createElement('div')
box.innerHTML=`<style>
#atlas{height:clamp(345px,55vh,600px);background:radial-gradient(ellipse at 45% 40%,#193c58,#081626);isolation:isolate;z-index:0}
#atlas .leaflet-tooltip{background:none;box-shadow:none;border:none;color:white;font:bold 12px system-ui;text-shadow:0 1px 4px black,0 0 4px #123}
#atlas .leaflet-tooltip:before{display:none}
#atlas .leaflet-control-attribution{background:#091d32da;color:#dbebff;font-size:11px}
#atlasWrap{border-radius:20px;overflow:hidden;background:white;box-shadow:0 4px 18px #14376811;margin-top:16px}
#atlasWrap.big{position:fixed;inset:0;z-index:9999;border-radius:0;display:flex;flex-direction:column;padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom)}
#atlasWrap.big #atlas{flex:1;min-height:0}
#atlasWrap .bar{display:flex;align-items:center;padding:10px 14px;gap:12px;flex-wrap:wrap}
#atlasWrap .bar button{font-size:14px;color:#1855be;padding:6px}
#atlasWrap .period{display:flex;overflow:auto;gap:5px;padding:9px 12px}
#atlasWrap .period button{padding:9px 14px;white-space:nowrap;border-radius:24px;color:#47617c;font-size:15px}
#atlasWrap .period button[aria-pressed=true]{background:#14375c;color:white}
#atlasInfo{padding:0 16px 12px;color:#506581;font-size:14px;max-height:19vh;overflow:auto}
</style><div id="atlasWrap"><div id="atlas" aria-label="Completed flight routes"></div><div class="period"></div><div class="bar"><strong style="margin-right:auto" id="atlasCount"></strong><button id="fitLog">Fit all</button><button id="expandLog">Expand</button></div><div id="atlasInfo" aria-live="polite">Loading map…</div></div>`
async function init(){
 document.querySelector('#logInfo').after(box)
 const [ports,[world]]=await Promise.all(['/ports.json','/map/base.json'].map(u=>fetch(u).then(r=>r.json())))
 airports=new Map(ports.map(p=>[p[2],p]))
 map=L.map('atlas',{zoomSnap:.1,minZoom:0,maxZoom:10,scrollWheelZoom:false,zoomAnimation:false}).setView([35,0],1)
 map.attributionControl.setPrefix('Natural Earth')
 const canvas=L.canvas()
 L.geoJSON(world,{renderer:canvas,interactive:false,color:'#5f8a7c',weight:.8,fillColor:'#1f4a47',fillOpacity:1}).addTo(map)
 layer=L.layerGroup().addTo(map)
 document.querySelector('#fitLog').onclick=()=>fit()
 const expand=document.querySelector('#expandLog')
 expand.onclick=()=>{
 const big=document.querySelector('#atlasWrap').classList.toggle('big')
 expand.textContent=big?'Close':'Expand';document.body.style.overflow=big?'hidden':''
 map.invalidateSize();fit()
 }
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&expand.textContent==='Close')expand.click()})
 new ResizeObserver(()=>map.invalidateSize()).observe(document.querySelector('#atlas'))
}
window.passportMap=async (rows,year)=>{
 const id=++seq
 try{
 await (ready ||=init());if(id!==seq)return
 const period=box.querySelector('.period'),select=document.querySelector('#yearLog')
 period.replaceChildren()
 for(const opt of select.options){
 const b=document.createElement('button');b.textContent=opt.value||'All time';b.setAttribute('aria-pressed',year===opt.value)
 b.onclick=()=>{select.value=opt.value;select.dispatchEvent(new Event('change'))};period.append(b)
 if(year===opt.value)period.scrollLeft=b.offsetLeft-period.offsetLeft-80
 }
 map.invalidateSize();layer.clearLayers()
 const points=[],routes=new Map(),stops=new Map(),info=box.querySelector('#atlasInfo')
 let count=0
 for(const f of rows){
 const a=f.origin,b=f.diverted||f.dest
 if(!airports.has(a)||!airports.has(b))continue
 const k=[a,b].sort().join('–')
 if(!routes.has(k))routes.set(k,[])
 routes.get(k).push(f);count++
 for(const c of [a,b]){if(!stops.has(c))stops.set(c,[]);stops.get(c).push(f)}
 }
 const summary=count+' flights · '+routes.size+' routes · '+stops.size+' airports'
 box.querySelector('#atlasCount').textContent=summary
 let active
 function reset(){
 if(active)active.setStyle({color:'#f2c14e',opacity:.8})
 active=null
 info.textContent='Great-circle routes, grouped both ways. Tap a line or airport for flights.'+(rows.length!==count?' '+(rows.length-count)+' flights lack coordinates.':'')
 }
 function show(name,flights,line){
 reset();if(line){active=line;line.setStyle({color:'#ff8a5c',opacity:1})}
 info.replaceChildren();let title=document.createElement('strong');title.textContent=name+' · '+flights.length+' flight'+(flights.length===1?'':'s');info.append(title)
 for(const f of [...flights].sort((a,b)=>b.day.localeCompare(a.day))){
 let d=document.createElement('div');d.textContent=[f.day,f.flight,f.origin+' – '+(f.diverted||f.dest),f.verified?f.tail:f.model].join(' · ');info.append(d)
 }
 info.scrollTop=0
 }
 const stroke=L.canvas({tolerance:6})
 for(const [k,fs] of routes){
 const [a,b]=k.split('–'),path=arc(airports.get(a),airports.get(b))
 points.push(...path)
 const line=L.polyline(path,{renderer:stroke,color:'#f2c14e',opacity:.8,weight:1.6+Math.log2(fs.length),bubblingMouseEvents:false}).addTo(layer)
 line.on('click',()=>show(k,fs,line))
 }
 const labels=[]
 for(const [c,fs] of [...stops].sort((a,b)=>b[1].length-a[1].length)){
 const p=airports.get(c),pos=p.slice(0,2)
 const dot=L.circleMarker(pos,{radius:4+Math.min(3,fs.length/6),color:'#1d3b3a',weight:1.5,fillColor:'#fbf6ea',fillOpacity:1,bubblingMouseEvents:false}).addTo(layer)
 dot.on('click',()=>show(p[3]+' ('+c+')',fs))
 labels.push([pos,c,dot])
 }
 function names(){
 const used=[]
 for(const [pos,c,dot] of labels){
 const p=map.latLngToContainerPoint(pos)
 dot.unbindTooltip()
 if(!used.some(q=>Math.abs(q.x-p.x)<62&&Math.abs(q.y-p.y)<24)){used.push(p);dot.bindTooltip(c,{permanent:true,direction:'right',offset:[3,0]})}
 }
 }
 if(map.logNames)map.off('zoomend',map.logNames);map.logNames=names;map.on('zoomend',names)
 fit=()=>{reset();if(points.length)map.fitBounds(points,{padding:[27,30],maxZoom:7,animate:false});else map.setView([30,0],1);names()}
 fit()
 }catch(e){box.querySelector('#atlasInfo').textContent='Map unavailable. Reopen My flights to retry.';ready=null;console.error(e)}
}
})()
