/** Khoanh vùng biến động giữa hai mốc ảnh, chạy ở luồng nền. Giữ ảnh đã đọc để đổi mức chênh không phải tải lại. */
import { dungDuoc, ghepMoc, khoanhVung, MAU_LOAI, matNa, TEN_LOAI, type LoaiDoi, type Luot, type Moc } from "../loi/bien-dong/khoanh";
import { docBang, theoNgay, timCanh, type Canh, type Khung } from "../loi/bien-dong/sentinel";
import { chuoiProj, hamDoi, WGS84, type HeToaDo } from "../loi/he-toa-do";
import { dienTichDoiTuong, doiToaDo, hinhTuPhan, khungBao, type DoiTuong, type LopAnh, type ToaDo } from "../loi/kieu";
import { viTriXa, xaGanKhung, type RanhMa } from "../loi/phan-tich/vi-tri-xa";

/** Khu lớn nhất xử lý một lượt: 1.200 km², hơn xã rộng nhất tỉnh kể cả phần thừa của khung chữ nhật. */
export const TOI_DA_O = 12_000_000;
/** Số ngày ảnh ghép cho một mốc. */
const SO_NGAY = 4;
/** Ngày chỉ thấy rõ dưới tỷ lệ này của khu thì không tải. */
const IT_NHAT = 0.05;

export interface VungKq { id: string; loai: LoaiDoi; dienTich: number; truoc: number; sau: number; xa: string; tam: ToaDo }
export interface KetQuaVung { doiTuong: DoiTuong[]; vung: VungKq[]; he: HeToaDo; phuKin: number; motNgay: number; dienTichKhu: number }

export class BienDong {
  readonly mui: 48 | 49;
  readonly heAnh: HeToaDo;
  readonly khung: Khung;
  readonly trong: Uint8Array;
  private readonly soTrong: number;
  private luot: [Luot[], Luot[]] = [[], []];
  private ghep: [Moc, Moc] | null = null;
  constructor(vung: ToaDo[][][]) {
    const k = khungBao(vung.flatMap((v) => v[0] ?? []));
    if (!k) throw new Error("Khu chọn không có vùng khép kín nào.");
    this.lat = (k[1] + k[3]) / 2;
    const lon = (k[0] + k[2]) / 2;
    if (lon < 102 || lon >= 114 || this.lat < 0) throw new Error("Khu chọn nằm ngoài phạm vi kinh độ 102° đến 114° nên chưa hỗ trợ.");
    this.mui = lon < 108 ? 48 : 49;
    this.heAnh = { loai: "UTM", mui: this.mui };
    const f = hamDoi(WGS84, this.heAnh), v = vung.map((p) => p.map((r) => r.map(f))), b = khungBao(v.flatMap((p) => p[0]!))!;
    this.khung = [Math.floor(b[0] / 10) * 10, Math.floor(b[1] / 10) * 10, Math.ceil(b[2] / 10) * 10, Math.ceil(b[3] / 10) * 10];
    const n = ((this.khung[2] - this.khung[0]) / 10) * ((this.khung[3] - this.khung[1]) / 10);
    if (n > TOI_DA_O) throw new Error(`Khung bao của khu rộng ${Math.round(n / 1e4).toLocaleString("vi-VN")} km², quá mức ${TOI_DA_O / 1e4} km² một lượt. Chọn khu nhỏ hơn, hoặc làm từng xã.`);
    this.trong = matNa(v, this.khung);
    this.soTrong = this.trong.reduce((s, x) => s + x, 0);
    if (!this.soTrong) throw new Error("Khu chọn nhỏ hơn một điểm ảnh (10 × 10 m).");
  }
  private readonly lat: number;

