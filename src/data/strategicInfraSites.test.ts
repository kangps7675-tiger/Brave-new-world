/**
 * 비군사 전략 인프라 자료 검사. 군사 자료가 아니라 `militaryOsintIntegrity.test.ts`에 넣지 않고,
 * 같은 검사기(`validateNavalEvidence`)로 출처 URL·확인일·좌표를 본다.
 */
import { describe, expect, it } from "vitest";
import { validateNavalEvidence } from "@/lib/maritime/navalEvidenceValidator";
import { STRATEGIC_INFRA_SITES } from "@/data/strategicInfraSites";
import { buildInfraStarFc, starPoints } from "@/lib/strategicInfraStar";

describe("비군사 전략 인프라 자료", () => {
  it("비어 있지 않고 id가 겹치지 않는다", () => {
    expect(STRATEGIC_INFRA_SITES.length).toBeGreaterThan(0);
    const ids = STRATEGIC_INFRA_SITES.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("값마다 출처 URL·확인일·좌표가 있다", () => {
    for (const s of STRATEGIC_INFRA_SITES) {
      const res = validateNavalEvidence({
        evidenceUrl: s.sourceUrl,
        asOf: s.asOf,
        lat: s.lat,
        lng: s.lng,
      });
      expect(res.missingFields, s.id).toEqual([]);
      expect(s.sourceUrl.startsWith("https://"), s.id).toBe(true);
      expect(s.roleKo.length, s.id).toBeGreaterThan(0);
      expect(s.roleEn.length, s.id).toBeGreaterThan(0);
    }
  });

  it("좌표 출처 상태가 둘 중 하나이고, 문서에 좌표가 없는 곳은 unverified로 적는다", () => {
    for (const s of STRATEGIC_INFRA_SITES) {
      expect(["likely", "unverified"]).toContain(s.coordStatus);
      expect(s.coordSource.length, s.id).toBeGreaterThan(0);
    }
    const unverified = STRATEGIC_INFRA_SITES.filter((s) => s.coordStatus === "unverified").map(
      (s) => s.id,
    );
    expect(unverified).toEqual(
      expect.arrayContaining(["infra-ras-laffan", "infra-shahid-rajaee", "infra-cpc"]),
    );
  });

  it("별 지도 데이터가 자료와 같은 수이고 [경도, 위도] 순서다", () => {
    const fc = buildInfraStarFc();
    expect(fc.features.length).toBe(STRATEGIC_INFRA_SITES.length);
    const f = fc.features[0];
    const s = STRATEGIC_INFRA_SITES[0];
    expect(f.geometry.coordinates).toEqual([s.lng, s.lat]);
  });

  it("별 꼭짓점은 10개다", () => {
    expect(starPoints(10, 10, 8, 3)).toHaveLength(10);
  });

  it("라임 토큰이 css와 tailwind에 있고 판정 민트와 다르다", async () => {
    const { readFileSync } = await import("node:fs");
    const css = readFileSync("src/app/globals.css", "utf8");
    const tw = readFileSync("tailwind.config.ts", "utf8");
    expect(css).toContain("--cv-infra: 163 230 53");
    expect(tw).toContain("--cv-infra");
    expect(css).toContain("--cv-ok: 52 211 153");
  });
});
