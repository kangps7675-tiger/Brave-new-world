import { describe, expect, it } from "vitest";
import {
  STATE_MEDIA_OUTLETS,
  detectStateMediaToneSync,
  matchStateMediaOutlet,
  stateMediaToneSyncStatusLabel,
  toneDirectionLabel,
  type StateMediaToneDocument,
} from "./stateMediaToneSync";

/**
 * 국영통신사 동시 논조 변화 — 순수 규칙.
 *  - 같은 시간 창(기본 24h)에 서로 다른 국영 창구 2곳 이상이 같은 방향으로 급변해야
 *    synchronized_shift. 1곳만이면 single_outlet.
 *  - 강경·완화가 갈리면 mixed_shift, 급변 없음은 no_shift, 과거 표본 부족·자료 없음은 insufficient_data.
 *  - 매칭된 실제 문구와 기관명·발행 시각을 원문 그대로 돌려준다.
 */

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const NOW = Date.parse("2026-12-26T12:00:00Z");
const iso = (ms: number) => new Date(ms).toISOString();

const ESC_EN =
  "The United States will take decisive action. All options are on the table, and there will be grave consequences.";
const DEESC_EN =
  "We call for restraint, dialogue and a ceasefire. A diplomatic solution through negotiations remains our priority.";
const NEUTRAL = "The ministry published its annual report for 2025.";

function doc(agency: string, ms: number, text: string, id?: string): StateMediaToneDocument {
  return { id, agency, publishedAt: iso(ms), text };
}

/** 과거 성명 3건(5·10·15일 전) + 최신 성명 1건 */
function withHistory(
  agency: string,
  latestMs: number,
  latestText: string,
  historyText: string,
  count = 3,
): StateMediaToneDocument[] {
  const history = Array.from({ length: count }, (_, i) =>
    doc(agency, latestMs - (5 + i * 5) * DAY, historyText, `${agency}-h${i}`),
  );
  return [...history, doc(agency, latestMs, latestText, `${agency}-latest`)];
}

describe("국영 창구 정의와 이름 매칭", () => {
  it("TASS·Xinhua·IRNA·KCNA·RIA 등 국영 창구를 테이블로 갖는다", () => {
    const ids = STATE_MEDIA_OUTLETS.map((o) => o.id);
    expect(ids).toEqual(expect.arrayContaining(["tass", "xinhua", "irna", "kcna", "ria"]));
  });

  it("약칭·한국어 이름·도메인을 같은 창구로 잇고 모르는 이름은 null 이다", () => {
    expect(matchStateMediaOutlet("TASS")?.id).toBe("tass");
    expect(matchStateMediaOutlet("  tass.com ")?.id).toBe("tass");
    expect(matchStateMediaOutlet("타스 통신")?.id).toBe("tass");
    expect(matchStateMediaOutlet("신화통신")?.id).toBe("xinhua");
    expect(matchStateMediaOutlet("조선중앙통신")?.id).toBe("kcna");
    expect(matchStateMediaOutlet("RIA Novosti")?.id).toBe("ria");
    expect(matchStateMediaOutlet("RIA")?.id).toBe("ria");
    expect(matchStateMediaOutlet("irna.ir")?.id).toBe("irna");
    expect(matchStateMediaOutlet("Reuters")).toBeNull();
    expect(matchStateMediaOutlet("")).toBeNull();
    expect(matchStateMediaOutlet(null)).toBeNull();
  });
});

