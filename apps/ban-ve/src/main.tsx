import { createRoot } from "react-dom/client";
import "ol/ol.css";
import "./giao-dien/giao-dien.css";
import { UngDung } from "./giao-dien/UngDung";
import { CuaVao } from "./giao-dien/CuaVao";

(window as unknown as { CESIUM_BASE_URL: string }).CESIUM_BASE_URL = new URL("./cesium/", document.baseURI).href;
createRoot(document.getElementById("goc")!).render(<CuaVao>{(tk, vuaVao) => <UngDung taiKhoan={tk} vuaVao={vuaVao} />}</CuaVao>);
