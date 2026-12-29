import { describe, expect, it } from "vitest";
import {
  NUCLEAR_SUB_FADE_START_HOURS,
  NUCLEAR_SUB_VERIFIED_SEEDS,
  NUCLEAR_SUB_WINDOW_HOURS,
} from "@/data/nuclearSubs";
import type { PolledDoc } from "@/lib/officialDocs/matchPolled";
import type { NewsStreamItem } from "@/lib/news/types";
import {
  collectNuclearSubWatch,
  detectNuclearSubMention,
  isOfficialSourceUrl,
  matchNuclearSubDoc,
  matchNuclearSubNews,
  nuclearSubExposure,
  nuclearSubStatusText,
  visibleNuclearSubRecords,
  type NuclearSubRecord,
} from "@/lib/nuclearSubWatch";

const HOUR = 3_600_000;
const NOW = Date.parse("2026-12-22T10:00:00.000Z");

function isoAgo(hours: number): string {
  return new Date(NOW - hours * HOUR).toISOString();
}

function makeDoc(over: Partial<PolledDoc> = {}): PolledDoc {
  return {
    id: "doc-1",
    issuerId: "us",
    kind: "press-release",
    weight: "high",
    title: "USS Kentucky arrives in Busan",
    url: "https://www.usfk.mil/Media/Press-Products/Press-Releases/Article/3461511/uss-kentucky-arrives-in-the-republic-of-korea/",
    publishedAt: isoAgo(10),
    summary:
      "The U.S. Navy Ohio-class ballistic-missile submarine USS Kentucky (SSBN 737) arrived in Busan, Republic of Korea.",
    tags: "submarine",
    feed: "usfk",
    agency: "U.S. Forces Korea",
    ...over,
  };
}

function makeNews(over: Partial<NewsStreamItem> = {}): NewsStreamItem {
  return {
    id: "news-1",
    title: "Chinese nuclear ballistic missile submarine surfaces in Taiwan Strait",
    link: "https://news.usni.org/2024/06/18/example",
    source: "USNI News",
    publisher: "USNI News",
    pubDate: new Date(NOW - 20 * HOUR).toUTCString(),
    theater: "china-taiwan",
    trustTier: 1,
    outletVetted: true,
    summary:
      "Taiwan's defense ministry confirmed it tracked a Type 094 Jin-class SSBN moving on the surface in the Taiwan Strait.",
    ...over,
  };
}

function makeRecord(over: Partial<NuclearSubRecord> = {}): NuclearSubRecord {
  return {
    id: "rec-1",
    country: "US",
    classKo: "오하이오급 SSBN",
    classEn: "Ohio-class SSBN",
    hullName: "USS Kentucky (SSBN-737)",
    eventKind: "port-visit",
    placeId: "busan",
    placeNameKo: "부산 해군기지",
    placeNameEn: "Busan Naval Base",
    lat: 35.104,
    lng: 129.041,
    confirmedAt: isoAgo(10),
    sourceUrl: "https://www.usfk.mil/example",
    sourceNameKo: "USFK",
    sourceNameEn: "USFK",
    basis: "official",
    evidenceKo: "부산 입항",
    evidenceEn: "arrived in Busan",
    ...over,
  };
}

