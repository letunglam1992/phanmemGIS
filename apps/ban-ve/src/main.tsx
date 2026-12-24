import { createRoot } from "react-dom/client";
import "ol/ol.css";
import "./giao-dien/giao-dien.css";
import { UngDung } from "./giao-dien/UngDung";
import { ChanLoi, theoDoiLoi } from "./giao-dien/ChanLoi";
import { CuaVao } from "./giao-dien/CuaVao";
import { GoTim } from "./giao-dien/GoTim";

(window as unknown as { CESIUM_BASE_URL: string }).CESIUM_BASE_URL = new URL("./cesium/", document.baseURI).href;
theoDoiLoi();
createRoot(document.getElementById("goc")!).render(<ChanLoi><CuaVao>{(tk, vuaVao) => <UngDung taiKhoan={tk} vuaVao={vuaVao} />}</CuaVao><GoTim /></ChanLoi>);
