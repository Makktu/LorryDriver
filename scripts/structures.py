"""Run after profiles.js with the same OSM extract used to build the graph."""
import sys, json, collections, heapq, osmium
from shapely import LineString, STRtree, Polygon, get_parts, union_all

data=json.load(open('.checks/coventry.json'))
roads=data['roads']
ways={r[0] for r in roads}
tags={w.id:dict(w.tags) for source in reversed(sys.argv[1:]) for w in osmium.FileProcessor(source).with_filter(
    osmium.filter.EntityFilter(osmium.osm.WAY)) if w.id in ways}
lines=[LineString(r[5]) for r in roads]
index=STRtree(lines)
levels=[int(tags[r[0]].get('layer',0)) for r in roads]
base=json.load(open('.checks/base.json'))
links=collections.defaultdict(list)
floor={}
samples=[]
for i,(_,_,_,u,v,_,_) in enumerate(roads):
    n=len(base[i])-1
    ids=[u]+[(i,k) for k in range(1,n)]+[v]
    samples.append(ids)
    floor.update(zip(ids,base[i]))
    for a,b in zip(ids,ids[1:]):
        links[a].append((b,lines[i].length/n))
        links[b].append((a,lines[i].length/n))
# A road above a tunnel needs a deck even if the way itself is untagged.
crossings=[]
for i,line in enumerate(lines):
    for j in index.query(line,predicate='crosses'):
        j=int(j)
        if levels[i]<=levels[j]:continue
        for pt in get_parts(line.intersection(lines[j])):
            crossings.append([i,line.project(pt),j,lines[j].project(pt)])
def point(i,s):
    return samples[i][round(s/lines[i].length*(len(samples[i])-1))]
# Spread the minimum clearances along connected edges only. Use metres
# above datum so inclines are bounded even on steep natural terrain.
y=floor.copy()
for iteration in range(10):
    queue=[]
    serial=0
    for i,s,j,t in crossings:
        k=point(i,s)
        target=y[point(j,t)]+7.15
        if y[k]+.001<target:
            y[k]=target
            heapq.heappush(queue,(-target,serial,k))
            serial+=1
    if not queue:break
    while queue:
        neg,_,a=heapq.heappop(queue)
        if y[a]>-neg:continue
        for b,d in links[a]:
            minimum=y[a]-.061*d
            if y[b]<minimum:
                y[b]=minimum
                heapq.heappush(queue,(-minimum,serial,b))
                serial+=1
else:raise ValueError('Contradictory crossing levels')
# Round off approach and summit transitions without cutting into the ground.
active=[k for k in y if y[k]>floor[k]]
for _ in range(6):
    updates={}
    for a in active:
        near=links[a]
        avg=sum(y[b]/d for b,d in near)/sum(1/d for _,d in near)
        updates[a]=max(floor[a],(y[a]+avg)/2)
    y.update(updates)
profiles={i:[round((y[k]-floor[k])*1000) for k in ids] for i,ids in enumerate(samples) if any(y[k]>floor[k]+.0005 for k in ids)}
# Split just the lower storeys around a buffered carriageway. Keep overhead
# floors and a continuous soffit, even for a diagonal or curved passage.
passages={}
for wid,kind,levels_count,name,pts in data['buildings']:
    poly=Polygon(pts).buffer(0)
    cuts=[lines[j].buffer(roads[j][2]/2+1.35) for j in index.query(poly,predicate='dwithin',distance=7)
          if lines[j].distance(poly)<roads[j][2]/2+1.35]
    if not cuts:continue
    if not len(index.query(poly,predicate='intersects')):continue
    lower=poly.difference(union_all(cuts))
    passages[wid]=[[[round(x,2),round(z,2)] for x,z in part.exterior.coords[:-1]]
                   for part in get_parts(lower) if part.area>1]
out=dict(profiles=profiles,passages=passages,crossings=crossings,
         classes=[tags[r[0]]['highway'] for r in roads])
json.dump(out,open('src/structures.json','w'),separators=(',',':'))
print(len(crossings),len(profiles),len(passages),max(max(p) for p in profiles.values()))
