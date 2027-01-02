/**
 * Đo tốc độ giao diện và so với mốc đã ghi (moc.json). Dữ liệu tự sinh, cố định, không phải dữ liệu thật.
 *   node tools/do-toc/do.cjs <thư mục bản dựng>            đo, so với mốc; chậm hơn rõ thì in cảnh báo
 *   node tools/do-toc/do.cjs <thư mục bản dựng> --ghi      ghi kết quả thành mốc mới
 * CPU giảm 4 lần để giống máy yếu. Mỗi lượt đo kèm một phép tính cố định: máy chạy đo nhanh hay chậm thì mốc nhân theo.
 * Chỉ cảnh báo, không chặn phát hành: máy chạy CI dùng chung nên số đo dao động.
 */
const fs = require("fs"), http = require("http"), path = require("path"), os = require("os"), zlib = require("zlib"), crypto = require("crypto");
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
const goc = path.resolve(process.argv[2] || "dist"), ghi = process.argv.includes("--ghi"), MOC = path.join(__dirname, "moc.json"), LUOT = 3;
const HE = { loai: "WGS84" };
const COT = ["XA", "TIEU_KHU", "KHOANH", "LO", "CHU", "NAM", "TRU_LUONG", "DIA_DANH"];
const LOAI = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".wasm": "application/wasm", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp" };

