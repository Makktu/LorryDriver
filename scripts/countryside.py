"""Clip OSM countryside to the existing metric terrain tiles. Run after pack.js."""
import collections, gzip, json, math, sys
from pathlib import Path
import osmium
from shapely import Polygon, LineString, box, STRtree, union_all, clip_by_rect
from shapely.ops import polygonize, split
from import_map import project, bounds

# Draw the true outline where one exists, keeping centre lines for small rivers
# and unbanked canals. Widths here are full widths, in metres.
def line_kind(tags):
    if tags.get('tunnel','no')!='no' or tags.get('covered')=='yes':return
    if tags.get('railway')=='rail':
        return 'rail', int(tags.get('bridge','no')!='no') + 2*int(tags.get('electrified')=='contact_line')
    if tags.get('barrier')=='hedge':return 'hedge',1
    water=tags.get('waterway')
    if water in ('canal','river','stream'):
        try:width=float(tags['width'].split(' ')[0])
        except (KeyError,ValueError):width={'canal':10,'river':8,'stream':2.1}[water]
        return water, round(max(1,min(34,width)),1)

def area_kind(tags):
    land=tags.get('landuse')
    if 'building' in tags:return
    if land in ('farmland','meadow','farmyard','orchard','plant_nursery'):return land
    if tags.get('natural')=='water' or land in ('basin','reservoir') or tags.get('waterway')=='riverbank':return 'water'

class Extract(osmium.SimpleHandler):
    def __init__(self):
        super().__init__()
        self.features=[]
        self.seen=set()
    def add(self,key,kind,param,name,geom):
        if key in self.seen or not geom.intersects(bounds):return
        self.seen.add(key)
        self.features.append((key,kind,param,name,geom.intersection(bounds).simplify(.42)))
    def way(self,w):
        k=line_kind(w.tags)
        if not k or len(w.nodes)<2:return
        p=w.nodes[0]
        if not p.location.valid() or not(-1.72<p.lon<-1.02 and 52.16<p.lat<52.64):return
        if not all(n.location.valid() for n in w.nodes):return
        self.add(('l',w.id),*k,w.tags.get('name',''),LineString([project(n.lon,n.lat) for n in w.nodes]))
    def area(self,a):
        k=area_kind(a.tags)
        if not k:return
        for i,r in enumerate(a.outer_rings()):
            p=next(iter(r))
            if not(-1.72<p.lon<-1.02 and 52.16<p.lat<52.64):continue
            coords=lambda ring:[project(n.lon,n.lat) for n in ring]
            poly=Polygon(coords(r),[coords(h) for h in a.inner_rings(r)]).buffer(0)
            if poly.area>18:self.add(('a',a.id,i),k,a.orig_id(),a.tags.get('name',''),poly)


def parts(g,kind):
    if g.is_empty:return
    if g.geom_type==kind:yield g
    elif hasattr(g,'geoms'):
        for child in g.geoms:yield from parts(child,kind)

def parcels(poly,seed):
    # A large OSM landuse polygon can describe an entire agricultural district.
    # Split only inside that polygon, keeping the orientation of its long axis.
    if poly.area>135000:
        a,b,c,d,_=poly.minimum_rotated_rectangle.exterior.coords
        if math.dist(a,b)<math.dist(b,c):a,b,c,d=b,c,d,a
        fraction=.39+(seed*491%217)*.001
        x,y=(a[0]+(b[0]-a[0])*fraction,a[1]+(b[1]-a[1])*fraction)
        dx,dy=d[0]-a[0],d[1]-a[1]
        line=LineString([(x-dx,y-dy),(x+dx*2,y+dy*2)])
        pieces=split(poly,line).geoms
        if len(pieces)>1:
            for j,p in enumerate(pieces):
                if p.area>10:yield from parcels(p,seed*11+j+1)
            if seed%3:
                for edge in parts(poly.intersection(line),'LineString'):
                    if edge.length>70:yield 'edge',edge
            return
    yield 'crop',poly

