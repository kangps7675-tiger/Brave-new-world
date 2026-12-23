import { describe, expect, it } from "vitest";
import {
  isUkraineCase,
  parseUkraineEventSummary,
  periodFromFile,
  ukraineEventImageKey,
  ukraineEventImagePath,
  ukraineEventText,
} from "./summary";
import { SUMMARY_FIXTURE } from "./fixture";

describe("우크라이나 사건 요약 읽기", () => {
  it("올바른 요약은 그대로 읽는다", () => {
    const parsed = parseUkraineEventSummary(SUMMARY_FIXTURE);
    expect(parsed?.dataThrough).toBe("2026-12-11");
    expect(parsed?.periods.week.topRegions).toHaveLength(5);
    expect(parsed?.periods.day.prev?.total).toBe(119);
  });

  it("출처가 VIINA가 아니거나 값이 빠졌거나 날짜 모양이 다르면 읽지 않는다", () => {
    expect(parseUkraineEventSummary(null)).toBeNull();
    expect(parseUkraineEventSummary({ ...SUMMARY_FIXTURE, source: "other" })).toBeNull();
    expect(parseUkraineEventSummary({ ...SUMMARY_FIXTURE, dataThrough: "20261211" })).toBeNull();
    const broken = JSON.parse(JSON.stringify(SUMMARY_FIXTURE));
    delete broken.periods.week;
    expect(parseUkraineEventSummary(broken)).toBeNull();
    const negative = JSON.parse(JSON.stringify(SUMMARY_FIXTURE));
    negative.periods.day.total = -1;
    expect(parseUkraineEventSummary(negative)).toBeNull();
  });
});

describe("지도 주소와 파일 이름", () => {
  it("기간은 all·week·day 세 개뿐이고 나머지 이름은 막는다", () => {
    expect(periodFromFile("week.png")).toBe("week");
    expect(periodFromFile("summary.json")).toBeNull();
    expect(periodFromFile("../week.png")).toBeNull();
    expect(periodFromFile("week.png/../../x")).toBeNull();
    expect(ukraineEventImageKey("day")).toBe("viina/ukraine-events/day.png");
    expect(ukraineEventImagePath("all")).toBe("/api/ukraine-event-maps/all.png");
  });
});

describe("보고서에 붙는 지도 문단", () => {
  const summary = parseUkraineEventSummary(SUMMARY_FIXTURE)!;

  it("한국어 문단은 요약 값을 그대로 쓰고 직전 구간과 비교한다", () => {
    const t = ukraineEventText(summary, "ko");
    const all = t.paragraphs.join(" ");
    expect(all).toContain("12월 11일에 우크라이나에서 사건 48건이 보도됐고");
    expect(all).toContain("하루 전 119건보다 60% 적습니다");
    expect(all).toContain("최근 7일(12월 5일부터 12월 11일까지)은 사건 652건으로 직전 7일 925건보다 30% 적습니다");
    expect(all).toContain("키이우시 133건(직전 7일 260건)");
    expect(all).toContain("자포리자주 97건(직전 7일 82건)");
    expect(all).toContain("사건 433,722건, 기사 611,474건");
    expect(t.credit).toContain("VIINA");
  });

  it("사상 언급은 사건 수일 뿐 사상자 수가 아니라고 밝히고, 교전 강도와 같지 않다고 적는다", () => {
    const t = ukraineEventText(summary, "ko");
    const all = t.paragraphs.join(" ");
    expect(all).toContain("사상자 수는 아닙니다");
    expect(all).toContain("실제 교전의 강도나 피해 규모와 같지 않습니다");
    expect(all).toContain("마지막 날은 기사가 더 들어오면 건수가 늘 수 있습니다");
  });

  it("영어 판에는 한글이 남지 않는다", () => {
    const t = ukraineEventText(summary, "en");
    const all = [t.heading, t.lead, ...t.paragraphs, t.credit, ...Object.values(t.alt), ...Object.values(t.captions)].join(" ");
    expect(all).not.toMatch(/[가-힣]/);
    expect(all).toContain("Kiev City 133");
  });

  it("직전 값이 0이면 비율을 만들지 않는다", () => {
    const zero = JSON.parse(JSON.stringify(SUMMARY_FIXTURE));
    zero.periods.day.prev.total = 0;
    const t = ukraineEventText(parseUkraineEventSummary(zero)!, "ko");
    expect(t.paragraphs[0]).toContain("하루 전에는 0건이었습니다");
    expect(t.paragraphs[0]).not.toContain("Infinity");
  });

  it("모르는 주 이름은 원문 그대로 둔다", () => {
    const odd = JSON.parse(JSON.stringify(SUMMARY_FIXTURE));
    odd.periods.week.topRegions[0].name = "Somewhere";
    const t = ukraineEventText(parseUkraineEventSummary(odd)!, "ko");
    expect(t.paragraphs[1]).toContain("Somewhere 133건");
  });
});

describe("우크라이나 사안 판별", () => {
  it("좌표가 상자 안이고 제목이나 장소에 이름이 보일 때만 우크라이나 사안이다", () => {
    expect(isUkraineCase({ lat: 50.45, lng: 30.52, text: "키이우 공습 경보" })).toBe(true);
    expect(isUkraineCase({ lat: 47.8, lng: 35.1, text: "Zaporizhzhia drone attack" })).toBe(true);
    // 상자 안이지만 이름이 없다
    expect(isUkraineCase({ lat: 50.4, lng: 24, text: "Poland border incident" })).toBe(false);
    // 이름은 있지만 좌표가 밖이다
    expect(isUkraineCase({ lat: 55.7, lng: 37.6, text: "Ukraine drones reach Moscow" })).toBe(false);
    expect(isUkraineCase({ lat: null, lng: null, text: "우크라이나" })).toBe(false);
  });
});
