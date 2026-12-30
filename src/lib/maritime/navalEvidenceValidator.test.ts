import { describe, expect, it } from "vitest";
import {
  classifyNavalSource,
  extractSourceHost,
  navalSourceTierLabel,
  NAVAL_SOURCE_TIER_ORDER,
  NAVAL_TIER1_OFFICIAL_DOMAINS,
  NAVAL_TIER2_VERIFIED_MEDIA_DOMAINS,
  NAVAL_TIER3_OSINT_DOMAINS,
} from "@/data/navalSourceTiers";
import {
  carrierEvidenceDisplay,
  NAVAL_EVIDENCE_STALE_DAYS,
  navalEvidenceMissingLabel,
  navalEvidenceStaleLabel,
  validateCarrierEvidence,
  validateNavalEvidence,
} from "@/lib/maritime/navalEvidenceValidator";
import { FOREIGN_CARRIERS_SEED } from "@/data/foreignCarriers";
import { US_CARRIERS_SEED } from "@/data/usCarriers";
import { buildForeignCarrierHoverCard, buildUsCarrierHoverCard } from "@/lib/foreignCarrierCard";
import { buildNavalActivity } from "@/lib/maritime/navalActivity";

/** 2026-12-22 12:00 UTC = 21:00 KST — 이 저장소의 현재 기준일 */
const NOW = Date.parse("2026-12-22T12:00:00.000Z");

const VALID = {
  evidenceUrl: "https://www.royalnavy.mod.uk/news/example",
  asOf: "2026-12-20",
  lat: 50.8,
  lng: -1.103,
  country: "GB",
};

