/** Phần chồng lấn thành một lớp dữ liệu: in, xuất CAD/GIS, lưu cùng dự án. */
import { taoId, taoLop, type DoiTuong, type LopDuLieu, type PhanVung, type ToaDo } from "../kieu";
import type { HeToaDo } from "../he-toa-do";
import { TEN_KET_QUA, coDienTich, type KetQuaChongLan } from "./chong-lan";

/** Dấu ở `tenTep` để lần kiểm tra sau không lấy lớp này ra so. */
export const TEP_PHAN_CHONG = "phan-chong-lan";
const bo = (v: ToaDo[]) => (v.length > 1 && v[0]![0] === v[v.length - 1]![0] && v[0]![1] === v[v.length - 1]![1] ? v.slice(0, -1) : v);
const tron = (v: number, d: number) => Number(v.toFixed(d));

export function lopPhanChong(ds: KetQuaChongLan[], he: HeToaDo, thuTu: number): LopDuLieu {
  const doiTuong = ds.filter(coDienTich).map((k, i): DoiTuong => {
    const phan = k.hinh!.phan.map((p): PhanVung => ({ toaDo: bo(p.ngoai), ...(p.lo.length ? { lo: p.lo.map(bo) } : {}) }));
    return {
      id: taoId("dt"), loai: "vung", ...phan[0]!, ...(phan.length > 1 ? { phanThem: phan.slice(1) } : {}), nhan: String(i + 1),
      thuocTinh: {
        stt: i + 1, loai: TEN_KET_QUA[k.loai], dien_tich_m2: tron(k.dienTich!, 2), lop_a: k.a.tenLop, doi_tuong_a: k.a.nhan, ...(k.a.nhom ? { loai_a: k.a.nhom } : {}), ty_le_a: tron(k.tyLeA! * 100, 2),
        lop_b: k.b.tenLop, doi_tuong_b: k.b.nhan, ...(k.b.nhom ? { loai_b: k.b.nhom } : {}), ty_le_b: tron(k.tyLeB! * 100, 2), ...(k.daiHep ? { dai_hep: "Có" } : {}),
      },
    };
  });
  const l = taoLop("Phần chồng lấn", "ket-qua", he, doiTuong, thuTu);
  return { ...l, tenTep: TEP_PHAN_CHONG, kieu: { ...l.kieu, mau: "#ff1744", doDucNen: 0.4 } };
}
