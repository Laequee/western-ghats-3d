import math, os, urllib.request, concurrent.futures as cf, sys
Z=9; W,E,S,N=72.5,84.5,7.8,22.8
td=sys.argv[1]
def tx(lon): return (lon+180)/360*2**Z
def ty(lat): r=math.radians(lat); return (1-math.log(math.tan(r)+1/math.cos(r))/math.pi)/2*2**Z
jobs=[(x,y) for x in range(int(tx(W)),int(tx(E))+1) for y in range(int(ty(N)),int(ty(S))+1)]
def get(j):
  x,y=j; p=os.path.join(td,f'{x}_{y}.png')
  if os.path.exists(p) and os.path.getsize(p)>1000: return 0
  for a in range(8):
    try:
      urllib.request.urlretrieve(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{Z}/{x}/{y}.png',p+'.part'); os.replace(p+'.part',p); return 1
    except Exception as e: pass
  return -1
with cf.ThreadPoolExecutor(12) as ex: r=list(ex.map(get,jobs))
print(len(jobs),'tiles; new',r.count(1),'failed',r.count(-1))
