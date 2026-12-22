const $=s=>document.querySelector(s),input=$('input'),out=$('#result'),modal=$('dialog');
const paths={plane:'M21 3Q19 1 16 4L12 8 3 6 1 8 9 12 5 17 2 16 1 18 6 20 8 23 10 22 9 18 14 14 18 22 20 20 17 11 21 7Q23 4 21 3Z',save:'M5 21V4Q5 2 7 2H17Q19 2 19 4V21L12 16Z',clock:'M3 11a9 9 0 1 1 2 7M3 5v6h6M12 7v5l4 2',search:'M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0M16 16l6 6',info:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v6M12 7v.5'};
function icon(k,on=false){return '<svg aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="'+(on?'currentColor':'none')+'"><path d="'+paths[k]+'"/></svg>'}
document.querySelectorAll('[data-i]').forEach(el=>el.innerHTML=icon(el.dataset.i,el.dataset.i==='plane'))
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const norm=x=>x.toUpperCase().replace(/[\s–—-]/g,'')
const title=x=>x.toLowerCase().replace(/\b\w/g,c=>c.toUpperCase()).replace(/\b(Sas|Inc|Llc)$/,'').trim()
const link=(u,t)=>'<a target="_blank" rel="noopener noreferrer" href="'+esc(u)+'">'+esc(t)+'</a>'
function links(reg){let e=encodeURIComponent(reg);return '<div class=links>'+( /^N\d/.test(reg)?link('https://registry.faa.gov/aircraftinquiry/Search/NNumberResult?nNumberTxt='+e.slice(1),'FAA registry'):'')+link('https://www.flightradar24.com/data/aircraft/'+e.toLowerCase(),'Recent flights')+link('https://www.jetphotos.com/registration/'+e,'Photos')+link('https://www.google.com/search?q='+encodeURIComponent('"'+reg+'" site:planespotters.net/airframe/'),'Fleet history')+'</div>'}
let state={saved:[],recent:[]}
try{Object.assign(state,JSON.parse(localStorage.tailbook||'{}'))}catch{}
function persist(){try{localStorage.tailbook=JSON.stringify(state)}catch{$('#msg').textContent='Storage unavailable. Lists will only last for this session.'}}
function show(k){
 $('dialog h2').textContent=k==='saved'?'Saved aircraft':'Recent searches'
 const area=$('#list');area.replaceChildren()
 if(!state[k].length)area.textContent=k==='saved'?'Use the bookmark on a record to save it here.':'Your searches will appear here.'
 for(const item of state[k]){let b=document.createElement('button');b.textContent=item.name;b.onclick=()=>{modal.close();lookup(item.reg,item.id)};area.append(b)}
 if(k==='recent'&&state[k].length){let b=document.createElement('button');b.textContent='Clear recent searches';b.onclick=()=>{state.recent=[];persist();show(k)};area.append(b)}
 if(!modal.open)modal.showModal()
}
$('#recent').onclick=()=>show('recent');$('#saved').onclick=()=>show('saved');$('.close').onclick=()=>modal.close()
let seq=0
// Saved registry rows for a normalized registration, or null. Throws if the database file can't be read.
async function registryRows(n){
 let h=0;for(let c of n)h=(31*h+c.charCodeAt(0))%256
 let res=await fetch('db/'+h+'.bin')
 if(!res.ok)throw Error()
 let db=await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).json()
 return db[n]||null
}
async function lookup(raw,id='',initial=false){
 if(!initial)window.switchArea?.(false)
 let n=norm(raw),s=++seq;$('#msg').textContent=''
 if(!/^[A-Z0-9]{2,12}$/.test(n)){ $('#msg').textContent='Enter a registration using letters, numbers and optional hyphens.';out.replaceChildren();return}
 input.value=raw.trim().toUpperCase();out.textContent='Searching aircraft records…'
 try{
 let rows=await registryRows(n)
 if(seq!==s)return
 if(!rows){let reg=input.value.replace(/\s/g,'');out.innerHTML='<div id=live></div>'+'<article><h2>No archive record for '+esc(input.value)+'</h2><p>Check the tail number or try these external sources. Recent changes may be missing.</p>'+links(reg)+'</article>';trackPlane(reg);return}
 rows.sort((a,b)=>Number(a[0]==='D')-Number(b[0]==='D')||b[8].localeCompare(a[8]))
 let ids=rows.map((r,i)=>[n,r[0],r[4],i].join('/'))
 function render(i){
 let [src,reg,m,b,serial,y,issue,aw,end,hex,owner,engine,code,other,...past]=rows[i]
 let os=src==='O',del=src==='D',model=title(m)+' '+(b||code).replace(/^(AIRBUS|BOEING) /i,'').replace(' (Boeing)','')
 let item={reg,id:ids[i],name:reg+' · '+model+(del?' · Cancelled '+end.slice(0,4):'')}
 if(!initial){state.recent=[item,...state.recent.filter(x=>x.id!==item.id)].slice(0,18);persist()}
 let age=+y>=1900&&+y<=new Date().getFullYear()&&!del?new Date().getFullYear()-y:null
 let stats=[['Built',y],del?['Cancelled',end.slice(0,4)]:['Approx. age',age===null?'':age+' yr'],['Serial number',serial],['ICAO type',code]]
 let events=[]
 function add(d,label,sub=''){
 d=d.replaceAll('-','').slice(0,8)
 if(!/^(19|20)\d{2}(\d{4})?$/.test(d))return
 let date=d.length===4?d:new Date(d.slice(0,4)+'-'+d.slice(4,6)+'-'+d.slice(6)+'T00:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'})
 if(date!=='Invalid Date')events.push([d,date,label,sub])
 }
 add(y,'Manufactured',esc(model))
 add(issue,os?'Registration recorded':'Registration certificate issued',os?'OpenSky Network':'FAA aircraft registry')
 add(aw,os?'First flight':'Airworthiness certificate dated',os?'OpenSky Network':'FAA aircraft registry')
 if(del)add(end,'US registration cancelled',other?'Export country · '+esc(other):'FAA deregistration file')
 const facts=[['Manufacturer',title(m)],['Model',b],['Mode S hex',hex],['Engine',engine],os?['Test registration',other]:[],['Source',os?'OpenSky · Nov 2024':'FAA · Dec 2026']]
 out.innerHTML=(rows.length>1?'<label>Records for this number &nbsp;<select>'+rows.map((r,j)=>'<option value="'+j+'" '+(j===i?'selected':'')+'>'+esc([r[3],r[4]?'S/N '+r[4]:'',r[0]==='D'?'Cancelled '+r[8].slice(0,4):r[0]==='F'?'FAA master':'OpenSky'].filter(Boolean).join(' · '))+'</option>').join('')+'</select></label>':'')+
 '<div class=panel><div class="hero"><div class=label>'+(del?'Cancelled registration':os?'OpenSky archive':'US registration')+'</div><div class=reg>'+esc(reg)+'</div><div class=model>'+esc(model)+'</div><div class=owner>'+esc(os?(owner?'Call sign / code · '+owner:''):(owner?'Registered owner · '+title(owner):''))+'</div><button class=save></button></div><div class=stats>'+stats.map(([l,v])=>'<div class=stat><span>'+l+'</span><b>'+esc(v||'—')+'</b></div>').join('')+'</div></div>'+
 (del?'':'<div id=live></div>')+'<div class=grid><article><h2>'+icon('clock')+'Aircraft history</h2><div class=events>'+ (events.sort((a,b)=>a[0].localeCompare(b[0])).map(([,d,l,t])=>'<div class=event><time>'+d+'</time><section><b>'+l+'</b><small>'+t+'</small></section></div>').join('')||'<p>No dated milestones in this record.</p>')+'</div>'+
 (past.length?'<details class=more open><summary>Historical listings</summary>'+past.map(([d,r,o])=>'<div class=fact><span>'+({'2021-12':'Dec 2021','2023-06':'Jun 2023',air:'Nov 2024'}[d])+'</span>'+esc([r,o].filter(Boolean).join(' · '))+'</div>').join('')+'<p>Possible matches by type and serial number in OpenSky.</p></details>':'')+'</article><article><h2>'+icon('info')+'Aircraft details</h2>'+facts.filter(x=>x[1]).map(([l,v])=>'<div class=fact><span>'+l+'</span>'+esc(v)+'</div>').join('')+links(reg)+'<p class=more>External records follow the tail number, which can be reassigned.</p></article></div>'
 if(!del)trackPlane(reg,hex,code);
 if($('#result select'))$('#result select').onchange=e=>{initial=false;render(+e.target.value)}
 const btn=$('.save')
 function update(){let on=state.saved.some(x=>x.id===item.id);btn.innerHTML=icon('save',on);btn.setAttribute('aria-pressed',on);btn.setAttribute('aria-label',btn.title=on?'Remove from saved':'Save aircraft')}
 update();btn.onclick=()=>{state.saved=state.saved.some(x=>x.id===item.id)?state.saved.filter(x=>x.id!==item.id):[item,...state.saved];persist();update()}
 }
 render(Math.max(0,ids.indexOf(id)))
 }catch(e){console.error(e);if(seq===s)out.innerHTML='<article>Could not load records. Retry in a current browser with an internet connection.'+links(n)+'</article>'}
}
$('form').onsubmit=e=>{e.preventDefault();lookup(input.value)}
input.onfocus=()=>input.select()
document.querySelectorAll('.examples button').forEach(b=>b.onclick=()=>lookup(b.textContent))
if(state.recent[0])lookup(state.recent[0].reg,state.recent[0].id,true)
