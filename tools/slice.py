"""Normalise the raw sprite sheet into a tightly cropped, evenly spaced sheet.
Usage: python tools/slice.py <input.png> assets/sprites.png
"""
import sys, json
import numpy as np
from PIL import Image

COLS, ROWS = 6, 4
src, dst = sys.argv[1], sys.argv[2]
rgba = np.asarray(Image.open(src).convert("RGBA")).copy()
# the source sheet is already transparent; just clear faint specks
rgba[rgba[..., 3] < 12] = 0

H, W = rgba.shape[:2]
cw, ch = W // COLS, H // ROWS

# union bounding box over every frame so all frames share one anchor
x0, y0, x1, y1 = cw, ch, 0, 0
for r in range(ROWS):
    for c in range(COLS):
        cell = rgba[r*ch:(r+1)*ch, c*cw:(c+1)*cw, 3]
        ys, xs = np.where(cell > 10)
        if len(xs):
            x0, x1 = min(x0, xs.min()), max(x1, xs.max())
            y0, y1 = min(y0, ys.min()), max(y1, ys.max())
pad = 4
x0, y0 = max(0, x0 - pad), max(0, y0 - pad)
x1, y1 = min(cw - 1, x1 + pad), min(ch - 1, y1 + pad)
fw, fh = x1 - x0 + 1, y1 - y0 + 1

sheet = np.zeros((fh * ROWS, fw * COLS, 4), np.uint8)
for r in range(ROWS):
    for c in range(COLS):
        cell = rgba[r*ch:(r+1)*ch, c*cw:(c+1)*cw]
        sheet[r*fh:(r+1)*fh, c*fw:(c+1)*fw] = cell[y0:y1+1, x0:x1+1]

Image.fromarray(sheet, "RGBA").save(dst)
meta = {"cols": COLS, "rows": ROWS, "frameWidth": int(fw), "frameHeight": int(fh), "frames": COLS * ROWS}
json.dump(meta, open(dst.replace(".png", ".json"), "w"), indent=2)
print(meta)
