// Airline names from the bundled ICAO code list. Until it loads, name() returns the code and fromCallsign() returns null.
;(()=>{
let table=null
const A=globalThis.TailbookAirlines={
 name:code=>TailbookHome.airlineName(code,table),
 fromCallsign:call=>TailbookHome.airlineFromCallsign(call,table)
}
A.ready=fetch('/airlines.json').then(r=>r.ok?r.json():{}).catch(()=>({})).then(t=>(table=t))
})()
