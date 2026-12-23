import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  ACH_HYPOTHESIS_LABELS,
  ACH_NOTE,
  achLineText,
  achSignalsFromAxes,
  achStanceSummary,
  buildAchHypothesisMatrix,
  extractAchTextHits,
  type AchHypothesisMatrix,
  type AchMatrixInput,
} from "@/lib/achHypothesisMatrix";

const allLines = (m: AchHypothesisMatrix): string[] => [
  m.title.ko,
  m.title.en,
  m.note.ko,
  m.note.en,
  m.basisNote.ko,
  m.basisNote.en,
  ...m.hypotheses.flatMap((h) => [h.label.ko, h.label.en, h.observed.ko, h.observed.en, h.counter.ko, h.counter.en]),
];

const BANNED = /확실히|명백히|틀림없|분명히|매수|매도|추천|수혜주|투자\s*권유|\bclearly\b|\bobviously\b|\bproves?\b|\bdefinitely\b|\bbuy\b|\bsell\b|\brecommend\w*\b/i;

describe("CIA ACH 3가설 대조 — lib/achHypothesisMatrix", () => {
  it("항상 가설 A·B·C 세 줄과 「확률 예측 아님 · 관측 팩트 기준 가설 대조」 문구를 만든다", () => {
    const m = buildAchHypothesisMatrix({ text: "" });
    expect(m.hypotheses.map((h) => h.id)).toEqual(["A", "B", "C"]);
    expect(m.hypotheses.map((h) => h.label.ko)).toEqual([
      "가설 A · 실제 군사 확전",
      "가설 B · 우발 사고 · 정례 훈련 · 방어 대응",
      "가설 C · 협상 지렛대 · 심리전 압박",
    ]);
    expect(m.hypotheses[0].label).toEqual(ACH_HYPOTHESIS_LABELS.A);
    expect(m.note.ko).toBe("확률 예측 아님 · 관측 팩트 기준 가설 대조");
    expect(m.note.en).toBe(ACH_NOTE.en);
    expect(m.note.en).toContain("Not a probability forecast");
    expect(m.basis).toBe("rule");
    expect(m.counts).toEqual({ seen: 0, none: 0, unknown: 12 });
    // 관측된 것이 없으면 세 가설 모두 판별 미확인으로 남기고, 없는 팩트를 만들지 않는다
    for (const row of m.hypotheses) {
      expect(row.stance).toBe("pending");
      expect(row.counter.ko).toContain("미관측");
    }
    expect(m.hypotheses[0].observed.ko).toBe("현재 관측된 확전 팩트 없음");
    expect(m.hypotheses[1].observed.ko).toBe("관측된 우발·훈련·방어 대응 팩트 없음");
    expect(m.hypotheses[2].observed.ko).toBe("협상·제재·심리전 문맥 관측 없음");
    expect(achStanceSummary(m, "ko")).toBe("A 판별 미확인 · B 판별 미확인 · C 판별 미확인");
  });

  it("물리 확전 신호(집결·공역 폐쇄·공습)와 교차검증이 있으면 가설 A가 지지 팩트 우세로 선다", () => {
    const m = buildAchHypothesisMatrix({
      text: "군 병력 집결과 NOTAM 공역 폐쇄 뒤 공습이 이어졌다",
      verdict: "confirmed",
      independentCount: 3,
      signals: { massing: true, airspaceClosed: true },
    });
    const [a, b, c] = m.hypotheses;
    expect(a.stance).toBe("supported");
    expect(a.observed.ko).toContain("실제 타격·폭발 보도 관측");
    expect(a.observed.ko).toContain("공습");
    expect(a.observedFacts).toEqual(expect.arrayContaining(["strike", "massing", "airspaceClosed"]));
    expect(b.stance).toBe("contradicted");
    expect(b.counter.ko).toContain("집결");
    expect(c.stance).toBe("contradicted");
    expect(c.counter.ko).toContain("압박을 넘어선 실행");
    expect(m.counts.seen).toBe(3);
  });

  it("물리 센서가 「없음」으로 확인되고 확전 표현이 없으면 가설 A는 반박 근거를 단다", () => {
    const m = buildAchHypothesisMatrix({
      text: "협상이 계속되고 있다",
      verdict: "solo",
      independentCount: 1,
      signals: { massing: false, strike: false, airspaceClosed: false, evacuation: false },
    });
    const a = m.hypotheses[0];
    expect(a.stance).toBe("contradicted");
    expect(a.observed.ko).toBe("현재 관측된 확전 팩트 없음");
    expect(a.counter.ko).toContain("미관측");
    expect(a.counter.ko).toContain("병력·함대 추가 집결 없음");
    expect(a.counterFacts).toEqual(["massing"]);
    expect(m.counts.none).toBe(4);
    // 센서 값이 없는 축은 0이 아니라 unknown으로 남는다
    expect(m.counts.seen).toBe(1); // 협상 문맥은 텍스트에서 관측
    expect(m.counts.unknown).toBe(7);
  });

  it("정례 훈련·당사자 부인 표현이 있으면 가설 B가 서고, 가설 A 반박 줄에 그 표현이 붙는다", () => {
    const m = buildAchHypothesisMatrix({
      text: "양측은 정례 훈련이라고 밝혔고 당사자는 관여를 부인했다",
      verdict: "likely",
      independentCount: 1,
    });
    const [a, b, c] = m.hypotheses;
    expect(b.stance).toBe("supported");
    expect(b.observed.ko).toContain("정례 훈련");
    expect(b.observed.ko).toContain("정례 훈련");
    expect(a.stance).toBe("contradicted");
    expect(a.counter.ko).toMatch(/부인|훈련/);
    expect(a.counter.ko).toContain("(");
    // 훈련만으로는 협상 지렛대·심리전 가설을 지지하지 않는다
    expect(c.stance).toBe("pending");
    expect(c.observed.ko).toBe("협상·제재·심리전 문맥 관측 없음");
  });

  it("외교·제재 문맥에 타격 없는 집결만 있으면 가설 C가 서고 가설 A는 단독 보도라 판별 미확인이다", () => {
    const m = buildAchHypothesisMatrix({
      text: "제재와 협상이 병행되는 가운데 병력 집결이 이어졌다",
      verdict: "solo",
      independentCount: 1,
    });
    const [a, c] = [m.hypotheses[0], m.hypotheses[2]];
    expect(c.stance).toBe("supported");
    expect(c.observed.ko).toContain("외교·제재·협상 문맥 관측");
    expect(c.observedFacts).toContain("diplomacy");
    expect(a.stance).toBe("pending");
    expect(a.counter.ko).toContain("교차검증 안 됨");
  });

  it("대사관 철수는 완화·휴전 표현으로 잡지 않고, 공습·교차검증과 겹치면 가설 A 지지·C 반박으로 선다", () => {
    const m = buildAchHypothesisMatrix({
      text: "대사관 철수 명령 뒤 공습이 보고됐다",
      verdict: "confirmed",
      independentCount: 2,
    });
    expect(m.textHits.calming).toBeUndefined();
    expect(m.textHits.evacuation).toBe("대사관 철수");
    const [a, b, c] = m.hypotheses;
    expect(a.stance).toBe("supported");
    expect(b.stance).toBe("contradicted");
    expect(b.counter.ko).toContain("대사관 철수·대피 관측");
    expect(c.stance).toBe("contradicted");
  });

  it("영어 사건 글은 영어 줄만 만든다", () => {
    const m = buildAchHypothesisMatrix({
      text: "Troop buildup and NOTAM airspace closure reported after a drone strike; sanctions talks under way",
      verdict: "confirmed",
      independentCount: 2,
      signals: { massing: true, airspaceClosed: true },
    });
    for (const line of allLines(m)) {
      // 영어 줄에는 한글이 없고, 한국어 줄에는 가설 이름이 들어 있지 않다
      if (/[가-힣]/.test(line)) {
        expect(line).not.toMatch(/Hypothesis|Supporting facts|Undetermined/);
      }
    }
    const enOnly = [
      m.title.en,
      m.note.en,
      m.basisNote.en,
      ...m.hypotheses.flatMap((h) => [h.label.en, h.observed.en, h.counter.en]),
    ];
    for (const line of enOnly) expect(line, line).not.toMatch(/[가-힣]/);
    expect(m.hypotheses[0].observed.en).toContain("Reported strike or explosion seen");
    expect(m.hypotheses[0].observed.en).toContain("drone strike");
    expect(m.hypotheses[2].counter.en).toContain("beyond pressure");
    expect(m.hypotheses[0].counter.en).toContain("Not seen");
  });

  it("금지 표현(단정·매수·매도·추천·투자 권유)이 어느 언어 줄에도 없다", () => {
    const inputs: AchMatrixInput[] = [
      { text: "" },
      { text: "군 병력 집결과 공습, 대사관 철수", verdict: "confirmed", independentCount: 3 },
      { text: "정례 훈련, 당사자 부인, 오발 사고", verdict: "likely", independentCount: 1 },
      { text: "제재와 협상, 봉쇄, GPS 재밍, NOTAM", verdict: "solo", independentCount: 1 },
      { text: "Troop buildup, airstrike, embassy evacuation, sanctions talks", verdict: "confirmed", independentCount: 2 },
    ];
    for (const input of inputs) {
      const m = buildAchHypothesisMatrix(input);
      for (const line of allLines(m)) {
        expect(line, line).not.toMatch(BANNED);
      }
    }
  });

  it("같은 입력이면 항상 같은 표를 만든다(결정론)", () => {
    const input: AchMatrixInput = {
      text: "병력 집결, 공습, 정례 훈련, 제재",
      verdict: "likely",
      independentCount: 1,
      signals: { massing: true, gpsJamming: false },
    };
    expect(buildAchHypothesisMatrix(input)).toEqual(buildAchHypothesisMatrix(input));
  });

  it("검토된 AI ACH 줄이 넘어오면 규칙 표보다 먼저 쓰고 나머지 줄만 규칙으로 채운다", () => {
    const m = buildAchHypothesisMatrix({
      text: "공습이 이어졌다",
      verdict: "confirmed",
      independentCount: 2,
      ai: { A: { observed: { ko: "검토된 ACH 관측 줄", en: "Reviewed ACH observed line" } } },
    });
    expect(m.basis).toBe("ai");
    expect(m.hypotheses[0].source).toBe("ai");
    expect(m.hypotheses[0].observed.ko).toBe("검토된 ACH 관측 줄");
    expect(m.hypotheses[0].observed.en).toBe("Reviewed ACH observed line");
    // 넘기지 않은 반박 줄과 B·C 줄은 규칙 표 그대로다
    expect(m.hypotheses[0].source).toBe("ai");
    expect(m.hypotheses[0].counter.ko.length).toBeGreaterThan(3);
    expect(m.hypotheses[1].source).toBe("rule");
    expect(m.hypotheses[2].source).toBe("rule");
    expect(achLineText(m, "A", "observed", "ko")).toBe("검토된 ACH 관측 줄");
  });

  it("추가 LLM·네트워크 호출이 없다 — fetch·API 경로·모델 SDK를 쓰지 않는다", () => {
    const src = readFileSync(new URL("./achHypothesisMatrix.ts", import.meta.url), "utf8");
    expect(src).not.toMatch(/\bfetch\s*\(/);
    expect(src).not.toMatch(/\/api\//);
    expect(src).not.toMatch(/anthropic|openai|@anthropic-ai|generateText/i);
    expect(src).toContain("추가 LLM 호출 0건");
  });

  it("텍스트 표현 탐지는 표현 원문을 그대로 붙인다", () => {
    const hits = extractAchTextHits("우크라이나가 정례 훈련을 실시했고 GPS 재밍이 보고됐다");
    expect(hits.exercise).toBe("정례 훈련");
    expect(hits.gpsJamming).toBe("GPS 재밍");
    expect(hits.strike).toBeUndefined();
    expect(extractAchTextHits("")).toEqual({});
  });

  it("교차검증 축을 ACH 신호로 옮긴다 — hit·clear·unknown과 범위 밖 축을 구분한다", () => {
    const signals = achSignalsFromAxes([
      {
        axes: [
          { id: "gpsjam", state: "hit" },
          { id: "notam", state: "clear" },
          { id: "exercise", state: "unknown" },
          { id: "firms", state: "unknown" },
          { id: "usgs", state: "clear" },
          { id: "ais", state: "hit" },
        ],
      },
      {
        axes: [
          // 범위 밖 축은 무시한다
          { id: "notam", state: "hit", outOfScope: true },
          { id: "squawk", state: "hit" },
        ],
      },
    ]);
    expect(signals.gpsJamming).toBe(true);
    expect(signals.airspaceClosed).toBe(false);
    expect(signals.exercise).toBeNull();
    // 하나라도 hit이면 hit, 전부 clear면 false, 하나라도 unknown이면 null
    expect(signals.strikeEvidence).toBe(true);
    expect(achSignalsFromAxes(null)).toEqual({
      gpsJamming: null,
      airspaceClosed: null,
      strikeEvidence: null,
      exercise: null,
    });
    expect(
      achSignalsFromAxes([{ axes: [{ id: "firms", state: "clear" }, { id: "usgs", state: "clear" }] }]).strikeEvidence,
    ).toBe(false);
  });
});
