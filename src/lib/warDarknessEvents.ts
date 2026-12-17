/**
 * 전쟁 피해 야경의 보조층: 2023-11 이후 타격 보도 밀도.
 *
 * 건물 파손 추정(`warDarkness.ts`, ETH)은 2023-11-24에서 끝난다. 그 뒤는 VIINA(뉴스 보도 기반 사건 자료,
 * ODbL)에서 공습·포격·드론 사건을 세어 `scripts/build-war-darkness-events.py`로 구운 이미지 한 장이다.
 * 말할 수 있는 것: 이 기간에 타격 보도가 몰린 곳. 말할 수 없는 것: 부서진 건물 수, 지금 정전인지.
 * 보도가 많은 큰 도시가 더 진하게 나오고, 좌표는 읍면동 중심점이라 점 하나가 번진 모양이다.
 * 그래서 알파 상한을 0.30으로 낮춰 건물 파손 층과 섞여도 확인된 피해처럼 보이지 않게 한다.
 * 격자 값은 JSON으로 두지 않는다(ODbL 렌더 전용). 순수 상수와 함수만 둔다.
 */
import { WAR_DARKNESS_BBOX, WAR_DARKNESS_COORDINATES, warDarknessOpacity } from "@/lib/warDarkness";

export const WAR_DARKNESS_EVENTS_URL = "/data/war-darkness/ukraine-events.png";
export const WAR_DARKNESS_EVENTS_SOURCE_ID = "war-darkness-events";
export const WAR_DARKNESS_EVENTS_LAYER_ID = "war-darkness-events";

/** 건물 파손 층과 같은 상자·같은 모서리를 쓴다 */
export const WAR_DARKNESS_EVENTS_BBOX = WAR_DARKNESS_BBOX;
export const WAR_DARKNESS_EVENTS_COORDINATES = WAR_DARKNESS_COORDINATES;

/** 굽는 스크립트의 곡선과 같다 */
export const WAR_DARKNESS_EVENTS_RAMP = { from: 1, to: 400, max: 0.3 } as const;

/** 밤의 정도를 막 불투명도로 옮기는 규칙은 건물 파손 층과 같다 */
export const warDarknessEventsOpacity = warDarknessOpacity;
