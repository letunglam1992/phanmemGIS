/** Lập và kiểm tệp niêm phong (luồng nền): tính lại bằng đúng các hàm của lần tính gốc, trên đúng số liệu đã gói. */
import { strFromU8, strToU8 } from "fflate";
import { chuoiProj, hamDoi, laHeDiaLy, tenHe, WGS84, type HeToaDo } from "../loi/he-toa-do";
import { khungBao, moiToaDo, taoLop, type LopDuLieu, type ToaDo } from "../loi/kieu";
import { docDuAn, duAnMoi, ghiDuAn } from "../loi/du-an";
import { dongNiem, LoiNiemPhong, moNiem, soSanhSo, type BienBanNiem, type DongSoSanh, type SoNiem } from "../loi/niem-phong";
import { chuLoc } from "../loi/phan-tich/loai-tinh";
import { TEN_MUC_TIN, phanTichChongLan, type ThongKe, type TuyChonPhanTich } from "../loi/phan-tich/chong-lan";
import { chuanBiPhanTich } from "../loi/phan-tich/chuan-bi";
import type { KetQuaHienTrang } from "../loi/phan-tich/hien-trang";
import { chuDeCua, lopCuaGoi, type ChiMucGoiRung, type LoRung } from "../loi/rung/goi-du-lieu";
import { tinhHienTrang, type ChonNguon, type KhoGoi, type RanhVao, type RanhXa } from "./hien-trang-nen";

/** Số liệu vào của một lần kiểm tra chồng lấn, đúng như đã đưa cho hàm tính. */
export interface VaoChongLan { dsLop: LopDuLieu[]; heDuAn: HeToaDo | null; tuyChon: Omit<TuyChonPhanTich, "phamVi">; phamViLonLat: ToaDo[] | null }
export interface VaoHienTrang { ranh: RanhVao[]; heRanh: HeToaDo; he: HeToaDo; chon: ChonNguon[]; ranhXa: RanhXa[] }

export const soChongLan = (tk: ThongKe): SoNiem[] => [
  { nhan: "Số cặp đối tượng đã xét", gt: tk.soCap, dv: "" },
  { nhan: "Diện tích bị chồng lấn, mỗi chỗ tính một lần", gt: tk.dienTichKhongTrung, dv: "m²" },
  { nhan: "Cộng diện tích giao theo từng cặp", gt: tk.tongDienTichChongLan, dv: "m²" },
  { nhan: "Tổng chiều dài trùng ranh, trùng đường", gt: tk.tongChieuDaiTrung, dv: "m" },
  ...(tk.mucTin ? (Object.keys(tk.mucTin) as (keyof typeof tk.mucTin)[]).map((k): SoNiem => ({ nhan: `Số chỗ: ${TEN_MUC_TIN[k].toLowerCase()}`, gt: tk.mucTin![k], dv: "" })) : []),
  ...(tk.theoNhom ?? []).map((x): SoNiem => ({ nhan: `"${x.tenLop}", loại ${x.nhan}${x.tinh ? "" : " (không tính là chồng lấn)"}`, gt: x.dienTich, dv: "m²" })),
  ...tk.theoLop.flatMap((x): SoNiem[] => [
    { nhan: `"${x.tenA}" bị "${x.tenB}" chồng`, gt: x.chongA, dv: "m²" },
    { nhan: `"${x.tenB}" bị "${x.tenA}" chồng`, gt: x.chongB, dv: "m²" },
  ]),
  ...tk.theoDoiTuong.flatMap((x): SoNiem[] => {
    const t = `${x.dt.tenLop} · ${x.dt.nhan || x.dt.doiTuongId}, chồng với ${x.tenLopKhac}`;
    return [{ nhan: t, gt: x.dienTich, dv: "m²" }, ...(x.saiSo ? [{ nhan: `${t} (nhỏ nhất theo sai số)`, gt: x.saiSo.nho, dv: "m²" as const }, { nhan: `${t} (lớn nhất theo sai số)`, gt: x.saiSo.lon, dv: "m²" as const }] : [])];
  }),
];
export const soHienTrang = (ds: KetQuaHienTrang[]): SoNiem[] => ds.flatMap((k): SoNiem[] => {
  const t = (s: string) => (ds.length > 1 ? `${k.ten}: ${s}` : s);
  if (k.loi) return [{ nhan: t(`không tính được (${k.loi})`), gt: null, dv: "" }];
  return [
    { nhan: t("Diện tích theo ranh"), gt: k.dienTich, dv: "m²" },
    ...k.xa.map((x): SoNiem => ({ nhan: t(`thuộc ${x.ten}`), gt: x.dienTich, dv: "m²" })),
    ...k.nguon.flatMap((n): SoNiem[] => [
      ...n.nhom.flatMap((g): SoNiem[] => [{ nhan: t(`${n.ten}: ${g.nhan}`), gt: g.dienTich, dv: "m²" }, { nhan: t(`${n.ten}: ${g.nhan}, số lô`), gt: g.soLo, dv: "" }]),
      { nhan: t(`${n.ten}: không có dữ liệu`), gt: n.khong, dv: "m²" },
    ]),
  ];
});

