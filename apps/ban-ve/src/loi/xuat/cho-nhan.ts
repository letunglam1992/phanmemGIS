import { chieuDai, khungBao, type DoiTuong, type ToaDo } from "../kieu";
import { diemTrongVung, trongVanhKin } from "../phan-tich/hinh-hoc";

/** Chỗ đặt nhãn: giữa chiều dài của đường; giữa khung của vùng, hoặc một điểm nằm trong vùng khi giữa khung rơi ra ngoài (vùng lõm, có lỗ). */
export function choNhan(d: DoiTuong): ToaDo {
  if (d.loai === "duong") {
    let con = chieuDai(d.toaDo) / 2;
    for (let i = 1; i < d.toaDo.length; i++) {
      const a = d.toaDo[i - 1]!, b = d.toaDo[i]!, dai = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (dai && dai >= con) return [a[0] + ((b[0] - a[0]) * con) / dai, a[1] + ((b[1] - a[1]) * con) / dai];
      con -= dai;
    }
    return d.toaDo[0]!;
  }
  const k = khungBao(d.toaDo)!, g: ToaDo = [(k[0] + k[2]) / 2, (k[1] + k[3]) / 2];
  const trong = trongVanhKin(g, d.toaDo) && !(d.lo ?? []).some((v) => trongVanhKin(g, v));
  return trong ? g : (diemTrongVung(d.toaDo, d.lo ?? []) ?? g);
}
