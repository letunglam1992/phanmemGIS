/** Hướng dẫn trong phần mềm (F1): bài làm theo từng bước ngay trên màn hình, và tra cứu trong tài liệu docs/02-huong-dan-su-dung.md. */
import { useState } from "react";
import { khongDau } from "../loi/nhap/bang";
import { BAI, baiDaXong, type MaBai } from "./bai-huong-dan";
import { Hop } from "./Hop";
import { MUC_HD, than } from "./van-ban-huong-dan";

export { tachMuc } from "./van-ban-huong-dan";

export function HopHuongDan({ onDong, onBai, onLuyenTap }: { onDong(): void; onBai(ma: MaBai): void; onLuyenTap(): void }) {
  const muc = MUC_HD;
  const [the, datThe] = useState<"bai" | "tra">("bai");
  const [xong] = useState(baiDaXong);
  const [q, datQ] = useState("");
  const [mo, datMo] = useState(0);
  const tu = khongDau(q).split(/\s+/).filter(Boolean);
  const khop = muc.map((m, i) => ({ m, i, n: khongDau(`${m.ten}\n${m.dong.join("\n")}`) })).filter((x) => tu.every((t) => x.n.includes(t)));
  // Mục có từ tìm trong tên đứng trước.
  if (tu.length) khop.sort((x, y) => Number(tu.every((t) => khongDau(y.m.ten).includes(t))) - Number(tu.every((t) => khongDau(x.m.ten).includes(t))));
  const dang = khop.find((x) => x.i === mo) ?? khop[0];
  return (
    <Hop tieuDe="Hướng dẫn sử dụng" rong={1000} onDong={onDong} chan={<><span className="tt">Phím F1 mở hướng dẫn. Trong mỗi hộp thoại, nút dấu hỏi mở đúng phần nói về hộp đó.</span><span className="gian" /><button onClick={onDong}>Đóng</button></>}>
      <div className="tab-nho" role="tablist">
        <button role="tab" aria-selected={the === "bai"} className={the === "bai" ? "chon" : ""} onClick={() => datThe("bai")} data-the-hd="bai">Làm theo từng bước</button>
        <button role="tab" aria-selected={the === "tra"} className={the === "tra" ? "chon" : ""} onClick={() => datThe("tra")} data-the-hd="tra">Tra cứu</button>
      </div>
      {the === "bai" ? (
        <div className="ds-bai">
          <p className="tt">Chọn một bài: phần mềm khoanh sáng đúng nút cần bấm, anh/chị tự bấm và đi tiếp. Bài ghi "có dữ liệu luyện tập" mở một tab riêng với số liệu tự đặt, không đụng tới dự án đang làm.</p>
          <ul>
            {(Object.keys(BAI) as MaBai[]).map((m, i) => (
              <li key={m}>
                <button onClick={() => onBai(m)} data-bai={m}>
                  <i aria-hidden>{xong.has(m) ? "✓" : i + 1}</i>
                  <span><b>{BAI[m].ten}</b><small>{BAI[m].moTa}</small><small>{BAI[m].buoc.length} bước{BAI[m].luyenTap ? ", có dữ liệu luyện tập" : ""}{xong.has(m) ? ", đã làm" : ""}</small></span>
                </button>
              </li>
            ))}
          </ul>
          <button className="nho" onClick={onLuyenTap} data-nut="mo-luyen-tap">Chỉ mở dự án luyện tập để tự thử</button>
        </div>
      ) : (
      <div className="huong-dan">
        <nav>
          <input type="search" value={q} onChange={(e) => datQ(e.target.value)} placeholder="Tìm trong hướng dẫn" aria-label="Tìm trong hướng dẫn" data-truong="hd-tim" />
          {khop.map((x) => <button key={x.i} className={x.i === dang?.i ? "chon" : ""} onClick={() => datMo(x.i)} data-muc-hd>{x.m.ten}</button>)}
          {!khop.length && <p className="tt">Không có mục nào chứa "{q}".</p>}
        </nav>
        <article key={dang?.i ?? -1} tabIndex={0}>{dang && <><h3>{dang.m.ten}</h3>{than(dang.m.dong)}</>}</article>
      </div>
      )}
    </Hop>
  );
}