const json = (x: unknown) => strToU8(JSON.stringify(x));
const doc = <T>(tep: Record<string, Uint8Array>, ten: string): T => {
  if (!tep[ten]) throw new LoiNiemPhong(`Tệp niêm phong thiếu phần "${ten}".`);
  return JSON.parse(strFromU8(tep[ten]!)) as T;
};
/** Chỉ giữ phần của lớp cần để tính lại; ảnh, kiểu vẽ không ảnh hưởng số liệu nhưng cần để mở lên bản đồ. */
const goiLop = (lop: LopDuLieu[]) => ghiDuAn({ ...duAnMoi("Số liệu niêm phong"), lop: lop.map((l) => ({ ...l, anh: undefined, anhChup: undefined })) });
const moTaLop = (l: LopDuLieu) => `Lớp "${l.ten}"${l.tenTep ? `, tệp ${l.tenTep}` : ""}, ${l.doiTuong.length} đối tượng, hệ gốc ${tenHe(l.he)}${l.saiSo ? `, sai số ranh ± ${l.saiSo.m} m (${l.saiSo.canCu || "chưa ghi căn cứ"})` : ""}`;

/** Lập xong thì mở lại và tính lại ngay trên chính tệp vừa lập; không ra đúng số đang hiển thị thì không giao tệp. */
async function lap(bb: Omit<BienBanNiem, "tep" | "dinhDang" | "phienBan">, tep: Record<string, Uint8Array>): Promise<{ u8: Uint8Array; ma: string }> {
  const r = await dongNiem(bb, tep), k = await kiemNiem(r.u8), lech = k.so.filter((x) => !x.khop);
  if (k.hong.length || lech.length) throw new LoiNiemPhong(`Chưa niêm phong được: tính lại từ tệp không ra đúng số đang hiển thị (${k.hong[0] ?? `${lech[0]!.nhan}: ${lech[0]!.ghi} và ${lech[0]!.tinh ?? "không có"}`}).`);
  return r;
}

