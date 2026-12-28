# python3 mappa.py cielo/mappa.webp FOLDER  (FOLDER: ne_10m_land, _lakes, _urban_areas, _roads .json from github.com/nvkelso/natural-earth-vector, and the towns as city.json)
# finer map of the strip flown over: 136 x 68 degrees, 4096 x 2048. Natural Earth, public domain.
import json,sys,numpy as np
from PIL import Image,ImageDraw,ImageFilter
D=sys.argv[2]+'/'; W,H=4096,2048; X0,Y1,K=-30.,72.,4096/136.
P=lambda r:[((x-X0)*K,(Y1-y)*K) for x,y,*_ in r]
def near(r): xs=[q[0] for q in r]; ys=[q[1] for q in r]; return max(xs)>X0-1 and min(xs)<X0+137 and max(ys)>3 and min(ys)<73
def geo(f,kind):
    for q in json.load(open(D+f))['features']:
        g=q['geometry']
        if not g: continue
        for p in ([g['coordinates']] if g['type']==kind else g['coordinates']): yield q['properties'],p
land=Image.new('L',(W,H),0); d=ImageDraw.Draw(land)
for f,v in (('ne_10m_land.json',255),('ne_10m_lakes.json',0)):
    for _,p in geo(f,'Polygon'):
        if near(p[0]) and len(p[0])>2:
            d.polygon(P(p[0]),fill=v)
            for h in p[1:]: d.polygon(P(h),fill=255-v)
urb=Image.new('L',(W,H),0); d=ImageDraw.Draw(urb)
for _,p in geo('ne_10m_urban_areas.json','Polygon'):
    if near(p[0]) and len(p[0])>2: d.polygon(P(p[0]),fill=255)
road=Image.new('L',(W,H),0); d=ImageDraw.Draw(road)
for q,p in geo('ne_10m_roads.json','LineString'):
    if len(p)>1 and near(p): d.line(P(p),fill=150 if 'Major' in (q.get('type') or '') or 'Beltway' in (q.get('type') or '') else 70,width=1)
a=lambda i:np.asarray(i,np.float32)/255; B=lambda i,s:a(i.filter(ImageFilter.GaussianBlur(s)))
rng=np.random.default_rng(3); L=np.zeros((H,W),np.float32)
for q in json.load(open(D+'city.json'))['features']:
    x,y=q['geometry']['coordinates'][:2]
    if not(X0<x<X0+136 and 4<y<72): continue
    pop=max(1,q['properties'].get('pop_max') or 1); k=min(1.,(pop/8e6)**.45); s=1+11*k; n=int(4+260*k*k+30*k)
    X=np.clip(((x-X0)*K+rng.normal(0,s/max(.3,np.cos(np.radians(y))),n)).astype(int),0,W-1); Y=np.clip(((Y1-y)*K+rng.normal(0,s,n)).astype(int),0,H-1); np.add.at(L,(Y,X),.3+.7*rng.random(n))
m=a(land); den=np.clip(B(urb,7)*1.6,0,1); r=a(road)*(.25+.75*np.clip(den*2.5,0,1)); grain=rng.random((H,W)).astype(np.float32)
G=a(urb)*(.45+.55*grain)+np.clip(L,0,1.2)*.8+r*(.35+.65*grain)*.8; G=np.clip(G,0,1.5)
g=np.asarray(Image.fromarray((np.clip(G,0,1)*255).astype('uint8')).filter(ImageFilter.GaussianBlur(2.2)),np.float32)/255
G=np.clip(G*.72+g*.7,0,1)*(m>.3)
Image.merge('RGB',(land.filter(ImageFilter.GaussianBlur(.6)),Image.fromarray((G*255).astype('uint8')),Image.new('L',(W,H),0))).save(sys.argv[1],quality=78,method=5)
