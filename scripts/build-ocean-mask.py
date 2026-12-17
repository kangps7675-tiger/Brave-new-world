"""바다 반사광용 육지·바다 격자를 굽는다. 입력은 public/data/landing-land-110m.json(Natural Earth 110m 육지).
출력은 src/lib/oceanMaskData.ts: 0.5도 격자(720x360)를 1비트로 묶어 base64로 싣는다. 1이 육지."""
import base64, json, sys
from PIL import Image, ImageDraw

W, H = 720, 360
SRC = "public/data/landing-land-110m.json"
OUT = "src/lib/oceanMaskData.ts"

d = json.load(open(SRC))
img = Image.new("L", (W, H), 0)
dr = ImageDraw.Draw(img)

def px(lon, lat):
    return ((lon + 180) / 360 * W, (90 - lat) / 180 * H)

count = 0
for f in d["features"]:
    g = f["geometry"]
    polys = g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]
    for poly in polys:
        for i, ring in enumerate(poly):
            dr.polygon([px(x, y) for x, y in ring], fill=255 if i == 0 else 0)
        count += 1
assert count > 50, count

bits = bytearray((W * H + 7) // 8)
data = img.load()
land = 0
for y in range(H):
    for x in range(W):
        if data[x, y]:
            n = y * W + x
            bits[n >> 3] |= 1 << (n & 7)
            land += 1
frac = land / (W * H)
assert 0.2 < frac < 0.4, frac
b64 = base64.b64encode(bytes(bits)).decode()
with open(OUT, "w") as fh:
    fh.write("/* scripts/build-ocean-mask.py가 만든다. 직접 고치지 않는다. */\n")
    fh.write(f"export const OCEAN_MASK_WIDTH = {W};\nexport const OCEAN_MASK_HEIGHT = {H};\n")
    fh.write(f'export const OCEAN_MASK_LAND_BASE64 =\n  "{b64}";\n')
print("polys", count, "land frac", round(frac, 3), "bytes", len(b64))
