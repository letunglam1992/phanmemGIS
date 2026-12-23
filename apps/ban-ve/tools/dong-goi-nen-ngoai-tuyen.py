"""Dựng gói nền ngoại tuyến toàn tỉnh (.gisnen): ảnh Sentinel-2 L2A 10 m và ô độ cao, dùng khi không có mạng.
Nguồn mở, không cần khóa:
- Ảnh: Sentinel-2 L2A COG (AWS Open Data, bucket sentinel-cogs), dữ liệu Copernicus, được dùng và phân phối lại khi ghi nguồn.
- Độ cao: Terrain Tiles (Tilezen, AWS Open Data).
Cách dùng: python3 dong-goi-nen-ngoai-tuyen.py <ranh-75-xa.geojson> <tệp ra.gisnen> [--thu lon,lat]
Ghép ảnh: mỗi điểm lấy trung vị của tối đa SO_NGAY ngày quang mây mùa khô, để loại mây mỏng, sương và bóng mây mà lớp phân loại SCL bỏ sót.
Tệp: "GISNEN1\n", 4 byte độ dài phần đầu (little endian), JSON, rồi các ô nối nhau. o: [loại, z, x, y, vị trí, độ dài].
"""
import concurrent.futures as cf, datetime, io, json, math, os, re, struct, sys, time, urllib.request
import numpy as np
from PIL import Image
from shapely.geometry import box, shape
from shapely.ops import unary_union
from shapely.prepared import prep
import rasterio
from rasterio.enums import Resampling
from rasterio.vrt import WarpedVRT
from rasterio.transform import from_bounds

S3 = "https://sentinel-cogs.s3.us-west-2.amazonaws.com/"
CAO = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/"
NGAY = ["2026-01-12", "2025-12-01", "2026-01-10", "2026-01-20", "2026-02-04", "2025-11-26", "2025-11-28", "2025-11-23", "2025-11-21", "2025-11-16", "2026-01-15", "2026-02-14"]
SO_NGAY = 7
MANH = ["48QTH", "48QTJ", "48QTK", "48QUH", "48QUJ", "48QUK", "48QVH", "48QVJ", "48QVK"]
Z_ANH, Z_DAU, Z_CAO, META, NOI = 14, 7, 12, 6, 0.03
R = 20037508.342789244
os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", CPL_VSIL_CURL_ALLOWED_EXTENSIONS=".tif", GDAL_HTTP_MAX_RETRY="5", GDAL_HTTP_RETRY_DELAY="2", GDAL_HTTP_MULTIRANGE="YES", GDAL_HTTP_MERGE_CONSECUTIVE_RANGES="YES", GDAL_CACHEMAX="512")

def tai(u):
    for i in range(5):
        try:
            return urllib.request.urlopen(u, timeout=60).read()
        except Exception as e:
            loi = e
            time.sleep(1 + 2 * i)
    raise loi

def cac_canh():
    def mot(a):
        m, n = a
        y, t, _ = n.split("-")
        goc = f"sentinel-s2-l2a-cogs/{m[:2]}/{m[2]}/{m[3:]}/{y}/{int(t)}/"
        ds = re.findall(r"<Prefix>([^<]*/S2[^<]*)/</Prefix>", tai(f"{S3}?list-type=2&delimiter=/&prefix={goc}").decode())
        return [(NGAY.index(n), p) for p in ds if f"_{n.replace('-', '')}_" in p]
    def mo_ta(a):
        h, p = a
        q = json.loads(tai(f"{S3}{p}/{p.split('/')[-1]}.json"))
        return h, p, box(*q["bbox"])
    with cf.ThreadPoolExecutor(16) as ex:
        ds = [x for r in ex.map(mot, [(m, n) for m in MANH for n in NGAY]) for x in r]
        return sorted(ex.map(mo_ta, ds), key=lambda c: (c[0], c[1]))

def khung(z, x, y, n=1):
    c = 2 * R / 2**z
    return -R + x * c, R - (y + n) * c, -R + (x + n) * c, R - y * c
def lonlat(z, x, y):
    return x / 2**z * 360 - 180, math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * y / 2**z))))