  async tim(nam: number, thang: number[]) {
    return theoNgay(await timCanh(this.khung, this.mui, this.lat, nam, thang));
  }
  /** Đọc một ngày ảnh cho mốc 0 hoặc 1. Trả về tỷ lệ khu thấy rõ trong ngày và đã đủ ảnh cho mốc chưa. */
  async docNgay(moc: 0 | 1, canh: Canh[]): Promise<{ ro: number; dung: boolean; du: boolean }> {
    const n = this.trong.length, scl = new Uint16Array(n), manh = new Uint8Array(n), co: Canh[] = [];
    // hai mảnh đè nhau thì mỗi điểm lấy trọn từ một mảnh, mảnh có mã nhỏ trước: kết quả không phụ thuộc mảnh nào tải xong trước
    for (const c of [...canh].sort((a, b) => a.ma.localeCompare(b.ma))) {
      const s = await docBang(c, "SCL", this.khung);
      let them = false;
      for (let i = 0; i < n; i++) if (s[i] && !scl[i]) (scl[i] = s[i]!), (manh[i] = co.length), (them = true);
      if (them) co.push(c);
    }
    let ro = 0;
    for (let i = 0; i < n; i++) if (this.trong[i] && dungDuoc(scl[i]!)) ro++;
    const tyLe = ro / this.soTrong, dung = tyLe >= IT_NHAT;
    if (dung) {
      const l: Luot = { do: new Uint16Array(n), can: new Uint16Array(n), scl };
      await Promise.all(co.flatMap((c, t) => (["B04", "B08"] as const).map(async (b) => {
        const a = await docBang(c, b, this.khung), ra = b === "B04" ? l.do : l.can;
        for (let i = 0; i < n; i++) if (a[i] && scl[i] && manh[i] === t) ra[i] = Math.max(0, a[i]! - c.tru);
      })));
      // chỗ thiếu một trong hai lớp ảnh: coi như không có ảnh
      for (let i = 0; i < n; i++) if (!l.do[i] && !l.can[i]) scl[i] = 0;
      this.luot[moc].push(l);
      this.ghep = null;
    }
    return { ro: tyLe, dung, du: this.luot[moc].length >= SO_NGAY };
  }
  private hai(): [Moc, Moc] {
    if (!this.luot[0].length || !this.luot[1].length) throw new Error("Một trong hai mốc không có ngày nào quang mây ở khu này. Chọn thêm tháng hoặc năm khác.");
    return (this.ghep ??= [ghepMoc(this.luot[0], this.trong.length), ghepMoc(this.luot[1], this.trong.length)]);
  }
  /** `toiThieu`: diện tích nhỏ nhất của một vùng, m². */
  khoanh(nguong: number, toiThieu: number, he: HeToaDo, ranh: RanhMa[]): KetQuaVung {
    const [a, b] = this.hai(), r = khoanhVung(a, b, this.trong, this.khung, nguong, Math.max(1, Math.ceil(toiThieu / 100)));
    const f = hamDoi(this.heAnh, he), ll = hamDoi(this.heAnh, WGS84), vung: VungKq[] = [], doiTuong: DoiTuong[] = [];
    r.vung.forEach((v, i) => {
      const goc: DoiTuong = { id: `bd${i + 1}`, loai: "vung", ...hinhTuPhan([v.phan]), thuocTinh: {} };
      const d = chuoiProj(he) === chuoiProj(this.heAnh) ? goc : doiToaDo(goc, f), dt = dienTichDoiTuong(d);
      const gan = xaGanKhung(ranh, khungBao(goc.toaDo.map(ll))!), q = gan.length ? viTriXa([goc], this.heAnh, gan).xa : [];
      const k = khungBao(d.toaDo)!, tam: ToaDo = [(k[0] + k[2]) / 2, (k[1] + k[3]) / 2], xa = q.sort((x, y) => y.tyLe - x.tyLe)[0]?.ten ?? "";
      vung.push({ id: goc.id, loai: v.loai, dienTich: dt, truoc: v.truoc, sau: v.sau, xa, tam });
      doiTuong.push({ ...d, thuocTinh: { loai: TEN_LOAI[v.loai], dien_tich_ha: Number((dt / 1e4).toFixed(4)), ndvi_truoc: Number(v.truoc.toFixed(3)), ndvi_sau: Number(v.sau.toFixed(3)), ...(xa ? { xa } : {}) } });
    });
    return { doiTuong, vung, he, phuKin: r.oSo / r.oTrong, motNgay: r.oSo ? r.oMotNgay / r.oSo : 0, dienTichKhu: r.oTrong * 100 };
  }
  /** Ảnh giả màu của một mốc (đỏ, cận hồng ngoại, đỏ): chỗ có cây màu xanh lá, đất trống màu tím hồng. */
  async anh(moc: 0 | 1): Promise<LopAnh> {
    const m = this.hai()[moc], w = (this.khung[2] - this.khung[0]) / 10, h = (this.khung[3] - this.khung[1]) / 10;
    const c = new OffscreenCanvas(w, h), g = c.getContext("2d")!, d = g.createImageData(w, h), s = (v: number, t: number) => Math.min(255, 255 * (v / t) ** 0.7);
    for (let i = 0; i < w * h; i++) {
      if (!m.so[i]) continue;
      d.data[i * 4] = d.data[i * 4 + 2] = s(m.do[i]!, 2500);
      d.data[i * 4 + 1] = s(m.can[i]!, 5000);
      d.data[i * 4 + 3] = this.trong[i] ? 255 : 110;
    }
    g.putImageData(d, 0, 0);
    const u8 = new Uint8Array(await (await c.convertToBlob({ type: "image/png" })).arrayBuffer());
    let chu = "";
    for (let i = 0; i < u8.length; i += 32768) chu += String.fromCharCode(...u8.subarray(i, i + 32768));
    return { dataUrl: `data:image/png;base64,${btoa(chu)}`, rong: w, cao: h, affine: [10, 0, this.khung[0], 0, -10, this.khung[3]] };
  }
}
export { MAU_LOAI, TEN_LOAI };