describe("출처 등급 화이트리스트 — 국가별 1차 출처", () => {
  it("나라마다 지정한 1차 공식 호스트가 tier1_official로 분류된다", () => {
    const cases: Array<[string, string]> = [
      ["US", "https://news.usni.org/category/fleet-tracker"],
      ["US", "https://www.navy.mil/example"],
      ["US", "https://www.defense.gov/News/example"],
      ["US", "https://www.dvidshub.net/image/1"],
      ["GB", "https://www.royalnavy.mod.uk/news/2026/december/10/example"],
      ["GB", "https://www.gov.uk/government/news/example"],
      ["FR", "https://www.defense.gouv.fr/english/example"],
      ["FR", "https://www.naval-group.com/en/news/example"],
      ["JP", "https://www.mod.go.jp/js/press/example.html"],
      ["IN", "https://www.indiannavy.nic.in/content/example"],
      ["IN", "https://www.pib.gov.in/PressReleasePage.aspx?example"],
      ["CN", "https://www.mod.go.jp/js/press/miyako-example.html"],
      ["CN", "https://www.stripes.com/theaters/asia_pacific/example.html"],
      ["CN", "https://www.news.cn/english/example.htm"],
      ["RU", "https://tass.com/defense/2165487"],
      ["RU", "https://mil.ru/example.htm"],
      ["RU", "https://www.nato.int/cps/en/natohq/example.htm"],
      ["RU", "https://www.forsvaret.no/en/news/example"],
    ];
    for (const [country, url] of cases) {
      expect(classifyNavalSource(url, country), `${country} ${url}`).toMatchObject({
        tier: "tier1_official",
      });
    }
  });

  it("같은 호스트라도 그 나라 1차 목록에 없으면 1차가 아니다", () => {
    // tass.com은 RU 1차 — JP 항목에 쓰면 1차가 아니다
    expect(classifyNavalSource("https://tass.com/defense/1", "JP").tier).toBe("unverified");
    expect(classifyNavalSource("https://tass.com/defense/1", "RU").tier).toBe("tier1_official");
    // navy.mil은 US 1차 — CN 항목에 쓰면 1차가 아니다
    expect(classifyNavalSource("https://www.navy.mil/1", "CN").tier).toBe("unverified");
    // 나라를 안 주면 국가별 1차 화이트리스트는 쓰이지 않는다
    expect(classifyNavalSource("https://www.navy.mil/1", null).tier).toBe("unverified");
  });

  it("공통 검증 매체는 어느 나라 항목에도 tier2_verified_media", () => {
    const urls = [
      "https://www.navalnews.com/naval-news/2026/12/example/",
      "https://www.janes.com/osint-insights/example",
      "https://www.reuters.com/world/example-2026-12-01/",
      "https://apnews.com/article/example",
      "https://www.stripes.com/theaters/asia_pacific/example.html",
      "https://www.thehindu.com/news/national/example.ece",
      "https://www.forcesnews.com/services/navy/example",
    ];
    for (const url of urls) {
      // GB 항목 기준 — stripes.com은 GB 1차 목록에 없다
      expect(classifyNavalSource(url, "GB"), url).toMatchObject({ tier: "tier2_verified_media" });
    }
  });

  it("공개 위성·OSINT는 tier3_osint_sat이고 서브도메인을 잡는다", () => {
    for (const url of [
      "https://deer.social/profile/did:plc:w6smyrrawj273o6erurcp5jk/post/3n4il2poi422r",
      "https://www.akinokuni.jp/gun/jsdf/kaga-ddh184-202611",
      "https://fr.linkedin.com/posts/naval-group_example-activity-1",
    ]) {
      expect(classifyNavalSource(url, "FR"), url).toMatchObject({ tier: "tier3_osint_sat" });
    }
  });

  it("목록 밖 매체·URL 누락·비 http(s)·스푸핑 호스트는 미검증", () => {
    const bad = [
      "https://meduza.io/en/news/2026/10/30/example",
      "https://example.com/news",
      "",
      null,
      undefined,
      "not-a-url",
      "ftp://tass.com/defense/1",
      "javascript:alert(1)",
      "https://notmod.go.jp/news",
      "https://mod.go.jp.evil.com/news",
      "https://navy.mil.attacker.example/x",
    ];
    for (const url of bad) {
      const result = classifyNavalSource(url as string | null | undefined, "JP");
      expect(result.tier, String(url)).toBe("unverified");
    }
  });

  it("화이트리스트 목록·등급 라벨이 지정값 그대로다", () => {
    expect(NAVAL_TIER1_OFFICIAL_DOMAINS.US).toEqual([
      "news.usni.org",
      "navy.mil",
      "defense.gov",
      "dvidshub.net",
    ]);
    expect(NAVAL_TIER1_OFFICIAL_DOMAINS.GB).toEqual(["royalnavy.mod.uk", "gov.uk"]);
    expect(NAVAL_TIER1_OFFICIAL_DOMAINS.FR).toEqual(["defense.gouv.fr", "naval-group.com"]);
    expect(NAVAL_TIER1_OFFICIAL_DOMAINS.JP).toEqual(["mod.go.jp"]);
    expect(NAVAL_TIER1_OFFICIAL_DOMAINS.IN).toEqual(["indiannavy.nic.in", "pib.gov.in"]);
    expect(NAVAL_TIER1_OFFICIAL_DOMAINS.CN).toEqual(["mod.go.jp", "stripes.com", "news.cn"]);
    expect(NAVAL_TIER1_OFFICIAL_DOMAINS.RU).toEqual(["tass.com", "mil.ru", "nato.int", "forsvaret.no"]);
    expect([...NAVAL_TIER2_VERIFIED_MEDIA_DOMAINS]).toEqual([
      "navalnews.com",
      "janes.com",
      "reuters.com",
      "apnews.com",
      "stripes.com",
      "thehindu.com",
      "forcesnews.com",
    ]);
    expect([...NAVAL_TIER3_OSINT_DOMAINS]).toEqual(["deer.social", "akinokuni.jp", "linkedin.com"]);
    expect(NAVAL_SOURCE_TIER_ORDER).toEqual([
      "tier1_official",
      "tier2_verified_media",
      "tier3_osint_sat",
      "unverified",
    ]);
    expect(navalSourceTierLabel("tier1_official", "ko")).toBe("1차 공식");
    expect(navalSourceTierLabel("tier2_verified_media", "ko")).toBe("검증 매체");
    expect(navalSourceTierLabel("tier3_osint_sat", "ko")).toBe("위성 OSINT");
    expect(navalSourceTierLabel("unverified", "ko")).toBe("미검증");
    expect(navalSourceTierLabel("tier1_official", "en")).toBe("Official primary");
    expect(navalSourceTierLabel("tier2_verified_media", "en")).toBe("Verified media");
    expect(navalSourceTierLabel("tier3_osint_sat", "en")).toBe("Satellite OSINT");
    expect(navalSourceTierLabel("unverified", "en")).toBe("Unverified");
  });

  it("호스트 추출은 소문자로 정규화하고 www를 남긴 채 서브도메인 매칭에 쓴다", () => {
    expect(extractSourceHost("https://WWW.NAVY.MIL/x")).toBe("www.navy.mil");
    expect(extractSourceHost(" https://tass.com/defense/1 ")).toBe("tass.com");
    expect(extractSourceHost("mailto:a@b.com")).toBeNull();
  });
});

