import math, os, sys, json, base64, glob
import numpy as np
from PIL import Image
Z=9; W,E,S,N=72.5,84.5,7.8,22.8
root=sys.argv[1]; td=os.path.join(root,'tiles9'); od=os.path.join(root,'data'); ned=os.path.join(root,'ne')
def tx(lon): return (np.asarray(lon)+180)/360*2**Z
def ty(lat): r=np.radians(np.asarray(lat)); return (1-np.log(np.tan(r)+1/np.cos(r))/np.pi)/2*2**Z
x0,x1=int(tx(W)),int(tx(E)); y0,y1=int(ty(N)),int(ty(S))
big=np.zeros(((y1-y0+1)*256,(x1-x0+1)*256),np.float32)
for x in range(x0,x1+1):
  for y in range(y0,y1+1):
    a=np.asarray(Image.open(os.path.join(td,f'{x}_{y}.png')).convert('RGB')).astype(np.float32)
    big[(y-y0)*256:(y-y0+1)*256,(x-x0)*256:(x-x0+1)*256]=a[:,:,0]*256+a[:,:,1]+a[:,:,2]/256-32768
def sample(lats,lons):
  px=(tx(lons)-x0)*256-0.5; py=(ty(lats)-y0)*256-0.5
  PX,PY=np.meshgrid(px,py)
  ix=np.clip(np.floor(PX).astype(int),0,big.shape[1]-2); iy=np.clip(np.floor(PY).astype(int),0,big.shape[0]-2)
  fx=PX-ix; fy=PY-iy
  r=(big[iy,ix]*(1-fx)+big[iy,ix+1]*fx)*(1-fy)+(big[iy+1,ix]*(1-fx)+big[iy+1,ix+1]*fx)*fy
  return np.clip(np.round(r),-500,3000).astype('<i2')
b64=lambda g:base64.b64encode(g.tobytes()).decode()
for f in glob.glob(os.path.join(od,'*.js')): os.remove(f)
# overview
ST=0.02
lons=W+np.arange(round((E-W)/ST)+1)*ST; lats=N-np.arange(round((N-S)/ST)+1)*ST
ov=sample(lats,lons)
# detail chunks
DS=0.004; n=int(round(1/DS))+1; chunks=[]
for la in range(int(math.floor(S)),int(math.ceil(N))):
  for lo in range(int(math.floor(W)),int(math.ceil(E))):
    if la<S-1 or lo<W-1: continue
    g=sample(la+1-np.arange(n)*DS, lo+np.arange(n)*DS)
    if g.max()<=2: continue
    k=f'{la}_{lo}'; chunks.append(k)
    open(os.path.join(od,f't_{k}.js'),'w').write(f'WG_TILE("{k}",{n},"{b64(g)}");\n')
open(os.path.join(od,'overview.js'),'w').write('window.WG_OVERVIEW='+json.dumps({'w':len(lons),'h':len(lats),'west':W,'east':E,'north':N,'south':S,'step':ST,'detailStep':DS,'detailN':n,'chunks':chunks,'z':b64(ov)})+';\n')
print('overview',ov.shape,int(ov.max()),'chunks',len(chunks))
# overlays
def inbox(c): return W-0.2<=c[0]<=E+0.2 and S-0.2<=c[1]<=N+0.2
def simplify(line,tol=0.006):
  out=[line[0]]
  for c in line[1:]:
    if abs(c[0]-out[-1][0])+abs(c[1]-out[-1][1])>=tol: out.append(c)
  if out[-1]!=line[-1]: out.append(line[-1])
  return [[round(c[0],4),round(c[1],4)] for c in out]
def lines_of(geom):
  t=geom['type'];c=geom['coordinates']
  if t=='LineString': return [c]
  if t=='MultiLineString': return c
  if t=='Polygon': return c
  if t=='MultiPolygon': return [r for p in c for r in p]
  return []
def clip(lines):
  res=[]
  for l in lines:
    seg=[]
    for c in l:
      if inbox(c): seg.append(c)
      else:
        if len(seg)>1: res.append(seg)
        seg=[]
    if len(seg)>1: res.append(seg)
  return [simplify(s) for s in res]
rivers={}
for f in json.load(open(os.path.join(ned,'ne_10m_rivers_lake_centerlines.geojson'),encoding='utf-8'))['features']:
  p=f['properties']; nm=(p.get('name_en') or p.get('name') or '').replace('\u0101','a').replace('\u012b','i')
  segs=clip(lines_of(f['geometry']))
  if segs: rivers.setdefault(nm,{'n':nm,'r':p.get('scalerank',9),'l':[]})['l']+=segs
states=[]
for f in json.load(open(os.path.join(ned,'ne_10m_admin_1_states_provinces_lines.geojson'),encoding='utf-8'))['features']:
  if f['properties'].get('ADM0_A3')!='IND': continue
  states+=clip(lines_of(f['geometry']))
lakes=[]
for f in json.load(open(os.path.join(ned,'ne_10m_lakes.geojson'),encoding='utf-8'))['features']:
  segs=clip(lines_of(f['geometry']))
  if segs: lakes.append({'n':f['properties'].get('name') or '','l':segs})
open(os.path.join(od,'overlay.js'),'w').write('window.WG_OVERLAY='+json.dumps({'rivers':list(rivers.values()),'states':states,'lakes':lakes},separators=(',',':'))+';\n')
print('rivers',len(rivers),sorted(rivers)[:60]); print('state segs',len(states),'lakes',[l['n'] for l in lakes])
