import { describe, expect, it } from "vitest";
import {
  TONE_SHIFT_DEFAULTS,
  TONE_SHIFT_LEXICON,
  detectAgencyToneShifts,
  detectToneShift,
  scoreToneText,
  type ToneDocument,
} from "./officialToneShift";

const ESC_EN =
  "The United States will take decisive action. All options are on the table, and there will be grave consequences.";
const ESC_KO =
  "우리는 단호한 대응을 준비한다. 모든 선택지가 열려 있다. 심각한 결과가 따른다.";
const DEESC_EN =
  "We call for restraint, dialogue and a ceasefire. A diplomatic solution through negotiations remains our priority.";
const DEESC_KO =
  "대화 재개를 촉구하며 자제와 긴장 완화를 요청한다. 외교적 해결이 필요하다.";
const NEUTRAL = "The ministry published its annual report for 2025.";

describe("scoreToneText — 사전 매칭과 어조 점수", () => {
  it("영어 강경 성명은 강경 문구를 원문 그대로 잡고 +점수를 낸다", () => {
    const result = scoreToneText(ESC_EN);
    expect(result.escalationWeighted).toBe(5.5);
    expect(result.deescalationWeighted).toBe(0);
    expect(result.toneScore).toBe(84.6);
    expect(result.escalationHits.map((h) => h.phrase)).toEqual([
      "decisive action",
      "all options",
      "grave consequences",
    ]);
    expect(result.escalationHits.map((h) => h.matchedText)).toEqual([
      "decisive action",
      "All options",
      "grave consequences",
    ]);
    expect(result.deescalationHits).toHaveLength(0);
    for (const hit of result.escalationHits) {
      expect(ESC_EN).toContain(hit.matchedText);
      expect(hit.quote).toContain(hit.matchedText);
      expect(hit.occurrences).toBe(1);
      expect(hit.weighted).toBe(hit.weight);
    }
  });

  it("한국어 강경 성명도 같은 눈금으로 +점수를 낸다", () => {
    const result = scoreToneText(ESC_KO);
    expect(result.escalationWeighted).toBe(5.5);
    expect(result.toneScore).toBe(84.6);
    expect(result.escalationHits.map((h) => h.phrase)).toEqual([
      "단호한 대응",
      "모든 선택지",
      "심각한 결과",
    ]);
    expect(result.escalationHits[0]?.matchedText).toBe("단호한 대응");
  });

  it("영어 완화 성명은 −점수를 낸다", () => {
    const result = scoreToneText(DEESC_EN);
    expect(result.deescalationWeighted).toBe(6.5);
    expect(result.escalationWeighted).toBe(0);
    expect(result.toneScore).toBe(-86.7);
    expect(result.deescalationHits.map((h) => h.phrase)).toEqual([
      "restraint",
      "dialogue",
      "ceasefire",
      "diplomatic solution",
      "negotiations",
    ]);
  });

  it("겹치는 문구는 긴 쪽 하나만 센다 — 「대화 재개」가 「대화」를 덮는다", () => {
    const result = scoreToneText(DEESC_KO);
    const phrases = result.deescalationHits.map((h) => h.phrase);
    expect(phrases).toContain("대화 재개");
    expect(phrases).not.toContain("대화");
    expect(phrases).toEqual(["대화 재개", "자제", "긴장 완화", "외교적 해결"]);
    expect(result.deescalationWeighted).toBe(6);
    expect(result.toneScore).toBe(-85.7);
  });

  it("영어 어미 변화(condemns·retaliated)와 대소문자를 흡수한다", () => {
    const result = scoreToneText("The ministry CONDEMNS the strike and has retaliated.");
    expect(result.escalationHits.map((h) => h.phrase)).toEqual(["condemn", "retaliate"]);
    expect(result.escalationHits[0]?.matchedText).toBe("CONDEMNS");
    expect(result.escalationHits[1]?.matchedText).toBe("retaliated");
  });

  it("같은 문구가 반복돼도 기본 3회까지만 센다", () => {
    const text = Array.from({ length: 5 }, () => "grave consequences").join(". ");
    const result = scoreToneText(text);
    expect(result.escalationHits).toHaveLength(1);
    expect(result.escalationHits[0]?.occurrences).toBe(5);
    expect(result.escalationHits[0]?.weighted).toBe(6);
    expect(result.escalationWeighted).toBe(6);
    expect(result.toneScore).toBe(85.7);

    const capped = scoreToneText(text, { maxOccurrencesPerPhrase: 1 });
    expect(capped.escalationWeighted).toBe(2);
    expect(capped.toneScore).toBe(66.7);
  });

  it("인용은 원문에서 잘라 오고 잘린 쪽에 …를 붙인다", () => {
    const prefix = "Officials briefed reporters for several minutes before the announcement. ";
    const suffix = " The measure takes effect immediately according to the notice.";
    const text = `${prefix}We will consider Decisive Action now.${suffix}`;
    const result = scoreToneText(text);
    const hit = result.escalationHits[0]!;
    expect(hit.phrase).toBe("decisive action");
    expect(hit.matchedText).toBe("Decisive Action");
    expect(hit.quote.startsWith("…")).toBe(true);
    expect(hit.quote.endsWith("…")).toBe(true);
    expect(hit.quote).toContain("Decisive Action");
    expect(hit.index).toBe(text.indexOf("Decisive Action"));
  });

  it("어휘가 없는 성명은 0점이다", () => {
    const result = scoreToneText(NEUTRAL);
    expect(result.toneScore).toBe(0);
    expect(result.escalationHits).toHaveLength(0);
    expect(result.deescalationHits).toHaveLength(0);
    expect(scoreToneText("   ").toneScore).toBe(0);
  });

  it("강경과 완화가 섞이면 방향 비율로 점수가 낮아진다", () => {
    // 강경: decisive action(2) + grave consequences(2) = 4, 완화: dialogue(1) + restraint(1.5) = 2.5
    const result = scoreToneText(
      "We prefer dialogue and restraint, but decisive action and grave consequences remain possible.",
    );
    expect(result.escalationWeighted).toBe(4);
    expect(result.deescalationWeighted).toBe(2.5);
    expect(result.toneScore).toBe(20); // 100 × 1.5 / 7.5
  });

  it("한계 고정 — 부정문은 해석하지 못한다(「대화를 거부」도 완화 어휘로 잡힌다)", () => {
    const en = scoreToneText("We do not seek dialogue.");
    expect(en.deescalationWeighted).toBe(1);
    expect(en.toneScore).toBe(-50);
    const ko = scoreToneText("우리는 대화를 거부한다.");
    expect(ko.deescalationWeighted).toBe(1);
    expect(ko.toneScore).toBe(-50);
  });

  it("사전 항목은 문구·언어·방향·가중치가 모두 유효하다", () => {
    const seen = new Set<string>();
    for (const entry of TONE_SHIFT_LEXICON) {
      expect(entry.phrase.trim()).not.toBe("");
      expect(["en", "ko"]).toContain(entry.lang);
      expect(["escalation", "deescalation"]).toContain(entry.direction);
      expect(entry.weight).toBeGreaterThan(0);
      expect(entry.ko.trim()).not.toBe("");
      const key = `${entry.lang}:${entry.phrase}`;
      expect(seen.has(key)).toBe(false);
      seen.add(key);
    }
    expect(TONE_SHIFT_LEXICON.some((e) => e.lang === "en" && e.direction === "escalation")).toBe(true);
    expect(TONE_SHIFT_LEXICON.some((e) => e.lang === "en" && e.direction === "deescalation")).toBe(true);
    expect(TONE_SHIFT_LEXICON.some((e) => e.lang === "ko" && e.direction === "escalation")).toBe(true);
    expect(TONE_SHIFT_LEXICON.some((e) => e.lang === "ko" && e.direction === "deescalation")).toBe(true);
  });
});

