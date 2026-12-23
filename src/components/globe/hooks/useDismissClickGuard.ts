"use client";

import { useEffect } from "react";
import {
  isInsideDialogOverlay,
  isUiDismissControl,
  markUiDismissed,
} from "@/lib/mapClickSuppression";

/**
 * 닫기(✕)·백드롭·다이얼로그 안 클릭을 **포인터가 눌리는 순간**에 기록한다.
 *
 * 닫기 버튼이 눌림과 동시에 창이 DOM에서 사라지면, 이어지는 click 은 사라진 버튼이 아니라
 * 그 아래 지도 컨테이너로 배달된다. 그러면 지도가 그 클릭을 자기 클릭으로 세고,
 * 320ms 안의 두 번 클릭이면 0.12(지면)까지 줌인한다 — "창을 닫으니 지도로 줌인된다"의 정체.
 *
 * 캡처 단계에서 듣기 때문에 어떤 닫기 버튼이든(target이 아직 살아 있을 때) 잡힌다.
 * 여러 화면이 각자 stopPropagation을 빠뜨려도 여기서 한 번에 막힌다.
 */
export function useDismissClickGuard() {
  useEffect(() => {
    if (typeof document === "undefined") return;
    const onPointerDown = (event: PointerEvent) => {
      if (isUiDismissControl(event.target) || isInsideDialogOverlay(event.target)) {
        markUiDismissed();
      }
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => document.removeEventListener("pointerdown", onPointerDown, true);
  }, []);
}
