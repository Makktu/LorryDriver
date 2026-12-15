"""Build Coventry's metre-based district from the Geofabrik West Midlands and Warwickshire PBFs.
Run from the project root. See README for dependencies, licence and source links.
"""
import argparse
import collections
import json
from pathlib import Path
import osmium
from pyproj import Transformer
from shapely import Polygon, box, LineString, get_parts

WEST, NORTH = 426000, 297000
WIDTH, HEIGHT = 30000, 36000
grid = Transformer.from_crs("EPSG:4326", "EPSG:27700", always_xy=True)
bounds = box(0, 0, WIDTH, HEIGHT)
# Stable junction names used for traffic circuits and the driving tests.
anchors = {
    599667152: 'start', 26094953: 'rem', 252733357: 'robin', 117543159:'school',
    26093688: 'glade', 252732031:'hub', 252733423:'dun', 252733390:'ave',
    252733373:'stret', 26094980:'care', 252729961:'may', 252729963:'mem',
    252730021:'mead', 252733416:'cross', 252733412:'knight', 260456500:'west',
    252729901:'loop', 252732053:'rise', 252731982:'bottom', 26093663:'bend',
    117543092:'wood', 1668960463:'middle', 252729928:'north',
}

def project(lon,lat):
    x,y = grid.transform(lon,lat)
    return (round(x-WEST,2),round(NORTH-y,2))

def read_ways(source):
    fp = osmium.FileProcessor(str(source)).with_locations().with_filter(
        osmium.filter.EntityFilter(osmium.osm.WAY))
    for w in fp:
        if len(w.nodes)<2: continue
        a = w.nodes[0]
        if (a.location.valid() and -1.67 < a.lon < -1.08 and 52.18 < a.lat < 52.60
                and all(n.location.valid() for n in w.nodes)):
            yield w.id,dict(w.tags),[(n.ref,n.lon,n.lat) for n in w.nodes]

# Landmark outlines split across multiple OSM ways. Negative IDs distinguish relations.
class City(osmium.SimpleHandler):
    def __init__(self, data):
        super().__init__()
        self.data=data
        data['places']=[]
        data['exits']={}
        data['junctions']={}
    def node(self,n):
        if n.tags.get('place') not in ('town','village','suburb','neighbourhood') and n.tags.get('highway')!='motorway_junction': return
        x,z=project(n.location.lon,n.location.lat)
        if n.tags.get('highway')=='motorway_junction':
            if 0<x<WIDTH and 0<z<HEIGHT and n.tags.get("ref"): self.data["junctions"][str(n.id)]=[n.tags["ref"],n.tags.get("name","")]
            if 6600<x<8100 and 17350<z<18650 and n.tags.get('ref'):
                self.data['exits'][str(n.id)]=n.tags['ref']
        elif 0<x<WIDTH and 0<z<HEIGHT and n.tags.get('name'):
            self.data['places'].append([n.tags['name'],x,z])
    def area(self,a):
        if a.from_way() or a.orig_id() not in (11528001,2071021,1832945,3727101): return
        for ring in a.outer_rings():
            points=[project(n.lon,n.lat) for n in ring][:-1]
            self.data['buildings'].append([-a.orig_id(),a.tags['building'],0,a.tags['name'],points])

