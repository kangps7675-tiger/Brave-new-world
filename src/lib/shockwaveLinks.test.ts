import { describe, expect, it } from "vitest";
import { findInvestmentAdviceTerms } from "./briefCardCanvas";
import {
  SHOCKWAVE_ASSET_CATEGORIES,
  SHOCKWAVE_LINK_COLORS,
  SHOCKWAVE_LINKS_CAVEAT_EN,
  SHOCKWAVE_LINKS_CAVEAT_KO,
  SHOCKWAVE_STATUS_LABEL,
  buildShockwaveLinks,
  chokepointZoneRadiusKm,
  extractShockwaveKeywords,
  shockwaveArcsGeoJson,
  type ShockwaveLink,
} from "./shockwaveLinks";

describe("충격파 연결선 — 사건 좌표 → 가장 가까운 관련 초크포인트", () => {
  it("호르무즈 사건은 호르무즈 해협에 닿고 해역 반경 안이라 「관측됨」이다", () => {
    const result = buildShockwaveLinks({ lat: 26.5, lng: 56.2 }, { keywords: ["hormuz", "energy"] });
    expect(result).not.toBeNull();
    const links = result!.links;
    expect(links.length).toBeGreaterThan(0);
    const top = links[0]!;
    expect(top.targetId).toBe("choke-hormuz");
    expect(top.nameKo).toBe("호르무즈 해협");
    expect(top.nameEn).toBe("Strait of Hormuz");
    expect(top.status).toBe("observed");
    expect(top.statusLabelKo).toBe("관측됨");
    expect(top.statusLabelEn).toBe("Observed");
    expect(top.distanceKm).toBeLessThan(20);
    expect(top.reasonKo).toContain("해역 반경");
    expect(top.reasonKo).toContain("키워드");
    // 구조적 연결 자산군 — 개별 종목이 아니라 공개 자산 카테고리
    const ids = top.categories.map((c) => c.id);
    expect(ids).toEqual(expect.arrayContaining(["crude", "gas"]));
    expect(ids).toContain("shipping");
    expect(top.categories.every((c) => c.gaugeKo.length > 0 && !/[A-Z]{2,4}\b/.test(c.ko))).toBe(true);
    // EIA 물동량 — 저장소에 있는 값 그대로
    expect(top.referenceKo).toContain("EIA");
    expect(top.referenceKo).toContain("세계 석유 소비량의 약 20%");
  });

  it("대만해협 사건은 반도체·아시아 증시·해운 카테고리로 구조적으로 연결된다", () => {
    const result = buildShockwaveLinks(
      { lat: 24.3, lng: 120.7 },
      { keywords: ["taiwan", "semiconductor"] },
    );
    const top = result!.links[0]!;
    expect(top.targetId).toBe("choke-taiwan");
    expect(top.status).toBe("observed");
    const ids = top.categories.map((c) => c.id);
    expect(ids).toEqual(expect.arrayContaining(["semiconductor", "shipping", "equities-asia"]));
    // 대만해협 석유 물동량은 EIA 미발표 — 지어내지 않는다(referenceKo null, throughput 원문만)
    expect(top.referenceKo).toBeNull();
    expect(top.referenceEn).toBe("Semiconductor lane");
  });

  it("해역 반경 밖이면 「직접 영향 미확인」이다 — 가까워도 반경 밖이면 관측됨이 아니다", () => {
    // 카이로 → 수에즈 운하 ≈ 170km, 수에즈 해역 반경 150km 밖
    const result = buildShockwaveLinks({ lat: 30.04, lng: 31.24 }, { keywords: ["energy"] });
    const link = result!.links.find((l) => l.targetId === "choke-suez")!;
    expect(link).toBeTruthy();
    expect(link.status).toBe("unconfirmed");
    expect(link.statusLabelKo).toBe("직접 영향 미확인");
    expect(link.statusLabelEn).toBe("Direct impact unconfirmed");
    expect(link.distanceKm).toBeGreaterThan(chokepointZoneRadiusKm("choke-suez"));
    expect(link.reasonKo).toContain("해역 반경 밖");
  });

  it("키워드가 해협 이름을 지목하면 멀리 있어도 연결 후보 — 상태는 「직접 영향 미확인」", () => {
    const result = buildShockwaveLinks(
      { lat: 48.85, lng: 2.35 },
      { keywords: ["taiwan", "semiconductor"] },
    );
    expect(result!.links).toHaveLength(1);
    const link = result!.links[0]!;
    expect(link.targetId).toBe("choke-taiwan");
    expect(link.status).toBe("unconfirmed");
    expect(link.reasonKo).toContain("이름을 지목");
    expect(link.distanceKm).toBeGreaterThan(5000);
  });

  it("케이프·물류 거점도 대상이고, maxLinks 로 개수를 제한한다", () => {
    const result = buildShockwaveLinks(
      { lat: 45.3, lng: 36.512 },
      { keywords: ["kerch", "crimea"], maxLinks: 2 },
    );
    const ids = result!.links.map((l) => l.targetId);
    expect(ids[0]).toBe("hub-crimea-bridge");
    expect(ids).toContain("hub-kerch-strait");
    expect(result!.links.every((l) => l.status === "observed")).toBe(true);

    // 반경 800km 안의 더 먼 거점(보스포루스)은 세 번째 후보로만 붙는다 — 상태는 미확인
    const wider = buildShockwaveLinks(
      { lat: 45.3, lng: 36.512 },
      { keywords: ["kerch", "crimea"], maxLinks: 4 },
    );
    const bosphorus = wider!.links.find((l) => l.targetId === "choke-bosporus");
    expect(bosphorus).toBeTruthy();
    expect(bosphorus!.status).toBe("unconfirmed");

    const one = buildShockwaveLinks(
      { lat: 45.3, lng: 36.512 },
      { keywords: ["kerch", "crimea"], maxLinks: 1 },
    );
    expect(one!.links).toHaveLength(1);
  });

  it("연결할 거점이 없으면 빈 목록과 솔직한 문구를 돌려준다", () => {
    const result = buildShockwaveLinks({ lat: 0, lng: -140 }, { keywords: [] });
    expect(result!.links).toEqual([]);
    expect(result!.noteKo).toContain("연결 미확인");
    expect(result!.noteEn).toContain("link unconfirmed");
    expect(result!.noteKo).toContain("800");
  });

  it("좌표가 없거나 숫자가 아니면 null — 없는 연결을 만들지 않는다", () => {
    expect(buildShockwaveLinks({ lat: Number.NaN, lng: 56.2 })).toBeNull();
    expect(buildShockwaveLinks({ lat: 95, lng: 10 })).toBeNull();
    expect(buildShockwaveLinks({ lat: 26.5, lng: 200 })).toBeNull();
  });

  it("해역 판정 반경은 글로우 링 반경에서 파생하고 최소 150km 다", () => {
    expect(chokepointZoneRadiusKm("choke-taiwan")).toBeGreaterThan(chokepointZoneRadiusKm("choke-hormuz"));
    expect(chokepointZoneRadiusKm("choke-hormuz")).toBeGreaterThan(150);
    expect(chokepointZoneRadiusKm("choke-bosporus")).toBe(150);
    expect(chokepointZoneRadiusKm("not-a-chokepoint")).toBe(150);
  });

  it("상태 라벨·고지 문구가 사실만 말한다 — 투자 권유 표현 0건", () => {
    expect(SHOCKWAVE_STATUS_LABEL.observed.ko).toBe("관측됨");
    expect(SHOCKWAVE_STATUS_LABEL.unconfirmed.ko).toBe("직접 영향 미확인");
    expect(SHOCKWAVE_LINKS_CAVEAT_KO).toContain("구조적 연결 경로");
    expect(SHOCKWAVE_LINKS_CAVEAT_KO).toContain("투자 권유");
    expect(SHOCKWAVE_LINKS_CAVEAT_EN).toContain("Not an observed causal");
    expect(SHOCKWAVE_LINKS_CAVEAT_EN).toContain("not investment advice");
    const allText = [
      SHOCKWAVE_LINKS_CAVEAT_KO,
      SHOCKWAVE_LINKS_CAVEAT_EN,
      ...Object.values(SHOCKWAVE_ASSET_CATEGORIES).flatMap((c) => [c.ko, c.en, c.gaugeKo, c.gaugeEn]),
    ].join("\n");
    expect(findInvestmentAdviceTerms(allText)).toEqual([]);
    expect(allText).not.toMatch(/매수|매도|목표주가|추천주|유망주|수혜주/);
  });

  it("모든 연결 문구에도 투자 권유 표현이 없다", () => {
    const events: { lat: number; lng: number; keywords: string[] }[] = [
      { lat: 26.5, lng: 56.2, keywords: ["hormuz", "energy"] },
      { lat: 24.3, lng: 120.7, keywords: ["taiwan", "semiconductor", "defense"] },
      { lat: 30.04, lng: 31.24, keywords: ["energy", "shipping"] },
      { lat: 45.3, lng: 36.512, keywords: ["kerch", "crimea", "defense"] },
      { lat: 9.1, lng: -79.8, keywords: ["panama"] },
      { lat: 12.6, lng: 43.4, keywords: ["red sea", "shipping"] },
      { lat: 41.1, lng: 29.0, keywords: ["shipping", "agriculture"] },
    ];
    for (const e of events) {
      const result = buildShockwaveLinks(e, { keywords: e.keywords, maxLinks: 4 })!;
      expect(result.links.length, JSON.stringify(e)).toBeGreaterThan(0);
      for (const link of result.links) {
        const text = [
          link.nameKo,
          link.nameEn,
          link.statusLabelKo,
          link.statusLabelEn,
          link.reasonKo,
          link.reasonEn,
          link.referenceKo ?? "",
          link.referenceEn ?? "",
          ...link.categories.flatMap((c) => [c.ko, c.en, c.gaugeKo, c.gaugeEn]),
        ].join("\n");
        expect(findInvestmentAdviceTerms(text), `${e.lat},${e.lng} → ${link.targetId}`).toEqual([]);
      }
    }
  });
});

