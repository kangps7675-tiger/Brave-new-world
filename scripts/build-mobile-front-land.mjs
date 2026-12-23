#!/usr/bin/env node
/**
 * 폰 첫 화면의 전선 미니 지도에 쓰는 땅 윤곽 — 지도 라이브러리·타일 없이 SVG 한 장으로 그리기 위한 조각.
 *
 * 입력: public/data/landing-land-110m.json (Natural Earth 110m 육지, 저장소에 이미 있는 것)
 * 출력: src/data/mobileFrontLand.ts (viewBox 밖은 SVG가 잘라 내는 path 한 줄)
 *
 * 손댄 것 세 가지
 *  1. 날짜변경선 풀기 — 유라시아 고리는 동경 180°에서 끊겨 있다. 경도 폭이 180°를 넘는 고리는
 *     음수 경도에 360을 더해 이어 붙인다. 그러지 않으면 고리가 지구를 한 바퀴 감아 버린다.
 *  2. 상자와 겹치는 고리만 남기기 — 아메리카·오세아니아는 띠 밖이라 그리지 않는다.
 *     상자로 잘라 내지(clipping) 않는 이유: 이 데이터의 고리는 바다를 구멍으로 품은 큰 고리라,
 *     잘라 내면 자기 자신과 겹치는 조각이 생겨 채움 규칙이 뒤집힌다(바다가 땅으로 칠해졌다).
 *     대신 그대로 두고 viewBox가 잘라 내게 한다. 지도 밖은 어차피 보이지 않는다.
 *  3. 솎아 내기 — 폭 350px 남짓한 띠에서 1°는 3px이라 0.12° 이하 굴곡은 남겨도 보이지 않는다.
 *
 * 그리는 쪽은 evenodd 채움을 쓴다. 이 데이터는 바다(검은해·카스피해)를 구멍 고리로 빼므로
 * nonzero로 채우면 구멍이 메워진다.
 *
 * 사용: node scripts/build-mobile-front-land.mjs
 */

import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");

/**
 * 그리는 범위 — 홍해(16N)에서 흑해(46N)·우크라이나(48N)·한반도(38N)까지 담는 띠.
 * 위아래로 더 넓히면 폰에서 띠가 세로로 길어져 첫 화면을 잡아먹는다.
 */
export const FRONT_BOX = { lngMin: 22, lngMax: 140, latMin: 4, latMax: 58 };

const SIMPLIFY_DEG = 0.12;
/** 상자와 이만큼이라도 겹치는 고리만 남긴다 (해안선이 상자 가장자리를 스치는 경우) */
const OVERLAP_MARGIN = 1;

function unwrapRing(ring) {
  const lngs = ring.map((p) => p[0]);
  const span = Math.max(...lngs) - Math.min(...lngs);
  if (span <= 180) return ring;
  return ring.map(([lng, lat]) => [lng < -100 ? lng + 360 : lng, lat]);
}

function overlapsBox(ring) {
  const lngs = ring.map((p) => p[0]);
  const lats = ring.map((p) => p[1]);
  return (
    Math.max(...lngs) > FRONT_BOX.lngMin - OVERLAP_MARGIN &&
    Math.min(...lngs) < FRONT_BOX.lngMax + OVERLAP_MARGIN &&
    Math.max(...lats) > FRONT_BOX.latMin - OVERLAP_MARGIN &&
    Math.min(...lats) < FRONT_BOX.latMax + OVERLAP_MARGIN
  );
}

function project([lng, lat]) {
  return [lng - FRONT_BOX.lngMin, FRONT_BOX.latMax - lat];
}

/** Douglas–Peucker — 점 하나를 버려 생기는 오차가 tolerance보다 작으면 버린다 */
function simplify(points, tolerance) {
  if (points.length < 3) return points;
  const sq = tolerance * tolerance;
  const keep = new Array(points.length).fill(false);
  keep[0] = true;
  keep[points.length - 1] = true;
  const stack = [[0, points.length - 1]];
  while (stack.length > 0) {
    const [first, last] = stack.pop();
    const [x1, y1] = points[first];
    const [x2, y2] = points[last];
    const dx = x2 - x1;
    const dy = y2 - y1;
    const lenSq = dx * dx + dy * dy;
    let maxSq = 0;
    let index = -1;
    for (let i = first + 1; i < last; i += 1) {
      const [px, py] = points[i];
      let dSq;
      if (lenSq === 0) {
        dSq = (px - x1) ** 2 + (py - y1) ** 2;
      } else {
        const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
        dSq = (px - (x1 + t * dx)) ** 2 + (py - (y1 + t * dy)) ** 2;
      }
      if (dSq > maxSq) {
        maxSq = dSq;
        index = i;
      }
    }
    if (maxSq > sq && index > 0) {
      keep[index] = true;
      stack.push([first, index], [index, last]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

const round1 = (value) => Math.round(value * 10) / 10;

const land = JSON.parse(readFileSync(join(root, "public/data/landing-land-110m.json"), "utf8"));
const rings = [];
for (const feature of land.features) {
  const geometry = feature.geometry;
  if (!geometry) continue;
  const polygons = geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
  for (const polygon of polygons) for (const ring of polygon) rings.push(ring);
}

const parts = [];
let keptRings = 0;
let keptPoints = 0;
for (const raw of rings) {
  const ring = unwrapRing(raw);
  if (!overlapsBox(ring)) continue;
  const simplified = simplify(ring.map(project), SIMPLIFY_DEG).map(([x, y]) => `${round1(x)},${round1(y)}`);
  if (simplified.length < 3) continue;
  keptRings += 1;
  keptPoints += simplified.length;
  parts.push(`M${simplified.join(" L")}Z`);
}

const width = FRONT_BOX.lngMax - FRONT_BOX.lngMin;
const height = FRONT_BOX.latMax - FRONT_BOX.latMin;
const path = parts.join("");

const source = `/**
 * 폰 첫 화면 전선 미니 지도 — 땅 윤곽 SVG path. 손으로 고치지 말 것.
 *
 * 생성: node scripts/build-mobile-front-land.mjs
 * 원본: public/data/landing-land-110m.json (Natural Earth 110m 육지)
 * 범위: 동경 ${FRONT_BOX.lngMin}~${FRONT_BOX.lngMax}°, 북위 ${FRONT_BOX.latMin}~${FRONT_BOX.latMax}°
 * 좌표계: viewBox "0 0 ${width} ${height}" — 오른쪽이 동, 위가 북. 1단위 = 1도.
 * 고리 ${keptRings}개 · 점 ${keptPoints}개 · 바다 구멍이 있으므로 evenodd로 채운다
 * 상자 밖 좌표는 남아 있다 — viewBox가 잘라 낸다(자를수록 채움 규칙이 깨진다).
 */

export const MOBILE_FRONT_BOX = {
  lngMin: ${FRONT_BOX.lngMin},
  lngMax: ${FRONT_BOX.lngMax},
  latMin: ${FRONT_BOX.latMin},
  latMax: ${FRONT_BOX.latMax},
} as const;

export const MOBILE_FRONT_VIEW_WIDTH = ${width};
export const MOBILE_FRONT_VIEW_HEIGHT = ${height};

export const MOBILE_FRONT_LAND_PATH =
  ${JSON.stringify(path)};
`;

writeFileSync(join(root, "src/data/mobileFrontLand.ts"), source, "utf8");
console.log(
  `[mobile-front-land] rings ${keptRings} · points ${keptPoints} · path ${Math.round(path.length / 1024)}KB`,
);
