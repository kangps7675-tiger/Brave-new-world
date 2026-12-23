import { readFileSync } from "node:fs";
import { describe, expect, it, beforeEach } from "vitest";
import { US_CARRIERS_SEED } from "@/data/usCarriers";
import { FOREIGN_CARRIERS_SEED } from "@/data/foreignCarriers";
import {
  CARRIER_CLASS_OSINT,
  CARRIER_OSINT_BY_ID,
} from "@/data/carrierOsint";
import {
  buildCarrierRangeOverlay,
  carrierAirWingBaseline,
  carrierAsOf,
  carrierClassLabel,
  carrierClassOsint,
  carrierEscort,
  carrierHistory,
  carrierMatchTokens,
  carrierRangeFeatureCollection,
  carrierRangeInfo,
  carrierSpecRows,
  carrierTimeline,
  filterByCarrierTokens,
  pickCarrierMarkets,
  textMentionsCarrier,
} from "@/lib/carrierOsint";
import {
  closeCarrierDossier,
  getCarrierDossierState,
  openCarrierDossier,
  subscribeCarrierDossier,
  __resetCarrierDossierForTests,
} from "@/lib/carrierDossierStore";
import {
  clearCarrierRangeOverlay,
  getCarrierRangeOverlay,
  toggleCarrierRangeOverlay,
  __resetCarrierRangeOverlayForTests,
} from "@/lib/carrierRangeStore";

const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");

const ALL_CARRIERS = [...US_CARRIERS_SEED, ...FOREIGN_CARRIERS_SEED];