export async function niemChongLan(vao: VaoChongLan, tk: ThongKe, tt: { ten: string; he: HeToaDo; moTa: string; phanMem: string }): Promise<{ u8: Uint8Array; ma: string }> {
  const { dsLop, tuyChon: t } = vao;
  return lap({
    loai: "chong-lan", ten: tt.ten, phanMem: tt.phanMem, luc: new Date().toISOString(), he: tenHe(tt.he), nguon: dsLop.map(moTaLop), so: soChongLan(tk),
    buoc: [
      `Phạm vi: ${tt.moTa}.`,
      dsLop.every((l) => l.he && chuoiProj(l.he) === chuoiProj(tt.he)) ? `Các lớp cùng hệ ${tenHe(tt.he)}, không đổi tọa độ.` : `Đổi các lớp khác hệ về ${tenHe(tt.he)} trên bản sao.`,
      ...(t.duongKinLaVung ? [`Đường khép kín (hở không quá ${t.nguong} m) tính như vùng.`] : []),
      ...dsLop.flatMap((l) => (t.loaiTinh?.[l.id] ? [`Lớp "${l.ten}" ${chuLoc(t.loaiTinh[l.id]!)}.`] : [])),
      "Vùng tự cắt được dựng lại thành vùng hợp lệ trên bản sao trước khi tính.",
      `Tính phần giao từng cặp đối tượng; diện tích từ ${t.nguongDienTich} m² trở xuống coi là sai số dọc ranh, ngưỡng khoảng cách ${t.nguong} m.`,
      "Diện tích bị chồng tính trên hợp của các phần giao, mỗi chỗ một lần, trên mặt phẳng chiếu.",
      ...(t.saiSo ? ["Khoảng theo sai số: phần giao khi hai vùng cùng lùi vào (nhỏ nhất) và cùng nới ra (lớn nhất) đúng sai số ranh của từng lớp."] : []),
    ],
  }, { "du-lieu.bvtd": await goiLop(dsLop), "tham-so.json": json({ heDuAn: vao.heDuAn, tuyChon: t, phamViLonLat: vao.phamViLonLat }) });
}

export async function niemHienTrang(vao: VaoHienTrang, kq: KetQuaHienTrang[], tt: { ten: string; phanMem: string; nguonRanh: string }, kho: KhoGoi): Promise<{ u8: Uint8Array; ma: string }> {
  // Khung các ranh trong một hệ, nới rộng hơn mức hàm tính dùng để lọc, nên không bỏ sót lô nào chạm ranh.
  const khung = (h: HeToaDo) => {
    const k = khungBao(vao.ranh.flatMap((r) => { const f = hamDoi(r.he ?? vao.heRanh, h); return r.doiTuong.flatMap((d) => [...moiToaDo(d)].map(f)); }))!, n = laHeDiaLy(h) ? 0.003 : 300;
    return [k[0] - n, k[1] - n, k[2] + n, k[3] + n] as const;
  };
  const cham = (p: ToaDo[], k: readonly number[]) => { const b = khungBao(p); return !!b && b[0] <= k[2]! && b[2] >= k[0]! && b[1] <= k[3]! && b[3] >= k[1]!; };
  const goi: ChiMucGoiRung[] = [], xa: Record<string, LoRung[]> = {};
  for (const g of vao.chon.some((c) => c.loai === "goi") ? await kho.cacGoi() : []) {
    const cd = chuDeCua(g);
    if (!vao.chon.some((c) => c.loai === "goi" && c.chuDe === cd)) continue;
    const k = khung(g.he), dung = g.xa.filter((x) => x.khung[0] <= k[2] && x.khung[2] >= k[0] && x.khung[1] <= k[3] && x.khung[3] >= k[1]);
    goi.push({ ...g, xa: dung });
    for (const x of dung) xa[`${cd}:${x.ma}`] = (await kho.xa(cd, x.ma)).filter((o) => cham(o.phan.flatMap((p) => p[0] ?? []), k));
  }
  const kw = khung(WGS84), ranhXa = vao.ranhXa.filter((x) => cham(x.vung.flatMap((v) => v[0] ?? []), kw));
  const lopNguon = vao.chon.flatMap((c) => (c.loai === "lop" ? [c.lop] : []));
  const lopRanh = vao.ranh.map((r, i) => taoLop(r.ten, "ket-qua", r.he ?? vao.heRanh, r.doiTuong, i));
  return lap({
    loai: "hien-trang", ten: tt.ten, phanMem: tt.phanMem, luc: new Date().toISOString(), he: tenHe(vao.he), so: soHienTrang(kq),
    nguon: [
      `Ranh: ${tt.nguonRanh}, hệ gốc ${tenHe(vao.heRanh)}`,
      ...goi.flatMap((g) => lopCuaGoi(g).filter((l) => vao.chon.some((c) => c.loai === "goi" && c.chuDe === chuDeCua(g) && c.ma === l.ma)).map((l) => `${l.ten}: gói lập ${new Date(g.ngayTao).toLocaleString("vi-VN")}, từ tệp ${g.nguon.tep}, hệ gốc ${g.moTaHe}`)),
      ...lopNguon.map(moTaLop),
    ],
    buoc: [
      `Đổi ranh và các bản đồ đối chiếu về ${tenHe(vao.he)} trên bản sao.`,
      "Gộp các vùng của ranh, chỗ chồng nhau tính một lần; vùng tự cắt được dựng lại thành vùng hợp lệ.",
      "Cắt từng lô của mỗi bản đồ theo ranh, cộng diện tích phần nằm trong theo loại, theo xã.",
      "Phần không có dữ liệu là diện tích ranh trừ hợp các phần đã cắt.",
      "Tệp chỉ giữ các lô ở quanh ranh, không giữ cả gói bản đồ.",
    ],
  }, {
    "ranh.bvtd": await goiLop(lopRanh), "lop.bvtd": await goiLop(lopNguon), "goi.json": json({ goi, xa }), "ranh-xa.json": json(ranhXa),
    "tham-so.json": json({ he: vao.he, chon: vao.chon.map((c) => (c.loai === "goi" ? c : { loai: "lop", truong: c.truong })) }),
  });
}