def subdivide(poly,seed,hedges):
    # Polygonise with mapped hedgerows before inferring any internal boundary.
    edges=[poly.boundary]
    if poly.area>40000:
        for i in hedges.query(poly):
            edge=hedges.geometries[i]
            if edge.length>20:edges.append(edge.intersection(poly))
    if len(edges)==1:yield from parcels(poly,seed)
    else:
        for i,part in enumerate(polygonize(union_all(edges))):
            if part.area>10 and poly.covers(part.representative_point()):
                yield from parcels(part,seed+i)

size=250
folder=Path('public/coventry')
def write(path,payload):
    tmp=path.with_suffix('.tmp')
    tmp.write_bytes(gzip.compress(json.dumps(payload,separators=(',',':'),ensure_ascii=False).encode(),compresslevel=6,mtime=0))
    tmp.replace(path)

def pack(features,dates):
    manifest=json.loads(Path('src/coventry.json').read_text())['manifest']
    tiles=collections.defaultdict(list)
    overview=[]
    counts=collections.Counter()
    hedges=STRtree([g for _,k,_,_,g in features if k=='hedge'])
    def emit(kind,param,g):
        poly=g.geom_type=='Polygon'
        if g.is_empty or (not poly and g.length<.4):return
        counts[kind]+=1
        # A narrow apron preserves bank widths and anti-aliasing at tile edges.
        pad=2 if poly else (param/2+4 if kind in ('river','stream','canal') else 0)
        x,z,u,v=g.bounds
        for i in range(math.floor((x-pad)/size),math.floor((u+pad)/size)+1):
            for j in range(math.floor((z-pad)/size),math.floor((v+pad)/size)+1):
                X,Z=i*size,j*size
                def coords(r):return [[round(a-X,1),round(b-Z,1)] for a,b in r.coords]
                piece=clip_by_rect(g,X-pad,Z-pad,X+size+pad,Z+size+pad)
                for part in parts(piece,g.geom_type):
                    if poly:
                        points=[coords(r)[:-1] for r in [part.exterior,*part.interiors]]
                    else:points=coords(part)
                    tiles[f'{i},{j}'].append([kind,param,points])

    for _,k,p,name,g in features:
        if k in ('rail','river','canal','stream','hedge'):
            for line in parts(g,'LineString'):
                emit(k,p,line)
                if k in ('river','canal','rail') and line.length>2:
                    overview.append([k,name,[[round(x),round(z)] for x,z in line.simplify(3).coords]])
        else:
            for poly in parts(g,'Polygon'):
                if poly.area<10:continue
                if k!='farmland':
                    emit(k,p%997,poly)
                else:
                    for j,(kind,obj) in enumerate(subdivide(poly,p,hedges)):
                        emit(kind,(p+j*37)%997,obj)
    print('Clipped',counts,len(tiles),'tiles',flush=True)
    for key,file in manifest.items():
        path=folder/(file+'.bin')
        raw=gzip.decompress(path.read_bytes())
        if key not in tiles and b'"rural":' not in raw:continue
        payload=json.loads(raw)
        payload.pop('rural',None)
        if key in tiles:payload['rural']=tiles[key]
        write(path,payload)
    path=folder/'overview.bin'
    data=json.loads(gzip.decompress(path.read_bytes()))
    data.update(corridors=overview,ruralDates=dates)
    write(path,data)

if __name__=='__main__':
    if len(sys.argv)<2:raise SystemExit('Supply regional OSM PBF paths')
    f=Extract()
    dates=[]
    for source in sys.argv[1:]:
        with osmium.io.Reader(source) as reader:
            dates.append(reader.header().get('osmosis_replication_timestamp'))
        f.apply_file(source,locations=True)
    print(collections.Counter(k for _,k,*_ in f.features),flush=True)
    pack(f.features,dates)
