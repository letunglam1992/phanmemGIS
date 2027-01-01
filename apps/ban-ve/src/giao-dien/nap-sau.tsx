/** Thành phần chỉ nạp mã khi mở lần đầu: phần mềm khởi động nhẹ, hộp nào dùng mới đọc mã của hộp đó (tệp nằm sẵn trong bộ cài). */
import { lazy, Suspense, type ComponentType } from "react";

export function napSau<M, K extends keyof M>(nap: () => Promise<M>, ten: K): M[K] {
  const L = lazy(() => nap().then((m) => ({ default: m[ten] as ComponentType<Record<string, unknown>> })));
  return function NapSau(p: Record<string, unknown>) {
    return <Suspense fallback={null}><L {...p} /></Suspense>;
  } as unknown as M[K];
}
