"""Build British National Grid terrain tiles from the EA 1m bare-earth WCS.
Requires numpy, rasterio and scipy. All grid indices increase east and north.
"""
import argparse
import time
from io import BytesIO
import base64
import json
from pathlib import Path
from subprocess import check_output

import numpy as np
import rasterio
from rasterio.windows import from_bounds
from scipy.ndimage import gaussian_filter

URL = ("https://environment.data.gov.uk/spatialdata/lidar-composite-digital-terrain-model-dtm-1m/"
       "wcs?service=WCS&version=2.0.1&request=GetCoverage&CoverageId="
       "13787b9a-26a4-4775-8523-806d13af58fc__Lidar_Composite_Elevation_DTM_1m&format=image/tiff")
SIZE, STEP, SIGMA = 250, 5, 5
# A neighbour on each side for cubic interpolation, plus full filter support.
PAD = STEP + 4 * SIGMA + 1


def encode(src, e, n):
    window = from_bounds(e-PAD, n-PAD, e+SIZE+PAD, n+SIZE+PAD, src.transform)
    data = src.read(1, window=window, masked=True)
    if (data.shape != (SIZE+2*PAD,)*2 or np.ma.is_masked(data)
            or not np.isfinite(data).all()):
        raise ValueError(f"Incomplete ground coverage at {e}, {n}")
    # GeoTIFF values are pixel-centred. Average the four neighbours at each
    # exact grid intersection. Work in float64 before quantising to cm.
    smooth = gaussian_filter(data.data[::-1].astype(float), SIGMA)
    ix = np.arange(PAD-STEP, PAD+SIZE+STEP+1, STEP)
    grid = sum(smooth[np.ix_(ix+i, ix+j)] for i in (-1, 0) for j in (-1, 0)) / 4
    cm = np.rint(grid * 100).astype(np.int32)
    low = int(cm.min())
    if cm.max() - low > 65535:
        raise ValueError("Tile exceeds 655 m of relief")
    payload = base64.b64encode((cm-low).astype('<u2').tobytes()).decode()
    return [e, n, low, payload]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--map', type=Path, default=Path('src/coventry.json'))
    destination = parser.add_mutually_exclusive_group()
    destination.add_argument('--output', type=Path, default=Path('.checks/elevation.json'))
    destination.add_argument('--tile-dir', type=Path,
                             help="Write separate E-N tiles and index.json for streaming")
    parser.add_argument('--raster', type=Path, help="Local 1m GeoTIFF or mosaic VRT with overlap")
    parser.add_argument('--resume', action='store_true', help='Reuse already downloaded blocks from this run')
    args = parser.parse_args()
    district = json.loads(args.map.read_text())
    if district['crs'] != 'EPSG:27700':
        raise ValueError("Expected map bounds in EPSG:27700")
    if args.tile_dir:
        args.tile_dir.mkdir(parents=True, exist_ok=True)
    x, y = district['origin']
    def span(lo, hi):
        return range((lo-110)//SIZE*SIZE, hi+110, SIZE)
    east = span(x, x+district['width'])
    north = span(y-district['height'], y)
    pack = dict(crs=district['crs'], datum='ODN', source=URL, size=SIZE, step=STEP,
                sigma=SIGMA, tiles=[])
    count = 0
    if args.tile_dir:
        pack['files'] = []
    # Limit downloads and input memory to a small block regardless of city size.
    for i in range(0, len(east), 5):
        for j in range(0, len(north), 5):
            es, ns = east[i:i+5], north[j:j+5]
            if args.tile_dir and args.resume:
                files = [f'{e}-{n}.json' for e in es for n in ns]
                if all((args.tile_dir / f).is_file() for f in files):
                    pack['files'].extend(files)
                    count += len(files)
                    continue
            path = args.raster
            if not path:
                url = (f"{URL}&subset=E({es[0]-PAD},{es[-1]+SIZE+PAD})"
                       f"&subset=N({ns[0]-PAD},{ns[-1]+SIZE+PAD})")
                time.sleep(1.5)
                path = BytesIO(check_output([
                    "curl", "-fsSL", "--retry", "4", "--retry-delay", "6", "--max-time", "180", url
                ]))
            with rasterio.open(path) as src:
                if (src.crs.to_epsg() != 27700 or src.res != (1, 1)
                        or any(v % 1 for v in src.bounds) or src.transform.e != -1):
                    raise ValueError("Expected north-up 1m EPSG:27700 data on whole metre boundaries")
                for e in es:
                    for n in ns:
                        tile = encode(src, e, n)
                        count += 1
                        if args.tile_dir:
                            name = f'{e}-{n}.json'
                            (args.tile_dir / name).write_text(json.dumps(tile))
                            pack['files'].append(name)
                        else:
                            pack['tiles'].append(tile)
    output = args.tile_dir / 'index.json' if args.tile_dir else args.output
    output.write_text(json.dumps(pack, separators=(',', ':')) + '\n')
    print(f"{count} tiles written to {output}")


if __name__ == '__main__':
    main()
