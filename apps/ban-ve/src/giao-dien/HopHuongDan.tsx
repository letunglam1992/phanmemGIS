/** Hướng dẫn trong phần mềm (F1): hiển thị và tìm trong đúng tài liệu docs/02-huong-dan-su-dung.md. */
import { Fragment, useMemo, useState, type ReactNode } from "react";
import vanBan from "../../../../docs/02-huong-dan-su-dung.md?raw";
import { khongDau } from "../loi/nhap/bang";
import { Hop } from "./Hop";

export interface Muc { ten: string; dong: string[] }
export function tachMuc(vb: string): Muc[] {
  const ra: Muc[] = [];
  for (const d of vb.replace(/\r/g, "").split("\n")) {
    const m = /^## +(.+)$/.exec(d);
    if (m) ra.push({ ten: m[1]!.replace(/^\d+[a-z]?\. +/, ""), dong: [] });
    else ra.at(-1)?.dong.push(d);
  }
  return ra;
}
/** Chữ đậm, mã, liên kết (chỉ hiện chữ). */
function chu(s: string): ReactNode[] {
  return s.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").split(/(\*\*[^*]+\*\*|`[^`]+`)/).map((x, i) =>
    x.startsWith("**") ? <b key={i}>{x.slice(2, -2)}</b> : x.startsWith("`") ? <code key={i}>{x.slice(1, -1)}</code> : <Fragment key={i}>{x.replace(/\*\*/g, "").replace(/\\\\/g, "\\")}</Fragment>);
}
const oBang = (d: string) => d.replace(/^\||\|$/g, "").split("|").map((x) => x.trim());
function than(dong: string[]): ReactNode[] {
  const ra: ReactNode[] = [];
  for (let i = 0; i < dong.length; i++) {
    const d = dong[i]!;
    if (!d.trim()) continue;
    if (d.startsWith("|")) {
      const b: string[] = [];
      while (dong[i]?.startsWith("|")) b.push(dong[i++]!);
      i--;
      const h = b.filter((x) => !/^\|[\s:|-]+\|$/.test(x)).map(oBang);
      ra.push(<table className="bang" key={i}><thead><tr>{h[0]!.map((x, j) => <th key={j}>{chu(x)}</th>)}</tr></thead><tbody>{h.slice(1).map((r, k) => <tr key={k}>{r.map((x, j) => <td key={j}>{chu(x)}</td>)}</tr>)}</tbody></table>);
      continue;
    }
    const td = /^#{3,} +(.+)$/.exec(d), gach = /^(\s*)(?:[-*]|(\d+)\.) +(.+)$/.exec(d);
    if (td) ra.push(<h4 key={i}>{chu(td[1]!)}</h4>);
    else if (gach) ra.push(<div key={i} className="hd-gach" style={{ marginLeft: gach[1]!.length * 8 }}><span>{gach[2] ? `${gach[2]}.` : "•"}</span><div>{chu(gach[3]!)}</div></div>);
    else ra.push(<p key={i}>{chu(d.trim())}</p>);
  }
  return ra;
}

export function HopHuongDan({ onDong }: { onDong(): void }) {
  const muc = useMemo(() => tachMuc(vanBan), []);
  const [q, datQ] = useState("");
  const [mo, datMo] = useState(0);
  const tu = khongDau(q).split(/\s+/).filter(Boolean);
  const khop = muc.map((m, i) => ({ m, i, n: khongDau(`${m.ten}\n${m.dong.join("\n")}`) })).filter((x) => tu.every((t) => x.n.includes(t)));
  // Mục có từ tìm trong tên đứng trước.
  if (tu.length) khop.sort((x, y) => Number(tu.every((t) => khongDau(y.m.ten).includes(t))) - Number(tu.every((t) => khongDau(x.m.ten).includes(t))));
  const dang = khop.find((x) => x.i === mo) ?? khop[0];
  return (
    <Hop tieuDe="Hướng dẫn sử dụng" rong={1000} onDong={onDong} chan={<><span className="tt">Phím F1 mở nhanh hướng dẫn.</span><span className="gian" /><button onClick={onDong}>Đóng</button></>}>
      <div className="huong-dan">
        <nav>
          <input type="search" value={q} onChange={(e) => datQ(e.target.value)} placeholder="Tìm trong hướng dẫn" aria-label="Tìm trong hướng dẫn" data-truong="hd-tim" />
          {khop.map((x) => <button key={x.i} className={x.i === dang?.i ? "chon" : ""} onClick={() => datMo(x.i)} data-muc-hd>{x.m.ten}</button>)}
          {!khop.length && <p className="tt">Không có mục nào chứa "{q}".</p>}
        </nav>
        <article key={dang?.i ?? -1} tabIndex={0}>{dang && <><h3>{dang.m.ten}</h3>{than(dang.m.dong)}</>}</article>
      </div>
    </Hop>
  );
}
