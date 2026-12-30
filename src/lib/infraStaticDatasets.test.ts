/**
 * 인프라·자원 정적 포인트 데이터 — 파일 계약 회귀 테스트.
 *
 * `scripts/build-infra-static-datasets.py` 가 만든 파일이 카탈로그(`infraStaticDatasets.ts`)와
 * 매니페스트(`public/data/lite/infra-static-datasets.manifest.json`)에 적힌 대로 들어 있는지,
 * 좌표가 실제 범위 안이고 널섬(0,0)이 없는지, 전 세계 범위인지 확인한다.
 */
import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import path from "node:path";
import {
  INFRA_STATIC_DATASETS,
  infraStaticAttributions,
  infraStaticDataset,
  infraStaticDatasetForViewportLayer,
  infraStaticFiles,
} from "./infraStaticDatasets";

const ROOT = path.resolve(__dirname, "..", "..");
const LITE = path.join(ROOT, "public", "data", "lite");

type Row = {
  i?: unknown;
  k?: unknown;
  n?: unknown;
  la?: unknown;
  ln?: unknown;
  s?: unknown;
  m?: Record<string, unknown>;
};

function readRows(file: string): Row[] {
  return JSON.parse(readFileSync(path.join(LITE, file), "utf8")) as Row[];
}

type ManifestDataset = {
  layerId: string;
  file: string;
  kind: string;
  rows: number;
  countries?: number;
  license: string;
  attribution: string;
};
type Manifest = { datasets: ManifestDataset[] };

const manifest = JSON.parse(
  readFileSync(path.join(LITE, "infra-static-datasets.manifest.json"), "utf8"),
) as Manifest;

const sampling = JSON.parse(
  readFileSync(path.join(LITE, "gem-sampling-manifest.json"), "utf8"),
) as { layers: Record<string, { total: number; shipped: number; truncated: boolean }> };

describe("infra static datasets — catalog", () => {
  it("카탈로그 id 는 겹치지 않고 파일 목록을 준다", () => {
    const ids = INFRA_STATIC_DATASETS.map((d) => d.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(infraStaticFiles()).toContain("oil-refineries.json");
    expect(infraStaticFiles()).toContain("resources.json");
  });

  it("출처 표기는 CC BY 4.0 또는 퍼블릭 도메인만 쓴다 (CC BY-NC·AUP 금지)", () => {
    for (const d of INFRA_STATIC_DATASETS) {
      expect(["CC BY 4.0", "Public domain"]).toContain(d.license);
      expect(d.attribution.toLowerCase()).not.toContain("peeringdb");
      expect(d.attribution.toLowerCase()).not.toContain("noncommercial");
    }
  });

  it("매니페스트와 카탈로그의 행 수·나라 수가 같다", () => {
    for (const d of INFRA_STATIC_DATASETS) {
      const m = manifest.datasets.find((x) => x.layerId === d.id);
      expect(m, `${d.id} 가 매니페스트에 없다`).toBeTruthy();
      expect(m!.file).toBe(d.file);
      expect(m!.kind).toBe(d.kind);
      expect(m!.rows).toBe(d.rows);
      if (d.countries != null) expect(m!.countries).toBe(d.countries);
    }
  });

  it("뷰포트 레이어 → 데이터셋 조회가 된다", () => {
    expect(infraStaticDatasetForViewportLayer("resources")?.id).toBe("critical-minerals");
    expect(infraStaticDatasetForViewportLayer("lng-terminals")?.id).toBe("lng-terminals");
    expect(infraStaticDatasetForViewportLayer("oil-refineries")?.id).toBe("oil-refineries");
    expect(infraStaticDatasetForViewportLayer("dams")?.id).toBe("dams");
    expect(infraStaticDatasetForViewportLayer("internet-exchanges")?.id).toBe("internet-exchanges");
  });

  it("출처 표기는 중복을 제거한다", () => {
    const list = infraStaticAttributions(["lng-terminals", "lng-terminals", "oil-refineries", "없는레이어"]);
    expect(list).toHaveLength(2);
    expect(list[0]).toContain("Global Energy Monitor");
    expect(list[1]).toContain("Climate TRACE");
  });
});

describe.each(INFRA_STATIC_DATASETS.map((d) => [d.id, d] as const))(
  "infra static dataset %s",
  (id, def) => {
    it(".json 과 .json.gz 가 같은 행 수로 있다", () => {
      const jsonPath = path.join(LITE, def.file);
      const gzPath = `${jsonPath}.gz`;
      expect(existsSync(jsonPath), `${def.file} 없음`).toBe(true);
      expect(existsSync(gzPath), `${def.file}.gz 없음`).toBe(true);
      const rows = readRows(def.file);
      const gzRows = JSON.parse(gunzipSync(readFileSync(gzPath)).toString("utf8")) as Row[];
      expect(rows.length).toBe(def.rows);
      expect(gzRows.length).toBe(rows.length);
      expect(rows.length).toBeGreaterThan(0);
    });

    it("kind·id 가 계약과 같고 좌표는 유효 범위며 널섬이 없다", () => {
      const rows = readRows(def.file);
      const ids = new Set<string>();
      for (const r of rows) {
        expect(r.k, `${id} kind 불일치`).toBe(def.kind);
        expect(typeof r.i).toBe("string");
        expect(ids.has(String(r.i))).toBe(false);
        ids.add(String(r.i));
        const la = r.la as number;
        const ln = r.ln as number;
        expect(Number.isFinite(la)).toBe(true);
        expect(Number.isFinite(ln)).toBe(true);
        expect(la).toBeGreaterThanOrEqual(-90);
        expect(la).toBeLessThanOrEqual(90);
        expect(ln).toBeGreaterThanOrEqual(-180);
        expect(ln).toBeLessThanOrEqual(180);
        expect(la === 0 && ln === 0).toBe(false);
        expect(typeof r.n).toBe("string");
        expect(String(r.n).length).toBeGreaterThan(0);
      }
    });
  },
);

describe("infra static datasets — global coverage", () => {
  it.each([
    ["internet-exchanges", 100],
    ["lng-terminals", 80],
    ["oil-refineries", 90],
    ["dams", 90],
    ["nuclear-sites", 30],
    ["critical-minerals", 100],
  ] as const)("%s 는 최소 %i개 나라를 다룬다", (id, minCountries) => {
    const def = infraStaticDataset(id);
    expect(def).toBeTruthy();
    const rows = readRows(def!.file);
    const countries = new Set(
      rows.map((r) => String(r.m?.country ?? "")).filter((c) => c.length > 0),
    );
    expect(countries.size).toBeGreaterThanOrEqual(minCountries);
  });

  it("GEM 표본 레이어는 매니페스트에 전수 대비 실린 수가 남는다", () => {
    const gemDefs = INFRA_STATIC_DATASETS.filter((d) => d.id.startsWith("gem-"));
    expect(gemDefs.length).toBeGreaterThanOrEqual(15);
    for (const d of gemDefs) {
      const s = sampling.layers[d.kind];
      expect(s, `${d.kind} 표본 정보 없음`).toBeTruthy();
      expect(s.shipped).toBe(d.rows);
      expect(s.total).toBeGreaterThanOrEqual(s.shipped);
    }
  });

  it("정유소(Climate TRACE)에는 처리능력이 양수인 행이 대부분이다", () => {
    const rows = readRows("oil-refineries.json");
    const withCapacity = rows.filter((r) => typeof r.m?.capacityBpd === "number" && (r.m!.capacityBpd as number) > 0);
    expect(withCapacity.length / rows.length).toBeGreaterThan(0.8);
  });
});