describe("extractShockwaveKeywords — 아는 어휘만 키워드로 뽑는다", () => {
  it("제목·요약에서 해협·분류 어휘를 찾는다", () => {
    const kw = extractShockwaveKeywords(
      "Iran closes Strait of Hormuz to tankers after energy prices jump",
    );
    expect(kw).toEqual(expect.arrayContaining(["hormuz", "energy", "shipping"]));
  });

  it("해역·주제 힌트를 키워드로 옮긴다", () => {
    expect(extractShockwaveKeywords("", { sea: "red_sea" })).toContain("red sea");
    expect(extractShockwaveKeywords("", { sea: "hormuz" })).toContain("hormuz");
    expect(extractShockwaveKeywords("", { topic: "defense" })).toContain("defense");
  });

  it("아는 단어가 없으면 빈 배열 — 모르는 낱말로 연결을 만들지 않는다", () => {
    expect(extractShockwaveKeywords("nice weather today")).toEqual([]);
    expect(extractShockwaveKeywords(null)).toEqual([]);
  });

  it("한국어 제목도 해협 이름을 잡는다", () => {
    expect(extractShockwaveKeywords("대만해협 항공·해상 긴장")).toContain("taiwan");
    expect(extractShockwaveKeywords("홍해 유조선 피격")).toEqual(expect.arrayContaining(["red sea", "shipping"]));
  });
});

