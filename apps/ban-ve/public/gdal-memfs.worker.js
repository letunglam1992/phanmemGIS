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

self.onmessage = async (e) => {
  const { id, ham, args } = e.data;
  try {
    const g = await san;
    let kq;
    if (ham === "ghi") kq = await ghi(g, args[0]);
    else if (ham === "xoa") kq = xoa(g, args[0]);
    else if (ham === "getFileBytes") {
      kq = await g.getFileBytes(args[0]);
      self.postMessage({ id, kq }, [kq.buffer]);
      return;
    } else kq = await g[ham](...args);
    self.postMessage({ id, kq });
  } catch (err) {
    self.postMessage({ id, loi: String((err && err.message) || err) });
  }
};