describe("3요소 검증기 — URL · asOf · 좌표", () => {
  it("3요소를 모두 갖추면 통과하고 등급·노후를 돌려준다", () => {
    const result = validateNavalEvidence(VALID, NOW);
    expect(result).toMatchObject({
      evidenceValid: true,
      missingFields: [],
      sourceTier: "tier1_official",
      sourceLabelKo: "1차 공식",
      sourceLabelEn: "Official primary",
      ageDays: 2,
      isStale: false,
    });
  });

  it("미래 날짜는 차단한다 — 날짜만·시각 포함 모두", () => {
    const tomorrow = validateNavalEvidence({ ...VALID, asOf: "2026-12-23" }, NOW);
    expect(tomorrow.evidenceValid).toBe(false);
    expect(tomorrow.missingFields).toEqual(["asOf"]);
    expect(tomorrow.ageDays).toBeNull();
    expect(tomorrow.isStale).toBe(false);

    const futureTs = validateNavalEvidence({ ...VALID, asOf: "2026-12-22T12:00:01Z" }, NOW);
    expect(futureTs.evidenceValid).toBe(false);
    expect(futureTs.missingFields).toEqual(["asOf"]);

    // 오늘(2026-12-22 KST)은 미래가 아니다
    expect(validateNavalEvidence({ ...VALID, asOf: "2026-12-22" }, NOW).evidenceValid).toBe(true);
  });

  it("파싱 불가·달력에 없는 날짜는 asOf 누락으로 본다", () => {
    for (const asOf of [
      "",
      null,
      undefined,
      "Aug 31 tracker",
      "2026-13-01",
      "2026-02-31",
      "2026/12/22",
      "2026-12-22T25:00:00Z",
    ]) {
      const result = validateNavalEvidence(
        { ...VALID, asOf: asOf as string | null | undefined },
        NOW,
      );
      expect(result.evidenceValid, String(asOf)).toBe(false);
      expect(result.missingFields).toContain("asOf");
      expect(result.ageDays).toBeNull();
    }
  });

  it("URL 누락·비 http(s)는 sourceUrl 누락 · 등급 미검증", () => {
    for (const evidenceUrl of [null, undefined, "", "not-a-url", "ftp://tass.com/1"]) {
      const result = validateNavalEvidence(
        { ...VALID, evidenceUrl: evidenceUrl as string | null | undefined },
        NOW,
      );
      expect(result.evidenceValid, String(evidenceUrl)).toBe(false);
      expect(result.missingFields).toEqual(["sourceUrl"]);
      expect(result.sourceTier).toBe("unverified");
    }
  });

  it("좌표 0,0과 범위 밖·비유한 값은 coordinates 누락", () => {
    for (const [lat, lng] of [
      [0, 0],
      [91, 10],
      [-91, 10],
      [10, 181],
      [10, -181],
      [Number.NaN, 10],
      [10, Number.POSITIVE_INFINITY],
    ] as Array<[number, number]>) {
      const result = validateNavalEvidence({ ...VALID, lat, lng }, NOW);
      expect(result.evidenceValid, `${lat},${lng}`).toBe(false);
      expect(result.missingFields).toEqual(["coordinates"]);
    }
    // (0,0)이 아닌 적도 위 경도는 유효하다
    expect(validateNavalEvidence({ ...VALID, lat: 0, lng: 30 }, NOW).evidenceValid).toBe(true);
  });

  it("3요소가 모두 빠지면 missingFields에 셋 다 · 순서 고정", () => {
    const result = validateNavalEvidence(
      { evidenceUrl: null, asOf: null, lat: 0, lng: 0, country: "US" },
      NOW,
    );
    expect(result.evidenceValid).toBe(false);
    expect(result.missingFields).toEqual(["sourceUrl", "asOf", "coordinates"]);
  });

  it("30일 초과면 isStale — 30일은 아직 노후가 아니고 31일은 노후다", () => {
    expect(NAVAL_EVIDENCE_STALE_DAYS).toBe(30);
    const day30 = validateNavalEvidence({ ...VALID, asOf: "2026-11-22" }, NOW);
    expect(day30.ageDays).toBe(30);
    expect(day30.isStale).toBe(false);
    const day31 = validateNavalEvidence({ ...VALID, asOf: "2026-11-21" }, NOW);
    expect(day31.ageDays).toBe(31);
    expect(day31.isStale).toBe(true);
  });

  it("노후 경고 문구는 30일 초과일 때만 나온다", () => {
    expect(navalEvidenceStaleLabel(31, true, "ko")).toBe("31일 전 확인 · 최신 변동 가능");
    expect(navalEvidenceStaleLabel(31, true, "en")).toBe("31d since last check · may have changed");
    expect(navalEvidenceStaleLabel(30, false, "ko")).toBeNull();
    expect(navalEvidenceStaleLabel(null, false, "ko")).toBeNull();
  });

  it("미검증 사유 한 줄 — 빠진 3요소 이름을 그대로 적는다", () => {
    expect(navalEvidenceMissingLabel(["sourceUrl", "asOf"], "ko")).toBe(
      "근거 미충족: 출처 URL · 기준일",
    );
    expect(navalEvidenceMissingLabel(["coordinates"], "en")).toBe(
      "Evidence incomplete: coordinates",
    );
    expect(navalEvidenceMissingLabel([], "ko")).toBeNull();
  });
});

