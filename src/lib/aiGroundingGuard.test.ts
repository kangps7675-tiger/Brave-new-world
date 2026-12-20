import { describe, expect, it } from "vitest";
import {
  collectGroundedNumbers,
  collectGroundedUrls,
  hasHardGroundingViolation,
  sanitizeGroundedText,
  type GroundingViolation,
} from "./aiGroundingGuard";

const SOURCE = [
  "Title: Russia halts oil exports at Novorossiysk",
  "Source: Reuters",
  "Link: https://news.example/reuters/novorossiysk-2026-12-19",
  "Excerpt: Russia's Novorossiysk port halted crude oil exports on December 19, 2026 after a drone strike, two traders said. The port normally ships 1,200,000 barrels a day.",
  "Probability: 34.0% (24h +12.4%p). Kalshi: 27.0%. Reference: https://example.gov/ofac",
].join("\n");

function kinds(violations: readonly GroundingViolation[]): string[] {
  return violations.map((v) => v.kind);
}

describe("collectGroundedUrls", () => {
  it("근거에 있는 URL만 정규화해 돌려준다", () => {
    const urls = collectGroundedUrls(SOURCE);
    expect(urls).toContain("news.example/reuters/novorossiysk-2026-12-19");
    expect(urls).toContain("example.gov/ofac");
    expect(urls.some((u) => u.includes("fake"))).toBe(false);
  });
});

describe("collectGroundedNumbers", () => {
  it("근거의 수치와 바로 계산되는 값·반올림 값을 허용한다", () => {
    const allowed = collectGroundedNumbers(SOURCE);
    expect(allowed.has(34)).toBe(true);
    expect(allowed.has(21.6)).toBe(true); // 34.0 - 12.4
    expect(allowed.has(1_200_000)).toBe(true);
    expect(allowed.has(7)).toBe(true); // 34.0 - 27.0
    expect(allowed.has(73)).toBe(false);
  });
});

describe("sanitizeGroundedText — 지어낸 URL 차단", () => {
  it("근거에 없는 링크는 지우고, 남는 내용이 없으면 문장을 뺀다", () => {
    const text = "유가가 올랐습니다. 자세한 내용은 https://fake-news.example/article 에서 확인하세요.";
    const out = sanitizeGroundedText(text, { sourceText: SOURCE, lang: "ko" });
    expect(out.changed).toBe(true);
    expect(out.text).toBe("유가가 올랐습니다.");
    expect(out.text).not.toContain("fake-news.example");
    expect(kinds(out.violations)).toContain("fabricated-url");
    expect(out.droppedSentences).toBe(1);
    expect(hasHardGroundingViolation(out.violations)).toBe(true);
  });

  it("근거에 있는 URL은 그대로 둔다", () => {
    const text = "원문은 https://news.example/reuters/novorossiysk-2026-12-19 에 있습니다.";
    const out = sanitizeGroundedText(text, { sourceText: SOURCE, lang: "ko" });
    expect(out.changed).toBe(false);
    expect(out.violations).toEqual([]);
    expect(out.text).toBe(text);
  });

  it("마크다운 링크에 지어낸 주소가 있으면 라벨만 남긴다", () => {
    const text = "자세한 사정은 [현지 보도](https://made-up.example/port)를 참고하십시오.";
    const out = sanitizeGroundedText(text, { sourceText: SOURCE, lang: "ko" });
    expect(out.text).not.toContain("made-up.example");
    expect(out.text).toContain("현지 보도");
    expect(kinds(out.violations)).toContain("fabricated-url");
  });

  it("경로를 지어낸 같은 호스트 링크도 막는다", () => {
    const text = "근거는 https://example.gov/fabricated-path 입니다.";
    const out = sanitizeGroundedText(text, { sourceText: SOURCE, lang: "ko" });
    expect(out.text).not.toContain("fabricated-path");
    expect(kinds(out.violations)).toContain("fabricated-url");
  });
});

