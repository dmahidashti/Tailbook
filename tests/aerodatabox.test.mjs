import test from 'node:test'
import assert from 'node:assert/strict'
import {parseKey,endpoint,pickFlight,toSchedule,currentRoute,createSchedule} from '../worker/aerodatabox.mjs'

const port=(iata,icao,city,lat,lon)=>({iata,icao,name:city+' Intl',municipalityName:city,location:{lat,lon}})
const JFK=port('JFK','KJFK','New York',40.64,-73.78),MIA=port('MIA','KMIA','Miami',25.79,-80.29),ATL=port('ATL','KATL','Atlanta',33.64,-84.43)
const leg=(number,dep,arr,depUtc,arrUtc,extra={})=>({number,callSign:'DAL'+number.replace(/\D/g,''),status:'Expected',
 departure:{airport:dep,scheduledTime:{utc:depUtc+'Z',local:depUtc+'-05:00'}},
 arrival:{airport:arr,scheduledTime:{utc:arrUtc+'Z',local:arrUtc+'-05:00'}},
 aircraft:{reg:'N909DN',model:'Boeing 737-900'},airline:{name:'Delta Air Lines',iata:'DL',icao:'DAL'},...extra})
const now=Date.parse('2026-12-19T15:00:00Z')

test('parseKey reads a key and route, defaulting to rapidapi', () => {
 assert.deepEqual(parseKey('{"aerodatabox":{"key":" abc123 "}}'),{key:'abc123',via:'rapidapi'})
 assert.deepEqual(parseKey('{"aerodatabox":{"key":"k","via":"apimarket"}}'),{key:'k',via:'apimarket'})
 assert.equal(parseKey('{"aerodatabox":{"key":""}}'),null)
 assert.equal(parseKey('{"aerodatabox":{"key":"k","via":"elsewhere"}}'),null)
 assert.equal(parseKey('not json'),null)
 assert.equal(parseKey(null),null)
})

test('endpoint builds the request for each marketplace without leaking the key into the URL', () => {
 const r=endpoint({key:'secret',via:'rapidapi'},'N909DN')
 assert.equal(r.url,'https://aerodatabox.p.rapidapi.com/flights/reg/N909DN?withAircraftImage=false&withLocation=false')
 assert.deepEqual(r.headers,{'X-RapidAPI-Key':'secret','X-RapidAPI-Host':'aerodatabox.p.rapidapi.com',Accept:'application/json'})
 const m=endpoint({key:'secret',via:'apimarket'},'N909DN')
 assert.equal(m.url,'https://prod.api.market/api/v1/aedbx/aerodatabox/flights/reg/N909DN?withAircraftImage=false&withLocation=false')
 assert.equal(m.headers['x-magicapi-key'],'secret')
 assert.ok(!r.url.includes('secret')&&!m.url.includes('secret'))
})

test('pickFlight prefers the leg in progress', () => {
 const list=[leg('DL 1514',JFK,MIA,'2026-12-19 14:00','2026-12-19 17:10'),leg('DL 900',MIA,ATL,'2026-12-19 18:30','2026-12-19 20:20')]
 const p=pickFlight(list,now)
 assert.equal(p.phase,'current');assert.equal(p.flight.number,'DL 1514')
})

test('pickFlight uses revised and runway times when the schedule slipped', () => {
 const late=leg('DL 1514',JFK,MIA,'2026-12-19 12:00','2026-12-19 14:50')
 late.arrival.revisedTime={utc:'2026-12-19 15:40Z',local:'2026-12-19 10:40-05:00'}
 assert.equal(pickFlight([late],now).phase,'current')
 late.arrival.runwayTime={utc:'2026-12-19 14:55Z',local:'2026-12-19 09:55-05:00'}
 assert.equal(pickFlight([late],now).phase,'last')
})