describe("detectToneShift — 같은 기관 과거 성명과 비교", () => {
  const CURRENT_AT = "2026-12-20T12:00:00Z";
  const STATE = "US State Department";

  function doc(id: string, agency: string, publishedAt: string, text: string): ToneDocument {
    return { id, agency, publishedAt, text };
  }

  it("완화 일색이던 기관이 강경 성명을 내면 escalation_shift 와 실제 문구를 낸다", () => {
    const current = doc("doc-cur", STATE, CURRENT_AT, ESC_EN);
    const history = [
      doc("h1", STATE, "2026-12-01T00:00:00Z", DEESC_EN),
      doc("h2", STATE, "2026-11-15T00:00:00Z", DEESC_EN),
      doc("h3", STATE, "2026-10-20T00:00:00Z", DEESC_EN),
      // 기관이 다름
      doc("h4", "Ministry of Defense", "2026-12-10T00:00:00Z", ESC_EN),
      // 창(90일) 밖
      doc("h5", STATE, "2026-09-01T00:00:00Z", DEESC_EN),
      // 지금과 같거나 이후 시각
      doc("h6", STATE, "2026-12-25T00:00:00Z", DEESC_EN),
      doc("h7", STATE, CURRENT_AT, DEESC_EN),
      // 날짜 해석 불가
      doc("h8", STATE, "not-a-date", DEESC_EN),
      // 같은 id
      doc("doc-cur", STATE, "2026-12-10T00:00:00Z", DEESC_EN),
    ];
    const signal = detectToneShift(current, history);
    expect(signal.shift).toBe("escalation_shift");
    expect(signal.document.toneScore).toBe(84.6);
    expect(signal.baseline.meanToneScore).toBe(-86.7);
    expect(signal.baseline.sampleCount).toBe(3);
    expect(signal.baseline.windowDays).toBe(TONE_SHIFT_DEFAULTS.historyWindowDays);
    expect(signal.baseline.from).toBe("2026-10-20T00:00:00.000Z");
    expect(signal.baseline.to).toBe("2026-12-01T00:00:00.000Z");
    expect(signal.baseline.ignoredOtherAgency).toBe(1);
    expect(signal.baseline.ignoredOutOfWindow).toBe(3);
    expect(signal.baseline.ignoredInvalidDate).toBe(1);
    expect(signal.baseline.ignoredDuplicateId).toBe(1);
    expect(signal.deltaScore).toBe(171.3);
    expect(signal.evidenceQuotes).toHaveLength(3);
    expect(signal.evidenceQuotes.join(" ")).toContain("decisive action");
    expect(signal.evidenceQuotes.join(" ")).toContain("All options");
    expect(signal.evidenceQuotes.join(" ")).toContain("grave consequences");
    expect(signal.note).toContain("+171.3");
    expect(signal.thresholds).toEqual({ deltaThreshold: 35, minHistory: 3 });
  });

  it("강경 일색이던 기관이 완화 성명을 내면 deescalation_shift 다", () => {
    const current = doc("doc-cur", STATE, CURRENT_AT, DEESC_KO);
    const history = [
      doc("h1", STATE, "2026-12-01T00:00:00Z", ESC_KO),
      doc("h2", STATE, "2026-11-15T00:00:00Z", ESC_KO),
      doc("h3", STATE, "2026-10-20T00:00:00Z", ESC_KO),
    ];
    const signal = detectToneShift(current, history);
    expect(signal.shift).toBe("deescalation_shift");
    expect(signal.document.toneScore).toBe(-85.7);
    expect(signal.baseline.meanToneScore).toBe(84.6);
    expect(signal.deltaScore).toBe(-170.3);
    expect(signal.evidenceQuotes).toHaveLength(4);
    expect(signal.evidenceQuotes.join(" ")).toContain("대화 재개");
    expect(signal.evidenceQuotes.join(" ")).toContain("긴장 완화");
    expect(signal.note).toContain("완화 전환");
  });

  it("기관 이름의 앞뒤 공백·대소문자·연속 공백을 같은 기관으로 묶는다", () => {
    const current = doc("doc-cur", STATE, CURRENT_AT, ESC_EN);
    const history = [
      doc("h1", "  us   state department ", "2026-12-01T00:00:00Z", DEESC_EN),
      doc("h2", "US STATE DEPARTMENT", "2026-11-15T00:00:00Z", DEESC_EN),
      doc("h3", "Us State Department", "2026-10-20T00:00:00Z", DEESC_EN),
    ];
    const signal = detectToneShift(current, history);
    expect(signal.baseline.sampleCount).toBe(3);
    expect(signal.shift).toBe("escalation_shift");
  });

  it("과거 성명이 최소 표본(3건)에 못 미치면 insufficient_history 로 두고 판정하지 않는다", () => {
    const current = doc("doc-cur", STATE, CURRENT_AT, ESC_EN);
    const history = [
      doc("h1", STATE, "2026-12-01T00:00:00Z", DEESC_EN),
      doc("h2", STATE, "2026-11-15T00:00:00Z", DEESC_EN),
    ];
    const signal = detectToneShift(current, history);
    expect(signal.shift).toBe("insufficient_history");
    expect(signal.baseline.sampleCount).toBe(2);
    expect(signal.baseline.meanToneScore).toBe(-86.7);
    expect(signal.deltaScore).toBe(171.3);
    expect(signal.evidenceQuotes).toEqual([]);
    expect(signal.note).toContain("2건");
    expect(signal.note).toContain("3건");
  });

  it("과거가 하나도 없으면 평균·차이를 null 로 둔다", () => {
    const signal = detectToneShift(doc("doc-cur", STATE, CURRENT_AT, ESC_EN), []);
    expect(signal.shift).toBe("insufficient_history");
    expect(signal.baseline.sampleCount).toBe(0);
    expect(signal.baseline.meanToneScore).toBeNull();
    expect(signal.baseline.from).toBeNull();
    expect(signal.deltaScore).toBeNull();
    expect(signal.document.escalationHits).toHaveLength(3);
  });

  it("톤이 같은 성명이 이어지면 steady 며 evidenceQuotes 를 비운다", () => {
    const current = doc("doc-cur", STATE, CURRENT_AT, ESC_EN);
    const history = [
      doc("h1", STATE, "2026-12-01T00:00:00Z", ESC_EN),
      doc("h2", STATE, "2026-11-15T00:00:00Z", ESC_EN),
      doc("h3", STATE, "2026-10-20T00:00:00Z", ESC_EN),
    ];
    const signal = detectToneShift(current, history);
    expect(signal.shift).toBe("steady");
    expect(signal.deltaScore).toBe(0);
    expect(signal.evidenceQuotes).toEqual([]);
    expect(signal.note).toContain("기준(±35점) 안");
    // 현재 성명의 매칭 문구는 document 안에 그대로 남는다
    expect(signal.document.escalationHits).toHaveLength(3);
  });

  it("급변 기준과 창 길이 옵션을 바꾸면 판정이 따라 바뀐다", () => {
    const current = doc("doc-cur", STATE, CURRENT_AT, ESC_EN);
    const history = [
      doc("h1", STATE, "2026-12-01T00:00:00Z", DEESC_EN),
      doc("h2", STATE, "2026-11-15T00:00:00Z", DEESC_EN),
      doc("h3", STATE, "2026-10-20T00:00:00Z", DEESC_EN),
    ];
    expect(detectToneShift(current, history, { deltaThreshold: 200 }).shift).toBe("steady");
    expect(detectToneShift(current, history, { minHistory: 2 }).shift).toBe("escalation_shift");

    // 30일 창이면 12-01 한 건만 남아 표본이 모자라다
    const narrow = detectToneShift(current, history, { historyWindowDays: 30 });
    expect(narrow.baseline.sampleCount).toBe(1);
    expect(narrow.baseline.ignoredOutOfWindow).toBe(2);
    expect(narrow.shift).toBe("insufficient_history");

    // maxHistory 로 최신 것부터 자른다
    const limited = detectToneShift(current, history, { maxHistory: 2 });
    expect(limited.baseline.sampleCount).toBe(2);
    expect(limited.baseline.ignoredOverMaxHistory).toBe(1);
    expect(limited.baseline.to).toBe("2026-12-01T00:00:00.000Z");
  });

  it("현재 성명 날짜가 틀리면 던지지 않고 insufficient_history 로 남는다", () => {
    const current = doc("doc-cur", STATE, "not-a-date", ESC_EN);
    const signal = detectToneShift(current, [
      doc("h1", STATE, "2026-12-01T00:00:00Z", DEESC_EN),
      doc("h2", STATE, "2026-11-15T00:00:00Z", DEESC_EN),
      doc("h3", STATE, "2026-10-20T00:00:00Z", DEESC_EN),
    ]);
    expect(signal.shift).toBe("insufficient_history");
    expect(signal.document.publishedAtValid).toBe(false);
    expect(signal.baseline.meanToneScore).toBeNull();
    expect(signal.deltaScore).toBeNull();
  });

  it("기관 이름이 비면 비교하지 않는다", () => {
    const signal = detectToneShift(doc("doc-cur", "   ", CURRENT_AT, ESC_EN), [
      doc("h1", "   ", "2026-12-01T00:00:00Z", DEESC_EN),
    ]);
    expect(signal.shift).toBe("insufficient_history");
    expect(signal.baseline.sampleCount).toBe(0);
    expect(signal.baseline.ignoredOtherAgency).toBe(1);
  });

  it("완화 어휘만 사라져도 escalation_shift 가 되고 evidenceQuotes 는 비어 있을 수 있다", () => {
    const current = doc("doc-cur", STATE, CURRENT_AT, NEUTRAL);
    const history = [
      doc("h1", STATE, "2026-12-01T00:00:00Z", DEESC_EN),
      doc("h2", STATE, "2026-11-15T00:00:00Z", DEESC_EN),
      doc("h3", STATE, "2026-10-20T00:00:00Z", DEESC_EN),
    ];
    const signal = detectToneShift(current, history);
    expect(signal.shift).toBe("escalation_shift");
    expect(signal.document.toneScore).toBe(0);
    expect(signal.deltaScore).toBe(86.7);
    expect(signal.document.escalationHits).toHaveLength(0);
    expect(signal.evidenceQuotes).toEqual([]);
  });
});

