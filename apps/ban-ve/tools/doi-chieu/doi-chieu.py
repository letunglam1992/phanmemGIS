"""Phần 2 của bộ đối chiếu độc lập: tính lại bằng shapely (GEOS), PROJ; đọc lại tệp xuất bằng GDAL, ezdxf, openpyxl.
Không dùng dòng mã nào của phần mềm. Lệch quá ngưỡng thì thoát mã 1. Cài: pip install -r requirements.txt"""
import csv, json, math, re, sys, zipfile
import xml.etree.ElementTree as ET
import ezdxf, numpy as np, openpyxl, pyogrio, shapely
from pyproj import Transformer
from shapely.geometry import MultiPolygon, Polygon

D = sys.argv[1]
T = json.load(open(f"{D}/tinh.json", encoding="utf8"))
# Ngưỡng và lý do
NG_DT = 0.001      # m²: số thực 64 bit ở tọa độ cỡ 2,3 triệu m giữ được ~5e-10 m; giao cắt nhân với cạnh ~200 m còn dưới 1e-4 m²
NG_HE = 1e-4       # m: nhỏ hơn nhiều số lẻ 1 mm của bảng tọa độ; proj4js và PROJ cùng công thức, lệch đo được cỡ 1e-8 m
NG_TEP = {"dgn": 1e-4, "dxf": 1e-4, "dwg": 1e-6, "gpkg": 0, "shp": 0, "tab": 1e-3, "kml": 2e-8, "kmz": 2e-8, "geojson": 2e-9}
#   dgn: lưới 0,1 mm của tệp; dxf: ghi 4 số lẻ; tab: lưới nguyên theo khung của tệp; kml: 8 số lẻ độ (~1 mm); geojson: 9 số lẻ độ
hong, bang = [], []
def xet(muc, lech, ng, so, dv):
    dat = lech <= ng
    bang.append((muc, so, f"{lech:.2e} {dv}", f"{ng:g} {dv}", "đạt" if dat else "HỎNG"))
    if not dat: hong.append(muc)
def dung(muc, sai, so, vd=""):
    bang.append((muc, so, f"{sai} sai", "0 sai", "đạt" if not sai else "HỎNG"))
    if sai: hong.append(f"{muc} {vd}")

def hinh(ph): # quy tắc chẵn lẻ với vành tự cắt, như phần mềm công bố
    g = [shapely.make_valid(Polygon(p["toaDo"], p["lo"])) for p in ph]
    return shapely.union_all([shapely.multipolygons([q for q in shapely.get_parts(x) if q.geom_type == "Polygon"]) if x.geom_type != "Polygon" else x for x in g])

# 1. Diện tích, chồng lấn
c = T["cap"]; A = [hinh(x["a"]) for x in c]; B = [hinh(x["b"]) for x in c]
G = [shapely.intersection(a, b) for a, b in zip(A, B)]
xet("Diện tích từng vùng", max(abs(g.area - x[k]) for L, k in ((A, "dtA"), (B, "dtB")) for g, x in zip(L, c)), NG_DT, 2 * len(c), "m²")
for loai in dict.fromkeys(x["loai"] for x in c):
    i = [j for j, x in enumerate(c) if x["loai"] == loai]
    xet(f"Diện tích chồng: {loai}", max(abs(G[j].area - c[j]["chong"]) for j in i), NG_DT, len(i), "m²")
SA, SB = shapely.union_all(A), shapely.union_all(B)
xet("Tổng chồng, mỗi chỗ tính một lần", abs(shapely.intersection(SA, SB).area - T["khongTrung"]), NG_DT * 10, 1, "m²")
for ten, v in (("giao", shapely.intersection(SA, SB).area), ("tru", shapely.difference(SA, SB).area), ("gop", shapely.union_all([SA, SB]).area)):
    xet(f"Xử lý không gian: {dict(giao='giao hai lớp', tru='trừ', gop='gộp')[ten]}", abs(v - T["phep"][ten]), NG_DT * 10, 1, "m²")

