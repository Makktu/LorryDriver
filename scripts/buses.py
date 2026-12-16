"""Index bus routes by OSM way and project the Coventry city boundary."""
import json
import sys
from pathlib import Path

import osmium
from shapely import LineString, MultiLineString
from shapely.ops import polygonize
from import_map import project

roads = {r[0] for r in json.loads(Path('src/coventry.json').read_text())['roads']}
ways = {}
routes = {}
sources = sys.argv[1:]
for source in sources:
    relations = osmium.FileProcessor(source).with_filter(
        osmium.filter.EntityFilter(osmium.osm.RELATION))
    for r in relations:
        if r.id == 162370:
            ways.update({m.ref: None for m in r.members if m.type == 'w' and m.role == 'outer'})
        if r.tags.get('route') != 'bus':
            continue
        ref = r.tags.get('ref')
        if not ref:
            continue
        if ref in ('1','7','9','15'):
            if r.id == 3986171:
                ref = 'H7'
            elif r.id in (19584725,19585128):
                ref = 'R9'
            elif ref == '1' or r.id == 7579973:
                continue
        if ref not in '3 6 6A 14 7 7A 8 9 11 12X 13 13A 15 17 17A 20 20A 21 22 22A 51 56 60 63 67A 703 82 85 85A 85B 86 87 148 U1 U2 X1 X6 X17 X18 X30 H7 R9'.split():
            continue
        ids = {m.ref for m in r.members if m.type == 'w' and m.ref in roads}
        if ids:
            routes.setdefault(ref,set()).update(ids)
for source in sources:
    if all(ways.values()) and ways:
        break
    for way in osmium.FileProcessor(source).with_locations().with_filter(
            osmium.filter.EntityFilter(osmium.osm.WAY)):
        if way.id in ways and all(n.location.valid() for n in way.nodes):
            ways[way.id] = LineString([project(n.lon,n.lat) for n in way.nodes])
city = max(polygonize(MultiLineString(list(ways.values()))),key=lambda p:p.area)
assert 90e6 < city.area < 110e6
outline = [[round(x), round(y)] for x,y in city.simplify(5).exterior.coords]
data = dict(city=outline, ways={k:sorted(v) for k,v in routes.items()})
Path('src/bus-routes.json').write_text(json.dumps(data,separators=(',',':')))
print(len(outline),len(routes),len(set.union(*routes.values())))
