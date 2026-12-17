"""Extract signed limits, lane information and road control nodes from the map PBF."""
import json,sys,osmium
from collections import Counter
from pyproj import Transformer
m=json.load(open('.checks/coventry.json'))
ways={r[0] for r in m['roads']}
points={tuple(p) for r in m['roads'] for p in r[5]}
grid=Transformer.from_crs(4326,27700,always_xy=True)
nodes=[]
attributes={}
class Rules(osmium.SimpleHandler):
    def node(self,n):
        t=n.tags
        kind=t.get('highway')
        if kind=='crossing':
            if t.get('crossing')=='traffic_signals' or t.get('crossing:signals')=='yes':kind='traffic_signals'
            elif t.get('crossing')=='zebra' or t.get('crossing_ref')=='zebra':kind='zebra'
            else:return
        if kind not in ('traffic_signals','mini_roundabout','give_way','stop','zebra'):return
        # Keep what a signal guards: a junction, a push-button crossing (and
        # its type, for pelican flashing amber) or an emergency access.
        use=''
        if kind=='traffic_signals':
            ref=t.get('crossing_ref','')
            if t.get('traffic_signals')=='emergency':use='emergency'
            elif t.get('highway')=='crossing' or t.get('crossing','no')!='no' or t.get('traffic_signals') in ('pedestrian_crossing','crossing') or ref:
                use=ref if ref in ('pelican','puffin','toucan','pegasus') else 'crossing'
        x,y=grid.transform(n.location.lon,n.location.lat)
        p=(round(x-m['origin'][0],2),round(m['origin'][1]-y,2))
        if p in points:nodes.append([*p,kind,t.get('traffic_signals:direction',t.get('direction',''))]+([use] if use else []))
    def way(self,w):
        if w.id not in ways:return
        t=w.tags
        keys=('maxspeed','maxspeed:forward','maxspeed:backward','junction','lanes','lanes:forward','lanes:backward','turn:lanes','turn:lanes:forward','turn:lanes:backward','oneway')
        attrs={k:t[k] for k in keys if k in t and (k!='oneway' or t[k]=='-1')}
        if attrs:attributes[w.id]=attrs
for source in reversed(sys.argv[1:]): Rules().apply_file(source)
nodes=list(dict.fromkeys(tuple(n) for n in nodes))
print(Counter(n[2] for n in nodes),Counter(n[4] for n in nodes if len(n)>4),len(attributes))
json.dump(dict(ways=attributes,nodes=nodes),open('src/rules.json','w'),separators=(',',':'))
