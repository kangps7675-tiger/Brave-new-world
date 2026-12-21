/**
 * 새 속보 자리에서 지구본 위로 한 번 크게 퍼지는 이중 고리 — 순수 계산. 그리는 일은 MapGlobeView가 맡는다.
 *
 * 새 속보 지점의 고리(lib/newItemPing)는 지도에 이미 찍힌 점 곁에서 작게 번지는 것이라,
 * 지도를 다른 곳에 두고 보고 있으면 눈에 들어오지 않는다. 이 고리는 그 위에 한 겹 더 얹는
 * "여기를 봐라" 신호다. 안쪽 고리가 먼저 빠르게 퍼지고, 바깥 고리가 반 박자 늦게 따라 퍼진다.
 * 두 겹인 이유는 겹이 하나면 지도의 다른 원(사거리 원·착지 펄스)과 헷갈리기 때문이다.
 *
 * 지키는 것
 *  - 새 소식에만. 부르는 쪽이 "이미 있던 것"을 걸러서 부른다.
 *  - 3초면 끝난다. 흔적을 남기지 않는다(수명이 끝나면 빈 배열).
 *  - 고리는 알림일 뿐 판정이 아니다. 색은 속보 색(호박빛)을 쓰고, 확인 여부는 사건 파일이 말한다.
 */

export const SHOCKWAVE_LIFE_MS = 3_000;

/** 바깥 고리가 안쪽 고리보다 이만큼 늦게 출발한다 */
export const SHOCKWAVE_TAIL_DELAY_MS = 260;

/** 안쪽 고리 색 — 호박빛 */
export const SHOCKWAVE_INNER_COLOR = "#FBBF24";

/** 바깥 고리 색 — 조금 붉게 */
export const SHOCKWAVE_OUTER_COLOR = "#F04438";

export type ShockwaveRing = {
  /** 화면 픽셀 반지름 */
  r: number;
  /** 0~1 */
  o: number;
  /** 선 굵기 */
  w: number;
  color: string;
};

/** 0 → 1로 부드럽게 붙잡는다 — 처음엔 빠르게, 끝에서 천천히 */
function easeOut(t: number): number {
  return 1 - (1 - t) ** 3;
}

function ring(age: number, delayMs: number, from: number, grow: number, maxO: number, w: number, color: string): ShockwaveRing | null {
  const t = (age - delayMs) / SHOCKWAVE_LIFE_MS;
  if (!Number.isFinite(t) || t < 0 || t >= 1) return null;
  return {
    r: from + grow * easeOut(t),
    o: maxO * (1 - t) ** 1.4,
    w,
    color,
  };
}

/**
 * 한 프레임의 고리들. `age`는 울린 뒤 지난 ms.
 * 아직 바깥 고리가 출발하지 않았으면 한 겹만 돌려준다.
 *
 * 색만 바꿔 같은 계산을 쓰는 자리(군 작전·교전지역의 적색 파동)가 있어 색을 인자로 받는다.
 */
export function shockwaveFramesColored(age: number, innerColor: string, outerColor: string): ShockwaveRing[] {
  if (!Number.isFinite(age) || age < 0 || age >= SHOCKWAVE_LIFE_MS) return [];
  const rings: ShockwaveRing[] = [];
  // 안쪽: 밝고 두껍게, 지도 절반을 덮을 만큼(110px) 퍼진다
  const inner = ring(age, 0, 10, 110, 1, 3.6, innerColor);
  if (inner) rings.push(inner);
  // 바깥: 반 박자 늦게, 더 넓게(150px) — 두 겹이 한 원으로 겹쳐 보이지 않게 굵기를 줄인다
  const outer = ring(age, SHOCKWAVE_TAIL_DELAY_MS, 6, 150, 0.72, 2.4, outerColor);
  if (outer) rings.push(outer);
  return rings;
}

/** 새 속보 자리의 호박빛 이중 고리 */
export function shockwaveFrames(age: number): ShockwaveRing[] {
  return shockwaveFramesColored(age, SHOCKWAVE_INNER_COLOR, SHOCKWAVE_OUTER_COLOR);
}
