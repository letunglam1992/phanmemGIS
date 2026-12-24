/** Sắp xếp bảng lớp: nhóm tự đặt tên (LopDuLieu.nhom), nhóm theo xã, chỉ hiện một phần, tìm theo tên. Thứ tự `lop` là dưới → trên. */
import type { LopDuLieu } from "./kieu";
import { khongDau } from "./nhap/bang";

export type Muc = { kieu: "lop"; l: LopDuLieu } | { kieu: "nhom"; /** nhóm người dùng đặt tên */ rieng: boolean; khoa: string; ten: string; ds: LopDuLieu[] };

const maXa = (l: LopDuLieu) => /^rung-xa:([^:]+):/.exec(l.tenTep ?? "")?.[1];
export const khoaNhom = (ten: string) => `n:${ten}`;
/** Tên xã của nhóm: lấy từ lớp ranh ("Ranh · Xã …"), không có thì phần sau dấu "·" của tên lớp. */
const tenXa = (ds: LopDuLieu[]) => (ds.find((l) => l.tenTep?.endsWith(":ranh")) ?? ds[0]!).ten.split(" · ").pop()!.trim();

/** Danh sách trên → dưới, các lớp liền nhau cùng nhóm gom lại. Nhóm theo xã chỉ có một lớp thì hiện như lớp thường. */
export function chiaMuc(tren: LopDuLieu[]): Muc[] {
  const ra: Muc[] = [];
  for (const l of tren) {
    const xa = maXa(l), khoa = l.nhom ? khoaNhom(l.nhom) : xa, cuoi = ra.at(-1);
    if (khoa && cuoi?.kieu === "nhom" && cuoi.khoa === khoa) cuoi.ds.push(l);
    else if (khoa) ra.push({ kieu: "nhom", rieng: !!l.nhom, khoa, ten: l.nhom ?? "", ds: [l] });
    else ra.push({ kieu: "lop", l });
  }
  return ra.map((m): Muc => (m.kieu === "lop" || m.rieng ? m : m.ds.length < 2 ? { kieu: "lop", l: m.ds[0]! } : { ...m, ten: tenXa(m.ds) }));
}

/** Đưa các lớp cùng nhóm tự đặt tên về liền nhau, tại chỗ lớp trên cùng của nhóm. */
export function gomNhom(lop: LopDuLieu[]): LopDuLieu[] {
  const tren = [...lop].reverse(), da = new Set<string>(), ra: LopDuLieu[] = [];
  for (const l of tren) {
    if (!l.nhom) ra.push(l);
    else if (!da.has(l.nhom)) da.add(l.nhom), ra.push(...tren.filter((x) => x.nhom === l.nhom));
  }
  return ra.reverse();
}
export const doiNhom = (l: LopDuLieu, ten: string | undefined): LopDuLieu => {
  if (l.nhom === ten) return l;
  const { nhom: _bo, ...con } = l;
  return ten ? { ...con, nhom: ten } : con;
};
/** Nhóm `cu` (null: nhóm mới) đổi thành tên `ten`, gồm đúng các lớp `ids`. */
export const datNhom = (lop: LopDuLieu[], cu: string | null, ten: string, ids: string[]) => gomNhom(lop.map((l) => (ids.includes(l.id) ? doiNhom(l, ten) : cu !== null && l.nhom === cu ? doiNhom(l, undefined) : l)));
export const boNhom = (lop: LopDuLieu[], ids: string[]) => gomNhom(lop.map((l) => (ids.includes(l.id) ? doiNhom(l, undefined) : l)));
export const cacNhom = (lop: LopDuLieu[]) => [...new Set([...lop].reverse().flatMap((l) => l.nhom ?? []))];

/**
 * Chuyển khối `ids` tới trước hoặc sau lớp `dich` (thứ tự trên → dưới). `trong`: thả vào giữa danh sách lớp của nhóm chứa `dich` thì vào nhóm đó;
 * thả ngoài nhóm thì ra khỏi nhóm. Kéo cả một nhóm có tên thì giữ nguyên nhóm.
 */
export function chuyenLop(lop: LopDuLieu[], ids: string[], dich: string, truoc: boolean, trong: boolean): LopDuLieu[] {
  const tren = [...lop].reverse(), d = tren.find((l) => l.id === dich);
  if (!d || ids.includes(dich)) return lop;
  const khoi = tren.filter((l) => ids.includes(l.id)), con = tren.filter((l) => !ids.includes(l.id));
  const n0 = khoi[0]?.nhom, caNhom = !!n0 && khoi.length === tren.filter((l) => l.nhom === n0).length && khoi.every((l) => l.nhom === n0) && khoi.length > 1;
  let i = con.indexOf(d) + (truoc ? 0 : 1);
  if (d.nhom && (!trong || caNhom)) {
    // đứng ngoài nhóm của lớp đích: không chen vào giữa
    const cung = con.filter((l) => l.nhom === d.nhom);
    i = truoc ? con.indexOf(cung[0]!) : con.indexOf(cung.at(-1)!) + 1;
  }
  con.splice(i, 0, ...(caNhom ? khoi : khoi.map((l) => doiNhom(l, trong ? d.nhom : undefined))));
  return gomNhom(con.reverse());
}

/** Chỉ hiện các lớp `ids`; các lớp khác ẩn. */
export const chiHien = (lop: LopDuLieu[], ids: string[]) => lop.map((l) => (l.hien === ids.includes(l.id) ? l : { ...l, hien: ids.includes(l.id) }));
/** Tìm theo tên lớp, tên nhóm, tên tệp; gõ không dấu được. */
export function timLop(lop: LopDuLieu[], q: string): LopDuLieu[] {
  const tu = khongDau(q).split(/\s+/).filter(Boolean);
  return tu.length ? lop.filter((l) => { const s = khongDau(`${l.ten} ${l.nhom ?? ""} ${l.tenTep?.startsWith("rung-xa:") ? "" : (l.tenTep ?? "")}`); return tu.every((t) => s.includes(t)); }) : lop;
}
