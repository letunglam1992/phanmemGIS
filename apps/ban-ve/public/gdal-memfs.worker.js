/* Luồng GDAL riêng cho tệp MapInfo lớn (bản đồ rừng).
 * Lý do: gdal3.js khi chạy trong worker tự gắn tệp bằng WORKERFS — với tệp .MAP hàng trăm MB,
 * Chromium đọc lặp từng lát nhỏ và bộ nhớ tăng không giới hạn (đã đo: > 9 GB, không xong).
 * Ở đây ghi tệp vào MEMFS theo khối 16 MB rồi mở bằng đường dẫn "/input/…" (gdal3.js coi là tệp nội bộ).
 * Đã đo trên SONLA_RUNG (MAP 552 MB, DAT 241 MB): ghi 4 s, mở 17 s, bộ nhớ ~1,5 GB. */
/* global importScripts, initGdalJs */
importScripts("./gdal/gdal3.js");

const san = initGdalJs({
  paths: { wasm: "./gdal/gdal3WebAssembly.wasm", data: "./gdal/gdal3WebAssembly.data", js: "./gdal/gdal3.js" },
  useWorker: false,
}).then((g) => {
  for (const d of ["/input", "/output"]) {
    try { g.Module.FS.mkdir(d); } catch (_) { /* đã có */ }
  }
  return g;
});

async function ghi(g, files) {
  const FS = g.Module.FS;
  const ten = [];
  for (const f of files) {
    const p = "/input/" + f.name;
    try { FS.unlink(p); } catch (_) { /* chưa có */ }
    const s = FS.open(p, "w");
    const KHOI = 16 * 1024 * 1024;
    for (let o = 0; o < f.size; o += KHOI) {
      const b = new Uint8Array(await f.slice(o, Math.min(f.size, o + KHOI)).arrayBuffer());
      FS.write(s, b, 0, b.length);
    }
    FS.close(s);
    ten.push(p);
  }
  return ten;
}

function xoa(g, ten) {
  for (const p of ten) {
    try { g.Module.FS.unlink(p); } catch (_) { /* bỏ qua */ }
  }
}

/* Tệp kết quả lớn nằm trên đĩa (OPFS của trình duyệt), không nằm trong bộ nhớ: bản đồ rừng toàn tỉnh tách nhiều lớp ra GeoPackage
 * 2–3 GB, để ở MEMFS thì tiến trình hết bộ nhớ và màn hình đen. Gắn bằng cách thay thao tác đọc, ghi của nút tệp MEMFS cùng tên. */
