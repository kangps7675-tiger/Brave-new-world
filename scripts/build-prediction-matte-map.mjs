#!/usr/bin/env node
/**
 * 「2 예측」 모드 매트 흑백 지도용 국가 윤곽 — `public/data/full/countries.json`을 줄여
 * `public/data/prediction-matte-map.json`으로 굽는다.
 *
 * 원본은 2.7MB라 예측 모드를 처음 열 때 그대로 내려받기엔 무겁다. 여기서는 같은 데이터의
 * 좌표를 Douglas–Peucker(허용 오차 0.12°)로 줄이고 소수 둘째 자리로 반올림한다. 지어낸
 * 좌표·국가 없음 — 원본에 있는 것만 남기고 줄인다.
 *
 * 사용: node scripts/build-prediction-matte-map.mjs
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const src = JSON.parse(readFileSync(join(root, "public/data/full/countries.json"), "utf8"));
const TOLERANCE = 0.12;

function sqSegDist(p, a, b) {
  let x = a[0];
  let y = a[1];
  let dx = b[0] - x;
  let dy = b[1] - y;
  if (dx !== 0 || dy !== 0) {
    const t = ((p[0] - x) * dx + (p[1] - y) * dy) / (dx * dx + dy * dy);
    if (t > 1) {
      x = b[0];
      y = b[1];
    } else if (t > 0) {
      x += dx * t;
      y += dy * t;
    }
  }
  dx = p[0] - x;
  dy = p[1] - y;
  return dx * dx + dy * dy;
}

function dp(points, first, last, sqTol, out) {
  let maxSq = sqTol;
  let index = -1;
  for (let i = first + 1; i < last; i += 1) {
    const d = sqSegDist(points[i], points[first], points[last]);
    if (d > maxSq) {
      index = i;
      maxSq = d;
    }
  }
  if (index !== -1) {
    if (index - first > 1) dp(points, first, index, sqTol, out);
    out.push(points[index]);
    if (last - index > 1) dp(points, index, last, sqTol, out);
  }
}

function simplifyRing(ring) {
  if (ring.length <= 5) return ring.map((p) => [p[0], p[1]]);
  const sqTol = TOLERANCE * TOLERANCE;
  const out = [ring[0]];
  dp(ring, 0, ring.length - 1, sqTol, out);
  out.push(ring[ring.length - 1]);
  return out;
}

const round2 = (v) => Math.round(v * 100) / 100;

const countries = [];
let rawPoints = 0;
let keptPoints = 0;
for (const f of src) {
  if (!f || !f.id || !f.geometry) continue;
  const g = f.geometry;
  const polys = g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : [];
  const rings = [];
  for (const poly of polys) {
    const outer = poly[0];
    if (!Array.isArray(outer) || outer.length < 4) continue;
    rawPoints += outer.length;
    // 작은 섬은 버린다 — 외곽 링의 경도 폭·위도 폭이 둘 다 0.4° 미만이면 화면에서 점 하나다
    let minLng = 180;
    let maxLng = -180;
    let minLat = 90;
    let maxLat = -90;
    for (const p of outer) {
      if (p[0] < minLng) minLng = p[0];
      if (p[0] > maxLng) maxLng = p[0];
      if (p[1] < minLat) minLat = p[1];
      if (p[1] > maxLat) maxLat = p[1];
    }
    if (maxLng - minLng < 0.4 && maxLat - minLat < 0.4) continue;
    const slim = simplifyRing(outer);
    keptPoints += slim.length;
    rings.push(slim.map((p) => [round2(p[0]), round2(p[1])]));
  }
  if (rings.length === 0) continue;
  const center = f.center && Number.isFinite(f.center.lat) ? [round2(f.center.lng), round2(f.center.lat)] : null;
  countries.push({ id: f.id, name: f.name ?? f.id, center, rings });
}

const out = {
  source: "public/data/full/countries.json",
  toleranceDeg: TOLERANCE,
  countries,
};
const json = JSON.stringify(out);
writeFileSync(join(root, "public/data/prediction-matte-map.json"), json);
console.log(
  `countries=${countries.length} rings=${countries.reduce((n, c) => n + c.rings.length, 0)} ` +
    `points ${rawPoints}→${keptPoints} bytes=${json.length}`,
);
