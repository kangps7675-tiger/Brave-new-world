/**
 * 지구본 뒤 우주 배경에 깔 별. MapLibre v6의 `setSky`에는 별 속성이 없어서
 * (`star-intensity`는 Mapbox 전용) 별을 따로 그린다. 같은 시드면 같은 하늘이 나온다.
 */
export type Star = {
  /** 0~1, 화면 폭 기준 */
  x: number;
  /** 0~1, 화면 높이 기준 */
  y: number;
  /** 반지름(CSS px) */
  r: number;
  /** 0~1 */
  alpha: number;
  /** 0이면 흰색, 1이면 따뜻한 쪽, -1이면 차가운 쪽 */
  tint: number;
};

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 면적당 별 수를 일정하게 둔다(1000×1000px에 약 `perMegaPixel`개). */
export function makeStars(width: number, height: number, perMegaPixel = 260, seed = 20261216): Star[] {
  const rand = mulberry32(seed);
  const count = Math.max(0, Math.min(900, Math.round(((width * height) / 1_000_000) * perMegaPixel)));
  const stars: Star[] = [];
  for (let i = 0; i < count; i++) {
    const bright = rand() < 0.08;
    stars.push({
      x: rand(),
      y: rand(),
      r: bright ? 0.9 + rand() * 0.5 : 0.35 + rand() * 0.45,
      alpha: bright ? 0.75 + rand() * 0.2 : 0.22 + rand() * 0.4,
      tint: rand() < 0.2 ? (rand() < 0.5 ? -1 : 1) : 0,
    });
  }
  return stars;
}
