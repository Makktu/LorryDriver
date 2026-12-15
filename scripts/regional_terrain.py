"""Blend Coventry's existing 5 m samples into OS Terrain 50 (SP square)."""
import base64, io, json, sys, zipfile
from pathlib import Path
import numpy as np
from scipy.ndimage import map_coordinates
source=Path('.checks/region-tiles')
dest=Path('.checks/regional-tiles')
dest.mkdir(exist_ok=True)
meta=json.loads((source/'index.json').read_text())
grid=np.full((800,800),np.nan)
with zipfile.ZipFile(sys.argv[1]) as archive:
    for name in archive.namelist():
        if not name.lower().startswith('data/sp/sp'): continue
        i,j=map(int,Path(name).name[2:4])
        if not (2<=i<=5 and 6<=j<=9): continue
        with zipfile.ZipFile(io.BytesIO(archive.read(name))) as tile:
            data=tile.read(next(n for n in tile.namelist() if n.lower().endswith('.asc')))
            grid[(j-6)*200:(j-5)*200,(i-2)*200:(i-1)*200]=np.loadtxt(io.BytesIO(data),skiprows=5)[::-1]
assert np.isfinite(grid).all()
# Convert cell centres to shared corners once.
coarse=np.rint(100*map_coordinates(grid,np.mgrid[:800,:800]-.5,mode='nearest'))
files=[]
for e in range(425750,456250,250):
    for n in range(260750,297250,250):
        f=f'{e}-{n}.json'
        files.append(f)
        i,j=(e-420000)//50,(n-260000)//50
        a=coarse[j-1:j+7,i-1:i+7]
        low=int(a.min())
        payload=base64.b64encode((a-low).astype('<u2')).decode()
        tile=[e,n,low,payload,50]
        if (source/f).exists():
            lidar=json.loads((source/f).read_text())
            # Retain both grids along the perimeter to blend heights and
            # derivatives continuously before applying road corrections.
            if e==439750 or n in (273500,285750):
                lidar.extend([5,tile[2:]])
            tile=lidar
        (dest/f).write_text(json.dumps(tile))
meta['lidarBounds']=[425750,273500,440000,286000]
meta.update(files=files,regional='OS Terrain 50 • Contains OS data © Crown copyright and database right 2026')
(dest/'index.json').write_text(json.dumps(meta))
print(len(files),'terrain tiles')
