/** Sơ đồ, bảng tọa độ góc thửa đính kèm phiếu dự trù tiền đất (Word). Vẽ ở luồng chính vì cần canvas. */
import type { ThuaTien } from "../loi/gia-dat/tinh-tien";
import { TEN_VAI } from "../loi/gia-dat/vi-tri";
import { tenHe } from "../loi/he-toa-do";
import { khungBao, moiToaDo, type DoiTuong, type LopDuLieu } from "../loi/kieu";
import type { Khoi } from "../loi/xuat/docx";
import { bangGoc, danhSoGoc, hinhSoDo, KHUNG_WORD, timKe, veSoDo } from "../loi/xuat/so-do";
import { soTyLe } from "../loi/xuat/ban-in";
import { canvasSangTep } from "./anh-nen-in";

export async function khoiSoDoTien(ds: ThuaTien[], lop: LopDuLieu[], tienDo: (i: number) => void, dung: () => boolean): Promise<[string, Khoi[]][]> {
  const c = document.createElement("canvas"), ra: [string, Khoi[]][] = [], hop = new Map<LopDuLieu, Map<string, ReturnType<typeof khungBao>>>();
  c.width = 1600, c.height = Math.round((1600 * KHUNG_WORD.H) / KHUNG_WORD.W);
  for (const [i, t] of ds.entries()) {
    if (dung()) return ra;
    if (!t.phan.length || !t.he) continue;
    tienDo(i + 1);
    const d: DoiTuong = { id: t.id, loai: "vung", ...t.phan[0]!, phanThem: t.phan.slice(1), nhan: t.ten, thuocTinh: {} };
    // thửa kề: chỉ lấy khi lớp cùng hệ với số đo, không đổi hệ lần nữa
    const l = lop.find((x) => x.he && JSON.stringify(x.he) === JSON.stringify(t.he) && x.doiTuong.some((y) => y.id === t.id));
    if (l && !hop.has(l)) hop.set(l, new Map(l.doiTuong.filter((y) => y.loai === "vung").map((y) => [y.id, khungBao(moiToaDo(y))])));
    const ke = l ? timKe(d, l.doiTuong.filter((y) => y.loai === "vung"), hop.get(l)!) : [];
    const h = hinhSoDo({ d, ke, tuCat: false }, { danhSo: "goc", tyLe: null, hienCanh: true, hienKe: true }, KHUNG_WORD.W, KHUNG_WORD.H);
    // mặt tiền: nét xanh đậm từ mốc đầu tới mốc cuối, theo chiều đánh số
    const goc = danhSoGoc(d, "goc")[0]!, v = t.phan[0]!.toaDo, mt = t.matTien, so2 = (k: number) => goc.findIndex((g) => Math.hypot(g.p[0] - v[k]![0], g.p[1] - v[k]![1]) < 0.001);
    let moc = "";
    if (mt && v[mt[0]] && v[mt[1]]) {
      const a = so2(mt[0]), b = so2(mt[1]);
      if (a >= 0 && b >= 0 && a !== b) {
        const p = [];
        for (let k = a; ; k = (k + 1) % goc.length) { p.push(h.vung[0]![k]!); if (k === b) break; }
        h.net.push({ p, kin: false, day: 2.8, mau: "#1565c0" });
        moc = `, từ mốc ${goc[a]!.so} đến mốc ${goc[b]!.so} (nét xanh đậm)`;
      }
    }
    veSoDo(c.getContext("2d")!, h, 1600);
    const g = t.giap?.viTri === t.cach.sau.viTri ? t.giap : undefined;
    ra.push([t.id, [
      { loai: "anh", png: await canvasSangTep(c, "image/png"), rongMm: h.W, caoMm: h.H, moTa: `Sơ đồ ${t.ten}` }, { loai: "doan", chu: `Tỷ lệ ${soTyLe(h.tyLe)}`, dam: true, giua: true },
      ...(g ? [{ loai: "doan", chu: `Đường tiếp giáp: ${TEN_VAI[g.vai].toLowerCase()} "${g.duong}"${g.rong ? `, rộng ${g.rong.toLocaleString("vi-VN")} m (người dùng nhập)` : ""}; mặt tiền${moc || " chưa chọn"}. Vị trí ${g.viTri} theo khoản 1 Điều 4 Quy định kèm theo Nghị quyết 152/2025/NQ-HĐND, người lập xác nhận.` } as Khoi]
        : moc ? [{ loai: "doan", chu: `Mặt tiền${moc}.` } as Khoi] : []),
      bangGoc(d, "goc"), { loai: "doan", chu: `Hệ tọa độ: ${tenHe(t.he)}. X: Bắc, Y: Đông. Tọa độ lấy từ bản vẽ, không thay kết quả đo đạc.`, nghieng: true },
    ]]);
  }
  return ra;
}