def o_wgs(z, x, y, n=1):
    a, b = lonlat(z, x, y), lonlat(z, x + n, y + n)
    return box(a[0], b[1], b[0], a[1])
def cac_o(vung, z):
    a, b, c, d = vung.bounds
    x = lambda lon: int((lon + 180) / 360 * 2**z)
    y = lambda lat: int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * 2**z)
    p = prep(vung)
    return [(i, j) for i in range(x(a), x(c) + 1) for j in range(y(d), y(b) + 1) if p.intersects(o_wgs(z, i, j))]

def doc(p, k, n):
    """Ảnh màu và mặt nạ dùng được của một cảnh trong khung k (EPSG:3857), n × n điểm."""
    def mo(ten, cach, lop):
        # khung ra đặt đúng ô bản đồ; ngoài phạm vi cảnh thì là 0
        with rasterio.open(f"/vsicurl/{S3}{p}/{ten}.tif") as f, WarpedVRT(f, crs="EPSG:3857", transform=from_bounds(*k, n, n), width=n, height=n, resampling=cach) as v:
            return v.read(lop)
    mau = mo("TCI", Resampling.bilinear, [1, 2, 3])
    lop = mo("SCL", Resampling.nearest, [1])[0]
    return mau, (mau.max(0) > 0) & ~np.isin(lop, (0, 1, 8, 9, 10))

def sang(a):
    """Tăng sáng để xem (ảnh gốc TCI rất tối ở vùng rừng); không dùng để phân tích phổ."""
    return (255 * np.clip(a / 255 * 1.25, 0, 1) ** 0.8).astype(np.uint8)

def jpg(a):
    b = io.BytesIO()
    Image.fromarray(a).save(b, "JPEG", quality=78, optimize=True, progressive=False)
    return b.getvalue()

