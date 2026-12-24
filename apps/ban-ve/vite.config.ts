import { createReadStream, existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, extname, join, relative } from "node:path";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

const require = createRequire(import.meta.url);
const goc = (goi: string) => dirname(require.resolve(`${goi}/package.json`));

/**
 * Tài nguyên tĩnh lấy từ node_modules / thư mục tai-nguyen lúc dựng — chạy hoàn toàn trên máy, không tải từ Internet:
 * - /cesium/: Workers, Assets, ThirdParty, Widgets của CesiumJS (Apache-2.0).
 * - /ocr/: lõi Tesseract (WebAssembly) và dữ liệu tiếng Việt (như phần mềm GPMB).
 * - /phong/: phông Liberation Serif (SIL OFL) nhúng vào PDF; /fonts/: phông giao diện Be Vietnam Pro (SIL OFL).
 */
const THU_MUC: Record<string, string> = {
  cesium: join(goc("cesium"), "Build/Cesium"),
  phong: join(__dirname, "tai-nguyen/phong"),
  fonts: join(__dirname, "tai-nguyen/fonts"),
};
const TEP_OCR: Record<string, string> = {
  "worker.min.js": join(goc("tesseract.js"), "dist/worker.min.js"),
  ...Object.fromEntries(
    ["tesseract-core-lstm.wasm.js", "tesseract-core-simd-lstm.wasm.js", "tesseract-core-relaxedsimd-lstm.wasm.js"].map((f) => [f, join(goc("tesseract.js-core"), f)]),
  ),
  "vie.traineddata.gz": join(goc("@tesseract.js-data/vie"), "4.0.0_best_int/vie.traineddata.gz"),
};

/** /gdal/: GDAL WebAssembly (gdal3.js, LGPL-2.1+) — đọc MapInfo TAB, Shapefile; nạp khi cần. */
const TEP_GDAL: Record<string, string> = Object.fromEntries(
  ["gdal3.js", "gdal3WebAssembly.wasm", "gdal3WebAssembly.data"].map((f) => [f, join(goc("gdal3.js"), "dist/package", f)]),
);

const MIME: Record<string, string> = { ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".wasm": "application/wasm", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".ttf": "font/ttf", ".xml": "application/xml" };

function* duyet(d: string): Generator<string> {
  for (const t of readdirSync(d)) {
    const p = join(d, t);
    if (statSync(p).isDirectory()) yield* duyet(p);
    else yield p;
  }
}

function taiNguyenMay(): Plugin {
  return {
    name: "ban-ve-tai-nguyen",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = decodeURIComponent((req.url ?? "").split("?")[0]!);
        const m = /^\/(cesium|phong|fonts|ocr|gdal)\/(.+)$/.exec(url);
        if (!m) return next();
        const f = m[1] === "ocr" ? TEP_OCR[m[2]!] : m[1] === "gdal" ? TEP_GDAL[m[2]!] : join(THU_MUC[m[1]!]!, m[2]!);
        if (!f || !existsSync(f) || statSync(f).isDirectory()) return next();
        res.setHeader("Content-Type", MIME[extname(f)] ?? "application/octet-stream");
        createReadStream(f).pipe(res);
      });
    },
    generateBundle() {
      for (const [ten, d] of Object.entries(THU_MUC)) {
        for (const f of duyet(d)) {
          if (ten === "cesium" && /\.(cjs|d\.ts)$|^Cesium\.js$|^index\.js$/.test(relative(d, f))) continue;
          this.emitFile({ type: "asset", fileName: `${ten}/${relative(d, f).replace(/\\/g, "/")}`, source: readFileSync(f) });
        }
      }
      for (const [ten, f] of Object.entries(TEP_OCR)) this.emitFile({ type: "asset", fileName: `ocr/${ten}`, source: readFileSync(f) });
      for (const [ten, f] of Object.entries(TEP_GDAL)) this.emitFile({ type: "asset", fileName: `gdal/${ten}`, source: readFileSync(f) });
    },
  };
}

// CI phát hành tự động đặt BVTD_PHIEN_BAN = 0.2.<số lần chạy> (trùng phiên bản bộ cài, xem build-windows.yml)
const PHIEN_BAN = process.env.BVTD_PHIEN_BAN || (JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")) as { version: string }).version;

export default defineConfig({
  plugins: [react(), taiNguyenMay()],
  define: { __PHIEN_BAN__: JSON.stringify(PHIEN_BAN), __NGAY_DUNG__: JSON.stringify(new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10).split("-").reverse().join("/")) },
  base: "./",
  // Luồng nền (src/nen) dùng import động (exceljs, gdal3.js) → cần định dạng ES cho worker.
  worker: { format: "es" },
  // sqlite-wasm tự tìm tệp .wasm cạnh mã của nó: không gộp sẵn khi chạy phát triển
  optimizeDeps: { exclude: ["@sqlite.org/sqlite-wasm"] },
  clearScreen: false,
  server: { port: 5183, strictPort: true, fs: { allow: ["../.."] } },
  // acad-ts (đọc DWG) dùng tên lớp (constructor.name) để ghi DXF — giữ tên lớp khi nén mã, nếu không sẽ lỗi "… is not a DXF subclass".
  esbuild: { keepNames: true },
  build: { target: "es2022", chunkSizeWarningLimit: 8000 },
});