test('pickFlight falls back to the last flown leg, then the next one, and skips cancellations', () => {
 const done=leg('DL 1',JFK,MIA,'2026-12-19 08:00','2026-12-19 11:00')
 const later=leg('DL 2',MIA,ATL,'2026-12-19 18:00','2026-12-19 20:00')
 assert.equal(pickFlight([later,done],now).flight.number,'DL 1')
 assert.equal(pickFlight([later,done],now).phase,'last')
 assert.equal(pickFlight([later],now).phase,'next')
 const gone=leg('DL 3',JFK,MIA,'2026-12-19 14:00','2026-12-19 17:00',{status:'Canceled'})
 assert.equal(pickFlight([gone,later],now).flight.number,'DL 2')
 assert.equal(pickFlight([],now),null)
 assert.equal(pickFlight(null,now),null)
})

test('pickFlight treats an en-route status as current even when times are missing', () => {
 const f=leg('DL 5',JFK,MIA,'2026-12-19 14:00','2026-12-19 17:00',{status:'EnRoute'})
 delete f.arrival.scheduledTime
 assert.equal(pickFlight([f],now).phase,'current')
})

test('toSchedule maps airports into the shape the live panel already reads', () => {
 const s=toSchedule(pickFlight([leg('DL 1514',JFK,MIA,'2026-12-19 14:00','2026-12-19 17:10')],now))
 assert.deepEqual(s.from,{iata_code:'JFK',icao_code:'KJFK',name:'New York Intl',municipality:'New York',latitude:40.64,longitude:-73.78})
 assert.equal(s.to.iata_code,'MIA')
 assert.equal(s.number,'DL1514');assert.equal(s.call,'DAL1514');assert.equal(s.phase,'current')
 assert.equal(s.airline,'Delta Air Lines');assert.equal(s.reg,'N909DN')
 assert.equal(s.departs.scheduled,'2026-12-19 14:00-05:00');assert.equal(s.arrives.scheduled,'2026-12-19 17:10-05:00')
 assert.equal(toSchedule(null),null)
})

test('currentRoute uses the schedule only for a leg in progress whose callsign agrees', () => {
 const s=toSchedule(pickFlight([leg('DL 1514',JFK,MIA,'2026-12-19 14:00','2026-12-19 17:10')],now))
 assert.equal(currentRoute(s,'DAL1514').to.iata_code,'MIA')
 assert.equal(currentRoute(s,'').number,'DL1514')
 assert.equal(currentRoute(s,'DAL2222'),null)
 assert.equal(currentRoute({...s,phase:'last'},'DAL1514'),null)
 assert.equal(currentRoute(null,'DAL1514'),null)
})

test('createSchedule caches answers, backs off after a refusal, and reports a missing key', async () => {
 let calls=0,clock=now,status=200,body=[leg('DL 1514',JFK,MIA,'2026-12-19 14:00','2026-12-19 17:10')]
 const fetch=async(url,opt)=>{calls++;assert.equal(opt.headers['X-RapidAPI-Key'],'k');return {ok:status===200,status,json:async()=>body}}
 let key={key:'k',via:'rapidapi'}
 const s=createSchedule({fetch,now:()=>clock,readKey:()=>key})
 assert.equal((await s('N909DN')).schedule.to.iata_code,'MIA')
 await s('N909DN');assert.equal(calls,1)
 clock+=11*60000;await s('N909DN');assert.equal(calls,2)
 status=429;clock+=11*60000
 assert.equal((await s('N909DN')).state,'limited')
 clock+=11*60000;assert.equal((await s('N909DN')).state,'limited');assert.equal(calls,3)
 status=204;clock+=31*60000
 assert.equal((await s('N909DN')).state,'none')
 key=null
 assert.equal((await s('N1')).state,'nokey');assert.equal(calls,4)
 clock+=11*60000;assert.equal((await s('N909DN')).state,'nokey')
})

test('createSchedule survives a network failure', async () => {
 const s=createSchedule({fetch:async()=>{throw new Error('offline')},now:()=>now,readKey:()=>({key:'k',via:'rapidapi'})})
 assert.equal((await s('N909DN')).state,'error')
})
