import { GLOBAL_CHROME_MAX_ZOOM } from "@/lib/globeGlobalChrome";

/**
 * 전역(지구 전체) 저줌의 시각 밀도 기준 — 2026-12-26, 필성 지시
 * 「야경 너무 복잡하고 더러워졌어 아름다움이 사라졌는데」.
 *
 * 지구본 부트 고도 6.05 ≈ zoom 3.11, 최대 궤도 7.2 ≈ zoom 2.53. 그 화면에서는 야경 불빛 위에
 *  - 군사훈련·에너지 이상 콜아웃 칩(글자 상자)이 한꺼번에 뜨고,
 *  - 전략 핵시설 별 마커(89곳)가 유럽~중국에 겹쳐 불빛을 덮는다.
 * 그래서 이 줌 아래에서는 글자 상자와 큰 별 아이콘을 접고 점·펄스만 남긴다.
 * 한 단계 들어가면(줌 3.4↑) 콜아웃과 별을 그대로 되살린다.
 *
 * 경계는 전역 부유 라벨(`GLOBAL_CHROME_MAX_ZOOM`)과 같은 값을 쓴다 — 전역 뷰의 기준이
 * 두 개로 갈리지 않게.
 */
export const OVERVIEW_DENSITY_MAX_ZOOM = GLOBAL_CHROME_MAX_ZOOM;

/**
 * 지도 컨테이너에 붙는 속성 — globals.css가 이 값을 보고 저줌 밀도 규칙을 건다.
 * 값은 "1"(저줌) 또는 없다(일반).
 */
export const GLOBE_OVERVIEW_ATTR = "data-globe-overview";

export function isOverviewDensityZoom(mapZoom: number | undefined): boolean {
  return (
    typeof mapZoom === "number" &&
    Number.isFinite(mapZoom) &&
    mapZoom < OVERVIEW_DENSITY_MAX_ZOOM
  );
}

/** 컨테이너에 다는 속성 값 — 저줌이면 "1", 아니면 undefined */
export function globeOverviewAttrValue(mapZoom: number | undefined): "1" | undefined {
  return isOverviewDensityZoom(mapZoom) ? "1" : undefined;
}
