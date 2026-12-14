"use client";

import { useEffect, useState } from "react";

/**
 * 화면이 지금 보이는가. 폰에서 앱을 내려 두거나 탭을 가리면 false.
 *
 * 실시간 구독 범위를 정하는 데 쓴다. 가려진 화면을 위해 20건을 계속 받아 두면
 * 배터리와 통신만 축내고, 돌아왔을 때 놓친 움직임으로 카드를 띄우면 이미 지나간 일이다.
 */
export function usePageVisible(): boolean {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const update = () => setVisible(!document.hidden);
    update();
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);

  return visible;
}
