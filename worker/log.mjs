// Shared single-owner log behind Sites private dispatch. No client-provided identity.
const codes={ACA:'AC',WJA:'WS',DAL:'DL',AAL:'AA',UAL:'UA',ASA:'AS',SWA:'WN',JBU:'B6',FFT:'F9',KLM:'KL',BAW:'BA',AFR:'AF',RYR:'FR',POE:'PD',OCN:'4Y',QTR:'QR',AIC:'AI',HVN:'VN',SIA:'SQ',AMX:'AM',AIQ:'FD',SAS:'SK',EIN:'EI',UAE:'EK',ETD:'EY',THY:'TK',DLH:'LH',SWR:'LX',AUA:'OS',BEL:'SN',EWG:'EW',CFG:'DE',IBE:'IB',VLG:'VY',AEA:'UX',EZY:'U2',EJU:'U2',EZS:'U2',WZZ:'W6',TAP:'TP',FIN:'AY',NAX:'DY',NOZ:'DY',ITY:'AZ',LOT:'LO',ICE:'FI',VIR:'VS',TRA:'HV',TVF:'TO',CPA:'CX',JAL:'JL',ANA:'NH',KAL:'KE',AAR:'OZ',CCA:'CA',CES:'MU',CSN:'CZ',EVA:'BR',CAL:'CI',THA:'TG',MAS:'MH',GIA:'GA',PAL:'PR',IGO:'6E',QFA:'QF',ANZ:'NZ',SAA:'SA',ETH:'ET',KQA:'KQ',MSR:'MS',RAM:'AT',SVA:'SV',LAN:'LA',TAM:'JJ',AVA:'AV',CMP:'CM',VIV:'VB',VOI:'Y4',NKS:'NK',HAL:'HA',SCX:'SY',AAY:'G4',MXY:'MX',ENY:'MQ',SKW:'OO',RPA:'YX',EDV:'9E',JIA:'OH',PDT:'PT',ASH:'YV',GJS:'G7',QXE:'QX',CPZ:'C5',JZA:'QK',ROU:'RV',TSC:'TS',SWG:'WG',FLE:'F8'}
const response=(v,status=200)=>Response.json(v,{status,headers:{'Cache-Control':'private, no-store'}})
function check(ok,msg){if(!ok)throw new Error(msg)}
function csv(s){
 const rows=[];let row=[],field='',q=false
 s=s.replace(/^\uFEFF/,'')
 for(let i=0;i<=s.length;i++){
  let c=s[i]??'\n'
  if(c==='"'){if(q&&s[i+1]==='"'){field+='"';i++}else q=!q}
  else if(!q&&(c===','||c==='\n')){row.push(field.trim());field='';if(c==='\n'){if(row.some(Boolean))rows.push(row);row=[]}}
  else field+=c
 }
 const h=rows.shift()
 check(!q&&h&&rows.length&&['Flight Flighty ID','Flight','Date','Airline','From','To','Canceled','Gate Departure (Actual)','Gate Arrival (Actual)','Aircraft Type Name'].every(k=>h.includes(k)),'Choose an original Flighty CSV with flight IDs.')
 return rows.map(r=>{
  check(r.length===h.length,'Incomplete CSV row.')
  const v=k=>r[h.indexOf(k)]||'', airline=v('Airline')
  return {id:v('Flight Flighty ID'),day:v('Date'),airline,flight:(codes[airline]||airline)+v('Flight').replace(/^0+/,''),origin:v('From'),dest:v('To'),departure:v('Gate Departure (Actual)'),arrival:v('Gate Arrival (Actual)'),scheduled:v('Gate Departure (Scheduled)'),due:v('Gate Arrival (Scheduled)'),model:v('Aircraft Type Name'),cancelled:v('Canceled').toLowerCase()==='true',diverted:v('Diverted To'),tail:v('Tail Number').toUpperCase()}
 })
}
const key=f=>[f.day,f.flight,f.origin,f.dest].join('/')
const identity=f=>[key(f),f.departure,f.arrival,f.model,f.cancelled,f.diverted].join('/')
const status=f=>f.cancelled?'Cancelled':!f.departure&&!f.observed?'Scheduled':f.verified?'Verified':f.tail?'Review':'Missing'
const tail=t=>/^[A-Z0-9][A-Z0-9-]{1,11}$/.test(t)
export async function log(req,db){
 const site=new URL(req.url)
 if(!db)return response({error:'Storage unavailable'},503)
 if(req.headers.get('sec-fetch-site')==='cross-site'||(req.headers.has('origin')&&req.headers.get('origin')!==site.origin))return response({},403)
 if(req.method!=='GET'&&(req.method!=='POST'||req.headers.get('content-type')!=='application/json'))return response({},405)
 const {results}=await db.prepare('SELECT * FROM flight_versions ORDER BY version').all()
 const flights=new Map()
 for(const row of results)for(const f of JSON.parse(row.changes))flights.set(f.id,f)
 const version=results.at(-1)?.version||0
 if(req.method==='GET'){
  if(site.searchParams.has('backup'))return response(results)
  const list=[...flights.values()].map(f=>({...f,status:status(f)}))
  return response({version,updated:results.at(-1)?.stamp,flights:list})
 }
 try{
  const body=await req.json()
  if(body.version!==version)return response({error:'The log has changed. Reload before retrying.'},409)
  const {action}=body
  const changes=[],seen=new Set(),services=new Map([...flights.values()].map(f=>[key(f),f.id]))
  if(action==='import'||action==='initialize'){
   check(action!=='initialize'||version===0,'Already initialized.')
   const rows=action==='import'?csv(body.csv):body.rows
   for(const r of rows){
    check(/^[\da-f-]{36}$/i.test(r.id)&&/^\d{4}-\d\d-\d\d$/.test(r.day)&&/^[A-Z0-9]{2,3}\d+[A-Z]?$/.test(r.flight)&&[r.origin,r.dest].every(a=>/^[A-Z]{3}$/.test(a))&&(!r.tail||tail(r.tail)),'Invalid flight details.')
    check(!seen.has(r.id)&&(!services.has(key(r))||services.get(key(r))===r.id),'Duplicate flight or changed ID. Check '+key(r))
    seen.add(r.id);services.set(key(r),r.id)
    const old=flights.get(r.id)
    let f={...r,verified:!!r.verified}
    if(action==='import'){
     if((old?.departure||old?.observed)&&!r.departure&&!r.cancelled)continue
     if(old?.observed&&r.departure&&key(old)===key(r)&&!r.cancelled&&r.model===old.model){Object.assign(r,{source:old.source,note:old.note,verified:old.verified,tail:old.tail||r.tail})}
     if(old?.arrival&&!r.arrival&&r.departure===old.departure&&!r.cancelled)r.arrival=old.arrival
     f={...r,verified:!!r.verified}
     if(old&&identity(old)===identity(r)){
      f={...old,...r,tail:old.tail||r.tail}
      if(old.tail&&r.tail&&old.tail!==r.tail){f.verified=false;f.conflict=r.tail}
     }
     if(old?.edited&&key(old)===key(r)&&!r.cancelled)for(const k of ['tail','verified','note','source','edited'])f[k]=old[k]
     if(!f.departure||f.cancelled)f.tail=''
     if(f.tail&&!f.source)f.source='Flighty export'
    }
    if(!old||JSON.stringify(f)!==JSON.stringify(old))changes.push(f)
   }
  }else if(action==='research'){
   for(const x of body.rows){
    const f=flights.get(x.id)
    check(f&&!f.cancelled&&(f.departure||f.observed||(x.completed===true&&x.verified===true&&f.day<=new Date().toISOString().slice(0,10)))&&x.day===f.day&&x.flight===f.flight&&x.origin===f.origin&&x.dest===f.dest&&!seen.has(x.id),'Flight details changed or duplicated.')
    seen.add(x.id)
    check(tail(x.tail)&&typeof x.note==='string'&&x.note.trim().length>=5&&/^https:\/\//.test(x.source),'Provide registration, source link and evidence.')
    const conflict=f.tail&&x.tail!==f.tail
    const next=conflict?{...f,verified:false,conflict:x.tail,otherSource:x.source,otherNote:x.note}:{...f,tail:x.tail,verified:!f.conflict&&(f.verified||x.verified===true),source:x.source,note:x.note,details:x.details||f.details}
    if(!f.departure)next.observed=true
    if(JSON.stringify(next)!==JSON.stringify(f))changes.push(next)
   }
  }else if(action==='edit'){
   const f=flights.get(body.id)
   check(f&&!f.cancelled,'Flight not found or cancelled.')
   const t=String(body.tail??'').toUpperCase().replace(/\s/g,'')
   check(!t||tail(t),'Enter a valid registration, such as N501DN or C-FITL.')
   check(typeof body.note==='string'&&body.note.length<=2000,'Keep the note under 2,000 characters.')
   const src=String(body.source??'').trim()
   check(!src||/^https:\/\/\S+$/.test(src)&&src.length<=500,'The source must be a single https:// link.')
   const next={...f,tail:t,verified:!!t&&body.verified===true,note:body.note.trim(),source:src||(t&&t===f.tail?f.source||'':t?'Manual edit':''),edited:new Date().toISOString()}
   for(const k of ['conflict','otherSource','otherNote'])delete next[k]
   if(!next.source)delete next.source
   const same=k=>JSON.stringify(next[k])===JSON.stringify(f[k])
   if(!['tail','verified','note','source','conflict'].every(same))changes.push(next)
  }else throw Error('Unknown operation.')
  if(changes.length){
   const json=JSON.stringify(changes)
   check(new TextEncoder().encode(json).length<1500000,'Import too large.')
   await db.prepare('INSERT INTO flight_versions VALUES(?,?,?,?)').bind(version+1,new Date().toISOString(),action,json).run()
  }
  return response({changed:changes.length,version:version+Number(!!changes.length)})
 }catch(e){return response({error:e.message.includes('D1')?'Refresh the log and retry.':e.message},400)}
}