let dia = null; // { ten, tay, loi }
const DIA_TAM = "gdal-tam";
async function dongDia(g) {
  if (!dia) return;
  const d = dia;
  dia = null;
  try { g.Module.FS.unlink("/output/" + d.ten); } catch (_) { /* chưa tạo */ }
  try { d.tay.close(); } catch (_) { /* đã đóng */ }
}
async function moDia(g, ten) {
  await dongDia(g);
  const FS = g.Module.FS;
  let tay;
  try {
    const goc = await navigator.storage.getDirectory();
    await goc.removeEntry(DIA_TAM, { recursive: true }).catch(() => {}); // tệp tạm của lần trước (kể cả lần bị ngắt)
    const h = await (await goc.getDirectoryHandle(DIA_TAM, { create: true })).getFileHandle(ten, { create: true });
    tay = await h.createSyncAccessHandle();
  } catch (_) {
    return false; // máy không hỗ trợ: dùng bộ nhớ như trước
  }
  dia = { ten, tay, loi: "" };
  const thu = (f) => {
    try { return f(); } catch (err) {
      if (dia) dia.loi = err && err.name === "QuotaExceededError" ? "Ổ đĩa không đủ chỗ trống để ghi tệp GeoPackage." : `Không ghi được tệp tạm: ${(err && err.message) || err}`;
      throw new FS.ErrnoError(29); // EIO
    }
  };
  const out = FS.lookupPath("/output").node;
  if (!out.gocOps) {
    out.gocOps = out.node_ops;
    out.node_ops = { ...out.gocOps, mknod(cha, t, mode, dev) {
      const n = out.gocOps.mknod(cha, t, mode, dev);
      if (!dia || t !== dia.ten) return n;
      const { tay: k, ghiThu } = dia;
      n.node_ops = { ...n.node_ops,
        getattr: (x) => { const r = out.gocFile.getattr(x); r.size = k.getSize(); r.blocks = Math.ceil(r.size / 4096); return r; },
        setattr: (x, attr) => { out.gocFile.setattr(x, { ...attr, size: undefined }); if (attr.size !== undefined) ghiThu(() => k.truncate(attr.size)); } };
      n.stream_ops = {
        llseek(st, o, tu) { const v = tu === 1 ? o + st.position : tu === 2 ? o + k.getSize() : o; if (v < 0) throw new FS.ErrnoError(28); return v; },
        read: (_st, b, o, dai, vt) => ghiThu(() => k.read(new Uint8Array(b.buffer, b.byteOffset + o, dai), { at: vt })),
        write: (_st, b, o, dai, vt) => { if (!dai) return 0; const m = ghiThu(() => k.write(new Uint8Array(b.buffer, b.byteOffset + o, dai), { at: vt })); if (m < dai) { if (dia) dia.loi = "Ổ đĩa không đủ chỗ trống để ghi tệp GeoPackage."; throw new FS.ErrnoError(29); } return m; },
        fsync: () => 0,
      };
      return n;
    } };
    const thuMau = out.gocOps.mknod(out, ".mau", 33206, 0);
    out.gocFile = thuMau.node_ops;
    out.gocOps.unlink(out, ".mau");
  }
  dia.ghiThu = thu;
  return true;
}
/** Đóng tệp trên đĩa, trả về File (đọc dần từ đĩa, không nạp vào bộ nhớ). */
async function layDia() {
  if (!dia) throw new Error("Chưa có tệp kết quả.");
  const { ten, tay } = dia;
  tay.flush();
  tay.close();
  dia = null;
  const goc = await navigator.storage.getDirectory();
  return (await (await goc.getDirectoryHandle(DIA_TAM)).getFileHandle(ten)).getFile();
}
async function boDia(g) {
  await dongDia(g);
  try { await (await navigator.storage.getDirectory()).removeEntry(DIA_TAM, { recursive: true }); } catch (_) { /* không có */ }
}
/** Đọc một đoạn tệp trong MEMFS (khi không dùng được đĩa): không chép cả tệp một lần. */
function docDoan(g, p, tu, dai) {
  const FS = g.Module.FS, s = FS.open(p, "r"), b = new Uint8Array(dai);
  const n = FS.read(s, b, 0, dai, tu);
  FS.close(s);
  return n === dai ? b : b.slice(0, n);
}

self.onmessage = async (e) => {
  const { id, ham, args } = e.data;
  try {
    const g = await san;
    let kq;
    if (ham === "ghi") kq = await ghi(g, args[0]);
    else if (ham === "xoa") kq = xoa(g, args[0]);
    else if (ham === "moDia") kq = await moDia(g, args[0]);
    else if (ham === "layDia") kq = await layDia();
    else if (ham === "boDia") kq = await boDia(g);
    else if (ham === "docDoan") {
      kq = docDoan(g, ...args);
      self.postMessage({ id, kq }, [kq.buffer]);
      return;
    } else if (ham === "getFileBytes") {
      kq = await g.getFileBytes(args[0]);
      self.postMessage({ id, kq }, [kq.buffer]);
      return;
    } else kq = await g[ham](...args);
    self.postMessage({ id, kq });
  } catch (err) {
    self.postMessage({ id, loi: (dia && dia.loi) || String((err && err.message) || err) });
  }
};
