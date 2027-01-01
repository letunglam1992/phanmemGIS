/** Khi thay gói bản đồ: quét ranh trong Danh mục dự án trước và sau, giữ lại kết quả để báo dự án nào bị đổi số liệu. */
import { HE_DO_TINH } from "../loi/danh-muc";
import { chuDeCua, type ChiMucGoiRung } from "../loi/rung/goi-du-lieu";
import { soTacDong, type TacDong } from "../loi/tac-dong";
import { thongDiepLoi } from "../loi/thong-diep-loi";
import { khoaRieng } from "../loi/tai-khoan";
import { goiNen } from "../nen/may-nen";
import { docDanhMuc } from "./kho-danh-muc";
import { docCacGoiRung } from "./kho-rung";

const KHOA = "bvtd-tac-dong";
export const SU_KIEN_TAC_DONG = "bvtd-doi-tac-dong";
export function docTacDong(): TacDong[] {
  try {
    const x = JSON.parse(localStorage.getItem(khoaRieng(KHOA)) ?? "[]") as TacDong[];
    return Array.isArray(x) ? x : [];
  } catch {
    return [];
  }
}
const ghi = (ds: TacDong[]) => (localStorage.setItem(khoaRieng(KHOA), JSON.stringify(ds)), window.dispatchEvent(new Event(SU_KIEN_TAC_DONG)));
export const boTacDong = () => ghi([]);

/** Chạy `nap` (việc thay gói), quét danh mục trước và sau. Quét lỗi thì việc nạp vẫn xong, `tacDong.loi` nói lý do. */
export async function napKemTacDong<T>(moi: Pick<ChiMucGoiRung, "chuDe" | "tenChuDe" | "ngayTao">, nap: () => Promise<T>, tienDo?: (s: string) => void): Promise<{ kq: T; tacDong: TacDong | null }> {
  const cd = chuDeCua(moi as ChiMucGoiRung), ten = moi.tenChuDe ?? "Bản đồ rừng (3 loại rừng, hiện trạng)";
  const quet = (ds: Awaited<ReturnType<typeof docDanhMuc>>) => goiNen("quetGoi", [ds.map((d) => ({ id: d.id, ten: d.ten, doiTuong: d.ranh, he: d.he })), HE_DO_TINH, { chuDe: [cd] }], [], "ghi");
  let truoc: Awaited<ReturnType<typeof quet>> | null = null, loi: string | undefined, cu: ChiMucGoiRung | undefined, dm: Awaited<ReturnType<typeof docDanhMuc>> = [];
  try {
    cu = (await docCacGoiRung()).find((g) => chuDeCua(g) === cd);
    if (cu && cu.ngayTao !== moi.ngayTao && (dm = await docDanhMuc()).length) {
      tienDo?.(`Đang ghi nhận số liệu cũ của ${dm.length} dự án trong danh mục…`);
      truoc = await quet(dm);
    }
  } catch (e) {
    loi = thongDiepLoi(e);
  }
  const kq = await nap();
  const luu = (t: TacDong) => (ghi([t, ...docTacDong().filter((x) => x.chuDe !== cd)]), { kq, tacDong: t });
  const hong = (l: string) => luu({ chuDe: cd, tenGoi: ten, ngayCu: cu?.ngayTao ?? "", ngayMoi: moi.ngayTao, luc: new Date().toISOString(), soXet: dm.length, duAn: [], hong: [], loi: l });
  if (loi) return hong(loi);
  if (!truoc) return { kq, tacDong: null };
  try {
    tienDo?.("Đang so số liệu dự án trước và sau khi thay gói…");
    const td: TacDong = { chuDe: cd, tenGoi: ten, ngayCu: cu!.ngayTao, ngayMoi: moi.ngayTao, luc: new Date().toISOString(), ...soTacDong(truoc, await quet(dm)) };
    return td.duAn.length ? luu(td) : { kq, tacDong: td };
  } catch (e) {
    return hong(thongDiepLoi(e));
  }
}
export const canXem = (t: TacDong) => t.duAn.length > 0 || !!t.loi;
export const chuTacDong = (t: TacDong) => t.loi ? `Đã thay "${t.tenGoi}" nhưng chưa so được số liệu dự án trong danh mục: ${t.loi}` : (t.duAn.length ? `"${t.tenGoi}" vừa thay: ${t.duAn.length} trong ${t.soXet} dự án của danh mục đổi số liệu.` : `"${t.tenGoi}" vừa thay: không dự án nào trong ${t.soXet} dự án của danh mục đổi số liệu.`) + (t.hong.length ? ` ${t.hong.length} ranh không tính được.` : "");