export interface KetQuaKiemNiem { bb: BienBanNiem; ma: string; hong: string[]; so: DongSoSanh[]; lop: LopDuLieu[] }
export async function kiemNiem(u8: Uint8Array): Promise<KetQuaKiemNiem> {
  const { bb, ma, tep, hong } = await moNiem(u8);
  const lay = async (t: string) => (tep[t] ? (await docDuAn(tep[t]!).catch((e: unknown) => { throw hong.length ? new LoiNiemPhong(`Tệp niêm phong không còn nguyên, không tính lại được: ${hong.join("; ")}.`) : e; })).lop : Promise.reject(new LoiNiemPhong(`Tệp niêm phong thiếu phần "${t}".`)));
  if (bb.loai === "chong-lan") {
    const lop = await lay("du-lieu.bvtd"), ts = doc<Omit<VaoChongLan, "dsLop">>(tep, "tham-so.json"), cb = chuanBiPhanTich(lop, ts.heDuAn);
    const r = phanTichChongLan(cb.lop, { ...ts.tuyChon, phamVi: ts.phamViLonLat ? ts.phamViLonLat.map(hamDoi(WGS84, cb.he)) : null });
    return { bb, ma, hong, so: soSanhSo(bb.so, soChongLan(r.thongKe)), lop };
  }
  if (bb.loai !== "hien-trang") throw new LoiNiemPhong("Loại số liệu trong tệp niêm phong chưa được hỗ trợ ở bản này.");
  const lopRanh = await lay("ranh.bvtd"), lopNguon = await lay("lop.bvtd"), ts = doc<{ he: HeToaDo; chon: ({ loai: "goi"; chuDe: string; ma: string } | { loai: "lop"; truong: string })[] }>(tep, "tham-so.json");
  const { goi, xa } = doc<{ goi: ChiMucGoiRung[]; xa: Record<string, LoRung[]> }>(tep, "goi.json");
  let i = 0;
  const kq = await tinhHienTrang(lopRanh.map((l) => ({ ten: l.ten, doiTuong: l.doiTuong, he: l.he! })), lopRanh[0]!.he!, ts.he, ts.chon.map((c): ChonNguon => (c.loai === "goi" ? c : { loai: "lop", lop: lopNguon[i++]!, truong: c.truong })), doc<RanhXa[]>(tep, "ranh-xa.json"),
    { cacGoi: async () => goi, xa: async (cd, m) => xa[`${cd}:${m}`] ?? [] });
  return { bb, ma, hong, so: soSanhSo(bb.so, soHienTrang(kq)), lop: [...lopRanh, ...lopNguon] };
}
