"use client";

/**
 * 지구본 위 미·중·러 3대 핵잠 공개 확인 마커.
 *
 *  - 공식 기항·해협 부상 통과·국방부/해군 공식 확인·공개 위성 보도로 좌표·시각·원문 URL이
 *    확인된 기록만 72시간 동안 띄운다(가짜 순찰 좌표 0건).
 *  - 48~72시간에는 점선 링과 감소한 opacity로 페이드아웃하고, 72시간이 지나면 그리지 않는다.
 *  - 마커는 옆모습 v2(OPTION B)와 3대국 다크 팔레트를 쓴다.
 */

import { Marker } from "react-map-gl/maplibre";
import { useNuclearSubWatch } from "@/hooks/useNuclearSubWatch";
import { createNuclearSubMarkerElement } from "@/lib/nuclearSubMarkers";

export function NuclearSubLayer({
  show,
  lang = "ko",
  ultraLite = false,
}: {
  show: boolean;
  lang?: "ko" | "en";
  ultraLite?: boolean;
}) {
  const enabled = show && !ultraLite;
  const { visible } = useNuclearSubWatch(enabled);

  if (!enabled || visible.length === 0) return null;

  return (
    <>
      {visible.map((item) => {
        const sig = `${item.id}|${lang}|${item.exposure.phase}|${item.exposure.opacity.toFixed(2)}|${item.exposure.remainingLabelEn}`;
        return (
          <Marker
            key={`nuclear-sub-${item.id}`}
            longitude={item.lng}
            latitude={item.lat}
            anchor="center"
            opacityWhenCovered={0}
          >
            <div
              ref={(node) => {
                if (!node) return;
                if (node.dataset.markerSig === sig && node.childElementCount > 0) return;
                node.replaceChildren(createNuclearSubMarkerElement(item, lang));
                node.dataset.markerSig = sig;
              }}
            />
          </Marker>
        );
      })}
    </>
  );
}