describe("기존 12척 외국 함정(foreignCarriers) 전수 검증", () => {
  it("현재 12척 모두 URL·asOf·좌표 3요소를 통과한다", () => {
    expect(FOREIGN_CARRIERS_SEED).toHaveLength(12);
    for (const carrier of FOREIGN_CARRIERS_SEED) {
      const result = validateCarrierEvidence(carrier, Date.now());
      expect(result.missingFields, carrier.id).toEqual([]);
      expect(result.evidenceValid, carrier.id).toBe(true);
      expect(result.ageDays, carrier.id).not.toBeNull();
      expect(result.ageDays!, carrier.id).toBeGreaterThanOrEqual(0);
    }
  });

  it("2026-12-22 기준 등급 분포 — tier1 3 · tier2 4 · tier3 4 · unverified 1", () => {
    const byTier: Record<string, string[]> = {};
    for (const carrier of FOREIGN_CARRIERS_SEED) {
      const result = validateCarrierEvidence(carrier, NOW);
      (byTier[result.sourceTier] ??= []).push(carrier.id);
    }
    expect(byTier.tier1_official?.sort()).toEqual(["cn-cv-16", "gb-r08", "ru-080"]);
    expect(byTier.tier2_verified_media?.sort()).toEqual([
      "gb-r09",
      "in-r11",
      "in-r33",
      "jp-ddh-183",
    ]);
    expect(byTier.tier3_osint_sat?.sort()).toEqual(["cn-cv-17", "cn-cv-18", "fr-r91", "jp-ddh-184"]);
    expect(byTier.unverified).toEqual(["ru-099"]);
  });

  it("2026-12-22 기준 노후(isStale) 함정은 4척 — ru-080 · ru-099 · gb-r09 · jp-ddh-184", () => {
    const stale = FOREIGN_CARRIERS_SEED.filter(
      (carrier) => validateCarrierEvidence(carrier, NOW).isStale,
    );
    expect(stale.map((c) => c.id).sort()).toEqual(["gb-r09", "jp-ddh-184", "ru-080", "ru-099"]);
    // 노후가 아닌 8척은 ageDays 0..30
    const fresh = FOREIGN_CARRIERS_SEED.filter(
      (carrier) => !validateCarrierEvidence(carrier, NOW).isStale,
    );
    expect(fresh).toHaveLength(8);
    for (const carrier of fresh) {
      expect(validateCarrierEvidence(carrier, NOW).ageDays!, carrier.id).toBeLessThanOrEqual(30);
    }
  });
});