describe("sanitizeGroundedText — 지어낸 수치 차단", () => {
  it("근거에 없는 퍼센트를 단 문장은 뺀다", () => {
    const text = "러시아 수출은 73% 줄었습니다. 우크라이나 측은 공격을 부인하지 않았습니다.";
    const out = sanitizeGroundedText(text, { sourceText: SOURCE, lang: "ko" });
    expect(out.text).not.toContain("73%");
    expect(out.text).toContain("우크라이나 측은 공격을 부인하지 않았습니다.");
    expect(kinds(out.violations)).toContain("unsupported-number");
    expect(out.droppedSentences).toBe(1);
  });

  it("근거의 수치와 계산으로 나오는 수치는 살린다", () => {
    const text =
      "확률은 34.0%이고 24시간 동안 12.4%p 올랐습니다. Kalshi(27.0%)와의 격차는 7.0%p입니다. 확률이 21.6%로 돌아가면 일시적 충격입니다. 하루 통항량은 120만 배럴입니다.";
    const out = sanitizeGroundedText(text, { sourceText: SOURCE, lang: "ko" });
    expect(out.changed).toBe(false);
    expect(out.violations).toEqual([]);
  });

  it("날짜를 하루 바꿔 단 날조를 잡는다", () => {
    const text = "항만은 2026-12-20에 멈췄습니다. 현지 보도에 따르면 12월 19일에 멈췄습니다.";
    const out = sanitizeGroundedText(text, { sourceText: SOURCE, lang: "ko" });
    expect(out.text).not.toContain("2026-12-20");
    expect(out.text).toContain("12월 19일");
    expect(kinds(out.violations)).toContain("unsupported-number");
  });

  it("영문 날짜를 한국어 날짜로 옮긴 정상 표현은 통과한다", () => {
    const text = "항만은 12월 19일 원유 수출을 멈췄습니다.";
    const out = sanitizeGroundedText(text, { sourceText: SOURCE, lang: "ko" });
    expect(out.changed).toBe(false);
    expect(out.violations).toEqual([]);
  });

  it("인용 번호와 목록 번호·서수는 수치로 보지 않는다", () => {
    const text = "1) 러시아는 항만 봉쇄를 발표했습니다[3]. 2) 1차 확인 결과는 아직 없습니다. 3가지 요인이 겹쳤습니다.";
    const out = sanitizeGroundedText(text, { sourceText: SOURCE, lang: "ko", neutralizeClaims: false });
    expect(out.violations.filter((v) => v.kind === "unsupported-number")).toEqual([]);
  });

  it("시각을 지어내면 잡는다", () => {
    const text = "공격은 03:45에 있었습니다.";
    const out = sanitizeGroundedText(text, { sourceText: SOURCE, lang: "ko" });
    expect(out.droppedSentences).toBe(1);
    expect(kinds(out.violations)).toContain("unsupported-number");
  });
});