def district(ways):
    refs={}
    buildings, green, streets = [], [], []
    for wid,t,ns in ways:
        p = [project(x,y) for _,x,y in ns]
        if 'building' in t or t.get('natural')=='wood' or t.get('leisure') in ('park','recreation_ground') or t.get('landuse') in ('forest','grass'):
            if len(p)<4 or p[0]!=p[-1]: continue
            poly=Polygon(p).buffer(0)
            if not bounds.intersects(poly): continue
            if 'building' in t:
                for part in get_parts(poly):
                    if part.area<3: continue
                    levels=t.get('building:levels','')
                    buildings.append([wid,t['building'],int(levels) if levels.isdigit() else 0,
                        t.get('name',''),list(part.exterior.coords)[:-1]])
            else:
                for part in get_parts(poly.intersection(bounds)):
                    if part.area>12:
                        green.append([t.get('name',''),t.get('natural')=='wood' or t.get('landuse')=='forest',
                            [(round(x,2),round(z,2)) for x,z in part.exterior.coords[:-1]]])
        kind=t.get('highway')
        if kind not in ('motorway','motorway_link','trunk','trunk_link','primary','secondary','primary_link','secondary_link','tertiary','tertiary_link','residential','unclassified','living_street'): continue
        if t.get('access') in ('no','private') or t.get('motor_vehicle') in ('no','private') or t.get('area')=='yes': continue
        if not bounds.intersects(LineString(p)): continue
        name=(t.get('name') or t.get('ref') or ('Roundabout' if t.get('junction')=='roundabout' else 'Link road')).replace("St James' Lane","St James Lane")
        single=kind=='motorway' or t.get('oneway') in ('yes','1','true','-1') or (t.get('junction') in ('roundabout','circular') and t.get('oneway')!='no')
        if t.get('oneway')=='-1': ns=ns[::-1]; p=p[::-1]
        width=8.6 if name=='St James Lane' else 8 if kind in ('primary','secondary','tertiary') else 7.4 if name in (
            'Robin Hood Road','Stretton Avenue','Dunsmore Avenue','Yarningale Road','Meadfoot Road',
            'Middle Ride','Chace Avenue','Wroxall Drive','Knightlow Avenue','Mary Slessor Street') else 5.8
        if single: width=6.3 if kind in ('primary','secondary','tertiary') else 4.6
        if kind=='trunk': width=7.4 if single else 8.6
        if kind=='trunk_link': width=5.2 if single else 7.4
        if kind in ('motorway','motorway_link'):
            lanes=int(t.get('lanes',3 if kind=='motorway' else 1))
            width=3.65*lanes+0.7
        if t.get("ref"): refs[wid]=t["ref"]
        streets.append((wid,name,width,[k for k,x,z in ns],p,single))
    # Split only on shared OSM nodes. A visual intersection need not be a navigable junction.
    count=collections.Counter(n for _,_,_,ids,_,_ in streets for n in ids)
    roads=[]
    for wid,name,width,ids,pts,single in streets:
        first=0
        for j,k in enumerate(ids[1:],1):
            if j<len(ids)-1 and count[k]==1 and k not in anchors and not (ids[0]==ids[-1] and j==len(ids)//2): continue
            u,v=ids[first],ids[j]
            points=pts[first:j+1]
            first=j
            if u==v or LineString(points).length<.2 or not bounds.covers(LineString(points)): continue
            roads.append([wid,name,width,anchors.get(u,str(u)),anchors.get(v,str(v)),points,single])
    # Keep the strongly connected network so every offered return trip works.
    def reachable(reverse):
        adj=collections.defaultdict(list)
        for _,_,_,u,v,_,single in roads:
            if reverse: u,v=v,u
            adj[u].append(v)
            if not single: adj[v].append(u)
        found={'start'}
        todo=['start']
        while todo:
            for v in adj[todo.pop()]:
                if v not in found:
                    found.add(v)
                    todo.append(v)
        return found
    connected=reachable(True)&reachable(False)
    roads=[r for r in roads if r[3] in connected and r[4] in connected]
    return dict(crs='EPSG:27700',origin=[WEST,NORTH],width=WIDTH,height=HEIGHT,
                refs=refs,roads=roads,buildings=buildings,green=green)

if __name__=='__main__':
    cmd=argparse.ArgumentParser(description=__doc__)
    cmd.add_argument('source',type=Path,nargs='+')
    args=cmd.parse_args()
    Path('.checks').mkdir(exist_ok=True)
    with osmium.io.Reader(str(args.source[0])) as reader:
        timestamp=reader.header().get('osmosis_replication_timestamp')
    def unique():
        seen=set()
        for source in args.source:
            for row in read_ways(source):
                if row[0] not in seen:
                    seen.add(row[0])
                    yield row
    data=district(unique())
    city=City(data)
    for source in args.source: city.apply_file(str(source))
    data['places']=list(dict.fromkeys(tuple(p) for p in data['places']))
    data.update(timestamp=timestamp,credit='© OpenStreetMap contributors • ODbL 1.0 • https://www.openstreetmap.org/copyright')
    assert len(data['buildings'])>1500 and len(data['roads'])>100, 'Check source coverage'
    Path('.checks/coventry.json').write_text(json.dumps(data,separators=(',',':'),ensure_ascii=False)+'\n')
    print(timestamp, len(data['buildings']), 'building outlines,',len(data['roads']),'road sections')