describe("API 메타 — buildNavalActivity 항모 항목", () => {
  const carrierBase = {
    name: "Test Carrier",
    hull: "T-1",
    lat: 50.8,
    lng: -1.103,
    status: "home",
    location: "Portsmouth",
  };

  it("외국 항모 항목에 sourceTier·evidenceValid·ageDays·isStale가 붙는다", () => {
    const result = buildNavalActivity({
      warnings: [],
      carriers: [
        {
          ...carrierBase,
          id: "gb-r08",
          country: "GB",
          asOf: "2026-12-11",
          evidenceUrl: "https://www.royalnavy.mod.uk/news/2026/december/10/20261210-qe-home",
        },
        {
          ...carrierBase,
          id: "ru-080",
          country: "RU",
          asOf: "2026-07-26",
          evidenceUrl: "https://tass.com/defense/2165487",
        },
      ],
      reports: [],
      now: NOW,
    });
    const gb = result.items.find((item) => item.id === "carrier-gb-r08")!;
    expect(gb).toMatchObject({
      sourceType: "foreign-carrier",
      sourceTier: "tier1_official",
      evidenceValid: true,
      ageDays: 11,
      isStale: false,
    });
    const ru = result.items.find((item) => item.id === "carrier-ru-080")!;
    expect(ru).toMatchObject({
      sourceTier: "tier1_official",
      evidenceValid: true,
      isStale: true,
    });
    expect(ru.ageDays!).toBeGreaterThan(30);
    // 기존 필드는 그대로다
    expect(ru.sourceUrl).toBe("https://tass.com/defense/2165487");
    expect(ru.observedAt).toBe("2026-07-26");
    expect(ru.country).toBe("RU");
  });

  it("미 항모 항목도 같은 메타를 갖고, 근거가 없으면 미검증으로 표시된다", () => {
    // 근거 URL·기준일이 없는 시드 한 척(Stennis, 정비 중)
    const seedUs = US_CARRIERS_SEED.find((c) => c.id === "cvn-74")!;
    const result = buildNavalActivity({
      warnings: [],
      carriers: [
        {
          id: seedUs.id,
          name: seedUs.name,
          hull: seedUs.hull,
          lat: seedUs.lat,
          lng: seedUs.lng,
          status: seedUs.status,
          location: seedUs.location,
          asOf: null,
          evidenceUrl: null,
        },
        {
          id: "cvn-70",
          name: "USS Carl Vinson",
          hull: "CVN 70",
          lat: 32.5,
          lng: -119.5,
          status: "deployed",
          location: "Eastern Pacific",
          asOf: "2026-12-20T00:00:00.000Z",
          evidenceUrl: "https://news.usni.org/2026/12/20/fleet-tracker-example",
        },
      ],
      reports: [],
      now: NOW,
    });
    const seed = result.items.find((item) => item.id === `carrier-${seedUs.id}`)!;
    expect(seed.sourceType).toBe("usni-carrier");
    // 시드는 USNI 함대추적 기본 URL을 쓰지만 asOf가 없어 3요소는 미충족이다
    expect(seed.sourceTier).toBe("tier1_official");
    expect(seed.evidenceValid).toBe(false);
    expect(seed.ageDays).toBeNull();
    expect(seed.isStale).toBe(false);

    const live = result.items.find((item) => item.id === "carrier-cvn-70")!;
    expect(live).toMatchObject({
      sourceType: "usni-carrier",
      sourceTier: "tier1_official",
      evidenceValid: true,
      ageDays: 2,
      isStale: false,
    });
  });

  it("항모가 아닌 항목에는 등급 메타를 붙이지 않는다", () => {
    const result = buildNavalActivity({
      warnings: [
        {
          id: "w1",
          region: "XI",
          source: "NGA",
          date: "2026-12-20",
          areaHint: "EAST CHINA SEA",
          description: "NAVAL EXERCISES IN AREA BOUND BY ...",
          lat: 30,
          lng: 125,
        },
      ],
      carriers: [],
      reports: [],
      now: NOW,
    });
    const item = result.items[0];
    expect(item.sourceType).toBe("nga-warning");
    expect(item.sourceTier).toBeUndefined();
    expect(item.evidenceValid).toBeUndefined();
  });
});

