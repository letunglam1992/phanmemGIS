/**
 * Module rừng — (9) tách gói theo xã, (10) mở gói và bật/tắt từng xã trên bản đồ.
 * Lõi: `loi/rung/tach-xa.ts`. Mỗi xã một .gpkg (hình gốc + thuộc tính), chỉ mục `chi-muc-goi-rung.json`.
 */
import { useMemo, useRef, useState } from "react";
import { goiNen } from "../nen/may-nen";
import { chonThuMucGhi } from "../tai-xuong";
import {
  docLopMif,
  layGdalMemfs,
  type GdalMemfs,
} from "../loi/nhap/gdal-mapinfo";
import type { MaHoaMapInfo } from "../loi/nhap/mapinfo";
import { chuoiProj, tenHe, type HeToaDo } from "../loi/he-toa-do";
import { taoLop, type LopDuLieu } from "../loi/kieu";
import { docDauTab } from "../loi/rung/dat";
import type { CauHinhRung } from "../loi/rung/phan-tich";
import {
  NHAN_LOP_XUAT,
  TEN_LOP_XUAT,
  type LopXuatRung,
} from "../loi/rung/gdal-rung";
import {
  cauLenhGoi,
  ghepDonVi,
  datLaiBoLoc,
  khungDonVi,
  khungTheoTruong,
  laTruongSo,
  TEN_CHI_MUC,
  xuatGpkgDonVi,
  type ChiMucGoi,
  type DonViGoc,
} from "../loi/rung/tach-xa";

const so = (x: number, n = 2) =>
  x.toLocaleString("vi-VN", {
    minimumFractionDigits: n,
    maximumFractionDigits: n,
  });
const nguyen = (x: number) => x.toLocaleString("vi-VN");

type Chay = <T>(nhan: string, f: () => Promise<T>) => Promise<T | undefined>;

export interface PropsTachXa {
  tabVB: string;
  dat: File;
  ma: MaHoaMapInfo;
  ch: CauHinhRung;
  he: HeToaDo | null;
  tenTep: string;
  soHopLe: number;
  mau: Record<string, string>;
  dang: boolean;
  layDs(): Promise<{ gdal: GdalMemfs; ds: unknown }>;
  chay: Chay;
  datTienDo(s: string): void;
}