describe("72시간 노출 — 0~48h 일반, 48~72h 페이드아웃, 72h 초과 자동 숨김", () => {
  it("48시간까지는 opacity 1 · 실선", () => {
    const at48 = nuclearSubExposure(isoAgo(0), NOW)!;
    expect(at48.phase).toBe("full");
    expect(at48.opacity).toBe(1);
    expect(at48.dashedRing).toBe(false);
    const just = nuclearSubExposure(isoAgo(47.99), NOW)!;
    expect(just.phase).toBe("full");
    expect(just.opacity).toBe(1);
    expect(just.dashedRing).toBe(false);
  });

  it("48~72시간은 점선 링과 함께 opacity가 1 → 0.38로 줄어든다", () => {
    expect(NUCLEAR_SUB_FADE_START_HOURS).toBe(48);
    expect(NUCLEAR_SUB_WINDOW_HOURS).toBe(72);
    const start = nuclearSubExposure(isoAgo(48), NOW)!;
    expect(start.phase).toBe("fading");
    expect(start.dashedRing).toBe(true);
    expect(start.opacity).toBe(1);

    const mid = nuclearSubExposure(isoAgo(60), NOW)!;
    expect(mid.phase).toBe("fading");
    expect(mid.dashedRing).toBe(true);
    expect(mid.opacity).toBeCloseTo(0.69, 2);

    const end = nuclearSubExposure(isoAgo(71.9), NOW)!;
    expect(end.phase).toBe("fading");
    expect(end.opacity).toBeLessThanOrEqual(0.39);
    expect(end.opacity).toBeGreaterThanOrEqual(0.38);
    expect(end.remainingLabelKo).toContain("남음");
  });

  it("72시간이 넘으면 expired — opacity 0이고 지구본 표시에서 빠진다(기록에는 남음)", () => {
    const at72 = nuclearSubExposure(isoAgo(72), NOW)!;
    expect(at72.phase).toBe("expired");
    expect(at72.opacity).toBe(0);
    expect(at72.remainingMs).toBe(0);
    expect(at72.remainingLabelKo).toBe("만료");

    const records = [makeRecord({ id: "a", confirmedAt: isoAgo(71.5) }), makeRecord({ id: "b", confirmedAt: isoAgo(72.5) })];
    const visible = visibleNuclearSubRecords(records, NOW);
    expect(visible.map((v) => v.id)).toEqual(["a"]);

    const collected = collectNuclearSubWatch({ docs: [], news: [], seeds: [], now: NOW });
    expect(collected.visible).toHaveLength(0);
  });

  it("남은 시간 문구 — 한국어·영어", () => {
    const e = nuclearSubExposure(isoAgo(60), NOW)!;
    expect(e.remainingLabelKo).toBe("12시간 남음");
    expect(e.remainingLabelEn).toBe("12h remaining");
    const e2 = nuclearSubExposure(isoAgo(71), NOW)!;
    expect(e2.remainingLabelKo).toBe("1시간 남음");
    expect(e2.remainingLabelEn).toBe("1h remaining");
  });
});

describe("공식 확인 문장 판별 — 미·중·러 핵잠만, 좌표 있는 항구·해협만", () => {
  it("미 오하이오급 부산 입항 → US · port-visit · busan", () => {
    const m = detectNuclearSubMention(
      "USS Kentucky (SSBN 737), an Ohio-class ballistic-missile submarine, arrived in Busan, Republic of Korea.",
    )!;
    expect(m.country).toBe("US");
    expect(m.eventKind).toBe("port-visit");
    expect(m.place.id).toBe("busan");
    expect(m.hullName).toBe("USS Kentucky (SSBN 737)");
    expect(m.classKo).toContain("오하이오급");
  });

  it("중 094형 대만해협 부상 통과 → CN · strait-transit · taiwan-strait", () => {
    const m = detectNuclearSubMention(
      "Taiwan's defense ministry confirmed a Chinese Type 094 Jin-class SSBN surfaced and transited the Taiwan Strait.",
    )!;
    expect(m.country).toBe("CN");
    expect(m.eventKind).toBe("strait-transit");
    expect(m.place.id).toBe("taiwan-strait");
    expect(m.classKo).toBe("094형(진급) SSBN");
  });

  it("러 보레이급 소야(라페루즈) 해협 통과 → RU · strait-transit", () => {
    const m = detectNuclearSubMention(
      "JMSDF confirmed a Russian Navy Borei-class SSBN sailing west through the Soya Strait (La Perouse Strait).",
    )!;
    expect(m.country).toBe("RU");
    expect(m.eventKind).toBe("strait-transit");
    expect(m.place.id).toBe("la-perouse-strait");
    expect(m.classKo).toBe("보레이급 SSBN");
  });

  it("좌표(장소 사전)가 없는 문장은 버린다", () => {
    expect(
      detectNuclearSubMention("U.S. Navy Ohio-class SSBN arrives at an undisclosed port for a routine visit."),
    ).toBeNull();
  });

  it("핵추진 잠수함이 아니면(재래식·AIP) 버린다", () => {
    expect(detectNuclearSubMention("A South Korean diesel AIP submarine arrived in Busan for a port visit.")).toBeNull();
  });

  it("3대국(미·중·러)이 아니면 버린다", () => {
    expect(
      detectNuclearSubMention("A Royal Navy Vanguard-class SSBN arrived at Faslane for a port visit."),
    ).toBeNull();
  });

  it("사건(기항·통과·발표)이 없는 해설·논평은 버린다", () => {
    expect(
      detectNuclearSubMention("The U.S. Navy Ohio-class SSBN fleet is a key leg of the nuclear triad in Guam."),
    ).toBeNull();
  });

  it("국가는 함급 우선, 함급이 없으면 국가 이름으로만 판정한다", () => {
    const m = detectNuclearSubMention("A Russian Ka-27 helicopter escorted a Borei-class SSBN through the Tsushima Strait.");
    expect(m?.country).toBe("RU");
    expect(m?.place.id).toBe("tsushima-strait");
    // 두 나라 이름이 섞인 해설은 함급이 없으면 버린다
    expect(
      detectNuclearSubMention("U.S. and Chinese officials discussed an SSBN transit in the Taiwan Strait."),
    ).toBeNull();
  });
});

