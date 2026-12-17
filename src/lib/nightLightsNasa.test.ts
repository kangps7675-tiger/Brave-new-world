import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  NIGHT_LIGHTS_NASA_BBOX,
  NIGHT_LIGHTS_NASA_COORDINATES,
  NIGHT_LIGHTS_NASA_URL,
  nightLightsNasaOpacity,
} from "@/lib/nightLightsNasa";

const ROOT = process.cwd();
const meta = JSON.parse(readFileSync(join(ROOT, "public", "data", "night-lights", "nasa-global.json"), "utf-8"));

describe("NASA 야경 이미지", () => {
  it("meta의 범위가 코드의 bbox와 같고 네 모서리가 그 범위를 돈다", () => {
    expect(meta.bbox).toEqual([...NIGHT_LIGHTS_NASA_BBOX]);
    const [w, s, e, n] = NIGHT_LIGHTS_NASA_BBOX;
    expect(NIGHT_LIGHTS_NASA_COORDINATES).toEqual([
      [w, n],
      [e, n],
      [e, s],
      [w, s],
    ]);
  });

  it("이미지 파일이 있고 PNG 머리글의 크기가 meta와 맞는다", () => {
    const buf = readFileSync(join(ROOT, "public", NIGHT_LIGHTS_NASA_URL));
    expect(buf.subarray(1, 4).toString("ascii")).toBe("PNG");
    expect(buf.readUInt32BE(16)).toBe(meta.size[0]);
    expect(buf.readUInt32BE(20)).toBe(meta.size[1]);
    // 웹 메르카토르 세로 길이: 경도 한 칸과 같은 라디안 폭으로 위도를 펴면 이 높이가 나온다
    const y = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
    const [, s, , n] = NIGHT_LIGHTS_NASA_BBOX;
    expect(meta.size[1]).toBeCloseTo(((y(n) - y(s)) / (2 * Math.PI)) * meta.size[0], 0);
  });

  it("출처와 한계가 meta에 적혀 있다", () => {
    expect(meta.source).toContain("NASA Black Marble");
    expect(meta.year).toBe(2025);
    expect(meta.note).toContain("2025년 연간 평균");
  });

  it("낮이면 0이고 한밤이면 줌 0~16 내내 1이라 꺼지는 구간이 없다", () => {
    const vals = (e: unknown) => (e as unknown[]).slice(3).filter((_, i) => i % 2 === 1) as number[];
    const zooms = (e: unknown) => (e as unknown[]).slice(3).filter((_, i) => i % 2 === 0) as number[];
    expect(vals(nightLightsNasaOpacity(0))).toEqual([0, 0]);
    expect(vals(nightLightsNasaOpacity(1))).toEqual([1, 1]);
    expect(vals(nightLightsNasaOpacity(9))).toEqual([1, 1]);
    expect(zooms(nightLightsNasaOpacity(1))).toEqual([0, 16]);
  });
});
