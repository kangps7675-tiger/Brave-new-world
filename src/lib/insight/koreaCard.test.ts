import { describe, expect, it } from "vitest";
import { linkEntry, isUsableForCard } from "@/data/koreaLinkMap";
import {
  EXPORT_CONTROL_CARD,
  KOREA_CARDS,
  PRESCRIPTIVE,
  cardEvidence,
  cardRefs,
  cardSentences,
  koreaCardFor,
  type Sentence,
} from "./koreaCard";

const digits = (s: string) => s.replace(/[.,]/g, "");
/** 문장 속 숫자 덩어리(4.745, 709.7, 24.4 …). 소수점·쉼표를 뗀 자릿수로 견본 값과 맞춘다 */
const numbers = (s: string) => (s.match(/\d[\d.,]*\d|\d/g) ?? []).map(digits);

function haystack(ids: string[]): string {
  return ids
    .map((id) => linkEntry(id))
    .map((e) => digits(JSON.stringify(e?.value) + " " + e?.asOf + " " + e?.note))
    .join(" | ");
}

describe.each(KOREA_CARDS.map((c) => [c.id, c] as const))("한국 시점 카드 %s", (_id, card) => {
  it("근거로 단 항목은 모두 지도에 있고 카드에 쓸 수 있는 상태다", () => {
    for (const id of cardRefs(card)) {
      const e = linkEntry(id);
      expect(e, id).toBeTruthy();
      expect(isUsableForCard(e!), id).toBe(true);
    }
  });

  it("사실·판단 문장에는 근거가 달려 있고, 문장 속 숫자는 근거 값에 실제로 있다", () => {
    for (const s of cardSentences(card)) {
      if (s.tag === "가정") continue;
      expect(s.refs.length, s.text).toBeGreaterThan(0);
      const hay = haystack(s.refs);
      for (const n of numbers(s.text)) expect(hay.includes(n), `${n} ← ${s.text}`).toBe(true);
    }
  });

  it("판단의 확신도는 근거 중 가장 약한 근거를 넘지 않는다(보도로만 확인된 근거가 있으면 높음 금지)", () => {
    for (const s of cardSentences(card)) {
      if (s.tag !== "판단") continue;
      const weakest = s.refs.map((r) => linkEntry(r)!.confidence).includes("secondary");
      if (weakest) expect(s.confidence, s.text).not.toBe("높음");
    }
  });

  it("얻는 것과 잃는 것이 쌍으로 있다", () => {
    expect(card.tradeoffs.length).toBeGreaterThan(0);
    for (const t of card.tradeoffs) {
      expect(t.gain.text.length).toBeGreaterThan(0);
      expect(t.risk.text.length).toBeGreaterThan(0);
    }
  });

  it("정책 처방 문장이 없다", () => {
    const all: Sentence[] = cardSentences(card);
    for (const s of all) expect(PRESCRIPTIVE.test(s.text), s.text).toBe(false);
    for (const g of card.signals) expect(PRESCRIPTIVE.test(g.text), g.text).toBe(false);
  });

  it("지켜볼 신호마다 어디서 확인하는지 적혀 있고, 가정이 하나 이상 있다", () => {
    expect(card.signals.length).toBeGreaterThan(0);
    for (const g of card.signals) expect(g.where.trim().length).toBeGreaterThan(0);
    expect(card.assumptions.length).toBeGreaterThan(0);
  });
});

describe("카드 고르기와 근거 현황", () => {
  it("수출통제·반도체 문서에는 카드가 붙고, 무관한 문서에는 붙지 않는다", () => {
    expect(koreaCardFor("US adds Chinese firms to Entity List over export controls")).toBe(EXPORT_CONTROL_CARD);
    expect(koreaCardFor("반도체 수출통제 관련 공동성명")).toBe(EXPORT_CONTROL_CARD);
    expect(koreaCardFor("Joint statement on humanitarian aid to Gaza")).toBeNull();
    expect(koreaCardFor("Sanctions on Russian oil tankers")).toBeNull();
  });

  it("근거 현황은 공식·보도 개수와 가장 오래된 확인일을 낸다", () => {
    const ev = cardEvidence(EXPORT_CONTROL_CARD, Date.parse("2026-12-06"));
    expect(ev.entries.length).toBe(cardRefs(EXPORT_CONTROL_CARD).length);
    expect(ev.verified + ev.secondary).toBe(ev.entries.length);
    expect(ev.verified).toBeGreaterThan(0);
    expect(ev.oldestRetrievedAt).toMatch(/^\d{4}-\d\d-\d\d$/);
  });
});
