"""Pipe the private GET response on stdin. Emit a proposed research request."""
import csv,sys,json,zipfile,io,urllib.request,collections,re,datetime,tempfile,shutil
from pathlib import Path
us=set(Path(__file__).with_name('us-airports.txt').read_text().split())
data=json.load(sys.stdin)
months=collections.defaultdict(dict)
hits=collections.defaultdict(list)
for f in data['flights']:
 if f['departure'] and not f['cancelled'] and not f.get('conflict') and not (f.get('details') or {}).get('AirTime') and {f['origin'],f['dest']}<=us:
  months[f['day'][:7]][f['day'],f['flight'],f['origin'],f['dest']]=f
for m,fl in months.items():
 url='https://transtats.bts.gov/PREZIP/On_Time_Marketing_Carrier_On_Time_Performance_Beginning_January_2018_'+m[:4]+'_'+str(int(m[5:]))+'.zip'
 # Stream each monthly ZIP to a temporary file instead of holding it all in memory.
 tmp=tempfile.TemporaryFile()
 try:
  with urllib.request.urlopen(url,timeout=120) as r:shutil.copyfileobj(r,tmp,1<<20)
  tmp.seek(0);z=zipfile.ZipFile(tmp)
 except Exception as exc:
  tmp.close();print(m,str(exc),file=sys.stderr);continue
 days={k[0].encode() for k in fl}
 with z.open(next(n for n in z.namelist() if n.endswith('.csv'))) as file:
  headers=[s.strip() for s in next(csv.reader([next(file).decode('utf-8-sig')]))]
  assert headers[5]=='FlightDate'
  for line in file:
   if line.split(b',',6)[5].strip(b'"') not in days:continue
   x=dict(zip(headers,next(csv.reader([line.decode()]))))
   f=fl.get((x['FlightDate'],x['IATA_Code_Marketing_Airline']+x['Flight_Number_Marketing_Airline'].lstrip('0'),x['Origin'],x['Dest']))
   if not f or float(x['Cancelled']) or float(x['Diverted']):continue
   t=x['Tail_Number']
   if not re.fullmatch('N[1-9][0-9A-Z]{0,4}',t) or (f['tail'] and f['tail']!=t):continue
   if not all(f[k][11:16].replace(':','')==x[v].replace('2400','0000') for k,v in [('departure','DepTime'),('arrival','ArrTime')]):continue
   details={k:x[k] for k in 'Operating_Airline Flight_Number_Operating_Airline WheelsOn WheelsOff AirTime Distance Tail_Number DepTime ArrTime'.split()}
   hits[f['id']].append(dict({k:f[k] for k in ['day','flight','origin','dest','id']},verified=True,tail=t,source=url,details=details,note='BTS date, route, marketing flight and both gate minutes matched.'))
 tmp.close()

print(json.dumps(dict(action='research',version=data['version'],rows=[a[0] for a in hits.values() if len(a)==1])))