export function TachXa(p: PropsTachXa) {
  const truong = useMemo(() => docDauTab(p.tabVB).truong, [p.tabVB]);
  const macDinh =
    truong.find((t) => /^ma_?xa$/i.test(t.ten))?.ten ??
    p.ch.truongXa ??
    truong[0]?.ten ??
    "";
  const [truongMa, datTruongMa] = useState(macDinh);
  const [truongTen, datTruongTen] = useState<string>(
    p.ch.truongXa && p.ch.truongXa !== macDinh ? p.ch.truongXa : "",
  );
  const [goc, datGoc] = useState<DonViGoc[] | null>(null);
  const [bangGhep, datBangGhep] = useState("");
  const [ketQua, datKetQua] = useState<string[]>([]);
  const dung = useRef(false);
  const ghep = useMemo(
    () => (goc ? ghepDonVi(goc, bangGhep.trim() ? bangGhep : null) : null),
    [goc, bangGhep],
  );

  const lietKe = () =>
    p.chay("Liệt kê đơn vị (luồng nền)…", async () => {
      datGoc(
        await goiNen("rungLietKeDonVi", [
          p.tabVB,
          p.dat,
          p.ma,
          p.ch,
          truongMa,
          truongTen || null,
        ]),
      );
      datKetQua([]);
    });

  const napBangGhep = async (f: File) =>
    datBangGhep(new TextDecoder().decode(await f.arrayBuffer()));

  const tach = () =>
    p.chay("Tách gói theo xã…", async () => {
      if (!ghep) return;
      const tm = await chonThuMucGhi(
        "Chọn thư mục (nên để trống) để lưu gói bản đồ rừng theo xã",
      );
      if (tm === null) return;
      if (tm === "khong-ho-tro")
        throw new Error(
          "Trình duyệt này không cho ghi vào thư mục — dùng bản cài Windows hoặc Chrome/Edge.",
        );
      const trung = [TEN_CHI_MUC, ...ghep.donVi.map((d) => d.tep)].filter((t) =>
        tm.daCo.includes(t),
      );
      const ghiDe =
        trung.length > 0 &&
        window.confirm(
          `Thư mục ${tm.ten} đã có ${trung.length} tệp trùng tên (vd. ${trung.slice(0, 3).join(", ")}). Ghi đè các tệp này?`,
        );
      if (trung.length && !ghiDe) return;
      const { gdal, ds } = await p.layDs();
      const tMa = truong.find((t) => t.ten === truongMa)!;
      const truongSo = truong.filter(laTruongSo).map((t) => t.ten);
      const projGan = p.he ? chuoiProj(p.he) : null;
      const chiMuc: ChiMucGoi = {
        loai: "goi-rung-theo-xa",
        phienBan: 1,
        ngayTao: new Date().toISOString(),
        nguon: { tep: p.tenTep, soBanGhiHopLe: p.soHopLe, maHoa: p.ma },
        truongDonVi: truongMa,
        bangGhep: bangGhep.trim() || null,
        proj: projGan,
        moTaHe: p.he ? tenHe(p.he) : "giữ hệ khai trong tệp gốc",
        cauHinh: p.ch,
        mau: p.mau,
        donVi: [],
        he: p.he,
      };
      const loi: string[] = [];
      p.datTienDo("Tính khung bao từng xã (một lượt đọc hình học)…");
      const khung = await khungTheoTruong(
        gdal,
        ds,
        p.tenTep.replace(/\.tab$/i, ""),
        truongMa,
      );
      dung.current = false;
      const t0 = performance.now();
      try {
        for (const [i, d] of ghep.donVi.entries()) {
          if (dung.current) {
            loi.push(`Đã dừng sau ${i} / ${ghep.donVi.length} gói.`);
            break;
          }
          const conLai = i
            ? (((performance.now() - t0) / i) * (ghep.donVi.length - i)) / 1000
            : 0;
          p.datTienDo(
            `${i + 1}/${ghep.donVi.length}: ${d.ten} (${nguyen(d.soLo)} lô)${conLai ? ` · còn ~${Math.ceil(conLai / 60)} phút` : ""}`,
          );
          const csv = await goiNen("rungCsvDonVi", [
            p.tabVB,
            p.dat,
            p.ma,
            p.ch,
            truongMa,
            d.maGoc,
            [d.sttTu, d.sttDen],
            p.tenTep,
          ]);
          const x = await xuatGpkgDonVi(gdal, ds, {
            tenBang: p.tenTep.replace(/\.tab$/i, ""),
            truongMa,
            truongMaLaSo: laTruongSo(tMa),
            maGoc: d.maGoc,
            truongSo,
            csv,
            projGan,
            khung: khungDonVi(khung, d.maGoc),
          });
          if (x.soHinh !== csv.so)
            loi.push(
              `${d.ten}: ${nguyen(x.soHinh)} hình / ${nguyen(csv.so)} bản ghi thuộc tính — kiểm tra bản ghi thiếu hình (.MAP).`,
            );
          await tm.ghi(x.bytes, d.tep, ghiDe);
          chiMuc.donVi.push({
            ...d,
            soDoiTuong: x.soHinh,
            kichThuoc: x.bytes.length,
          });
        }
      } finally {
        p.datTienDo("Đặt lại bộ lọc GDAL…");
        await datLaiBoLoc(gdal, ds, p.tenTep.replace(/\.tab$/i, ""));
      }
      await tm.ghi(
        new TextEncoder().encode(JSON.stringify(chiMuc, null, 1)),
        TEN_CHI_MUC,
        ghiDe,
      );
      const tong = chiMuc.donVi.reduce((s, d) => s + d.soLo, 0);
      const mb =
        chiMuc.donVi.reduce((s, d) => s + (d.kichThuoc ?? 0), 0) / 1048576;
      p.datTienDo("");
      datKetQua([
        `Đã ghi ${chiMuc.donVi.length} gói + ${TEN_CHI_MUC} vào ${tm.ten}: ${nguyen(tong)} lô (${tong === p.soHopLe ? "khớp" : `KHÁC ${nguyen(p.soHopLe)}`} số bản ghi hợp lệ), ${so(mb, 1)} MB.`,
        ...ghep.canhBao,
        ...loi,
      ]);
    });

  return (
    <>
      <p>
        Chia bảng lớn thành <b>gói theo xã</b>: mỗi xã một tệp{" "}
        <code>.gpkg</code> (hình gốc, đủ thuộc tính, có <code>nguon_stt</code>{" "}
        truy về bản ghi gốc) và tệp chỉ mục <code>{TEN_CHI_MUC}</code>. Sau đó
        dùng bước 10 để bật xã cần dùng — bản đồ chỉ nạp các xã đang bật.
      </p>
      <div className="hang-nut">
        <label>
          Trường đơn vị:{" "}
          <select
            value={truongMa}
            onChange={(e) => (datTruongMa(e.target.value), datGoc(null))}
            data-truong="rung-truong-xa"
          >
            {truong.map((t) => (
              <option key={t.ten} value={t.ten}>
                {t.ten} ({t.kieu})
              </option>
            ))}
          </select>
        </label>
        <label>
          Trường tên:{" "}
          <select
            value={truongTen}
            onChange={(e) => (datTruongTen(e.target.value), datGoc(null))}
          >
            <option value="">(không)</option>
            {truong.map((t) => (
              <option key={t.ten} value={t.ten}>
                {t.ten}
              </option>
            ))}
          </select>
        </label>
        <button
          onClick={lietKe}
          disabled={p.dang || !truongMa}
          data-nut="rung-liet-ke-xa"
        >
          Liệt kê đơn vị
        </button>
      </div>
      {goc && ghep && (
        <>
          <p className="chu-phu">
            Dữ liệu có <b>{nguyen(goc.length)}</b> giá trị của trường {truongMa}{" "}
            ({nguyen(goc.reduce((s, x) => s + x.soLo, 0))} lô). Muốn gộp theo{" "}
            <b>xã mới</b> (sau sắp xếp đơn vị hành chính): dán bảng ghép, mỗi
            dòng <code>mã cũ ; tên xã mới</code> — phần mềm không tự suy ra địa
            giới mới. Xã cũ bị chia cho nhiều xã mới thì không ghép theo mã được
            (cần ranh giới xã mới).
          </p>
          <div className="hang-nut">
            <textarea
              value={bangGhep}
              onChange={(e) => datBangGhep(e.target.value)}
              rows={4}
              cols={60}
              placeholder={`${goc[0]?.ma ?? "3869"} ; Xã …`}
              data-truong="rung-bang-ghep"
            />
            <label className="nut-tep">
              Nạp bảng ghép (.csv, .txt)…
              <input
                type="file"
                accept=".csv,.txt"
                onChange={(e) =>
                  e.target.files?.[0] && napBangGhep(e.target.files[0])
                }
              />
            </label>
          </div>
          {ghep.canhBao.map((c) => (
            <p key={c} className="canh-bao">
              {c}
            </p>
          ))}
          <div className="rung-cuon">
            <table className="bang" data-bang="rung-don-vi">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Đơn vị</th>
                  <th>Mã gốc</th>
                  <th>Huyện</th>
                  <th>Số lô</th>
                  <th>Diện tích (ha, thuộc tính)</th>
                  <th>Tệp</th>
                </tr>
              </thead>
              <tbody>
                {ghep.donVi.map((d, i) => (
                  <tr key={d.tep}>
                    <td>{i + 1}</td>
                    <td>{d.ten}</td>
                    <td>{d.maGoc.join(", ")}</td>
                    <td>{d.huyen}</td>
                    <td>{nguyen(d.soLo)}</td>
                    <td>{so(d.dienTich)}</td>
                    <td>{d.tep}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="hang-nut">
            <button
              className="chinh"
              onClick={tach}
              disabled={p.dang}
              data-nut="rung-tach-xa"
            >
              Chọn thư mục và tách {nguyen(ghep.donVi.length)} gói
            </button>
            {p.dang && (
              <button onClick={() => (dung.current = true)}>
                Dừng sau gói đang làm
              </button>
            )}
            <span className="chu-phu">
              Hệ gán vào gói:{" "}
              {p.he ? tenHe(p.he) : "giữ như khai trong tệp gốc"}. Bảng 300
              nghìn lô mất khoảng vài phút.
            </span>
          </div>
        </>
      )}
      {ketQua.map((c, i) => (
        <p
          key={i}
          className={i ? "canh-bao" : "dung"}
          data-ket-qua="rung-tach-xa"
        >
          {c}
        </p>
      ))}
    </>
  );
}

/* ---------------------------------------------------------------- 10. mở gói */

export interface GoiDaMo {
  chiMuc: ChiMucGoi;
  tep: Map<string, File>;
  /** tệp gói → id các lớp đang có trên bản đồ */
  lop: Record<string, string[]>;
}

const LOP_GOI: LopXuatRung[] = [
  "A1",
  "A2",
  "A3",
  "B1",
  "B2",
  "A_cho",
  "B_cho",
  "GOC",
];

export interface PropsGoiXa {
  goi: GoiDaMo | null;
  datGoi(g: GoiDaMo | null): void;
  lopHienCo: string[];
  thuTuLop: number;
  dang: boolean;
  chay: Chay;
  datTienDo(s: string): void;
  onThemLop(ds: LopDuLieu[], ghi: string): void;
  onGoLop(ids: string[], ghi: string): void;
}

export function GoiXa(p: PropsGoiXa) {
  const [loc, datLoc] = useState("");
  const [lopChon, datLopChon] = useState<LopXuatRung[]>(["A1", "A2", "A3"]);
  const [donGian, datDonGian] = useState("0");
  const g = p.goi;
  const dangBat = (tep: string) =>
    (g?.lop[tep] ?? []).some((id) => p.lopHienCo.includes(id));

  const moGoi = (files: File[]) =>
    p.chay("Đọc chỉ mục gói…", async () => {
      const cm = files.find((f) => f.name === TEN_CHI_MUC);
      if (!cm)
        throw new Error(
          `Không thấy ${TEN_CHI_MUC} trong thư mục đã chọn — chọn đúng thư mục do bước 9 tạo.`,
        );
      const chiMuc = JSON.parse(await cm.text()) as GoiDaMo["chiMuc"];
      if (chiMuc.loai !== "goi-rung-theo-xa")
        throw new Error(`${TEN_CHI_MUC} không phải chỉ mục gói bản đồ rừng.`);
      const tep = new Map(
        files.filter((f) => /\.gpkg$/i.test(f.name)).map((f) => [f.name, f]),
      );
      const thieu = chiMuc.donVi.filter((d) => !tep.has(d.tep));
      if (thieu.length)
        p.datTienDo(
          `Thiếu ${thieu.length} tệp gói: ${thieu
            .slice(0, 5)
            .map((d) => d.tep)
            .join(", ")}`,
        );
      p.datGoi({ chiMuc, tep, lop: {} });
    });

  const bat = (tep: string[]) =>
    p.chay("Bật xã…", async () => {
      if (!g) return;
      const gdal = layGdalMemfs();
      const ch = g.chiMuc.cauHinh;
      const moi: LopDuLieu[] = [];
      const lop = { ...g.lop };
      for (const t of tep) {
        const d = g.chiMuc.donVi.find((x) => x.tep === t)!;
        const f = g.tep.get(t);
        if (!f) throw new Error(`Thiếu tệp ${t} trong thư mục gói.`);
        p.datTienDo(`Nạp ${d.ten}…`);
        const [duong] = await gdal.ghi([f]);
        const ds = (await gdal.open(duong!)).datasets[0];
        if (!ds) throw new Error(`GDAL không mở được ${t}.`);
        const id: string[] = [];
        const tam: string[] = [duong!];
        for (const l of lopChon) {
          const args = [
            "-f",
            "MapInfo File",
            "-dsco",
            "FORMAT=MIF",
            "-sql",
            cauLenhGoi(ch, l),
            "-nln",
            TEN_LOP_XUAT[l],
          ];
          if (Number(donGian) > 0) args.push("-simplify", donGian);
          const out = await gdal.ogr2ogr(ds, args, `goi-${t}-${l}`);
          const ra = out.all?.length ? out.all : [out];
          tam.push(...ra.map((x) => x.local));
          const mif = ra.find((x) => /\.mif$/i.test(x.local)),
            mid = ra.find((x) => /\.mid$/i.test(x.local));
          if (!mif) continue;
          const r = docLopMif(
            await gdal.getFileBytes(mif.local),
            mid ? await gdal.getFileBytes(mid.local) : null,
            TEN_LOP_XUAT[l],
            "utf-8",
          );
          if (!r.doiTuong.length) continue;
          const nhan = [ch.truongTieuKhu, ch.truongKhoanh, ch.truongLo].filter(
            (x): x is string => !!x,
          );
          for (const o of r.doiTuong) {
            const s = nhan
              .map((k) => o.thuocTinh[k])
              .filter((v) => v !== undefined && v !== "")
              .join("/");
            if (s) o.nhan = s;
          }
          const lp = taoLop(
            `${d.ten} – ${TEN_LOP_XUAT[l]}`,
            "mapinfo",
            g.chiMuc.he ?? null,
            r.doiTuong,
            p.thuTuLop + moi.length,
          );
          lp.tenTep = t;
          lp.kieu = {
            ...lp.kieu,
            mau: g.chiMuc.mau[l] ?? lp.kieu.mau,
            doDucNen: 0.45,
            hienNhan: false,
          };
          lp.canhBao = [
            `Gói ${t} (tách từ ${g.chiMuc.nguon.tep} ngày ${g.chiMuc.ngayTao.slice(0, 10)}); hệ: ${g.chiMuc.moTaHe}.`,
            ...(Number(donGian) > 0
              ? [
                  `Hình vẽ đã đơn giản hóa ${donGian} m chỉ để hiển thị — không dùng để đo đạc, phân tích chồng lấn.`,
                ]
              : ["Hình học gốc."]),
            `Phân nhóm theo cấu hình mã đã xác nhận: ${ch.canCu}`,
            ...r.canhBao,
          ];
          moi.push(lp);
          id.push(lp.id);
        }
        await gdal.close(ds);
        await gdal.xoa(tam);
        lop[t] = id;
      }
      p.datTienDo("");
      p.datGoi({ ...g, lop });
      p.onThemLop(
        moi,
        `Gói rừng theo xã: bật ${tep.length} xã (${moi.reduce((s, l) => s + l.doiTuong.length, 0).toLocaleString("vi-VN")} đối tượng)`,
      );
    });

  const tat = (tep: string[]) => {
    if (!g) return;
    const ids = tep
      .flatMap((t) => g.lop[t] ?? [])
      .filter((id) => p.lopHienCo.includes(id));
    const lop = { ...g.lop };
    for (const t of tep) delete lop[t];
    p.datGoi({ ...g, lop });
    if (ids.length)
      p.onGoLop(
        ids,
        `Gói rừng theo xã: tắt ${tep.length} xã (gỡ khỏi bản đồ, tệp gói giữ nguyên)`,
      );
  };

  const ds = g
    ? g.chiMuc.donVi.filter(
        (d) =>
          !loc.trim() ||
          `${d.ten} ${d.huyen} ${d.maGoc.join(" ")}`
            .toLowerCase()
            .includes(loc.trim().toLowerCase()),
      )
    : [];
  const soBat = g ? g.chiMuc.donVi.filter((d) => dangBat(d.tep)).length : 0;

  return (
    <>
      <p>
        Mở thư mục gói do bước 9 tạo (không cần mở lại bảng gốc). Tick xã cần
        dùng để đưa lên bản đồ; bỏ tick để gỡ khỏi bản đồ — tệp gói không bị
        xóa.
      </p>
      <div className="hang-nut">
        <label className="nut-tep">
          Chọn thư mục gói…
          <input
            type="file"
            multiple
            {...{ webkitdirectory: "" }}
            onChange={(e) => e.target.files && moGoi([...e.target.files])}
            data-truong="rung-goi-thu-muc"
          />
        </label>
        {g && (
          <span className="chu-phu">
            {g.chiMuc.donVi.length} xã · nguồn {g.chiMuc.nguon.tep} · tách ngày{" "}
            {g.chiMuc.ngayTao.slice(0, 10)} · hệ {g.chiMuc.moTaHe}
          </span>
        )}
      </div>
      {g && (
        <>
          <div className="luoi-lop-rung">
            {LOP_GOI.map((l) => (
              <label key={l}>
                <input
                  type="checkbox"
                  checked={lopChon.includes(l)}
                  onChange={(e) =>
                    datLopChon(
                      e.target.checked
                        ? [...lopChon, l]
                        : lopChon.filter((x) => x !== l),
                    )
                  }
                />
                <span
                  className="o-mau"
                  style={{ background: g.chiMuc.mau[l] }}
                />{" "}
                {NHAN_LOP_XUAT[l]}
              </label>
            ))}
          </div>
          <div className="hang-nut">
            <label>
              Tìm xã:{" "}
              <input
                value={loc}
                onChange={(e) => datLoc(e.target.value)}
                placeholder="tên xã, huyện, mã"
                data-truong="rung-tim-xa"
              />
            </label>
            <label>
              Đơn giản hóa (m):{" "}
              <input
                value={donGian}
                onChange={(e) => datDonGian(e.target.value)}
                size={3}
              />
            </label>
            <span className="chu-phu">Đang bật {soBat} xã.</span>
            {soBat > 0 && (
              <button
                onClick={() => tat(g.chiMuc.donVi.map((d) => d.tep))}
                disabled={p.dang}
              >
                Tắt tất cả
              </button>
            )}
          </div>
          <div className="rung-cuon">
            <table className="bang" data-bang="rung-goi-xa">
              <thead>
                <tr>
                  <th>Bật</th>
                  <th>Xã</th>
                  <th>Huyện</th>
                  <th>Số lô</th>
                  <th>Diện tích (ha)</th>
                  <th>Dung lượng</th>
                </tr>
              </thead>
              <tbody>
                {ds.map((d) => {
                  const on = dangBat(d.tep);
                  return (
                    <tr key={d.tep} className={on ? "chon" : ""}>
                      <td>
                        <input
                          type="checkbox"
                          checked={on}
                          disabled={
                            p.dang || !g.tep.has(d.tep) || lopChon.length === 0
                          }
                          onChange={() => (on ? tat([d.tep]) : bat([d.tep]))}
                          data-xa={d.tep}
                        />
                      </td>
                      <td>{d.ten}</td>
                      <td>{d.huyen}</td>
                      <td>{nguyen(d.soLo)}</td>
                      <td>{so(d.dienTich)}</td>
                      <td>
                        {d.kichThuoc
                          ? `${so(d.kichThuoc / 1048576, 1)} MB`
                          : ""}
                        {g.tep.has(d.tep) ? "" : " — thiếu tệp"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}