describe("shockwaveArcsGeoJson — 지구본에 그릴 대권 아크, 날짜변경선 안전", () => {
  function makeLink(partial: Partial<ShockwaveLink>): ShockwaveLink {
    return {
      targetId: "choke-hormuz",
      targetKind: "chokepoint",
      nameKo: "호르무즈 해협",
      nameEn: "Strait of Hormuz",
      lat: 26.58,
      lng: 56.25,
      distanceKm: 10,
      status: "observed",
      statusLabelKo: "관측됨",
      statusLabelEn: "Observed",
      reasonKo: "r",
      reasonEn: "r",
      categories: [SHOCKWAVE_ASSET_CATEGORIES.crude],
      referenceKo: null,
      referenceEn: null,
      ...partial,
    };
  }

  it("사건 → 거점 LineString 피처를 만들고 상태별 색을 싣는다", () => {
    const link = makeLink({});
    const fc = shockwaveArcsGeoJson({ lat: 26.5, lng: 56.2 }, [link]);
    expect(fc.type).toBe("FeatureCollection");
    expect(fc.features).toHaveLength(1);
    const f = fc.features[0]!;
    expect(f.geometry.type).toBe("LineString");
    expect(f.properties.role).toBe("shockwave-link");
    expect(f.properties.targetId).toBe("choke-hormuz");
    expect(f.properties.status).toBe("observed");
    expect(f.properties.color).toBe(SHOCKWAVE_LINK_COLORS.observed);
    expect(f.properties.categoryIds).toBe("crude");
    const coords = f.geometry.coordinates;
    expect(coords.length).toBeGreaterThan(8);
    expect(coords[0]![0]).toBeCloseTo(56.2, 1);
    expect(coords[0]![1]).toBeCloseTo(26.5, 1);
    expect(coords[coords.length - 1]![0]).toBeCloseTo(56.25, 1);
    expect(coords[coords.length - 1]![1]).toBeCloseTo(26.58, 1);
  });

  it("관측되지 않은 연결은 다른 색(하늘색)을 쓴다", () => {
    const fc = shockwaveArcsGeoJson({ lat: 48.85, lng: 2.35 }, [
      makeLink({ targetId: "choke-taiwan", lat: 24.32, lng: 120.85, status: "unconfirmed" }),
    ]);
    expect(fc.features[0]!.properties.status).toBe("unconfirmed");
    expect(fc.features[0]!.properties.color).toBe(SHOCKWAVE_LINK_COLORS.unconfirmed);
  });

  it("날짜변경선을 넘는 호는 조각내고, 어떤 조각도 경도가 180° 넘게 꺾이지 않는다", () => {
    const result = buildShockwaveLinks({ lat: 20, lng: 175 }, { keywords: ["panama"] })!;
    expect(result.links[0]!.targetId).toBe("choke-panama");
    const fc = shockwaveArcsGeoJson(result.event, result.links);
    expect(fc.features.length).toBeGreaterThanOrEqual(2);
    expect(fc.features.every((f) => f.properties.targetId === "choke-panama")).toBe(true);
    for (const f of fc.features) {
      const coords = f.geometry.coordinates;
      expect(coords.length).toBeGreaterThanOrEqual(2);
      for (let i = 1; i < coords.length; i += 1) {
        expect(Math.abs(coords[i]![0] - coords[i - 1]![0])).toBeLessThanOrEqual(180);
        expect(Math.abs(coords[i]![0])).toBeLessThanOrEqual(180);
        expect(Math.abs(coords[i]![1])).toBeLessThanOrEqual(90);
      }
    }
  });

  it("좌표가 이상하거나 연결이 없으면 빈 FeatureCollection", () => {
    expect(shockwaveArcsGeoJson({ lat: Number.NaN, lng: 0 }, [makeLink({})]).features).toEqual([]);
    expect(shockwaveArcsGeoJson({ lat: 26.5, lng: 56.2 }, []).features).toEqual([]);
    expect(
      shockwaveArcsGeoJson({ lat: 26.5, lng: 56.2 }, [makeLink({ lat: Number.NaN })]).features,
    ).toEqual([]);
  });
});