# 2. Chuyển hệ tọa độ (PROJ)
def la_do(s): return "+proj=longlat" in s
lech = {True: 0.0, False: 0.0}; so = {True: 0, False: 0}
for d in T["doi"]:
    t = Transformer.from_crs(d["tu"], d["den"], always_xy=True)
    x, y = t.transform(*np.array(d["vao"]).T); r = np.array(d["ra"]).T
    k = (111_320 * np.cos(np.radians(r[1])), 110_600) if la_do(d["den"]) else (1, 1)
    chung = ("towgs84" in d["tu"]) == ("towgs84" in d["den"])
    lech[chung] = max(lech[chung], float(np.hypot((x - r[0]) * k[0], (y - r[1]) * k[1]).max())); so[chung] += len(x)
xet("Chuyển hệ cùng datum (đổi kinh tuyến trục, múi chiếu)", lech[True], NG_HE, so[True], "m")
xet("Chuyển hệ VN-2000 và WGS-84", lech[False], NG_HE, so[False], "m")

# 3. Đọc lại tệp xuất
def vanh_goc(ph): return [v for p in ph for v in [p["toaDo"], *p["lo"]]]
def xoay(v): # cùng vành nhưng khác đỉnh đầu, khác chiều: đưa về một dạng
    a = np.asarray(v, float)[:, :2]
    if len(a) > 1 and np.allclose(a[0], a[-1], atol=1e-7, rtol=0): a = a[:-1]
    return a
def lech_vanh(a, b):
    a, b = xoay(a), xoay(b)
    if len(a) != len(b): return math.inf
    return min(float(np.abs(a - np.roll(x, -s, 0)).max()) for x in (b, b[::-1]) for s in {int(k) for k in np.argsort(np.abs(x - a[0]).max(1))[:3]})
def lech_hinh(goc, doc):
    """Khớp từng vành của tệp với vành gốc gần nhất; thiếu hoặc thừa vành là lỗi."""
    goc, doc, m = list(goc), list(doc), 0.0
    if len(goc) != len(doc): return math.inf
    for v in goc:
        k = [lech_vanh(v, w) for w in doc]; i = int(np.argmin(k)); m = max(m, k[i]); doc.pop(i)
    return m
def vanh_shp(g):
    if g.geom_type in ("Polygon", "MultiPolygon"): return [list(r.coords) for p in shapely.get_parts(g) for r in (p.exterior, *p.interiors)]
    return [list(p.coords) for p in shapely.get_parts(g)]

X, W = T["xuat"], T["wgs"]; theo_ma = {x["tt"]["ma"]: i for i, x in enumerate(X)}
def bang_gis(dd, tep, cot_chu, goc, cot_ma="ma"):
    m, n, sai, thay = 0.0, 0, 0, set()
    for ten, _ in pyogrio.list_layers(tep):
        meta, _, geo, du = pyogrio.raw.read(tep, layer=ten); cot = list(meta["fields"]); g = shapely.from_wkb(geo)
        for j, h in enumerate(g):
            o = {k: du[i][j] for i, k in enumerate(cot)}; i = theo_ma[o[cot_ma]]; thay.add(i); n += 1
            m = max(m, lech_hinh([p for p in (vanh_goc(goc[i]))], vanh_shp(h)))
            t = X[i]
            dung_chu = (o.get("nhan") or o.get("Name")) == t["nhan"] and all(str(o[cot_chu.get(k, k)]) == str(v) for k, v in t["tt"].items())
            sai += not dung_chu
    xet(f"{dd}: tọa độ từng đỉnh", m, NG_TEP[dd], n, "độ" if dd in ("kml", "kmz", "geojson") else "m")
    dung(f"{dd}: đủ đối tượng, thuộc tính, chữ tiếng Việt", sai + len(X) - len(thay), len(X))