describe("함선 심층 OSINT 데이터 — 모든 함선이 표에 있고 공개 제원·출처가 있다", () => {
  it("미 항모 11척 + 외국 항모·키로프급 12척 전원이 OSINT 표에 있다", () => {
    expect(US_CARRIERS_SEED).toHaveLength(11);
    expect(FOREIGN_CARRIERS_SEED).toHaveLength(12);
    for (const carrier of ALL_CARRIERS) {
      expect(CARRIER_OSINT_BY_ID[carrier.id], carrier.id).toBeDefined();
      expect(carrierClassOsint(carrier), carrier.id).not.toBeNull();
    }
  });

  it("모든 함급의 제원 출처·함재기 출처 URL은 http(s)다", () => {
    for (const [key, cls] of Object.entries(CARRIER_CLASS_OSINT)) {
      expect(cls.specSource.url, `${key} specSource`).toMatch(/^https?:\/\//);
      expect(cls.airWingSource.url, `${key} airWingSource`).toMatch(/^https?:\/\//);
      if (cls.escort && cls.escortSource) {
        expect(cls.escortSource.url, `${key} escortSource`).toMatch(/^https?:\/\//);
      }
    }
  });

  it("작전반경/사거리: 모든 함선에 공개 제원 기반 반경이 있고 단위(km·nm)를 숨기지 않는다", () => {
    for (const carrier of ALL_CARRIERS) {
      const range = carrierRangeInfo(carrier);
      expect(range, carrier.id).not.toBeNull();
      expect(range!.km).toBeGreaterThan(0);
      expect(range!.display).toMatch(/km/);
      expect(range!.source.url).toMatch(/^https?:\/\//);
      expect(range!.basis.ko.length).toBeGreaterThan(4);
      expect(range!.note.ko).toContain("실시간 위협 여부 아님");
    }
    // 수치 근거 — F/A-18E/F 722 km, J-15 1,270 km, P-700 625 km, F-35B 833 km, Rafale M 1,300 km, MiG-29K 850 km
    expect(carrierRangeInfo(US_CARRIERS_SEED[0])!.km).toBe(722);
    expect(carrierRangeInfo(FOREIGN_CARRIERS_SEED.find((c) => c.id === "cn-cv-16")!)!.km).toBe(1270);
    expect(carrierRangeInfo(FOREIGN_CARRIERS_SEED.find((c) => c.id === "ru-080")!)!.km).toBe(625);
    expect(carrierRangeInfo(FOREIGN_CARRIERS_SEED.find((c) => c.id === "ru-099")!)!.km).toBe(625);
    expect(carrierRangeInfo(FOREIGN_CARRIERS_SEED.find((c) => c.id === "gb-r08")!)!.km).toBe(833);
    expect(carrierRangeInfo(FOREIGN_CARRIERS_SEED.find((c) => c.id === "fr-r91")!)!.km).toBe(1300);
    expect(carrierRangeInfo(FOREIGN_CARRIERS_SEED.find((c) => c.id === "in-r11")!)!.km).toBe(850);
    expect(carrierRangeInfo(FOREIGN_CARRIERS_SEED.find((c) => c.id === "jp-ddh-183")!)!.km).toBe(833);
  });

  it("미국 항모 두 함급의 이름과 차이점(classNote)이 구분된다", () => {
    const nimitz = US_CARRIERS_SEED.find((c) => c.id === "cvn-68")!;
    const ford = US_CARRIERS_SEED.find((c) => c.id === "cvn-78")!;
    expect(carrierClassLabel(nimitz, "en")).toContain("Nimitz-class");
    expect(carrierClassLabel(ford, "en")).toContain("Gerald R. Ford-class");
    expect(carrierClassOsint(ford)!.classNote!.ko).toContain("함미");
    expect(carrierClassOsint(ford)!.classNote!.ko).toContain("EMALS");
    expect(carrierClassOsint(ford)!.classNote!.en).toContain("EMALS");
    expect(carrierClassOsint(nimitz)!.classNote!.ko).toContain("증기식");
  });

  it("제원 표는 값이 없는 항목을 숨기지 않고 '미확인'으로 남긴다", () => {
    const shandong = FOREIGN_CARRIERS_SEED.find((c) => c.id === "cn-cv-17")!;
    const rows = carrierSpecRows(shandong, "ko");
    expect(rows.find((r) => r.key === "displacement")!.value).toContain("66,000~70,000");
    expect(rows.find((r) => r.key === "complement")!.value).toBe("미확인");
    expect(rows.find((r) => r.key === "speed")!.value).toContain("31 kn");
  });

  it("표에 없는 함선은 지어내지 않고 null/미확인으로 비운다", () => {
    const unknown = { ...US_CARRIERS_SEED[0], id: "cvn-99", notes: "" };
    expect(carrierClassOsint(unknown)).toBeNull();
    expect(carrierTimeline(unknown)).toEqual([]);
    expect(carrierHistory(unknown)).toEqual([]);
  });

  it("타임라인·위기 이력 — 검증된 기록이 있으면 날짜와 출처가 붙고, 없으면 빈 배열이다", () => {
    const liaoning = FOREIGN_CARRIERS_SEED.find((c) => c.id === "cn-cv-16")!;
    const timeline = carrierTimeline(liaoning);
    expect(timeline.length).toBeGreaterThanOrEqual(2);
    expect(timeline[0].date).toBe("2026-10-14");
    expect(timeline[0].sourceUrl).toMatch(/^https?:\/\//);
    const history = carrierHistory(liaoning);
    expect(history.length).toBeGreaterThanOrEqual(2);
    expect(history.every((h) => /^https?:\/\//.test(h.sourceUrl ?? ""))).toBe(true);

    const nakhimov = FOREIGN_CARRIERS_SEED.find((c) => c.id === "ru-080")!;
    expect(carrierHistory(nakhimov)).toEqual([]); // 화면은 "확인된 이력 미기재"

    // 미국 항모는 시드 메모 한 줄로 타임라인을 채운다(날짜 없으면 지어내지 않는다)
    const cvn = US_CARRIERS_SEED.find((c) => c.id === "cvn-69")!;
    const usTimeline = carrierTimeline(cvn);
    expect(usTimeline).toHaveLength(1);
    expect(usTimeline[0].text.ko).toBe(cvn.notes);
    expect(usTimeline[0].date).toBe(carrierAsOf(cvn) ?? undefined);
  });

  it("동행 호위전단: 공개 편제가 없으면 null(화면은 미확인으로 적는다)", () => {
    const nakhimov = FOREIGN_CARRIERS_SEED.find((c) => c.id === "ru-080")!;
    expect(carrierEscort(nakhimov, "ko")).toBeNull();
    const qe = FOREIGN_CARRIERS_SEED.find((c) => c.id === "gb-r08")!;
    expect(carrierEscort(qe, "ko")!.text).toContain("Type 45");
    const airWing = carrierAirWingBaseline(qe, "ko")!;
    expect(airWing.seed).toBe(qe.airwing);
    expect(airWing.url).toMatch(/^https?:\/\//);
  });
});

describe("작전반경 오버레이 — 64각 GeoJSON polygon과 단일 활성 토글", () => {
  beforeEach(() => {
    __resetCarrierRangeOverlayForTests();
  });

  it("rangeShape 재사용: fill 폴리곤과 경계 LineString을 만들고 점 수는 64+1(닫힘)", () => {
    const carrier = FOREIGN_CARRIERS_SEED.find((c) => c.id === "cn-cv-16")!;
    const overlay = buildCarrierRangeOverlay(carrier)!;
    expect(overlay.radiusKm).toBe(1270);
    expect(overlay.nameKo).toBe("랴오닝함");
    expect(overlay.lat).toBe(carrier.lat);
    const fc = carrierRangeFeatureCollection(overlay);
    expect(fc.type).toBe("FeatureCollection");
    const fill = fc.features.find((f) => f.properties.part === "fill")!;
    const line = fc.features.find((f) => f.properties.part === "line")!;
    expect(fill.geometry.type).toBe("Polygon");
    const ring = (fill.geometry as { coordinates: [number, number][][] }).coordinates[0];
    expect(ring.length).toBe(65);
    expect(ring[0]).toEqual(ring[ring.length - 1]);
    expect(line.geometry.type).toBe("LineString");
    // 중심에서 대략 1,270 km 떨어진 점 (위도 1도 ≈ 111.32 km)
    const dLat = Math.abs(ring[0][1] - carrier.lat);
    expect(dLat * 111.32).toBeGreaterThan(1200);
    expect(dLat * 111.32).toBeLessThan(1340);
  });

  it("토글: 같은 함선이면 끄고, 다른 함선이면 바꾼다(단일 활성)", () => {
    const liaoning = FOREIGN_CARRIERS_SEED.find((c) => c.id === "cn-cv-16")!;
    const fujian = FOREIGN_CARRIERS_SEED.find((c) => c.id === "cn-cv-18")!;
    const a = buildCarrierRangeOverlay(liaoning)!;
    const b = buildCarrierRangeOverlay(fujian)!;
    expect(getCarrierRangeOverlay()).toBeNull();
    toggleCarrierRangeOverlay(a);
    expect(getCarrierRangeOverlay()?.carrierId).toBe("cn-cv-16");
    toggleCarrierRangeOverlay(b);
    expect(getCarrierRangeOverlay()?.carrierId).toBe("cn-cv-18");
    toggleCarrierRangeOverlay(b);
    expect(getCarrierRangeOverlay()).toBeNull();
    toggleCarrierRangeOverlay(a);
    clearCarrierRangeOverlay();
    expect(getCarrierRangeOverlay()).toBeNull();
  });
});

describe("키워드 매칭 — 예측시장·문서·뉴스", () => {
  it("함명·함번·전체 별칭 토큰이 만들어진다 — 성씨 단독 별칭은 쓰지 않는다", () => {
    const liaoning = FOREIGN_CARRIERS_SEED.find((c) => c.id === "cn-cv-16")!;
    const tokens = carrierMatchTokens(liaoning);
    expect(tokens).toContain("liaoning");
    expect(tokens).toContain("cv-16");
    expect(tokens).toContain("랴오닝");
    const cvn = US_CARRIERS_SEED.find((c) => c.id === "cvn-70")!;
    const usTokens = carrierMatchTokens(cvn);
    expect(usTokens).toContain("uss carl vinson");
    expect(usTokens).toContain("carl vinson");
    expect(usTokens).not.toContain("vinson");
    expect(usTokens).toContain("cvn-70");
  });

  it("일반 지명·성씨 별칭 substring으로 다른 문서를 함선 문서로 붙이지 않는다", () => {
    const washington = US_CARRIERS_SEED.find((c) => c.id === "cvn-73")!;
    const ford = US_CARRIERS_SEED.find((c) => c.id === "cvn-78")!;
    expect(carrierMatchTokens(washington)).not.toContain("washington");
    expect(carrierMatchTokens(ford)).not.toContain("ford");

    expect(
      textMentionsCarrier("Washington announces new sanctions on Iran's oil ministry", carrierMatchTokens(washington)),
    ).toBe(false);
    expect(textMentionsCarrier("Ford Motor recalls 200,000 vehicles", carrierMatchTokens(ford))).toBe(false);
    expect(textMentionsCarrier("Ford-class carrier specifications", carrierMatchTokens(ford))).toBe(false);
    expect(textMentionsCarrier("washingtonville is not a ship", carrierMatchTokens(washington))).toBe(false);

    // 실제 함명·함번·전체 별칭은 단어 경계로 찾는다
    expect(textMentionsCarrier("USS George Washington departs Yokosuka", carrierMatchTokens(washington))).toBe(true);
    expect(textMentionsCarrier("CVN-73 arrived in the Philippine Sea", carrierMatchTokens(washington))).toBe(true);
    expect(textMentionsCarrier("George Washington Carrier Strike Group operates in the Pacific", carrierMatchTokens(washington))).toBe(true);
    expect(textMentionsCarrier("USS Gerald R. Ford begins deployment", carrierMatchTokens(ford))).toBe(true);

    const docs = [
      { id: "wrong", title: "Washington announces new sanctions on Iran's oil ministry" },
      { id: "right", title: "USS George Washington arrives in Sasebo" },
    ];
    expect(filterByCarrierTokens(docs, (d) => d.title, washington, 5).map((d) => d.id)).toEqual(["right"]);
  });

  it("뉴스·문서 목록에서 함명이 나온 항목만 고른다", () => {
    const liaoning = FOREIGN_CARRIERS_SEED.find((c) => c.id === "cn-cv-16")!;
    const items = [
      { title: "PLA Navy's Liaoning carrier returns to Qingdao", id: "a" },
      { title: "Unrelated grain prices rise", id: "b" },
      { title: "PLANS Liaoning transits Miyako Strait", id: "c" },
    ];
    const matched = filterByCarrierTokens(items, (i) => i.title, liaoning, 5);
    expect(matched.map((m) => m.id)).toEqual(["a", "c"]);
    expect(filterByCarrierTokens(items, (i) => i.title, liaoning, 1)).toHaveLength(1);
  });

  it("예측시장: 질문·제목에 함명이 직접 나오면 최우선으로 고른다", () => {
    const fujian = FOREIGN_CARRIERS_SEED.find((c) => c.id === "cn-cv-18")!;
    const markets = [
      { id: "m1", question: "Will a Fujian carrier group cross the Taiwan Strait in 2027?", eventTitle: "Taiwan", tags: "china taiwan", keywordIds: ["china", "taiwan"] },
      { id: "m2", question: "Bitcoin above 200k?", eventTitle: "Crypto", tags: "crypto", keywordIds: ["bitcoin"] },
      { id: "m3", question: "China naval exercise in 2027?", eventTitle: "China", tags: "china", keywordIds: ["china"] },
    ];
    const picked = pickCarrierMarkets(fujian, markets, 3);
    expect(picked.map((m) => m.id)).toEqual(["m1"]);
  });

  it("직접 매칭이 없으면 빈 목록 — 화면은 '연관 항목 없음'을 적는다", () => {
    const izumo = FOREIGN_CARRIERS_SEED.find((c) => c.id === "jp-ddh-183")!;
    const markets = [{ id: "m2", question: "Bitcoin above 200k?", eventTitle: "Crypto", tags: "crypto", keywordIds: ["bitcoin"] }];
    expect(pickCarrierMarkets(izumo, markets, 3)).toEqual([]);
    expect(textMentionsCarrier("IZUMO returned to Yokosuka", carrierMatchTokens(izumo))).toBe(true);
    expect(textMentionsCarrier("grain prices rise", carrierMatchTokens(izumo))).toBe(false);
  });
});

describe("보고서 창 상태 저장소", () => {
  beforeEach(() => __resetCarrierDossierForTests());

  it("열고 닫으면 구독자에게 알리고 상태가 바뀐다", () => {
    const carrier = FOREIGN_CARRIERS_SEED[0];
    let calls = 0;
    const off = subscribeCarrierDossier(() => {
      calls += 1;
    });
    openCarrierDossier(carrier, 123);
    expect(getCarrierDossierState()?.carrier.id).toBe(carrier.id);
    expect(getCarrierDossierState()?.at).toBe(123);
    closeCarrierDossier();
    expect(getCarrierDossierState()).toBeNull();
    expect(calls).toBe(2);
    off();
  });
});

describe("화면 연결 — 필수 문구·CTA·지도 레이어", () => {
  const modal = read("../components/globe/CarrierOsintModal.tsx");
  const hover = read("../components/globe/CarrierHoverCard.tsx");
  const layer = read("../components/globe/HoverCardLayer.tsx");
  const panel = read("../components/globe/AnalysisPanel.tsx");
  const markers = read("./usCarrierMarkers.ts");
  const map = read("../components/MapGlobeView.tsx");

  it("보고서 모달이 필수 라벨과 빈칸 문구를 그대로 쓴다", () => {
    for (const text of [
      "공개 제원 기반 추정 반경 · 실시간 위협 여부 아님",
      "공식 기준 편제 · 실시간 동행 미확인",
      "확인된 타임라인 미기재",
      "확인된 이력 미기재",
      "연관 항목 없음",
      "미확인",
      "출처 원문",
      "작전반경 / 사거리 보기",
      "data-carrier-range-toggle",
      "useDialog",
      "aria-modal=\"true\"",
    ]) {
      expect(modal, text).toContain(text);
    }
  });

  it("CTA [심층 OSINT 보고서 ↗]가 호버 카드·AnalysisPanel·마커에 모두 있다", () => {
    expect(hover).toContain("data-carrier-osint-cta=\"hover-card\"");
    expect(hover).toContain("onOpenDossier");
    expect(panel).toContain("data-carrier-osint-cta=\"analysis-panel\"");
    expect(panel).toContain("심층 OSINT 보고서 ↗");
    expect(markers).toContain("carrier-osint-cta");
    expect(markers).toContain("onOpenDossier");
    expect(layer).toContain("openCarrierDossier");
    expect(layer).toContain("data-carrier-hover-card");
    // 호버 카드는 커서를 따라가지 않고 뜬 자리에 고정 — 카드 안 CTA를 누를 수 있다
    expect(layer).toContain("carrierAnchorRef");
  });

  it("지도는 작전반경 GeoJSON 소스·레이어와 범례 칩을 쓴다", () => {
    expect(map).toContain("carrier-range-source");
    expect(map).toContain("carrier-range-fill");
    expect(map).toContain("carrier-range-line");
    expect(map).toContain("carrierRangeFeatureCollection");
    const chip = read("../components/globe/CarrierRangeChip.tsx");
    expect(chip).toContain("공개 제원 기반 추정 반경 · 실시간 위협 여부 아님");
    expect(chip).toContain("data-carrier-range-off");
  });

  it("모달은 LLM·유료 호출 없이 기존 캐시 훅만 쓴다(LLM 크레딧 0원)", () => {
    expect(modal).not.toMatch(/anthropic|openai|gemini/i);
    expect(modal).toContain("usePolledOfficialDocs");
    expect(modal).toContain("useCarrierMarkets");
    expect(modal).toContain("useCarrierNews");
  });
});
