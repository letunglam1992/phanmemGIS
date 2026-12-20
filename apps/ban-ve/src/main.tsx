import { createRoot } from "react-dom/client";
import "ol/ol.css";
import "./giao-dien/giao-dien.css";
import { UngDung } from "./giao-dien/UngDung";

(window as unknown as { CESIUM_BASE_URL: string }).CESIUM_BASE_URL = new URL("./cesium/", document.baseURI).href;
createRoot(document.getElementById("goc")!).render(<UngDung />);
