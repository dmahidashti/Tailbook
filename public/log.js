;(()=>{
const journal=document.createElement('section')
journal.id='journal';journal.hidden=true
$('#lookupView').before(journal)
journal.innerHTML=`<style>
#journal{padding-bottom:24px}#journal h1{margin:0;font-size:clamp(26px,4vw,36px)}#journal p{color:#506581;margin:4px 0 12px}
#journal .tools{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin:16px 0}
#journal .tools button,#journal select,#journal input:not([hidden]){font:inherit;font-size:15px;border:1px solid #ccd9e9;border-radius:10px;padding:11px 14px;background:white;color:#173458;min-height:44px}
#journal .tools button.blue{background:#1659da;color:white;border-color:#1659da}
#journal input{flex:1;min-width:150px}#journal select{appearance:auto}
#journal .stats{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:20px 0;padding:0}
#journal .editForm{display:grid;gap:10px;max-width:520px;margin:10px 0 4px;padding:14px 16px}#journal .editForm label{display:grid;gap:4px;font-size:14px;color:#435b7c}#journal .editForm label.check{display:flex;align-items:center;gap:8px}#journal .editForm input,#journal .editForm textarea{font:inherit;font-size:15px;border:1px solid #ccd9e9;border-radius:9px;padding:9px 11px;background:white;color:#173458;text-transform:none;letter-spacing:0;font-weight:400}#journal .editForm input[name=tail]{text-transform:uppercase}#journal .editForm input[type=checkbox]{width:18px;height:18px;padding:0}#journal .editForm .row{display:flex;gap:10px;flex-wrap:wrap}#journal .editForm button{border:1px solid #ccd9e9;border-radius:9px;padding:9px 16px;text-decoration:none;margin:0}#journal .editForm button.blue{background:#1659da;color:white;border-color:#1659da}#journal .editMsg{color:#9a3918;font-size:14px}
#journal .stats button{display:block;text-align:left;border-radius:15px;padding:16px;background:#fff;border:1px solid #d8e3f1;color:#435b7c;font-size:14px}
#journal .stats button[aria-pressed=true]{background:#12325d;color:white;border-color:#12325d}
#journal .stats b{display:block;font-size:28px;line-height:1.25}
#journal details{background:white;padding:0 16px;border-bottom:1px solid #e1e9f3}
#journal summary{display:grid;align-items:center;gap:8px;grid-template-columns:1.1fr 1.3fr 1.5fr 1fr auto;cursor:pointer;padding:15px 0}
#journal summary::-webkit-details-marker{display:none}
#journal summary:after{content:'+';color:#3563ad;font-size:20px}#journal details[open] summary:after{content:'−'}
#journal small{display:block;color:#546984;font-size:14px;font-weight:400}
#journal .detail{padding:0 0 18px;overflow-wrap:anywhere;font-size:15px}
#journal a,#journal .detail button{color:#124fc7;font-size:15px;font-weight:600;margin-right:18px;text-decoration:underline}
#journal .logList{border-radius:16px;overflow:hidden}
#journal .Verified{color:#067258}#journal .Review{color:#985110}
@media(max-width:650px){.views{gap:13px;justify-content:space-between}.views button{font-size:14px;white-space:nowrap}#journal .stats{grid-template-columns:repeat(2,1fr)}#journal summary{grid-template-columns:1fr 1fr auto;font-size:15px}#journal summary:after{grid-column:3;grid-row:1/3}#journal input{width:100%;flex-basis:100%}#journal .tools{gap:8px}#journal .stats button{padding:12px}#journal summary small{font-size:13px}}
#journal .airlines{margin:6px 0 18px}#journal .airlines h2{font-size:19px;margin:0 0 8px}
#journal .airlineFun{display:grid;gap:6px;margin-bottom:10px}#journal .airlineFun div{display:flex;gap:12px;align-items:baseline;font-size:15px}#journal .airlineFun b{font-size:22px;min-width:64px;white-space:nowrap;color:#d9572b}
#journal .airlineWrap{overflow-x:auto}#journal .airlineTable{width:100%;border-collapse:collapse;font-size:14px;background:white}
#journal .airlineTable th,#journal .airlineTable td{padding:8px 10px;border-bottom:1px solid #e1e9f3;text-align:left;white-space:nowrap}
#journal .airlineTable td:nth-child(n+2):nth-child(-n+4),#journal .airlineTable th:nth-child(n+2):nth-child(-n+4){text-align:right}
</style><h1>My flights</h1><p id="logInfo" role="status">Loading flight history…</p>
<div class="tools"><input id="csvFile" hidden type="file" accept=".csv,text/csv"><button class="blue" id="uploadFlights">Import Flighty CSV</button><button id="logBackup">Download backup</button></div>
<div class="stats"></div><section class="airlines" aria-labelledby="airlinesHead"><h2 id="airlinesHead">Your airlines</h2><div class="airlineFun"></div><div class="airlineWrap"><table class="airlineTable"><thead><tr><th>Airline</th><th>Flown</th><th>Booked</th><th>Miles</th><th>First</th><th>Latest</th><th>Top route</th></tr></thead><tbody></tbody></table></div></section><div class="tools"><input type="search" id="findFlight" aria-label="Search flights" placeholder="Airport, flight, aircraft or registration"><select id="yearLog" aria-label="Year"></select><select id="stateLog" aria-label="Status"><option>All flights</option><option>Flown</option><option>Verified</option><option>Review</option><option>Missing</option><option>Scheduled</option><option>Cancelled</option></select></div>
<p id="totalLog"></p><div class="logList"></div>`
let data,filter=$('#stateLog'),year=$('#yearLog'),search=$('#findFlight'),info=$('#logInfo')
const el=(tag,txt,cls='')=>{let e=document.createElement(tag);e.textContent=txt;e.className=cls;return e}
let airlineCtx
const fmtDay=d=>d?new Date(d+'T12:00').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}):'—'
// Your airlines: whole log, not the year/status filter.
async function renderAirlines(){
 const box=$('#journal .airlines')
 airlineCtx||=Promise.all([fetch('/airport-tz.json').then(r=>r.json()).catch(()=>({})),fetch('/ports.json').then(r=>r.json()).catch(()=>[]),TailbookAirlines.ready]).then(([tz,ports,table])=>{
  const p=new Map(ports.map(x=>[x[2],x]))
  const miles=(a,b)=>{const x=p.get(a),y=p.get(b);if(!x||!y)return null;const r=Math.PI/180;return 7917.5*Math.asin(Math.min(1,Math.sqrt(Math.sin((x[0]-y[0])*r/2)**2+Math.cos(x[0]*r)*Math.cos(y[0]*r)*Math.sin((x[1]-y[1])*r/2)**2)))}
  return {tzOf:c=>tz[c],miles,table}
 })
 const ctx=await airlineCtx
 if(!data)return
 const rows=TailbookHome.airlineStats(data.flights,Date.now(),ctx)
 box.hidden=!rows.length
 const fun=box.querySelector('.airlineFun');fun.replaceChildren()
 for(const l of TailbookHome.airlineFunLines(rows)){const d=el('div','');d.append(el('b',l.big),el('span',l.text));fun.append(d)}
 const body=box.querySelector('tbody');body.replaceChildren()
 for(const r of rows){
  const tr=document.createElement('tr')
  for(const v of [r.name,r.flown,r.booked,r.miles.toLocaleString('en-US'),fmtDay(r.first),fmtDay(r.latest),r.topRoute||'—'])tr.append(el('td',String(v)))
  body.append(tr)
 }
}
function render(){
 if(!data)return
 renderAirlines()
 const all=data.flights.filter(f=>!year.value||f.day.startsWith(year.value)),flown=f=>!['Scheduled','Cancelled'].includes(f.status)
 window.passportMap(all.filter(flown),year.value)
 const stats=$('#journal .stats');stats.replaceChildren()
 const match=(f,s)=>s==='All flights'||(s==='Flown'?flown(f):s===f.status)
 for(const [s,t] of [['Flown','Flights flown'],['Verified','Verified tails'],['Review','To review'],['Missing','Missing tails']]){
  const b=el('button','');b.append(el('b',all.filter(f=>match(f,s)).length),t);b.setAttribute('aria-pressed',filter.value===s);b.onclick=()=>{filter.value=filter.value===s?'All flights':s;render()};stats.append(b)
 }
 const term=search.value.toUpperCase().replace(/[\s-]/g,'')
 const list=all.filter(f=>match(f,filter.value)&&[f.origin+f.dest,f.flight,f.model,f.tail,f.day,f.airline,TailbookAirlines.name(f.airline)].some(x=>x.toUpperCase().replace(/[\s-]/g,'').includes(term)))
 list.sort((a,b)=>Number(a.status==='Scheduled')-Number(b.status==='Scheduled')||(a.status==='Scheduled'?1:-1)*(a.scheduled||a.day).localeCompare(b.scheduled||b.day))
 $('#totalLog').textContent=list.length+' flights · '+all.filter(f=>f.status==='Scheduled').length+' scheduled in this period'
 const box=$('#journal .logList');box.replaceChildren()
 if(!list.length)box.append(el('p','No matching flights. Try another year or status.'))
 for(const f of list){
  const item=el('details',''),s=el('summary',''),route=el('strong',f.origin+' – '+f.dest),reg=el('strong',f.tail||'—',f.status)
  route.append(el('small',[f.flight,TailbookAirlines.name(f.airline)].filter(Boolean).join(' · ')));reg.append(el('small',f.status))
  s.append(route,el('span',new Date(f.day+'T12:00').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'})),el('span',f.model||'Aircraft unknown'),reg)
  let d=el('div','','detail')
  const time=x=>x?x.replace('T',' · '):'Unavailable'
  d.append(el('p','Departure '+time(f.departure||f.scheduled)+' / Arrival '+time(f.arrival||f.due)+' (local, scheduled if actual unavailable)'))
  const b=f.details
  if(b?.AirTime)d.append(el('p','Operated by '+b.Operating_Airline+b.Flight_Number_Operating_Airline+' · '+Number(b.AirTime)+' min airborne · '+Number(b.Distance)+' mi'))
  if(f.conflict)d.append(el('p','Conflicting registration '+f.conflict+'. Review before relying on this record.'))
  if(f.note)d.append(el('p',f.note))
  if(f.verified){const go=el('button','View '+f.tail);go.onclick=()=>{lookup(f.tail);window.scrollTo(0,0)};d.append(go)}
  if(f.source?.startsWith('https://')){const a=el('a',b?.AirTime?'BTS source ZIP':'View source');a.href=f.source;a.target='_blank';a.rel='noopener noreferrer';d.append(a)}
  if(f.status==='Scheduled')d.append(el('p','Awaiting a completed flight record.'))
  if(f.edited)d.append(el('small','Edited by you '+new Date(f.edited).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'})))
  if(!f.cancelled){const edit=el('button',f.conflict?'Resolve':'Edit');edit.onclick=()=>editor(f,d,edit);d.append(edit)}
  item.append(s,d);box.append(item)
 }
}
function editor(f,d,opener){
 opener.hidden=true
 const form=el('form','','editForm'),msg=el('p','','editMsg')
 const field=(label,input)=>{const l=el('label',label);l.append(input);return l}
 const tailIn=el('input','');tailIn.name='tail';tailIn.value=f.tail||'';tailIn.maxLength=12;tailIn.placeholder='e.g. N501DN';tailIn.autocomplete='off'
 const verIn=el('input','');verIn.type='checkbox';verIn.checked=!!f.verified
 const srcIn=el('input','');srcIn.type='url';srcIn.placeholder='https://… (optional)';srcIn.value=f.source?.startsWith('https://')?f.source:''
 const noteIn=el('textarea','');noteIn.rows=3;noteIn.maxLength=2000;noteIn.value=f.note||''
 const check=el('label','','check');check.append(verIn,'I have confirmed this registration')
 form.append(field('Registration',tailIn),check,field('Source link',srcIn),field('Note',noteIn))
 if(f.conflict){
  const use=el('button','Use '+f.conflict+' instead');use.type='button'
  use.onclick=()=>{tailIn.value=f.conflict;if(f.otherSource?.startsWith('https://'))srcIn.value=f.otherSource;if(f.otherNote)noteIn.value=f.otherNote}
  const row=el('div','','row');row.append(el('span','Conflicting registration '+f.conflict+'. Pick one and save.'),use);form.append(row)
 }
 const save=el('button','Save','blue'),cancel=el('button','Cancel');cancel.type='button'
 cancel.onclick=()=>{form.remove();opener.hidden=false}
 const row=el('div','','row');row.append(save,cancel);form.append(row,msg)
 form.onsubmit=async e=>{
  e.preventDefault();save.disabled=true;msg.textContent=''
  try{
   const res=await fetch('/api/log',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'edit',version:data.version,id:f.id,tail:tailIn.value.trim(),verified:verIn.checked,source:srcIn.value.trim(),note:noteIn.value})})
   const r=await res.json()
   if(res.status===409){await load('The log changed elsewhere. Reloaded. Please make your edit again.');return}
   if(!res.ok)throw Error(r.error||'Save failed.')
   await load(r.changed?'Saved '+f.flight+' on '+f.day+'.':'No changes to save.')
  }catch(err){msg.textContent=err.message;save.disabled=false}
 }
 d.append(form);tailIn.focus()
}
async function load(msg=''){
 const res=await fetch('/api/log',{cache:'no-store'});if(!res.ok)throw Error('Unable to retrieve the log. Reopen My flights to retry.')
 data=await res.json()
 const prev=year.value;year.replaceChildren(new Option('All years',''))
 for(const y of [...new Set(data.flights.map(f=>f.day.slice(0,4)))].sort().reverse())year.add(new Option(y,y))
 year.value=prev
 info.textContent=msg||data.flights.length+' records · '+new Set(data.flights.filter(f=>f.verified).map(f=>f.tail)).size+' distinct verified registrations'
 render()
}
search.oninput=year.onchange=filter.onchange=render
$('#logView').onclick=()=>{
 switchArea(false);$('#lookupView').hidden=true;journal.hidden=false;$('#regView').setAttribute('aria-pressed',false);$('#logView').setAttribute('aria-pressed',true)
 load().catch(e=>info.textContent=e.message)
}
$('#uploadFlights').onclick=()=>$('#csvFile').click()
$('#csvFile').onchange=async e=>{
 const file=e.target.files[0];e.target.value=''
 if(!file||!data)return
 try{
  if(file.size>4000000)throw Error('Choose a CSV smaller than 4 MB.')
  const csv=await file.text()
  if(!confirm('Merge '+file.name+' with your private log? Existing records absent from the export will stay.'))return
  const res=await fetch('/api/log',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'import',version:data.version,csv})})
  const r=await res.json();if(!res.ok)throw Error(r.error)
  year.value='';filter.selectedIndex=0;search.value='';await load(r.changed+' flights added or updated.')
 }catch(e){info.textContent=e.message}
}
$('#logBackup').onclick=async()=>{
 try{const r=await fetch('/api/log?backup');if(!r.ok)throw Error();const a=el('a','');a.href=URL.createObjectURL(await r.blob());a.download='Tailbook-'+new Date().toISOString().slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)}catch{info.textContent='Backup failed. Please try again.'}
}
TailbookAirlines.ready.then(()=>{if(data)render()})
if(location.hash==='#flights')$('#logView').click()
})()