goc = [x["phan"] for x in X]
bang_gis("gpkg", f"{D}/ra.gpkg", {}, goc)
bang_gis("shp", f"/vsizip/{D}/ra_shp.zip", {"Chủ sử dụng": "Chu_su_dun"}, goc)
bang_gis("tab", f"/vsizip/{D}/ra_tab.zip", {"Chủ sử dụng": "Chu_su_dung"}, goc)
bang_gis("geojson", f"{D}/ra.geojson", {}, W)
KML = {"Chủ sử dụng": "Ch____s____d___ng"}  # tệp giữ đủ dấu, GDAL tự đổi tên cột khi đọc KML
bang_gis("kml", f"{D}/ra.kml", KML, W)
bang_gis("kmz", f"/vsizip/{D}/ra.kmz/{zipfile.ZipFile(f'{D}/ra.kmz').namelist()[0]}", KML, W)

NS = "{http://www.opengis.net/kml/2.2}"
def mau_kml(chu): # màu KML ghi aabbggrr
    r = ET.fromstring(chu); kieu = {k.get("id"): k.find(f"{NS}LineStyle/{NS}color") for k in r.iter(f"{NS}Style")}
    o = {p.find(f"{NS}name").text: (lambda c: f"#{c[6:8]}{c[4:6]}{c[2:4]}".lower())(kieu[p.find(f"{NS}styleUrl").text[1:]].text) for p in r.iter(f"{NS}Placemark")}
    return sum(o.get(x["nhan"]) != x["mau"].lower() for x in X if x["loai"] != "diem")
dung("kml: màu theo loại", mau_kml(open(f"{D}/ra.kml", encoding="utf8").read()), len(X) - 1)

def ve(dd, vanh, chu, mau):
    """Bản vẽ: không có bảng thuộc tính; so mọi vành, nét, nhãn và màu theo loại."""
    gv = [(v, x["mau"]) for x in X if x["loai"] != "diem" for v in vanh_goc(x["phan"])]
    khoa = lambda v: tuple(np.round(xoay(v).mean(0), 2)) + (len(xoay(v)),)
    o = {}
    for v, m in vanh: o.setdefault(khoa(v)[2], []).append((xoay(v).mean(0), v, m))
    m, sai_mau = 0.0, 0
    for v, mg in gv:
        t, ds = xoay(v).mean(0), o.get(len(xoay(v)), [])
        if not ds: m = math.inf; continue
        gan = [j for j in range(len(ds)) if np.abs(ds[j][0] - t).max() < 1] or [0] # lỗ và ranh ngoài có thể cùng tâm
        k = [lech_vanh(v, ds[j][1]) for j in gan]; _, _, mw = ds.pop(gan[int(np.argmin(k))]); m = max(m, min(k)); sai_mau += mw.lower() != mau(mg)
    xet(f"{dd}: tọa độ từng đỉnh", m, NG_TEP[dd], len(gv), "m")
    dung(f"{dd}: màu theo loại", sai_mau, len(gv))
    thieu = [x["nhan"] for x in X if x["nhan"] not in chu]
    dung(f"{dd}: nhãn tiếng Việt", len(thieu), len(X), str(thieu[:2]))
hex_ = lambda c: "#%02x%02x%02x" % tuple(c)
def aci(h): # bảng 255 màu của AutoCAD: màu gần nhất theo khoảng cách RGB
    r = [int(h[i:i + 2], 16) for i in (1, 3, 5)]
    return min((hex_(ezdxf.colors.aci2rgb(i)) for i in range(1, 256)), key=lambda c: sum((int(c[i:i + 2], 16) - q) ** 2 for i, q in zip((1, 3, 5), r)))
def dxf(tep):
    d = ezdxf.readfile(tep); v, chu = [], set()
    for e in d.modelspace():
        t = e.dxftype()
        if t == "POLYLINE": p = [tuple(q.dxf.location)[:2] for q in e.vertices]
        elif t == "LWPOLYLINE": p = [q[:2] for q in e.get_points()]
        else:
            if t == "TEXT": chu.add(re.sub(r"\\U\+([0-9A-F]{4})", lambda m: chr(int(m[1], 16)), e.dxf.text))  # cách AutoCAD ghi chữ Unicode
            elif t == "MTEXT": chu.add(e.plain_text())
            continue
        i = e.dxf.get("color", 256); i = d.layers.get(e.dxf.layer).color if i == 256 else i
        v.append((p, hex_(ezdxf.colors.aci2rgb(i))))
    return v, chu