describe(" 입력 데이터 필터 — URL·시간·공식 출처가 없으면 제외", () => {
  it("공식 문서: 공식 호스트 + 7일 안 + 좌표 + URL이면 통과", () => {
    const rec = matchNuclearSubDoc(makeDoc(), NOW)!;
    expect(rec).not.toBeNull();
    expect(rec.country).toBe("US");
    expect(rec.eventKind).toBe("port-visit");
    expect(rec.placeId).toBe("busan");
    expect(rec.lat).toBeCloseTo(35.104, 3);
    expect(rec.sourceUrl).toContain("usfk.mil");
    expect(rec.basis).toBe("official");
    expect(isOfficialSourceUrl(rec.sourceUrl)).toBe(true);
  });

  it("공식 문서: URL 누락·비공식 URL·잘못된 시각은 버린다", () => {
    expect(matchNuclearSubDoc(makeDoc({ url: "" }), NOW)).toBeNull();
    expect(matchNuclearSubDoc(makeDoc({ url: "https://example-blog.com/2026/12/uss-kentucky-busan" }), NOW)).toBeNull();
    expect(matchNuclearSubDoc(makeDoc({ publishedAt: null }), NOW)).toBeNull();
    expect(matchNuclearSubDoc(makeDoc({ publishedAt: "not-a-date" }), NOW)).toBeNull();
  });

  it("공식 문서: 좌표가 붙는 장소가 문장에 없으면 버린다", () => {
    expect(
      matchNuclearSubDoc(
        makeDoc({
          title: "USS Kentucky visits an allied port",
          summary: "The Ohio-class SSBN arrived for a scheduled port visit in the Indo-Pacific.",
        }),
        NOW,
      ),
    ).toBeNull();
  });

  it("공식 문서: 7일이 지난 항목은 피드 매칭에서 뺀다(보관 시드는 따로)", () => {
    expect(matchNuclearSubDoc(makeDoc({ publishedAt: isoAgo(200) }), NOW)).toBeNull();
  });

  it("뉴스: 확인 매체 + 공식 발표 근거가 있으면 통과(좌표는 장소 사전)", () => {
    const rec = matchNuclearSubNews(makeNews(), NOW)!;
    expect(rec).not.toBeNull();
    expect(rec.country).toBe("CN");
    expect(rec.eventKind).toBe("strait-transit");
    expect(rec.placeId).toBe("taiwan-strait");
    expect(rec.lat).toBeCloseTo(24.0, 3);
    expect(rec.basis).toBe("reported");
  });

  it("뉴스: link 누락·미검증 매체·Tier 3·공식 근거 없는 글은 버린다", () => {
    expect(matchNuclearSubNews(makeNews({ link: "" }), NOW)).toBeNull();
    expect(matchNuclearSubNews(makeNews({ outletVetted: false, source: "Random Blog", publisher: "Random Blog" }), NOW)).toBeNull();
    expect(matchNuclearSubNews(makeNews({ trustTier: 3 }), NOW)).toBeNull();
    expect(
      matchNuclearSubNews(
        makeNews({ summary: "A Type 094 Jin-class SSBN surfaced in the Taiwan Strait, analysts noted." }),
        NOW,
      ),
    ).toBeNull();
  });

  it("뉴스: pubDate가 잘못되면 버린다", () => {
    expect(matchNuclearSubNews(makeNews({ pubDate: "not a date" }), NOW)).toBeNull();
  });
});

