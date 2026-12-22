/** Ảnh bản đồ (PNG) cho báo cáo Word: cùng cách vẽ với trang in, thêm thước tỷ lệ và mũi tên Bắc. */
import { goiNen } from "../nen/may-nen";
import { laHeDiaLy, WGS84, hamDoi, type HeToaDo } from "../loi/he-toa-do";
import { khungBao, moiToaDo, taoLop, type DoiTuong, type LopDuLieu, type ToaDo } from "../loi/kieu";
import { boCuc, soTron, tyLeVua, veCanvas, type TuyChonIn } from "../loi/xuat/ban-in";
import { canvasSangTep } from "./anh-nen-in";
import { taiRanh } from "./ranh-xa";

const f = (v: number, d: number) => v.toLocaleString("vi-VN", { minimumFractionDigits: d, maximumFractionDigits: d });
type Khung = [number, number, number, number];

/** Lớp ranh khu vực: chỉ viền đỏ. */
export function lopVien(ranh: DoiTuong[], he: HeToaDo): LopDuLieu {
  const l = taoLop("Ranh khu vực", "ket-qua", he, ranh.map((d) => ({ ...d, nhan: undefined })));
  l.kieu = { ...l.kieu, mau: "#d50000", doDucNen: 0, netDay: 4, hienNhan: false };
  return l;
}

export async function veAnhBanDo(lop: LopDuLieu[], pv: Khung, he: HeToaDo, nhan = false): Promise<{ png: Uint8Array; tyLeCao: number }> {
  const ngang = pv[2] - pv[0] >= pv[3] - pv[1];
  const tc: TuyChonIn = { kho: "A4", ngang, tyLe: tyLeVua(pv, "A4", ngang), tam: [(pv[0] + pv[2]) / 2, (pv[1] + pv[3]) / 2] as ToaDo, he, tieuDe: "", luoi: 0, nhan, ...(nhan ? { coNhanAnh: 14 } : {}), chuGiai: false, khungTen: { donVi: "", duAn: "", nguoiLap: "", nguoiKiem: "", ngay: "", ghiChu: "" } };
  const cb = await goiNen("chuanBiIn", [lop, tc]);
  const b = boCuc(tc).khung, px = 1600, c = document.createElement("canvas");
  c.width = px;
  c.height = Math.round((px * b.h) / b.w);
  const g = c.getContext("2d")!;
  g.fillStyle = "#fff";
  g.fillRect(0, 0, c.width, c.height);
  veCanvas(g, cb, tc, px);
  const mPx = (b.w * tc.tyLe) / 1000 / px, d = soTron(mPx * px * 0.12), w = d / mPx, y = c.height - 40;
  g.fillStyle = "rgba(255,255,255,.85)";
  g.fillRect(18, y - 46, w + 190, 72);
  g.strokeStyle = g.fillStyle = "#000";
  g.lineWidth = 3;
  g.strokeRect(30, y - 12, w, 12);
  g.fillRect(30, y - 12, w / 2, 12);
  g.font = "26px 'Times New Roman', 'Liberation Serif', serif";
  g.textAlign = "left";
  g.textBaseline = "alphabetic";
  g.fillText(d >= 1000 ? `${f(d / 1000, d % 1000 ? 1 : 0)} km` : `${f(d, 0)} m`, 30 + w + 14, y);
  g.beginPath();
  g.moveTo(c.width - 40, 60);
  g.lineTo(c.width - 26, 116);
  g.lineTo(c.width - 40, 104);
  g.lineTo(c.width - 54, 116);
  g.closePath();
  g.fill();
  g.textAlign = "center";
  g.fillText("B", c.width - 40, 48);
  g.strokeRect(1, 1, c.width - 2, c.height - 2);
  return { png: await canvasSangTep(c, "image/png"), tyLeCao: c.height / c.width };
}

/** Bản đồ vị trí: ranh các xã có khu vực (đậm) và xã lân cận (nhạt), tên xã, khu vực tô đỏ; khu nhỏ thì thêm chấm đỏ để dễ thấy. null: khu vực ở ngoài 75 xã. */
export async function anhViTri(ranh: DoiTuong[], he: HeToaDo): Promise<{ png: Uint8Array; tyLeCao: number } | null> {
  if (laHeDiaLy(he)) return null;
  const f84 = hamDoi(WGS84, he), kr = khungBao(ranh.flatMap((d) => [...moiToaDo(d)]));
  if (!kr) return null;
  const xa = (await taiRanh()).map((x) => {
    const dt = x.vung.map((v, i): DoiTuong => ({ id: `${x.stt}-${i}`, loai: "vung", toaDo: v[0]!.map(f84), ...(v.length > 1 ? { lo: v.slice(1).map((r) => r.map(f84)) } : {}), thuocTinh: { xa: x.ten }, ...(i === 0 ? { nhan: x.ten } : {}) }));
    return { ma: String(x.stt), ten: x.ten, dt, vung: x.vung, k: khungBao(dt.flatMap((d) => d.toaDo))! };
  });
  const cham = (a: Khung, b: Khung) => a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1];
  const gan = xa.filter((x) => cham(x.k, kr));
  if (!gan.length) return null;
  const { xa: thuoc } = await goiNen("viTriXa", [ranh, he, gan.map(({ ma, ten, vung }) => ({ ma, ten, vung }))]);
  const trong = gan.filter((x) => thuoc.some((t) => t.ma === x.ma));
  if (!trong.length) return null;
  const pv = khungBao(trong.flatMap((x) => [[x.k[0], x.k[1]], [x.k[2], x.k[3]]] as ToaDo[]).concat([[kr[0], kr[1]], [kr[2], kr[3]]]))!;
  const lopXa = (ten: string, ds: typeof xa, mau: string, nen: number, net: number) => {
    const l = taoLop(ten, "ket-qua", he, ds.flatMap((x) => x.dt));
    l.kieu = { ...l.kieu, mau, doDucNen: nen, netDay: net, hienNhan: true };
    return l;
  };
  const khu = lopVien(ranh, he);
  khu.kieu = { ...khu.kieu, doDucNen: 0.6, netDay: 2 };
  const nho = Math.max(kr[2] - kr[0], kr[3] - kr[1]) < Math.max(pv[2] - pv[0], pv[3] - pv[1]) / 40;
  const cho = taoLop("Vị trí", "ket-qua", he, nho ? [{ id: "vt", loai: "diem", toaDo: [[(kr[0] + kr[2]) / 2, (kr[1] + kr[3]) / 2]], thuocTinh: {} }] : []);
  cho.kieu = { ...cho.kieu, mau: "#d50000", coKyHieu: 9, hienNhan: false };
  const kn: Khung = [pv[0] - (pv[2] - pv[0]) * 0.3, pv[1] - (pv[3] - pv[1]) * 0.3, pv[2] + (pv[2] - pv[0]) * 0.3, pv[3] + (pv[3] - pv[1]) * 0.3];
  return veAnhBanDo([lopXa("Xã lân cận", xa.filter((x) => !trong.includes(x) && cham(x.k, kn)), "#9e9e9e", 0, 1), lopXa("Xã có khu vực", trong, "#455a64", 0.12, 2.5), khu, cho], pv, he, true);
}