describe("호버 카드 출처 등급 배지·노후 경고", () => {
  it("외국 함정 카드에 등급 배지와 노후 경고가 실린다", () => {
    const liao = FOREIGN_CARRIERS_SEED.find((c) => c.id === "cn-cv-16")!;
    const liaoDisplay = carrierEvidenceDisplay(liao, "ko", NOW);
    expect(liaoDisplay.tierLabel).toBe("1차 공식");
    expect(liaoDisplay.staleLabel).toBeNull();
    const liaoCard = buildForeignCarrierHoverCard(liao, "ko", NOW)!;
    expect(liaoCard.evidenceBadge).toBe("1차 공식");

    const nakhimov = FOREIGN_CARRIERS_SEED.find((c) => c.id === "ru-080")!;
    const nakhimovCard = buildForeignCarrierHoverCard(nakhimov, "ko", NOW)!;
    expect(nakhimovCard.evidenceBadge).toBe("1차 공식");
    expect(nakhimovCard.staleNote).toBe("149일 전 확인 · 최신 변동 가능");
    const nakhimovEn = buildForeignCarrierHoverCard(nakhimov, "en", NOW)!;
    expect(nakhimovEn.evidenceBadge).toBe("Official primary");
    expect(nakhimovEn.staleNote).toBe("149d since last check · may have changed");
  });

  it("등급별 배지가 카드에 그대로 — 검증 매체 · 위성 OSINT · 미검증", () => {
    const byId = (id: string) => FOREIGN_CARRIERS_SEED.find((c) => c.id === id)!;
    expect(buildForeignCarrierHoverCard(byId("jp-ddh-183"), "ko", NOW)!.evidenceBadge).toBe(
      "검증 매체",
    );
    expect(buildForeignCarrierHoverCard(byId("cn-cv-17"), "ko", NOW)!.evidenceBadge).toBe(
      "위성 OSINT",
    );
    const meduza = buildForeignCarrierHoverCard(byId("ru-099"), "ko", NOW)!;
    expect(meduza.evidenceBadge).toBe("미검증");
    expect(meduza.staleNote).toContain("일 전 확인 · 최신 변동 가능");
  });

  it("미 항모 카드에도 등급 배지가 붙고, 시드(근거 없음)는 미검증이다", () => {
    // 근거 URL·기준일이 없는 시드 한 척(Stennis, 정비 중)
    const seedUs = US_CARRIERS_SEED.find((c) => c.id === "cvn-74")!;
    const card = buildUsCarrierHoverCard(seedUs, "ko", NOW)!;
    expect(card.evidenceBadge).toBe("미검증");
    expect(card.staleNote).toBeUndefined();

    const tracked = buildUsCarrierHoverCard(
      {
        ...seedUs,
        asOf: "2026-11-01T00:00:00.000Z",
        evidenceUrl: "https://news.usni.org/2026/11/01/fleet-tracker",
      },
      "ko",
      NOW,
    )!;
    expect(tracked.evidenceBadge).toBe("1차 공식");
    expect(tracked.staleNote).toBe("51일 전 확인 · 최신 변동 가능");
  });
});
