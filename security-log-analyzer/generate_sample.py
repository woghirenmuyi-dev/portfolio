import csv,random
from datetime import datetime,timedelta,timezone
from pathlib import Path
rng=random.Random(22); start=datetime(2026,1,1,tzinfo=timezone.utc); rows=[]
def add(seconds,ip,user,outcome):rows.append(((start+timedelta(seconds=seconds)).isoformat(),ip,user,outcome))
for i in range(984):add(i*12,f'192.0.2.{1+i%90}',f'user{i%30}', 'failure' if rng.random()<.03 else 'success')
for i in range(6):add(500+i*15,'198.51.100.10','alex','failure')
add(610,'198.51.100.10','alex','success')
for i in range(6):add(1000+i*15,'198.51.100.20',f'user{i}','failure')
for i in range(3):add(2000+i*400,'198.51.100.30','sam','failure')
path=Path(__file__).parent/'sample'/'auth.csv';path.parent.mkdir(exist_ok=True)
with path.open('w',newline='') as f:w=csv.writer(f);w.writerow(['timestamp','source_ip','username','outcome']);w.writerows(sorted(rows))
print(f'{len(rows)} synthetic events written to {path}')
