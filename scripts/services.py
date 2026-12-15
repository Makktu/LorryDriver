"""Extract fuel forecourts, through tracks and level crossings from regional PBFs."""
import json
import sys
from pathlib import Path
from collections import defaultdict
from math import dist
from shapely import get_parts, STRtree
import osmium
from shapely import LineString, Point, Polygon
from import_map import project, bounds

class Services(osmium.SimpleHandler):
    def __init__(self):
        super().__init__()
        self.stations = {}
        self.crossings = {}
        self.tracks = {}

    def node(self, n):
        rail = n.tags.get('railway') == 'level_crossing'
        if not rail and n.tags.get('amenity') != 'fuel':
            return
        p = project(n.location.lon, n.location.lat)
        if bounds.contains(Point(p)):
            if rail:
                self.crossings[n.id] = [p, dict(n.tags)]
            elif n.tags.get('fuel:diesel') != 'no':
                self.stations[n.id] = [p, n.tags.get('brand') or n.tags.get('name') or 'Diesel']

    def way(self, w):
        rail = w.tags.get('railway') == 'rail'
        if not rail and w.tags.get('amenity') != 'fuel':
            return
        if len(w.nodes) < 2 or not all(n.location.valid() for n in w.nodes):
            return
        pts = [project(n.lon, n.lat) for n in w.nodes]
        if rail:
            if w.tags.get('service') not in (None, 'spur') or w.tags.get('tunnel','no') != 'no' or w.tags.get('covered') == 'yes':
                return
            if bounds.intersects(LineString(pts)):
                self.tracks[w.id] = pts
        elif len(pts) > 2 and w.tags.get('fuel:diesel') != 'no':
            c = Polygon(pts).centroid
            if bounds.contains(c):
                self.stations[-w.id] = [[round(c.x,1),round(c.y,1)], w.tags.get('brand') or w.tags.get('name') or 'Diesel']

s = Services()
for source in sys.argv[1:]:
    s.apply_file(source, locations=True)

# Match the straightest continuations first at points. Use each section once,
# so two independently scheduled trains never share a stretch of track.

def routes(tracks):
    ends = defaultdict(list)
    lines = []
    for pts in tracks:
        for line in get_parts(LineString(pts).intersection(bounds)):
            if line.length < .1:
                continue
            path = list(line.simplify(.32).coords)
            for end in (0,-1):
                ends[path[end]].append((len(lines),end))
            lines.append(path)
    link = {}
    for pt, options in ends.items():
        def tangent(k):
            i, j = k
            q = lines[i][1 if j == 0 else -2]
            return [(b-a)/dist(pt,q) for a,b in zip(pt,q)]
        pairs = sorted((sum(a*b for a,b in zip(tangent(u), tangent(v))), u,v)
                       for u in options for v in options if u < v)
        for dot,u,v in pairs:
            if dot < -.86 and u not in link and v not in link:
                link[u],link[v] = v,u
    seen = set()
    for i in range(len(lines)):
        for j in (0,-1):
            k = (i,j)
            if k in link or i in seen:
                continue
            path = []
            while k and k[0] not in seen:
                idx,end = k
                seen.add(idx)
                pts = lines[idx] if end == 0 else lines[idx][::-1]
                path.extend(pts[1:] if path else pts)
                k = link.get((idx,-1-end))
            if LineString(path).length > 750:
                yield [[round(x,2),round(z,2)] for x,z in path]

def left_running(paths):
    # Prefer the left-hand line on paired tracks. Ignore isolated lines and
    # short ambiguous stretches through stations when deciding the direction.
    lines = [LineString(path) for path in paths]
    tree = STRtree(lines)
    for i, line in enumerate(lines):
        votes = 0
        for m in range(50, int(line.length), 130):
            p, q = line.interpolate(m), line.interpolate(m+1)
            candidates = tree.query(p, predicate="dwithin", distance=6)
            if len(candidates) != 2:
                continue
            other = lines[next(j for j in candidates if j != i)]
            r = other.interpolate(other.project(p))
            cross = (q.x-p.x)*(r.y-p.y)-(q.y-p.y)*(r.x-p.x)
            if abs(cross) > 2.5:
                votes += 1 if cross > 0 else -1
        if votes < 0:
            paths[i].reverse()
    return paths

data = dict(tracks=left_running(list(routes(s.tracks.values()))),
            barriers=[p for p,t in s.crossings.values() if t.get('crossing:barrier')=='double_half'],
            sites=list(s.stations.values()))
Path('src/services.json').write_text(json.dumps(data,separators=(',',':')))
print(len(data['tracks']), 'lines')