describe("detectStateMediaToneSync — 동시 논조 급변 판정", () => {
  it("TASS·Xinhua 가 24시간 안에 함께 강경 전환하면 synchronized_shift(escalation) 다", () => {
    const tass = withHistory("TASS", NOW - 2 * HOUR, ESC_EN, NEUTRAL);
    const xinhua = withHistory("Xinhua", NOW - 6 * HOUR, ESC_EN, NEUTRAL);
    const result = detectStateMediaToneSync([...tass, ...xinhua], { nowMs: NOW });

    expect(result.status).toBe("synchronized_shift");
    expect(result.direction).toBe("escalation");
    expect(result.synchronizedOutlets.map((o) => o.outletId)).toEqual(["tass", "xinhua"]);
    expect(result.shiftOutletsCount).toBe(2);
    expect(result.escalationOutletsCount).toBe(2);
    expect(result.deescalationOutletsCount).toBe(0);
    expect(result.minOutlets).toBe(2);
    expect(result.windowHours).toBe(24);
    expect(result.windowEndMs).toBe(NOW);
    expect(result.windowStartMs).toBe(NOW - 24 * HOUR);
    expect(result.ignored).toEqual({ unknownAgency: 0, invalidDate: 0, outOfWindow: 0 });
    expect(result.summary.ko).toContain("국영 창구 2곳");
    expect(result.summary.ko).toContain("강경");
    expect(result.summary.en).toContain("escalation");

    const tassAssessment = result.outlets.find((o) => o.outletId === "tass")!;
    expect(tassAssessment.shift).toBe("escalation_shift");
    expect(tassAssessment.direction).toBe("escalation");
    expect(tassAssessment.agency).toBe("TASS");
    expect(tassAssessment.publishedAt).toBe(iso(NOW - 2 * HOUR));
    expect(tassAssessment.inWindow).toBe(true);
    expect(tassAssessment.baselineSampleCount).toBe(3);
    expect(tassAssessment.deltaScore).toBeGreaterThan(35);
    expect(tassAssessment.evidenceQuotes.length).toBeGreaterThan(0);
    expect(tassAssessment.matchedPhrases[0]!.matchedText).toBe("decisive action");
  });

  it("근거 인용은 매칭된 실제 문구와 기관명·시각을 원문 그대로 싣는다", () => {
    const tass = withHistory("TASS", NOW - 2 * HOUR, ESC_EN, NEUTRAL);
    const xinhua = withHistory("Xinhua", NOW - 6 * HOUR, ESC_EN, NEUTRAL);
    const result = detectStateMediaToneSync([...tass, ...xinhua], { nowMs: NOW });

    expect(result.evidenceQuotes.length).toBe(4);
    const first = result.evidenceQuotes[0]!;
    expect(first.outletId).toBe("tass");
    expect(first.agency).toBe("TASS");
    expect(first.publishedAt).toBe(iso(NOW - 2 * HOUR));
    expect(first.direction).toBe("escalation");
    expect(first.matchedText).toBe("decisive action");
    expect(first.quote).toContain("decisive action");
    expect(first.phraseKo).toBe("결정적 조치");
    for (const item of result.evidenceQuotes) {
      const sourceText = ESC_EN;
      expect(sourceText).toContain(item.matchedText);
      expect(item.quote).toContain(item.matchedText);
      expect(item.publishedAt).toBe(item.outletId === "tass" ? iso(NOW - 2 * HOUR) : iso(NOW - 6 * HOUR));
    }
    // 시간 내림차순 — TASS(2시간 전)가 Xinhua(6시간 전)보다 먼저
    expect(result.evidenceQuotes.map((q) => q.agency)).toEqual(["TASS", "TASS", "Xinhua", "Xinhua"]);
  });

  it("1곳만 급변하면 single_outlet 이고 동시 변화로 세지 않는다", () => {
    const tass = withHistory("TASS", NOW - 2 * HOUR, ESC_EN, NEUTRAL);
    const xinhua = withHistory("Xinhua", NOW - 6 * HOUR, NEUTRAL, NEUTRAL);
    const result = detectStateMediaToneSync([...tass, ...xinhua], { nowMs: NOW });

    expect(result.status).toBe("single_outlet");
    expect(result.direction).toBeNull();
    expect(result.synchronizedOutlets).toEqual([]);
    expect(result.shiftOutletsCount).toBe(1);
    expect(result.evidenceQuotes.length).toBeGreaterThan(0);
    expect(result.evidenceQuotes.every((q) => q.outletId === "tass")).toBe(true);
    expect(result.summary.ko).toContain("1곳만");
    expect(result.summary.ko).toContain("2곳 이상");
    expect(result.outlets.find((o) => o.outletId === "xinhua")!.shift).toBe("steady");

    // 다른 창구 문서가 아예 없어도 single_outlet
    const alone = detectStateMediaToneSync(tass, { nowMs: NOW });
    expect(alone.status).toBe("single_outlet");
  });

  it("같은 방향이어도 24시간 창 밖이면 합치지 않는다", () => {
    const tass = withHistory("TASS", NOW - 2 * HOUR, ESC_EN, NEUTRAL);
    const xinhua = withHistory("Xinhua", NOW - 40 * HOUR, ESC_EN, NEUTRAL);
    const result = detectStateMediaToneSync([...tass, ...xinhua], { nowMs: NOW });

    expect(result.status).toBe("single_outlet");
    expect(result.shiftOutletsCount).toBe(1);
    expect(result.ignored.outOfWindow).toBe(1);
    const xinhuaAssessment = result.outlets.find((o) => o.outletId === "xinhua")!;
    expect(xinhuaAssessment.inWindow).toBe(false);
    expect(xinhuaAssessment.shift).toBe("escalation_shift");

    // nowMs 없이 호출하면 가장 늦은 최신 성명 시각이 창의 끝 — Xinhua 는 여전히 38시간 차이라 창 밖
    const autoWindow = detectStateMediaToneSync([...tass, ...xinhua]);
    expect(autoWindow.windowEndMs).toBe(NOW - 2 * HOUR);
    expect(autoWindow.status).toBe("single_outlet");
  });

  it("windowHours 옵션을 좁히면 동시 판정이 풀린다", () => {
    const tass = withHistory("TASS", NOW - 1 * HOUR, ESC_EN, NEUTRAL);
    const xinhua = withHistory("Xinhua", NOW - 5 * HOUR, ESC_EN, NEUTRAL);
    const wide = detectStateMediaToneSync([...tass, ...xinhua], { nowMs: NOW, windowHours: 6 });
    expect(wide.status).toBe("synchronized_shift");
    expect(wide.windowHours).toBe(6);

    const narrow = detectStateMediaToneSync([...tass, ...xinhua], { nowMs: NOW, windowHours: 3 });
    expect(narrow.status).toBe("single_outlet");
    expect(narrow.ignored.outOfWindow).toBe(1);
  });

  it("두 창구가 함께 완화로 급변하면 synchronized_shift(deescalation) 다", () => {
    const ria = withHistory("RIA Novosti", NOW - 1 * HOUR, DEESC_EN, ESC_EN);
    const irna = withHistory("IRNA", NOW - 3 * HOUR, DEESC_EN, ESC_EN);
    const result = detectStateMediaToneSync([...ria, ...irna], { nowMs: NOW });

    expect(result.status).toBe("synchronized_shift");
    expect(result.direction).toBe("deescalation");
    expect(result.deescalationOutletsCount).toBe(2);
    expect(result.escalationOutletsCount).toBe(0);
    expect(result.synchronizedOutlets.map((o) => o.outletId)).toEqual(["ria", "irna"]);
    expect(result.summary.ko).toContain("완화");
    expect(result.evidenceQuotes.every((q) => q.direction === "deescalation")).toBe(true);
    expect(result.evidenceQuotes[0]!.matchedText).toBe("restraint");
    expect(DEESC_EN).toContain(result.evidenceQuotes[0]!.matchedText);
  });

  it("강경과 완화가 창구별로 갈리면 mixed_shift — 한 방향 동시 변화로 보지 않는다", () => {
    const tass = withHistory("TASS", NOW - 2 * HOUR, ESC_EN, NEUTRAL);
    const xinhua = withHistory("Xinhua", NOW - 4 * HOUR, DEESC_EN, ESC_EN);
    const result = detectStateMediaToneSync([...tass, ...xinhua], { nowMs: NOW });

    expect(result.status).toBe("mixed_shift");
    expect(result.direction).toBeNull();
    expect(result.synchronizedOutlets).toEqual([]);
    expect(result.shiftOutletsCount).toBe(2);
    expect(result.escalationOutletsCount).toBe(1);
    expect(result.deescalationOutletsCount).toBe(1);
    expect(result.evidenceQuotes.map((q) => q.outletId)).toEqual(
      expect.arrayContaining(["tass", "xinhua"]),
    );
    expect(result.summary.ko).toContain("방향이 갈렸다");
  });

  it("어느 창구도 급변하지 않으면 no_shift 다", () => {
    const tass = withHistory("TASS", NOW - 2 * HOUR, NEUTRAL, NEUTRAL);
    const xinhua = withHistory("Xinhua", NOW - 6 * HOUR, NEUTRAL, NEUTRAL);
    const result = detectStateMediaToneSync([...tass, ...xinhua], { nowMs: NOW });

    expect(result.status).toBe("no_shift");
    expect(result.shiftOutletsCount).toBe(0);
    expect(result.evidenceQuotes).toEqual([]);
    expect(result.summary.ko).toContain("급변한 국영 창구가 없다");
    expect(result.ignored).toEqual({ unknownAgency: 0, invalidDate: 0, outOfWindow: 0 });
  });

  it("과거 표본이 모자라 급변을 판정할 수 없으면 insufficient_data 다 (급변으로 세지 않는다)", () => {
    const docs = [
      doc("TASS", NOW - 2 * HOUR, ESC_EN, "tass-only"),
      doc("Xinhua", NOW - 4 * HOUR, ESC_EN, "xinhua-only"),
    ];
    const result = detectStateMediaToneSync(docs, { nowMs: NOW });
    expect(result.status).toBe("insufficient_data");
    expect(result.shiftOutletsCount).toBe(0);
    expect(result.evidenceQuotes).toEqual([]);
    expect(result.outlets.every((o) => o.shift === "insufficient_history")).toBe(true);
    expect(result.summary.ko).toContain("과거 성명이 모자라");
  });

  it("자료가 없거나 모르는 기관만 오면 insufficient_data 이고 버린 건수를 센다", () => {
    const empty = detectStateMediaToneSync([], { nowMs: NOW });
    expect(empty.status).toBe("insufficient_data");
    expect(empty.outlets).toEqual([]);
    expect(empty.summary.ko).toContain("자료가 없다");

    const unknown = detectStateMediaToneSync(
      [
        doc("Reuters", NOW - 2 * HOUR, ESC_EN, "r1"),
        doc("BBC", NOW - 3 * HOUR, ESC_EN, "r2"),
        doc("TASS", NOW - 4 * HOUR, ESC_EN, "bad-date"),
      ].map((d) => (d.id === "bad-date" ? { ...d, publishedAt: "not-a-date" } : d)),
      { nowMs: NOW },
    );
    expect(unknown.status).toBe("insufficient_data");
    expect(unknown.ignored.unknownAgency).toBe(2);
    expect(unknown.ignored.invalidDate).toBe(1);
    expect(unknown.outlets).toEqual([]);
  });

  it("창 안에 발행된 성명이 하나도 없으면 insufficient_data 로 따로 적는다", () => {
    const tass = withHistory("TASS", NOW - 60 * HOUR, ESC_EN, NEUTRAL);
    const result = detectStateMediaToneSync(tass, { nowMs: NOW });
    expect(result.status).toBe("insufficient_data");
    expect(result.ignored.outOfWindow).toBe(1);
    expect(result.summary.ko).toContain("발행된 국영 창구 성명이 없다");
  });

  it("약칭으로 들어온 기관 이름도 같은 창구로 묶어 동시 판정한다", () => {
    const tass = withHistory("타스 통신", NOW - 2 * HOUR, ESC_EN, NEUTRAL);
    const xinhua = withHistory("신화통신", NOW - 5 * HOUR, ESC_EN, NEUTRAL);
    const result = detectStateMediaToneSync([...tass, ...xinhua], { nowMs: NOW });
    expect(result.status).toBe("synchronized_shift");
    expect(result.synchronizedOutlets.map((o) => o.outletId)).toEqual(["tass", "xinhua"]);
    expect(result.synchronizedOutlets.map((o) => o.agency)).toEqual(["TASS", "Xinhua"]);
  });
});

describe("라벨 도우미", () => {
  it("상태·방향 라벨을 한국어·영어로 돌려준다", () => {
    expect(stateMediaToneSyncStatusLabel("synchronized_shift", "ko")).toBe("동시 논조 급변");
    expect(stateMediaToneSyncStatusLabel("single_outlet", "en")).toBe("Single outlet only");
    expect(stateMediaToneSyncStatusLabel("mixed_shift", "ko")).toBe("방향 엇갈림");
    expect(toneDirectionLabel("escalation", "ko")).toBe("강경");
    expect(toneDirectionLabel("deescalation", "en")).toBe("De-escalation");
  });
});