describe("핵잠 감시 — 해설·단독 낱말(visit/strait/확인/발표)·번역 본문 오탐 차단 (2026-12-29)", () => {
  it("해설 제목«what officials say about the Taiwan Strait»은 제목에 사건 동사가 없어 제외한다", () => {
    expect(
      matchNuclearSubNews(
        makeNews({
          title: "China's nuclear-powered submarines: what officials say about the Taiwan Strait",
          summary:
            "Taiwan's defense ministry confirmed it is tracking a Type 094 SSBN near the Taiwan Strait.",
        }),
        NOW,
      ),
    ).toBeNull();
  });

  it("bodyKo(번역 본문)만의 핵잠 언급으로는 기록을 만들지 않는다", () => {
    expect(
      matchNuclearSubNews(
        makeNews({
          title: "Weekly defense briefing from Beijing",
          summary: "Official briefing on regional security.",
          bodyKo:
            "중국 해군의 핵추진 잠수함(SSBN)이 부산에 입항해 대만해협을 부상 통과했다고 국방부가 확인했다.",
        }),
        NOW,
      ),
    ).toBeNull();
  });

  it("«strait·visit» 명사만으로는 사건으로 보지 않는다", () => {
    expect(
      detectNuclearSubMention("A Chinese Type 094 SSBN visited the Taiwan Strait on a routine patrol."),
    ).toBeNull();
    expect(
      detectNuclearSubMention("The U.S. Navy SSBN fleet operates in the Pacific Strait."),
    ).toBeNull();
  });

  it("제목에 실제 기항·통과·발표 동사가 있으면 그대로 잡는다", () => {
    expect(detectNuclearSubMention("Chinese Type 094 SSBN transits the Taiwan Strait")?.eventKind).toBe(
      "strait-transit",
    );
    expect(detectNuclearSubMention("A U.S. Navy Ohio-class SSBN arrives in Busan")?.eventKind).toBe("port-visit");
    expect(
      matchNuclearSubNews(
        makeNews({
          title: "Chinese Type 094 SSBN transits the Taiwan Strait",
          summary: "Taiwan's defense ministry confirmed it tracked the boat.",
        }),
        NOW,
      ),
    ).not.toBeNull();
    // «officials say» 같은 막연한 인용은 공식 발표 근거가 아니다
    expect(
      matchNuclearSubNews(
        makeNews({
          title: "Chinese Type 094 SSBN transits the Taiwan Strait",
          summary: "Officials say the boat was tracked near the median line.",
        }),
        NOW,
      ),
    ).toBeNull();
  });
});