describe("detectAgencyToneShifts — 기관별 최신 성명 한꺼번에 비교", () => {
  it("기관마다 최신 성명을 골라 비교하고 급변 신호를 |delta| 순으로 앞에 둔다", () => {
    const STATE = "Ministry of Foreign Affairs";
    const DEFENSE = "Ministry of Defense";
    const OTHER = "Ministry of Trade";
    const documents: ToneDocument[] = [
      // 순서를 섞어 둔다
      { id: "d2", agency: DEFENSE, publishedAt: "2026-12-05T00:00:00Z", text: ESC_EN },
      { id: "s4", agency: STATE, publishedAt: "2026-12-20T00:00:00Z", text: ESC_EN },
      { id: "s1", agency: STATE, publishedAt: "2026-11-01T00:00:00Z", text: DEESC_EN },
      { id: "d3", agency: DEFENSE, publishedAt: "2026-12-15T00:00:00Z", text: ESC_EN },
      { id: "d0", agency: DEFENSE, publishedAt: "2026-10-25T00:00:00Z", text: ESC_EN },
      { id: "s3", agency: STATE, publishedAt: "2026-12-01T00:00:00Z", text: DEESC_EN },
      { id: "d1", agency: DEFENSE, publishedAt: "2026-11-20T00:00:00Z", text: ESC_EN },
      { id: "s2", agency: STATE, publishedAt: "2026-11-15T00:00:00Z", text: DEESC_EN },
      { id: "t1", agency: OTHER, publishedAt: "2026-12-10T00:00:00Z", text: NEUTRAL },
      { id: "sX", agency: "  ", publishedAt: "2026-12-10T00:00:00Z", text: NEUTRAL },
    ];
    const signals = detectAgencyToneShifts(documents);
    expect(signals).toHaveLength(3);
    expect(signals.map((s) => [s.agency, s.shift])).toEqual([
      [STATE, "escalation_shift"],
      [DEFENSE, "steady"],
      [OTHER, "insufficient_history"],
    ]);
    expect(signals[0]?.document.id).toBe("s4");
    expect(signals[0]?.baseline.sampleCount).toBe(3);
    expect(signals[1]?.document.id).toBe("d3");
    expect(signals[1]?.deltaScore).toBe(0);
    expect(signals[2]?.baseline.sampleCount).toBe(0);

    // 옵션을 그대로 넘긴다
    const strict = detectAgencyToneShifts(documents, { deltaThreshold: 500 });
    expect(strict.every((s) => s.shift !== "escalation_shift")).toBe(true);
  });

  it("날짜가 모두 틀린 기관은 첫 문서로 insufficient_history 를 낸다", () => {
    const signals = detectAgencyToneShifts([
      { id: "a", agency: "Agency X", publishedAt: "bad", text: ESC_EN },
      { id: "b", agency: "Agency X", publishedAt: "also-bad", text: DEESC_EN },
    ]);
    expect(signals).toHaveLength(1);
    expect(signals[0]?.shift).toBe("insufficient_history");
    expect(signals[0]?.document.publishedAtValid).toBe(false);
  });

  it("빈 목록은 빈 결과다", () => {
    expect(detectAgencyToneShifts([])).toEqual([]);
  });
});
