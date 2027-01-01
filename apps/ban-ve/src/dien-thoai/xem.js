// Trang xem bản đồ trên điện thoại: chạy một mình từ tệp, không gọi mạng. Dữ liệu do loi/xuat/dien-thoai.ts ghi.
"use strict";
(async () => {
  const $ = (i) => document.getElementById(i), so = (v, n) => v.toLocaleString("vi-VN", { minimumFractionDigits: n, maximumFractionDigits: n });
  const bao = (s) => { $("bao").textContent = s; $("bao").hidden = !s; };
  if (typeof DecompressionStream === "undefined") return bao("Trình duyệt này quá cũ, không mở được dữ liệu trong tệp. Cập nhật Chrome rồi mở lại.");
  let D;
  try {
    const s = atob($("dl").textContent.trim()), u = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
    D = JSON.parse(await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream("gzip"))).text());
  } catch (e) {
    return bao("Tệp bị hỏng hoặc chép chưa hết. Chép lại tệp từ máy tính.");
  }
  $("dl").remove();
  $("ten").textContent = D.ten;
  const [E0, N0] = D.goc, c = $("c"), kh = $("kh");
  // tọa độ trong máy: x = Đông − E0, y = N0 − Bắc (mét), trục y hướng xuống như màn hình
  const da = (h, a, b) => { const p = (a - h.a0) * h.sa, q = (b - h.b0) * h.sb, w = [1, p, q, p * p, p * q, q * q, p * p * p, p * p * q, p * q * q, q * q * q]; let x = 0, y = 0; for (let i = 0; i < 10; i++) { x += h.x[i] * w[i]; y += h.y[i] * w[i]; } return [x, y]; };
  const tuGps = (lon, lat) => { const p = da(D.vao, lon, lat); return [p[0] - E0, N0 - p[1]]; };

  for (const l of D.lop) {
    l.bat = l.hien;
    for (const d of l.dt) {
      d.k = [1e9, 1e9, -1e9, -1e9];
      d.v = d.v.map((r) => {
        const f = new Float32Array(r.length);
        let x = 0, y = 0;
        for (let i = 0; i < r.length; i += 2) {
          x += r[i]; y += r[i + 1];
          const a = (f[i] = x / 100), b = (f[i + 1] = y / 100);
          if (a < d.k[0]) d.k[0] = a; if (b < d.k[1]) d.k[1] = b; if (a > d.k[2]) d.k[2] = a; if (b > d.k[3]) d.k[3] = b;
        }
        return f;
      });
    }
    // gom đối tượng gần nhau, cùng màu thành một nét vẽ: kéo bản đồ không phải vẽ từng thửa
    const o = Math.max(D.rong[0], D.rong[1]) / 12, nhom = new Map();
    for (const d of l.dt) {
      const kh = d.m + "|" + d.l + "|" + Math.floor((d.k[0] + d.k[2]) / 2 / o) + "|" + Math.floor((d.k[1] + d.k[3]) / 2 / o);
      let g = nhom.get(kh);
      if (!g) nhom.set(kh, (g = { m: d.m, l: d.l, k: [1e9, 1e9, -1e9, -1e9], p: new Path2D() }));
      for (let i = 0; i < 4; i++) g.k[i] = i < 2 ? Math.min(g.k[i], d.k[i]) : Math.max(g.k[i], d.k[i]);
      if (d.l === "p") continue;
      for (const r of d.v) { for (let i = 0; i < r.length; i += 2) i ? g.p.lineTo(r[i], r[i + 1]) : g.p.moveTo(r[0], r[1]); if (d.l === "v") g.p.closePath(); }
    }
    l.nhom = [...nhom.values()];
    l.diem = l.dt.filter((d) => d.l === "p");
  }
  const anh = (await Promise.all(D.anh.map((a) => new Promise((ok) => { const i = new Image(); i.onload = () => ok({ ...a, i }); i.onerror = () => ok(null); i.src = a.src; })))).filter(Boolean);
  let batAnh = true;

  let W = 0, H = 0, tl = 1, tam = [0, 0], s0 = 1, cho = 0, tVe = 0, veCuoi = null;
  let gps = null, theo = 0, doDs = null, bam = null;
  const X = (x) => (x - tam[0]) * tl + W / 2, Y = (y) => (y - tam[1]) * tl + H / 2;
  const coMan = () => { W = kh.clientWidth; H = kh.clientHeight; const r = Math.min(window.devicePixelRatio || 1, 2); c.width = W * r; c.height = H * r; c.style.width = W + "px"; c.style.height = H + "px"; };
  const hetKhu = () => { const t = 64; tl = Math.min(W / D.rong[0], (H - 2 * t) / D.rong[1]) * 0.94; s0 = tl; tam = [D.rong[0] / 2, D.rong[1] / 2]; ve(); };
  const thay = (k) => X(k[2]) > 0 && X(k[0]) < W && Y(k[3]) > 0 && Y(k[1]) < H;

  function veNgay() {
    const t0 = performance.now(), g = c.getContext("2d"), r = c.width / W;
    c.style.transform = "";
    g.setTransform(r, 0, 0, r, 0, 0);
    g.fillStyle = "#e9efec"; g.fillRect(0, 0, W, H);
    if (batAnh) for (const a of anh) g.drawImage(a.i, X(a.k[0]), Y(a.k[1]), (a.k[2] - a.k[0]) * tl, (a.k[3] - a.k[1]) * tl);
    for (const l of D.lop) {
      if (!l.bat) continue;
      g.setTransform(r * tl, 0, 0, r * tl, r * X(0), r * Y(0));
      g.lineJoin = "round"; g.lineWidth = l.net / tl;
      for (const q of l.nhom) {
        if (q.l === "p" || !thay(q.k)) continue;
        const m = D.mau[q.m];
        if (q.l === "v" && !m.trong && l.nen) { g.globalAlpha = l.nen; g.fillStyle = m.m; g.fill(q.p, "nonzero"); }
        g.globalAlpha = l.duc; g.strokeStyle = m.m; g.stroke(q.p);
      }
      g.setTransform(r, 0, 0, r, 0, 0);
      g.globalAlpha = l.duc;
      for (const d of l.diem) { if (!thay(d.k)) continue; g.beginPath(); g.arc(X(d.k[0]), Y(d.k[1]), 5, 0, 7); g.fillStyle = D.mau[d.m].m; g.fill(); g.lineWidth = 1.5; g.strokeStyle = "#fff"; g.stroke(); }
      g.globalAlpha = 1;
      if (l.nhan) {
        let dem = 0;
        g.font = "600 13px system-ui,sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.lineWidth = 3; g.strokeStyle = "#fff"; g.fillStyle = "#17332a";
        for (const d of l.dt) {
          if (!d.n || !thay(d.k) || (d.l !== "p" && Math.max(d.k[2] - d.k[0], d.k[3] - d.k[1]) * tl < 46)) continue;
          const x = X((d.k[0] + d.k[2]) / 2), y = Y((d.k[1] + d.k[3]) / 2) - (d.l === "p" ? 14 : 0), chu = d.n.split("\n")[0].slice(0, 32);
          g.strokeText(chu, x, y); g.fillText(chu, x, y);
          if (++dem > 250) break;
        }
      }
    }
    if (bam && bam.d) { g.lineWidth = 4; g.strokeStyle = "#ffb300"; g.beginPath(); for (const v of bam.d.v) { for (let i = 0; i < v.length; i += 2) i ? g.lineTo(X(v[i]), Y(v[i + 1])) : g.moveTo(X(v[0]), Y(v[1])); if (bam.d.l === "v") g.closePath(); } g.stroke(); }
    if (bam) { g.strokeStyle = "#c62828"; g.lineWidth = 2; g.beginPath(); const x = X(bam.p[0]), y = Y(bam.p[1]); g.moveTo(x - 9, y); g.lineTo(x + 9, y); g.moveTo(x, y - 9); g.lineTo(x, y + 9); g.stroke(); }
    if (doDs && doDs.length) {
      g.beginPath(); doDs.forEach((p, i) => (i ? g.lineTo(X(p[0]), Y(p[1])) : g.moveTo(X(p[0]), Y(p[1]))));
      if (doDs.length > 2) { g.closePath(); g.fillStyle = "#ffb30044"; g.fill(); }
      g.lineWidth = 3; g.strokeStyle = "#e65100"; g.stroke(); g.fillStyle = "#e65100";
      for (const p of doDs) { g.beginPath(); g.arc(X(p[0]), Y(p[1]), 4, 0, 7); g.fill(); }
    }
    if (gps) {
      const x = X(gps.p[0]), y = Y(gps.p[1]);
      g.beginPath(); g.arc(x, y, Math.max(6, gps.sai * tl), 0, 7); g.fillStyle = "#1a73e833"; g.fill(); g.lineWidth = 1; g.strokeStyle = "#1a73e8"; g.stroke();
      g.beginPath(); g.arc(x, y, 7, 0, 7); g.fillStyle = "#1a73e8"; g.fill(); g.lineWidth = 2.5; g.strokeStyle = "#fff"; g.stroke();
    }
    veCuoi = { tl, tam: [...tam] };
    const m = (W * 0.28) / tl, b = 10 ** Math.floor(Math.log10(m)), t = m >= 5 * b ? 5 * b : m >= 2 * b ? 2 * b : b;
    $("thuoc").style.width = t * tl + "px";
    $("chu").textContent = (t >= 1000 ? so(t / 1000, 0) + " km" : so(t, t < 1 ? 1 : 0) + " m") + (doDs ? " · " + chuDo() : "");
    tVe = performance.now() - t0;
  }
  /** Đang kéo: máy vẽ kịp thì vẽ, không kịp thì dời hình cũ rồi vẽ lại khi ngừng tay. */
  function ve(nghi) {
    clearTimeout(cho);
    if (!nghi || tVe < 24 || !veCuoi) return void requestAnimationFrame(veNgay);
    const k = tl / veCuoi.tl, x = (veCuoi.tam[0] - tam[0]) * tl + W / 2 - (W / 2) * k, y = (veCuoi.tam[1] - tam[1]) * tl + H / 2 - (H / 2) * k;
    c.style.transform = `translate(${x}px,${y}px) scale(${k})`;
    cho = setTimeout(veNgay, 120);
  }
  const phong = (k, x, y) => { const a = (x - W / 2) / tl + tam[0], b = (y - H / 2) / tl + tam[1]; tl = Math.min(60, Math.max(s0 / 4, tl * k)); tam = [a - (x - W / 2) / tl, b - (y - H / 2) / tl]; };

  const chuDo = () => {
    if (!doDs.length) return "chạm để đặt điểm đo";
    let dai = 0, dt = 0;
    doDs.forEach((p, i) => { if (i) dai += Math.hypot(p[0] - doDs[i - 1][0], p[1] - doDs[i - 1][1]); const q = doDs[(i + 1) % doDs.length]; dt += p[0] * q[1] - q[0] * p[1]; });
    return so(dai, 1) + " m" + (doDs.length > 2 ? " · " + so(Math.abs(dt) / 2, 0) + " m² (" + so(Math.abs(dt) / 2e4, 3) + " ha)" : "");
  };
  const trongVung = (d, x, y) => { let t = false; for (const r of d.v) for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if (r[i + 1] > y !== r[j + 1] > y && x < ((r[j] - r[i]) * (y - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) t = !t; return t; };
  const ganDuong = (d, x, y, e) => d.v.some((r) => { for (let i = 0; i < r.length; i += 2) { const a = r[i], b = r[i + 1], p = i ? r[i - 2] : a, q = i ? r[i - 1] : b, dx = a - p, dy = b - q, t = Math.max(0, Math.min(1, ((x - p) * dx + (y - q) * dy) / (dx * dx + dy * dy || 1))); if (Math.hypot(p + t * dx - x, q + t * dy - y) <= e) return true; } return false; });
  const the = (t, chu) => { const e = document.createElement(t); if (chu !== undefined) e.textContent = chu; return e; };
  const dauBang = (b, ten) => { b.replaceChildren(); const d = the("div"), n = the("button", "Đóng"); d.className = "dau"; n.onclick = () => { b.hidden = true; if (b.id === "b-tt") { bam = null; ve(); } }; d.append(the("b", ten), n); b.append(d); b.scrollTop = 0; };
  const hang = (bg, a, b) => { const r = the("tr"); r.append(the("td", a), the("td", b)); bg.append(r); };

  function cham(px, py) {
    const x = (px - W / 2) / tl + tam[0], y = (py - H / 2) / tl + tam[1], e = 14 / tl;
    if (doDs) { doDs.push([x, y]); return ve(); }
    const ds = [];
    for (const l of [...D.lop].reverse()) { if (!l.bat) continue; for (const d of l.dt) if (x >= d.k[0] - e && x <= d.k[2] + e && y >= d.k[1] - e && y <= d.k[3] + e && (d.l === "v" ? trongVung(d, x, y) : ganDuong(d, x, y, e))) ds.push([l, d]); if (ds.length > 20) break; }
    bam = { p: [x, y], d: ds[0] && ds[0][1] };
    const b = $("b-tt");
    dauBang(b, ds.length ? ds[0][1].n ? ds[0][1].n.split("\n")[0] : ds[0][0].ten : "Điểm vừa chạm");
    const t = the("table"), ll = da(D.ra, E0 + x, N0 - y);
    hang(t, "X (Bắc), Y (Đông)", so(N0 - y, 1) + "; " + so(E0 + x, 1)); hang(t, "Vĩ độ, kinh độ", ll[1].toFixed(6) + ", " + ll[0].toFixed(6));
    b.append(t);
    for (const [l, d] of ds) { b.append(the("b", l.ten)); const g = the("table"); if (d.n) hang(g, "Nhãn", d.n); if (d.s) hang(g, d.l === "v" ? "Diện tích" : "Chiều dài", d.l === "v" ? so(d.s, 1) + " m² (" + so(d.s / 1e4, 4) + " ha)" : so(d.s, 1) + " m"); (d.t || []).forEach((v, i) => { if (v !== null && v !== "") hang(g, l.cot[i], typeof v === "number" ? v.toLocaleString("vi-VN", { maximumFractionDigits: 4 }) : String(v)); }); b.append(g); }
    $("b-lop").hidden = true; b.hidden = false; ve();
  }

  const ngon = new Map();
  let dau = null, daKeo = false;
  kh.addEventListener("pointerdown", (e) => { try { kh.setPointerCapture(e.pointerId); } catch {} ngon.set(e.pointerId, [e.clientX, e.clientY]); if (ngon.size === 1) { dau = [e.clientX, e.clientY]; daKeo = false; } else daKeo = true; });
  kh.addEventListener("pointermove", (e) => {
    const t = ngon.get(e.pointerId);
    if (!t) return;
    const m = [e.clientX, e.clientY];
    if (ngon.size === 1) {
      if (!daKeo && Math.hypot(m[0] - dau[0], m[1] - dau[1]) < 8) return;
      if (!daKeo) { daKeo = true; theo = 0; t[0] = dau[0]; t[1] = dau[1]; }
      tam[0] -= (m[0] - t[0]) / tl; tam[1] -= (m[1] - t[1]) / tl;
    } else if (ngon.size === 2) {
      const k = [...ngon.keys()].find((i) => i !== e.pointerId), q = ngon.get(k), a = Math.hypot(t[0] - q[0], t[1] - q[1]), b = Math.hypot(m[0] - q[0], m[1] - q[1]);
      tam[0] -= (m[0] - t[0]) / 2 / tl; tam[1] -= (m[1] - t[1]) / 2 / tl;
      if (a > 5) phong(b / a, (m[0] + q[0]) / 2, (m[1] + q[1]) / 2);
    }
    ngon.set(e.pointerId, m); ve(true);
  });
  const tha = (e) => { if (!ngon.delete(e.pointerId)) return; if (!ngon.size && !daKeo && e.type === "pointerup") cham(e.clientX, e.clientY); else if (!ngon.size) ve(); };
  kh.addEventListener("pointerup", tha); kh.addEventListener("pointercancel", tha);
  kh.addEventListener("wheel", (e) => { e.preventDefault(); phong(Math.exp(-e.deltaY / 400), e.clientX, e.clientY); ve(true); }, { passive: false });
  $("n-cong").onclick = () => { phong(1.6, W / 2, H / 2); ve(); };
  $("n-tru").onclick = () => { phong(1 / 1.6, W / 2, H / 2); ve(); };
  $("n-het").onclick = () => { theo = 0; hetKhu(); };
  $("n-do").onclick = () => { doDs = doDs ? null : []; $("n-do").setAttribute("aria-pressed", String(!!doDs)); bam = null; $("b-tt").hidden = true; ve(); };
  const mot = (b, ten, mau, bat, doi) => { const l = the("label"), i = the("input"), o = the("span"); i.type = "checkbox"; i.checked = bat; i.onchange = () => { doi(i.checked); ve(); }; o.className = "o"; o.style.background = mau; l.append(i, o, the("span", ten)); b.append(l); };
  $("n-lop").onclick = () => {
    const b = $("b-lop");
    if (!b.hidden) return void (b.hidden = true);
    dauBang(b, "Lớp trên bản đồ");
    for (const l of [...D.lop].reverse()) mot(b, l.ten + " (" + l.dt.length.toLocaleString("vi-VN") + ")", l.mau, l.bat, (v) => (l.bat = v));
    if (anh.length) mot(b, "Ảnh nền", "#8aa399", batAnh, (v) => (batAnh = v));
    $("b-tt").hidden = true; b.hidden = false;
  };
  $("n-ve").onclick = () => { const b = $("b-lop"); dauBang(b, D.ten); for (const s of D.ghiChu) { const p = the("p", s); p.className = "nho"; b.append(p); } $("b-tt").hidden = true; b.hidden = false; };

  let canh = null;
  $("n-vt").onclick = () => {
    if (canh !== null) { navigator.geolocation.clearWatch(canh); canh = null; gps = null; bao(""); $("n-vt").setAttribute("aria-pressed", "false"); return ve(); }
    const KHAC = " Dùng bản .kmz của khu này bằng ứng dụng bản đồ có định vị.";
    if (!navigator.geolocation) return bao("Trình duyệt này không cho trang mở từ tệp lấy vị trí." + KHAC);
    theo = 1; bao("Đang chờ vị trí từ điện thoại…"); $("n-vt").setAttribute("aria-pressed", "true");
    canh = navigator.geolocation.watchPosition((v) => {
      const p = tuGps(v.coords.longitude, v.coords.latitude), r = D.rong, x = Math.max(-p[0], 0, p[0] - r[0]), y = Math.max(-p[1], 0, p[1] - r[1]), xa = Math.hypot(x, y);
      if (xa > 2e4) { gps = null; bao("Vị trí của điện thoại cách khu này hơn 20 km."); return; }
      gps = { p, sai: v.coords.accuracy };
      bao(xa > 0 ? "Đang ở ngoài khu, cách mép bản đồ " + so(xa, 0) + " m. Sai số định vị " + so(gps.sai, 0) + " m." : "Sai số định vị " + so(gps.sai, 0) + " m.");
      if (theo) { tam = [...p]; if (theo === 1 && tl < 0.5) tl = 0.5; theo = 2; }
      ve();
    }, (e) => {
      if (e.code === 1) { navigator.geolocation.clearWatch(canh); canh = null; gps = null; $("n-vt").setAttribute("aria-pressed", "false"); bao("Điện thoại không cho trang này lấy vị trí: trình duyệt chặn trang mở từ tệp, hoặc quyền vị trí đang tắt." + KHAC); }
      else bao("Chưa bắt được vị trí. Bật định vị, ra chỗ thoáng rồi chờ thêm.");
    }, { enableHighAccuracy: true, maximumAge: 2000, timeout: 30000 });
  };
  addEventListener("resize", () => { coMan(); ve(); });
  coMan(); hetKhu();
  document.body.dataset.xong = "1";
})();