describe("검증 시드 · 중복 합치기 · 빈 상태", () => {
  it("검증 시드 3건은 모두 실제 과거 기록(현재 72h 밖)이라 지구본엔 0건, 기록엔 남는다", () => {
    expect(NUCLEAR_SUB_VERIFIED_SEEDS.length).toBeGreaterThanOrEqual(3);
    const countries = new Set(NUCLEAR_SUB_VERIFIED_SEEDS.map((s) => s.country));
    expect(countries).toEqual(new Set(["US", "CN", "RU"]));
    for (const s of NUCLEAR_SUB_VERIFIED_SEEDS) {
      expect(s.sourceUrl.startsWith("https://")).toBe(true);
      expect(Number.isFinite(Date.parse(s.confirmedAt))).toBe(true);
    }
    const result = collectNuclearSubWatch({ docs: [], news: [], now: NOW });
    expect(result.visible).toHaveLength(0);
    expect(result.records).toHaveLength(NUCLEAR_SUB_VERIFIED_SEEDS.length);
    expect(result.expiredCount).toBe(NUCLEAR_SUB_VERIFIED_SEEDS.length);
  });

  it("최근 72h 문서 1건(정상) + 48h 넘은 문서 1건(페이드) + 만료 시드 → visible은 2건", () => {
    const fresh = makeDoc({ id: "fresh", publishedAt: isoAgo(5) });
    const fading = makeDoc({
      id: "fading",
      publishedAt: isoAgo(60),
      title: "USS Michigan arrives in Guam",
      summary: "The U.S. Navy Ohio-class SSGN USS Michigan arrived at Apra Harbor, Guam.",
      url: "https://www.c7f.navy.mil/DesktopModules/ArticleCS/RSS.ashx?example",
    });
    const result = collectNuclearSubWatch({ docs: [fresh, fading], news: [], now: NOW });
    expect(result.visible).toHaveLength(2);
    const phases = result.visible.map((v) => v.exposure.phase).sort();
    expect(phases).toEqual(["fading", "full"]);
    expect(result.visible.some((v) => v.placeId === "guam")).toBe(true);
  });

  it("같은 사건 문서·뉴스 중복은 하나로 합치고 공식 문서를 남긴다", () => {
    const doc = makeDoc({ id: "same-doc", publishedAt: isoAgo(12) });
    const news = makeNews({
      id: "same-news",
      title: "USS Kentucky (SSBN-737) arrives in Busan, South Korea",
      summary: "U.S. Forces Korea announced the Ohio-class SSBN USS Kentucky arrived in Busan.",
      pubDate: new Date(NOW - 11 * HOUR).toUTCString(),
      link: "https://www.navy.mil/Press-Office/News-Stories/Article/example/",
      source: "Navy.mil",
      publisher: "Navy.mil",
    });
    const result = collectNuclearSubWatch({ docs: [doc], news: [news], seeds: [], now: NOW });
    const busan = result.records.filter((r) => r.placeId === "busan" && r.country === "US");
    expect(busan).toHaveLength(1);
    expect(busan[0]!.basis).toBe("official");
  });

  it("빈 상태 문구 — 로딩 전엔 말하지 않고, 0건이면 정직하게 「없음」, 일부 실패면 단정하지 않는다", () => {
    expect(nuclearSubStatusText({ loaded: false, complete: false, visibleCount: 0, archivedCount: 0, lang: "ko" })).toBe("");
    const empty = nuclearSubStatusText({ loaded: true, complete: true, visibleCount: 0, archivedCount: 3, lang: "ko" });
    expect(empty).toContain("최근 72시간 공개 확인된 핵잠 기항/통과 없음");
    expect(empty).toContain("이력 3건 보관");
    const partial = nuclearSubStatusText({ loaded: true, complete: false, visibleCount: 0, archivedCount: 3, lang: "ko" });
    expect(partial).not.toContain("최근 72시간 공개 확인된 핵잠 기항/통과 없음");
    expect(partial).toContain("미확인");
    const hit = nuclearSubStatusText({ loaded: true, complete: true, visibleCount: 2, archivedCount: 5, lang: "ko" });
    expect(hit).toContain("2건");
    expect(hit).toContain("실시간 위치 아님");
    expect(nuclearSubStatusText({ loaded: true, complete: true, visibleCount: 0, archivedCount: 0, lang: "en" })).toContain(
      "No publicly confirmed nuclear submarine port visit or transit in the last 72 hours",
    );
  });
});