ve("dxf", *dxf(f"{D}/ra.dxf"), aci)
ve("dwg", *dxf(f"{D}/dwg-doc-lai.dxf"), aci)
meta, _, geo, du = pyogrio.raw.read(f"{D}/ra.dgn", encoding="ISO-8859-1"); cot = list(meta["fields"]); g = shapely.from_wkb(geo)
# GDAL không giải mã chữ Unicode của DGN V7: tìm thẳng chuỗi byte (0xFF 0xFD rồi UTF-16) trong tệp
tho = open(f"{D}/ra.dgn", "rb").read()
v, chu = [], {x["nhan"] for x in X if b"\xff\xfd" + x["nhan"].encode("utf-16-le") in tho}
for j, h in enumerate(g):
    if h.geom_type == "Point": continue
    w = [p for i, r in enumerate(vanh_shp(h)) for p in (r if not i else r[1:])] if h.geom_type == "MultiLineString" else None  # chuỗi nét: bỏ điểm nối lặp
    for w in ([w] if w else vanh_shp(h)): v.append((w, str(int(du[cot.index("ColorIndex")][j]))))
# DGN chỉ ghi số hiệu màu: lấy số hiệu ở vùng đầu tiên của mỗi loại làm mốc, mọi đối tượng cùng màu phải cùng số hiệu
ma_dgn = {}
for x in X:
    if x["loai"] != "diem" and x["mau"] not in ma_dgn:
        w0 = vanh_goc(x["phan"])[0]
        ma_dgn[x["mau"]] = next((m for w, m in v if lech_vanh(w0, w) < 1e-3), "không thấy")
ve("dgn", v, chu, ma_dgn.get)
dung("dgn: mỗi loại một màu riêng", len(ma_dgn) - len(set(ma_dgn.values())), len(ma_dgn))

# 4. Bảng tọa độ
ws = openpyxl.load_workbook(f"{D}/toa-do.xlsx").worksheets[0]
dong = [(r[5], r[4]) for r in ws.iter_rows(min_row=5, values_only=True)]; can = [tuple(p) for x in X for v in vanh_goc(x["phan"]) for p in v]
dung("Excel bảng tọa độ: đủ đỉnh, đúng thứ tự, X là Bắc", abs(len(dong) - len(can)) + sum(abs(a[0] - b[0]) + abs(a[1] - b[1]) > 1e-9 for a, b in zip(dong, can)), len(can))
# tệp TXT không có dòng tiêu đề, để nạp vào máy đo
def moc(tep, ngan, bo): return {r[0]: (float(r[2]), float(r[1])) for r in list(csv.reader(open(f"{D}/{tep}", encoding="utf-8-sig"), delimiter=ngan))[bo:]}
M = moc("thua.csv", ",", 1); M2 = moc("thua.txt", "\t", 0)
wb = openpyxl.load_workbook(f"{D}/thua.xlsx"); M3 = {r[1]: (r[3], r[2]) for r in wb["Danh sách mốc"].iter_rows(min_row=6, values_only=True) if r[1]}
dung("Mốc thửa: CSV, TXT, Excel giống nhau", sum(M[k] != M2.get(k) or M[k] != M3.get(k) for k in M) + abs(len(M) - len(M3)), len(M))
xet("Bảng thửa: diện tích", max(abs(hinh(x["phan"]).area - b["dienTich"]) for b in T["bang"] for x in X if x["nhan"] == b["ten"] and x["tt"]["loai_hinh"] != "tự cắt"), 0.01, len(T["bang"]), "m²")

ra = ["| Nội dung | Số lượng | Lệch lớn nhất | Ngưỡng | Kết quả |", "|---|---|---|---|---|"] + ["| " + " | ".join(str(x) for x in b) + " |" for b in bang]
open(f"{D}/ket-qua.md", "w", encoding="utf8").write("\n".join(ra) + "\n"); print("\n".join(ra))
if hong: print("\nLỆCH QUÁ NGƯỠNG:", *hong, sep="\n- "); sys.exit(1)
print(f"\nĐạt cả {len(bang)} mục.")