/** Tệp dự án 30 lớp, 49.500 vùng, 5 triệu đỉnh, tô màu theo loại, 12 cột: cỡ 10 xã nặng bật cùng lúc. */
function sinh(thu) {
  const lop = Array.from({ length: 30 }, (_, l) => {
    let g = 7 + l;
    const ngau = () => (g = (g * 48271) % 2147483647) / 2147483647;
    const doiTuong = Array.from({ length: l ? 1500 : 6000 }, (_, i) => {
      const x = 103.6 + (i % 50) * 0.01 + l * 0.0007, y = 21.1 + Math.floor(i / 50) * 0.01 + l * 0.0005;
      const toaDo = Array.from({ length: 100 }, (_, k) => { const a = (k / 100) * 2 * Math.PI, r = 0.0035 + ngau() * 0.001; return [+(x + r * Math.cos(a)).toFixed(7), +(y + r * Math.sin(a)).toFixed(7)]; });
      return { id: `l${l}-${i}`, loai: "vung", toaDo, thuocTinh: { STT: i + 1, LOAI: "L" + (i % 7), DT: +(ngau() * 1e4).toFixed(2), GHICHU: "ô thử " + i, ...Object.fromEntries(COT.map((c, n) => [c, n % 2 ? (i * 7919) % 100003 : `${c} ${i % 97}`])) } };
    });
    return { id: "lop-" + l, ten: "Lớp thử " + (l + 1), nguon: "shp", canhBao: [], he: HE, hien: true, kieu: { mau: ["#d32f2f", "#1976d2", "#388e3c"][l % 3], doDuc: 1, doDucNen: 0.3, netDay: 1, kieuNet: "lien", coKyHieu: 5, hienNhan: false, mauTheo: { truong: "LOAI", bang: Object.fromEntries(["#2e7d32", "#66bb6a", "#1565c0", "#ef6c00", "#c62828", "#6a1b9a", "#9e9d24"].map((m, n) => ["L" + n, m])) } }, doiTuong };
  });
  const luc = "2027-01-01T00:00:00.000Z", duLieu = Buffer.from(JSON.stringify({ phienBan: 1, ten: "Dự án thử tốc độ", heLamViec: HE, lop, taoLuc: luc, suaLuc: luc }));
  const t = path.join(thu, "thu-toc-do.bvtd");
  fs.writeFileSync(t, Buffer.concat([Buffer.from(`BVTD1\n${crypto.createHash("sha256").update(duLieu).digest("hex")}\n`), zlib.gzipSync(duLieu, { level: 1 })]));
  return t;
}
async function mot(b, cong, tep) {
  const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage(), cho = (ms) => p.waitForTimeout(ms), loi = [];
  p.setDefaultTimeout(60_000);
  p.on("pageerror", (e) => loi.push(e.message));
  await p.goto(`http://127.0.0.1:${cong}/`);
  for (const [o, v] of [["ho-ten", "Người Thử"], ["ten-dang-nhap", "canbo"], ["mat-khau", "matkhau2026"], ["mat-khau-lai", "matkhau2026"]]) await p.fill(`[data-truong="${o}"]`, v);
  for (const n of ["gui", "da-cat-ma", "bd-bo-qua"]) await p.click(`[data-nut="${n}"]`);
  await p.selectOption('[data-truong="nen"]', "khong");
  const kq = {};
  let t = Date.now();
  await p.setInputFiles('[data-tep="mo"]', tep);
  await p.waitForFunction(() => document.querySelectorAll('[data-the="lop"] input[type=checkbox]').length >= 30 && !document.querySelector(".quay"));
  kq["Mở dự án 30 lớp, 49.500 vùng"] = Date.now() - t;
  await cho(2500);
  const cdp = await p.context().newCDPSession(p);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  const may = await p.evaluate(() => { const r = []; for (let n = 0; n < 5; n++) { const t = performance.now(); let s = 0; for (let i = 1; i < 2_000_000; i++) s += Math.sqrt(i) % 3; r.push(s > 0 ? performance.now() - t : 0); } return r.sort((a, b) => a - b)[2]; });
  await p.evaluate(() => { window.__lt = []; new PerformanceObserver((l) => l.getEntries().forEach((e) => __lt.push(e.duration))).observe({ entryTypes: ["longtask"] }); });
  const viec = async (ten, f, doi) => { await p.evaluate(() => void (__lt.length = 0)); await f(); await cho(doi); kq[ten] = Math.round(await p.evaluate(() => Math.max(0, ...__lt))); };
  const h = await p.locator(".khung-ban-do").boundingBox(), x = h.x + h.width / 2, y = h.y + h.height / 2;
  // bảng dữ liệu theo lớp đang chọn: chọn lớp nhiều đối tượng nhất
  await p.locator('[data-the="lop"]').getByText("Lớp thử 1", { exact: true }).click();
  await cho(800);
  if (process.env.ANH) await p.screenshot({ path: process.env.ANH });
  await p.mouse.move(x, y);
  await viec("Khựng khi kéo bản đồ", async () => { await p.mouse.down(); for (let i = 0; i < 30; i++) await p.mouse.move(x + Math.sin(i / 5) * 120, y + i * 2), await cho(12); await p.mouse.up(); }, 600);
  await viec("Khựng khi phóng", async () => { for (let i = 0; i < 6; i++) await p.mouse.wheel(0, i < 3 ? -200 : 200), await cho(250); }, 800);
  await viec("Khựng khi Ẩn hết", () => p.getByText("Ẩn hết", { exact: true }).click(), 800);
  await viec("Khựng khi Hiện hết", () => p.getByText("Hiện hết", { exact: true }).click(), 1500);
  await viec("Khựng khi mở Bảng dữ liệu", () => p.locator(".bang-duoi").getByText("Bảng dữ liệu").click(), 1500);
  await p.context().close();
  if (loi.length) throw new Error("Lỗi trang: " + loi.join("; "));
  return { kq, may };
}
(async () => {
  const thu = fs.mkdtempSync(path.join(os.tmpdir(), "do-toc-"));
  const sv = http.createServer((q, r) => {
    const t = path.join(goc, decodeURIComponent(new URL(q.url, "http://x").pathname).replace(/\/$/, "/index.html"));
    if (!t.startsWith(goc + path.sep) || !fs.existsSync(t)) return r.writeHead(404).end();
    r.writeHead(200, { "content-type": LOAI[path.extname(t)] || "application/octet-stream" });
    fs.createReadStream(t).pipe(r);
  });
  await new Promise((ok) => sv.listen(0, "127.0.0.1", ok));
  const b = await chromium.launch({ channel: process.env.KENH || undefined, args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader"] });
  try {
    const tep = sinh(thu), cac = [];
    for (let i = 0; i < LUOT; i++) cac.push(await mot(b, sv.address().port, tep));
    const giua = (a) => a.sort((x, y) => x - y)[a.length >> 1], may = giua(cac.map((c) => c.may)), kq = Object.fromEntries(Object.keys(cac[0].kq).map((k) => [k, giua(cac.map((c) => c.kq[k]))]));
    if (ghi) return fs.writeFileSync(MOC, JSON.stringify({ may: +may.toFixed(1), kq }, null, 2) + "\n"), console.log("Đã ghi mốc", kq);
    const moc = JSON.parse(fs.readFileSync(MOC, "utf8")), tl = may / moc.may, dong = ["| Việc | Mốc (ms) | Nay (ms) | |", "|---|---:|---:|---|"];
    let cham = 0;
    for (const [k, v] of Object.entries(kq)) {
      // dưới 50 ms trình duyệt không ghi nhận: coi như 50
      const m = Math.max(50, moc.kq[k] ?? 50) * tl, xau = v > m * 1.5 && v - m > 50;
      dong.push(`| ${k} | ${Math.round(m)} | ${v < 50 ? "dưới 50" : v} | ${xau ? "**chậm hơn rõ**" : "đạt"} |`);
      if (xau) cham++, console.log(`::warning title=Chậm hơn bản mốc::${k}: ${v} ms, mốc ${Math.round(m)} ms`);
    }
    const chu = `### Tốc độ giao diện (CPU giảm 4 lần, máy đo bằng ${tl.toFixed(2)} lần máy mốc về thời gian tính)\n\n${dong.join("\n")}\n`;
    console.log(chu);
    if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, chu);
    if (cham) process.exitCode = 1;
  } finally {
    await b.close();
    sv.close();
    fs.rmSync(thu, { recursive: true, force: true });
  }
})().catch((e) => (console.error(e), process.exit(2)));
