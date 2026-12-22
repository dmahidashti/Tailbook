import test from 'node:test'
import assert from 'node:assert/strict'
import {flight} from '../worker/live.mjs'

const JFK={iata_code:'JFK',icao_code:'KJFK',name:'JFK',municipality:'New York',latitude:40.64,longitude:-73.78}
const MIA={iata_code:'MIA',icao_code:'KMIA',name:'MIA',municipality:'Miami',latitude:25.79,longitude:-80.29}
const PBI={iata_code:'PBI',icao_code:'KPBI',name:'PBI',municipality:'West Palm Beach',latitude:26.68,longitude:-80.09}
const sched={phase:'current',status:'EnRoute',number:'DL1514',call:'DAL1514',airline:'Delta Air Lines',reg:'N909DN',from:JFK,to:MIA,departs:{},arrives:{}}

function stubFetch() {
 const real=globalThis.fetch
 globalThis.fetch=async url=>{
  url=String(url)
  const json=url.includes('adsb.lol/v2/reg')?{now:Date.now()/1000,ac:[{r:'N909DN',hex:'a1b2c3',flight:'DAL1514 ',lat:33,lon:-78,alt_baro:35000,track:200}]}
   :url.includes('callsign/DAL1514')?{response:{flightroute:{callsign_iata:'DL1514',origin:JFK,destination:PBI,airline:{name:'Delta Air Lines'}}}}
   :url.includes('adsbdb.com')?{response:null}:null
  return {ok:!!json,status:json?200:404,json:async()=>json}
 }
 return ()=>{globalThis.fetch=real}
}

test('live lookup prefers the airline schedule over the callsign listing', async () => {
 const restore=stubFetch()
 try {
  const d=await (await flight('N909DN',async()=>({state:'ok',schedule:sched}))).json()
  assert.equal(d.routeSource,'aerodatabox');assert.equal(d.route.to.iata_code,'MIA');assert.equal(d.route.number,'DL1514')
  assert.equal(d.schedule.status,'EnRoute');assert.equal(d.scheduleState,'ok')
 } finally { restore() }
})

test('live lookup falls back to ADSBdb when the schedule has no leg in progress', async () => {
 const restore=stubFetch()
 try {
  const d=await (await flight('N909DN',async()=>({state:'ok',schedule:{...sched,phase:'last'}}))).json()
  assert.equal(d.routeSource,'adsbdb');assert.equal(d.route.to.iata_code,'PBI');assert.equal(d.schedule.phase,'last')
  const n=await (await flight('N909DN',async()=>({state:'nokey',schedule:null}))).json()
  assert.equal(n.routeSource,'adsbdb');assert.equal(n.scheduleState,'nokey');assert.equal(n.schedule,null)
  const none=await (await flight('N909DN')).json()
  assert.equal(none.routeSource,'adsbdb')
 } finally { restore() }
})