describe("sanitizeGroundedText — 미검증 단정 중립화", () => {
  it("'~로 확인됨'을 미확인 표현으로 바꾼다", () => {
    const text = "드론 공격으로 수출이 중단된 것으로 확인됐습니다.";
    const out = sanitizeGroundedText(text, { sourceText: SOURCE, lang: "ko" });
    expect(out.text).not.toContain("확인됐습니다");
    expect(out.text).toContain("확인되지 않았습니다");
    expect(kinds(out.violations)).toContain("unverified-claim");
  });

  it("'때문이다' 같은 단정적 인과를 추정 표현으로 바꾼다", () => {
    const text = "유가 상승은 항만 중단 때문이다. 수출은 1,200,000배럴 규모로 알려졌다.";
    const out = sanitizeGroundedText(text, { sourceText: SOURCE, lang: "ko" });
    expect(out.text).toContain("때문으로 추정된다");
    expect(out.text).not.toContain("때문이다");
    expect(kinds(out.violations)).toContain("unverified-claim");
  });

  it("영어 단정 표현도 중립화한다", () => {
    const text = "The strike proves that exports will stop. Traders said the halt was confirmed.";
    const out = sanitizeGroundedText(text, { sourceText: SOURCE, lang: "en" });
    expect(out.text).not.toMatch(/\bproves that\b/i);
    expect(out.text).toContain("may suggest that");
    expect(out.text).not.toMatch(/\bwas confirmed\b/i);
    expect(kinds(out.violations)).toContain("unverified-claim");
  });

  it("이미 미확인·중립 표현이면 건드리지 않는다", () => {
    const text = "드론 공격으로 수출이 중단됐을 가능성이 있습니다. 현장 확인은 되지 않았습니다.";
    const out = sanitizeGroundedText(text, { sourceText: SOURCE, lang: "ko" });
    expect(out.changed).toBe(false);
    expect(out.violations).toEqual([]);
  });

  it("중립화가 어려운 단정 표현은 문장을 뺀다", () => {
    const text = "이 공격은 러시아에 치명적임이 틀림없다. 우크라이나 측은 논평을 거부했습니다.";
    const out = sanitizeGroundedText(text, { sourceText: SOURCE, lang: "ko" });
    expect(out.text).not.toContain("틀림없");
    expect(out.text).toContain("우크라이나 측은 논평을 거부했습니다.");
    expect(kinds(out.violations)).toContain("unverified-claim");
  });

  it("'확실히'·'명백히' 단정 부사를 잠정 표현으로 바꾼다", () => {
    const text = "이상 징후는 확실히 실제 이탈이다. 전문가들은 명백히 오탐이라고 말했습니다.";
    const out = sanitizeGroundedText(text, { sourceText: SOURCE, lang: "ko" });
    expect(out.text).not.toMatch(/확실히|명백히/);
    expect(out.text).toContain("잠정적으로");
    expect(kinds(out.violations)).toContain("unverified-claim");
  });

  it("근거 없는 '긴장이 고조되고 있다' 문장은 뺀다", () => {
    const text = "호르무즈 정세에 긴장이 고조되고 있다. 항만은 계속 열려 있습니다.";
    const out = sanitizeGroundedText(text, { sourceText: SOURCE, lang: "ko" });
    expect(out.text).not.toContain("고조");
    expect(out.text).toContain("항만은 계속 열려 있습니다.");
    expect(out.droppedSentences).toBe(1);
    expect(kinds(out.violations)).toContain("unverified-claim");
  });

  it("영어 clearly·obviously와 tensions are escalating도 걸러 낸다", () => {
    const text = "The strike clearly hit the port. Tensions are escalating in the region. The halt was obviously ordered.";
    const out = sanitizeGroundedText(text, { sourceText: SOURCE, lang: "en" });
    expect(out.text).not.toMatch(/\bclearly\b|\bobviously\b|escalating/i);
    expect(out.text).toContain("apparently");
    expect(kinds(out.violations)).toContain("unverified-claim");
  });

  it("'미확인'·'자료 없음'·'연관 가능성' 어조는 건드리지 않는다", () => {
    const text = "피해 규모는 미확인입니다. 정상 가동과의 연관 가능성이 있습니다. 공식 발표는 자료 없음입니다.";
    const out = sanitizeGroundedText(text, { sourceText: SOURCE, lang: "ko" });
    expect(out.changed).toBe(false);
    expect(out.violations).toEqual([]);
  });
});

describe("sanitizeGroundedText — 지어낸 출처 차단", () => {
  it("근거에 없는 매체 이름을 일반 표현으로 바꾼다", () => {
    const text = "블룸버그에 따르면 항만은 계속 닫혀 있습니다.";
    const out = sanitizeGroundedText(text, { sourceText: SOURCE, lang: "ko" });
    expect(out.text).not.toContain("블룸버그");
    expect(out.text).toContain("공개 자료에 따르면");
    expect(kinds(out.violations)).toContain("fabricated-source");
    expect(hasHardGroundingViolation(out.violations)).toBe(true);
  });

  it("근거에 있는 출처 이름은 그대로 둔다", () => {
    const text = "로이터에 따르면 항만은 계속 닫혀 있습니다.";
    const out = sanitizeGroundedText(text, { sourceText: SOURCE, lang: "ko" });
    expect(out.changed).toBe(false);
    expect(out.violations).toEqual([]);
  });
});

describe("sanitizeGroundedText — 정상 근거 통과", () => {
  it("근거 안의 사실만 쓴 정상 보고서는 바꾸지 않는다", () => {
    const text = [
      "러시아 노보로시스크 항만이 드론 공격 뒤 원유 수출을 멈췄습니다.",
      "항만은 하루 1,200,000배럴을 보내던 곳입니다. 현지 무역업자 두 명의 말을 로이터가 전했습니다.",
      "원문: https://news.example/reuters/novorossiysk-2026-12-19",
    ].join("\n\n");
    const out = sanitizeGroundedText(text, { sourceText: SOURCE, lang: "ko" });
    expect(out.changed).toBe(false);
    expect(out.violations).toEqual([]);
    expect(out.text).toBe(text);
  });
});