def main():
    ranh = unary_union([shape(f["geometry"]).buffer(0) for f in json.load(open(sys.argv[1], encoding="utf8"))["features"]]).buffer(NOI)
    if "--thu" in sys.argv:
        lo, la = map(float, sys.argv[sys.argv.index("--thu") + 1].split(","))
        ranh = ranh.intersection(box(lo - 0.08, la - 0.08, lo + 0.08, la + 0.08))
    canh = cac_canh()
    print(len(canh), "cảnh", flush=True)
    o14 = set(cac_o(ranh, Z_ANH))
    nhom = sorted({(x // META * META, y // META * META) for x, y in o14})
    dung, thieu, anh, n = {}, 0, {}, META * 256
    def mot(g):
        k, w = khung(Z_ANH, *g, META), o_wgs(Z_ANH, *g, META)
        theo = {}
        for h, p, b in canh:
            if b.intersects(w): theo.setdefault(h, []).append(p)
        chong, du = [], np.zeros((3, n, n), np.uint8)
        for h in sorted(theo):
            m, ok = np.zeros((3, n, n), np.uint8), np.zeros((n, n), bool)
            for p in theo[h]:
                for lan in range(4):
                    try:
                        a, co = doc(p, k, n)
                        break
                    except rasterio.errors.RasterioError:
                        if lan == 3: raise
                        time.sleep(3)
                moi = co & ~ok
                m[:, moi] = a[:, moi]
                ok |= co
                trong = (du.max(0) == 0) & (a.max(0) > 0)
                du[:, trong] = a[:, trong]
            if ok.mean() > 0.02: chong.append((h, m, ok))
            if np.sum([c[2] for c in chong], 0).min(initial=99) >= SO_NGAY or len(chong) >= SO_NGAY + 2: break
        dem = np.sum([c[2] for c in chong], 0) if chong else np.zeros((n, n), int)
        # trung vị từng băng trên các ngày dùng được (số lẻ hoặc giá trị thấp hơn trong hai giá trị giữa: nghiêng về phía không mây)
        x = np.stack([np.where(c[2], c[1], 255) for c in chong]) if chong else du[None]
        x.sort(axis=0)
        vt = np.clip((dem - 1) // 2, 0, len(x) - 1)
        ra = np.take_along_axis(x, np.broadcast_to(vt, (1, 3, n, n)), 0)[0]
        ra[:, dem == 0] = du[:, dem == 0]
        return g, sang(ra.transpose(1, 2, 0)), int((dem == 0).sum()), [(NGAY[c[0]], int(c[2].sum())) for c in chong]
    t0 = time.time()
    with cf.ThreadPoolExecutor(8) as ex:
        for i, (g, a, con, ds) in enumerate(ex.map(mot, nhom)):
            thieu += con
            for d, s in ds: dung[d] = dung.get(d, 0) + s
            for dx in range(META):
                for dy in range(META):
                    if (g[0] + dx, g[1] + dy) in o14:
                        anh[(Z_ANH, g[0] + dx, g[1] + dy)] = a[dy * 256:dy * 256 + 256, dx * 256:dx * 256 + 256].copy()
            if i % 10 == 9: print(f"{i + 1}/{len(nhom)} khối, {time.time() - t0:.0f} s", flush=True)
    for z in range(Z_ANH - 1, Z_DAU - 1, -1):
        cha = {(x // 2, y // 2) for (zz, x, y) in anh if zz == z + 1}
        for x, y in cha:
            c = np.zeros((512, 512, 3), np.uint8)
            for i in (0, 1):
                for j in (0, 1):
                    q = anh.get((z + 1, x * 2 + i, y * 2 + j))
                    if q is not None: c[j * 256:j * 256 + 256, i * 256:i * 256 + 256] = q
            anh[(z, x, y)] = np.asarray(Image.fromarray(c).resize((256, 256), Image.BOX))
    khoi = [("anh", *k, jpg(a)) for k, a in sorted(anh.items())]
    def cao(k):
        a = np.asarray(Image.open(io.BytesIO(tai(f"{CAO}{k[0]}/{k[1]}/{k[2]}.png"))).convert("RGB")).astype(np.int64)
        # làm tròn 0,5 m để gói nhỏ hơn (dữ liệu gốc SRTM là số nguyên mét)
        v = np.rint((a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256) * 2).astype(np.int64)
        b = io.BytesIO()
        Image.fromarray(np.stack([v >> 9, (v >> 1) & 255, (v & 1) * 128], -1).astype(np.uint8)).save(b, "PNG", optimize=True)
        return ("cao", *k, b.getvalue())
    with cf.ThreadPoolExecutor(16) as ex:
        khoi += list(ex.map(cao, [(z, x, y) for z in range(Z_DAU, Z_CAO + 1) for x, y in cac_o(ranh, z)]))
    o, vt = [], 0
    for l, z, x, y, b in khoi:
        o.append([l, z, x, y, vt, len(b)]); vt += len(b)
    tong = sum(dung.values()) or 1
    dau = json.dumps({
        "ten": "Ảnh vệ tinh và độ cao toàn tỉnh Sơn La (dùng khi không có mạng)", "ngayTao": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.000Z"),
        "nguonAnh": "Có dữ liệu Copernicus Sentinel-2 đã xử lý (2025, 2026), ảnh 10 m", "nguonCao": "Độ cao: Terrain Tiles (Tilezen, AWS Open Data), nguồn SRTM lưới khoảng 30 m",
        "ngayChup": [[d, round(s / tong * 100, 2)] for d, s in sorted(dung.items(), key=lambda a: -a[1])], "zAnh": [Z_DAU, Z_ANH], "zCao": [Z_DAU, Z_CAO], "o": o}, ensure_ascii=False, separators=(",", ":")).encode()
    with open(sys.argv[2], "wb") as f:
        f.write(b"GISNEN1\n" + struct.pack("<I", len(dau)) + dau)
        for k in khoi: f.write(k[4])
    print("ô ảnh", len(anh), sum(len(k[4]) for k in khoi if k[0] == "anh") / 1e6, "MB; ô độ cao", sum(k[0] == "cao" for k in khoi), sum(len(k[4]) for k in khoi if k[0] == "cao") / 1e6, "MB")
    print("ngày chụp (%):", {d: round(s / tong * 100, 2) for d, s in dung.items()}, "; còn mây, thiếu (%):", round(thieu / (len(nhom) * n * n) * 100, 3))
main()
