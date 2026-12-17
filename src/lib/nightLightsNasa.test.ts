import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  NIGHT_LIGHTS_NASA_BBOX,
  NIGHT_LIGHTS_NASA_MAX_TILE_ZOOM,
  NIGHT_LIGHTS_NASA_TILE_SIZE,
  NIGHT_LIGHTS_NASA_TILE_URL,
  nightLightsNasaOpacity,
} from "@/lib/nightLightsNasa";

const ROOT = process.cwd();
const DIR = join(ROOT, "public", "data", "night-lights", "nasa-tiles");
const meta = JSON.parse(readFileSync(join(DIR, "meta.json"), "utf-8"));

describe("NASA 야경 타일", () => {
  it("meta의 범위·타일 크기·최대 줌이 코드와 같다", () => {
    expect(meta.bbox).toEqual([...NIGHT_LIGHTS_NASA_BBOX]);
    expect(meta.tileSize).toBe(NIGHT_LIGHTS_NASA_TILE_SIZE);
    expect(meta.maxZoom).toBe(NIGHT_LIGHTS_NASA_MAX_TILE_ZOOM);
  });

  it("주소 틀에 z·x·y가 있고, 기본은 public 아래 타일 폴더를 가리킨다", () => {
    expect(NIGHT_LIGHTS_NASA_TILE_URL).toContain("{z}/{x}/{y}.png");
    if (!process.env.NEXT_PUBLIC_NIGHT_TILES_URL) expect(NIGHT_LIGHTS_NASA_TILE_URL.startsWith("/data/night-lights/nasa-tiles/")).toBe(true);
  });

  it("레벨마다 meta가 센 타일 수만큼 PNG가 있고, 팔레트 PNG다", () => {
    for (let z = 0; z <= NIGHT_LIGHTS_NASA_MAX_TILE_ZOOM; z += 1) {
      const zdir = join(DIR, String(z));
      expect(existsSync(zdir)).toBe(true);
      let n = 0;
      
      for (const x of readdirSync(zdir)) n += readdirSync(join(zdir, x)).filter((f) => f.endsWith(".png")).length;
      expect(n).toBe(meta.levels[String(z)].tiles);
    }
    const buf = readFileSync(join(DIR, "6", "54", "24.png"));
    expect(buf.subarray(1, 4).toString("ascii")).toBe("PNG");
    expect(buf.readUInt32BE(16)).toBe(512);
    expect(buf.readUInt32BE(20)).toBe(512);
    expect(buf[24]).toBe(8); // 비트 깊이
    expect(buf[25]).toBe(3); // 색 유형 3 = 팔레트
  });

  it("출처와 한계가 meta에 적혀 있다", () => {
    expect(meta.source).toContain("NASA Black Marble");
    expect(meta.year).toBe(2025);
    expect(meta.note).toContain("2025년 연간 평균");
  });

  it("낮이면 0이고, 한밤에는 줌이 오를수록 낮아지되 줌 16에서도 꺼지지 않는다", () => {
    const vals = (e: unknown) => (e as unknown[]).slice(3).filter((_, i) => i % 2 === 1) as number[];
    const zooms = (e: unknown) => (e as unknown[]).slice(3).filter((_, i) => i % 2 === 0) as number[];
    expect(Math.max(...vals(nightLightsNasaOpacity(0)))).toBe(0);
    const night = vals(nightLightsNasaOpacity(1));
    expect(night[0]).toBe(1);
    for (let i = 1; i < night.length; i += 1) expect(night[i]).toBeLessThanOrEqual(night[i - 1]);
    expect(night[night.length - 1]).toBeGreaterThan(0.4);
    expect(zooms(nightLightsNasaOpacity(1)).at(-1)).toBe(16);
    expect(vals(nightLightsNasaOpacity(9))).toEqual(night);
  });
});
