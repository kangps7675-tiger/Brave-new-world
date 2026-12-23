import { describe, expect, it } from "vitest";
import { linkEntry } from "@/data/koreaLinkMap";
import { buildRipplePrompt, catalogFor, parseRipple, rippleRefs, type RippleEvent } from "./koreaRipple";

const NOW = Date.parse("2026-12-07T01:00:00Z");
const ev: RippleEvent = { id: "e1", title: "Tanker hit near Hormuz", source: "Reuters", link: "https://r.test/1", theater: "middle-east", pubDate: "2026-12-07T00:00:00Z" };
const catalog = catalogFor("middle-east", NOW);
const REF = "energy.crude.me_share.2026_ytd";
const lens = (o: object) => JSON.stringify({ lenses: [{ kind: "economic", premise: "가정", facts: [], gain: null, risk: null, watch: "신호", ...o }] });

describe("사건 파장 초안 검사", () => {
  it("근거 목록은 값·출처가 있는 항목만 담고 60개를 넘지 않는다", () => {
    expect(catalog.length).toBeGreaterThan(10);
    expect(catalog.length).toBeLessThanOrEqual(60);
    for (const e of catalog) expect(e.value != null && e.confidence !== "unverified" && e.sources.length > 0).toBe(true);
    expect(catalog.some((e) => e.id === REF)).toBe(true);
  });

  it("프롬프트에 사건 제목과 근거 번호가 들어간다", () => {
    const p = buildRipplePrompt(ev, catalog);
    expect(p.user).toContain("Tanker hit near Hormuz");
    expect(p.user).toContain(REF);
    expect(p.system).toContain("지어내지 않는다");
  });

  it("근거 번호가 맞고 숫자가 근거 값에 있는 문장은 통과한다", () => {
    const d = parseRipple(lens({ facts: [{ text: "2026년 1~8월 중동산 원유 비중은 61.8%다.", refs: [REF] }] }), ev, catalog, NOW)!;
    expect(d.lenses[0].facts).toHaveLength(1);
    expect(d.dropped.count).toBe(0);
    expect(rippleRefs(d)).toEqual([REF]);
  });

  it("근거 번호가 목록 밖이거나 숫자가 근거에 없거나 정책 어미가 있으면 그 문장만 버린다", () => {
    const d = parseRipple(
      lens({
        facts: [
          { text: "중동산 비중은 61.8%다.", refs: [REF] },
          { text: "아무 근거 없는 문장이다.", refs: ["no.such.id"] },
          { text: "중동산 비중은 99.9%다.", refs: [REF] },
          { text: "중동산 비중은 61.8%라서 서둘러야 한다.", refs: [REF] },
        ],
      }),
      ev, catalog, NOW,
    )!;
    expect(d.lenses[0].facts.map((f) => f.text)).toEqual(["중동산 비중은 61.8%다."]);
    expect(d.dropped.count).toBe(3);
  });

  it("보도 항목만 받치는 판단은 확신도 높음이 될 수 없다", () => {
    expect(linkEntry(REF)!.confidence).toBe("secondary");
    const d = parseRipple(lens({ risk: { text: "중동 의존이 높아 충격에 약하다.", refs: [REF], confidence: "높음" } }), ev, catalog, NOW)!;
    expect(d.lenses[0].risk!.confidence).toBe("중간");
  });

  it("코드펜스가 둘러싸도 읽고, JSON이 아니거나 남은 문장이 없으면 null", () => {
    const fenced = "```json\n" + lens({ facts: [{ text: "비중은 61.8%다.", refs: [REF] }] }) + "\n```";
    expect(parseRipple(fenced, ev, catalog, NOW)).not.toBeNull();
    expect(parseRipple("죄송합니다", ev, catalog, NOW)).toBeNull();
    expect(parseRipple(lens({ facts: [{ text: "근거 없음", refs: [] }] }), ev, catalog, NOW)).toBeNull();
  });
});
